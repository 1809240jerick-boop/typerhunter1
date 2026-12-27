// Loading screen: a boar charges as the bar fills, and gets blasted at 100%.
const Loader = (() => {
  const TIPS = [
    "Tip: type the word on a boar to blast it.",
    "Tip: Backspace lets you switch to another target.",
    "Tip: a wrong letter makes every enemy lunge forward.",
    "Tip: fewer typos means more gold each wave.",
    "Tip: bats only hover for a moment before they dive.",
    "Tip: upgrade a barricade to level 2 and it takes two hits.",
    "Tip: 5 words without a mistake charges your first Thunder Strike. Press Enter!",
    "Tip: the last enemy of a wave carries the gold.",
  ];

  const box = document.querySelector("#loader");
  const canvas = box.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const hunter = new Image(), boar = new Image();
  hunter.src = ASSETS.hunter;
  boar.src = ASSETS.boar;
  box.style.setProperty("--jungle", `url("${ASSETS.platform}")`);

  let busy = false;
  // While the loading screen is up, keys must not reach the menu or the game.
  window.addEventListener("keydown", (event) => {
    if (!busy) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (event.key === "Enter" || event.key === " ") box.querySelector(".go:not([hidden])")?.click();
  }, true);

  function draw(progress, time, blast) {
    const W = canvas.width, H = canvas.height, ground = H - 50;
    ctx.clearRect(0, 0, W, H);

    // progress bar
    ctx.fillStyle = "#102038";
    ctx.beginPath();
    ctx.roundRect(40, H - 34, W - 80, 22, 11);
    ctx.fill();
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.roundRect(40, H - 34, Math.max(22, (W - 80) * progress), 22, 11);
    ctx.fill();

    // hunter typing on the left (212 x 199 cells, feet at y = 180)
    const typing = 1 + (Math.floor(time * 12) % 5);
    ctx.drawImage(hunter, typing * 212, 0, 212, 199, 30, ground - 180, 212, 199);

    // the boar gets closer as loading goes on, then is defeated
    const x = W - 220 - (W - 480) * progress;
    const frame = blast === null ? Math.floor(time * 12) % 6 : Math.min(5, Math.floor(blast / 0.12));
    ctx.drawImage(boar, frame * 212, blast === null ? 0 : 199, 212, 199, x, ground - 180, 212, 199);

    if (blast !== null && blast < 0.35) {
      ctx.lineCap = "round";
      for (const [width, color] of [[14, "#4fd8ff"], [5, "#fff"]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(220, ground - 105);
        ctx.lineTo(x + 100, ground - 70);
        ctx.stroke();
      }
    }
  }

  // Shows the screen for at least `seconds`, and until `task` is finished.
  // With `button`, it then waits for the player before closing.
  function run({ title, seconds = 2, task = Promise.resolve(), button = "", behind }) {
    busy = true;
    document.activeElement?.blur();
    box.hidden = false;
    box.classList.remove("leaving");
    const go = box.querySelector(".go");
    go.hidden = true;
    box.querySelector("h2").textContent = title;
    box.querySelector(".tip").textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
    const percent = box.querySelector(".percent");

    let loaded = false;
    Promise.resolve(task).catch(console.error).then(() => (loaded = true));

    return new Promise((resolve) => {
      const close = () => {
        behind?.();            // switch screens while this one still covers the page
        box.classList.add("leaving");
        setTimeout(() => {
          box.hidden = true;
          busy = false;
          resolve();
        }, 300);
      };
      const start = performance.now();
      let fullAt = null, finished = false;
      const step = (now) => {
        const time = (now - start) / 1000;
        // The bar waits just short of the end if something is still loading.
        const progress = Math.min(time / seconds, loaded ? 1 : 0.92);
        if (progress === 1) fullAt ??= now;
        const blast = fullAt === null ? null : (now - fullAt) / 1000;
        draw(progress, time, blast);
        percent.textContent = `${Math.floor(progress * 100)}%`;

        if (!finished && blast > 0.8) {
          finished = true;
          if (!button) return close();
          percent.textContent = "Ready!";
          go.textContent = TOUCH ? button.replace("Press Enter or click", "Tap") : button;
          go.hidden = false;
          go.onclick = () => {
            go.onclick = null;
            close();
          };
        }
        if (!box.hidden) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  return { run };
})();

// First load: wait for the pictures, font and music.
(async () => {
  const menu = document.querySelector("#menu");
  menu.classList.remove("intro");          // save the button bounce for afterwards
  const pictures = Object.values(ASSETS).map((src) => {
    const image = new Image();
    image.src = src;
    return image.decode();
  });
  await Loader.run({
    title: "Entering the jungle...",
    seconds: 2.5,
    task: Promise.allSettled([...pictures, document.fonts.load("20px Cartoon"), Music.ready]),
    button: "Press Enter or click to play",
  });
  menu.classList.add("intro");
})();
