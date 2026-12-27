// Phones and tablets: an on-screen see-through keyboard and a landscape screen.
// Add ?touch to the address to try it on a computer.
const TOUCH = matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).has("touch");

if (TOUCH) {
  document.body.classList.add("touch");

  // The game's own keyboard replaces the phone's, so the phone's must not pop up.
  const typing = document.querySelector("#typing");
  typing.readOnly = true;
  typing.inputMode = "none";

  const keyboard = document.createElement("div");
  keyboard.id = "keyboard";
  keyboard.hidden = true;
  const LABELS = { Enter: "⚡", Backspace: "⌫" };
  for (const keys of [[..."1234567890"], [..."qwertyuiop"], [..."asdfghjkl"], ["Enter", ..."zxcvbnm", "Backspace"]]) {
    const row = document.createElement("div");
    row.className = "keys";
    for (const key of keys) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.key = key;
      button.textContent = LABELS[key] ?? key.toUpperCase();
      row.append(button);
    }
    keyboard.append(row);
  }
  const numbers = keyboard.firstChild;
  numbers.classList.add("numbers");
  document.body.append(keyboard);

  // A tap counts the moment the finger lands, and works like a real key press.
  keyboard.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const button = event.target.closest("[data-key]");
    if (!button) return;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: button.dataset.key, bubbles: true, cancelable: true }));
    button.classList.add("down");
    setTimeout(() => button.classList.remove("down"), 110);
    navigator.vibrate?.(8);
  });
  keyboard.addEventListener("contextmenu", (event) => event.preventDefault());

  // Show the keys only while there is something to type.
  const update = () => {
    const status = typeof Game === "undefined" ? null : Game.status();
    const playing = status?.mode === "playing" && document.querySelector("#game").classList.contains("active");
    keyboard.hidden = !playing;
    if (playing) {
      // The number row appears only for the Snake King's venom codes.
      numbers.hidden = !Game.words().some((word) => /\d/.test(word));
      keyboard.querySelector('[data-key="Enter"]').classList.toggle("ready", Game.powerReady());
    }
    requestAnimationFrame(update);
  };
  requestAnimationFrame(update);

  const rotate = document.createElement("div");
  rotate.id = "rotate";
  rotate.innerHTML = "<span>📱</span><strong>Turn your phone sideways</strong><p>Typer Hunter is played in landscape.</p>";
  document.body.append(rotate);
  matchMedia("(orientation: portrait)").addEventListener("change", (query) => query.matches && Game.pause());

  // Starting a hunt goes full screen and holds landscape, where the phone allows it.
  document.addEventListener("click", async (event) => {
    if (!event.target.closest('[data-action="start"], [data-action="testboss"], [data-action="load"]')) return;
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      await screen.orientation.lock("landscape");
    } catch {
      // iPhones don't allow this; the "turn your phone" screen covers that case.
    }
  });
}
