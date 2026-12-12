// main.js — wiring: input, the run loop, and painting the galleries.
//
// Wren walks smooth and continuous through tile corridors; the camera
// follows her lantern. This file owns the game state and the maze painting
// (stone, water sheen, gates, keys, the glowing stair), while the chart,
// keepers, lantern, water clock, HUD and sound each live in their own
// module with one clear job.

import { GALLERIES } from './gallery-data.js';
import { forgeGallery, isSolid, tileHash } from './maze-forge.js';
import { CartographerMap, roundRect } from './cartographer-map.js';
import { Keeper, KeeperState } from './keepers.js';
import { Lantern } from './lantern.js';
import { WaterClock } from './water-clock.js';
import { SoundWeaver } from './sound-weaver.js';
import { LAYOUT, drawTopLedger, drawSurveyColumn, drawToast, drawTitle, drawPause, drawComplete } from './hud-panels.js';

const TILE = 36;
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot') || '';

const sound = new SoundWeaver();

const state = {
  mode: 'title', // title | playing | paused | complete
  galleryIndex: 0,
  gallery: GALLERIES[0],
  maze: null,
  chart: null,
  keepers: [],
  lantern: new Lantern(),
  clock: new WaterClock(GALLERIES[0].waterSeconds),
  player: { x: 1.5, y: 1.5, facing: 1, walkPhase: 0, moving: false },
  aim: -0.5,
  mouse: { x: 640, y: 300 },
  keysHeld: 0,
  keysTurned: 0,
  steps: 0,
  catches: 0,
  chalkLeft: 0,
  chalkMarks: [],
  objective: '',
  toast: null,
  particles: [],
  shake: 0,
  bumpCooldown: 0,
  gateToastCooldown: 0,
  time: 0,
  frozen: Boolean(shot),
  lastTile: '',
};

const keysDown = new Set();

function toast(text, ttl = 2.6) {
  state.toast = { text, ttl };
}

function startGallery(index) {
  state.galleryIndex = index;
  state.gallery = GALLERIES[index];
  state.maze = forgeGallery(state.gallery, seed);
  state.chart = new CartographerMap(state.maze);
  state.keepers = state.gallery.keepers.map((name, i) =>
    new Keeper(name, state.maze.posts[i] || state.maze.exit, state.maze, seed * 31 + index * 101 + i * 17));
  state.lantern.reset();
  state.clock.reset(state.gallery.waterSeconds);
  state.player.x = state.maze.start.x + 0.5;
  state.player.y = state.maze.start.y + 0.5;
  state.player.moving = false;
  state.keysHeld = 0;
  state.keysTurned = 0;
  state.steps = 0;
  state.catches = 0;
  state.chalkLeft = state.gallery.chalk;
  state.chalkMarks = [];
  state.particles = [];
  state.lastTile = `${state.maze.start.x},${state.maze.start.y}`;
  state.chart.reveal(state.player.x, state.player.y, state.lantern.chartRadius());
  updateObjective();
}

function lockedGateAt(tx, ty) {
  return state.maze.gates.find((g) => !g.open && g.x === tx && g.y === ty) || null;
}

function tileBlocked(tx, ty) {
  if (isSolid(state.maze, tx, ty)) return true;
  return Boolean(lockedGateAt(tx, ty));
}

// Circle-vs-tiles collision, axis separated so Wren slides along walls.
function tryMove(dx, dy) {
  const p = state.player;
  const r = 0.30;
  const collides = (x, y) => {
    const minTx = Math.floor(x - r);
    const maxTx = Math.floor(x + r);
    const minTy = Math.floor(y - r);
    const maxTy = Math.floor(y + r);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!tileBlocked(tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(x, tx + 1));
        const nearY = Math.max(ty, Math.min(y, ty + 1));
        if (Math.hypot(x - nearX, y - nearY) < r) return true;
      }
    }
    return false;
  };
  let bumped = false;
  if (dx !== 0) {
    if (!collides(p.x + dx, p.y)) p.x += dx;
    else bumped = true;
  }
  if (dy !== 0) {
    if (!collides(p.x, p.y + dy)) p.y += dy;
    else bumped = true;
  }
  return bumped;
}

function updateObjective() {
  const locked = state.maze.gates.filter((g) => !g.open).length;
  const keysLeft = state.maze.keys.filter((k) => !k.taken).length;
  if (locked > 0 && state.keysHeld === 0 && keysLeft > 0) {
    state.objective = 'Find a brass key in a dead end — a locked gate bars the stair.';
  } else if (locked > 0 && state.keysHeld > 0) {
    state.objective = 'You carry brass. Take it to the locked gate on the route to the stair.';
  } else if (state.lantern.oil < 20) {
    state.objective = 'The lamp is thirsty. Find an oil font in a quiet corner.';
  } else {
    state.objective = 'Chart the corridors and reach the glowing EXIT stair before the water does.';
  }
}

function burst(x, y, colour, count = 26, speed = 2.6) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const v = speed * (0.4 + Math.random() * 0.8);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
      life: 0.9 + Math.random() * 0.7, age: 0, colour,
      size: 2 + Math.random() * 3,
    });
  }
}

function update(dt) {
  state.time += dt;
  if (state.toast) {
    state.toast.ttl -= dt;
    if (state.toast.ttl <= 0) state.toast = null;
  }
  state.bumpCooldown -= dt;
  state.gateToastCooldown -= dt;
  state.shake = Math.max(0, state.shake - dt * 3);

  for (const particle of state.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 3.4 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);

  if (state.mode !== 'playing') return;

  // --- walking ---
  let mx = 0;
  let my = 0;
  if (keysDown.has('a') || keysDown.has('arrowleft')) mx -= 1;
  if (keysDown.has('d') || keysDown.has('arrowright')) mx += 1;
  if (keysDown.has('w') || keysDown.has('arrowup')) my -= 1;
  if (keysDown.has('s') || keysDown.has('arrowdown')) my += 1;
  const len = Math.hypot(mx, my);
  state.player.moving = len > 0;
  if (len > 0) {
    const speed = state.lantern.oil <= 0 ? 2.7 : 4.7;
    const bumped = tryMove((mx / len) * speed * dt, (my / len) * speed * dt);
    if (mx !== 0) state.player.facing = mx > 0 ? 1 : -1;
    state.player.walkPhase += dt * 9;
    sound.step(state.clock.level() > 0.45);
    if (bumped && state.bumpCooldown <= 0) {
      sound.bump();
      state.shake = Math.min(0.35, state.shake + 0.16);
      state.bumpCooldown = 0.45;
    }
  }

  const tileKey = `${Math.floor(state.player.x)},${Math.floor(state.player.y)}`;
  if (tileKey !== state.lastTile) {
    state.lastTile = tileKey;
    state.steps++;
  }

  state.lantern.update(dt, state.player.moving);
  state.chart.reveal(state.player.x, state.player.y, state.lantern.chartRadius());

  // --- the flood ---
  if (state.clock.update(dt)) {
    sound.floodReset();
    const charted = state.chart;
    startGallery(state.galleryIndex);
    state.chart = charted; // the ink survives; only the run resets
    state.mode = 'playing';
    toast('The water took the gallery — chart kept, lamp refilled. Again!');
    return;
  }

  // --- pickups and gates ---
  for (const key of state.maze.keys) {
    if (!key.taken && Math.hypot(state.player.x - (key.x + 0.5), state.player.y - (key.y + 0.5)) < 0.58) {
      key.taken = true;
      state.keysHeld++;
      sound.key();
      burst(key.x + 0.5, key.y + 0.5, '#f4c65d', 18, 2);
      toast('Brass key in hand — somewhere, a gate is waiting.');
      updateObjective();
    }
  }
  for (const font of state.maze.fonts) {
    if (font.charge > 0 && Math.hypot(state.player.x - (font.x + 0.5), state.player.y - (font.y + 0.5)) < 0.62) {
      const gained = state.lantern.refill(55);
      if (gained > 4) {
        font.charge = 0;
        sound.oilFont();
        burst(font.x + 0.5, font.y + 0.5, '#ffb84d', 16, 1.6);
        toast('Oil font — the lantern drinks deep.');
        updateObjective();
      }
    }
  }
  for (const gate of state.maze.gates) {
    if (gate.open) continue;
    const near = Math.hypot(state.player.x - (gate.x + 0.5), state.player.y - (gate.y + 0.5)) < 1.25;
    if (!near) continue;
    if (state.keysHeld > 0) {
      gate.open = true;
      state.keysHeld--;
      state.keysTurned++;
      sound.gateOpen();
      burst(gate.x + 0.5, gate.y + 0.5, '#c9a24d', 30, 2.4);
      toast('The brass gate swings open. The stair is closer.');
      updateObjective();
    } else if (state.gateToastCooldown <= 0) {
      sound.gateLocked();
      toast('Locked. A brass key sleeps in a dead end somewhere.');
      state.gateToastCooldown = 3.5;
    }
  }

  // --- wardens ---
  for (const keeper of state.keepers) {
    const event = keeper.update(dt, state.player, state.maze.gates, state.lantern.oil > 0);
    if (event === 'spotted') {
      sound.keeperSpotted();
      toast(`${keeper.name} has your lamplight!`);
    } else if (event === 'caught') {
      state.catches++;
      state.lantern.spill(24);
      state.clock.steal(10);
      state.shake = 0.7;
      sound.keeperSting();
      burst(state.player.x, state.player.y, '#ff8a6a', 24, 2.4);
      toast(`${keeper.name} caught you — oil spilled, ten seconds lost!`);
      keeper.withdraw(state.maze.gates);
      updateObjective();
    }
  }

  // --- the stair ---
  const exitDist = Math.hypot(state.player.x - (state.maze.exit.x + 0.5), state.player.y - (state.maze.exit.y + 0.5));
  if (exitDist < 0.55) {
    state.mode = 'complete';
    sound.exitOpen();
    sound.galleryDone();
    burst(state.maze.exit.x + 0.5, state.maze.exit.y + 0.5, '#ffe9b8', 70, 3.6);
    burst(state.player.x, state.player.y, '#f4c65d', 40, 2.8);
  }
}

function doFlare() {
  if (state.mode !== 'playing') return;
  if (state.lantern.tryFlare()) {
    sound.flare();
    state.chart.reveal(state.player.x, state.player.y, state.lantern.chartRadius());
    let scattered = 0;
    for (const keeper of state.keepers) {
      if (keeper.distanceTo(state.player.x, state.player.y) < 7.5) {
        keeper.scatter(state.maze.gates);
        scattered++;
      }
    }
    burst(state.player.x, state.player.y, '#ffe9b8', 34, 3.2);
    toast(scattered ? 'Flare! The wardens scatter from the light.' : 'Flare! A wide circle joins the chart.');
  } else {
    toast('Not enough oil to flare — find an oil font.');
  }
}

function dropChalk() {
  if (state.mode !== 'playing') return;
  const tx = Math.floor(state.player.x);
  const ty = Math.floor(state.player.y);
  if (state.chalkMarks.some((m) => m.x === tx && m.y === ty)) return;
  if (state.chalkLeft <= 0) {
    toast('Out of chalk. The chart must remember for you now.');
    return;
  }
  state.chalkLeft--;
  state.chalkMarks.push({ x: tx, y: ty });
  sound.chalk();
}

// ---------- painting the maze ----------

function camera() {
  const view = LAYOUT.view;
  const worldW = state.maze.tw * TILE;
  const worldH = state.maze.th * TILE;
  let camX = state.player.x * TILE - view.w / 2;
  let camY = state.player.y * TILE - view.h / 2;
  camX = worldW <= view.w ? (worldW - view.w) / 2 : Math.max(0, Math.min(worldW - view.w, camX));
  camY = worldH <= view.h ? (worldH - view.h) / 2 : Math.max(0, Math.min(worldH - view.h, camY));
  if (state.shake > 0) {
    camX += Math.sin(state.time * 71) * state.shake * 7;
    camY += Math.cos(state.time * 63) * state.shake * 7;
  }
  return { camX, camY };
}

function toScreen(wx, wy, cam) {
  return {
    x: LAYOUT.view.x + wx * TILE - cam.camX,
    y: LAYOUT.view.y + wy * TILE - cam.camY,
  };
}

function drawMaze() {
  const view = LAYOUT.view;
  const cam = camera();
  const g = state.gallery;
  ctx.save();
  roundRect(ctx, view.x, view.y, view.w, view.h, 9);
  ctx.clip();
  ctx.fillStyle = '#0a2429';
  ctx.fillRect(view.x, view.y, view.w, view.h);

  const minTx = Math.max(0, Math.floor(cam.camX / TILE) - 1);
  const maxTx = Math.min(state.maze.tw - 1, Math.ceil((cam.camX + view.w) / TILE) + 1);
  const minTy = Math.max(0, Math.floor(cam.camY / TILE) - 1);
  const maxTy = Math.min(state.maze.th - 1, Math.ceil((cam.camY + view.h) / TILE) + 1);

  // Floors first: wet flagstones with puddle sheen and worn centres.
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isSolid(state.maze, tx, ty)) continue;
      const s = toScreen(tx, ty, cam);
      const h = tileHash(tx, ty, state.galleryIndex);
      // Warm worn flagstones against deep teal walls: corridors must read
      // at a glance, even shrunk to a thumbnail.
      ctx.fillStyle = h > 0.66 ? shade(g.floor, 10) : h > 0.33 ? g.floor : shade(g.floor, -9);
      ctx.fillRect(s.x, s.y, TILE + 1, TILE + 1);
      ctx.fillStyle = 'rgba(255,240,200,0.10)';
      ctx.fillRect(s.x + 3, s.y + 3, TILE - 6, 4);
      ctx.strokeStyle = 'rgba(43,36,18,0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(s.x + 0.5, s.y + 0.5, TILE - 1, TILE - 1);
      if (h > 0.72) {
        ctx.fillStyle = 'rgba(140,210,215,0.16)';
        ctx.beginPath();
        ctx.ellipse(s.x + TILE * (0.3 + h * 0.4), s.y + TILE * 0.62, TILE * 0.30, TILE * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (h < 0.2) {
        ctx.fillStyle = 'rgba(240,226,192,0.10)';
        ctx.beginPath();
        ctx.arc(s.x + TILE * h * 3, s.y + TILE * 0.4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (const font of state.maze.fonts) drawOilFont(font, cam);
  for (const key of state.maze.keys) if (!key.taken) drawBrassKey(key, cam);
  drawChalkMarks(cam);

  // Walls: deep teal stone blocks, bevelled where they meet the floor,
  // moss in the joints. Drawn after floors so their faces overlap cleanly.
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isSolid(state.maze, tx, ty)) continue;
      const s = toScreen(tx, ty, cam);
      const h = tileHash(tx, ty, 40 + state.galleryIndex);
      const grad = ctx.createLinearGradient(s.x, s.y, s.x, s.y + TILE);
      grad.addColorStop(0, shade(g.stone, -4 + h * 10));
      grad.addColorStop(1, g.stoneDark);
      ctx.fillStyle = grad;
      ctx.fillRect(s.x, s.y, TILE + 1, TILE + 1);
      ctx.strokeStyle = 'rgba(4,18,20,0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(s.x + 0.5, s.y + 0.5, TILE - 1, TILE - 1);
      // Lit top edge when floor lies below — the classic readable bevel.
      if (!isSolid(state.maze, tx, ty + 1)) {
        ctx.fillStyle = 'rgba(190,230,220,0.28)';
        ctx.fillRect(s.x, s.y + TILE - 5, TILE, 5);
        ctx.fillStyle = 'rgba(0,0,0,0.30)';
        ctx.fillRect(s.x, s.y + TILE, TILE, 4);
      }
      if (!isSolid(state.maze, tx, ty - 1)) {
        ctx.fillStyle = 'rgba(190,230,220,0.14)';
        ctx.fillRect(s.x, s.y, TILE, 3);
      }
      // Brick joint + speckle + moss.
      ctx.strokeStyle = 'rgba(4,18,20,0.35)';
      ctx.beginPath();
      ctx.moveTo(s.x + (h > 0.5 ? TILE * 0.5 : TILE * 0.25), s.y);
      ctx.lineTo(s.x + (h > 0.5 ? TILE * 0.5 : TILE * 0.25), s.y + TILE);
      ctx.stroke();
      if (h > 0.6) {
        ctx.fillStyle = 'rgba(96,160,110,0.35)';
        ctx.beginPath();
        ctx.ellipse(s.x + TILE * h, s.y + TILE * 0.8, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // The stair arch stands proud of the stonework, drawn over the walls.
  drawExitGate(cam);
  for (const gate of state.maze.gates) drawBrassGate(gate, cam);

  // Keepers under Wren, Wren under her own light.
  const sortedKeepers = [...state.keepers].sort((a, b) => a.y - b.y);
  for (const keeper of sortedKeepers) {
    const s = toScreen(keeper.x, keeper.y, cam);
    if (s.x > view.x - 70 && s.x < view.x + view.w + 70 && s.y > view.y - 90 && s.y < view.y + view.h + 70) {
      keeper.draw(ctx, s.x, s.y, TILE, state.time);
    }
  }
  drawWren(cam);

  for (const p of state.particles) {
    const s = toScreen(p.x, p.y, cam);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  state.clock.paintFlood(ctx, view, state.time);
  const ps = toScreen(state.player.x, state.player.y, cam);
  state.lantern.paintLight(ctx, view, ps.x, ps.y, state.aim, TILE);

  // Exit beacon re-drawn over the dark so the goal always reads.
  drawExitBeacon(cam);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(201,162,77,0.65)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, view.x, view.y, view.w, view.h, 9);
  ctx.stroke();
  ctx.restore();
}

function shade(hex, amount) {
  const n = Number.parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount);
  const g = clamp(((n >> 8) & 0xff) + amount);
  const b = clamp((n & 0xff) + amount);
  return `rgb(${r},${g},${b})`;
}

function drawExitGate(cam) {
  const e = state.maze.exit;
  const s = toScreen(e.x, e.y, cam);
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 3.4);
  ctx.save();
  // Warm pool of light on the flagstones.
  const pool = ctx.createRadialGradient(s.x + TILE / 2, s.y + TILE / 2, 4, s.x + TILE / 2, s.y + TILE / 2, TILE * 1.9);
  pool.addColorStop(0, `rgba(255,205,105,${0.55 * pulse})`);
  pool.addColorStop(1, 'rgba(255,205,105,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(s.x - TILE * 1.5, s.y - TILE * 1.5, TILE * 4, TILE * 4);
  // Stone arch with a glowing doorway and rising steps — deliberately
  // larger than one tile so the goal reads across the whole hall.
  const cx = s.x + TILE / 2;
  ctx.fillStyle = '#3d6a6e';
  roundRect(ctx, cx - TILE * 0.78, s.y - TILE * 1.05, TILE * 1.56, TILE * 2.05, 16);
  ctx.fill();
  ctx.strokeStyle = '#e9b558';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  const door = ctx.createLinearGradient(0, s.y - TILE * 0.8, 0, s.y + TILE);
  door.addColorStop(0, '#fff3cf');
  door.addColorStop(0.55, '#f7c65d');
  door.addColorStop(1, '#d98a1f');
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.moveTo(cx - TILE * 0.52, s.y + TILE);
  ctx.lineTo(cx - TILE * 0.52, s.y - TILE * 0.30);
  ctx.quadraticCurveTo(cx, s.y - TILE * 0.92, cx + TILE * 0.52, s.y - TILE * 0.30);
  ctx.lineTo(cx + TILE * 0.52, s.y + TILE);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,74,20,0.8)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    const sy = s.y + TILE - 7 - i * 11;
    ctx.beginPath();
    ctx.moveTo(cx - TILE * 0.44 + i * 3, sy);
    ctx.lineTo(cx + TILE * 0.44 - i * 3, sy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawExitBeacon(cam) {
  const e = state.maze.exit;
  const s = toScreen(e.x + 0.5, e.y + 0.5, cam);
  const view = LAYOUT.view;
  if (s.x < view.x - 60 || s.x > view.x + view.w + 60 || s.y < view.y - 90 || s.y > view.y + view.h + 60) return;
  ctx.save();
  // Light column so the stair reads even across the hall.
  const col = ctx.createLinearGradient(0, s.y - TILE * 2.6, 0, s.y);
  col.addColorStop(0, 'rgba(255,220,150,0)');
  col.addColorStop(1, 'rgba(255,220,150,0.28)');
  ctx.fillStyle = col;
  ctx.fillRect(s.x - 13, s.y - TILE * 2.6, 26, TILE * 2.6);
  // EXIT plaque.
  ctx.font = '700 15px Georgia, serif';
  const w = ctx.measureText('EXIT ↑').width + 22;
  ctx.fillStyle = 'rgba(74,44,8,0.92)';
  roundRect(ctx, s.x - w / 2, s.y - TILE * 1.95, w, 24, 6);
  ctx.fill();
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#ffe9b8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT ↑', s.x, s.y - TILE * 1.95 + 13);
  ctx.restore();
}

function drawBrassGate(gate, cam) {
  const s = toScreen(gate.x, gate.y, cam);
  ctx.save();
  if (gate.open) {
    ctx.fillStyle = 'rgba(201,162,77,0.20)';
    ctx.fillRect(s.x, s.y, TILE, TILE);
    ctx.strokeStyle = 'rgba(201,162,77,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x + 3, s.y + 3, TILE - 6, TILE - 6);
    ctx.restore();
    return;
  }
  // Closed: brass bars, a cross-rail, and a padlock that means it.
  ctx.fillStyle = 'rgba(30,24,10,0.55)';
  ctx.fillRect(s.x, s.y, TILE, TILE);
  ctx.fillStyle = '#c9a24d';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(s.x + 4 + i * 8.4, s.y + 2, 4.4, TILE - 4);
  }
  ctx.fillRect(s.x + 1, s.y + TILE * 0.42, TILE - 2, 5);
  ctx.fillStyle = '#8a6b28';
  roundRect(ctx, s.x + TILE / 2 - 8, s.y + TILE / 2 - 6, 16, 15, 3);
  ctx.fill();
  ctx.strokeStyle = '#e9c86a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x + TILE / 2, s.y + TILE / 2 - 6, 6, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#2a1e08';
  ctx.beginPath();
  ctx.arc(s.x + TILE / 2, s.y + TILE / 2 + 1, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Small LOCKED tag so the detour reads in a screenshot.
  ctx.font = '700 9.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,26,28,0.85)';
  const w = ctx.measureText('LOCKED').width + 10;
  roundRect(ctx, s.x + TILE / 2 - w / 2, s.y - 15, w, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#f4c65d';
  ctx.textBaseline = 'middle';
  ctx.fillText('LOCKED', s.x + TILE / 2, s.y - 7.5);
  ctx.restore();
}

function drawBrassKey(key, cam) {
  const s = toScreen(key.x + 0.5, key.y + 0.5, cam);
  const bob = Math.sin(state.time * 3 + key.x) * 3;
  ctx.save();
  ctx.translate(s.x, s.y + bob);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
  glow.addColorStop(0, 'rgba(255,214,120,0.65)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-26, -26, 52, 52);
  ctx.strokeStyle = '#f0c060';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(-6, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(15, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(10, 6);
  ctx.moveTo(15, 0);
  ctx.lineTo(15, 8);
  ctx.stroke();
  ctx.restore();
}

function drawOilFont(font, cam) {
  const s = toScreen(font.x, font.y, cam);
  ctx.save();
  ctx.translate(s.x + TILE / 2, s.y + TILE / 2);
  ctx.fillStyle = '#31565c';
  ctx.beginPath();
  ctx.ellipse(0, 8, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,220,0.4)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (font.charge > 0) {
    const shimmer = 0.8 + 0.2 * Math.sin(state.time * 4 + font.x * 2);
    ctx.fillStyle = `rgba(244,178,72,${0.9 * shimmer})`;
    ctx.beginPath();
    ctx.ellipse(0, 5, 11.5, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,200,0.95)';
    ctx.beginPath();
    ctx.ellipse(-3, 3.6, 4, 1.6, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 9.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,26,28,0.85)';
    const w = ctx.measureText('OIL').width + 10;
    roundRect(ctx, -w / 2, -24, w, 14, 4);
    ctx.fill();
    ctx.fillStyle = '#f4c65d';
    ctx.textBaseline = 'middle';
    ctx.fillText('OIL', 0, -16.5);
  }
  ctx.restore();
}

function drawChalkMarks(cam) {
  ctx.save();
  ctx.strokeStyle = 'rgba(250,246,230,0.92)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const m of state.chalkMarks) {
    const s = toScreen(m.x + 0.5, m.y + 0.5, cam);
    const r = 9;
    ctx.beginPath();
    ctx.moveTo(s.x - r, s.y - r);
    ctx.lineTo(s.x + r, s.y + r);
    ctx.moveTo(s.x + r, s.y - r);
    ctx.lineTo(s.x - r, s.y + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWren(cam) {
  const p = state.player;
  const s = toScreen(p.x, p.y, cam);
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3.2 : Math.sin(state.time * 2.2) * 1.1;
  ctx.save();
  ctx.translate(s.x, s.y - bob);
  ctx.scale(1.24, 1.24);
  ctx.fillStyle = 'rgba(2,10,12,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 15 + bob, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Amber cloak, teal lining — she is the warmest thing in the gallery.
  const cloak = ctx.createLinearGradient(0, -22, 0, 16);
  cloak.addColorStop(0, '#e8a83e');
  cloak.addColorStop(0.65, '#c97e24');
  cloak.addColorStop(1, '#9a5c16');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.quadraticCurveTo(0, -20, 8, -14);
  ctx.quadraticCurveTo(14, 2, 12, 15);
  ctx.quadraticCurveTo(0, 19, -12, 15);
  ctx.quadraticCurveTo(-14, 2, -8, -14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,52,10,0.7)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Chart tube across her back.
  ctx.save();
  ctx.rotate(-0.7);
  ctx.fillStyle = '#e8d5a8';
  roundRect(ctx, -3.5, -16, 7, 24, 3);
  ctx.fill();
  ctx.fillStyle = '#8a4b1d';
  ctx.fillRect(-3.5, -6, 7, 3);
  ctx.restore();
  // Hood, face, scarf.
  ctx.fillStyle = '#1d5a60';
  ctx.beginPath();
  ctx.arc(0, -17, 10.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(10, -8, 6, -7);
  ctx.lineTo(-6, -7);
  ctx.quadraticCurveTo(-10, -8, -10.5, -17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8b184';
  ctx.beginPath();
  ctx.arc(p.facing * 1.6, -15.5, 6.0, 0, Math.PI * 2);
  ctx.fill();
  // Dark hair under the hood so her head reads against the lamplight.
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.arc(p.facing * 1.2, -18.6, 5.6, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(p.facing * 1.2, -15.2, p.facing * 1.2 - 5.4, -17.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#20303a';
  ctx.beginPath();
  ctx.arc(p.facing * 4.2, -16.4, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b8452e';
  roundRect(ctx, -7.5, -9.5, 15, 5, 2.5);
  ctx.fill();
  // The lantern, held toward the aim.
  const lx = Math.cos(state.aim) * 17;
  const ly = -4 + Math.sin(state.aim) * 13;
  ctx.strokeStyle = '#7a4a20';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.facing * 6, -4);
  ctx.lineTo(lx, ly - 5);
  ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26);
  lampGlow.addColorStop(0, 'rgba(255,230,170,0.95)');
  lampGlow.addColorStop(1, 'rgba(244,170,64,0)');
  ctx.fillStyle = lampGlow;
  ctx.fillRect(lx - 26, ly - 26, 52, 52);
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, lx - 5.5, ly - 7, 11, 14, 3);
  ctx.fill();
  ctx.fillStyle = state.lantern.oil > 0 ? '#ffd98a' : '#5a5148';
  roundRect(ctx, lx - 3.4, ly - 4.6, 6.8, 9.2, 2);
  ctx.fill();
  ctx.restore();

  // Name plate, matching the keepers'.
  ctx.save();
  ctx.font = '700 12px Georgia, serif';
  const label = 'WREN · CARTOGRAPHER';
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = 'rgba(74,44,8,0.88)';
  roundRect(ctx, s.x - w / 2, s.y + 21, w, 18, 5);
  ctx.fill();
  ctx.strokeStyle = '#e9b558';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#ffe9b8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, s.x, s.y + 30.5);
  ctx.restore();
}

// ---------- frame ----------

function draw() {
  ctx.fillStyle = '#07181b';
  ctx.fillRect(0, 0, 1280, 720);
  drawMaze();
  state.chart.draw(ctx, LAYOUT.chart, {
    player: state.player,
    exit: state.maze.exit,
    keys: state.maze.keys,
    gates: state.maze.gates,
    chalkMarks: state.chalkMarks,
  });
  drawTopLedger(ctx, state);
  drawSurveyColumn(ctx, state);
  drawToast(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state, state.time);
  else if (state.mode === 'paused') drawPause(ctx);
  else if (state.mode === 'complete') drawComplete(ctx, state, state.galleryIndex === GALLERIES.length - 1);
}

// ---------- screenshot states ----------
// Deterministic, honest set-ups: a seeded maze, a genuinely explored chart,
// real positions. The renderer does the rest; nothing is composited.

function revealAlongSolution(fraction, radius) {
  const path = state.maze.solution;
  const upto = Math.floor(path.length * fraction);
  for (let i = 0; i <= upto; i += 2) {
    state.chart.reveal(path[i].x + 0.5, path[i].y + 0.5, radius);
  }
}

function placeOnSolution(fractionFromEnd) {
  const path = state.maze.solution;
  const idx = Math.max(0, path.length - 1 - fractionFromEnd);
  const tile = path[idx];
  state.player.x = tile.x + 0.5;
  state.player.y = tile.y + 0.5;
  state.player.moving = true;
  state.player.walkPhase = 2.1;
  return idx;
}

function setupShot(name) {
  state.time = 2.4;
  if (name === 'title') {
    startGallery(1);
    revealAlongSolution(0.55, 3.4);
    placeOnSolution(64);
    state.mode = 'title';
    return;
  }
  if (name === 'cover') {
    startGallery(1); // Gallery of Bells
    revealAlongSolution(0.60, 3.3);
    state.chart.reveal(state.maze.exit.x + 0.5, state.maze.exit.y + 0.5, 3.4);
    const idx = placeOnSolution(7);
    // The gate behind her is already turned; the stair glows ahead.
    for (const g of state.maze.gates) { g.open = true; }
    state.keysTurned = state.maze.gates.length;
    for (const k of state.maze.keys) k.taken = true;
    state.keysHeld = 0;
    // Keeper Brine closing in along the corridor behind her.
    const behind = state.maze.solution[Math.max(0, idx - 5)];
    const brine = state.keepers[0];
    brine.x = behind.x + 0.5;
    brine.y = behind.y + 0.5;
    brine.state = KeeperState.CHASE;
    const silt = state.keepers[1];
    if (silt) silt.state = KeeperState.PATROL;
    state.chalkMarks = [0.3, 0.52, 0.7].map((f) => {
      const t = state.maze.solution[Math.floor(state.maze.solution.length * f)];
      return { x: t.x, y: t.y };
    });
    state.chalkLeft = state.gallery.chalk - state.chalkMarks.length;
    state.steps = 186;
    state.clock.elapsed = 74;
    state.clock.left = state.clock.allowance - 74;
    state.lantern.oil = 68;
    state.aim = Math.atan2(
      (state.maze.exit.y + 0.5) - state.player.y,
      (state.maze.exit.x + 0.5) - state.player.x,
    );
    state.player.facing = Math.cos(state.aim) >= 0 ? 1 : -1;
    state.objective = 'The stair is lit — outrun Keeper Brine to the EXIT gate!';
    state.mode = 'playing';
    return;
  }
  if (name === 'deep') {
    startGallery(3); // Keeper's Crossing
    revealAlongSolution(0.62, 3.4);
    // Stand a few steps before the second locked gate, key in hand,
    // water high, two wardens aware of her.
    const gate = state.maze.gates[1] || state.maze.gates[0];
    if (state.maze.gates[0]) { state.maze.gates[0].open = true; state.keysTurned = 1; }
    const gateIdx = gate ? gate.pathIndex : 40;
    const idx = Math.max(4, gateIdx - 6);
    const tile = state.maze.solution[idx];
    state.player.x = tile.x + 0.5;
    state.player.y = tile.y + 0.5;
    state.player.moving = true;
    state.player.walkPhase = 1.2;
    state.chart.reveal(state.player.x, state.player.y, 5.2);
    if (gate) state.chart.reveal(gate.x + 0.5, gate.y + 0.5, 2.6);
    state.keysHeld = 1;
    if (state.maze.keys[1]) state.maze.keys[1].taken = true;
    if (state.maze.keys[0]) state.maze.keys[0].taken = true;
    const behind = state.maze.solution[Math.max(0, idx - 6)];
    state.keepers[0].x = behind.x + 0.5;
    state.keepers[0].y = behind.y + 0.5;
    state.keepers[0].state = KeeperState.CHASE;
    if (state.keepers[1]) state.keepers[1].state = KeeperState.PATROL;
    if (state.keepers[2]) state.keepers[2].state = KeeperState.SCATTERED;
    state.chalkMarks = [0.18, 0.34, 0.47].map((f) => {
      const t = state.maze.solution[Math.floor(state.maze.solution.length * f)];
      return { x: t.x, y: t.y };
    });
    state.chalkLeft = state.gallery.chalk - 3;
    state.steps = 342;
    state.clock.elapsed = 148;
    state.clock.left = state.clock.allowance - 148;
    state.lantern.oil = 37;
    state.catches = 1;
    if (gate) {
      state.aim = Math.atan2((gate.y + 0.5) - state.player.y, (gate.x + 0.5) - state.player.x);
      state.player.facing = Math.cos(state.aim) >= 0 ? 1 : -1;
    }
    state.objective = 'Brass in hand, water at your heels — open the locked gate.';
    state.mode = 'playing';
    return;
  }
  if (name === 'complete') {
    startGallery(1);
    revealAlongSolution(0.97, 4.2);
    state.player.x = state.maze.exit.x + 0.5;
    state.player.y = state.maze.exit.y + 0.5;
    for (const g of state.maze.gates) g.open = true;
    for (const k of state.maze.keys) k.taken = true;
    state.keysTurned = state.maze.gates.length;
    state.steps = 196;
    state.clock.elapsed = 58;
    state.clock.left = state.clock.allowance - 58;
    state.lantern.oil = 54;
    state.catches = 0;
    state.chalkLeft = 8;
    state.objective = 'Gallery charted. The next stair down is already flooding.';
    state.mode = 'complete';
    return;
  }
  startGallery(0);
  state.mode = 'title';
}

// ---------- input ----------

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  sound.wake();
  if (key === 'enter') {
    if (state.mode === 'title') { startGallery(0); state.mode = 'playing'; toast('Gallery 1 — chart your way to the glowing stair.'); }
    else if (state.mode === 'complete') {
      const next = state.galleryIndex + 1;
      startGallery(next >= GALLERIES.length ? 0 : next);
      state.mode = 'playing';
      toast(`${state.gallery.name} — ${state.gallery.subtitle}.`);
    }
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
    return;
  }
  if (key === 'm') {
    const muted = sound.toggleMute();
    toast(muted ? 'Sound off — only the water, imagined.' : 'Sound on.');
    return;
  }
  if (key === 'r' && (state.mode === 'playing' || state.mode === 'paused')) {
    startGallery(state.galleryIndex);
    state.mode = 'playing';
    toast('Gallery reset — fresh oil, blank chart.');
    return;
  }
  if (key === ' ') {
    doFlare();
    return;
  }
  keysDown.add(key);
});

window.addEventListener('keyup', (event) => {
  keysDown.delete(event.key.toLowerCase());
});

canvas.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  state.mouse.x = ((event.clientX - rect.left) / rect.width) * 1280;
  state.mouse.y = ((event.clientY - rect.top) / rect.height) * 720;
  const cam = camera();
  const ps = toScreen(state.player.x, state.player.y, cam);
  state.aim = Math.atan2(state.mouse.y - ps.y, state.mouse.x - ps.x);
});

canvas.addEventListener('click', () => {
  sound.wake();
  if (state.mode === 'title') {
    startGallery(0);
    state.mode = 'playing';
    toast('Gallery 1 — chart your way to the glowing stair.');
  } else if (state.mode === 'complete') {
    const next = state.galleryIndex + 1;
    startGallery(next >= GALLERIES.length ? 0 : next);
    state.mode = 'playing';
  } else if (state.mode === 'playing') {
    dropChalk();
  }
});

// ---------- boot + loop ----------

if (shot) setupShot(shot);
else {
  startGallery(0);
  state.mode = 'title';
  revealAlongSolution(0.4, 3.4);
  placeOnSolution(30);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for scripted checks (and curious cartographers in devtools).
window.__lanternGame = { state, startGallery, doFlare, dropChalk, update };
