// Maze digging and pathfinding. A maze is a grid of cells; each cell knows
// which of its four walls still stand. Digging is a recursive backtracker,
// then "braiding" knocks down a few extra walls so loops give the player
// escape routes around sentinels — a wrong turn costs time, not the run.
import { makeRng } from "./random.js";

export const DIRS = [
  { dx: 0, dy: -1, wall: "n", opposite: "s" },
  { dx: 1, dy: 0, wall: "e", opposite: "w" },
  { dx: 0, dy: 1, wall: "s", opposite: "n" },
  { dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function generateMaze(cols, rows, seed, braid) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, 0)];
  at(0, 0).seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nb = at(cur.x + d.dx, cur.y + d.dy);
      if (nb && !nb.seen) options.push({ d, nb });
    }
    if (!options.length) { stack.pop(); continue; }
    const { d, nb } = options[Math.floor(rng.next() * options.length)];
    cur.walls[d.wall] = false;
    nb.walls[d.opposite] = false;
    nb.seen = true;
    stack.push(nb);
  }
  // Braid: remove some dead-end walls to create loops.
  for (const cell of cells) {
    const standing = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    const open = 4 - DIRS.filter((d) => cell.walls[d.wall]).length;
    if (open === 1 && standing.length && rng.chance(braid * 4)) {
      const d = standing[Math.floor(rng.next() * standing.length)];
      cell.walls[d.wall] = false;
      at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
    }
  }
  for (const cell of cells) delete cell.seen;
  return { cols, rows, cells, at };
}

export function neighbours(maze, cell) {
  const out = [];
  for (const d of DIRS) {
    if (!cell.walls[d.wall]) {
      const nb = maze.at(cell.x + d.dx, cell.y + d.dy);
      if (nb) out.push(nb);
    }
  }
  return out;
}

// Breadth-first distances from one cell to every reachable cell.
export function distanceMap(maze, start) {
  const dist = new Map();
  const queue = [start];
  dist.set(start.y * maze.cols + start.x, 0);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d0 = dist.get(cur.y * maze.cols + cur.x);
    for (const nb of neighbours(maze, cur)) {
      const key = nb.y * maze.cols + nb.x;
      if (!dist.has(key)) { dist.set(key, d0 + 1); queue.push(nb); }
    }
  }
  return dist;
}

// Shortest cell path from start to goal (inclusive), or null if sealed.
export function findPath(maze, start, goal) {
  if (start === goal) return [start];
  const prev = new Map();
  const queue = [start];
  prev.set(start.y * maze.cols + start.x, null);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const nb of neighbours(maze, cur)) {
      const key = nb.y * maze.cols + nb.x;
      if (prev.has(key)) continue;
      prev.set(key, cur);
      if (nb === goal) {
        const path = [goal];
        let node = cur;
        while (node) { path.push(node); node = prev.get(node.y * maze.cols + node.x); }
        return path.reverse();
      }
      queue.push(nb);
    }
  }
  return null;
}

export function farthestCell(maze, dist, exclude) {
  let best = null, bestD = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cell.y * maze.cols + cell.x);
    if (d !== undefined && d > bestD && !(exclude && exclude.has(cell.y * maze.cols + cell.x))) {
      best = cell; bestD = d;
    }
  }
  return { cell: best, distance: bestD };
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
}

// Tile view for collision: a (2*cols+1) x (2*rows+1) grid where odd/odd
// tiles are cell floors and everything else is wall unless a passage opens it.
export function tileGrid(maze) {
  const w = maze.cols * 2 + 1, h = maze.rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  for (const cell of maze.cells) {
    tiles[(cell.y * 2 + 1) * w + cell.x * 2 + 1] = 0;
    if (!cell.walls.e) tiles[(cell.y * 2 + 1) * w + cell.x * 2 + 2] = 0;
    if (!cell.walls.s) tiles[(cell.y * 2 + 2) * w + cell.x * 2 + 1] = 0;
  }
  return { w, h, tiles, solid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true;
    return tiles[ty * w + tx] === 1;
  } };
}
