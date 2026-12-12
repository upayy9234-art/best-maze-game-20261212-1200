// The run itself: five vault floors, a lantern that burns down, a golden key
// on every floor, sentinels that hunt by corridor, spike traps on a rhythm,
// portal pairs, and a chart (minimap) that fills in as you explore.
import { LEVELS, PLAYER_SPEED, SPRINT_MULT, DASH_SPEED, DASH_TIME, DASH_COOLDOWN,
  PLAYER_RADIUS, OIL_MAX, OIL_DRAIN, GEM_SCORE, KEY_SCORE, CLEAR_SCORE, clamp } from "./config.js";
import { generateMaze, distanceMap, findPath, farthestCell, deadEnds, tileGrid } from "./maze.js";
import { makeRng } from "./random.js";
import { sfx } from "./audio.js";

export function createGame(seed) {
  const game = {
    seed,
    screen: "title",          // title | playing | paused | clear | over | victory | help
    levelIndex: 0,
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    gemsTotal: 0,
    banner: null,             // {text, sub, until}
    shake: 0,
    flash: 0,
    particles: [],
    floaters: [],
    level: null,
    best: null,
  };
  try { game.best = JSON.parse(localStorage.getItem("sunken-vault-best") || "null"); } catch { game.best = null; }
  loadLevel(game, 0);
  return game;
}

export function loadLevel(game, index) {
  const spec = LEVELS[index];
  const rng = makeRng(game.seed + index * 7919);
  const maze = generateMaze(spec.cols, spec.rows, game.seed + index * 104729, spec.braid);
  const start = maze.at(0, spec.rows - 1);
  const dist = distanceMap(maze, start);
  const used = new Set([start.y * spec.cols + start.x]);
  const keyOf = (c) => c.y * spec.cols + c.x;

  // Exit at the far end of the longest route; key far away but not beside it.
  const exitPick = farthestCell(maze, dist, used);
  const exit = exitPick.cell; used.add(keyOf(exit));
  const distExit = distanceMap(maze, exit);
  let keyCell = null, keyScore = -1;
  for (const cell of maze.cells) {
    if (used.has(keyOf(cell))) continue;
    const dStart = dist.get(keyOf(cell)) || 0;
    const dExit = distExit.get(keyOf(cell)) || 0;
    // The key must be a real detour: far from the start AND far from the gate
    // by corridor distance, never a two-step hop from either.
    const score = Math.min(dStart, dExit) * 2 + dStart + dExit;
    if (dStart > spec.cols * 0.7 && dExit > spec.cols * 0.7 && score > keyScore) { keyScore = score; keyCell = cell; }
  }
  if (!keyCell) keyCell = farthestCell(maze, dist, used).cell;
  used.add(keyOf(keyCell));

  const ends = rng.shuffle(deadEnds(maze).filter((c) => !used.has(keyOf(c)) && (dist.get(keyOf(c)) || 0) > 4));
  const open = rng.shuffle(maze.cells.filter((c) => !used.has(keyOf(c)) && (dist.get(keyOf(c)) || 0) > 5));
  const take = (pool, n) => { const out = []; while (out.length < n && pool.length) { const c = pool.pop(); if (!used.has(keyOf(c))) { used.add(keyOf(c)); out.push(c); } } return out; };

  const gems = take(ends.slice(), spec.gems).map((c) => ({ x: c.x, y: c.y, taken: false, phase: rng.range(0, 6.28) }));
  while (gems.length < spec.gems) { const extra = take(open, 1); if (!extra.length) break; gems.push({ x: extra[0].x, y: extra[0].y, taken: false, phase: rng.range(0, 6.28) }); }
  const flasks = take(open, 3).map((c) => ({ x: c.x, y: c.y, taken: false }));
  const hearts = take(open, index >= 2 ? 2 : 1).map((c) => ({ x: c.x, y: c.y, taken: false }));
  const traps = take(open, spec.traps).map((c) => ({ x: c.x, y: c.y, phase: rng.range(0, 2.4) }));
  const portalCells = take(open, 2);
  const portals = portalCells.length === 2
    ? [{ x: portalCells[0].x, y: portalCells[0].y, pair: 1 }, { x: portalCells[1].x, y: portalCells[1].y, pair: 0 }] : [];

  const sentinels = [];
  const spawnPool = rng.shuffle(maze.cells.filter((c) => (dist.get(keyOf(c)) || 0) > spec.cols * 0.8));
  for (let i = 0; i < spec.sentinels && spawnPool.length; i++) {
    const c = spawnPool.pop();
    sentinels.push({
      x: c.x + 0.5, y: c.y + 0.5, cell: c, path: [], pathAt: 0,
      speed: 1.28 + index * 0.17 + i * 0.06, state: "patrol", stun: 0,
      target: null, repath: rng.range(0, 0.5), wobble: rng.range(0, 6.28), alerted: false,
    });
  }

  game.levelIndex = index;
  game.level = {
    spec, maze, tiles: tileGrid(maze), rng,
    start, exit, keyCell,
    player: { x: start.x + 0.5, y: start.y + 0.5, vx: 0, vy: 0, face: 1, moving: false, walkPhase: 0 },
    hearts: index === 0 ? 3 : game.level ? clamp(game.level.hearts + 1, 1, 5) : 3,
    oil: OIL_MAX,
    hasKey: false, gateOpen: false,
    gems, flasks, heartsPickups: hearts, traps, portals, sentinels,
    explored: new Set(),
    time: 0, steps: 0, distance: 0, gemsGot: 0, combo: 0, comboTimer: 0,
    stamina: 1, dashTimer: 0, dashCooldown: 0, dashDir: { x: 1, y: 0 },
    invuln: 0, portalCooldown: 0, flare: 0, flares: 2,
    path: [], pathTarget: null, stepSoundAt: 0, lockedHintAt: 0, nearWarnAt: 0,
    solutionLength: exitPick.distance,
  };
  markExplored(game);
  return game.level;
}

export function startRun(game) {
  game.score = 0; game.totalTime = 0; game.totalSteps = 0; game.gemsTotal = 0;
  loadLevel(game, 0);
  game.screen = "playing";
  showBanner(game, LEVELS[0].name, "Find the golden key. The gate will not open without it.");
}

export function showBanner(game, text, sub, seconds) {
  game.banner = { text, sub: sub || "", until: performance.now() / 1000 + (seconds || 3.2) };
}

function markExplored(game) {
  const L = game.level;
  const px = Math.floor(L.player.x), py = Math.floor(L.player.y);
  const radius = 4 + (L.flare > 0 ? 3 : 0);
  for (let y = py - radius; y <= py + radius; y++) {
    for (let x = px - radius; x <= px + radius; x++) {
      if (x < 0 || y < 0 || x >= L.spec.cols || y >= L.spec.rows) continue;
      if (Math.hypot(x - px, y - py) <= radius + 0.4) L.explored.add(y * L.spec.cols + x);
    }
  }
}

export function exploredPercent(game) {
  const L = game.level;
  return Math.round(100 * L.explored.size / (L.spec.cols * L.spec.rows));
}

function collides(L, x, y) {
  // Circle vs standing wall segments of the 3x3 cells around the player.
  // Walls are the cell edges themselves, so a corridor is a full cell wide.
  const r = PLAYER_RADIUS;
  if (x < r || y < r || x > L.spec.cols - r || y > L.spec.rows - r) return true;
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let gy = cy - 1; gy <= cy + 1; gy++) {
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      const cell = L.maze.at(gx, gy);
      if (!cell) continue;
      const segs = [];
      if (cell.walls.n) segs.push([gx, gy, gx + 1, gy]);
      if (cell.walls.s) segs.push([gx, gy + 1, gx + 1, gy + 1]);
      if (cell.walls.w) segs.push([gx, gy, gx, gy + 1]);
      if (cell.walls.e) segs.push([gx + 1, gy, gx + 1, gy + 1]);
      for (const [ax, ay, bx, by] of segs) {
        const nearestX = clamp(x, Math.min(ax, bx), Math.max(ax, bx));
        const nearestY = clamp(y, Math.min(ay, by), Math.max(ay, by));
        if (Math.hypot(x - nearestX, y - nearestY) < r) return true;
      }
    }
  }
  return false;
}

function burst(game, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * (speed || 1.6);
    game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 0.7 + Math.random() * 0.5, age: 0, color, size: 2 + Math.random() * 3 });
  }
}
function floater(game, x, y, text, color) {
  game.floaters.push({ x, y, text, color: color || "#ffc94d", age: 0 });
}

function hurt(game, cause) {
  const L = game.level;
  if (L.invuln > 0 || game.screen !== "playing") return;
  L.hearts -= 1;
  L.invuln = 1.6;
  L.combo = 0;
  game.shake = 0.45;
  game.flash = 0.5;
  sfx.hurt();
  burst(game, L.player.x, L.player.y, "#ff6b81", 18, 2.2);
  floater(game, L.player.x, L.player.y - 0.6, cause === "spike" ? "SPIKES! -1 heart" : "SENTINEL! -1 heart", "#ff6b81");
  if (L.hearts <= 0) {
    game.screen = "over";
    sfx.gameOver();
  }
}

export function updateGame(game, input, dt) {
  const now = performance.now() / 1000;
  if (game.banner && now > game.banner.until) game.banner = null;
  game.shake = Math.max(0, game.shake - dt * 1.6);
  game.flash = Math.max(0, game.flash - dt * 1.8);
  for (const p of game.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt; }
  game.particles = game.particles.filter((p) => p.age < p.life);
  for (const f of game.floaters) { f.age += dt; f.y -= dt * 0.55; }
  game.floaters = game.floaters.filter((f) => f.age < 1.5);
  if (game.screen !== "playing") return;

  const L = game.level;
  const P = L.player;
  L.time += dt; game.totalTime += dt;
  L.oil = clamp(L.oil - OIL_DRAIN * dt, 0, OIL_MAX);
  L.invuln = Math.max(0, L.invuln - dt);
  L.dashCooldown = Math.max(0, L.dashCooldown - dt);
  L.portalCooldown = Math.max(0, L.portalCooldown - dt);
  L.flare = Math.max(0, L.flare - dt);
  if (L.comboTimer > 0) { L.comboTimer -= dt; if (L.comboTimer <= 0) L.combo = 0; }

  // --- movement intent: keys / joystick first, else the clicked chart path
  const axis = input.axis();
  let moveX = axis.x, moveY = axis.y;
  if ((moveX || moveY)) { L.path = []; L.pathTarget = null; }
  if (input.clickTarget) {
    const goal = L.maze.at(clamp(Math.floor(input.clickTarget.x), 0, L.spec.cols - 1),
      clamp(Math.floor(input.clickTarget.y), 0, L.spec.rows - 1));
    const here = L.maze.at(clamp(Math.floor(P.x), 0, L.spec.cols - 1), clamp(Math.floor(P.y), 0, L.spec.rows - 1));
    if (goal && here) {
      const path = findPath(L.maze, here, goal);
      if (path) { L.path = path.slice(1); L.pathTarget = goal; }
    }
    input.clickTarget = null;
  }
  if (!moveX && !moveY && L.path.length) {
    const next = L.path[0];
    const dx = next.x + 0.5 - P.x, dy = next.y + 0.5 - P.y;
    if (Math.hypot(dx, dy) < 0.09) L.path.shift();
    else { const m = Math.hypot(dx, dy); moveX = dx / m; moveY = dy / m; }
  }

  if (input.take("dash") && L.dashCooldown <= 0 && (moveX || moveY)) {
    L.dashTimer = DASH_TIME;
    L.dashCooldown = DASH_COOLDOWN;
    L.dashDir = { x: moveX, y: moveY };
    sfx.dash();
    burst(game, P.x, P.y, "#39d6c0", 10, 1.2);
  }
  if (input.take("flare") && L.flares > 0 && L.flare <= 0) {
    L.flares -= 1; L.flare = 6;
    showBanner(game, "Flare lit", "The whole neighbourhood shows on your chart.");
    sfx.oil();
  }

  const sprinting = axis.sprint && L.stamina > 0.02 && (moveX || moveY);
  L.stamina = clamp(L.stamina + (sprinting ? -0.34 : 0.22) * dt, 0, 1);
  let speed = PLAYER_SPEED * (sprinting ? SPRINT_MULT : 1);
  if (L.oil <= 0) speed *= 0.72;
  let vx = moveX * speed, vy = moveY * speed;
  if (L.dashTimer > 0) {
    L.dashTimer -= dt;
    vx = L.dashDir.x * DASH_SPEED; vy = L.dashDir.y * DASH_SPEED;
  }
  const beforeX = P.x, beforeY = P.y;
  if (!collides(L, P.x + vx * dt, P.y)) P.x += vx * dt;
  if (!collides(L, P.x, P.y + vy * dt)) P.y += vy * dt;
  P.moving = Math.hypot(P.x - beforeX, P.y - beforeY) > 0.0004;
  if (P.moving) {
    const travelled = Math.hypot(P.x - beforeX, P.y - beforeY);
    L.distance += travelled;
    L.steps = Math.floor(L.distance * 2);
    P.walkPhase += dt * (sprinting ? 13 : 9);
    if (moveX) P.face = moveX > 0 ? 1 : -1;
    if (now > L.stepSoundAt) { sfx.step(); L.stepSoundAt = now + (sprinting ? 0.24 : 0.34); }
  }
  P.vx = vx; P.vy = vy;
  markExplored(game);

  // --- pickups
  const near = (item, r) => !item.taken && Math.hypot(P.x - (item.x + 0.5), P.y - (item.y + 0.5)) < (r || 0.42);
  for (const gem of L.gems) if (near(gem)) {
    gem.taken = true; L.gemsGot += 1; game.gemsTotal += 1;
    L.combo += 1; L.comboTimer = 4;
    const points = GEM_SCORE + (L.combo - 1) * 25;
    game.score += points;
    sfx.gem(L.combo);
    burst(game, gem.x + 0.5, gem.y + 0.5, "#39d6c0", 12, 1.5);
    floater(game, gem.x + 0.5, gem.y + 0.1, "+" + points + (L.combo > 1 ? "  x" + L.combo + " combo" : ""), "#39d6c0");
  }
  for (const flask of L.flasks) if (near(flask)) {
    flask.taken = true; L.oil = clamp(L.oil + 45, 0, OIL_MAX);
    sfx.oil(); floater(game, flask.x + 0.5, flask.y + 0.1, "Lantern oil +45", "#ffc94d");
    burst(game, flask.x + 0.5, flask.y + 0.5, "#ffc94d", 12, 1.3);
  }
  for (const heart of L.heartsPickups) if (near(heart)) {
    heart.taken = true; L.hearts = clamp(L.hearts + 1, 0, 5);
    sfx.heart(); floater(game, heart.x + 0.5, heart.y + 0.1, "+1 heart", "#ff6b81");
  }
  if (!L.hasKey && Math.hypot(P.x - (L.keyCell.x + 0.5), P.y - (L.keyCell.y + 0.5)) < 0.5) {
    L.hasKey = true;
    game.score += KEY_SCORE;
    sfx.key();
    burst(game, L.keyCell.x + 0.5, L.keyCell.y + 0.5, "#ffc94d", 30, 2.4);
    showBanner(game, "Golden key found!", "Follow the gold compass needle to the gate. +" + KEY_SCORE);
  }

  // --- portals
  if (L.portalCooldown <= 0) {
    for (const portal of L.portals) {
      if (Math.hypot(P.x - (portal.x + 0.5), P.y - (portal.y + 0.5)) < 0.34) {
        const other = L.portals[portal.pair];
        burst(game, P.x, P.y, "#9b7bff", 22, 2);
        P.x = other.x + 0.5; P.y = other.y + 0.5;
        L.path = []; L.portalCooldown = 1.2;
        sfx.portal();
        floater(game, P.x, P.y - 0.6, "Portal!", "#9b7bff");
        markExplored(game);
        break;
      }
    }
  }

  // --- spike traps: up for 0.9s of every 2.4s cycle, telegraphed by holes
  for (const trap of L.traps) {
    const cycle = (L.time + trap.phase) % 2.4;
    trap.up = cycle > 1.5;
    if (trap.up && Math.floor(P.x) === trap.x && Math.floor(P.y) === trap.y && L.dashTimer <= 0) hurt(game, "spike");
  }

  // --- sentinels hunt by corridor BFS, patrol when the trail is cold
  const playerCell = L.maze.at(clamp(Math.floor(P.x), 0, L.spec.cols - 1), clamp(Math.floor(P.y), 0, L.spec.rows - 1));
  for (const s of L.sentinels) {
    s.wobble += dt * 5;
    s.repath -= dt;
    if (s.stun > 0) { s.stun -= dt; continue; }
    const sCell = L.maze.at(clamp(Math.floor(s.x), 0, L.spec.cols - 1), clamp(Math.floor(s.y), 0, L.spec.rows - 1));
    const cellDist = Math.abs(sCell.x - playerCell.x) + Math.abs(sCell.y - playerCell.y);
    const hunting = cellDist <= 7 || (s.state === "hunt" && cellDist <= 11);
    if (hunting && !s.alerted) { s.alerted = true; if (now > L.nearWarnAt) { sfx.sentinelNear(); L.nearWarnAt = now + 2.5; } }
    if (!hunting) s.alerted = false;
    s.state = hunting ? "hunt" : "patrol";
    if (s.repath <= 0 || !s.path.length) {
      s.repath = hunting ? 0.45 : 1.4;
      let goal = playerCell;
      if (!hunting) {
        if (!s.target || (sCell === s.target)) {
          s.target = L.maze.cells[Math.floor(L.rng.next() * L.maze.cells.length)];
        }
        goal = s.target;
      }
      const path = findPath(L.maze, sCell, goal);
      s.path = path ? path.slice(1) : [];
    }
    if (s.path.length) {
      const next = s.path[0];
      const dx = next.x + 0.5 - s.x, dy = next.y + 0.5 - s.y;
      const m = Math.hypot(dx, dy);
      const sp = s.speed * (hunting ? 1.18 : 0.72);
      if (m < 0.06) s.path.shift();
      else { s.x += dx / m * sp * dt; s.y += dy / m * sp * dt; }
    }
    if (Math.hypot(P.x - s.x, P.y - s.y) < 0.46 && L.invuln <= 0) {
      hurt(game, "sentinel");
      s.stun = 2.2;   // the wraith recoils after striking — a fair escape window
      s.path = [];
      if (game.screen === "playing") {
        const dx = P.x - s.x, dy = P.y - s.y, m = Math.hypot(dx, dy) || 1;
        const nx = P.x + dx / m * 0.8, ny = P.y + dy / m * 0.8;
        if (!collides(L, nx, ny)) { P.x = nx; P.y = ny; }
      }
    }
  }

  // --- the gate
  const atExit = Math.hypot(P.x - (L.exit.x + 0.5), P.y - (L.exit.y + 0.5)) < 0.55;
  if (atExit && !L.hasKey && now > L.lockedHintAt) {
    L.lockedHintAt = now + 3;
    sfx.locked();
    showBanner(game, "The gate is locked", "It needs the golden key — follow the teal compass needle.", 2.6);
  }
  if (atExit && L.hasKey) {
    if (!L.gateOpen) { L.gateOpen = true; sfx.gate(); burst(game, L.exit.x + 0.5, L.exit.y + 0.5, "#ffc94d", 40, 2.8); }
    clearLevel(game);
  }
}

function clearLevel(game) {
  const L = game.level;
  const timeBonus = Math.max(0, Math.round((L.spec.par - L.time) * 8));
  const chartBonus = exploredPercent(game) * 4;
  const gained = CLEAR_SCORE + timeBonus + chartBonus;
  game.score += gained;
  game.totalSteps += L.steps;
  L.clearSummary = { timeBonus, chartBonus, gained };
  if (game.levelIndex >= LEVELS.length - 1) {
    game.screen = "victory";
    sfx.victory();
    const record = { score: game.score, time: Math.round(game.totalTime), gems: game.gemsTotal };
    if (!game.best || record.score > game.best.score) {
      game.best = record;
      try { localStorage.setItem("sunken-vault-best", JSON.stringify(record)); } catch { /* private mode */ }
    }
  } else {
    game.screen = "clear";
    sfx.clear();
  }
}

export function nextLevel(game) {
  loadLevel(game, game.levelIndex + 1);
  game.screen = "playing";
  showBanner(game, LEVELS[game.levelIndex].name, "A bigger maze, hungrier sentinels. Keep the lantern fed.");
}

export function compassTarget(game) {
  const L = game.level;
  return L.hasKey
    ? { x: L.exit.x + 0.5, y: L.exit.y + 0.5, label: "GATE", color: "#ffc94d" }
    : { x: L.keyCell.x + 0.5, y: L.keyCell.y + 0.5, label: "KEY", color: "#39d6c0" };
}
