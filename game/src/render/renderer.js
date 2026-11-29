// COUNTERWEIGHT — canvas renderer. Draws the golden-hour coastal yard, every
// body with its procedural texture, and the feedback that makes the physics
// readable at a glance: stress-heat tinting (emerald → amber → crimson),
// force and tension arrows on loaded joints, trajectory arcs for flying parts,
// and splinter/spark/dust particles. All drawing is deterministic given the
// same world state; particles are visual only and never feed the simulation.
import { PALETTE, WORLD } from '../config.js';

export class Renderer {
  constructor(canvas, textures) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.textures = textures;
    this.particles = [];
    // Zoom is pixels per metre (24 at 1x); the wheel multiplies it 0.5x–2.5x.
    this.camera = { x: 0, y: 0, zoom: WORLD.pixelsPerMetre };
    this.shake = 0;
  }
  resize(w, h, dpr = 1) {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
  }
  // Keep a world point centred, clamped so the yard never scrolls past its edge.
  follow(cx, cy, bounds) {
    const z = this.camera.zoom;
    this.camera.x = Math.max(bounds.minX, Math.min(bounds.maxX - this.w / z, cx - this.w / z / 2));
    this.camera.y = Math.max(bounds.minY, Math.min(bounds.maxY - this.h / z, cy - this.h / z / 2));
  }
  worldToScreen(x, y) {
    const z = this.camera.zoom;
    return { x: (x - this.camera.x) * z, y: (y - this.camera.y) * z };
  }
  // Stress colour: cool emerald at rest, amber under load, crimson near the snap.
  stressColor(stress) {
    if (stress < 0.45) return PALETTE.stressCool;
    if (stress < 0.75) return PALETTE.stressWarm;
    return PALETTE.stressHot;
  }
  burst(x, y, kind, n, rng) {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, sp = 1 + rng() * (kind === 'spark' ? 7 : 3);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 0.4 + rng() * 0.5, age: 0, size: 1 + rng() * 2.5,
        color: kind === 'spark' ? '#ffd76a' : kind === 'splinter' ? '#8a5a26' : '#d9c9a3',
        gravity: kind === 'dust' ? -0.4 : 3,
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }
  draw(world, scene, dt, rng) {
    const ctx = this.ctx, z = this.camera.zoom;
    const shakeX = this.shake > 0 ? (rng() - 0.5) * this.shake : 0;
    const shakeY = this.shake > 0 ? (rng() - 0.5) * this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 14);
    ctx.save();
    ctx.translate(shakeX, shakeY);
    this.drawSky(ctx, scene);
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-this.camera.x, -this.camera.y);
    this.drawTerrain(ctx, scene);
    this.drawJoints(ctx, world);
    this.drawBodies(ctx, world);
    this.drawParticles(ctx, dt);
    ctx.restore();
    this.drawVignette(ctx);
    ctx.restore();
  }
  drawSky(ctx, scene) {
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, PALETTE.skyTop); g.addColorStop(0.55, PALETTE.skyMid); g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    // Low sun and a few flat clouds.
    ctx.fillStyle = 'rgba(255,244,200,0.9)';
    ctx.beginPath(); ctx.arc(this.w * 0.82, this.h * 0.16, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,230,0.75)';
    for (const [cx, cy, cw] of [[0.16, 0.12, 130], [0.42, 0.08, 90], [0.62, 0.2, 110]]) {
      ctx.beginPath(); ctx.ellipse(this.w * cx, this.h * cy, cw, 13, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Distant sea band and cranes on the horizon.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, this.h * 0.62, this.w, this.h * 0.1);
    ctx.fillStyle = PALETTE.seaDeep;
    ctx.fillRect(0, this.h * 0.68, this.w, 4);
    ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 3;
    for (const cx of [0.12, 0.3, 0.55]) {
      ctx.beginPath(); ctx.moveTo(this.w * cx, this.h * 0.62); ctx.lineTo(this.w * cx, this.h * 0.42);
      ctx.lineTo(this.w * (cx + 0.08), this.h * 0.48); ctx.stroke();
    }
  }
  drawTerrain(ctx, scene) {
    // Sand foreground and cliff faces, in world metres.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(scene.bounds.minX, scene.groundY, scene.bounds.maxX - scene.bounds.minX, 30);
    ctx.fillStyle = PALETTE.sandDark;
    ctx.fillRect(scene.bounds.minX, scene.groundY + 6, scene.bounds.maxX - scene.bounds.minX, 4);
    for (const t of scene.terrain || []) {
      ctx.fillStyle = t.color || PALETTE.cliff;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + t.w, t.y);
      ctx.lineTo(t.x + t.w, t.y + t.h); ctx.lineTo(t.x, t.y + t.h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(t.x, t.y, t.w, 0.35);
    }
    for (const p of scene.pads || []) {
      ctx.fillStyle = p.armed ? '#2fae6e' : '#c96a1e';
      ctx.fillRect(p.x - p.w / 2, p.y - 0.2, p.w, 0.4);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 0.55px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.label || 'PAD', p.x, p.y - 0.7);
    }
    if (scene.goalLine) {
      ctx.strokeStyle = 'rgba(201,106,30,0.9)'; ctx.lineWidth = 0.12; ctx.setLineDash([1, 0.6]);
      ctx.beginPath(); ctx.moveTo(scene.goalLine.x, scene.goalLine.y0); ctx.lineTo(scene.goalLine.x, scene.goalLine.y1); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c96a1e'; ctx.font = 'bold 0.7px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(scene.goalLine.label, scene.goalLine.x, scene.goalLine.y0 - 0.6);
    }
  }
  drawBodies(ctx, world) {
    for (const b of world.bodies) {
      if (b.part === 'terrain') continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      // Drop shadow: a soft offset ellipse under the body.
      ctx.fillStyle = 'rgba(43,33,24,0.18)';
      ctx.beginPath(); ctx.ellipse(0.25, 0.35, (b.kind === 'box' ? b.w : b.r * 2) * 0.55, 0.22, 0, 0, Math.PI * 2); ctx.fill();
      const tex = this.textures[b.material] || this.textures.wood;
      if (b.kind === 'box') {
        ctx.fillStyle = ctx.createPattern(tex, 'repeat');
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.strokeStyle = 'rgba(43,33,24,0.65)'; ctx.lineWidth = 0.06;
        ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      } else {
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(tex, -b.r, -b.r, b.r * 2, b.r * 2);
        ctx.restore();
        ctx.strokeStyle = 'rgba(43,33,24,0.65)'; ctx.lineWidth = 0.06;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.stroke();
        // Spokes so rotation reads on wheels.
        if (b.part === 'wheel') {
          ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 0.09;
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * b.r * 0.85, Math.sin(a) * b.r * 0.85); ctx.stroke();
          }
          ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.16, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Stress-heat rim: the hotter the joint load, the stronger the glow.
      if (b.stress > 0.25) {
        ctx.strokeStyle = this.stressColor(b.stress);
        ctx.globalAlpha = 0.35 + b.stress * 0.6;
        ctx.lineWidth = 0.14;
        if (b.kind === 'box') ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        else { ctx.beginPath(); ctx.arc(0, 0, b.r + 0.05, 0, Math.PI * 2); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      // Thruster nozzle flame: flicker from world time, so renders stay deterministic.
      if (b.part === 'thruster' && b.userData.firing) {
        const flick = 0.9 + 0.3 * Math.abs(Math.sin(world.time * 40 + b.id));
        ctx.fillStyle = 'rgba(255,190,80,0.9)';
        ctx.beginPath(); ctx.moveTo(-0.3, 0.5); ctx.lineTo(0.3, 0.5); ctx.lineTo(0, 0.5 + flick); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }
  drawJoints(ctx, world) {
    for (const j of world.joints) {
      if (j.broken) continue;
      const pa = j.a.worldPoint(j.ax, j.ay), pb = j.b.worldPoint(j.bx, j.by);
      if (j.type === 'cable') {
        // Rope sags when slack: draw a shallow catenary.
        const midX = (pa.x + pb.x) / 2, midY = (pa.y + pb.y) / 2;
        const slack = Math.max(0, j.restLength - Math.hypot(pb.x - pa.x, pb.y - pa.y));
        ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 0.09;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo(midX, midY + slack * 0.4, pb.x, pb.y); ctx.stroke();
        continue;
      }
      if (j.type === 'spring') {
        // Zig-zag coil between the anchors.
        const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len, coils = 5;
        ctx.strokeStyle = '#2c5a68'; ctx.lineWidth = 0.09;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y);
        for (let i = 1; i < coils; i++) {
          const t = i / coils, off = i % 2 === 0 ? 0.22 : -0.22;
          ctx.lineTo(pa.x + dx * t + nx * off, pa.y + dy * t + ny * off);
        }
        ctx.lineTo(pb.x, pb.y); ctx.stroke();
        continue;
      }
      // Pin / weld: a bolt dot, plus a tension arrow when loaded.
      ctx.fillStyle = '#2b2118';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8c268';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 0.06, 0, Math.PI * 2); ctx.fill();
      if (j.stress > 0.45) {
        const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1;
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
        ctx.strokeStyle = this.stressColor(j.stress); ctx.lineWidth = 0.1;
        ctx.beginPath(); ctx.moveTo(mx - dx / len * 0.5, my - dy / len * 0.5);
        ctx.lineTo(mx + dx / len * 0.5, my + dy / len * 0.5); ctx.stroke();
        ctx.fillStyle = this.stressColor(j.stress);
        ctx.beginPath();
        ctx.moveTo(mx + dx / len * 0.7, my + dy / len * 0.7);
        ctx.lineTo(mx + dx / len * 0.7 - (dx / len) * 0.3 - (dy / len) * 0.18, my + dy / len * 0.7 - (dy / len) * 0.3 + (dx / len) * 0.18);
        ctx.lineTo(mx + dx / len * 0.7 - (dx / len) * 0.3 + (dy / len) * 0.18, my + dy / len * 0.7 - (dy / len) * 0.3 - (dx / len) * 0.18);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  // Predicted flight path for the currently flying body, dotted.
  drawTrajectory(ctx, body, world, steps = 40) {
    if (!body) return;
    let x = body.x, y = body.y, vx = body.vx, vy = body.vy;
    const h = 1 / 60;
    ctx.fillStyle = 'rgba(201,106,30,0.85)';
    for (let i = 0; i < steps; i++) {
      vy += world.gravity.y * h; x += vx * h; y += vy * h;
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 0.12, 0, Math.PI * 2); ctx.fill(); }
      if (y > 60) break;
    }
  }
  drawParticles(ctx, dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) { this.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  drawVignette(ctx) {
    const g = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.45, this.w / 2, this.h / 2, this.h * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(43,33,24,0.22)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
  }
}
