// Typer Hunter gameplay. Everything is drawn on a 1344 x 756 canvas (same grid as the art).
const Game = (() => {
  const W = 1344, H = 756;                          // canvas size
  const HUNTER = { x: 290, y: 560, scale: 1.4 };    // where his feet are
  const MUZZLE = { x: 418, y: 408 };                // where the laser starts
  const REACH_X = 410;                              // a boar this close = you die
  
  // Sprite sheets: cell size, the anchor height inside a cell, and drawing size.
  const SHEETS = {
    hunter: { cw: 212, ch: 199, anchor: 180 },
    king: { cw: 212, ch: 199, anchor: 182, scale: 1.75 },
    kingmoves: { cw: 212, ch: 199, anchor: 180, scale: 1.75 },
    minion: { cw: 212, ch: 199, anchor: 174, scale: 0.9 },
    boar:   { cw: 212, ch: 199, anchor: 180, scale: 1.1 },   // anchor = feet
    bat:    { cw: 210, ch: 225, anchor: 112, scale: 0.8 },   // anchor = body centre
    mummy:  { cw: 198, ch: 292, anchor: 278, scale: 0.95 },  // anchor = feet
    barricade: { cw: 202, ch: 263, anchor: 240, scale: 0.98 },
    redhog:  { cw: 212, ch: 199, anchor: 180, scale: 1.2 },
  };
  const HOVER_X = 560;          // where bats stop in front of you
  const HOVER_TIME = 1.5;       // seconds a bat hovers before diving
  const DIVE_TIME = 0.5;        // seconds the dive takes
  const FALL_TIME = 1.2;        // mummy collapsing...
  const RISE_TIME = 0.9;        // ...and getting back up
  const STAGGER_TIME = 0.5;     // red hog recovering after a hit
  const KNOCKBACK = 220;        // how far a wounded mummy is thrown back

  // Power up: Thunder Strike
  // Words without a mistake to fill the bar: 5 for the first Thunder Strike,
  // then 5 more after every strike you use, up to 25.
  const chargeNeeded = () => Math.min(25, 5 + s.strikes * 5);
  const STRIKE_TARGETS = 5;
  const WIND_UP = 0.6;          // lightning builds up...
  const STRIKE_TIME = 1.2;      // ...then it strikes, with thunder, until here

  // Creature sounds: only the first of each kind in a wave speaks up.
  const VOICES = { boar: ["hog", 0.6], redhog: ["redhog", 0.8], bat: ["bat", 0.6], mummy: ["zombie", 0.6] };
  const VOICE_GAP = 2;          // seconds between two creature sounds
  const HISS_GAP = 0.5;         // every small snake hisses, but not all at once
  // Boss: the Snake King
  const BOSS_WAVE = 16;
  const BOSS_HP = 20;              // one point per word typed
  const RETREAT_AT = [10, 3];      // he leaves at 50% and 15% and sends a horde
  const KING_X = 1070;             // where he takes his stand
  const KING_BACK = 1210;          // as far as a hit can throw him
  const KING_KNOCKBACK = 90;       // a correct word throws him back
  const KING_STEP = 70;            // a typo brings him this much closer
  const KING_PACE = 0.3;          // his own approach, as a share of a hog's speed
  const RECOIL_TIME = 0.5;         // and he reels for a moment
  const LEAP_TIME = 0.8;           // he hops to another height
  const KING_SPOTS = [595, 640, 695];   // heights he slithers between
  const CAST_TIME = 4;             // seconds between his moves
  const KING_DEATH = 2.6;
  const BOSS_GOLD = 40;            // added to the wave's gold bag
  // One horde for each retreat: the first is the easier one.
  const HORDES = [
    ["boar", "boar", "minion", "bat", "boar", "minion", "mummy", "boar", "bat", "minion", "boar"],
    ["boar", "minion", "bat", "boar", "redhog", "minion", "mummy", "boar", "bat", "minion",
     "boar", "bat", "redhog", "minion", "mummy", "boar", "bat", "boar"],
  ];
  const HORDE_GAP = [1.5, 1.1];    // seconds between arrivals in each horde

  // Score lost for mistakes. The blow that kills you costs nothing.
  const TYPO_POINTS = 10;
  const HEART_POINTS = 100;
  const BAR = { x: 544, y: 90, w: 256, h: 24 };
  const LANES = [460, 575, 665];                    // ledge, middle, front
  const LUNGE = 35;                                 // how far a wrong key pushes boars forward
  const RAGE_TIME = 0.6;                            // seconds they stay red and shaking

  // ---------- Health and economy ----------
  const MAX_HEARTS = 3;
  const MAX_BARRICADES = 2;
  const SHOP_TIME = 10;                     // seconds the shop stays open between waves
  const SLOTS = [500, 640];                 // where barricades stand (inner first)
  const BARRICADE_Y = 652;
  // Gold carried by the last enemy of a wave. Nothing in wave 1, so no head start.
  const coinDrop = (wave) => (wave < 2 ? 0 : Math.min(40, 10 + (wave - 2) * 2));
  const FREE_TYPOS = 2;                     // typos per wave that cost nothing
  const TYPO_COST = 1;                      // gold lost per extra typo
  const HEART_COST = 5;                     // gold lost per heart lost
  const SHOP = {
    barricade: { price: 20 },
    upgrade:   { price: 20 },          // level 1 wall -> level 2 (takes 2 hits)
    half:      { price: 10, heal: 0.5 },
    one:       { price: 18, heal: 1 },
    two:       { price: 32, heal: 2 },
    full:      { price: 45, heal: MAX_HEARTS },
  };

  // On phones the on-screen keyboard covers the bottom, so the ground is drawn higher up.
  const LIFT = TOUCH ? 110 : 0;
  const ENTER = TOUCH ? "" : " (Enter)";

  const canvas = document.querySelector("#canvas");
  const ctx = canvas.getContext("2d");
  const typingBox = document.querySelector("#typing");
  const panel = document.querySelector("#panel");
  const shop = document.querySelector("#shop");

  const images = {};
  for (const [name, src] of Object.entries(ASSETS)) {
    images[name] = new Image();
    images[name].src = src;
  }

  // The coin picture for the shop's price tags (used by style.css).
  shop.style.setProperty("--coin", `url("${ASSETS.coin}")`);

  // Put the potion pictures on the shop buttons.
  for (const icon of shop.querySelectorAll("[data-icon]")) icon.src = ASSETS[icon.dataset.icon];

  let s = null;        // all the data of the current run
  let frameId = null;

  // ---------- Level map ----------
  // The map has 9 levels. All 16 waves together are the first one, stage 1-1.
  const LEVEL = 0;
  // Stars for a finished level: clearing it, keeping your hearts, typing cleanly.
  const STAR_HEARTS = 3;           // hearts you may lose over the whole level
  const STAR_TYPOS = 32;           // typos you may make over the whole level
  // Where each stage sits on the map picture (1672 x 941): [x, y of the badge, y of its stars].
  const NODES = [[320, 715, 743], [442, 545, 570], [370, 382, 410], [572, 265, 290], [804, 272, 296],
    [1041, 505, 530], [929, 638, 664], [1202, 400, 426], [1450, 300, 330]];
  const START_SPOT = [130, 750];
  const MAP_WAIT = 0.8;            // seconds before Enter is accepted, so it isn't skipped by accident

  const levelMap = document.querySelector("#map");
  const marker = levelMap.querySelector("#map-hunter");
  const mapSound = levelMap.querySelector("#map-sound");
  levelMap.querySelector("#map-picture").src = ASSETS.levelmap;
  marker.style.backgroundImage = `url(${ASSETS.hunter})`;

  const percent = (x, y) => ({ left: `${(x / 1672) * 100}%`, top: `${(y / 941) * 100}%` });

  function place(element, x, y) {
    Object.assign(element.style, percent(x, y));
    return element;
  }

  // Best stars per level, kept between games.
  let record = NODES.map(() => 0);
  DB.getProgress().then((saved) => saved && (record = saved)).catch(console.error);

  function rateLevel() {
    s.earned = 1 + (s.levelHearts <= STAR_HEARTS) + (s.levelTypos <= STAR_TYPOS);
    if (s.test) return;                       // test runs don't count
    record[LEVEL] = Math.max(record[LEVEL], s.earned);
    DB.saveProgress(record).catch(console.error);
  }

  // Shows the map. `cleared` is the stage just finished, or null for a new game.
  function showMap(cleared, after) {
    s.mode = "map";
    s.mapWait = MAP_WAIT;
    s.afterMap = after;
    s.target = null;

    const next = cleared === null ? LEVEL : cleared + 1;
    const shown = [...record];
    if (cleared !== null) shown[cleared] = Math.max(shown[cleared], s.earned);
    const nodes = levelMap.querySelector("#map-nodes");
    nodes.replaceChildren();
    NODES.forEach(([x, y, starY], stage) => {
      const earned = shown[stage];
      if (stage === next) nodes.append(place(document.createElement("i"), x, y));   // pulsing ring
      if (!earned) return;
      const stars = document.createElement("span");
      stars.className = stage === cleared ? "stars fresh" : "stars";
      stars.innerHTML = [0, 1, 2].map((i) => `<b class="${i < earned ? "on" : ""}" style="animation-delay:${0.3 + i * 0.25}s">★</b>`).join("");
      nodes.append(place(stars, x, starY));
    });

    const total = shown.reduce((sum, n) => sum + n, 0);
    levelMap.querySelector("#map-total").textContent = `★ ${total} / 27`;
    levelMap.querySelector("#map-title").textContent =
      cleared === null ? "Your hunt begins!" : `Stage 1-${cleared + 1} cleared!  ${"★".repeat(s.earned)}${"☆".repeat(3 - s.earned)}`;
    levelMap.querySelector("#map-go").textContent =
      cleared === null ? `Play stage 1-${next + 1} ▶${ENTER}` : `See your results ▶${ENTER}`;

    // The hunter walks from where he was to the next stage.
    const [fromX, fromY] = cleared === null ? START_SPOT : NODES[cleared];
    const [toX, toY] = cleared === null ? START_SPOT : NODES[next];
    marker.style.transition = "none";
    place(marker, fromX, fromY);
    mapSound.hidden = true;
    levelMap.hidden = false;
    void marker.offsetWidth;                    // apply the start position before moving
    marker.style.transition = "";
    place(marker, toX, toY);

    document.querySelector("#pause").hidden = true;
    typingBox.blur();
  }

  function closeMap() {
    if (!s || s.mode !== "map" || s.mapWait > 0) return;
    levelMap.hidden = true;
    document.querySelector("#pause").hidden = false;
    if (s.afterMap === "won") return end("won", "Stage 1-1 Complete!");
    s.mode = "playing";
    focusTyping();
  }

  levelMap.querySelector("#map-go").addEventListener("click", closeMap);
  // The gear on the map opens the volume sliders.
  levelMap.querySelector("#map-gear").addEventListener("click", () => {
    mapSound.hidden = !mapSound.hidden;
    for (const name of ["music", "sfx"]) mapSound.querySelector(`#map-${name}`).value = document.querySelector(`#${name}`).value;
  });
  for (const name of ["music", "sfx"]) {
    const slider = mapSound.querySelector(`#map-${name}`);
    slider.addEventListener("input", () => {
      const main = document.querySelector(`#${name}`);
      main.value = slider.value;
      main.dispatchEvent(new Event("input"));
    });
  }

  // ---------- Starting and stopping ----------
  // Called with nothing for a new game, or with a save to continue.
  function start(save) {
    const fresh = !save;
    save ??= {};
    stop();
    s = {
      id: save.id,
      run: save.run ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,   // one scoreboard entry per run
      wave: save.wave ?? 1,
      score: save.score ?? 0,
      kills: save.kills ?? 0,
      chars: save.chars ?? 0,
      time: save.time ?? 0,
      best: save.best ?? 0,          // longest streak of the run
      test: save.test ?? false,      // testing: you cannot die
      boss: null, notice: null, lost: null,
      levelTypos: save.levelTypos ?? 0, levelHearts: save.levelHearts ?? 0,   // for the stars
      streak: 0,
      strikes: save.strikes ?? 0, charge: save.charge ?? 0, shownCharge: 0, strike: null, powerUp: 0,
      hearts: save.hearts ?? MAX_HEARTS,
      coins: save.coins ?? 0,
      barricades: [],    // { slot, hp: its level (hits left), hit: seconds since it broke, struck }
      shopTime: 0, hurt: 0,
      mode: "playing",   // playing | shop | paused | dying | over
      enemies: [], beams: [], target: null, used: new Set(),
      typeAnim: 0, deathTime: 0, clock: 0,
    };
    // Saves hold one level per wall; older saves only hold how many walls there were.
    const walls = Array.isArray(save.barricades) ? save.barricades : Array(save.barricades ?? 0).fill(1);
    walls.forEach(addBarricade);
    startWave();
    panel.hidden = true;
    shop.hidden = true;
    levelMap.hidden = true;
    document.querySelector("#pause").hidden = false;
    focusTyping();
    if (fresh) showMap(null, "play");     // a new game opens on the map
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      update(dt);
      draw();
      frameId = requestAnimationFrame(loop);
    };
    frameId = requestAnimationFrame(loop);
  }

  function stop() {
    cancelAnimationFrame(frameId);
    s = null;
  }

  // The wave's gold, after taking off penalties for how you played it.
  function payWave() {
    const base = coinDrop(s.wave) + (s.wave === BOSS_WAVE ? BOSS_GOLD : 0);
    if (!base) return (s.report = "");
    if (!s.bag) return (s.report = `Wave ${s.wave}: the gold carrier was not typed, so no gold.`);
    const typoCut = Math.max(0, s.typos - FREE_TYPOS) * TYPO_COST;
    const heartCut = s.heartsLost * HEART_COST;
    const earned = Math.max(0, base - typoCut - heartCut);
    s.coins += earned;
    s.report = `Wave ${s.wave}: ${base} gold - ${typoCut} (${s.typos} typos) - ${heartCut} (${s.heartsLost} hearts lost) = ${earned}`;
  }

  function startWave() {
    Object.assign(s, { typos: 0, heartsLost: 0, bag: false });
    // Snapshot taken at the start of the wave: this is what "Save Game" stores.
    s.checkpoint = {
      wave: s.wave, score: s.score, kills: s.kills, chars: s.chars, time: s.time,
      hearts: s.hearts, coins: s.coins, barricades: standing().sort((a, b) => a.slot - b.slot).map((b) => b.hp), charge: s.charge, strikes: s.strikes, run: s.run, best: s.best, test: s.test,
      levelTypos: s.levelTypos, levelHearts: s.levelHearts,
    };
    s.queue = waveEnemies(s.wave);
    s.boss = null;
    if (s.wave === BOSS_WAVE) spawnKing();
    s.spawnIn = 1.6;
    s.banner = 1.6;
    s.voiced = new Set();     // creature kinds already heard this wave
    s.voiceWait = 0;
    s.hissWait = 0;
  }

  // ---------- Waves ----------
  // How many [hogs, bats, mummies] each wave has.
  function waveCounts(wave) {
    const first = [[3, 0, 0], [5, 0, 0], [5, 0, 0], [5, 2, 0], [6, 3, 0], [6, 4, 0], [7, 4, 0], [5, 3, 1]];
    if (wave <= first.length) return first[wave - 1];
    const extra = wave - first.length;
    return [
      Math.min(14, 5 + Math.ceil(extra / 2)),
      Math.min(10, 3 + Math.floor(extra / 2)),
      Math.min(3, 1 + Math.floor(extra / 4)),
    ];
  }

  function waveEnemies(wave) {
    if (wave === BOSS_WAVE) return [];         // the Snake King fights alone, until he calls a horde
    const [hogs, bats, mummies] = waveCounts(wave);
    const list = [...Array(hogs).fill("boar"), ...Array(bats).fill("bat")];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    const reds = wave < 10 ? 0 : Math.min(3, 1 + Math.floor((wave - 10) / 3));
    for (let i = 0; i < reds; i++) list.splice(Math.floor(list.length * (i + 0.5) / reds), 0, "redhog");
    // Wave 4 opens with hogs so the first bat is not a total surprise.
    if (wave === 4) list.sort((a, b) => (a === "bat") - (b === "bat"));
    for (let i = 0; i < mummies; i++) list.splice(Math.floor(list.length * (i + 1) / (mummies + 1)), 0, "mummy");
    return list;
  }

  // Mix of word levels for each wave: [easy, medium, hard, expert] chances.
  function wordMix(wave) {
    if (wave <= 2) return [1, 0, 0, 0];
    if (wave === 3) return [0, 1, 0, 0];       // same hogs, longer words
    if (wave <= 5) return [0.5, 0.5, 0, 0];
    if (wave <= 9) return [0.2, 0.5, 0.3, 0];
    if (wave <= 14) return [0, 0.35, 0.45, 0.2];
    return [0, 0.15, 0.4, 0.45];
  }

  // Boars get faster every wave, with no last wave (the climb eases a little after 15).
  function waveSpeed(wave) {
    return 48 + Math.min(wave, 15) * 7 + Math.max(0, wave - 15) * 3;
  }

  const alive = () => s.enemies.filter((e) => !e.dead);
  // Can this enemy be typed right now?
  const busy = (e) => ["fall", "rise", "stagger", "recoil", "enter", "retreat", "away"].includes(e.state);
  const targetable = (e) => !e.dead && !e.doomed && e.x < W && !busy(e);

  const SHORT_WORDS = [...WORDS.easy, ...WORDS.medium].filter((word) => word.length <= 6);

  const HORDE_WORDS = SHORT_WORDS.filter((word) => word.length <= 5);

  function pickWord(kind, level) {
    // The king's horde (and a red hog's later words in it) use 5 letters at most.
    const horde = s.boss && kind !== "king" && (s.boss.state === "away" || kind === "redhog");
    if (kind === "king") level = 2;
    if (level === undefined) {
      let roll = Math.random();
      level = Math.max(0, wordMix(s.wave).findIndex((chance) => (roll -= chance) < 0));
      if (kind === "bat") level = 0;                      // bats are quick: 4 letters at most
      if (kind === "mummy") level = Math.max(level, 1);   // mummies: longer words
      if (kind === "redhog") level = 0;                   // it is very fast at first
    }
    const pool = horde ? HORDE_WORDS : kind === "minion" ? SHORT_WORDS : [WORDS.easy, WORDS.medium, WORDS.hard, WORDS.expert][level];
    // No two enemies start with the same letter, and words don't repeat in a run.
    const taken = new Set(alive().map((e) => e.word[0]));
    for (let tries = 0; tries < 200; tries++) {
      const word = pool[Math.floor(Math.random() * pool.length)];
      if (!taken.has(word[0]) && !s.used.has(word)) {
        s.used.add(word);
        return word;
      }
    }
    return null; // try again on the next frame
  }

  function spawn(kind, carrier) {
    const word = pickWord(kind);
    if (!word) return false;
    const enemy = {
      kind, word, typed: 0, x: W + 90,
      // Long words move a bit slower so there is time to type them.
      speed: waveSpeed(s.wave) * (0.9 + Math.random() * 0.2) * (1 - Math.max(0, word.length - 4) * 0.035),
      age: Math.random(), dead: false, deadTime: 0, rage: 0, lunge: 0,
      state: "move", timer: 0,
      coins: carrier ? coinDrop(s.wave) : 0,
    };
    if (kind === "boar") {
      enemy.lane = s.lastLane === undefined ? 2 : (s.lastLane + 1 + Math.floor(Math.random() * 2)) % 3;
      s.lastLane = enemy.lane;
      enemy.y = LANES[enemy.lane];
    } else if (kind === "redhog") {
      enemy.lane = 2;
      enemy.y = LANES[2];
      enemy.base = waveSpeed(s.wave);     // a normal hog's speed
      enemy.speed = enemy.base * 2;
      enemy.lives = 3;
    } else if (kind === "minion") {
      enemy.y = LANES[1 + Math.floor(Math.random() * 2)];
      enemy.speed *= 0.8;
    } else if (kind === "bat") {
      enemy.speed *= 3.6;
      enemy.startY = enemy.y = 250 + Math.random() * 190;
      enemy.hoverX = HOVER_X + Math.random() * 90 - 30;
    } else {
      enemy.lane = 1;
      enemy.y = 640;
      enemy.speed = waveSpeed(s.wave) * 0.55;   // a slow shamble (3.5x after it revives)
      enemy.lives = 2;
    }
    s.enemies.push(enemy);
    return true;
  }

  // ---------- Boss ----------
  function spawnKing() {
    const king = {
      kind: "king", word: pickWord("king"), typed: 0, x: W + 190, y: 668,
      speed: waveSpeed(s.wave) * KING_PACE, ground: 668, age: 0, dead: false, deadTime: 0, rage: 0, lunge: 0,
      state: "enter", timer: 0, push: 0, hp: BOSS_HP, phase: 0, cast: 2.5, turn: 0,
      coins: coinDrop(s.wave),
    };
    s.enemies.push(king);
    s.boss = king;
  }

  const notice = (words) => (s.notice = { words, time: 2.6 });

  // His venom carries numbers instead of words.
  function spit(king, delay) {
    if (alive().filter((e) => e.kind === "venom").length >= 2) return;
    if (delay === 0) playSample("venom", 0.5);
    const taken = new Set(alive().filter((e) => e.kind === "venom").map((e) => e.word[0]));
    let word;
    do word = String(Math.floor(Math.random() * 100)).padStart(2, "0");
    while (taken.has(word[0]));
    s.enemies.push({
      kind: "venom", word, typed: 0, x: king.x - 110 + delay, y: king.y - 235 - delay * 0.6,
      speed: waveSpeed(s.wave) * 1.1, age: 0, dead: false, deadTime: 0, rage: 0, lunge: 0,
      state: "move", timer: 0, coins: 0,
    });
  }

  // Skill: call up small snakes.
  function summon(king) {
    const room = 2 - alive().filter((e) => e.kind === "minion").length;
    for (let i = 0; i < room; i++) {
      if (!spawn("minion", false)) break;
      s.enemies[s.enemies.length - 1].x = W + 40 + i * 120;   // always from the back, in a line
    }
    if (room > 0) notice("MINIONS, ATTACK!");
  }

  function moveKing(e, dt, rush) {
    if (e.push > 0) {                                  // thrown back by a hit
      const slide = Math.min(e.push, 500 * dt);
      e.push -= slide;
      e.x = Math.max(e.x, Math.min(KING_BACK, e.x + slide));
    }
    if (e.state === "enter") {
      e.x -= 260 * dt;
      if (e.x <= KING_X) Object.assign(e, { x: KING_X, state: "move" });
      if (!e.rattled && e.x < W) {
        e.rattled = true;
        playSample("rattle", 0.7);
      }
    } else if (e.state === "recoil") {
      e.x -= rush;
      e.y += (e.ground - e.y) * Math.min(1, dt * 10);  // a hit knocks him out of a leap
      if (e.timer >= RECOIL_TIME) e.state = "move";
    } else if (e.state === "retreat") {
      e.x += 420 * dt;
      if (e.x > W + 220) {
        e.state = "away";
        s.queue.push(...HORDES[e.phase - 1]);
        s.spawnIn = 0.3;
      }
    } else if (e.state === "away") {
      // He comes back once the whole horde is beaten.
      if (!s.queue.length && alive().length === 1) {
        Object.assign(e, { state: "enter", rattled: false, x: W + 190, y: e.ground, cast: 2, word: pickWord("king") || e.word });
        notice("THE SNAKE KING RETURNS!");
      }
    } else {
      // He keeps coming, weaving back and forth as he does.
      e.x -= e.speed * dt + rush + Math.sin(e.age * 2.3) * 55 * dt;
      if (e.state === "leap") {
        const t = Math.min(1, e.timer / LEAP_TIME);
        e.y = e.from + (e.ground - e.from) * t - Math.sin(t * Math.PI) * 120;
        if (t >= 1) e.state = "move";
      } else {
        e.y += (e.ground - e.y) * Math.min(1, dt * 1.5);
        // Spit venom, hop, call minions, hop again.
        if ((e.cast -= dt) <= 0) {
          e.cast = CAST_TIME;
          const act = e.turn++ % 4;
          if (act === 0) {
            spit(e, 0);
            if (e.phase > 0) spit(e, 110);
          } else if (act === 2) summon(e);
          else {
            const spots = KING_SPOTS.filter((y) => Math.abs(y - e.ground) > 20);
            Object.assign(e, { state: "leap", timer: 0, from: e.y, ground: spots[Math.floor(Math.random() * spots.length)] });
          }
        }
      }
      if (e.x <= stopLine(520)) {                      // he bites, then pulls back
        strikeHunter();
        Object.assign(e, { state: "recoil", timer: 0, push: KING_X - e.x });
      }
    }
  }

  function damageKing(e, amount) {
    const floor = RETREAT_AT[e.phase] ?? 0;            // a retreat can't be skipped
    e.hp = Math.max(floor, e.hp - amount);
    Object.assign(e, { typed: 0, rage: 0, lunge: 0, timer: 0 });
    if (e.hp === 0) {
      e.dead = true;
      s.score += 2000;
      s.queue = [];
      for (const other of alive()) defeat(other);      // his followers fall with him
      s.target = null;
      playSample("kingdeath", 1);
      defeat(e);
      notice("THE SNAKE KING IS SLAIN!");
    } else if (e.hp === floor) {
      e.phase++;
      e.state = "retreat";
      e.push = 0;
      notice("THE KING RETREATS! BEAT THE HORDE!");
    } else {
      e.state = "recoil";
      e.push = KING_KNOCKBACK;
      e.word = pickWord("king") || e.word;
    }
  }

  // Moves one living enemy. Returns true when it has got you.
  function move(e, dt) {
    const rush = Math.min(e.lunge, 250 * dt);   // slide a lunge in, don't teleport
    e.lunge -= rush;
    e.age += dt;
    e.timer += dt;

    if (e.kind === "king") {
      moveKing(e, dt, rush);
      return false;
    }
    if (e.kind === "venom") {                          // flies straight at you
      const dx = HUNTER.x + 40 - e.x, dy = HUNTER.y - 110 - e.y;
      const left = Math.hypot(dx, dy), step = e.speed * dt + rush * 0.5;
      e.x += (dx / left) * step;
      e.y += (dy / left) * step;
      return left <= step + 25 || (front() && e.x <= stopLine(0));
    }
    if (e.kind === "minion") {
      e.x -= e.speed * dt + rush;
      return e.x <= stopLine(469);
    }

    if (e.kind === "redhog") {
      if (e.state === "stagger") {
        if (e.timer >= STAGGER_TIME) e.state = "move";
        return false;
      }
      e.x -= e.speed * dt + rush;
      return e.x <= stopLine(469);
    }

    if (e.kind === "boar") {
      e.x -= e.speed * dt + rush;
      // Hogs on the ledge jump down as they get close.
      if (e.lane === 0) {
        const t = Math.min(1, Math.max(0, (820 - e.x) / 180));
        e.y = LANES[0] + (LANES[1] - LANES[0]) * t - Math.sin(t * Math.PI) * 60;
      }
      return e.x <= stopLine(469);
    }

    if (e.kind === "bat") {
      if (e.state === "move") {
        e.x -= e.speed * dt + rush;
        e.y = e.startY + Math.sin(e.age * 6) * 18;
        if (e.x <= e.hoverX) Object.assign(e, { x: e.hoverX, state: "hover", timer: 0 });
      } else if (e.state === "hover") {
        e.timer += rush / 100;                    // a wrong key shortens the wait
        e.y += Math.sin(e.age * 14) * 40 * dt;
        if (e.timer >= HOVER_TIME) Object.assign(e, { state: "dive", timer: 0, fromX: e.x, fromY: e.y });
      } else {
        e.timer += rush / 100;
        const t = Math.min(1, e.timer / DIVE_TIME);
        e.x = e.fromX + (330 - e.fromX) * t;
        e.y = e.fromY + (450 - e.fromY) * t * t;  // swoops down faster and faster
        return t >= 1;
      }
      return false;
    }

    // Mummy
    if (e.push > 0) {                             // sliding backwards after a hit
      const slide = Math.min(e.push, 550 * dt);
      e.push -= slide;
      e.x = Math.max(e.x, Math.min(W - 90, e.x + slide));   // never off the screen
    }
    if (e.state === "fall" && e.timer >= FALL_TIME) {
      Object.assign(e, { state: "rise", timer: 0 });
      playSample("zombie", 0.7);                  // it groans as it gets back up
    }
    else if (e.state === "rise" && e.timer >= RISE_TIME) Object.assign(e, { state: "move", timer: 0 });
    else if (e.state === "move") e.x -= e.speed * dt + rush;
    return e.state === "move" && e.x <= stopLine(455);
  }

  // ---------- Typing ----------
  function type(letter) {
    if (!s || s.mode !== "playing") return;
    letter = letter.toLowerCase();
    if (!/^[a-z0-9]$/.test(letter)) return;

    if (!s.target) {
      s.target = s.enemies.find((e) => targetable(e) && e.word[0] === letter) || null;
      if (!s.target) return miss();
    }
    const enemy = s.target;
    if (enemy.word[enemy.typed] !== letter) return miss();

    enemy.typed++;
    s.chars++;
    s.typeAnim = 0.35;
    click();
    if (enemy.typed === enemy.word.length) hit(enemy);
  }

  function penalty(points) {
    const taken = Math.min(points, s.score);
    if (!taken) return;
    s.score -= taken;
    s.lost = { points: taken, time: 0.9 };
  }

  function miss() {
    s.streak = 0;
    s.typos++;
    penalty(TYPO_POINTS);
    drainCharge();
    for (const b of s.enemies) {
      if (!targetable(b) || b.kind === "king") continue;
      b.rage = RAGE_TIME;
      b.lunge = Math.min(LUNGE * 2, b.lunge + LUNGE);
    }
    const king = s.boss;
    if (king && !king.dead && ["move", "leap", "recoil"].includes(king.state)) {
      king.rage = RAGE_TIME;
      king.lunge = Math.min(KING_STEP * 2, king.lunge + KING_STEP);
    }
    buzz();
  }

  // Where the laser strikes each kind of enemy.
  const bodyY = (e) => e.y - { boar: 65, redhog: 70, bat: 0, mummy: 130, minion: 55, king: 180, venom: 0 }[e.kind];

  // A word was completed.
  function hit(e) {
    s.target = null;
    s.kills++;
    s.streak++;
    s.best = Math.max(s.best, s.streak);
    if (s.charge < chargeNeeded() && ++s.charge === chargeNeeded()) {
      s.powerUp = 1.4;                                   // POWER UP!
      beep(200, 0.7, "sawtooth", 0.25, 1400);
      crackle(0.5, 0.25);
    }
    s.score += e.word.length * 10 * (1 + Math.floor(s.streak / 5));
    s.beams.push({ x: e.x, y: bodyY(e), life: 0.35 });
    playSample("laser", 0.3);

    if (e.kind === "king") {
      damageKing(e, 1);
    } else if (e.kind === "mummy" && e.lives > 1) {
      // First defeat: it collapses, gets back up with a new word and charges.
      e.lives--;
      Object.assign(e, { state: "fall", timer: 0, typed: 0, rage: 0, lunge: 0, push: KNOCKBACK });
      e.speed *= 3.5;
      e.word = pickWord("mummy", 1) || e.word;
    } else if (e.kind === "redhog" && e.lives > 1) {
      // First hit: back to normal speed. Second hit: half speed.
      e.lives--;
      Object.assign(e, { state: "stagger", timer: 0, typed: 0, rage: 0, lunge: 0 });
      e.speed = e.base * (e.lives === 2 ? 1 : 0.5);
      e.word = pickWord("redhog", 1) || e.word;
    } else {
      defeat(e);
    }
  }

  function defeat(e) {
    e.dead = true;
    if (e.coins) {
      s.bag = true;    // paid when the wave ends
      s.pickup = { x: e.x, y: bodyY(e), life: 1.2 };
      playSample("coin", 0.9);
    }
  }

  // ---------- Power up: Thunder Strike ----------
  // A mistake or a lost heart empties the bar, unless it is already full.
  function drainCharge() {
    if (s.charge < chargeNeeded()) s.charge = 0;
  }

  function thunderStrike() {
    if (!s || s.mode !== "playing" || s.strike || s.charge < chargeNeeded()) return;
    const targets = alive()
      .filter((e) => e.x < W && !e.doomed && !["enter", "retreat"].includes(e.state))
      .sort((a, b) => Math.hypot(a.x - HUNTER.x, a.y - HUNTER.y) - Math.hypot(b.x - HUNTER.x, b.y - HUNTER.y))
      .slice(0, STRIKE_TARGETS);
    if (!targets.length) return;          // nothing to hit: keep the charge
    s.charge = 0;
    s.strikes++;                          // the next bar is longer
    s.powerUp = 0;
    for (const e of targets) {
      e.doomed = true;                    // stunned until the lightning hits
      e.rage = 0;
    }
    if (targets.includes(s.target)) s.target = null;
    s.strike = { time: 0, hit: false, points: targets.map((e) => ({ x: e.x, y: bodyY(e) })), targets };
    playSample("lightning", 0.9);
  }

  function updateStrike(dt) {
    s.powerUp = Math.max(0, s.powerUp - dt);
    const strike = s.strike;
    if (!strike) return;
    strike.time += dt;
    if (!strike.hit && strike.time >= WIND_UP) {
      strike.hit = true;
      for (const e of strike.targets) {
        if (e.dead) continue;               // already fell with the king
        s.score += 100;
        if (e.kind === "king") {            // the boss survives: it costs him 2 points
          e.doomed = false;
          damageKing(e, 2);
        } else {
          s.kills++;
          e.state = "move";
          defeat(e);
        }
      }
      playSample("thunder", 0.9);
    }
    if (strike.time >= STRIKE_TIME) s.strike = null;
  }

  // ---------- Barricades and damage ----------
  const standing = () => s.barricades.filter((b) => b.hit === null);

  function addBarricade(level = 1) {
    const used = standing().map((b) => b.slot);
    const slot = SLOTS.findIndex((_, i) => !used.includes(i));
    s.barricades.push({ slot, hp: level, hit: null, struck: null });
  }

  const front = () => standing().sort((a, b) => b.slot - a.slot)[0];  // outermost
  // The wall the next upgrade goes to: the outermost one still at level 1.
  const upgradable = () => standing().filter((b) => b.hp < 2).sort((a, b) => b.slot - a.slot)[0];
  // Ground enemies stop at the outer barricade; with none, they reach you.
  const stopLine = (reach) => (front() ? SLOTS[front().slot] + 100 : reach);

  // An enemy has arrived. It is used up by its attack.
  function attack(e) {
    e.dead = true;
    e.state = "move";
    if (s.target === e) s.target = null;
    strikeHunter();
  }

  // You take a hit: a barricade soaks it up, otherwise you lose a heart.
  function strikeHunter() {
    const wall = front();
    if (wall) {
      if (wall.hp > 1) {                 // a level 2 wall cracks but holds
        wall.hp--;
        wall.struck = 0;
      } else wall.hit = 0;
      beep(160, 0.35, "square", 0.3, 50);
      return;
    }
    s.hearts = Math.max(s.test ? 1 : 0, s.hearts - 1);
    s.hurt = 0.6;
    s.heartsLost++;
    drainCharge();
    s.streak = 0;
    playSample("fall", 0.8);
    if (s.hearts > 0) {
      penalty(HEART_POINTS);
      oofs = (oofs % 5) + 1;               // a different "oof" each time
      playSample(`oof${oofs}`, 0.8);
    } else {
      playSample("death", 1);
      s.mode = "dying";
      s.target = null;
    }
  }

  // ---------- Shop ----------
  function openShop() {
    s.mode = "shop";
    s.shopTime = SHOP_TIME;
    s.target = null;
    shop.hidden = false;
    document.querySelector("#pause").hidden = true;
    typingBox.blur();
    refreshShop();
  }

  function canBuy(name) {
    if (s.coins < SHOP[name].price) return false;
    if (name === "barricade") return standing().length < MAX_BARRICADES;
    if (name === "upgrade") return !!upgradable();
    return s.hearts < MAX_HEARTS;
  }

  // What the price tag on a card says.
  function priceTag(name) {
    const { price } = SHOP[name];
    if (name === "barricade" && standing().length >= MAX_BARRICADES) return "Max placed";
    if (name === "upgrade" && !upgradable()) return standing().length ? "Max level" : "Buy a wall first";
    if (SHOP[name].heal && s.hearts >= MAX_HEARTS) return "Hearts full";
    if (s.coins < price) return `${price} gold (need ${price - s.coins})`;
    return `Buy · ${price} gold`;
  }

  function refreshShop() {
    const set = (id, value) => (shop.querySelector(id).textContent = value);
    set("#earnings", s.report);
    set("#gold", s.coins);
    set("#hp", `${s.hearts} / ${MAX_HEARTS}`);
    set("#walls", `${standing().length} / ${MAX_BARRICADES}`);
    for (const card of shop.querySelectorAll(".card")) {
      card.disabled = !canBuy(card.dataset.shop);
      card.querySelector(".price").textContent = priceTag(card.dataset.shop);
    }
  }

  function buy(name) {
    if (!s || s.mode !== "shop") return;
    if (name === "skip") return closeShop();
    if (!canBuy(name)) return;
    s.coins -= SHOP[name].price;
    if (name === "barricade") addBarricade();
    else if (name === "upgrade") Object.assign(upgradable(), { hp: 2, struck: null });
    else s.hearts = Math.min(MAX_HEARTS, s.hearts + SHOP[name].heal);
    beep(700, 0.15, "triangle", 0.25, 1200);
    const card = shop.querySelector(`[data-shop="${name}"]`);
    card.classList.remove("bought");
    void card.offsetWidth;          // restart the little pop animation
    card.classList.add("bought");
    refreshShop();
  }

  function closeShop() {
    document.querySelector("#pause").hidden = false;
    shop.hidden = true;
    s.mode = "playing";
    startWave();
    focusTyping();
  }

  // ---------- Game logic ----------
  function update(dt) {
    if (s.mode === "paused") return;
    s.clock += dt;

    // Effects keep counting down even after you fall, so nothing stays red.
    for (const e of s.enemies) e.rage = Math.max(0, e.rage - dt);
    s.hurt = Math.max(0, s.hurt - dt);
    if (s.notice && (s.notice.time -= dt) <= 0) s.notice = null;
    if (s.lost && (s.lost.time -= dt) <= 0) s.lost = null;
    if (s.pickup && (s.pickup.life -= dt) <= 0) s.pickup = null;
    for (const b of s.barricades) {
      if (b.hit !== null) b.hit += dt;
      if (b.struck !== null) b.struck += dt;
    }
    s.barricades = s.barricades.filter((b) => b.hit === null || b.hit < 1.1);

    updateStrike(dt);
    s.shownCharge += (s.charge - s.shownCharge) * Math.min(1, dt * 8);
    for (const beam of s.beams) beam.life -= dt;
    s.beams = s.beams.filter((b) => b.life > 0);
    for (const e of s.enemies) if (e.dead) e.deadTime += dt;
    s.enemies = s.enemies.filter((e) => e.deadTime < (e.kind === "king" ? KING_DEATH + 0.6 : 0.9));

    if (s.mode === "dying") {
      s.deathTime += dt;
      if (s.deathTime > 1.8) end("over", "You were trampled!");
      return;
    }
    if (s.mode === "map") {
      s.mapWait -= dt;
      return;
    }
    if (s.mode === "shop") {
      s.shopTime -= dt;
      shop.querySelector("#countdown").textContent = `Next wave in ${Math.ceil(Math.max(0, s.shopTime))}s`;
      shop.querySelector("#timebar").style.width = `${Math.max(0, s.shopTime / SHOP_TIME) * 100}%`;
      if (s.shopTime <= 0) closeShop();
      return;
    }
    if (s.mode !== "playing") return;

    s.time += dt;
    s.typeAnim = Math.max(0, s.typeAnim - dt);
    s.banner -= dt;
    s.spawnIn -= dt;
    if (s.queue.length && s.spawnIn <= 0 && spawn(s.queue[0], !s.boss && s.queue.length === 1)) {
      s.queue.shift();
      s.spawnIn = s.boss ? HORDE_GAP[Math.max(0, s.boss.phase - 1)] : Math.max(0.9, 3.2 - s.wave * 0.18);
    }

    s.voiceWait -= dt;
    s.hissWait -= dt;
    for (const e of alive()) {
      if (e.doomed) continue;
      if (e.kind === "minion" && !e.hissed && e.x < W && s.hissWait <= 0) {
        e.hissed = true;
        s.hissWait = HISS_GAP;
        playSample("hiss", 0.22);
      }
      if (s.voiceWait <= 0 && e.x < W && VOICES[e.kind] && !s.voiced.has(e.kind)) {
        s.voiced.add(e.kind);
        s.voiceWait = VOICE_GAP;
        playSample(...VOICES[e.kind]);
      }
      if (move(e, dt)) attack(e);
      if (s.mode !== "playing") return;
    }

    if (!s.queue.length && !s.enemies.length && !s.beams.length && !s.strike) {
      payWave();
      s.levelTypos += s.typos;
      s.levelHearts += s.heartsLost;
      // Beating the Snake King finishes the level: show progress on the map.
      if (s.wave === BOSS_WAVE) {
        rateLevel();
        return showMap(LEVEL, "won");
      }
      s.wave++;
      // No shop until you have had a chance to earn gold.
      if (s.wave > 2) openShop();
      else startWave();
    }
  }

  function end(mode, title) {
    s.mode = mode;
    const won = mode === "won";
    document.querySelector("#pause").hidden = true;
    showPanel(title,
      won ? "The Snake King is defeated! Stage 1-2 is coming soon." : "Here is how your hunt went.",
      won ? [["menu", "Main Menu"]] : [["restart", "Restart"], ["menu", "Main Menu"]]);
    // Test runs can't die, so they stay off the scoreboard.
    if (!s.test) recordScore({ run: s.run, streak: s.best, score: s.score, wave: s.wave, words: s.kills, wpm: wpm() });
  }

  function pause() {
    if (!s || s.mode !== "playing") return;
    s.mode = "paused";
    showPanel("Paused", "Saving keeps your progress from the start of this wave.",
      [["resume", "Resume"], ["save", "Save Game"], ["restart", "Restart"], ["menu", "Main Menu"]]);
  }

  function resume() {
    if (!s || s.mode !== "paused") return;
    s.mode = "playing";
    panel.hidden = true;
    focusTyping();
  }

  function showPanel(title, text, buttons) {
    const stats = {
      wave: s.wave, score: s.score, gold: s.coins,
      hearts: `${s.hearts} / ${MAX_HEARTS}`, words: s.kills, wpm: wpm(),
    };
    for (const [key, value] of Object.entries(stats)) panel.querySelector(`#st-${key}`).textContent = value;
    // Volume and the Esc hint only make sense on the pause screen.
    const paused = s.mode === "paused";
    panel.querySelector(".volume").hidden = !paused;
    panel.querySelector(".hint").hidden = !paused;
    for (const name of ["music", "sfx"]) {
      panel.querySelector(`#pause-${name}`).value = document.querySelector(`#${name}`).value;
    }
    panel.dataset.mode = s.mode;
    disarm();
    panel.querySelector("h2").textContent = title;
    panel.querySelector("p").textContent = text;
    for (const button of panel.querySelectorAll("button")) {
      const entry = buttons.find(([action]) => action === button.dataset.action);
      button.hidden = !entry;
      if (entry) button.textContent = button.dataset.label = entry[1];
    }
    panel.querySelector(".record").hidden = true;   // recordScore() shows it after a death
    panel.hidden = false;
    typingBox.blur();
    panel.querySelector("button:not([hidden])").focus();
  }

  // The pause sliders drive the Settings sliders, which save the values.
  for (const name of ["music", "sfx"]) {
    const slider = panel.querySelector(`#pause-${name}`);
    slider.addEventListener("input", () => {
      const main = document.querySelector(`#${name}`);
      main.value = slider.value;
      main.dispatchEvent(new Event("input"));
    });
  }
  panel.querySelector("#pause-sfx").addEventListener("change", () => beep(700, 0.12, "triangle", 0.25));

  // While paused, Restart and Main Menu need a second click.
  function disarm() {
    for (const button of panel.querySelectorAll(".armed")) {
      button.classList.remove("armed");
      button.textContent = button.dataset.label;
    }
  }
  panel.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="restart"], [data-action="menu"]');
    if (!button || s?.mode !== "paused" || button.classList.contains("armed")) return;
    event.stopPropagation();   // don't run the action yet
    disarm();
    button.classList.add("armed");
    button.textContent = "Sure? Unsaved progress is lost";
  });

  // ---------- Drawing ----------
  function sprite(image, kind, frame, row, x, y, scale = SHEETS[kind].scale) {
    // (x, y) is the sheet's anchor point: the feet, or a bat's body
    const { cw, ch, anchor } = SHEETS[kind];
    ctx.drawImage(image, frame * cw, row * ch, cw, ch,
      x - (cw / 2) * scale, y - anchor * scale, cw * scale, ch * scale);
  }

  // A spare canvas used to paint one enemy red without tinting the background.
  const tint = document.createElement("canvas");
  const tintCtx = tint.getContext("2d");

  function angrySprite(e, frame, row = 0) {
    const { cw, ch } = SHEETS[e.kind];
    const strength = e.rage / RAGE_TIME;          // 1 = just angered, 0 = normal again
    const shake = Math.sin(s.clock * 70) * 7 * strength;
    tint.width = cw;                              // resizing also clears it
    tint.height = ch;
    tintCtx.drawImage(images[e.kind], frame * cw, row * ch, cw, ch, 0, 0, cw, ch);
    tintCtx.globalCompositeOperation = "source-atop";
    tintCtx.fillStyle = `rgba(255, 20, 20, ${0.7 * strength})`;
    tintCtx.fillRect(0, 0, cw, ch);
    sprite(tint, e.kind, 0, 0, e.x + shake, e.y);
  }

  function drawKing(e) {
    const show = (sheet, frame, row) => sprite(images[sheet], sheet, frame, row, e.x, e.y);
    if (e.dead) {
      // Reel, collapse, burst apart, then only bones and the crown.
      const steps = [["king", 3, 1], ["king", 4, 1], ["king", 5, 1], ["kingmoves", 4, 1], ["kingmoves", 5, 1]];
      return show(...steps[Math.min(4, Math.floor(e.deadTime / (KING_DEATH / 5)))]);
    }
    const beat = Math.floor(e.age * 4);
    if (e.state === "retreat") return show("kingmoves", Math.floor(e.age * 8) % 4, 0);
    if (e.state === "recoil" && e.hp > BOSS_HP / 2) return show("kingmoves", e.timer < RECOIL_TIME / 2 ? 1 : 2, 0);
    // His look follows his health: healthy, injured, badly wounded, crown lost.
    let frame, row = 0;
    if (e.hp > BOSS_HP / 2) frame = beat % 3;
    else if (e.hp > BOSS_HP * 0.15) frame = 3 + (beat % 3);
    else [frame, row] = [(e.hp > 1 ? 0 : 2) + (beat % 2), 1];
    const shake = e.state === "recoil" ? RAGE_TIME : e.rage;
    // Sway the body from the ground up so he looks like he is slithering.
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.transform(1, 0, Math.sin(e.age * 5) * 0.07, 1 + Math.sin(e.age * 10) * 0.025, 0, 0);
    ctx.translate(-e.x, -e.y);
    if (shake > 0) angrySprite({ ...e, rage: shake }, frame, row);
    else show("king", frame, row);
    ctx.restore();
  }

  function drawVenom(e) {
    const r = e.dead ? 22 + e.deadTime * 60 : 22 + Math.sin(e.age * 14) * 3;
    ctx.save();
    ctx.globalAlpha = e.dead ? Math.max(0, 1 - e.deadTime * 2.5) : 1;
    for (let i = 3; i >= 0; i--) {                      // the glob and its trail
      const size = r * (1 - i * 0.2);
      const glow = ctx.createRadialGradient(e.x + i * 22, e.y - i * 6, 2, e.x + i * 22, e.y - i * 6, size * 1.5);
      glow.addColorStop(0, "#f2ffb0");
      glow.addColorStop(0.45, "#63d52c");
      glow.addColorStop(1, "rgba(60, 140, 20, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(e.x + i * 22, e.y - i * 6, size * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBossBar() {
    const king = s.boss;
    if (!king || king.dead) return;
    const x = 422, y = 138, w = 500, h = 24, part = king.hp / BOSS_HP;
    plate(x - 8, y - 6, w + 16, h + 12, "#ffd23f");
    ctx.fillStyle = "#1b0d10";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = part > 0.5 ? "#4ec93f" : part > 0.15 ? "#f29a1f" : "#e8382f";
    ctx.fillRect(x, y, w * part, h);
    ctx.fillStyle = "#102038";
    for (const mark of RETREAT_AT) ctx.fillRect(x + (w * mark) / BOSS_HP - 2, y, 4, h);
    text(`SNAKE KING  ${Math.round(part * 100)}%`, x + w / 2, y + h / 2 + 2, 20);
  }

  function drawEnemy(e) {
    if (e.kind === "king") return drawKing(e);
    if (e.kind === "venom") return drawVenom(e);
    const step = (time, duration) => Math.max(0, Math.min(5, Math.floor((time / duration) * 6)));
    if (e.dead) {
      // The red hog only uses its last two "defeat stumble" frames.
      const frame = e.kind === "redhog" ? (e.deadTime < 0.35 ? 4 : 5) : step(e.deadTime, 0.9);
      return sprite(images[e.kind], e.kind, frame, 1, e.x, e.y);
    }
    // Mummy: the defeat animation forwards to fall, backwards to get up.
    if (e.state === "fall") return sprite(images.mummy, "mummy", step(e.timer, FALL_TIME * 0.8), 1, e.x, e.y);
    if (e.state === "rise") return sprite(images.mummy, "mummy", 5 - step(e.timer, RISE_TIME), 1, e.x, e.y);
    if (e.state === "stagger") {
      // Frames 1-2 of the damage row for the first hit, 3-4 for the second.
      const first = e.lives === 2 ? 0 : 2;
      return sprite(images.redhog, "redhog", first + (e.timer > STAGGER_TIME / 2 ? 1 : 0), 1, e.x, e.y);
    }
    const fps = e.kind === "mummy" ? (e.lives > 1 ? 6 : 14) : 12;
    // Small snakes only use their two slithering frames.
    const frame = e.kind === "minion" ? 2 + (Math.floor(e.age * 6) % 2) : Math.floor(e.age * fps) % 6;
    if (e.rage > 0) angrySprite(e, frame);
    else sprite(images[e.kind], e.kind, frame, 0, e.x, e.y);
  }

  // Spinning target marker above the boar you are locked on.
  function crosshair(x, y) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + Math.sin(s.clock * 8) * 0.08;
    ctx.scale(pulse, pulse);
    ctx.rotate(s.clock * 1.5);
    ctx.lineCap = "round";
    for (const [width, color] of [[9, "#102038"], [4, "#ff3b30"]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(dx * 12, dy * 12);
        ctx.lineTo(dx * 33, dy * 33);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "#ff3b30";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function text(str, x, y, size, color = "#fff", align = "center") {
    ctx.font = `${size}px Cartoon, cursive`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = size / 5;
    ctx.strokeStyle = "#102038";
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function plate(x, y, w, h, border = "#4fb4e8") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fillStyle = "rgba(12, 34, 60, 0.88)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = border;
    ctx.stroke();
  }

  function draw() {
    if (!s) return;
    ctx.clearRect(0, 0, W, H);
    ctx.save();                        // the world, raised on phones
    ctx.translate(0, -LIFT);
    ctx.drawImage(images.platform, 0, 0, W, H);
    if (LIFT) {                        // mirror the ground to fill the gap underneath
      ctx.save();
      ctx.translate(0, 2 * H);
      ctx.scale(1, -1);
      ctx.drawImage(images.platform, 0, 0, W, H);
      ctx.restore();
    }

    // Barricades: intact, then damaged frames, then shattering
    for (const b of s.barricades) {
      let frame = 0, row = 0;
      if (b.hit !== null && b.hit < 0.35) frame = 1 + Math.min(4, Math.floor(b.hit / 0.07));
      else if (b.hit !== null) [row, frame] = [1, Math.min(5, Math.floor((b.hit - 0.35) / 0.125))];
      else if (b.struck !== null) frame = b.struck < 0.3 ? 1 + (Math.floor(b.struck * 14) % 2) : 2;
      ctx.save();
      if (b.hp > 1 && b.hit === null) {          // level 2 walls glow gold
        ctx.shadowColor = "#ffd83d";
        ctx.shadowBlur = 22;
      }
      sprite(images.barricade, "barricade", frame, row, SLOTS[b.slot], BARRICADE_Y);
      ctx.restore();
      if (b.hit === null) {
        const x = SLOTS[b.slot], y = BARRICADE_Y + 4;
        plate(x - 32, y, 64, 26, b.hp > 1 ? "#ffd83d" : "#4fb4e8");
        ctx.font = "18px Cartoon, cursive";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = b.hp > 1 ? "#ffd83d" : "#fff";
        ctx.fillText(`LV ${b.hp}`, x, y + 14);
      }
    }

    // Hunter
    if (s.mode === "dying" || s.mode === "over") {
      sprite(images.hunter, "hunter", Math.min(5, Math.floor(s.deathTime / 0.22)), 1, HUNTER.x, HUNTER.y, HUNTER.scale);
    } else if (s.hurt > 0 && Math.floor(s.hurt * 12) % 2) {
      // blink while hurt: skip drawing on every other beat
    } else {
      const frame = s.typeAnim > 0 ? 1 + (Math.floor(s.clock * 14) % 5) : 0;
      sprite(images.hunter, "hunter", frame, 0, HUNTER.x, HUNTER.y, HUNTER.scale);
    }

    // Enemies (farther ones first, flying bats on top)
    const depth = (e) => (e.kind === "bat" || e.kind === "venom" ? 2000 : 0) + e.y;
    const sorted = [...s.enemies].sort((a, b) => depth(a) - depth(b));
    sorted.forEach(drawEnemy);

    // Laser
    for (const beam of s.beams) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, beam.life * 5);
      ctx.lineCap = "round";
      ctx.shadowColor = "#35b8ff";
      ctx.shadowBlur = 25;
      for (const [width, color] of [[16, "#4fd8ff"], [6, "#fff"]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(MUZZLE.x, MUZZLE.y);
        ctx.lineTo(beam.x, beam.y);
        ctx.stroke();
      }
      ctx.restore();
      text("KABOOM!", beam.x, beam.y - 80, 40, "#ffd23f");
    }

    // Word labels (the one you are typing is drawn last, on top)
    const labelled = sorted
      .filter((e) => !e.dead && !e.doomed && !busy(e))
      .sort((a, b) => (a === s.target) - (b === s.target));
    for (const e of labelled) {
      const size = e === s.target ? 34 : 28;
      ctx.font = `${size}px Cartoon, cursive`;
      const word = e.word.toUpperCase();
      const width = ctx.measureText(word).width;
      const x = e.x + (e.kind === "boar" || e.kind === "redhog" ? 18 : 0) - width / 2;
      const y = e.y + { boar: -70, redhog: -75, bat: 68, mummy: -105, minion: -22, king: -95, venom: 50 }[e.kind];
      plate(x - 12, y - size * 0.7, width + 24, size * 1.35, e === s.target ? "#ffd23f" : e.kind === "redhog" || e.kind === "king" ? "#ff5347" : e.kind === "venom" ? "#7be33a" : "#4fb4e8");
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff";
      ctx.fillText(word, x, y + 2);
      ctx.fillStyle = "#ffd23f";
      ctx.fillText(word.slice(0, e.typed), x, y + 2);
    }

    // Gold marker on the enemy carrying this wave's coins
    for (const e of labelled) {
      if (e.coins) // it bobs up and down so you notice the carrier
      coin(e.x + 55, e.y + { boar: -130, redhog: -140, bat: -55, mummy: -225, minion: -125, king: -330 }[e.kind] + Math.sin(s.clock * 5) * 4, 23);
    }
    if (s.pickup) {
      const rise = (1.2 - s.pickup.life) * 60;
      text("GOLD BAG!", s.pickup.x, s.pickup.y - 30 - rise, 36, "#ffd23f");
    }
    if (s.hurt > 0) {
      ctx.fillStyle = `rgba(220, 20, 20, ${s.hurt * 0.5})`;
      ctx.fillRect(0, 0, W, H + LIFT);
    }

    if (s.target && s.mode !== "dying" && s.mode !== "over") {
      crosshair(s.target.x, s.target.y - { boar: 160, redhog: 175, bat: 80, mummy: 295, minion: 130, king: 325, venom: 55 }[s.target.kind]);
    }

    drawPower();
    ctx.restore();
    drawHud();
  }

  // A jagged lightning bolt: keep splitting the line and nudging the middle.
  function bolt(x1, y1, x2, y2, spread, width, color = "#7fd8ff") {
    let points = [[x1, y1], [x2, y2]];
    for (let reach = spread; reach > 4; reach /= 2) {
      const next = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i];
        next.push([(ax + bx) / 2 + (Math.random() - 0.5) * reach, (ay + by) / 2 + (Math.random() - 0.5) * reach], [bx, by]);
      }
      points = next;
    }
    ctx.save();
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = width * 4;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = width * 0.4;
    ctx.stroke();
    ctx.restore();
  }

  function drawPower() {
    // Electric aura around the hunter while the power up is ready.
    const alive = s.mode !== "dying" && s.mode !== "over";
    if (alive && (s.charge === chargeNeeded() || s.strike)) {
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2, b = a + 0.9;
        bolt(HUNTER.x + Math.cos(a) * 110, HUNTER.y - 100 + Math.sin(a) * 115,
             HUNTER.x + Math.cos(b) * 110, HUNTER.y - 100 + Math.sin(b) * 115, 46, 3);
      }
    }
    if (s.powerUp > 0) {
      const age = 1.4 - s.powerUp;
      ctx.save();
      ctx.globalAlpha = Math.min(1, s.powerUp * 2);
      ctx.strokeStyle = "#9ff0ff";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(HUNTER.x, HUNTER.y - 100, 40 + age * 220, 0, Math.PI * 2);
      ctx.stroke();
      text("POWER UP!", HUNTER.x + 20, HUNTER.y - 250 - age * 30, 56, "#ffd23f");
      ctx.restore();
    }

    const strike = s.strike;
    if (!strike) return;
    const fade = strike.hit ? 1 - (strike.time - WIND_UP) / (STRIKE_TIME - WIND_UP) : strike.time / WIND_UP;
    ctx.fillStyle = `rgba(6, 10, 40, ${0.55 * fade})`;     // stormy sky
    ctx.fillRect(0, 0, W, H + LIFT);
    if (!strike.hit) {
      for (const p of strike.points) bolt(MUZZLE.x, MUZZLE.y, MUZZLE.x + (p.x - MUZZLE.x) * fade * 0.3, MUZZLE.y - 120 * fade, 40, 3);
      return;
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    let previous = MUZZLE;
    for (const p of strike.points) {
      bolt(p.x + (Math.random() - 0.5) * 120, -20, p.x, p.y, 150, 11);       // from the sky
      bolt(previous.x, previous.y, p.x, p.y, 90, 4);                          // chain
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 90);
      glow.addColorStop(0, "rgba(255,255,255,0.95)");
      glow.addColorStop(1, "rgba(80,190,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 90, p.y - 90, 180, 180);
      previous = p;
    }
    ctx.restore();
    if (strike.time - WIND_UP < 0.08) {          // flash
      ctx.fillStyle = "rgba(235, 248, 255, 0.7)";
      ctx.fillRect(0, 0, W, H + LIFT);
    }
  }

  // The power bar under the title, with lightning running through it.
  function drawCharge() {
    const full = s.charge === chargeNeeded();
    const part = Math.min(1, s.shownCharge / chargeNeeded());
    const end = BAR.x + BAR.w * part, middle = BAR.y + BAR.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(BAR.x, BAR.y, BAR.w, BAR.h, 12);
    ctx.fillStyle = "#07121f";
    ctx.fill();
    ctx.save();
    ctx.clip();
    const fill = ctx.createLinearGradient(BAR.x, 0, BAR.x + BAR.w, 0);
    fill.addColorStop(0, "#3b2bd6");
    fill.addColorStop(1, full ? "#8ff6ff" : "#2fb8ff");
    ctx.fillStyle = fill;
    ctx.fillRect(BAR.x, BAR.y, end - BAR.x, BAR.h);
    if (part > 0.03) {
      bolt(BAR.x, middle, end, middle, BAR.h, 3);
      if (part > 0.5) bolt(BAR.x, middle, end, middle, BAR.h * 1.4, 1.5);
    }
    ctx.restore();
    ctx.strokeStyle = full ? "#fff" : "#4fb4e8";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#4fd8ff";
    ctx.shadowBlur = full ? 20 + Math.sin(s.clock * 12) * 10 : part * 12;
    ctx.stroke();
    ctx.restore();
    if (full) {                       // arcs jumping out of the bar
      for (let i = 0; i < 3; i++) {
        const x = BAR.x + Math.random() * BAR.w, down = i % 2 ? 1 : -1;
        bolt(x, middle + down * 10, x + (Math.random() - 0.5) * 60, middle + down * (26 + Math.random() * 14), 22, 2);
      }
      bolt(BAR.x, middle, BAR.x - 46, middle + (Math.random() - 0.5) * 40, 28, 2.5);
      bolt(BAR.x + BAR.w, middle, BAR.x + BAR.w + 46, middle + (Math.random() - 0.5) * 40, 28, 2.5);
    } else if (part > 0.03) {         // a spark at the tip
      bolt(end, middle, end + 16, middle + (Math.random() - 0.5) * 30, 14, 1.5);
    }
    text(full ? "POWER READY!" : `⚡ ${s.charge} / ${chargeNeeded()}`, BAR.x + BAR.w / 2, middle + 2, 17);
  }

  function wpm() {
    return s.time > 3 ? Math.round(s.chars / 5 / (s.time / 60)) : 0;
  }

  function coin(x, y, r) {
    ctx.drawImage(images.coin, x - r, y - r, r * 2, r * 2);
  }

  // fill: 1 = full heart, 0.5 = half, 0 = empty
  function heart(x, y, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.bezierCurveTo(-26, -4, -14, -22, 0, -8);
    ctx.bezierCurveTo(14, -22, 26, -4, 0, 14);
    ctx.fillStyle = "#3a4a66";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ff3b4a";
    ctx.fillRect(-20, -20, 40 * fill, 40);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.restore();
  }

  function drawHud() {
    plate(16, 16, 250, 132);
    text(`SCORE: ${String(s.score).padStart(6, "0")}`, 32, 42, 28, "#ffd23f", "left");
    text(`WAVE ${s.wave}`, 32, 76, 22, "#fff", "left");

    for (let i = 0; i < MAX_HEARTS; i++) heart(48 + i * 40, 121, Math.min(1, Math.max(0, s.hearts - i)));
    coin(180, 120, 19);
    text(String(s.coins), 202, 122, 26, "#ffd23f", "left");

    plate(532, 12, 280, 114);
    text("TYPER HUNTER", 672, 38, 32);
    text(`STREAK: x${s.streak}`, 672, 70, 22, "#ffd23f");
    drawCharge();
    drawBossBar();
    if (s.lost) text(`-${s.lost.points}`, 290, 42 + s.lost.time * 14, 26, "#ff6b6b", "left");
    if (s.notice && !(s.banner > 0)) text(s.notice.words, 672, 215, 40, "#ffd23f");
    if (s.test) text("TEST MODE: YOU CAN'T DIE", 24, TOUCH ? 170 : 732, 20, "#7be33a", "left");

    plate(1000, 16, 266, 84);
    text(`WORDS TYPED: ${s.kills}`, 1016, 40, 22, "#fff", "left");
    text(`WPM: ${wpm()}`, 1016, 72, 22, "#ffd23f", "left");
    const t = Math.floor(s.time);
    text(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`, 1248, 72, 22, "#fff", "right");

    if (!TOUCH) {                      // on phones the keyboard sits here
      const ready = s.charge === chargeNeeded();
      plate(472, 704, 400, 44, ready ? "#ff7a1a" : undefined);
      text(ready ? "PRESS ENTER: THUNDER!" : "TYPE TO BLAST!", 672, 728, 28, ready ? "#ffd23f" : "#fff");
      plate(1056, 714, 272, 34);
      text("STAGE 1-1: FORGOTTEN RUINS", 1192, 732, 18);
    }

    if (s.banner > 0 && s.mode === "playing") {
      text(`WAVE ${s.wave}`, 672, 250, 90, "#ffd23f");
      const news = { 4: "BATS INCOMING!", 8: "THE MUMMY RISES!", 10: "BEWARE THE RED HOG!", 16: "THE SNAKE KING AWAKENS!" }[s.wave];
      if (news) text(news, 672, 320, 44);
    }
  }

  // ---------- Sound (made in code, volume follows the SFX slider) ----------
  const audio = new AudioContext();
  const samples = {};
  for (const [name, data] of [["click", CLICK_SOUND], ["wrong", WRONG_SOUND], ["laser", LASER_SOUND], ...Object.entries(EXTRA_SOUNDS)]) {
    fetch(data)
      .then((response) => response.arrayBuffer())
      .then((bytes) => audio.decodeAudioData(bytes))
      .then((buffer) => (samples[name] = buffer))
      .catch(console.error);
  }

  // Plays a recorded sound at the "Sound effects" volume.
  function playSample(name, volume, rate = 1) {
    const level = (document.querySelector("#sfx").value / 100) * volume;
    if (!samples[name] || level <= 0) return null;
    audio.resume();
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = samples[name];
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain).connect(audio.destination);
    source.start();
    return source;
  }

  let oofs = Math.floor(Math.random() * 5);

  // Fast wrong keys restart the buzzer instead of piling up.
  let buzzer = null;
  function buzz() {
    buzzer?.stop();
    buzzer = playSample("wrong", 0.6);
  }

  // The keyboard click, with a slightly different pitch each time.
  let clicks = 0;
  function click() {
    if (playSample("click", 0.7, 0.94 + Math.random() * 0.12)) clicks++;
  }

  // Electric crackle: short random noise that dies away.
  function crackle(length, volume) {
    const level = (document.querySelector("#sfx").value / 100) * volume;
    if (level <= 0) return;
    const buffer = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() < 0.12 ? (Math.random() * 2 - 1) * (1 - i / data.length) : 0;
    }
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = buffer;
    gain.gain.value = level;
    source.connect(gain).connect(audio.destination);
    source.start();
  }

  function beep(freq, length, shape, volume, endFreq = freq) {
    const level = (document.querySelector("#sfx").value / 100) * volume;
    if (level <= 0) return;
    audio.resume();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(freq, audio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, audio.currentTime + length);
    gain.gain.setValueAtTime(level, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + length);
  }

  // ---------- Input ----------
  function focusTyping() {
    typingBox.value = "";
    typingBox.focus({ preventScroll: true });
  }

  document.addEventListener("keydown", (event) => {
    if (!s) return;
    if (s.mode === "map") {
      if (event.key === "Enter") {
        event.preventDefault();            // so the focused button doesn't fire too
        if (!event.repeat) closeMap();
      }
      return;
    }
    if (s.mode === "shop") {
      if (event.key === "Enter") {
        event.preventDefault();          // so a focused card isn't bought as well
        if (!event.repeat) closeShop();
        return;
      }
      const name = Object.keys(SHOP)[Number(event.key) - 1];
      if (name && !event.repeat) buy(name);
      return;
    }
    if (event.key === "Escape") return s.mode === "paused" ? resume() : pause();
    if (s.mode !== "playing" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Enter") {
      event.preventDefault();              // don't also press a focused button
      if (!event.repeat) thunderStrike();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      click();
      if (s.target) {                      // let go and pick another target
        s.target.typed = 0;
        s.target = null;
      }
    } else if (/^[a-z0-9]$/i.test(event.key)) {
      event.preventDefault();
      if (!event.repeat) type(event.key);
    }
  });
  // Phone keyboards don't always send key names, so also read the hidden text box.
  typingBox.addEventListener("input", () => {
    for (const letter of typingBox.value) type(letter);
    typingBox.value = "";
  });
  canvas.addEventListener("click", (event) => {
    focusTyping();
    // Tapping the bottom banner fires too (for phones without an Enter key).
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W, y = ((event.clientY - box.top) / box.height) * H;
    if (x > 472 && x < 872 && y > 704) thunderStrike();
  });
  shop.addEventListener("click", (event) => {
    const button = event.target.closest("[data-shop]");
    if (button) buy(button.dataset.shop);
  });
  document.querySelector("#pause").addEventListener("click", pause);
  document.addEventListener("visibilitychange", () => document.hidden && pause());

  return {
    start, stop, resume, pause,
    restart: () => start(s?.test ? { test: true, wave: BOSS_WAVE } : undefined),
    // A small picture of the game as it looks now, stored with the save.
    snapshot: () => {
      const small = document.createElement("canvas");
      small.width = 480;
      small.height = 270;
      small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
      return small.toDataURL("image/jpeg", 0.8);
    },
    saveData: () => ({ ...s.checkpoint, ...(s.id && { id: s.id }) }),
    setSaveId: (id) => (s.id = id),
    forgetSaveId: (id) => s && s.id === id && delete s.id,
    powerReady: () => !!s && s.charge === chargeNeeded(),
    // The words that are on screen right now (used by the phone keyboard and for testing).
    words: () => (s ? s.enemies.filter(targetable).map((e) => e.word) : []),
    enemies: () => (s ? s.enemies.map((e) => ({ kind: e.kind, state: e.state, x: e.x, speed: e.speed, lives: e.lives, dead: e.dead })) : []),
    status: () => (s ? { mode: s.mode, wave: s.wave, hearts: s.hearts, coins: s.coins, barricades: standing().length, charge: s.charge, kills: s.kills, clicks } : null),
  };
})();
