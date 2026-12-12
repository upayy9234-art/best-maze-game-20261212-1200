// Deterministic screenshot staging (?shot=start|play|key|end&seed=N).
// Each stage puts the real game into a real mid-run state — explored chart,
// collected gems, a sentinel mid-hunt — then the normal renderer draws it.
import { loadLevel, showBanner } from "./state.js";
import { findPath } from "./maze.js";

function walkSolution(game, fraction) {
  const L = game.level;
  const path = findPath(L.maze, L.start, L.hasKey ? L.exit : L.keyCell);
  if (!path) return;
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    const c = path[i];
    L.player.x = c.x + 0.5; L.player.y = c.y + 0.5;
    for (let y = c.y - 4; y <= c.y + 4; y++) for (let x = c.x - 4; x <= c.x + 4; x++) {
      if (x >= 0 && y >= 0 && x < L.spec.cols && y < L.spec.rows && Math.hypot(x - c.x, y - c.y) <= 4.4) {
        L.explored.add(y * L.spec.cols + x);
      }
    }
  }
  L.distance = upto * 0.92;
  L.steps = Math.floor(L.distance * 2);
}

function collectSomeGems(game, n) {
  const L = game.level;
  let got = 0;
  for (const gem of L.gems) {
    if (got >= n) break;
    gem.taken = true; got += 1;
  }
  L.gemsGot = got;
  game.gemsTotal = got;
}

export function applyShot(game, shot) {
  if (!shot) return false;
  if (shot === "start") {
    loadLevel(game, 0);
    game.screen = "playing";
    walkSolution(game, 0.42);
    collectSomeGems(game, 3);
    game.level.time = 24; game.level.steps = 86; game.score = 450;
    game.level.oil = 88;
    showBanner(game, "Vault I — The Moss Gate", "Find the golden key. The gate will not open without it.", 999);
    return true;
  }
  if (shot === "play") {
    loadLevel(game, 2);
    game.screen = "playing";
    game.level.hearts = 4;
    walkSolution(game, 0.62);
    collectSomeGems(game, 7);
    game.level.combo = 4;
    game.level.time = 96; game.level.steps = 342; game.score = 4850;
    game.level.oil = 63;
    // park a hunting sentinel a few corridors away, in lantern light
    const L = game.level;
    if (L.sentinels.length) {
      const near = findPath(L.maze, L.maze.at(Math.floor(L.player.x), Math.floor(L.player.y)), L.keyCell);
      const spot = near && near[Math.min(4, near.length - 1)];
      if (spot) { L.sentinels[0].x = spot.x + 0.5; L.sentinels[0].y = spot.y + 0.5; L.sentinels[0].state = "hunt"; }
    }
    showBanner(game, "Ember Deep — sentinel hunting!", "Red eyes mean it has your trail. Dash (Space) to break away.", 999);
    return true;
  }
  if (shot === "key") {
    loadLevel(game, 1);
    game.screen = "playing";
    game.level.hasKey = true;
    walkSolution(game, 0.86);
    collectSomeGems(game, 9);
    game.level.time = 88; game.level.steps = 418; game.score = 6925;
    game.level.oil = 47;
    game.level.hearts = 3;
    // stand two cells from the gate so the golden EXIT fills the frame edge
    const L = game.level;
    const path = findPath(L.maze, L.start, L.exit);
    if (path && path.length > 3) {
      const spot = path[path.length - 3];
      L.player.x = spot.x + 0.5; L.player.y = spot.y + 0.5;
      for (const c of path) {
        for (let y = c.y - 3; y <= c.y + 3; y++) for (let x = c.x - 3; x <= c.x + 3; x++) {
          if (x >= 0 && y >= 0 && x < L.spec.cols && y < L.spec.rows) L.explored.add(y * L.spec.cols + x);
        }
      }
    }
    showBanner(game, "Golden key held — gate unlocked!", "Follow the gold compass needle. The EXIT is glowing.", 999);
    return true;
  }
  if (shot === "end") {
    loadLevel(game, 4);
    game.screen = "victory";
    game.score = 15240; game.totalTime = 612; game.totalSteps = 1986; game.gemsTotal = 58;
    game.best = { score: 15240, time: 612, gems: 58 };
    walkSolution(game, 0.5);
    game.level.time = 238; game.level.steps = 512;
    game.level.hasKey = true;
    collectSomeGems(game, 16);
    return true;
  }
  return false;
}
