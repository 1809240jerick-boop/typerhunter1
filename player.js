// Background music: loops with no audible seam and gets quieter during waves.
const Music = (() => {
  const CROSSFADE = 4;        // seconds the ending overlaps the beginning
  const LOUDNESS = { menu: 0.8, shop: 0.55, wave: 0.35 };

  const context = new AudioContext();
  const gain = context.createGain();
  gain.gain.value = 0;
  gain.connect(context.destination);

  // Where the song starts fading out: the last half second that is still loud.
  function findEnd(buffer) {
    const data = buffer.getChannelData(0), step = Math.floor(buffer.sampleRate / 2);
    const loudness = (from) => {
      let sum = 0;
      for (let i = from; i < from + step; i++) sum += data[i] * data[i];
      return Math.sqrt(sum / step);
    };
    let total = 0;
    for (let i = 0; i < data.length; i++) total += data[i] * data[i];
    const enough = Math.sqrt(total / data.length) * 0.7;
    let end = data.length - step;
    while (end > step && loudness(end) < enough) end -= step;
    return end + step;
  }

  // Blend the opening into the ending, then loop from just after the opening.
  function makeSeamless(buffer) {
    const end = findEnd(buffer);
    const fade = Math.floor(CROSSFADE * buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < fade; i++) {
        const t = (i / fade) * (Math.PI / 2);      // equal-power: no dip in the middle
        data[end - fade + i] = data[end - fade + i] * Math.cos(t) + data[i] * Math.sin(t);
      }
    }
    return { start: fade / buffer.sampleRate, end: end / buffer.sampleRate };
  }

  // Each song gets its own volume knob so they can fade into each other.
  const tracks = {};
  function load(name, data) {
    const volume = context.createGain();
    volume.gain.value = 0;
    volume.connect(gain);
    const track = (tracks[name] = { volume, buffer: null, loop: null, source: null });
    return fetch(data)
      .then((response) => response.arrayBuffer())
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => {
        track.buffer = buffer;
        track.loop = makeSeamless(buffer);
      })
      .catch((error) => console.error("Music could not be loaded", error));
  }

  function play(track) {
    track.source?.stop();
    const source = (track.source = context.createBufferSource());
    source.buffer = track.buffer;
    source.loop = true;
    source.loopStart = track.loop.start;
    source.loopEnd = track.loop.end;
    source.connect(track.volume);
    source.start();
  }

  const ready = Promise.all([load("menu", MUSIC_TRACK), load("game", GAME_TRACK)]);

  // Browsers only allow sound after the player clicks or presses a key.
  const unlock = () => context.state !== "running" && context.resume();
  document.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock, true);   // runs even during the loading screen
  // Music keeps playing in another tab; only the game itself pauses (see game.js).

  // Follow what is happening on screen: menu song in the menu, game song in a run.
  let target = 0, current = null;
  setInterval(() => {
    const mode = Game.status()?.mode;
    const name = mode ? "game" : "menu";
    if (name !== current && tracks[name].buffer) {
      play(tracks[name]);                  // the new song starts from its beginning
      current = name;
    }
    const place = !mode ? "menu" : mode === "playing" || mode === "dying" ? "wave" : "shop";
    target = (document.querySelector("#music").value / 100) * LOUDNESS[place];
    gain.gain.setTargetAtTime(target, context.currentTime, 0.4);
    for (const [key, track] of Object.entries(tracks)) {
      track.volume.gain.setTargetAtTime(key === current ? 1 : 0, context.currentTime, 0.4);
    }
  }, 150);
  gain.gain.value = 0;

  // Used for testing.
  return { ready, info: () => ({ state: context.state, song: current, loop: tracks[current]?.loop, target }) };
})();
