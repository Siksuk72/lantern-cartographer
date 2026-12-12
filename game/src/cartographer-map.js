// cartographer-map.js — Wren's parchment chart and its fog of war.
//
// The chart only knows what lamplight has touched: tiles within the lantern
// radius are inked in permanently, the rest stays blank parchment with a
// faint hatch. A flare inks a wide circle at once. The chart panel is drawn
// like a surveyor's plate — parchment, ink walls, a compass rose, and the
// percentage of the gallery Wren has honestly mapped.

export class CartographerMap {
  constructor(maze) {
    this.maze = maze;
    this.inked = new Uint8Array(maze.tw * maze.th);
    this.inkedCount = 0;
    this.floorTotal = 0;
    for (let i = 0; i < maze.solid.length; i++) if (!maze.solid[i]) this.floorTotal++;
  }

  // Ink every tile the lantern can see from (px, py), radius in tiles.
  // Walls bordering seen floor are inked too, so corridors read as corridors.
  reveal(px, py, radius) {
    const { tw, th } = this.maze;
    const r = Math.ceil(radius);
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= tw || y >= th) continue;
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = y * tw + x;
        if (!this.inked[i]) {
          this.inked[i] = 1;
          if (!this.maze.solid[i]) this.inkedCount++;
        }
      }
    }
  }

  percentMapped() {
    return Math.min(100, Math.round((this.inkedCount / Math.max(1, this.floorTotal)) * 100));
  }

  isInked(x, y) {
    if (x < 0 || y < 0 || x >= this.maze.tw || y >= this.maze.th) return false;
    return this.inked[y * this.maze.tw + x] === 1;
  }

  // Draw the chart plate inside rect {x,y,w,h}. `marks` are chalk crosses,
  // `state` carries player/exit/keys so the plate can annotate them.
  draw(ctx, rect, state) {
    const { tw, th, solid } = this.maze;
    ctx.save();
    // Parchment plate with a double ink rule.
    const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    grad.addColorStop(0, '#e9d6a4');
    grad.addColorStop(1, '#d9be82');
    ctx.fillStyle = grad;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = '#7a5a28';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(122,90,40,.55)';
    ctx.lineWidth = 1;
    roundRect(ctx, rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10, 6);
    ctx.stroke();

    ctx.fillStyle = '#4a3512';
    ctx.font = '700 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText("WREN'S CHART", rect.x + 14, rect.y + 18);
    ctx.textAlign = 'right';
    ctx.font = '700 15px Georgia, serif';
    ctx.fillText(`${this.percentMapped()}% mapped`, rect.x + rect.w - 14, rect.y + 18);
    ctx.strokeStyle = 'rgba(122,90,40,.6)';
    ctx.beginPath();
    ctx.moveTo(rect.x + 12, rect.y + 30);
    ctx.lineTo(rect.x + rect.w - 12, rect.y + 30);
    ctx.stroke();

    const pad = 14;
    const areaW = rect.w - pad * 2;
    const areaH = rect.h - 44 - pad;
    const cell = Math.min(areaW / tw, areaH / th);
    const ox = rect.x + (rect.w - cell * tw) / 2;
    const oy = rect.y + 38 + (areaH - cell * th) / 2;

    // Uncharted parchment hatch.
    ctx.fillStyle = 'rgba(146,112,58,.20)';
    ctx.fillRect(ox, oy, cell * tw, cell * th);
    ctx.strokeStyle = 'rgba(146,112,58,.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let hx = -th; hx < tw; hx += 3) {
      ctx.moveTo(ox + hx * cell, oy + th * cell);
      ctx.lineTo(ox + (hx + th) * cell, oy);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, cell * tw, cell * th);
    ctx.clip();
    ctx.stroke();
    ctx.restore();

    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const i = y * tw + x;
        if (!this.inked[i]) continue;
        if (solid[i]) {
          ctx.fillStyle = '#33565a';
          ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
        } else {
          ctx.fillStyle = '#f4e7c2';
          ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
        }
      }
    }

    const dot = (tx, ty, colour, r) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.fill();
    };
    // Chalk crosses Wren dropped.
    ctx.strokeStyle = '#8a4b1d';
    ctx.lineWidth = 1.6;
    for (const m of state.chalkMarks) {
      const cx = ox + (m.x + 0.5) * cell;
      const cy = oy + (m.y + 0.5) * cell;
      const s = Math.max(2.5, cell * 0.32);
      ctx.beginPath();
      ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
      ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s);
      ctx.stroke();
    }
    // Keys only once charted; the exit is always rumoured with a red X,
    // because every cartographer marks where the stair ought to be.
    for (const k of state.keys) {
      if (!k.taken && this.isInked(k.x, k.y)) dot(k.x, k.y, '#b8860b', Math.max(2.2, cell * 0.3));
    }
    for (const g of state.gates) {
      if (this.isInked(g.x, g.y)) dot(g.x, g.y, g.open ? '#7d9b6a' : '#a33b2e', Math.max(2.4, cell * 0.34));
    }
    const ex = ox + (state.exit.x + 0.5) * cell;
    const ey = oy + (state.exit.y + 0.5) * cell;
    ctx.strokeStyle = '#b02a1e';
    ctx.lineWidth = 2.4;
    const s = Math.max(4, cell * 0.55);
    ctx.beginPath();
    ctx.moveTo(ex - s, ey - s); ctx.lineTo(ex + s, ey + s);
    ctx.moveTo(ex + s, ey - s); ctx.lineTo(ex - s, ey + s);
    ctx.stroke();
    ctx.fillStyle = '#b02a1e';
    ctx.font = '700 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', ex, ey - s - 6);

    // Wren herself: an amber surveyor's pin with a white heart.
    dot(Math.floor(state.player.x), Math.floor(state.player.y), '#d98a1f', Math.max(3.4, cell * 0.42));
    dot(Math.floor(state.player.x), Math.floor(state.player.y), '#fff6dd', Math.max(1.5, cell * 0.18));

    drawCompass(ctx, rect.x + rect.w - 34, rect.y + rect.h - 32, 15);
    ctx.restore();
  }
}

function drawCompass(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = 'rgba(74,53,18,.75)';
  ctx.fillStyle = 'rgba(74,53,18,.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    const long = i === 0 ? r : r * 0.62;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - 0.16) * long * 0.45, cy + Math.sin(a - 0.16) * long * 0.45);
    ctx.lineTo(cx + Math.cos(a) * long, cy + Math.sin(a) * long);
    ctx.lineTo(cx + Math.cos(a + 0.16) * long * 0.45, cy + Math.sin(a + 0.16) * long * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = '700 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - r - 7);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
