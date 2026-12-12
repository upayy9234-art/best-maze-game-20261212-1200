// Drawing the vault: stone walls with moss and torch-glow, a lantern-lit
// circle of sight, and the chart panel whose map fills in as you explore.
// The exit gate is always gold, the key always teal-lit, so the way out
// reads at a glance even in a thumbnail.
import { VIEW_W, VIEW_H, BOARD_W, TILE, COLORS, formatTime, clamp, lerp } from "./config.js";
import { exploredPercent, compassTarget } from "./state.js";

let camX = 0, camY = 0, camInit = false;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || 700) + " " + size + "px 'Trebuchet MS', Verdana, sans-serif";
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function worldToScreen(game, wx, wy) {
  return { x: (wx - camX) * TILE + BOARD_W / 2, y: (wy - camY) * TILE + VIEW_H / 2 };
}
export function screenToWorld(game, sx, sy) {
  if (sx > BOARD_W) return null;
  return { x: (sx - BOARD_W / 2) / TILE + camX, y: (sy - VIEW_H / 2) / TILE + camY };
}

export function drawGame(ctx, game, input, now) {
  const L = game.level;
  const P = L.player;
  if (!camInit) { camX = P.x; camY = P.y; camInit = true; }
  camX = lerp(camX, P.x, 0.12);
  camY = lerp(camY, P.y, 0.12);
  // Clamp the camera inside the maze so the board is always full of maze,
  // never half black void when the player hugs a border wall.
  const halfW = BOARD_W / TILE / 2, halfH = VIEW_H / TILE / 2;
  camX = L.spec.cols <= halfW * 2 ? L.spec.cols / 2 : clamp(camX, halfW - 0.4, L.spec.cols - halfW + 0.4);
  camY = L.spec.rows <= halfH * 2 ? L.spec.rows / 2 : clamp(camY, halfH - 0.4, L.spec.rows - halfH + 0.4);
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 22 : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 22 : 0;

  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, BOARD_W, VIEW_H); ctx.clip();
  ctx.translate(shakeX, shakeY);
  drawMaze(ctx, game, now);
  drawItems(ctx, game, now);
  drawSentinels(ctx, game, now);
  drawPlayer(ctx, game, now);
  drawParticles(ctx, game);
  drawFog(ctx, game, now);
  ctx.restore();

  if (game.flash > 0) {
    ctx.fillStyle = "rgba(255,70,90," + (game.flash * 0.35) + ")";
    ctx.fillRect(0, 0, BOARD_W, VIEW_H);
  }
  drawPanel(ctx, game, now);
  drawFloaters(ctx, game);
  if (input && input.joystick) drawJoystick(ctx, input.joystick);
  if (game.banner && game.screen === "playing") drawBanner(ctx, game);
  if (game.screen === "title") drawTitle(ctx, game, now);
  if (game.screen === "paused") drawOverlay(ctx, "PAUSED", "P or Esc to resume · R restarts the run · M mutes");
  if (game.screen === "help") drawHelp(ctx, game);
  if (game.screen === "clear") drawClear(ctx, game);
  if (game.screen === "over") drawGameOver(ctx, game);
  if (game.screen === "victory") drawVictory(ctx, game, now);
}

function cellShade(hue, x, y, light) {
  const v = ((x * 73856093) ^ (y * 19349663)) % 9;
  return "hsl(" + hue + ",32%," + (light + v) + "%)";
}

function drawMaze(ctx, game, now) {
  const L = game.level, hue = L.spec.hue;
  const x0 = Math.max(0, Math.floor(camX - BOARD_W / TILE / 2) - 1);
  const x1 = Math.min(L.spec.cols - 1, Math.ceil(camX + BOARD_W / TILE / 2) + 1);
  const y0 = Math.max(0, Math.floor(camY - VIEW_H / TILE / 2) - 1);
  const y1 = Math.min(L.spec.rows - 1, Math.ceil(camY + VIEW_H / TILE / 2) + 1);
  // floor
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const s = worldToScreen(game, x, y);
    ctx.fillStyle = cellShade(hue, x, y, 15);
    ctx.fillRect(s.x, s.y, TILE + 1, TILE + 1);
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    if ((x + y) % 2 === 0) ctx.fillRect(s.x + 3, s.y + 3, TILE - 6, TILE - 6);
  }
  // charted path from a mouse click
  if (L.path.length) {
    ctx.strokeStyle = "rgba(57,214,192,0.75)";
    ctx.lineWidth = 4; ctx.setLineDash([2, 9]); ctx.lineCap = "round";
    ctx.beginPath();
    const p0 = worldToScreen(game, L.player.x, L.player.y);
    ctx.moveTo(p0.x, p0.y);
    for (const c of L.path) { const s = worldToScreen(game, c.x + 0.5, c.y + 0.5); ctx.lineTo(s.x, s.y); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  // walls: thick stone with a lit top edge, drawn per standing wall
  const wallW = 11;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const cell = L.maze.at(x, y);
    const s = worldToScreen(game, x, y);
    const segs = [];
    if (cell.walls.n) segs.push([s.x - wallW / 2, s.y - wallW / 2, TILE + wallW, wallW]);
    if (cell.walls.w) segs.push([s.x - wallW / 2, s.y - wallW / 2, wallW, TILE + wallW]);
    if (y === L.spec.rows - 1 && cell.walls.s) segs.push([s.x - wallW / 2, s.y + TILE - wallW / 2, TILE + wallW, wallW]);
    if (x === L.spec.cols - 1 && cell.walls.e) segs.push([s.x + TILE - wallW / 2, s.y - wallW / 2, wallW, TILE + wallW]);
    for (const [wx, wy, ww, wh] of segs) {
      ctx.fillStyle = "hsl(" + hue + ",26%,30%)";
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = "hsl(" + hue + ",38%,46%)";
      ctx.fillRect(wx, wy, ww, Math.min(4, wh));
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(wx, wy + wh - 3, ww, 3);
    }
    // moss tufts and cracks, deterministic per cell
    const h = ((x * 2654435761) ^ (y * 40503)) >>> 0;
    if (h % 5 === 0) {
      ctx.fillStyle = "hsla(" + (hue + 40) + ",55%,42%,0.8)";
      ctx.beginPath();
      ctx.arc(s.x + 8 + (h % 26), s.y + 8 + ((h >> 5) % 26), 4.5, 0, 6.29);
      ctx.arc(s.x + 14 + (h % 20), s.y + 12 + ((h >> 7) % 20), 3.2, 0, 6.29);
      ctx.fill();
    }
  }
  // torches on a sparse lattice light the corridors beyond the lantern
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if ((x * 7 + y * 13) % 23 !== 0) continue;
    const s = worldToScreen(game, x + 0.5, y + 0.5);
    const flicker = 0.75 + Math.sin(now * 11 + x * 3 + y) * 0.18;
    const grad = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 95 * flicker);
    grad.addColorStop(0, "rgba(255,170,60,0.34)");
    grad.addColorStop(1, "rgba(255,170,60,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(s.x - 100, s.y - 100, 200, 200);
    ctx.fillStyle = "#ffcf7a";
    ctx.beginPath(); ctx.arc(s.x, s.y - 6, 4.5 * flicker + 1.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#7a4a21";
    ctx.fillRect(s.x - 2, s.y - 4, 4, 11);
  }
}

function glowDot(ctx, x, y, r, color, alpha) {
  const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

function drawItems(ctx, game, now) {
  const L = game.level;
  // spike traps
  for (const trap of L.traps) {
    const s = worldToScreen(game, trap.x, trap.y);
    if (s.x < -60 || s.x > BOARD_W + 60 || s.y < -60 || s.y > VIEW_H + 60) continue;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    roundRect(ctx, s.x + 6, s.y + 6, TILE - 12, TILE - 12, 6); ctx.fill();
    const cycle = (L.time + trap.phase) % 2.4;
    const rise = cycle > 1.5 ? Math.min(1, (cycle - 1.5) / 0.12) : cycle > 1.32 ? (cycle - 1.32) / 0.18 * 0.35 : 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const bx = s.x + 13 + i * 10, by = s.y + TILE - 10 - j * 4;
      ctx.fillStyle = "#0d0d14";
      ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, 6.29); ctx.fill();
      if (rise > 0) {
        ctx.fillStyle = "#cfd6e4";
        ctx.beginPath();
        ctx.moveTo(bx - 3.4, by); ctx.lineTo(bx, by - 17 * rise - j * 3); ctx.lineTo(bx + 3.4, by);
        ctx.closePath(); ctx.fill();
      }
    }
    if (cycle > 1.15 && cycle <= 1.5) text(ctx, "!", s.x + TILE / 2, s.y + 12, 17, "#ff6b81", "center", 900);
  }
  // portals
  for (const portal of L.portals) {
    const s = worldToScreen(game, portal.x + 0.5, portal.y + 0.5);
    glowDot(ctx, s.x, s.y, 52, "#9b7bff", 0.5);
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = "hsla(262,90%," + (72 - ring * 12) + "%,0.9)";
      ctx.lineWidth = 3.4 - ring * 0.7;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 15 - ring * 3.4, 20 - ring * 4, Math.sin(now * 2 + ring) * 0.25, now * (1.6 + ring * 0.5), now * (1.6 + ring * 0.5) + 4.4);
      ctx.stroke();
    }
  }
  // gems
  for (const gem of L.gems) {
    if (gem.taken) continue;
    const s = worldToScreen(game, gem.x + 0.5, gem.y + 0.5 + Math.sin(now * 3 + gem.phase) * 0.06);
    glowDot(ctx, s.x, s.y, 30, "#39d6c0", 0.55);
    ctx.fillStyle = "#39d6c0";
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 11); ctx.lineTo(s.x + 8, s.y - 2); ctx.lineTo(s.x, s.y + 12); ctx.lineTo(s.x - 8, s.y - 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.moveTo(s.x, s.y - 11); ctx.lineTo(s.x + 4, s.y - 2); ctx.lineTo(s.x, s.y + 3); ctx.lineTo(s.x - 4, s.y - 2); ctx.closePath(); ctx.fill();
  }
  for (const flask of L.flasks) {
    if (flask.taken) continue;
    const s = worldToScreen(game, flask.x + 0.5, flask.y + 0.5);
    glowDot(ctx, s.x, s.y, 34, "#ffc94d", 0.5);
    ctx.fillStyle = "#8a5a1d"; roundRect(ctx, s.x - 7, s.y - 3, 14, 16, 5); ctx.fill();
    ctx.fillStyle = "#ffc94d"; roundRect(ctx, s.x - 5, s.y + 2, 10, 9, 4); ctx.fill();
    ctx.fillStyle = "#5b3a12"; ctx.fillRect(s.x - 3, s.y - 11, 6, 8);
    text(ctx, "OIL", s.x, s.y + 22, 10, "#ffd98a", "center", 900);
  }
  for (const heart of L.heartsPickups) {
    if (heart.taken) continue;
    const s = worldToScreen(game, heart.x + 0.5, heart.y + 0.5 + Math.sin(now * 4) * 0.05);
    glowDot(ctx, s.x, s.y, 32, "#ff6b81", 0.5);
    drawHeart(ctx, s.x, s.y, 13, "#ff6b81");
  }
  // golden key on its plinth
  if (!L.hasKey) {
    const s = worldToScreen(game, L.keyCell.x + 0.5, L.keyCell.y + 0.5);
    glowDot(ctx, s.x, s.y, 74, "#39d6c0", 0.65);
    ctx.fillStyle = "rgba(20,26,46,0.85)";
    ctx.beginPath(); ctx.ellipse(s.x, s.y + 15, 20, 7, 0, 0, 6.29); ctx.fill();
    drawKey(ctx, s.x, s.y + Math.sin(now * 2.6) * 3, 1.25);
    text(ctx, "GOLDEN KEY", s.x, s.y - 34, 13, "#7df0dd", "center", 900);
  }
  drawGate(ctx, game, now);
  // start marker
  const st = worldToScreen(game, L.start.x + 0.5, L.start.y + 0.5);
  ctx.strokeStyle = "rgba(243,229,195,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(st.x, st.y, 15, 0, 6.29); ctx.stroke();
  text(ctx, "START", st.x, st.y + 26, 10, "rgba(243,229,195,0.75)", "center", 900);
}

function drawKey(ctx, x, y, scale) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.rotate(-0.5);
  ctx.strokeStyle = "#ffc94d"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(-9, 0, 8, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(20, 0); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(14, 8); ctx.moveTo(20, 0); ctx.lineTo(20, 10); ctx.stroke();
  ctx.restore();
}

function drawHeart(ctx, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.85);
  ctx.bezierCurveTo(x - size * 1.25, y - size * 0.1, x - size * 0.62, y - size * 1.05, x, y - size * 0.38);
  ctx.bezierCurveTo(x + size * 0.62, y - size * 1.05, x + size * 1.25, y - size * 0.1, x, y + size * 0.85);
  ctx.fill();
}

function drawGate(ctx, game, now) {
  const L = game.level;
  const s = worldToScreen(game, L.exit.x + 0.5, L.exit.y + 0.5);
  const open = L.hasKey;
  glowDot(ctx, s.x, s.y, 92, open ? "#ffc94d" : "#5a6a9a", open ? 0.85 : 0.45);
  // stone arch
  ctx.fillStyle = "#2b3557";
  roundRect(ctx, s.x - 27, s.y - 34, 54, 68, 24); ctx.fill();
  ctx.fillStyle = open ? "#ffe9a8" : "#10162a";
  roundRect(ctx, s.x - 19, s.y - 27, 38, 61, 17); ctx.fill();
  if (open) {
    const grad = ctx.createLinearGradient(s.x, s.y - 27, s.x, s.y + 34);
    grad.addColorStop(0, "#fff6d8"); grad.addColorStop(1, "#ffb84d");
    ctx.fillStyle = grad;
    roundRect(ctx, s.x - 19, s.y - 27, 38, 61, 17); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = now * 1.8 + i * 1.05;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 13, s.y + Math.sin(a * 1.3) * 20, 2.2, 0, 6.29); ctx.fill();
    }
    text(ctx, "EXIT OPEN!", s.x, s.y - 50, 16, "#ffc94d", "center", 900);
  } else {
    ctx.strokeStyle = "#8fa0cc"; ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(s.x + i * 11, s.y - 24); ctx.lineTo(s.x + i * 11, s.y + 30); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(s.x - 17, s.y - 4); ctx.lineTo(s.x + 17, s.y - 4); ctx.stroke();
    // padlock
    ctx.fillStyle = "#ffc94d"; roundRect(ctx, s.x - 10, s.y - 2, 20, 17, 4); ctx.fill();
    ctx.strokeStyle = "#e08a1e"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s.x, s.y - 2, 7, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = "#5b3a12"; ctx.beginPath(); ctx.arc(s.x, s.y + 6, 3.2, 0, 6.29); ctx.fill();
    text(ctx, "LOCKED GATE", s.x, s.y - 50, 15, "#aebcf0", "center", 900);
  }
}

function drawSentinels(ctx, game, now) {
  for (const s of game.level.sentinels) {
    const p = worldToScreen(game, s.x, s.y + Math.sin(s.wobble) * 0.045);
    glowDot(ctx, p.x, p.y, 46, s.state === "hunt" ? "#ff6b81" : "#9b7bff", 0.5);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 18, 15, 5.5, 0, 0, 6.29); ctx.fill();
    // hooded wraith body
    const grad = ctx.createLinearGradient(p.x, p.y - 24, p.x, p.y + 20);
    grad.addColorStop(0, s.state === "hunt" ? "#5b2333" : "#33255e");
    grad.addColorStop(1, "#14102a");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(p.x - 15, p.y + 19);
    ctx.quadraticCurveTo(p.x - 18, p.y - 16, p.x, p.y - 25);
    ctx.quadraticCurveTo(p.x + 18, p.y - 16, p.x + 15, p.y + 19);
    for (let i = 0; i < 4; i++) ctx.lineTo(p.x + 11 - i * 7.3, p.y + 13 + Math.sin(now * 7 + i * 1.7 + s.wobble) * 3.4);
    ctx.closePath(); ctx.fill();
    // burning eyes
    const eye = s.state === "hunt" ? "#ff4757" : "#c4a8ff";
    ctx.fillStyle = eye;
    ctx.beginPath(); ctx.arc(p.x - 6, p.y - 9, 3.1, 0, 6.29); ctx.arc(p.x + 6, p.y - 9, 3.1, 0, 6.29); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath(); ctx.arc(p.x - 6, p.y - 9, 1.2, 0, 6.29); ctx.arc(p.x + 6, p.y - 9, 1.2, 0, 6.29); ctx.fill();
    if (s.state === "hunt") text(ctx, "!", p.x, p.y - 38, 21, "#ff6b81", "center", 900);
  }
}

function drawPlayer(ctx, game, now) {
  const L = game.level, P = L.player;
  const p = worldToScreen(game, P.x, P.y);
  if (L.invuln > 0 && Math.floor(now * 14) % 2 === 0 && game.screen === "playing") ctx.globalAlpha = 0.45;
  glowDot(ctx, p.x, p.y, 120, "#ffbe55", 0.55);
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 19, 14, 5, 0, 0, 6.29); ctx.fill();
  const bob = P.moving ? Math.abs(Math.sin(P.walkPhase)) * 3.2 : Math.sin(now * 2.2) * 1.1;
  const y = p.y - bob;
  // cloak
  const grad = ctx.createLinearGradient(p.x, y - 22, p.x, y + 20);
  grad.addColorStop(0, "#1f8a7d"); grad.addColorStop(1, "#0f4f4a");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(p.x - 13, y + 19);
  ctx.quadraticCurveTo(p.x - 16, y - 12, p.x, y - 20);
  ctx.quadraticCurveTo(p.x + 16, y - 12, p.x + 13, y + 19);
  ctx.quadraticCurveTo(p.x, y + 13, p.x - 13, y + 19);
  ctx.fill();
  ctx.strokeStyle = "#ffc94d"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(p.x - 11, y + 15); ctx.quadraticCurveTo(p.x, y + 10, p.x + 11, y + 15); ctx.stroke();
  // head + hood
  ctx.fillStyle = "#f2c79b";
  ctx.beginPath(); ctx.arc(p.x, y - 14, 9.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#14665c";
  ctx.beginPath(); ctx.arc(p.x, y - 16, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.beginPath(); ctx.moveTo(p.x - 11.5, y - 16); ctx.quadraticCurveTo(p.x, y - 31, p.x + 11.5, y - 16);
  ctx.quadraticCurveTo(p.x, y - 22, p.x - 11.5, y - 16); ctx.fill();
  ctx.fillStyle = "#22304d";
  ctx.beginPath(); ctx.arc(p.x - 3.6 + P.face * 1.6, y - 13, 1.7, 0, 6.29); ctx.arc(p.x + 3.6 + P.face * 1.6, y - 13, 1.7, 0, 6.29); ctx.fill();
  // lantern in the leading hand
  const lx = p.x + P.face * 17, ly = y + 4 + Math.sin(now * 5) * 1.6;
  ctx.strokeStyle = "#8a5a1d"; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(p.x + P.face * 9, y + 2); ctx.lineTo(lx, ly - 8); ctx.stroke();
  glowDot(ctx, lx, ly, 42, "#ffc94d", 0.9);
  ctx.fillStyle = "#3a2a12"; roundRect(ctx, lx - 6.5, ly - 9, 13, 18, 3); ctx.fill();
  ctx.fillStyle = "#ffd76a"; roundRect(ctx, lx - 4.2, ly - 6.5, 8.4, 13, 2); ctx.fill();
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath(); ctx.ellipse(lx, ly, 2.6, 4.6 + Math.sin(now * 13) * 0.8, 0, 0, 6.29); ctx.fill();
  if (L.hasKey) drawKey(ctx, p.x - P.face * 15, y - 2, 0.62);
  ctx.globalAlpha = 1;
  // dash cooldown ring
  if (L.dashCooldown > 0) {
    ctx.strokeStyle = "rgba(57,214,192,0.85)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + 6.29 * (1 - L.dashCooldown / 1.6)); ctx.stroke();
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const s = worldToScreen(game, p.x, p.y);
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFog(ctx, game, now) {
  const L = game.level;
  const p = worldToScreen(game, L.player.x, L.player.y);
  const oilFrac = L.oil / 100;
  let radius = 215 + oilFrac * 265 + Math.sin(now * 7) * 6;
  if (L.flare > 0) radius += 200;
  if (game.screen === "title") radius = 640;
  const grad = ctx.createRadialGradient(p.x, p.y, radius * 0.45, p.x, p.y, radius);
  grad.addColorStop(0, "rgba(5,8,18,0)");
  grad.addColorStop(0.72, "rgba(5,8,18,0.30)");
  grad.addColorStop(1, "rgba(5,8,18,0.78)");
  ctx.fillStyle = grad;
  ctx.fillRect(-40, -40, BOARD_W + 80, VIEW_H + 80);
  // vignette corners
  const vg = ctx.createRadialGradient(BOARD_W / 2, VIEW_H / 2, VIEW_H * 0.42, BOARD_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, BOARD_W, VIEW_H);
}

function drawFloaters(ctx, game) {
  for (const f of game.floaters) {
    const s = worldToScreen(game, f.x, f.y);
    ctx.save();
    ctx.globalAlpha = clamp(1.4 - f.age, 0, 1);
    ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 5;
    text(ctx, f.text, s.x, s.y, 17, f.color, "center", 900);
    ctx.restore();
  }
}

function drawJoystick(ctx, joy) {
  ctx.strokeStyle = "rgba(243,229,195,0.55)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 52, 0, 6.29); ctx.stroke();
  const m = Math.hypot(joy.dx, joy.dy) || 1;
  const cap = Math.min(m, 52);
  ctx.fillStyle = "rgba(255,201,77,0.85)";
  ctx.beginPath(); ctx.arc(joy.ox + joy.dx / m * cap, joy.oy + joy.dy / m * cap, 22, 0, 6.29); ctx.fill();
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  text(ctx, label, x, y - 9, 12.5, "#aebcf0", "left", 900);
  if (value) text(ctx, value, x + w, y - 9, 12.5, COLORS.parchment, "right", 900);
  ctx.fillStyle = "#0d1327"; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2); ctx.fill(); }
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, h / 2); ctx.stroke();
}

function drawPanel(ctx, game, now) {
  const L = game.level;
  const x = BOARD_W;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, 0, VIEW_W - x, VIEW_H);
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(x, 0, 3, VIEW_H);
  const px = x + 22, pw = VIEW_W - x - 44;
  text(ctx, "LANTERN OF THE", px, 30, 15, COLORS.teal, "left", 900);
  text(ctx, "SUNKEN VAULT", px, 56, 27, COLORS.parchment, "left", 900);
  text(ctx, L.spec.name, px, 84, 14.5, "#aebcf0", "left", 700);

  // timed + counted run, big and unmissable
  ctx.fillStyle = "#0d1327"; roundRect(ctx, px, 100, pw, 74, 12); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; roundRect(ctx, px, 100, pw, 74, 12); ctx.stroke();
  text(ctx, "TIME", px + 16, 120, 12, "#aebcf0", "left", 900);
  text(ctx, formatTime(L.time), px + 16, 148, 34, L.time > L.spec.par ? COLORS.rose : COLORS.parchment, "left", 900);
  text(ctx, "par " + formatTime(L.spec.par), px + 118, 152, 13, "#7f8fc0", "left", 700);
  text(ctx, "STEPS", px + pw - 16, 120, 12, "#aebcf0", "right", 900);
  text(ctx, String(L.steps), px + pw - 16, 148, 34, COLORS.parchment, "right", 900);
  text(ctx, "SCORE " + game.score.toLocaleString("en-US"), px + pw / 2, 190, 19, COLORS.gold, "center", 900);

  // hearts, key, gems
  for (let i = 0; i < 5; i++) drawHeart(ctx, px + 16 + i * 34, 222, 12, i < L.hearts ? COLORS.rose : "#39415f");
  if (L.hasKey) { drawKey(ctx, px + 192, 222, 0.85); text(ctx, "KEY HELD", px + 216, 222, 13, COLORS.gold, "left", 900); }
  else text(ctx, "NO KEY YET", px + 192, 222, 12.5, "#7f8fc0", "left", 900);
  text(ctx, "◆ " + L.gemsGot + "/" + L.gems.length, px + pw, 222, 16, COLORS.teal, "right", 900);
  if (L.combo > 1) text(ctx, "COMBO x" + L.combo, px + pw, 243, 13.5, COLORS.gold, "right", 900);

  bar(ctx, px, 262, pw, 13, L.oil / 100, L.oil < 25 ? COLORS.rose : COLORS.gold,
    "LANTERN OIL", Math.round(L.oil) + "%" + (L.oil <= 0 ? " — DARK!" : ""));
  bar(ctx, px, 302, pw, 10, L.stamina, COLORS.teal, "SPRINT STAMINA (Shift)", "");
  text(ctx, "Flares (F): " + "✦".repeat(L.flares) + "✧".repeat(Math.max(0, 2 - L.flares)) +
    "    Dash (Space): " + (L.dashCooldown <= 0 ? "READY" : L.dashCooldown.toFixed(1) + "s"),
    px, 330, 13.5, "#aebcf0", "left", 700);

  drawMinimap(ctx, game, px, 364, pw, 236, now);

  // compass to the objective
  const target = compassTarget(game);
  const angle = Math.atan2(target.y - L.player.y, target.x - L.player.x);
  const cx = px + 34, cy = 648;
  ctx.fillStyle = "#0d1327"; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 6.29); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 6.29); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.fillStyle = target.color;
  ctx.beginPath(); ctx.moveTo(23, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, target.label + " " + Math.round(Math.hypot(target.x - L.player.x, target.y - L.player.y)) + " cells",
    cx + 44, cy - 9, 16, target.color, "left", 900);
  text(ctx, L.hasKey ? "Reach the golden gate!" : "Grab the key, then the gate", cx + 44, cy + 13, 13, "#aebcf0", "left", 700);
  text(ctx, "WASD/arrows · click = chart path · H help", px, 700, 12.5, "#7f8fc0", "left", 700);
}

function drawMinimap(ctx, game, x, y, w, h, now) {
  const L = game.level;
  text(ctx, "VAULT CHART — fills as you explore", x, y - 10, 12.5, "#aebcf0", "left", 900);
  text(ctx, exploredPercent(game) + "% charted", x + w, y - 10, 12.5, COLORS.gold, "right", 900);
  ctx.fillStyle = "#0a0f22"; roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 1.6; roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  const cell = Math.min((w - 16) / L.spec.cols, (h - 16) / L.spec.rows);
  const ox = x + (w - cell * L.spec.cols) / 2, oy = y + (h - cell * L.spec.rows) / 2;
  for (let cy = 0; cy < L.spec.rows; cy++) for (let cx = 0; cx < L.spec.cols; cx++) {
    if (!L.explored.has(cy * L.spec.cols + cx)) continue;
    const cellObj = L.maze.at(cx, cy);
    ctx.fillStyle = "hsl(" + L.spec.hue + ",34%,30%)";
    ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    ctx.fillStyle = "hsl(" + L.spec.hue + ",30%,58%)";
    const t = Math.max(1.4, cell * 0.16);
    if (cellObj.walls.n) ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, t);
    if (cellObj.walls.s) ctx.fillRect(ox + cx * cell, oy + (cy + 1) * cell - t, cell, t);
    if (cellObj.walls.w) ctx.fillRect(ox + cx * cell, oy + cy * cell, t, cell);
    if (cellObj.walls.e) ctx.fillRect(ox + (cx + 1) * cell - t, oy + cy * cell, t, cell);
  }
  const dot = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, 6.29); ctx.fill();
  };
  for (const gem of L.gems) if (!gem.taken && L.explored.has(gem.y * L.spec.cols + gem.x)) dot(gem.x, gem.y, 2.4, COLORS.teal);
  for (const s of L.sentinels) {
    const sx = Math.floor(s.x), sy = Math.floor(s.y);
    if (L.explored.has(sy * L.spec.cols + sx)) dot(sx, sy, 3.4, COLORS.rose);
  }
  // key + gate always charted once their room is seen; gate pulses gold
  if (!L.hasKey && L.explored.has(L.keyCell.y * L.spec.cols + L.keyCell.x)) {
    dot(L.keyCell.x, L.keyCell.y, 4.4, COLORS.teal);
    text(ctx, "KEY", ox + (L.keyCell.x + 0.5) * cell, oy + L.keyCell.y * cell - 7, 10, COLORS.teal, "center", 900);
  }
  if (L.explored.has(L.exit.y * L.spec.cols + L.exit.x) || L.hasKey) {
    const pulse = 4.6 + Math.sin(now * 5) * 1.3;
    dot(L.exit.x, L.exit.y, pulse, COLORS.gold);
    text(ctx, "EXIT", ox + (L.exit.x + 0.5) * cell, oy + L.exit.y * cell - 8, 10.5, COLORS.gold, "center", 900);
  }
  dot(L.start.x, L.start.y, 3, COLORS.parchment);
  // player arrow
  const pxp = ox + L.player.x * cell, pyp = oy + L.player.y * cell;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(pxp, pyp, 4.6, 0, 6.29); ctx.fill();
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(pxp, pyp, 7.6 + Math.sin(now * 5) * 1.2, 0, 6.29); ctx.stroke();
}

function drawBanner(ctx, game) {
  const b = game.banner;
  const w = Math.min(620, BOARD_W - 90);
  const x = (BOARD_W - w) / 2, y = 26;
  ctx.fillStyle = "rgba(13,19,39,0.92)"; roundRect(ctx, x, y, w, 76, 14); ctx.fill();
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2; roundRect(ctx, x, y, w, 76, 14); ctx.stroke();
  text(ctx, b.text, BOARD_W / 2, y + 27, 25, COLORS.parchment, "center", 900);
  text(ctx, b.sub, BOARD_W / 2, y + 56, 14.5, "#aebcf0", "center", 700);
}

function panelCard(ctx, w, h) {
  const x = (BOARD_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = "rgba(6,9,20,0.55)"; ctx.fillRect(0, 0, BOARD_W, VIEW_H);
  ctx.fillStyle = "rgba(16,22,42,0.97)"; roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2.6; roundRect(ctx, x, y, w, h, 20); ctx.stroke();
  return { x, y, w, h, cx: BOARD_W / 2 };
}

function drawTitle(ctx, game, now) {
  const card = panelCard(ctx, 660, 520);
  text(ctx, "🏮", card.cx, card.y + 58, 44, COLORS.gold, "center", 900);
  text(ctx, "LANTERN OF THE", card.cx, card.y + 112, 30, COLORS.teal, "center", 900);
  text(ctx, "SUNKEN VAULT", card.cx, card.y + 156, 52, COLORS.parchment, "center", 900);
  text(ctx, "Five procedurally-dug vault floors. One lantern. Every floor hides", card.cx, card.y + 196, 16.5, "#c6d0f2", "center", 700);
  text(ctx, "a golden key, a locked gate, gems, spike traps, portals — and", card.cx, card.y + 220, 16.5, "#c6d0f2", "center", 700);
  text(ctx, "sentinels that hunt you through the corridors. Chart the maze", card.cx, card.y + 244, 16.5, "#c6d0f2", "center", 700);
  text(ctx, "as you go: your map fills in, your run is timed and counted.", card.cx, card.y + 268, 16.5, "#c6d0f2", "center", 700);
  const lines = [
    "WASD / arrows — move        Shift — sprint        Space — dash",
    "Mouse click — chart a path    F — flare (reveals chart)    P — pause",
    "Grab the KEY, then reach the golden EXIT gate before oil runs dry.",
  ];
  lines.forEach((line, i) => text(ctx, line, card.cx, card.y + 308 + i * 27, 15, i === 2 ? COLORS.gold : "#aebcf0", "center", 700));
  const pulse = 0.75 + Math.sin(now * 4) * 0.25;
  ctx.save(); ctx.globalAlpha = pulse;
  ctx.fillStyle = COLORS.gold; roundRect(ctx, card.cx - 150, card.y + 404, 300, 54, 14); ctx.fill();
  text(ctx, "▶  PRESS ENTER TO DESCEND", card.cx, card.y + 432, 18, "#241703", "center", 900);
  ctx.restore();
  if (game.best) text(ctx, "Best run: " + game.best.score.toLocaleString("en-US") + " pts · " + formatTime(game.best.time) + " · " + game.best.gems + " gems",
    card.cx, card.y + 486, 14, "#7f8fc0", "center", 700);
}

function drawOverlay(ctx, title, sub) {
  const card = panelCard(ctx, 520, 210);
  text(ctx, title, card.cx, card.y + 78, 44, COLORS.parchment, "center", 900);
  text(ctx, sub, card.cx, card.y + 138, 15.5, "#aebcf0", "center", 700);
}

function drawHelp(ctx, game) {
  const card = panelCard(ctx, 640, 500);
  text(ctx, "HOW TO PLAY", card.cx, card.y + 52, 34, COLORS.parchment, "center", 900);
  const rows = [
    ["Move", "WASD / arrow keys / touch joystick"],
    ["Chart a path", "Click any corridor — you walk the shortest route"],
    ["Sprint / Dash", "Shift (stamina) / Space (brief burst, crosses spikes)"],
    ["Objective", "Golden KEY first, then the golden EXIT gate"],
    ["Lantern oil", "Drains over time; oil flasks refill it. Dark = slow"],
    ["Flare (F)", "Burns bright: bigger sight + chart reveal, 2 per floor"],
    ["Sentinels", "Red eyes = hunting. They pathfind; break line of route"],
    ["Spikes", "Holes warn, spikes rise — dash over or wait them out"],
    ["Portals", "Violet rings teleport you across the floor"],
    ["Scoring", "Gems + combo, key, clear bonus, par time, % charted"],
  ];
  rows.forEach((row, i) => {
    text(ctx, row[0], card.x + 44, card.y + 104 + i * 34, 15.5, COLORS.gold, "left", 900);
    text(ctx, row[1], card.x + 190, card.y + 104 + i * 34, 15, "#c6d0f2", "left", 700);
  });
  text(ctx, "H or Enter to close", card.cx, card.y + 462, 15, "#7f8fc0", "center", 700);
}

function statRows(ctx, card, rows, startY) {
  rows.forEach((row, i) => {
    text(ctx, row[0], card.x + 70, startY + i * 36, 17, "#aebcf0", "left", 700);
    text(ctx, row[1], card.x + card.w - 70, startY + i * 36, 19, row[2] || COLORS.parchment, "right", 900);
  });
}

function drawClear(ctx, game) {
  const L = game.level;
  const card = panelCard(ctx, 580, 470);
  text(ctx, "✦ VAULT CLEARED ✦", card.cx, card.y + 60, 38, COLORS.gold, "center", 900);
  text(ctx, L.spec.name, card.cx, card.y + 100, 17, "#aebcf0", "center", 700);
  statRows(ctx, card, [
    ["Floor time", formatTime(L.time) + "  (par " + formatTime(L.spec.par) + ")"],
    ["Steps taken", String(L.steps)],
    ["Gems found", L.gemsGot + " / " + L.gems.length, COLORS.teal],
    ["Chart filled", exploredPercent(game) + "%"],
    ["Time bonus", "+" + L.clearSummary.timeBonus],
    ["Chart bonus", "+" + L.clearSummary.chartBonus],
    ["Floor total", "+" + L.clearSummary.gained, COLORS.gold],
    ["Run score", game.score.toLocaleString("en-US"), COLORS.gold],
  ], card.y + 148);
  text(ctx, "▶  ENTER — descend to " + "Vault " + ["II", "III", "IV", "V"][game.levelIndex], card.cx, card.y + 432, 18, COLORS.teal, "center", 900);
}

function drawGameOver(ctx, game) {
  const L = game.level;
  const card = panelCard(ctx, 580, 430);
  text(ctx, "THE LANTERN GOES OUT", card.cx, card.y + 66, 36, COLORS.rose, "center", 900);
  text(ctx, "The sentinels keep " + L.spec.name + "… this time.", card.cx, card.y + 108, 16, "#aebcf0", "center", 700);
  statRows(ctx, card, [
    ["Reached", L.spec.name],
    ["Run time", formatTime(game.totalTime)],
    ["Score", game.score.toLocaleString("en-US"), COLORS.gold],
    ["Gems gathered", String(game.gemsTotal), COLORS.teal],
    ["Chart filled", exploredPercent(game) + "%"],
  ], card.y + 162);
  text(ctx, "▶  ENTER — light a new lantern", card.cx, card.y + 386, 18, COLORS.teal, "center", 900);
}

function drawVictory(ctx, game, now) {
  const card = panelCard(ctx, 620, 500);
  for (let i = 0; i < 26; i++) {
    const x = card.x + ((i * 173 + Math.floor(now * 60)) % card.w);
    const y = card.y + ((i * 97 + Math.floor(now * 90)) % card.h);
    ctx.fillStyle = ["#ffc94d", "#39d6c0", "#ff6b81", "#9b7bff"][i % 4];
    ctx.save(); ctx.translate(x, y); ctx.rotate(now * 2 + i);
    ctx.fillRect(-4, -2, 8, 4); ctx.restore();
  }
  text(ctx, "🏆", card.cx, card.y + 62, 46, COLORS.gold, "center", 900);
  text(ctx, "HEART OF THE VAULT CLAIMED!", card.cx, card.y + 118, 32, COLORS.gold, "center", 900);
  text(ctx, "All five floors charted, keyed and escaped. The lantern still burns.", card.cx, card.y + 152, 15.5, "#c6d0f2", "center", 700);
  statRows(ctx, card, [
    ["Final score", game.score.toLocaleString("en-US"), COLORS.gold],
    ["Total time", formatTime(game.totalTime)],
    ["Total steps", String(game.totalSteps)],
    ["Gems gathered", String(game.gemsTotal), COLORS.teal],
    ["Best run", game.best ? game.best.score.toLocaleString("en-US") + " pts" : "—"],
  ], card.y + 204);
  const stars = game.score >= 14000 ? 3 : game.score >= 9000 ? 2 : 1;
  text(ctx, "★".repeat(stars) + "☆".repeat(3 - stars), card.cx, card.y + 402, 40, COLORS.gold, "center", 900);
  text(ctx, "▶  ENTER — a new seed, a new vault", card.cx, card.y + 456, 18, COLORS.teal, "center", 900);
}
