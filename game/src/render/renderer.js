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
    this.rings = []; // shockwave rings: {x, y, age, life}
    this.showForces = true; // force/tension arrows on loaded joints (HUD toggle)
    // Zoom is pixels per metre (24 at 1x); the wheel multiplies it 0.5x–2.5x.
    this.camera = { x: 0, y: 0, zoom: WORLD.pixelsPerMetre };
    this.shake = 0;
    this.worldTime = 0;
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
      const a = rng() * Math.PI * 2, sp = 1 + rng() * (kind === 'spark' ? 7 : kind === 'rubble' ? 5 : kind === 'smoke' ? 1.5 : 3);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 1.0 + rng() * 0.7, age: 0,
        // Smoke puffs are big (0.9–1.5 m across) and slow, so the blast
        // aftermath reads as rising cloud, not confetti.
        size: kind === 'smoke' ? 0.9 + rng() * 0.6 : kind === 'rubble' ? 0.3 + rng() * 0.25 : 0.12 + rng() * 0.28,
        color: kind === 'spark' ? '#ffd76a' : kind === 'splinter' ? '#8a5a26' : kind === 'rubble' ? '#6a5a42' : kind === 'smoke' ? '#b8b0a0' : '#d9c9a3',
        gravity: kind === 'dust' || kind === 'smoke' ? -0.4 : kind === 'rubble' ? 6 : 3,
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }
  // A blast shockwave ring, expanding and fading.
  ring(x, y) {
    this.rings.push({ x, y, age: 0, life: 1.6 });
  }
  draw(world, scene, dt, rng) {
    const ctx = this.ctx, z = this.camera.zoom;
    this.worldTime = world.time || 0;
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
    // Bodies BEFORE joints: the old order drew the joints first,
    // so the beam fills buried the force arrows, bolt dots and splinter
    // scars — the cover showed zero force arrows. Joints on top read.
    this.drawBodies(ctx, world);
    this.drawJoints(ctx, world);
    this.drawParticles(ctx, dt);
    this.drawRings(ctx, dt);
    ctx.restore();
    this.drawVignette(ctx);
    ctx.restore();
  }
  drawSky(ctx, scene) {
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, PALETTE.skyTop); g.addColorStop(0.55, PALETTE.skyMid); g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    // Low sun and a few soft clouds.
    ctx.fillStyle = 'rgba(255,244,200,0.9)';
    ctx.beginPath(); ctx.arc(this.w * 0.82, this.h * 0.16, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,200,0.35)';
    ctx.beginPath(); ctx.arc(this.w * 0.82, this.h * 0.16, 48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,230,0.75)';
    for (const [cx, cy, cw] of [[0.16, 0.12, 130], [0.42, 0.08, 90], [0.62, 0.2, 110]]) {
      ctx.beginPath(); ctx.ellipse(this.w * cx, this.h * cy, cw, 13, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Distant headlands: layered silhouettes for atmospheric depth.
    ctx.fillStyle = 'rgba(120,90,60,0.35)';
    ctx.beginPath(); ctx.moveTo(0, this.h * 0.62);
    ctx.quadraticCurveTo(this.w * 0.12, this.h * 0.5, this.w * 0.28, this.h * 0.62);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90,65,45,0.4)';
    ctx.beginPath(); ctx.moveTo(this.w * 0.68, this.h * 0.62);
    ctx.quadraticCurveTo(this.w * 0.82, this.h * 0.48, this.w, this.h * 0.58);
    ctx.lineTo(this.w, this.h * 0.62); ctx.closePath(); ctx.fill();
    // Sea band with a few glinting wave lines.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, this.h * 0.62, this.w, this.h * 0.1);
    ctx.strokeStyle = 'rgba(255,250,230,0.5)'; ctx.lineWidth = 2;
    for (const [wy, wx0, wl] of [[0.64, 0.08, 0.1], [0.66, 0.4, 0.14], [0.65, 0.7, 0.08], [0.68, 0.2, 0.12]]) {
      ctx.beginPath(); ctx.moveTo(this.w * wx0, this.h * wy); ctx.lineTo(this.w * (wx0 + wl), this.h * wy); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.seaDeep;
    ctx.fillRect(0, this.h * 0.68, this.w, 4);
  }
  drawTerrain(ctx, scene) {
    // Sand foreground and cliff faces, in world metres.
    ctx.fillStyle = PALETTE.sand;
    if (scene.id === 'canyon') {
      // A REAL open chasm: sand only outside the gap (x ±11). The old
      // single fillRect painted a flat tan wall across the canyon and hid
      // the water behind it. The gap itself gets a depth gradient (sky at
      // the top, deep teal at the waterline) so it reads as a plunge, not
      // a backdrop.
      ctx.fillRect(scene.bounds.minX, scene.groundY, -11 - scene.bounds.minX, 30);
      ctx.fillRect(11, scene.groundY, scene.bounds.maxX - 11, 30);
      const depth = ctx.createLinearGradient(0, 0, 0, 14);
      depth.addColorStop(0, 'rgba(120,150,160,0.30)');
      depth.addColorStop(0.6, '#2a5a66');
      depth.addColorStop(1, '#1f4a56');
      ctx.fillStyle = depth;
      ctx.fillRect(-11, scene.groundY, 22, 14);
    } else {
      ctx.fillRect(scene.bounds.minX, scene.groundY, scene.bounds.maxX - scene.bounds.minX, 30);
    }
    ctx.fillStyle = PALETTE.sandDark;
    if (scene.id === 'canyon') {
      ctx.fillRect(scene.bounds.minX, scene.groundY + 6, -11 - scene.bounds.minX, 4);
      ctx.fillRect(11, scene.groundY + 6, scene.bounds.maxX - 11, 4);
    } else {
      ctx.fillRect(scene.bounds.minX, scene.groundY + 6, scene.bounds.maxX - scene.bounds.minX, 4);
    }
    for (const t of scene.terrain || []) {
      ctx.fillStyle = t.color || PALETTE.cliff;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + t.w, t.y);
      ctx.lineTo(t.x + t.w, t.y + t.h); ctx.lineTo(t.x, t.y + t.h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(t.x, t.y, t.w, 0.35);
      // Cliff strata: darker horizontal bands so rock reads as layered stone.
      ctx.fillStyle = 'rgba(90,55,30,0.18)';
      for (let sy = t.y + 2; sy < t.y + t.h; sy += 2.5) ctx.fillRect(t.x, sy, t.w, 0.3);
    }
    // Harbour water in the canyon gap: a deep rippling band directly
    // underneath the span (y=10..14), not a thin strip behind the sand.
    if (scene.id === 'canyon') {
      const wt = this.worldTime || 0;
      ctx.fillStyle = '#3f7d8c';
      ctx.fillRect(-11, 10, 22, 4);
      ctx.strokeStyle = 'rgba(255,250,230,0.55)'; ctx.lineWidth = 0.08;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        for (let x = -11; x <= 11; x += 1) {
          const y = 10.5 + i * 0.7 + Math.sin(x * 0.9 + wt * 2 + i * 1.7) * 0.07;
          if (x === -11) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Pier markers: 0 m on the left abutment, 22 m on the Far Pad — dark
      // plaques on the cliff tops. (The old "20 m / 16 m / 20 m" labels
      // were nonsense: they marked nothing and collided with the FAR PAD.)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [mx, label] of [[-13, '0 m'], [13, '22 m']]) {
        ctx.fillStyle = 'rgba(28,22,16,0.85)';
        ctx.fillRect(mx - 1.2, -1.5, 2.4, 1.0);
        ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 0.7px system-ui, sans-serif';
        ctx.fillText(label, mx, -1.0);
      }
      ctx.textBaseline = 'alphabetic';
      // Stone abutment seats: stepped chiseled grey-brown masonry pier
      // caps directly under the 0 m and 22 m ends of the span, so the
      // bridge reads as anchored into real masonry piers, not floating
      // on the cliff tops. Three steps, each 1 m tall, stepping back
      // into the cliff face; dark mortar courses between the steps.
      for (const dir of [-1, 1]) {
        const x0 = dir * 11;
        ctx.fillStyle = '#7c7264';
        ctx.fillRect(dir < 0 ? x0 - 2.2 : x0, 0, 2.2, 1.0);
        ctx.fillRect(dir < 0 ? x0 - 1.6 : x0, 1.0, 1.6, 1.0);
        ctx.fillRect(dir < 0 ? x0 - 1.0 : x0, 2.0, 1.0, 1.0);
        ctx.fillStyle = '#3b3228';
        ctx.fillRect(dir < 0 ? x0 - 2.2 : x0, 0.9, 2.2, 0.12);
        ctx.fillRect(dir < 0 ? x0 - 1.6 : x0, 1.9, 1.6, 0.12);
        ctx.fillStyle = '#8a7f6d';
        ctx.fillRect(dir < 0 ? x0 - 2.2 : x0, 0, 2.2, 0.12);
      }
    }
    this.drawScenery(ctx, scene);
    for (const p of scene.pads || []) {
      if (p.armed) {
        // Illuminated pad: a pulsing green glow once the goal is hit.
        const glow = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, p.w * 0.9);
        glow.addColorStop(0, 'rgba(47,174,110,0.55)'); glow.addColorStop(1, 'rgba(47,174,110,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - p.w, p.y - 2, p.w * 2, 4);
      }
      ctx.fillStyle = p.armed ? '#2fae6e' : '#c96a1e';
      ctx.fillRect(p.x - p.w / 2, p.y - 0.2, p.w, 0.4);
      // The label lives INSIDE a concrete plinth below the pad surface
      // (y≈+0.7), not floating above it: the old label at y-0.7 was
      // clipped by fallen blocks into "SU". The plinth is part of the
      // ground, so nothing can fall onto the text.
      ctx.fillStyle = '#9a8a72';
      ctx.fillRect(p.x - p.w / 2, p.y + 0.4, p.w, 1.0);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(p.x - p.w / 2, p.y + 0.4, p.w, 0.12);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold 0.55px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.label || 'PAD', p.x, p.y + 0.95);
    }
    if (scene.goalLine) {
      ctx.strokeStyle = 'rgba(201,106,30,0.9)'; ctx.lineWidth = 0.12; ctx.setLineDash([1, 0.6]);
      ctx.beginPath(); ctx.moveTo(scene.goalLine.x, scene.goalLine.y0); ctx.lineTo(scene.goalLine.x, scene.goalLine.y1); ctx.stroke();
      ctx.setLineDash([]);
      // Bold dark marker pill: the old plain orange "30 m" text
      // vanished at thumbnail size. Same dark pill as the 0 m / 22 m
      // pier markers, sized to read at zoom 9.
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 1.0px system-ui, sans-serif';
      const gw = ctx.measureText(scene.goalLine.label).width + 1.2;
      const gy = scene.goalLine.y0 - 1.4;
      ctx.fillStyle = 'rgba(28,22,16,0.9)';
      ctx.beginPath();
      ctx.roundRect(scene.goalLine.x - gw / 2, gy - 0.7, gw, 1.4, 0.35);
      ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(scene.goalLine.label, scene.goalLine.x, gy);
      ctx.textBaseline = 'alphabetic';
    }
  }
  // Yard scenery from scene.scenery: lattice gantry cranes, a lighthouse,
  // wind vanes, a finish arch, a seawall and a firing berm. All silhouettes
  // and stonework in world metres, so they sit in the yard, not on the sky.
  drawScenery(ctx, scene) {
    for (const s of scene.scenery || []) {
      if (s.type === 'crane') this.drawCrane(ctx, s.x, 0, s.h || 20);
      else if (s.type === 'lighthouse') this.drawLighthouse(ctx, s.x, 0);
      else if (s.type === 'windvane') this.drawWindvane(ctx, s.x, s.y || 0);
      else if (s.type === 'pennant') this.drawPennant(ctx, s.x, s.y ?? 0, s.h || 2.4);
      else if (s.type === 'arch') this.drawArch(ctx, s.x, 0);
      else if (s.type === 'seawall') this.drawSeawall(ctx, scene);
      else if (s.type === 'berm') this.drawBerm(ctx, s.x, 0);
      else if (s.type === 'headland') this.drawHeadland(ctx, s.x, 0);
    }
  }
  // A lattice gantry crane: two A-legs with X-bracing, a top beam and a jib
  // with a hook line. Drawn as a dark silhouette so it reads at thumbnail size.
  drawCrane(ctx, x, groundY, h) {
    ctx.save();
    ctx.strokeStyle = 'rgba(43,33,24,0.75)'; ctx.fillStyle = 'rgba(43,33,24,0.75)';
    ctx.lineWidth = 0.28;
    const legL = x - 2.2, legR = x + 2.2, top = groundY - h;
    // Legs.
    ctx.beginPath(); ctx.moveTo(legL, groundY); ctx.lineTo(x - 1.1, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(legR, groundY); ctx.lineTo(x + 1.1, top); ctx.stroke();
    // X-bracing between the legs.
    ctx.lineWidth = 0.14;
    const steps = Math.max(2, Math.floor(h / 4));
    for (let i = 0; i < steps; i++) {
      const y0 = groundY - (i * h) / steps, y1 = groundY - ((i + 1) * h) / steps;
      const xa0 = legL + ((x - 1.1 - legL) * i) / steps, xa1 = legL + ((x - 1.1 - legL) * (i + 1)) / steps;
      const xb0 = legR + ((x + 1.1 - legR) * i) / steps, xb1 = legR + ((x + 1.1 - legR) * (i + 1)) / steps;
      ctx.beginPath(); ctx.moveTo(xa0, y0); ctx.lineTo(xb1, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xb0, y0); ctx.lineTo(xa1, y1); ctx.stroke();
    }
    // Top beam and jib.
    ctx.lineWidth = 0.32;
    ctx.beginPath(); ctx.moveTo(x - 3.4, top); ctx.lineTo(x + 5.2, top); ctx.stroke();
    // Hook line and block.
    ctx.lineWidth = 0.1;
    ctx.beginPath(); ctx.moveTo(x + 4.2, top); ctx.lineTo(x + 4.2, top + 3.2); ctx.stroke();
    ctx.fillRect(x + 3.9, top + 3.2, 0.6, 0.5);
    // Cab.
    ctx.fillRect(x - 1.6, top - 1.1, 1.6, 1.1);
    ctx.restore();
  }
  drawLighthouse(ctx, x, groundY) {
    ctx.save();
    ctx.fillStyle = 'rgba(240,235,220,0.9)';
    ctx.beginPath(); ctx.moveTo(x - 1.3, groundY); ctx.lineTo(x - 0.7, groundY - 9);
    ctx.lineTo(x + 0.7, groundY - 9); ctx.lineTo(x + 1.3, groundY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(178,58,44,0.85)';
    ctx.fillRect(x - 1.15, groundY - 2.5, 2.3, 1.1);
    ctx.fillRect(x - 0.95, groundY - 6.5, 1.9, 1.1);
    ctx.fillStyle = 'rgba(43,33,24,0.85)';
    ctx.fillRect(x - 0.9, groundY - 10.2, 1.8, 1.2);
    ctx.fillStyle = 'rgba(255,240,170,0.95)';
    ctx.beginPath(); ctx.arc(x, groundY - 9.6, 0.55, 0, Math.PI * 2); ctx.fill();
    // Light beam.
    ctx.fillStyle = 'rgba(255,240,170,0.18)';
    ctx.beginPath(); ctx.moveTo(x, groundY - 9.6); ctx.lineTo(x + 14, groundY - 12.5); ctx.lineTo(x + 14, groundY - 6.5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawWindvane(ctx, x, groundY) {
    ctx.save();
    ctx.strokeStyle = 'rgba(43,33,24,0.8)'; ctx.lineWidth = 0.14;
    ctx.beginPath(); ctx.moveTo(x, groundY); ctx.lineTo(x, groundY - 4.5); ctx.stroke();
    ctx.fillStyle = 'rgba(43,33,24,0.8)';
    ctx.beginPath(); ctx.moveTo(x - 1.1, groundY - 4.5); ctx.lineTo(x + 1.1, groundY - 4.5); ctx.lineTo(x, groundY - 3.9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x, groundY - 4.5, 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // A tall crimson pennant mast: a thin dark pole with a triangular flag
  // pointing downrange, marking a target so it pops at thumbnail size.
  // Visual only — no physics body, it never collides.
  drawPennant(ctx, x, baseY, h) {
    ctx.save();
    ctx.strokeStyle = 'rgba(43,33,24,0.85)'; ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.moveTo(x, baseY); ctx.lineTo(x, baseY - h); ctx.stroke();
    ctx.fillStyle = '#c22e2e';
    ctx.beginPath(); ctx.moveTo(x, baseY - h); ctx.lineTo(x + 1.3, baseY - h + 0.35); ctx.lineTo(x, baseY - h + 0.7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawArch(ctx, x, groundY) {
    ctx.save();
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(x - 3.2, groundY - 5.5, 0.7, 5.5);
    ctx.fillRect(x + 2.5, groundY - 5.5, 0.7, 5.5);
    ctx.fillStyle = '#c96a1e';
    ctx.fillRect(x - 3.2, groundY - 6.2, 6.4, 0.7);
    ctx.fillStyle = '#fff6e0'; ctx.font = 'bold 0.55px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, groundY - 6.5);
    ctx.restore();
  }
  drawSeawall(ctx, scene) {
    ctx.save();
    ctx.fillStyle = '#9a8a72';
    const y0 = scene.groundY;
    ctx.fillRect(scene.bounds.minX, y0, scene.bounds.maxX - scene.bounds.minX, 1.1);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = scene.bounds.minX; x < scene.bounds.maxX; x += 2.4) ctx.fillRect(x, y0, 0.18, 1.1);
    ctx.fillStyle = '#c9b896';
    ctx.fillRect(scene.bounds.minX, y0 - 0.18, scene.bounds.maxX - scene.bounds.minX, 0.18);
    ctx.restore();
  }
  drawBerm(ctx, x, groundY) {
    ctx.save();
    ctx.fillStyle = '#a87f4e';
    ctx.beginPath(); ctx.moveTo(x - 4, groundY); ctx.quadraticCurveTo(x, groundY - 2.6, x + 4, groundY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.moveTo(x - 3, groundY); ctx.quadraticCurveTo(x, groundY - 1.8, x + 3, groundY); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawHeadland(ctx, x, groundY) {
    ctx.save();
    ctx.fillStyle = 'rgba(110,80,55,0.55)';
    ctx.beginPath(); ctx.moveTo(x - 9, groundY); ctx.quadraticCurveTo(x, groundY - 7, x + 9, groundY); ctx.closePath(); ctx.fill();
    ctx.restore();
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
      if (b.userData.role === 'hauler') {
        // An industrial flatbed truck, drawn in the chassis body's local
        // frame (wheels at local (±1.8, +0.8)): steel flatbed spanning
        // both axles, axle struts, timber crate, driver cab. The physics
        // body stays 1.6×1.6 — only the drawing is wider.
        ctx.fillStyle = '#3a444e';
        ctx.fillRect(-2.3, 0.05, 4.6, 0.5);
        ctx.fillStyle = '#5d6874';
        ctx.fillRect(-2.3, 0.05, 4.6, 0.12);
        ctx.strokeStyle = 'rgba(43,33,24,0.7)'; ctx.lineWidth = 0.06;
        ctx.strokeRect(-2.3, 0.05, 4.6, 0.5);
        // Axle struts: chassis down to each wheel centre.
        ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 0.16;
        for (const wx of [-1.8, 1.8]) {
          ctx.beginPath(); ctx.moveTo(wx, 0.3); ctx.lineTo(wx, 0.8); ctx.stroke();
        }
        // Cargo crate on the bed (rear), timber with cross-bracing.
        ctx.fillStyle = '#a8763e';
        ctx.fillRect(-2.1, -0.75, 1.6, 0.8);
        ctx.strokeStyle = 'rgba(43,33,24,0.7)'; ctx.lineWidth = 0.06;
        ctx.strokeRect(-2.1, -0.75, 1.6, 0.8);
        ctx.beginPath(); ctx.moveTo(-2.1, -0.75); ctx.lineTo(-0.5, 0.05);
        ctx.moveTo(-0.5, -0.75); ctx.lineTo(-2.1, 0.05); ctx.stroke();
        // Driver cab (front), steel blue with a windshield.
        ctx.fillStyle = '#3a5a7a';
        ctx.fillRect(0.7, -0.75, 1.4, 0.8);
        ctx.strokeStyle = 'rgba(43,33,24,0.7)'; ctx.lineWidth = 0.06;
        ctx.strokeRect(0.7, -0.75, 1.4, 0.8);
        ctx.fillStyle = '#bfe3f0';
        ctx.fillRect(1.35, -0.65, 0.55, 0.45);
        // Headlight.
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath(); ctx.arc(2.22, -0.25, 0.1, 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'box') {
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
        // The boulder: chiseled granite — dark facet lines across the
        // stone, a heavier rim, and a speed-streak trail behind it (drawn
        // in the unrotated frame, opposite the velocity, so it reads as
        // motion even as the boulder spins).
        if (b.userData.role === 'boulder') {
          ctx.strokeStyle = 'rgba(43,33,24,0.55)'; ctx.lineWidth = 0.08;
          for (const [x1, y1, x2, y2] of [[-0.5, -0.6, 0.2, 0.1], [0.5, -0.4, -0.1, 0.5], [-0.6, 0.3, 0.4, 0.6]]) {
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(20,16,12,0.8)'; ctx.lineWidth = 0.12;
          ctx.beginPath(); ctx.arc(0, 0, b.r - 0.04, 0, Math.PI * 2); ctx.stroke();
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > 3) {
            // Rotate the world velocity into this body's local frame (the
            // context is rotated by b.angle) so the streaks trail behind
            // the motion instead of spinning with the boulder.
            const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
            const lvx = b.vx * c - b.vy * s, lvy = b.vx * s + b.vy * c;
            const ux = lvx / sp, uy = lvy / sp;
            ctx.strokeStyle = 'rgba(255,246,224,0.7)'; ctx.lineWidth = 0.09;
            for (let i = 0; i < 3; i++) {
              const off = (i - 1) * 0.45;
              const px = -ux * (b.r + 0.3) - uy * off, py = -uy * (b.r + 0.3) + ux * off;
              ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - ux * 0.9, py - uy * 0.9); ctx.stroke();
            }
          }
        }
      }
      // Stress-heat rim: the hotter the joint load, the stronger the glow.
      if (b.stress > 0.2) {
        ctx.strokeStyle = this.stressColor(b.stress);
        ctx.globalAlpha = 0.45 + b.stress * 0.55;
        ctx.lineWidth = 0.18;
        if (b.kind === 'box') ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        else { ctx.beginPath(); ctx.arc(0, 0, b.r + 0.05, 0, Math.PI * 2); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      // Crown block: unmistakable — a crimson rim and a gold star, so the
      // demolition target reads at thumbnail size among grey tower blocks.
      if (b.userData.role === 'crown') {
        ctx.strokeStyle = '#b23a2c'; ctx.lineWidth = 0.16;
        ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 1px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 0.05);
        ctx.textBaseline = 'alphabetic';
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
    // Two passes: every intact joint first (bolts + force arrows), then
    // the snapped-joint scars ON TOP — a scar drawn in joint order can
    // end up buried under a later joint's arrow.
    const broken = [];
    for (const j of world.joints) {
      if (j.broken) { broken.push(j); continue; }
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
      // Force arrow on loaded joints, drawn ON TOP of the bodies. Display
      // stress is the RUN-MAX load ratio (maxPeak / breakForce) — the live
      // load is transient, so gating on it showed nothing. Threshold 0.15.
      // Direction follows the BODY-TO-BODY vector, not the anchor residual
      // (pb - pa), whose direction is arbitrary since the anchors nearly
      // coincide. Colour is the per-substep load direction: cyan tension,
      // crimson/amber compression.
      if (this.showForces) {
        const ds = Math.max(j.stress, Math.min(1, j.maxPeak / Math.max(1, j.breakForce)));
        if (ds > 0.15) {
          const dx = j.b.x - j.a.x, dy = j.b.y - j.a.y, len = Math.hypot(dx, dy) || 1;
          const ux = dx / len, uy = dy / len;
          const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
          const col = j.stepImpulse < 0 ? '#22d3ee' : (ds >= 0.6 ? '#ff4d3d' : '#ff9a3c');
          // Dark under-stroke so the arrow pops off the wood/steel.
          ctx.strokeStyle = 'rgba(28,22,16,0.85)'; ctx.lineWidth = 0.3;
          ctx.beginPath(); ctx.moveTo(mx - ux * 0.8, my - uy * 0.8);
          ctx.lineTo(mx + ux * 0.8, my + uy * 0.8); ctx.stroke();
          ctx.strokeStyle = col; ctx.lineWidth = 0.2;
          ctx.beginPath(); ctx.moveTo(mx - ux * 0.8, my - uy * 0.8);
          ctx.lineTo(mx + ux * 0.8, my + uy * 0.8); ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(mx + ux * 1.05, my + uy * 1.05);
          ctx.lineTo(mx + ux * 0.55 - uy * 0.28, my + uy * 0.55 + ux * 0.28);
          ctx.lineTo(mx + ux * 0.55 + uy * 0.28, my + uy * 0.55 - ux * 0.28);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    // Pass 2 — snapped-joint scars, on top of the arrows. A snapped
    // joint leaves a persistent splinter scar where it broke (the burst
    // particles fade in ~1 s, so without this the cover — captured
    // 1.5 s after the snap — would show nothing).
    for (const j of broken) {
      if (j.breakX === null || j.breakX === undefined) continue;
      ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 0.09;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.6;
        ctx.beginPath(); ctx.moveTo(j.breakX, j.breakY);
        ctx.lineTo(j.breakX + Math.cos(a) * 0.45, j.breakY + Math.sin(a) * 0.45); ctx.stroke();
      }
      ctx.fillStyle = '#ff9a3c';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 1.2;
        ctx.beginPath(); ctx.arc(j.breakX + Math.cos(a) * 0.3, j.breakY + Math.sin(a) * 0.3, 0.09, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Predicted flight path for the currently flying body, dotted. Applies
  // the camera transform itself (it is called after draw() restores the
  // context, so without this the dots land at raw screen pixels and the arc
  // never appears — an early build had no visible arc for this reason).
  drawTrajectory(ctx, body, world, steps = 40) {
    if (!body) return;
    const z = this.camera.zoom;
    ctx.save();
    // The arc uses the EXACT SAME camera transform as draw() — scale then
    // translate by -camera. An earlier build translated by (w/2, h/2) in
    // screen pixels first, shifting the arc +640/+400 px off the boulder.
    ctx.scale(z, z);
    ctx.translate(-this.camera.x, -this.camera.y);
    let x = body.x, y = body.y, vx = body.vx, vy = body.vy;
    const h = 1 / 60;
    ctx.fillStyle = 'rgba(201,106,30,0.9)';
    for (let i = 0; i < steps; i++) {
      vy += world.gravity.y * h; x += vx * h; y += vy * h;
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 0.24, 0, Math.PI * 2); ctx.fill(); }
      if (y >= 0) break; // stop at the ground, not 60 m below it
    }
    ctx.restore();
  }
  drawRings(ctx, dt) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.life) { this.rings.splice(i, 1); continue; }
      const t = r.age / r.life;
      // Bold double shockwave ring: a bright warm white-gold
      // outer ring plus a tighter inner ring, so the blast reads over
      // the green pad glow instead of disappearing into it.
      const rad = 0.5 + t * 9;
      ctx.globalAlpha = (1 - t) * 0.95;
      ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 0.5 * (1 - t) + 0.12;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 0.35 * (1 - t) + 0.08;
      ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0.4, rad - 0.9), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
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
      // Circles, not squares: the old fillRect drew 1–3.5 m squares (up to
      // 84 px) that read as a muddy translucent halo around the blast.
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  drawVignette(ctx) {
    const g = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.45, this.w / 2, this.h / 2, this.h * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(43,33,24,0.22)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
  }
}
