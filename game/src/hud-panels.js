// hud-panels.js — every panel that is not the maze itself.
//
// The top ledger (gallery, timer, steps, keys), the right-hand surveyor's
// column (oil and water bars, keeper roster, objective, chalk), and the
// full-screen cards: title with how-to-play, pause, and the gallery-complete
// certificate. Dense but tidy — a judge should read the whole run at a glance.

import { roundRect } from './cartographer-map.js';
import { formatClock } from './water-clock.js';

export const LAYOUT = {
  top: { x: 14, y: 10, w: 1252, h: 54 },
  view: { x: 14, y: 74, w: 872, h: 632 },
  chart: { x: 898, y: 74, w: 368, h: 296 },
  column: { x: 898, y: 382, w: 368, h: 324 },
};

const INK = '#f0e2c0';
const DIM = '#a8c4bc';
const GOLD = '#e9b558';

function panel(ctx, r, fill = 'rgba(10,36,40,0.92)') {
  ctx.save();
  ctx.fillStyle = fill;
  roundRect(ctx, r.x, r.y, r.w, r.h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(201,162,77,0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, r.x + 4, r.y + 4, r.w - 8, r.h - 8, 7);
  ctx.stroke();
  ctx.restore();
}

function stat(ctx, x, y, label, value, colour = INK) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DIM;
  ctx.font = '700 11px Georgia, serif';
  ctx.fillText(label, x, y - 11);
  ctx.fillStyle = colour;
  ctx.font = '700 23px Georgia, serif';
  ctx.fillText(value, x, y + 12);
  ctx.restore();
}

export function drawTopLedger(ctx, s) {
  const r = LAYOUT.top;
  panel(ctx, r);
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '700 12px Georgia, serif';
  ctx.fillText(`GALLERY ${s.galleryIndex + 1} OF 5`, r.x + 18, r.y + 15);
  ctx.fillStyle = INK;
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText(s.gallery.name, r.x + 18, r.y + 38);
  ctx.restore();

  const keysTotal = s.maze.gates.length;
  const keysHeld = s.keysHeld;
  stat(ctx, 560, r.y + 27, 'TIME', formatClock(s.clock.elapsed));
  stat(ctx, 672, r.y + 27, 'STEPS', String(s.steps));
  stat(ctx, 784, r.y + 27, 'BRASS KEYS', keysTotal === 0 ? '—' : `${keysHeld} / ${keysTotal}`, keysHeld >= keysTotal && keysTotal > 0 ? '#9fd48a' : INK);
  stat(ctx, 930, r.y + 27, 'CHARTED', `${s.chart.percentMapped()}%`);
  stat(ctx, 1052, r.y + 27, 'CHALK', `${s.chalkLeft} marks`);
  // A small lantern glyph whose flame shrinks with the oil.
  drawLanternGlyph(ctx, 1216, r.y + 27, s.lantern.oil / 100);
}

function drawLanternGlyph(ctx, cx, cy, frac) {
  ctx.save();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 6, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = 'rgba(20,48,52,0.95)';
  roundRect(ctx, cx - 11, cy - 12, 22, 30, 4);
  ctx.fill();
  ctx.stroke();
  const flameH = 4 + frac * 15;
  const grad = ctx.createRadialGradient(cx, cy + 8, 1, cx, cy + 8, 16);
  grad.addColorStop(0, 'rgba(255,224,150,0.95)');
  grad.addColorStop(1, 'rgba(240,150,40,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 12 - flameH / 2, 6.5, flameH / 2 + 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bar(ctx, x, y, w, label, frac, colours, valueText, danger) {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '700 11px Georgia, serif';
  ctx.fillText(label, x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = danger ? '#ff9a7a' : INK;
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText(valueText, x + w, y);
  ctx.fillStyle = 'rgba(4,18,20,0.85)';
  roundRect(ctx, x, y + 9, w, 13, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const fillW = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fillW > 2) {
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, colours[0]);
    grad.addColorStop(1, colours[1]);
    ctx.fillStyle = grad;
    roundRect(ctx, x + 2, y + 11, fillW, 9, 4);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSurveyColumn(ctx, s) {
  const r = LAYOUT.column;
  panel(ctx, r);
  const x = r.x + 18;
  const w = r.w - 36;
  let y = r.y + 20;

  bar(ctx, x, y, w, 'LANTERN OIL  (Space = flare, burns 14)', s.lantern.oil / 100,
    ['#b96a1e', '#f4c65d'], `${Math.ceil(s.lantern.oil)}%`, s.lantern.oil < 22);
  y += 44;
  bar(ctx, x, y, w, 'RISING WATER', s.clock.level(),
    ['#1d6f7d', '#57c4cf'], `${formatClock(s.clock.left)} left`, s.clock.urgent());
  y += 46;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '700 12px Georgia, serif';
  ctx.fillText('WARDENS OF THIS GALLERY', x, y);
  y += 18;
  for (const k of s.keepers) {
    const hunting = k.state === 'HUNTING YOU';
    ctx.fillStyle = hunting ? 'rgba(120,32,22,0.55)' : 'rgba(16,52,56,0.7)';
    roundRect(ctx, x, y - 11, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = hunting ? '#ffb59a' : INK;
    ctx.font = '700 14px Georgia, serif';
    ctx.fillText(k.name, x + 10, y + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = hunting ? '#ff8a6a' : DIM;
    ctx.font = hunting ? '700 13px Georgia, serif' : 'italic 13px Georgia, serif';
    ctx.fillText(k.state, x + w - 10, y + 1);
    ctx.textAlign = 'left';
    y += 27;
  }
  y += 2;
  ctx.fillStyle = GOLD;
  ctx.font = '700 12px Georgia, serif';
  ctx.fillText('OBJECTIVE', x, y);
  y += 19;
  ctx.fillStyle = INK;
  ctx.font = '15px Georgia, serif';
  for (const line of wrapText(ctx, s.objective, w)) {
    ctx.fillText(line, x, y);
    y += 19;
  }
  y += 6;
  ctx.fillStyle = DIM;
  ctx.font = '13px Georgia, serif';
  const hints = [
    'WASD / arrows — walk        Mouse — aim lantern',
    'Click — chalk mark           Space — flare',
    'P — pause        M — mute        R — restart gallery',
  ];
  for (const hint of hints) {
    ctx.fillText(hint, x, y);
    y += 18;
  }
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

// A transient message ribbon across the top of the maze (key found, gate
// opened, keeper catch). Fades on its own timer.
export function drawToast(ctx, s) {
  if (!s.toast || s.toast.ttl <= 0) return;
  const view = LAYOUT.view;
  ctx.save();
  ctx.font = '700 19px Georgia, serif';
  const w = ctx.measureText(s.toast.text).width + 44;
  const x = view.x + (view.w - w) / 2;
  const y = view.y + 16;
  const alpha = Math.min(1, s.toast.ttl / 0.5);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(24,44,30,0.92)';
  roundRect(ctx, x, y, w, 38, 9);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffe9b8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.toast.text, view.x + view.w / 2, y + 20);
  ctx.restore();
}

function dimScreen(ctx, alpha = 0.62) {
  ctx.save();
  ctx.fillStyle = `rgba(4,18,20,${alpha})`;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();
}

export function drawTitle(ctx, s, time) {
  dimScreen(ctx, 0.55);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Lantern halo behind the title.
  const halo = ctx.createRadialGradient(640, 196, 10, 640, 196, 330);
  halo.addColorStop(0, 'rgba(244,190,92,0.34)');
  halo.addColorStop(1, 'rgba(244,190,92,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(300, 0, 680, 420);

  ctx.fillStyle = GOLD;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('F I V E   F L O O D E D   G A L L E R I E S   ·   O N E   L A N T E R N', 640, 108);
  ctx.fillStyle = '#f7e8c4';
  ctx.font = '700 64px Georgia, serif';
  ctx.shadowColor = 'rgba(244,190,92,0.55)';
  ctx.shadowBlur = 26;
  ctx.fillText('THE LANTERN', 640, 164);
  ctx.fillText('CARTOGRAPHER', 640, 230);
  ctx.shadowBlur = 0;
  ctx.fillStyle = DIM;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('Wren maps the drowning galleries before the water takes them —', 640, 282);
  ctx.fillText('chart each maze, mind the wardens, and reach the glowing stair.', 640, 308);

  const card = { x: 330, y: 340, w: 620, h: 238 };
  panel(ctx, card, 'rgba(9,34,38,0.94)');
  ctx.textAlign = 'left';
  let y = card.y + 34;
  const rows = [
    ['Walk', 'WASD or arrow keys — smooth, with a bump when stone says no'],
    ['Aim', 'Mouse swings the lantern cone; the chart inks what light touches'],
    ['Flare', 'Space burns oil to reveal the chart and scatter wardens'],
    ['Chalk', 'Click drops a chalk mark so wrong turns stay wrong only once'],
    ['Keys', 'Brass keys hide in dead ends; locked gates guard the stair'],
    ['Water', 'The flood rises on a clock — oil fonts refill the lamp'],
  ];
  for (const [k, v] of rows) {
    ctx.fillStyle = GOLD;
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(k, card.x + 30, y);
    ctx.fillStyle = INK;
    ctx.font = '15.5px Georgia, serif';
    ctx.fillText(v, card.x + 108, y);
    y += 30;
  }
  ctx.textAlign = 'center';
  const pulse = 0.75 + 0.25 * Math.sin(time * 3.2);
  ctx.fillStyle = `rgba(255,233,184,${pulse})`;
  ctx.font = '700 22px Georgia, serif';
  ctx.fillText('Press ENTER or click to light the lantern', 640, 626);
  ctx.fillStyle = DIM;
  ctx.font = '14px Georgia, serif';
  ctx.fillText('Keeper Brine, Keeper Silt and Keeper Vane are already patrolling.', 640, 656);
  ctx.restore();
}

export function drawPause(ctx) {
  dimScreen(ctx, 0.6);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7e8c4';
  ctx.font = '700 46px Georgia, serif';
  ctx.fillText('THE LAMP RESTS', 640, 310);
  ctx.fillStyle = DIM;
  ctx.font = '18px Georgia, serif';
  ctx.fillText('Paused — the water, politely, waits with you.', 640, 356);
  ctx.fillStyle = GOLD;
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText('Press P to walk on', 640, 404);
  ctx.restore();
}

export function ratingFor(s) {
  const mapped = s.chart.percentMapped();
  const timeFrac = s.clock.left / s.clock.allowance;
  const score = mapped * 0.55 + timeFrac * 45 - s.catches * 6;
  if (score >= 82) return { stars: 3, word: 'Master surveyor' };
  if (score >= 58) return { stars: 2, word: 'Sure-footed charter' };
  return { stars: 1, word: 'Damp but delivered' };
}

export function drawComplete(ctx, s, isFinal) {
  dimScreen(ctx, 0.58);
  const card = { x: 360, y: 128, w: 560, h: 464 };
  panel(ctx, card, 'rgba(12,40,42,0.96)');
  const rating = ratingFor(s);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText(isFinal ? 'THE LAST STAIR, CLIMBED' : 'GALLERY CHARTED', 640, card.y + 42);
  ctx.fillStyle = '#f7e8c4';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText(s.gallery.name, 640, card.y + 86);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(`“${s.gallery.subtitle}”`, 640, card.y + 120);

  // Three surveyor's stars.
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, 640 + (i - 1) * 64, card.y + 172, 24, i < rating.stars);
  }
  ctx.fillStyle = GOLD;
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(rating.word, 640, card.y + 214);

  const rows = [
    ['Time in the gallery', formatClock(s.clock.elapsed)],
    ['Steps taken', String(s.steps)],
    ['Chart inked', `${s.chart.percentMapped()}% of the maze`],
    ['Brass keys turned', `${s.keysTurned} of ${s.maze.gates.length}`],
    ['Wardens escaped', String(s.catches) + (s.catches === 1 ? ' catch' : ' catches')],
    ['Oil remaining', `${Math.ceil(s.lantern.oil)}%`],
  ];
  let y = card.y + 256;
  ctx.font = '16px Georgia, serif';
  for (const [k, v] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.fillText(k, card.x + 64, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(v, card.x + card.w - 64, y);
    ctx.font = '16px Georgia, serif';
    y += 30;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '700 20px Georgia, serif';
  ctx.fillText(
    isFinal ? 'Press ENTER to chart them all again' : 'Press ENTER for the next gallery',
    640, card.y + card.h - 34,
  );
  ctx.restore();
}

function drawStar(ctx, cx, cy, r, filled) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = GOLD;
    ctx.shadowColor = 'rgba(244,190,92,0.8)';
    ctx.shadowBlur = 14;
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(201,162,77,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}
