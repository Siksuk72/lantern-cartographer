// lantern.js — Wren's lamp: oil, the aimed cone of light, and the flare.
//
// Oil is the real health bar. It drains as she walks, a flare (Space) burns
// a gulp of it to ink a wide circle of chart and scatter the keepers, and
// oil fonts in dead ends refill it. If the lamp dies she can still feel her
// way — slowly, in near-dark — which is its own punishment.

export class Lantern {
  constructor() {
    this.oil = 100;
    this.maxOil = 100;
    this.flare = 0;        // 0..1, decays after a flare
    this.flickerSeed = 0;
  }

  reset() {
    this.oil = this.maxOil;
    this.flare = 0;
  }

  // Returns true when a flare actually fired (enough oil to burn).
  tryFlare() {
    if (this.oil < 14 || this.flare > 0.35) return false;
    this.oil -= 14;
    this.flare = 1;
    return true;
  }

  update(dt, moving) {
    const drain = moving ? 0.85 : 0.45;
    this.oil = Math.max(0, this.oil - drain * dt);
    this.flare = Math.max(0, this.flare - dt * 0.8);
    this.flickerSeed += dt;
  }

  refill(amount) {
    const before = this.oil;
    this.oil = Math.min(this.maxOil, this.oil + amount);
    return this.oil - before;
  }

  spill(amount) {
    this.oil = Math.max(0, this.oil - amount);
  }

  // How far the chart gets inked, in tiles. A dying lamp charts almost
  // nothing; a flare charts the whole neighbourhood at once.
  chartRadius() {
    const base = this.oil <= 0 ? 1.6 : 3.4 + (this.oil / this.maxOil) * 1.8;
    return base + this.flare * 6.5;
  }

  flicker() {
    const t = this.flickerSeed;
    return 0.94 + 0.06 * Math.sin(t * 11.3) * Math.sin(t * 5.7 + 1.3);
  }

  // Paint darkness over the maze viewport, then cut the lantern's glow and
  // the aimed cone back out of it. `view` is the maze rectangle in pixels;
  // (sx, sy) is Wren on screen; `aim` is the mouse angle in radians.
  paintLight(ctx, view, sx, sy, aim, tilePx) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.w, view.h);
    ctx.clip();

    const strength = this.oil <= 0 ? 0.35 : 0.72 + 0.28 * (this.oil / this.maxOil);
    const glowR = tilePx * (4.6 + this.flare * 5.5) * this.flicker();

    // Aimed cone first, so the round glow can soften its root.
    ctx.globalCompositeOperation = 'lighter';
    const coneLen = tilePx * (7.5 + this.flare * 4);
    const spread = 0.62;
    const cone = ctx.createRadialGradient(sx, sy, tilePx * 0.4, sx, sy, coneLen);
    cone.addColorStop(0, `rgba(255,196,92,${0.25 * strength})`);
    cone.addColorStop(0.55, `rgba(244,164,64,${0.12 * strength})`);
    cone.addColorStop(1, 'rgba(244,164,64,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, coneLen, aim - spread, aim + spread);
    ctx.closePath();
    ctx.fill();

    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
    glow.addColorStop(0, `rgba(255,214,130,${0.24 * strength})`);
    glow.addColorStop(0.5, `rgba(240,172,74,${0.11 * strength})`);
    glow.addColorStop(1, 'rgba(240,172,74,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(view.x, view.y, view.w, view.h);

    if (this.flare > 0.02) {
      ctx.fillStyle = `rgba(255,232,170,${this.flare * 0.20})`;
      ctx.fillRect(view.x, view.y, view.w, view.h);
    }
    ctx.restore();

    // Edge vignette: the galleries are never fully lit, even at noon that
    // never comes. Kept gentle so the maze stays readable in screenshots.
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.w, view.h);
    ctx.clip();
    const vig = ctx.createRadialGradient(
      view.x + view.w / 2, view.y + view.h / 2, view.h * 0.42,
      view.x + view.w / 2, view.y + view.h / 2, view.w * 0.72,
    );
    vig.addColorStop(0, 'rgba(3,16,18,0)');
    vig.addColorStop(1, 'rgba(3,16,18,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(view.x, view.y, view.w, view.h);
    ctx.restore();
  }
}
