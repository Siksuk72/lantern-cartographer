// keepers.js — the named wardens of the flooded galleries.
//
// Brine, Silt and Vane patrol between far corners of their gallery. Catch
// lamplight within sight range and a keeper gives chase along the true
// corridor path (breadth-first, so they never cheat through walls); lose
// sight and they drift back to patrol. A lantern flare scatters them. A
// catch costs oil and water-time, then the keeper withdraws — they are
// wardens, not executioners, and the chart must go on.

import { bfsPath, makeRng } from './maze-forge.js';

export const KeeperState = {
  PATROL: 'patrolling',
  CHASE: 'HUNTING YOU',
  SCATTERED: 'scattered',
  WITHDRAWN: 'withdrawn',
};

export class Keeper {
  constructor(name, post, maze, seed) {
    this.name = name;
    this.maze = maze;
    this.rng = makeRng(seed);
    this.x = post.x + 0.5;
    this.y = post.y + 0.5;
    this.home = post;
    this.state = KeeperState.PATROL;
    this.path = [];
    this.pathIndex = 0;
    this.repathTimer = 0;
    this.stateTimer = 0;
    this.speed = 2.05;
    this.bobPhase = this.rng() * Math.PI * 2;
    this.facing = 1;
    this.spottedLatch = false;
  }

  tile() {
    return { x: Math.floor(this.x), y: Math.floor(this.y) };
  }

  distanceTo(px, py) {
    return Math.hypot(px - this.x, py - this.y);
  }

  // Blocked tiles = locked gates: keepers respect brass, same as Wren.
  blockedSet(gates) {
    const blocked = new Set();
    for (const g of gates) if (!g.open) blocked.add(g.y * this.maze.tw + g.x);
    return blocked;
  }

  setPathTo(tx, ty, gates) {
    const from = this.tile();
    const path = bfsPath(this.maze.solid, this.maze.tw, this.maze.th, from, { x: tx, y: ty }, this.blockedSet(gates));
    this.path = path.slice(1);
    this.pathIndex = 0;
  }

  pickPatrolPost(gates) {
    // A far floor tile, biased away from where the keeper already is.
    const { tw, th, solid } = this.maze;
    let best = null;
    let bestScore = -1;
    for (let tries = 0; tries < 40; tries++) {
      const x = 1 + Math.floor(this.rng() * (tw - 2));
      const y = 1 + Math.floor(this.rng() * (th - 2));
      if (solid[y * tw + x]) continue;
      const score = Math.hypot(x - this.x, y - this.y) + this.rng() * 6;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (best) this.setPathTo(best.x, best.y, gates);
  }

  scatter(gates) {
    this.state = KeeperState.SCATTERED;
    this.stateTimer = 3.2;
    this.spottedLatch = false;
    // Flee to the home post — the flare reminds them whose chart this is.
    this.setPathTo(this.home.x, this.home.y, gates);
  }

  withdraw(gates) {
    this.state = KeeperState.WITHDRAWN;
    this.stateTimer = 4.5;
    this.spottedLatch = false;
    this.setPathTo(this.home.x, this.home.y, gates);
  }

  // Advance one tick. Returns 'spotted' on the tick a chase begins and
  // 'caught' on the tick the keeper reaches Wren, else null.
  update(dt, player, gates, lanternLit) {
    this.bobPhase += dt * 3.1;
    this.stateTimer -= dt;
    this.repathTimer -= dt;
    const dist = this.distanceTo(player.x, player.y);
    const sightRange = lanternLit ? 5.6 : 2.6;
    let event = null;

    if (this.state === KeeperState.PATROL || this.state === KeeperState.CHASE) {
      if (dist < sightRange && this.hasLineOfSight(player)) {
        if (this.state !== KeeperState.CHASE) {
          this.state = KeeperState.CHASE;
          if (!this.spottedLatch) { event = 'spotted'; this.spottedLatch = true; }
          this.repathTimer = 0;
        }
        if (this.repathTimer <= 0) {
          this.setPathTo(Math.floor(player.x), Math.floor(player.y), gates);
          this.repathTimer = 0.45;
        }
      } else if (this.state === KeeperState.CHASE && dist > sightRange + 2.4) {
        this.state = KeeperState.PATROL;
        this.spottedLatch = false;
        this.path = [];
      }
    } else if (this.stateTimer <= 0) {
      this.state = KeeperState.PATROL;
      this.path = [];
    }

    if (this.state === KeeperState.PATROL && this.pathIndex >= this.path.length) {
      this.pickPatrolPost(gates);
    }

    const speedScale =
      this.state === KeeperState.CHASE ? 1.32 :
      this.state === KeeperState.SCATTERED ? 1.55 :
      this.state === KeeperState.WITHDRAWN ? 1.1 : 0.82;
    this.followPath(dt, this.speed * speedScale);

    if (this.state === KeeperState.CHASE && dist < 0.52) event = 'caught';
    return event;
  }

  hasLineOfSight(player) {
    // Sample along the sight line; a wall tile anywhere breaks it. Corridors
    // bend, so this keeps chases honest around corners.
    const steps = Math.max(2, Math.ceil(this.distanceTo(player.x, player.y) * 3));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = Math.floor(this.x + (player.x - this.x) * t);
      const y = Math.floor(this.y + (player.y - this.y) * t);
      if (x < 0 || y < 0 || x >= this.maze.tw || y >= this.maze.th) return false;
      if (this.maze.solid[y * this.maze.tw + x]) return false;
    }
    return true;
  }

  followPath(dt, speed) {
    if (this.pathIndex >= this.path.length) return;
    const target = this.path[this.pathIndex];
    const tx = target.x + 0.5;
    const ty = target.y + 0.5;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.06) { this.pathIndex++; return; }
    const step = Math.min(len, speed * dt);
    this.x += (dx / len) * step;
    this.y += (dy / len) * step;
    if (Math.abs(dx) > 0.05) this.facing = dx > 0 ? 1 : -1;
  }

  // Paint the keeper: a tall drowned warden in oilskin, lantern-less, with
  // two pale eyes and a name plate so the player always knows who is coming.
  draw(ctx, sx, sy, tilePx, time) {
    const bob = Math.sin(this.bobPhase) * tilePx * 0.045;
    const h = tilePx * 1.28;
    const w = tilePx * 0.74;
    ctx.save();
    ctx.translate(sx, sy + bob);
    // Cold aura — keepers dim the air around them.
    const aura = ctx.createRadialGradient(0, -h * 0.35, 2, 0, -h * 0.35, tilePx * 1.15);
    aura.addColorStop(0, this.state === KeeperState.CHASE ? 'rgba(150,40,40,0.30)' : 'rgba(30,70,84,0.30)');
    aura.addColorStop(1, 'rgba(30,70,84,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(-tilePx * 1.2, -h - tilePx * 0.4, tilePx * 2.4, h + tilePx * 0.9);
    // Shadow pool.
    ctx.fillStyle = 'rgba(2,10,12,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, tilePx * 0.34, w * 0.62, tilePx * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    // Oilskin coat: a bell of dark teal with a tattered hem.
    const coat = ctx.createLinearGradient(0, -h, 0, tilePx * 0.36);
    coat.addColorStop(0, '#274b52');
    coat.addColorStop(0.6, '#17363e');
    coat.addColorStop(1, '#0e272e');
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(-w * 0.30, -h * 0.78);
    ctx.quadraticCurveTo(0, -h * 0.92, w * 0.30, -h * 0.78);
    ctx.quadraticCurveTo(w * 0.52, -h * 0.30, w * 0.46, tilePx * 0.30);
    for (let i = 4; i >= 0; i--) {
      const hx = -w * 0.46 + (i / 4) * w * 0.92;
      ctx.lineTo(hx + w * 0.09, tilePx * (0.22 + (i % 2) * 0.10));
      ctx.lineTo(hx, tilePx * 0.34);
    }
    ctx.quadraticCurveTo(-w * 0.52, -h * 0.30, -w * 0.30, -h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,190,190,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Brass buttons down the coat.
    ctx.fillStyle = '#c9a24d';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, -h * (0.62 - i * 0.2), tilePx * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hood and the face that is mostly not there.
    ctx.fillStyle = '#102c33';
    ctx.beginPath();
    ctx.arc(0, -h * 0.86, w * 0.34, Math.PI, 0);
    ctx.quadraticCurveTo(w * 0.36, -h * 0.66, w * 0.2, -h * 0.62);
    ctx.lineTo(-w * 0.2, -h * 0.62);
    ctx.quadraticCurveTo(-w * 0.36, -h * 0.66, -w * 0.34, -h * 0.86);
    ctx.closePath();
    ctx.fill();
    // A pale drowned mask where a face ought to be.
    ctx.fillStyle = '#c8d8cc';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.80, w * 0.21, h * 0.125, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a1e22';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.755, w * 0.07, h * 0.028, 0, 0, Math.PI * 2);
    ctx.fill();
    const eyeGlow = this.state === KeeperState.CHASE ? '#ff5a3c' : '#cfe8d8';
    ctx.fillStyle = eyeGlow;
    const blink = (Math.sin(time * 0.7 + this.bobPhase) > 0.985) ? 0.2 : 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * w * 0.10 + this.facing * 1.5, -h * 0.81, tilePx * 0.045, tilePx * 0.045 * blink, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.state === KeeperState.CHASE) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = `700 ${Math.round(tilePx * 0.62)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -h * 1.18);
    }
    ctx.restore();
    // Name plate under the hem.
    ctx.save();
    ctx.font = '700 12px Georgia, serif';
    const label = this.name.toUpperCase();
    const tw2 = ctx.measureText(label).width + 14;
    ctx.fillStyle = this.state === KeeperState.CHASE ? 'rgba(96,22,16,0.88)' : 'rgba(8,30,34,0.82)';
    ctx.beginPath();
    ctx.roundRect(sx - tw2 / 2, sy + tilePx * 0.44, tw2, 18, 5);
    ctx.fill();
    ctx.strokeStyle = this.state === KeeperState.CHASE ? '#ff8a6a' : 'rgba(160,210,200,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f2e4c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, sy + tilePx * 0.44 + 9.5);
    ctx.restore();
  }
}
