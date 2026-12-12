// Lantern of the Sunken Vault — shared tuning for every vault floor.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD_W = 884;          // maze viewport; the rest is the chart panel
export const TILE = 46;              // pixels per maze cell at zoom 1

export const LEVELS = [
  { name: "Vault I — The Moss Gate",      cols: 15, rows: 11, sentinels: 1, gems: 8,  traps: 3,  par: 75,  braid: 0.10, hue: 145 },
  { name: "Vault II — Flooded Halls",     cols: 19, rows: 13, sentinels: 2, gems: 11, traps: 5,  par: 110, braid: 0.12, hue: 190 },
  { name: "Vault III — Ember Deep",       cols: 23, rows: 15, sentinels: 3, gems: 14, traps: 8,  par: 150, braid: 0.13, hue: 24  },
  { name: "Vault IV — The Violet Dark",   cols: 27, rows: 17, sentinels: 4, gems: 17, traps: 11, par: 195, braid: 0.14, hue: 272 },
  { name: "Vault V — Heart of the Vault", cols: 31, rows: 19, sentinels: 5, gems: 20, traps: 14, par: 250, braid: 0.15, hue: 42  },
];

export const PLAYER_SPEED = 3.55;    // cells per second
export const SPRINT_MULT = 1.55;
export const DASH_SPEED = 9.5;
export const DASH_TIME = 0.16;
export const DASH_COOLDOWN = 1.6;
export const PLAYER_RADIUS = 0.21;   // under half a corridor tile, so corners never snag
export const OIL_MAX = 100;
export const OIL_DRAIN = 1.05;       // per second; flasks refill the lantern
export const GEM_SCORE = 150;
export const KEY_SCORE = 500;
export const CLEAR_SCORE = 1000;

export const COLORS = {
  ink: "#0b1020",
  panel: "#141a2e",
  panelEdge: "#2b3557",
  parchment: "#f3e5c3",
  gold: "#ffc94d",
  goldDeep: "#e08a1e",
  teal: "#39d6c0",
  rose: "#ff6b81",
  violet: "#9b7bff",
  fog: "rgba(5,8,18,0.88)",
};

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + String(r).padStart(2, "0");
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
