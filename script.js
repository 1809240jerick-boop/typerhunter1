const DEFAULT_SETTINGS = { music: 70, sfx: 80 };

const $ = (selector) => document.querySelector(selector);

function showScreen(id) {
  // Once the player leaves the menu, don't replay its entrance animation.
  if (id !== "menu") $("#menu").classList.remove("intro");
  $("#stage").classList.toggle("playing", id === "game"); // hides the menu effects
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
  $("#message").classList.remove("show");
  $(`#${id} button`)?.focus();
}

// A small pop-up notice. kind is "ok" or "error".
let messageTimer;
function showMessage(title, detail = "", kind = "ok") {
  const toast = $("#message");
  clearTimeout(messageTimer);
  toast.querySelector("strong").textContent = title;
  toast.querySelector("span").textContent = detail;
  toast.className = kind;
  void toast.offsetWidth;          // restart the animation
  toast.classList.add("show");
  messageTimer = setTimeout(() => toast.classList.remove("show"), 2500);
}

async function playGame(save) {
  await Loader.run({
    title: save ? "Returning to the ruins..." : "The hunt begins...",
    seconds: 2,
    behind: () => {
      showScreen("game");
      Game.start(save);
    },
  });
}

async function renderSaves() {
  const saves = await DB.getSaves();
  const list = $("#save-list");
  list.replaceChildren();

  if (saves.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No saved games yet.";
    list.append(empty);
    return;
  }

  saves.sort((a, b) => b.updatedAt - a.updatedAt);
  saves.forEach((save, index) => list.append(saveCard(save, index === 0)));
}

// Small helper: make an element with a class and some text.
function make(tag, className = "", text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// One saved game: a picture, its details, and Load / Delete buttons.
function saveCard(save, latest) {
  const wave = save.wave ?? 1;
  const card = make("li", latest ? "card-save latest" : "card-save");
  const load = () => playGame({ ...save });

  const shot = make("div", "shot");
  const picture = make("img");
  picture.alt = `Wave ${wave}`;
  picture.src = save.thumb ?? ASSETS.platform;   // older saves have no picture
  picture.onclick = load;
  shot.append(picture, make("span", "wave", `WAVE ${wave}`));
  if (latest) shot.append(make("span", "tag", "LATEST"));
  if (!save.thumb) shot.append(make("span", "none", "Save again to add a picture"));

  const hearts = save.hearts ?? 3;
  const life = make("span", "life", "♥".repeat(Math.floor(hearts)) + (hearts % 1 ? "½" : ""));
  const gold = make("span", "gold", String(save.coins ?? 0));
  const coin = make("img");
  coin.src = ASSETS.coin;
  coin.alt = "Gold";
  gold.prepend(coin);
  const stats = make("div", "info");
  stats.append(make("span", "", `Score ${save.score ?? 0}`), life, gold);

  const when = new Date(save.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

  const play = make("button", "slot", "▶ Load");
  play.onclick = load;
  const remove = make("button", "remove", "Delete");
  remove.onclick = async () => {
    // First click asks, second click deletes.
    if (remove.textContent === "Delete") {
      remove.textContent = "Sure?";
      return;
    }
    await DB.deleteSave(save.id);
    Game.forgetSaveId(save.id);
    await renderSaves();
  };
  const buttons = make("div", "row");
  buttons.append(play, remove);

  card.append(shot, stats, make("div", "when", `Save #${save.id} · ${when}`), buttons);
  return card;
}

// ---------- Scoreboard ----------
const bestFirst = (a, b) => b.score - a.score || a.date - b.date;
let currentScore;   // the entry for the run that just ended

// Called when the hunter dies.
async function recordScore(result) {
  try {
    const scores = await DB.getScores();
    const old = scores.find((entry) => entry.run === result.run);
    const last = [...scores].sort((a, b) => b.date - a.date)[0];
    // Reloading a save and dying again only counts if you did better.
    currentScore = old && old.score >= result.score
      ? { ...old, streak: Math.max(old.streak ?? 0, result.streak) }
      : { ...result, name: old?.name ?? last?.name ?? "Hunter", date: Date.now() };
    await DB.saveScore(currentScore);

    const ranking = [...scores.filter((e) => e.run !== result.run), currentScore].sort(bestFirst);
    const rank = ranking.indexOf(currentScore) + 1;
    $("#rank").textContent = rank === 1 ? "★ NEW HIGH SCORE! ★" : `Rank #${rank} on the scoreboard`;
    $("#player-name").value = currentScore.name;
    $("#panel .record").hidden = false;
  } catch (error) {
    console.error(error);
    showMessage("Score not saved", "The database did not respond.", "error");
  }
}

$("#player-name").addEventListener("input", (event) => {
  if (!currentScore) return;
  currentScore.name = event.target.value.trim() || "Hunter";
  DB.saveScore(currentScore).catch(() => showMessage("Could not save your name", "", "error"));
});
$("#player-name").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  $('#panel [data-action="restart"]').focus();
});

async function renderScores() {
  const all = (await DB.getScores()).sort(bestFirst);
  const scores = all.slice(0, 10);
  $("#top-score").textContent = all[0]?.score ?? 0;
  $("#top-streak").textContent = Math.max(0, ...all.map((entry) => entry.streak ?? 0));
  $("#score-table").hidden = scores.length === 0;
  $("#no-scores").hidden = scores.length > 0;
  $("#score-rows").replaceChildren(...scores.map((entry, index) => {
    const row = make("tr", entry.run === currentScore?.run ? "mine" : "");
    const date = new Date(entry.date).toLocaleDateString([], { month: "short", day: "numeric" });
    for (const value of [index + 1, entry.name, entry.score, entry.streak ?? "-", entry.wave, entry.words, entry.wpm, date]) {
      row.append(make("td", "", String(value)));
    }
    return row;
  }));
}

const actions = {
  // TEST ONLY: jump straight to the boss without being able to die. Remove later.
  testboss: () => playGame({ test: true, wave: 16 }),
  scores: async () => {
    await renderScores();
    showScreen("scores");
  },
  start: () => playGame(),
  load: async () => {
    await renderSaves();
    showScreen("load");
  },
  settings: () => showScreen("settings"),
  exit: () => {
    window.close(); // browsers only allow this for tabs opened by a script
    showScreen("exit");
  },
  menu: () => {
    Game.stop();
    showScreen("menu");
  },
  resume: () => Game.resume(),
  restart: () => Game.restart(),
  save: async () => {
    const data = { ...Game.saveData(), thumb: Game.snapshot(), updatedAt: Date.now() };
    Game.setSaveId(await DB.saveGame(data)); // saving again overwrites the same slot
    showMessage("Game saved!", `Wave ${data.wave} progress is safe`);
    const button = $('#panel [data-action="save"]');
    button.textContent = "✓ Saved";
    setTimeout(() => (button.textContent = "Save Game"), 2000);
  },
};

document.addEventListener("click", async (event) => {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  try {
    await actions[action]();
  } catch (error) {
    console.error(error);
    showMessage("Something went wrong", `${error.name}: ${error.message}`, "error");   // shows the real cause
  }
});

// Little glowing lights drifting across the jungle.
for (let i = 0; i < 25; i++) {
  const fly = document.createElement("span");
  fly.style.left = `${Math.random() * 100}%`;
  fly.style.top = `${20 + Math.random() * 75}%`;
  fly.style.animationDuration = `${4 + Math.random() * 6}s`;
  fly.style.animationDelay = `${-Math.random() * 10}s`;
  $("#fireflies").append(fly);
}

// Arrow keys move between the buttons on the current screen.
document.addEventListener("keydown", (event) => {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
  // Leave left/right alone on the volume sliders.
  if (event.target.matches("input") && ["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  const buttons = [...document.querySelectorAll(".screen.active button")].filter((b) => b.offsetParent && !b.disabled);
  if (buttons.length === 0) return;
  event.preventDefault();
  const step = ["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1;
  const current = buttons.indexOf(document.activeElement);
  const next = current === -1 ? 0 : (current + step + buttons.length) % buttons.length;
  buttons[next].focus();
});

async function init() {
  let settings = { ...DEFAULT_SETTINGS };
  try {
    settings = { ...settings, ...(await DB.getSettings()) };
  } catch (error) {
    console.error(error);
    showMessage("Saving is unavailable", "This browser blocked the database.", "error");
  }

  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const input = $(`#${key}`);
    input.value = settings[key];
    input.addEventListener("input", () => {
      settings[key] = Number(input.value);
      DB.saveSettings(settings).catch(() => showMessage("Could not save settings", "", "error"));
    });
  }
}

init();
