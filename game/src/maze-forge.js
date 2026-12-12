// maze-forge.js — deterministic maze generation and route finding.
//
// A gallery is carved on a cell lattice with a seeded recursive backtracker,
// then a few extra walls are knocked through so wrong turns loop instead of
// always dead-ending. The carved cells are expanded to a tile grid
// (2*cols+1 by 2*rows+1) where wall tiles are solid; everything else in the
// game — movement, keepers, the chart — speaks in tile coordinates.
// Same seed + same gallery data = the same maze, every time.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stable per-tile hash for stone speckles and puddles (visual only).
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 2246822519, 3266489917) ^ Math.imul(salt + 1, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const DIRS = [
  { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
];

export function forgeGallery(gallery, seed) {
  const rng = makeRng(seed * 1000003 + gallery.salt);
  const { cols, rows } = gallery;
  // walls[cy][cx] = {n,e,s,w} booleans, all closed to begin with.
  const walls = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push({ n: 1, e: 1, s: 1, w: 1, seen: 0 });
    walls.push(row);
  }
  const stack = [{ x: 0, y: rows - 1 }];
  walls[rows - 1][0].seen = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ ...d, x: cur.x + d.dx, y: cur.y + d.dy }))
      .filter((o) => o.x >= 0 && o.y >= 0 && o.x < cols && o.y < rows && !walls[o.y][o.x].seen);
    if (!options.length) { stack.pop(); continue; }
    const pick = options[Math.floor(rng() * options.length)];
    const a = walls[cur.y][cur.x];
    const b = walls[pick.y][pick.x];
    if (pick.dx === 1) { a.e = 0; b.w = 0; }
    if (pick.dx === -1) { a.w = 0; b.e = 0; }
    if (pick.dy === 1) { a.s = 0; b.n = 0; }
    if (pick.dy === -1) { a.n = 0; b.s = 0; }
    b.seen = 1;
    stack.push({ x: pick.x, y: pick.y });
  }
  // Knock through a handful of extra walls: loops reward explorers who
  // chalk their turns, and give keepers more than one way to reach you.
  const loops = Math.floor(cols * rows * 0.07);
  for (let i = 0; i < loops; i++) {
    const x = Math.floor(rng() * cols);
    const y = Math.floor(rng() * rows);
    if (x + 1 < cols && rng() < 0.5) { walls[y][x].e = 0; walls[y][x + 1].w = 0; }
    else if (y + 1 < rows) { walls[y][x].s = 0; walls[y + 1][x].n = 0; }
  }

  // Expand to tiles: cell centres at odd coordinates, walls between them.
  const tw = cols * 2 + 1;
  const th = rows * 2 + 1;
  const solid = new Uint8Array(tw * th).fill(1);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const tx = cx * 2 + 1;
      const ty = cy * 2 + 1;
      solid[ty * tw + tx] = 0;
      const w = walls[cy][cx];
      if (!w.e) solid[ty * tw + tx + 1] = 0;
      if (!w.s) solid[(ty + 1) * tw + tx] = 0;
      if (!w.w) solid[ty * tw + tx - 1] = 0;
      if (!w.n) solid[(ty - 1) * tw + tx] = 0;
    }
  }

  const start = { x: 1, y: th - 2 };
  const dist = bfsDistances(solid, tw, th, start);
  // The exit gate stands at the far end of the longest honest walk.
  let exit = start;
  let best = -1;
  for (let y = 1; y < th; y += 2) {
    for (let x = 1; x < tw; x += 2) {
      const d = dist[y * tw + x];
      if (d > best) { best = d; exit = { x, y }; }
    }
  }
  const solution = bfsPath(solid, tw, th, start, exit);

  // Locked brass gates sit ON the solution route, spaced along it, so the
  // player must detour for keys instead of strolling straight to the gate.
  const gates = [];
  for (let i = 0; i < gallery.gates; i++) {
    const frac = (i + 1) / (gallery.gates + 1);
    let idx = Math.floor(solution.length * frac);
    while (idx < solution.length - 4 && gates.some((g) => Math.abs(g.pathIndex - idx) < 8)) idx++;
    const tile = solution[Math.min(idx, solution.length - 5)];
    if (tile) gates.push({ x: tile.x, y: tile.y, open: false, pathIndex: idx });
  }

  // Brass keys hide in dead ends reachable before their gate: key i must be
  // findable without passing gate i, or the gallery would be unwinnable.
  const deadEnds = [];
  for (let y = 1; y < th; y += 2) {
    for (let x = 1; x < tw; x += 2) {
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      let open = 0;
      for (const d of DIRS) if (!solid[(y + d.dy) * tw + x + d.dx]) open++;
      if (open === 1) deadEnds.push({ x, y, d: dist[y * tw + x] });
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);
  const keys = [];
  const usedKey = new Set();
  for (let i = 0; i < gates.length; i++) {
    const gateDist = dist[gates[i].y * tw + gates[i].x];
    const prevGateDist = i === 0 ? 0 : dist[gates[i - 1].y * tw + gates[i - 1].x];
    let pick = deadEnds.find((c) => !usedKey.has(c.y * tw + c.x) && c.d < gateDist && c.d > prevGateDist - 6);
    if (!pick) pick = deadEnds.find((c) => !usedKey.has(c.y * tw + c.x) && c.d < gateDist);
    if (!pick) pick = deadEnds.find((c) => !usedKey.has(c.y * tw + c.x));
    if (pick) { usedKey.add(pick.y * tw + pick.x); keys.push({ x: pick.x, y: pick.y, taken: false }); }
  }

  // Oil fonts: quiet corners off the main route where the lamp can drink.
  const fonts = [];
  const fontPool = deadEnds.filter((c) => !usedKey.has(c.y * tw + c.x));
  for (let i = 0; i < gallery.oilFonts && fontPool.length; i++) {
    const pick = fontPool.splice(Math.floor(rng() * fontPool.length), 1)[0];
    fonts.push({ x: pick.x, y: pick.y, charge: 1 });
  }

  // Keeper patrol posts: far from the start, spread across the gallery.
  const posts = [];
  const far = [];
  for (let y = 1; y < th; y += 2) {
    for (let x = 1; x < tw; x += 2) {
      const d = dist[y * tw + x];
      if (d > best * 0.35) far.push({ x, y, d });
    }
  }
  for (let i = 0; i < gallery.keepers.length && far.length; i++) {
    far.sort((a, b) => {
      const spread = (p) => Math.min(...posts.map((q) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y)), 99);
      return spread(b) - spread(a) || b.d - a.d;
    });
    posts.push(far.shift());
  }

  return { tw, th, solid, start, exit, solution, gates, keys, fonts, posts, dist, longest: best, rng };
}

export function bfsDistances(solid, tw, th, from, blocked = null) {
  const dist = new Int32Array(tw * th).fill(-1);
  const queue = [from.y * tw + from.x];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % tw;
    const cy = Math.floor(cur / tw);
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      const ni = ny * tw + nx;
      if (dist[ni] !== -1 || solid[ni]) continue;
      if (blocked && blocked.has(ni)) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

export function bfsPath(solid, tw, th, from, to, blocked = null) {
  const prev = new Int32Array(tw * th).fill(-2);
  const queue = [from.y * tw + from.x];
  prev[queue[0]] = -1;
  const goal = to.y * tw + to.x;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === goal) break;
    const cx = cur % tw;
    const cy = Math.floor(cur / tw);
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      const ni = ny * tw + nx;
      if (prev[ni] !== -2 || solid[ni]) continue;
      if (blocked && blocked.has(ni) && ni !== goal) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (prev[goal] === -2) return [];
  const path = [];
  for (let cur = goal; cur !== -1; cur = prev[cur]) {
    path.push({ x: cur % tw, y: Math.floor(cur / tw) });
  }
  return path.reverse();
}

export function isSolid(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.tw || y >= maze.th) return true;
  return maze.solid[y * maze.tw + x] === 1;
}
