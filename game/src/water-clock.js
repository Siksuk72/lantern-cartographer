// water-clock.js — the rising water and the run timer.
//
// Every gallery is flooding on its own schedule. The water clock counts the
// allowance down; the level it reports drives both the HUD bar and the
// sheet of water painted across the bottom of the maze, so a player can
// feel the deadline without reading a number. When it runs out the gallery
// resets — chart kept, oil refilled, pride dented.

export class WaterClock {
  constructor(allowanceSeconds) {
    this.allowance = allowanceSeconds;
    this.left = allowanceSeconds;
    this.elapsed = 0;
  }

  reset(allowanceSeconds) {
    if (allowanceSeconds) this.allowance = allowanceSeconds;
    this.left = this.allowance;
    this.elapsed = 0;
  }

  // Advance by dt seconds. Returns true on the tick the water takes the
  // gallery, so the caller can reset the run exactly once.
  update(dt) {
    this.elapsed += dt;
    const before = this.left;
    this.left = Math.max(0, this.left - dt);
    return before > 0 && this.left === 0;
  }

  // A keeper's catch does not just hurt — it wastes the one thing the
  // water is counting. Ten seconds of scrambling in the shallows.
  steal(seconds) {
    this.left = Math.max(1, this.left - seconds);
  }

  level() {
    return 1 - this.left / this.allowance;
  }

  urgent() {
    return this.left <= 25;
  }

  // Paint the flood sheet over the maze viewport: a translucent teal body
  // with a bright meniscus line and slow drifting foam flecks.
  paintFlood(ctx, view, time) {
    const lvl = this.level();
    if (lvl <= 0.01) return;
    const depth = view.h * 0.20 * lvl;
    const top = view.y + view.h - depth;
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.w, view.h);
    ctx.clip();
    const grad = ctx.createLinearGradient(0, top, 0, view.y + view.h);
    grad.addColorStop(0, 'rgba(64,170,180,0.20)');
    grad.addColorStop(1, 'rgba(18,86,104,0.46)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(view.x, view.y + view.h);
    ctx.lineTo(view.x, top);
    for (let x = 0; x <= view.w; x += 24) {
      const wave = Math.sin((x / 90) + time * 1.7) * 3 + Math.sin((x / 37) - time * 2.6) * 1.6;
      ctx.lineTo(view.x + x, top + wave);
    }
    ctx.lineTo(view.x + view.w, view.y + view.h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = this.urgent() ? 'rgba(255,150,110,0.85)' : 'rgba(170,230,230,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= view.w; x += 24) {
      const wave = Math.sin((x / 90) + time * 1.7) * 3 + Math.sin((x / 37) - time * 2.6) * 1.6;
      if (x === 0) ctx.moveTo(view.x + x, top + wave);
      else ctx.lineTo(view.x + x, top + wave);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(220,245,245,0.5)';
    for (let i = 0; i < 26; i++) {
      const fx = view.x + ((i * 173 + Math.floor(time * 14)) % Math.max(1, view.w));
      const fy = top + 8 + ((i * 61) % Math.max(8, depth - 10));
      ctx.fillRect(fx, fy, 5, 1.6);
    }
    ctx.restore();
  }
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
