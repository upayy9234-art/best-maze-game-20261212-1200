// Boot + game loop: fixed-step updates, screen transitions, seed handling.
import { VIEW_W, VIEW_H } from "./config.js";
import { createGame, startRun, nextLevel, updateGame, showBanner } from "./state.js";
import { createInput } from "./input.js";
import { drawGame, screenToWorld } from "./render.js";
import { applyShot } from "./shots.js";
import { ensureAudio, startDrone, toggleMute, sfx } from "./audio.js";
import { hashSeed } from "./random.js";

const canvas = document.getElementById("game");
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext("2d");

const params = new URLSearchParams(location.search);
const seedParam = params.get("seed");
const seed = seedParam !== null ? (Number(seedParam) >>> 0 || hashSeed(seedParam))
  : (Math.floor(Math.random() * 0xffffffff) >>> 0);
const game = createGame(seed);
const staged = applyShot(game, params.get("shot"));
if (!staged && seedParam !== null) {
  showBanner(game, "Seeded vault", "Seed " + seed + " — the same maze every visit.");
}
const input = createInput(canvas, (sx, sy) => screenToWorld(game, sx, sy));

function handleActions() {
  if (input.take("mute")) {
    ensureAudio();
    const muted = toggleMute();
    showBanner(game, muted ? "Sound off" : "Sound on", "M toggles sound.", 1.6);
  }
  if (input.take("help")) {
    if (game.screen === "help") game.screen = game.helpReturn || "title";
    else if (game.screen === "playing" || game.screen === "title") {
      game.helpReturn = game.screen;
      game.screen = "help";
    }
    return;
  }
  if (input.take("pause")) {
    if (game.screen === "playing") game.screen = "paused";
    else if (game.screen === "paused") game.screen = "playing";
  }
  if (input.take("restart") && game.screen !== "title") {
    ensureAudio(); startDrone();
    startRun(game);
    return;
  }
  if (input.take("confirm")) {
    ensureAudio(); startDrone(); sfx.click();
    if (game.screen === "title" || game.screen === "over" || game.screen === "victory") startRun(game);
    else if (game.screen === "clear") nextLevel(game);
    else if (game.screen === "help") game.screen = game.helpReturn || "title";
    else if (game.screen === "paused") game.screen = "playing";
  }
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(nowMs) {
  requestAnimationFrame(frame);
  let dt = (nowMs - last) / 1000;
  last = nowMs;
  if (dt > 0.25) dt = 0.25;
  handleActions();
  accumulator += dt;
  while (accumulator >= STEP) {
    updateGame(game, input, STEP);
    accumulator -= STEP;
  }
  drawGame(ctx, game, input, nowMs / 1000);
}
requestAnimationFrame(frame);

// Exposed for headless play-tests; harmless in the browser.
window.__vault = { game, input, startRun };
