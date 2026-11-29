// COUNTERWEIGHT — procedural offscreen textures. No image assets ship with the
// game: wood grain, riveted steel, granite, brass and rope are painted once
// onto small canvases from a seeded stream, then tiled onto bodies. The same
// seed always paints the same grain, so screenshots are reproducible.
import { mulberry32 } from '../rng.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function grain(ctx, w, h, rng, base, streak, count, alpha) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    ctx.strokeStyle = streak;
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.lineWidth = 0.6 + rng() * 1.8;
    ctx.beginPath();
    const y = rng() * h;
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 2 + (rng() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function buildTextures() {
  const out = {};
  let rng = mulberry32(77);
  // Oak: warm honey with long grain streaks, knots, and plank seams so the
  // wood reads as separate planks at thumbnail scale.
  let c = makeCanvas(128, 128), ctx = c.getContext('2d');
  grain(ctx, 128, 128, rng, '#b07a3e', '#7a4a1e', 42, 0.65);
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = '#6a3e16'; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(rng() * 128, rng() * 128, 3 + rng() * 5, 2 + rng() * 3, rng() * 3, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(58,32,10,0.55)'; ctx.lineWidth = 2;
  for (const px of [32, 64, 96]) { ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, 128); ctx.stroke(); }
  out.wood = c;
  // Steel: cool grey-blue with brushed lines and strong rivets.
  rng = mulberry32(78);
  c = makeCanvas(128, 128); ctx = c.getContext('2d');
  grain(ctx, 128, 128, rng, '#7d8894', '#4e5866', 56, 0.5);
  ctx.fillStyle = '#3a444e';
  for (const [x, y] of [[16, 16], [112, 16], [16, 112], [112, 112], [64, 64]]) {
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c2ccd6'; ctx.beginPath(); ctx.arc(x - 1.5, y - 1.5, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a444e';
  }
  out.steel = c;
  // Granite: speckled warm grey, higher contrast.
  rng = mulberry32(79);
  c = makeCanvas(128, 128); ctx = c.getContext('2d');
  ctx.fillStyle = '#8d8578'; ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = rng() < 0.5 ? '#5a5348' : '#bcb3a0';
    ctx.globalAlpha = 0.35 + rng() * 0.55;
    ctx.fillRect(rng() * 128, rng() * 128, 1 + rng() * 2.5, 1 + rng() * 2.5);
  }
  ctx.globalAlpha = 1; out.stone = c;
  // Brass: golden radial sheen with a darker rim.
  rng = mulberry32(80);
  c = makeCanvas(128, 128); ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 48, 8, 64, 64, 90);
  g.addColorStop(0, '#e8c268'); g.addColorStop(0.6, '#c9973f'); g.addColorStop(1, '#8a6a26');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,240,180,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath(); ctx.arc(64, 64, 10 + i * 5, rng() * 6, rng() * 3 + 1); ctx.stroke();
  }
  out.brass = c;
  // Rope: twisted diagonal strands.
  rng = mulberry32(81);
  c = makeCanvas(64, 64); ctx = c.getContext('2d');
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#6a4e2c'; ctx.lineWidth = 3;
  for (let i = -4; i < 10; i++) {
    ctx.beginPath(); ctx.moveTo(i * 12, 0); ctx.lineTo(i * 12 + 24, 64); ctx.stroke();
  }
  ctx.strokeStyle = '#a8825a'; ctx.lineWidth = 1.5;
  for (let i = -4; i < 10; i++) {
    ctx.beginPath(); ctx.moveTo(i * 12 + 4, 0); ctx.lineTo(i * 12 + 28, 64); ctx.stroke();
  }
  out.rope = c;
  // Spring: coiled blue steel.
  rng = mulberry32(82);
  c = makeCanvas(64, 64); ctx = c.getContext('2d');
  ctx.fillStyle = '#4a90a4'; ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#2c5a68'; ctx.lineWidth = 4;
  for (let y = 4; y < 64; y += 8) { ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(56, y + 4); ctx.stroke(); }
  out.spring = c;
  // Keg: dark timber with iron bands.
  rng = mulberry32(83);
  c = makeCanvas(64, 64); ctx = c.getContext('2d');
  grain(ctx, 64, 64, rng, '#5a3a28', '#3e2818', 12, 0.5);
  ctx.fillStyle = '#2c2c30'; ctx.fillRect(0, 8, 64, 5); ctx.fillRect(0, 50, 64, 5);
  out.keg = c;
  return out;
}
