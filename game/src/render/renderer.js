// COUNTERWEIGHT — canvas renderer: golden-hour coastal yard, procedural
// textures, stress-heat tinting, force arrows, arcs, particles (visual only).
import { PALETTE, WORLD } from '../config.js';
const TAU = 6.283;

export class Renderer {
  constructor(canvas, textures) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.textures = textures;
    this.particles = [];
    this.rings = [];
    this.showForces = true;
    this.hideArrowsOnClear = false;
    // Zoom is px/m (24 at 1x); the wheel multiplies it .5x–2.5x.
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
  // Keep a world point centred, clamped to the yard edge.
  follow(cx, cy, bounds) {
    const z = this.camera.zoom;
    this.camera.x = Math.max(bounds.minX, Math.min(bounds.maxX - this.w / z, cx - this.w / z / 2));
    this.camera.y = Math.max(bounds.minY, Math.min(bounds.maxY - this.h / z, cy - this.h / z / 2));
  }
  // Stress colour: emerald rest, amber load, crimson near snap.
  stressColor(stress) {
    if (stress < .45) return PALETTE.stressCool;
    if (stress < .75) return PALETTE.stressWarm;
    return PALETTE.stressHot;
  }
  // Deck sag at world x (canyon only).
  sagAt(x) {
    if (!this.scene || this.scene.id !== 'canyon') return 0;
    return .45 * (this.peakStress || 0) * Math.max(0, 1 - x * x / 121);
  }
  burst(x, y, kind, n, rng) {
    const B = { spark: [7, .12, .28, '#ffd76a', 3], splinter: [3, .12, .28, '#8a5a26', 3], rubble: [5, .3, .25, '#6a5a42', 6], smoke: [1.5, .9, .6, '#b8b0a0', -.4], dust: [3, .12, .28, '#f0b84e', -.4] }[kind];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, sp = 1 + rng() * B[0];
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1 + rng() * .7, age: 0, kind, size: B[1] + rng() * B[2], color: B[3], gravity: B[4], rot: kind === 'rubble' ? rng() * TAU : 0, spin: kind === 'rubble' ? (rng() - .5) * 10 : 0 });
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
    this.scene = scene;
    const shakeX = this.shake > 0 ? (rng() - .5) * this.shake : 0;
    const shakeY = this.shake > 0 ? (rng() - .5) * this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 14);
    ctx.save();
    ctx.translate(shakeX, shakeY);
    this.drawSky(ctx, scene);
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-this.camera.x, -this.camera.y);
    this.drawTerrain(ctx, scene);
    // Blast flash cores: a warm glow disc behind the bodies at each ring,
    for (const r of this.rings) {
      const t = r.age / r.life, rad = (.5 + t * 7) * .75;
      const fg = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, rad);
      fg.addColorStop(0, '#fff0bed9'); fg.addColorStop(1, '#fff0be00');
      ctx.globalAlpha = 1 - t; ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Bodies BEFORE joints: the old order drew the joints first,
    this.drawBodies(ctx, world);
    this.drawJoints(ctx, world);
    this.drawParticles(ctx, dt);
    this.drawRings(ctx, dt);
    ctx.restore();
    ctx.restore();
  }
  drawSky(ctx, scene) {
    // Per-scene sky, so the four panels don't read as copies.
    const sky = scene.sky || {};
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, sky.top || PALETTE.skyTop);
    g.addColorStop(.55, sky.mid || PALETTE.skyMid);
    g.addColorStop(1, sky.bottom || PALETTE.skyBottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    const sun = sky.sun || { x: .82, y: .16, r: 34 };
    const sx = this.w * sun.x, sy = this.h * sun.y;
    ctx.fillStyle = '#fff4c8e6';
    ctx.beginPath(); ctx.arc(sx, sy, sun.r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff4c859';
    ctx.beginPath(); ctx.arc(sx, sy, sun.r * 1.4, 0, TAU); ctx.fill();
    // Cumulus clouds: multi-puff clusters, not thin pill ovals. Centres sit
    // 25-35 px below the HUD bar (cy .14-.24, not .08-.2), so the puffs
    // Rev 9 clouds: one unified path per cloud (all 4 puffs), filled white,
    const CT = { tower: [[.2, .16, 36], [.4, .1, 28], [.85, .28, 30]], trebuchet: [[.12, .24, 32], [.44, .14, 28], [.64, .24, 32]], drop: [[.33, .3, 28], [.88, .28, 30], [.68, .34, 26]] };
    const cl = CT[scene.id] || [[.2, .16, 36], [.44, .14, 28], [.64, .24, 32]];
    for (const [cx, cy, s] of cl) {
      const X = this.w * cx, Y = this.h * cy;
      ctx.beginPath();
      for (const [ox, oy, r] of [[-1, .2, .7], [-.3, -.25, 1], [.45, -.1, .85], [1.05, .25, .6]]) ctx.arc(X + ox * s, Y + oy * s, r * s, 0, TAU);
      ctx.fillStyle = '#fffae6d9'; ctx.fill();
      ctx.save(); ctx.clip();
      const cg = ctx.createLinearGradient(0, Y - s * .5, 0, Y + s * .55);
      cg.addColorStop(0, '#fffae600'); cg.addColorStop(1, '#ffcd828c');
      ctx.fillStyle = cg; ctx.fillRect(X - s * 1.8, Y - s * .5, s * 3.6, s * 1.05);
      ctx.restore();
    }
    // Coastal ridges: tall jagged silhouettes, 30-40% of the frame high.
    // A ridge is a polyline of [x, peak] fractions over a .62h base.
    // PER-TRIAL (Rev 7): the old three identical twin-peak M triangles sat
    // at the exact same screen positions in all 4 shots. Each trial now
    // Rev 9: the ridge base runs to .86h, BELOW the sea band's top in every
    const ridge = (col, pts) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0][0] * this.w, this.h * .86);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        ctx.quadraticCurveTo(a[0] * this.w, a[1] * this.h, (a[0] + b[0]) / 2 * this.w, (a[1] + b[1]) / 2 * this.h);
      }
      ctx.lineTo(pts[pts.length - 1][0] * this.w, this.h * .86); ctx.closePath(); ctx.fill();
      // Sunlit crest rim.
      ctx.strokeStyle = '#ffeec499'; ctx.lineWidth = 3.5; ctx.stroke();
    };
    const RB = [
      [[0, .62], [.05, .48], [.1, .36], [.15, .44], [.2, .38], [.28, .62]],
      [[.62, .62], [.68, .42], [.74, .3], [.8, .38], [.86, .32], [.92, .44], [1, .58]],
      [[.3, .62], [.36, .46], [.42, .36], [.48, .44], [.54, .38], [.62, .62]],
      [[0, .62], [.25, .48], [.5, .44], [.75, .5], [1, .62]],
    ];
    // Per-scene: [x-shift, height-scale, x-width] per ridge, then 3 colours.
    const RT = { canyon: [[0, .9, 1], [0, .9, 1], [0, .9, 1], [0, .7, 1], ['#60422880', '#46301e8c', '#82644659', '#9682644d']], trebuchet: [[.05, .7, 1.15], [-.04, .75, 1.15], [.03, .65, 1.15], ['#78462d73', '', '#966e464d']], tower: [[-.04, .55, .85], [.05, .6, .85], [0, 0, 1], ['#5a6e7d73', '#46586680', '']], drop: [[.03, .8, 1.25], [-.03, .85, 1.25], [-.05, .75, 1.25], ['#6e463780', '', '#8c64504d']] };
    const rt = RT[scene.id] || RT.canyon, cc = rt[rt.length - 1];
    for (const i of [3, 0, 1, 2]) {
      const pts = RB[i];
      if (!cc[i] || rt[i][1] === 0) continue;
      const [dx, hs, xs] = rt[i];
      ridge(cc[i], pts.map(([px, py]) => [Math.min(1, Math.max(0, .5 + (px - .5) * xs + dx)), .62 - (.62 - py) * hs]));
    }
    // Mist rising from the shoreline: the band peaks at .70h, right where
    const mist = ctx.createLinearGradient(0, this.h * .55, 0, this.h * .8);
    mist.addColorStop(0, '#fff6e000'); mist.addColorStop(.6, '#fff6e073'); mist.addColorStop(1, '#fff6e000');
    ctx.fillStyle = mist; ctx.fillRect(0, this.h * .55, this.w, this.h * .25);
    // (No sea band here: drawn in world coords in drawTerrain, anchored
  }
  drawTerrain(ctx, scene) {
    // Horizon sea in WORLD coords anchored to groundY — skipped for the
    const bw = scene.bounds.maxX - scene.bounds.minX;
    if (scene.id !== 'canyon') {
      const seaTop = scene.groundY - 2.2;
      ctx.fillStyle = PALETTE.sea;
      ctx.fillRect(scene.bounds.minX, seaTop, bw, 2.0);
      ctx.strokeStyle = '#fffae680'; ctx.lineWidth = .12;
      for (let i = 0; i < 4; i++) {
        const wx = scene.bounds.minX + ((i + .5) / 4) * bw;
        const wy = seaTop + .5 + (i % 2) * .7;
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + 6, wy); ctx.stroke();
      }
      ctx.fillStyle = PALETTE.seaDeep;
      ctx.fillRect(scene.bounds.minX, scene.groundY - .25, bw, .25);
    }
    // Sand foreground and cliff faces, in world metres.
    ctx.fillStyle = PALETTE.sand;
    if (scene.id === 'canyon') {
      // A REAL open chasm: sand only outside the gap (x ±11). The old
      ctx.fillRect(scene.bounds.minX, scene.groundY, -11 - scene.bounds.minX, 30);
      ctx.fillRect(11, scene.groundY, scene.bounds.maxX - 11, 30);
      const depth = ctx.createLinearGradient(0, 0, 0, 14);
      depth.addColorStop(0, '#7896a04d');
      depth.addColorStop(.6, '#2a5a66');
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
    // Pebbles + grass tufts: deterministic specks so the sand reads as
    // STRICTLY on y=0 (Rev 7): the old specks sat .7-2.9 m below the
    // surface (y+.1) and grass rises UP from the line (y to y-.45).
    for (let x = scene.bounds.minX + 2; x < scene.bounds.maxX - 2; x += 2.9) {
      if (scene.id === 'canyon' && x > -11 && x < 11) continue;
      const h = Math.sin(x * 12.9898) * 43758.5453, u = h - Math.floor(h);
      const y = scene.groundY;
      ctx.fillStyle = '#785f3c8c';
      ctx.beginPath(); ctx.arc(x + u, y + .3, .1, 0, TAU); ctx.fill();
      if (u > .65) {
        ctx.strokeStyle = '#5a823c99'; ctx.lineWidth = .07;
        ctx.beginPath(); ctx.moveTo(x + u, y); ctx.lineTo(x + u - .12, y - .45); ctx.moveTo(x + u, y); ctx.lineTo(x + u + .12, y - .4); ctx.stroke();
      }
    }
    for (const t of scene.terrain || []) {
      ctx.fillStyle = t.color || PALETTE.cliff;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + t.w, t.y);
      ctx.lineTo(t.x + t.w, t.y + t.h); ctx.lineTo(t.x, t.y + t.h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0000001f';
      ctx.fillRect(t.x, t.y, t.w, .35);
      // Cliff strata: darker horizontal bands so rock reads as layered stone.
      ctx.fillStyle = '#5a371e2e';
      for (let sy = t.y + 2; sy < t.y + t.h; sy += 2.5) ctx.fillRect(t.x, sy, t.w, .3);
    }
    // Harbour water: a deep band in the canyon gap.
    if (scene.id === 'canyon') {
      const wt = this.worldTime || 0;
      // Jagged cliff face (solid, both edges irregular).
      const face = (x0, dir, inn) => {
        ctx.beginPath();
        ctx.moveTo(x0 - dir * 1.4, 0);
        for (const [d, o] of [[1.5, .7], [3, .3], [4.5, 1], [6, .5], [7.5, .9], [9, .4], [10, .8]]) ctx.lineTo(x0 + dir * o, d);
        ctx.lineTo(x0 - dir * 1.1, 10);
        for (const [d, o] of inn) ctx.lineTo(x0 - dir * o, d);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#c9a06a59'; ctx.lineWidth = .28; ctx.beginPath(); ctx.moveTo(x0 - dir * 1.1, 10); for (const [d, o] of inn) ctx.lineTo(x0 - dir * o, d); ctx.stroke();
        ctx.strokeStyle = '#3c231466'; ctx.lineWidth = .1;
        for (const d of [2.2, 5.2, 8.2]) { ctx.beginPath(); ctx.moveTo(x0 - dir * 1.4, d); ctx.lineTo(x0 + dir * .6, d); ctx.stroke(); }
      };
      ctx.fillStyle = '#8a6a42';
      face(-11, 1, [[8.5, 2.2], [6.5, 1.6], [4.5, 1.2], [2.5, .9], [.8, .5]]);
      face(11, -1, [[8.5, 1.8], [6.5, 2.1], [4.5, 1.4], [2.5, 1], [.8, .6]]);
      // Earth strata seams.
      ctx.fillStyle = '#5a371e33';
      for (const sy of [7.2, 8.6]) {
        ctx.fillRect(scene.bounds.minX, sy, -11 - scene.bounds.minX, .14);
        ctx.fillRect(11, sy, scene.bounds.maxX - 11, .14);
      }
      ctx.fillStyle = '#3f7d8c';
      ctx.fillRect(-11, 5.5, 22, 3);
      ctx.fillStyle='#e8f4f0a6';for(const fx of[-11,10.8])ctx.fillRect(fx,5.6,.2,2.8);ctx.fillStyle='#202e3230';ctx.fillRect(-11,5.5,22,1);
      ctx.strokeStyle = '#fffae68c'; ctx.lineWidth = .08;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        for (let x = -11; x <= 11; x += 1) {
          const y = 6 + i * .7 + Math.sin(x * .9 + wt * 2 + i * 1.7) * .07;
          if (x === -11) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Soft inverted bridge reflection: dark wavy streaks on the water
      ctx.strokeStyle = '#2b211859'; ctx.lineWidth = .3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        for (let x = -11; x <= 11; x += 1) {
          const y = 6.4 + i * .8 + Math.sin(x * .7 + wt * 1.5 + i * 2.1) * .12;
          if (x === -11) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Faint diagonal sunbeam slanting into the chasm, over the water.
      ctx.fillStyle = '#fff0be1a';
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-3, 0); ctx.lineTo(3, 10); ctx.lineTo(-1, 10); ctx.closePath(); ctx.fill();
      // Pier markers: 0 m left abutment, 22 m Far Pad — dark
      // plaques on the cliff tops. (The old "20 m / 16 m / 20 m" labels
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [mx, label] of [[-13, '0 m'], [13, '22 m']]) {
        ctx.fillStyle = '#1c1610d9';
        ctx.fillRect(mx - 1.2, -1.5, 2.4, 1.0);
        ctx.fillStyle = '#ffd98a'; ctx.font = 'bold .7px system-ui, sans-serif';
        ctx.fillText(label, mx, -1.0);
      }
      ctx.textBaseline = 'alphabetic';
      // Stone abutment seats: stepped chiseled grey-brown masonry pier
      // caps directly under the 0 m and 22 m ends of the span, so the
      // on the cliff tops. Three steps, each 1 m tall, stepping back
      for (const dir of [-1, 1]) {
        const x0 = dir * 11;
        ctx.fillStyle = '#7c7264';
        ctx.fillRect(dir < 0 ? x0 - 2.2 : x0, 0, 2.2, 1.0);
        ctx.fillRect(dir < 0 ? x0 - 1.6 : x0, 1.0, 1.6, 1.0);
        ctx.fillRect(dir < 0 ? x0 - 1.0 : x0, 2.0, 1.0, 1.0);
        ctx.fillStyle = '#3b3228';
        ctx.fillRect(dir < 0 ? x0 - 2.2 : x0, .9, 2.2, .12);
        ctx.fillRect(dir < 0 ? x0 - 1.6 : x0, 1.9, 1.6, .12);
        ctx.fillStyle = '#8a7f6d';
        ctx.fillRect(dir < 0 ? x0 - 2.2 : x0, 0, 2.2, .12);
      }
      // Rocky cracks along the upper cutaway lip.
      ctx.strokeStyle = '#3c231473'; ctx.lineWidth = .09;
      for (const [a, b] of [[-11.9, .1], [-11.3, .3], [11.9, .1], [11.3, .3]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a + (a < 0 ? .3 : -.3), b + .8); ctx.stroke(); }
    }
    this.drawScenery(ctx, scene);
    for (const p of scene.pads || []) {
      if (p.armed) {
        // Illuminated pad: a pulsing green glow once the goal is hit.
        const glow = ctx.createRadialGradient(p.x, p.y, .2, p.x, p.y, p.w * .9);
        glow.addColorStop(0, '#2fae6e8c'); glow.addColorStop(1, '#2fae6e00');
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - p.w, p.y - 2, p.w * 2, 4);
      }
      ctx.fillStyle = p.armed ? '#2fae6e' : '#c96a1e';
      ctx.fillRect(p.x - p.w / 2, p.y - .2, p.w, .4);
      // The label lives INSIDE a concrete plinth below the pad surface
      // (y≈+.7), not floating above it: the old label at y-.7 was
      ctx.fillStyle = '#9a8a72';
      ctx.fillRect(p.x - p.w / 2, p.y + .4, p.w, 1.0);
      ctx.fillStyle = '#0000002e';
      ctx.fillRect(p.x - p.w / 2, p.y + .4, p.w, .12);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = 'bold .55px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.label || 'PAD', p.x, p.y + .95);
    }
    if (scene.goalLine) {
      ctx.strokeStyle = '#c96a1ee6'; ctx.lineWidth = .12; ctx.setLineDash([1, .6]);
      ctx.beginPath(); ctx.moveTo(scene.goalLine.x, scene.goalLine.y0); ctx.lineTo(scene.goalLine.x, scene.goalLine.y1); ctx.stroke();
      ctx.setLineDash([]);
      // Bold dark marker pill: the old plain orange "30 m" text
      // vanished at thumbnail size. Same dark pill as the 0 m / 22 m
      // pier markers, sized to read at zoom 9.
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 1.0px system-ui, sans-serif';
      const gw = ctx.measureText(scene.goalLine.label).width + 1.2;
      const gy = scene.goalLine.y0 - 1.4;
      ctx.fillStyle = '#1c1610e6';
      ctx.beginPath();
      ctx.roundRect(scene.goalLine.x - gw / 2, gy - .7, gw, 1.4, .35);
      ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(scene.goalLine.label, scene.goalLine.x, gy);
      ctx.textBaseline = 'alphabetic';
    }
  }
  // Yard scenery from scene.scenery: lattice gantry cranes, a lighthouse,
  drawScenery(ctx, scene) {
    for (const s of scene.scenery || []) {
      if (s.type === 'crane') this.drawCrane(ctx, s.x, 0, s.h || 20);
      else if (s.type === 'lighthouse') this.drawLighthouse(ctx, s.x, 0);
      else if (s.type === 'windvane') this.drawWindvane(ctx, s.x, s.y || 0);
      else if (s.type === 'arch') this.drawArch(ctx, s.x, 0);
      else if (s.type === 'seawall') this.drawSeawall(ctx, scene);
      else if (s.type === 'berm') this.drawBerm(ctx, s.x, 0);
    }
  }
  // A lattice gantry crane: two A-legs with X-bracing, a top beam and a jib
  drawCrane(ctx, x, groundY, h) {
    ctx.save();
    ctx.strokeStyle = '#2b2118bf'; ctx.fillStyle = '#2b2118bf';
    ctx.lineWidth = .28;
    const legL = x - 2.2, legR = x + 2.2, top = groundY - h;
    // Legs.
    ctx.beginPath(); ctx.moveTo(legL, groundY); ctx.lineTo(x - 1.1, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(legR, groundY); ctx.lineTo(x + 1.1, top); ctx.stroke();
    // X-bracing between the legs.
    ctx.lineWidth = .14;
    const steps = Math.max(2, Math.floor(h / 4));
    for (let i = 0; i < steps; i++) {
      const y0 = groundY - (i * h) / steps, y1 = groundY - ((i + 1) * h) / steps;
      const xa0 = legL + ((x - 1.1 - legL) * i) / steps, xa1 = legL + ((x - 1.1 - legL) * (i + 1)) / steps;
      const xb0 = legR + ((x + 1.1 - legR) * i) / steps, xb1 = legR + ((x + 1.1 - legR) * (i + 1)) / steps;
      ctx.beginPath(); ctx.moveTo(xa0, y0); ctx.lineTo(xb1, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xb0, y0); ctx.lineTo(xa1, y1); ctx.stroke();
    }
    // Top beam and jib.
    ctx.lineWidth = .32;
    ctx.beginPath(); ctx.moveTo(x - 3.4, top); ctx.lineTo(x + 5.2, top); ctx.stroke();
    // Hook line and block.
    ctx.lineWidth = .1;
    ctx.beginPath(); ctx.moveTo(x + 4.2, top); ctx.lineTo(x + 4.2, top + 3.2); ctx.stroke();
    ctx.fillRect(x + 3.9, top + 3.2, .6, .5);
    // Cab.
    ctx.fillRect(x - 1.6, top - 1.1, 1.6, 1.1);
    ctx.restore();
  }
  drawLighthouse(ctx, x, groundY) {
    ctx.save();
    const lg = ctx.createLinearGradient(x - 1.3, 0, x + 1.3, 0);
    lg.addColorStop(0, '#c6bca8e6'); lg.addColorStop(1, '#fff6dcf2');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x - 1.3, groundY); ctx.lineTo(x - .7, groundY - 9);
    ctx.lineTo(x + .7, groundY - 9); ctx.lineTo(x + 1.3, groundY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a7a62'; ctx.fillRect(x - 1.6, groundY - .55, 3.2, .55);
    ctx.fillStyle = '#b23a2cd9';
    ctx.fillRect(x - 1.15, groundY - 2.5, 2.3, 1.1);
    ctx.fillRect(x - .95, groundY - 6.5, 1.9, 1.1);
    ctx.fillStyle = '#2b2118d9';
    ctx.fillRect(x - .9, groundY - 10.2, 1.8, 1.2);
    // Glowing lantern: a warm halo around the lamp, a railing outline
    const halo = ctx.createRadialGradient(x, groundY - 9.6, .2, x, groundY - 9.6, 2.4);
    halo.addColorStop(0, '#fff0aacc'); halo.addColorStop(1, '#fff0aa00');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, groundY - 9.6, 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff0aaf2';
    ctx.beginPath(); ctx.arc(x, groundY - 9.6, .55, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2b2118e6'; ctx.lineWidth = .09;
    ctx.strokeRect(x - 1.05, groundY - 10.35, 2.1, 1.45);
    ctx.fillStyle = '#fff0aa99'; ctx.fillRect(x - .35, groundY - 10.2, .12, 1.2); ctx.fillRect(x + .23, groundY - 10.2, .12, 1.2);
    ctx.fillStyle = '#2b2118d9';
    ctx.beginPath(); ctx.arc(x, groundY - 10.35, 1.05, Math.PI, 0); ctx.closePath(); ctx.fill();
    // Light beam: a soft radial cone, bright at the lamp and fading out.
    const cone = ctx.createRadialGradient(x, groundY - 9.6, 0, x, groundY - 9.6, 14);
    cone.addColorStop(0, '#fff0aa52'); cone.addColorStop(1, '#fff0aa00');
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(x, groundY - 9.6); ctx.lineTo(x + 14, groundY - 12.5); ctx.lineTo(x + 14, groundY - 6.5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawWindvane(ctx, x, groundY) {
    ctx.save();
    ctx.strokeStyle = '#2b2118cc'; ctx.lineWidth = .14;
    ctx.beginPath(); ctx.moveTo(x, groundY); ctx.lineTo(x, groundY - 4.5); ctx.stroke();
    ctx.fillStyle = '#2b2118cc';
    ctx.beginPath(); ctx.moveTo(x - 1.1, groundY - 4.5); ctx.lineTo(x + 1.1, groundY - 4.5); ctx.lineTo(x, groundY - 3.9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x, groundY - 4.5, .18, 0, TAU); ctx.fill();
    ctx.restore();
  }
  drawArch(ctx, x, groundY) {
    ctx.save();
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(x - 3.2, groundY - 5.5, .7, 5.5);
    ctx.fillRect(x + 2.5, groundY - 5.5, .7, 5.5);
    ctx.fillStyle = '#c96a1e';
    ctx.fillRect(x - 3.2, groundY - 6.2, 6.4, .7);
    ctx.fillStyle = '#fff6e0'; ctx.font = 'bold .55px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, groundY - 6.5);
    ctx.restore();
  }
  drawSeawall(ctx, scene) {
    ctx.save();
    ctx.fillStyle = '#9a8a72';
    const y0 = scene.groundY;
    ctx.fillRect(scene.bounds.minX, y0, scene.bounds.maxX - scene.bounds.minX, 1.1);
    ctx.fillStyle = '#0000002e';
    for (let x = scene.bounds.minX; x < scene.bounds.maxX; x += 2.4) ctx.fillRect(x, y0, .18, 1.1);
    ctx.fillStyle = '#c9b896';
    ctx.fillRect(scene.bounds.minX, y0 - .18, scene.bounds.maxX - scene.bounds.minX, .18);
    ctx.restore();
  }
  drawBerm(ctx, x, groundY) {
    ctx.save();
    ctx.fillStyle = '#a87f4e';
    ctx.beginPath(); ctx.moveTo(x - 4, groundY); ctx.quadraticCurveTo(x, groundY - 2.6, x + 4, groundY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#00000026';
    ctx.beginPath(); ctx.moveTo(x - 3, groundY); ctx.quadraticCurveTo(x, groundY - 1.8, x + 3, groundY); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawBodies(ctx, world) {
    const hz = world.bodies.find((b) => b.userData.role === 'hauler');
    const hx = hz ? hz.x : 0;
    for (const b of world.bodies) {
      if (b.part === 'terrain') continue;
      ctx.save();
      // Hauler/wheels ride the sagged deck.
      const sy = (b.userData.role === 'hauler' || b.userData.role === 'haulerWheel' || (this.scene && this.scene.id === 'canyon' && Math.abs(Math.abs(b.angle) - 1.5708) < .15)) ? this.sagAt(b.x) : 0;
      ctx.translate(b.x, b.y + sy);
      ctx.rotate(b.angle);
      // Drop shadow: a soft offset ellipse under the body.
      ctx.fillStyle = '#2b21182e';
      ctx.beginPath(); ctx.ellipse(.25, .35, (b.kind === 'box' ? b.w : b.r * 2) * .55, .22, 0, 0, TAU); ctx.fill();
      const tex = this.textures[b.material] || this.textures.wood;
      let bp = null;
      let sagged = false;
      // on its own bent outline, so the rim pass skips it (one stroke)
      if (b.userData.role === 'hauler') {
        // An industrial flatbed truck, drawn in the chassis body's local
        // frame (wheels at local (±1.8, +.8)): steel flatbed spanning
        // body stays 1.6×1.6 — only the drawing is wider.
        ctx.fillStyle = '#3a444e';
        ctx.fillRect(-2.3, .05, 4.6, .5);
        ctx.fillStyle = '#5d6874';
        ctx.fillRect(-2.3, .05, 4.6, .12);
        ctx.strokeStyle = '#2b2118b3'; ctx.lineWidth = .06;
        ctx.strokeRect(-2.3, .05, 4.6, .5);
        // Axle struts: chassis down to each wheel centre.
        ctx.strokeStyle = '#2b2118'; ctx.lineWidth = .16;
        for (const wx of [-1.8, 1.8]) {
          ctx.beginPath(); ctx.moveTo(wx, .3); ctx.lineTo(wx, .8); ctx.stroke();
        }
        // Cargo crate on the bed (rear), timber with cross-bracing.
        ctx.fillStyle = '#a8763e';
        ctx.fillRect(-2.1, -.75, 1.6, .8);
        ctx.strokeStyle = '#2b2118b3'; ctx.lineWidth = .06;
        ctx.strokeRect(-2.1, -.75, 1.6, .8);
        ctx.beginPath(); ctx.moveTo(-2.1, -.75); ctx.lineTo(-.5, .05);
        ctx.moveTo(-.5, -.75); ctx.lineTo(-2.1, .05); ctx.stroke();
        // Driver cab (front), steel blue with a windshield.
        ctx.fillStyle = '#3a5a7a';
        ctx.fillRect(.7, -.75, 1.4, .8);
        ctx.strokeStyle = '#2b2118b3'; ctx.lineWidth = .06;
        ctx.strokeRect(.7, -.75, 1.4, .8);
        ctx.fillStyle = '#bfe3f0';
        ctx.fillRect(1.35, -.65, .55, .45);
        // Headlight.
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath(); ctx.arc(2.22, -.25, .1, 0, TAU); ctx.fill();
      } else if (b.kind === 'box') {
        // Hopper up .7 m: bottom clears the sea band.
        if (b.userData.role === 'counterweight') ctx.translate(0, -.7);
        // Rev 9: one smooth global sag parabola, not per-beam dips.
        const w2 = b.w / 2, h2 = b.h / 2;
        let sagL = 0, sagC = 0, sagR = 0;
        if (this.scene && this.scene.id === 'canyon' && Math.abs(b.angle) < .15) {
          sagL = this.sagAt(b.x - w2); sagC = this.sagAt(b.x); sagR = this.sagAt(b.x + w2);
        }
        sagged = sagC > .05;
        const cy = 2 * sagC - (sagL + sagR) / 2;
        bp = new Path2D();
        bp.moveTo(-w2, -h2 + sagL); bp.quadraticCurveTo(0, -h2 + cy, w2, -h2 + sagR);
        bp.lineTo(w2, h2 + sagR); bp.quadraticCurveTo(0, h2 + cy, -w2, h2 + sagL); bp.closePath();
        ctx.fillStyle = ctx.createPattern(tex, 'repeat'); ctx.fill(bp);
        ctx.strokeStyle = '#2b2118a6'; ctx.lineWidth = .06; ctx.stroke(bp);
        if (sagged && b.part === 'girder') {
          // Heat hierarchy, by distance from the hauler: crimson ONLY on
          // every sagged beam crimson with the run's 97% peak.)
          const d = Math.abs(b.x - hx);
          const col = d <= 2.2 ? '#d43d2a' : d <= 6.5 ? '#ff9a3c' : null;
          if (col) { ctx.strokeStyle = col; ctx.lineWidth = .12; ctx.stroke(bp); }
        }
        if (b.userData.role === 'counterweight') {
          // Iron-bound timber hopper: timber fill, iron bands, side rails,
          ctx.fillStyle = ctx.createPattern(this.textures.wood, 'repeat'); ctx.fill(bp);
          ctx.strokeStyle = '#2b211859'; ctx.lineWidth = .06;
          for (const px of [-w2 / 2, 0, w2 / 2]) { ctx.beginPath(); ctx.moveTo(px, -h2); ctx.lineTo(px, h2); ctx.stroke(); }
          ctx.fillStyle = '#4b4b55';
          for (const by of [-h2 + .3, -.07, h2 - .44]) ctx.fillRect(-w2, by, b.w, .14);
          ctx.fillRect(-w2 - .14, -h2, .14, b.h); ctx.fillRect(w2, -h2, .14, b.h);
          ctx.fillStyle = '#c9b896';
          for (const by of [-h2 + .37, 0, h2 - .37]) { ctx.fillRect(-w2 - .04, by - .04, .09, .09); ctx.fillRect(w2 - .05, by - .04, .09, .09); }
          ctx.fillStyle = '#8a8a92';
          for (let i = -1; i < 2; i++) ctx.fillRect(i * .55 - .25, -h2 - .52, .5, .3);
          ctx.fillStyle = '#b9b9c2'; ctx.fillRect(-.8, -h2 - .52, 1.6, .05); ctx.fillStyle = '#5a5a62'; ctx.fillRect(-.8, -h2 - .26, 1.6, .06);
          ctx.fillStyle = '#3a2c1a'; ctx.fillRect(-.5, -h2 - .22, 1.0, .28);
        } else if (b.userData.role === 'target') {
          // Pale limestone turret: light fill + a mortar course, so the
          ctx.fillStyle = '#e8dcc0e0'; ctx.fill(bp);
          // Rev 9: the narrow merlon cap blocks read darker, so the
          if (b.w < 1) { ctx.fillStyle = '#8c7650d9'; ctx.fill(bp); }
          ctx.fillStyle = '#78644699'; ctx.fillRect(-w2, -.07, b.w, .07);
          ctx.fillStyle = '#fffae6e6'; ctx.fillRect(-w2, -h2, b.w, .08);
          ctx.fillStyle = '#78644680'; ctx.fillRect(-w2, -h2, .18, b.h); ctx.fillRect(w2 - .18, -h2, .18, b.h);
        } else if (b.userData.role === 'siege') {
          // Oak timber frame: wood top + posts, dark X-brace, iron bolts.
          ctx.fillStyle = ctx.createPattern(this.textures.wood, 'repeat'); ctx.fill(bp);
          for (const px of [-2.2, 1.8]) ctx.fillRect(px, 0, .4, 4.2);
          ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = .14;
          ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(2, 4.2); ctx.moveTo(2, 0); ctx.lineTo(-2, 4.2); ctx.stroke();
          ctx.fillStyle = '#3a3a44';
          for (const [gx, gy] of [[-2, 0], [2, 0], [-2, 4.2], [2, 4.2]]) ctx.fillRect(gx - .25, gy - .25, .5, .5);
        }
      } else {
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.clip();
        ctx.drawImage(tex, -b.r, -b.r, b.r * 2, b.r * 2);
        ctx.restore();
        ctx.strokeStyle = '#2b2118a6'; ctx.lineWidth = .06;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.stroke();
        // Spokes so rotation reads on wheels.
        if (b.part === 'wheel') {
          ctx.strokeStyle = '#2b21188c'; ctx.lineWidth = .09;
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * b.r * .85, Math.sin(a) * b.r * .85); ctx.stroke();
          }
          ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(0, 0, b.r * .16, 0, TAU); ctx.fill();
        }
        // The boulder: chiseled granite — dark facet lines across the
        if (b.userData.role === 'boulder') {
          ctx.strokeStyle = '#2b21188c'; ctx.lineWidth = .08;
          for (const [x1, y1, x2, y2] of [[-.5, -.6, .2, .1], [.5, -.4, -.1, .5], [-.6, .3, .4, .6]]) {
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          }
          ctx.strokeStyle = '#14100ccc'; ctx.lineWidth = .12;
          ctx.beginPath(); ctx.arc(0, 0, b.r - .04, 0, TAU); ctx.stroke();
          // Sunlit rim, screen top-right.
          ctx.strokeStyle = '#ffe9b0cc'; ctx.lineWidth = .1; const sa = -.785 - b.angle; ctx.beginPath(); ctx.arc(0, 0, b.r - .08, sa - .7, sa + .7); ctx.stroke();
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > 3) {
            // Rotate the world velocity into this body's local frame (the
            const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
            const lvx = b.vx * c - b.vy * s, lvy = b.vx * s + b.vy * c;
            const ux = lvx / sp, uy = lvy / sp;
            ctx.strokeStyle = '#fff6e0b3'; ctx.lineWidth = .09;
            for (let i = 0; i < 3; i++) {
              const off = (i - 1) * .45;
              const px = -ux * (b.r + .3) - uy * off, py = -uy * (b.r + .3) + ux * off;
              ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - ux * .9, py - uy * .9); ctx.stroke();
            }
          }
        }
      }
      // Stress-heat rim: the hotter the joint load, the stronger the glow.
      // A body from a snapped joint stays "hot" (userData.heat = 1), so a
      const s = Math.max(b.stress, b.userData.heat || 0);
      // No stress rim on the throwing arm: its emerald outline stuck up
      if (s >= .45 && !sagged && b.userData.role !== 'rig' && b.userData.role !== 'arm') {
        ctx.strokeStyle = this.stressColor(s);
        ctx.globalAlpha = .45 + s * .55;
        ctx.lineWidth = .18;
        if (b.kind === 'box') ctx.stroke(bp);
        else { ctx.beginPath(); ctx.arc(0, 0, b.r + .05, 0, TAU); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      // Hot fill: a body at >= .75 glows crimson from within, so the
      if (s >= .75) {
        ctx.globalAlpha = .28;
        ctx.fillStyle = '#d43d2a';
        if (b.kind === 'box') ctx.fill(bp);
        else { ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      // Crown block: unmistakable — a crimson rim and a gold star, so the
      if (b.userData.role === 'crown') {
        ctx.strokeStyle = '#b23a2c'; ctx.lineWidth = .16;
        ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 1px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, .05);
        ctx.textBaseline = 'alphabetic';
      }
      // Thruster nozzle flame: flicker from world time, so renders stay deterministic.
      if (b.part === 'thruster' && b.userData.firing) {
        const flick = .9 + .3 * Math.abs(Math.sin(world.time * 40 + b.id));
        ctx.fillStyle = '#ffbe50e6';
        ctx.beginPath(); ctx.moveTo(-.3, .5); ctx.lineTo(.3, .5); ctx.lineTo(0, .5 + flick); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }
  drawJoints(ctx, world) {
    // Two passes: every intact joint first (bolts + force arrows), then
    const broken = [];
    for (const j of world.joints) {
      if (j.broken) { broken.push(j); continue; }
      // Sag joint anchors with the deck.
      let pa = j.a.worldPoint(j.ax, j.ay), pb = j.b.worldPoint(j.bx, j.by);
      if (this.scene && this.scene.id === 'canyon') {
        pa = { x: pa.x, y: pa.y + this.sagAt(pa.x) };
        pb = { x: pb.x, y: pb.y + this.sagAt(pb.x) };
      }
      if (j.type === 'cable') {
        // Rope sags when slack: draw a shallow catenary.
        const midX = (pa.x + pb.x) / 2, midY = (pa.y + pb.y) / 2;
        const slack = Math.max(0, j.restLength - Math.hypot(pb.x - pa.x, pb.y - pa.y));
        ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = .09;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo(midX, midY + slack * .4, pb.x, pb.y); ctx.stroke();
        continue;
      }
      if (j.type === 'spring') {
        // Zig-zag coil between the anchors.
        const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len, coils = 5;
        ctx.strokeStyle = '#2c5a68'; ctx.lineWidth = .09;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y);
        for (let i = 1; i < coils; i++) {
          const t = i / coils, off = i % 2 === 0 ? .22 : -.22;
          ctx.lineTo(pa.x + dx * t + nx * off, pa.y + dy * t + ny * off);
        }
        ctx.lineTo(pb.x, pb.y); ctx.stroke();
        continue;
      }
      // Pin / weld: a bolt dot, plus a tension arrow when loaded.
      ctx.fillStyle = '#2b2118';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8c268';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .06, 0, TAU); ctx.fill();
      // Force arrow on loaded joints, drawn ON TOP of the bodies. Display
      // .15. Direction follows the BODY-TO-BODY vector. Colour is the
      // Rev 9: no arrows on the throwing arm's joints — the tiny cyan pivot
      if (this.showForces && !this.hideArrowsOnClear && j.a.userData.role !== 'arm' && j.b.userData.role !== 'arm') {
        const ds = Math.max(j.stress, Math.min(1, j.maxPeak / Math.max(1, j.breakForce)));
        if (ds > .15) {
          const dx = j.b.x - j.a.x, dy = j.b.y - j.a.y, len = Math.hypot(dx, dy) || 1;
          const ux = dx / len, uy = dy / len;
          let mx, my, half;
          if (len <= 6) {
            mx = (j.a.x + j.b.x) / 2; my = (j.a.y + j.b.y) / 2 + this.sagAt(mx);
            half = Math.min(.5, Math.max(.2, len / 2 - .25));
          } else {
            mx = (pa.x + pb.x) / 2; my = (pa.y + pb.y) / 2;
            half = .4;
          }
          const col = j.stepImpulse < 0 ? '#22d3ee' : (ds >= .6 ? '#ff4d3d' : '#ff9a3c');
          // Dark under-stroke so the arrow pops off the wood/steel.
          ctx.strokeStyle = '#1c1610d9'; ctx.lineWidth = .3;
          ctx.beginPath(); ctx.moveTo(mx - ux * half, my - uy * half);
          ctx.lineTo(mx + ux * half, my + uy * half); ctx.stroke();
          ctx.strokeStyle = col; ctx.lineWidth = .2;
          ctx.beginPath(); ctx.moveTo(mx - ux * half, my - uy * half);
          ctx.lineTo(mx + ux * half, my + uy * half); ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(mx + ux * (half + .25), my + uy * (half + .25));
          ctx.lineTo(mx + ux * (half - .25) - uy * .28, my + uy * (half - .25) + ux * .28);
          ctx.lineTo(mx + ux * (half - .25) + uy * .28, my + uy * (half - .25) - ux * .28);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    // Pass 2 — snapped-joint scars, on top of the arrows. A snapped
    // particles fade in ~1 s, so without this the cover — captured
    // 1.5 s after the snap — would show nothing).
    for (const j of broken) {
      if (j.breakX === null || j.breakX === undefined) continue;
      // Bold scar: spokes + embers, reads as a fracture at thumbnail.
      const by = j.breakY + this.sagAt(j.breakX);
      ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = .11;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + .6;
        ctx.beginPath(); ctx.moveTo(j.breakX, by);
        ctx.lineTo(j.breakX + Math.cos(a) * .7, by + Math.sin(a) * .7); ctx.stroke();
      }
      ctx.fillStyle = '#ff9a3c';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 1.2;
        ctx.beginPath(); ctx.arc(j.breakX + Math.cos(a) * .42, by + Math.sin(a) * .42, .14, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(j.breakX, by, .22, 0, TAU); ctx.fill();
    }
  }
  // The boulder's ACTUAL flight path: a fading dotted trail, so the launch
  drawTrail(ctx, pts, reb, tip) {
    if (!pts || pts.length < 2) return;
    const z = this.camera.zoom;
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-this.camera.x, -this.camera.y);
    const n = pts.length;
    ctx.fillStyle = '#c96a1e';
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = .25 + (i / n) * .65;
      ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], .22, 0, TAU); ctx.fill();
    }
    if (reb) { ctx.globalAlpha = 1; ctx.fillStyle = '#ffd76a'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = .05; for (const p of reb) { ctx.beginPath(); ctx.arc(p[0], p[1], .18, 0, TAU); ctx.fill(); ctx.stroke(); } }
    const L = pts[n - 1];
    ctx.globalAlpha = 1; ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(L[0], L[1], .22, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = .13; ctx.beginPath(); ctx.moveTo(L[0] - .6, L[1]); ctx.lineTo(L[0] + .6, L[1]); ctx.moveTo(L[0], L[1] - .6); ctx.lineTo(L[0], L[1] + .6); ctx.stroke();
    if (tip) { ctx.globalAlpha = .9; ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = .12; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo(tip[0] + 1.2, tip[1] + 2.4, tip[0] + 2.6, tip[1] + 2.2); ctx.stroke(); }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  drawRings(ctx, dt) {
    // Clip rings at the ground line (y=0): a blast ring must never sink
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.camera.x, this.camera.y, this.w / this.camera.zoom, -this.camera.y);
    ctx.clip();
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.life) { this.rings.splice(i, 1); continue; }
      const t = r.age / r.life;
      // Bold double shockwave ring: a bright warm white-gold
      const rad = .5 + t * 7;
      ctx.globalAlpha = (1 - t) * .95;
      ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = .5 * (1 - t) + .12;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = .35 * (1 - t) + .08;
      ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(.4, rad - .9), 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  drawParticles(ctx, dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) { this.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      // Rev 9: only angular stone chips rest on the ground. Sparks, dust,
      // is 10 m down (burst debris falls into the chasm); a particle
      // already below the deck line (y>.3) falls to the chasm floor.
      const inGap = this.scene && this.scene.id === 'canyon' && p.x > -11 && p.x < 11;
      const gy = inGap && p.y > .3 ? 10 : 0;
      if (p.y > gy - p.size / 2) {
        if (p.kind === 'rubble') { p.y = gy - p.size / 2; if (p.vy > 0) p.vy = 0; }
        else { this.particles.splice(i, 1); continue; }
      }
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      // Circles, not squares: the old fillRect drew 1–3.5 m squares (up to
      // 84 px) that read as a muddy translucent halo around the blast.
      if (p.kind === 'rubble') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot || 0) + p.age * (p.spin || 0));
        const s = p.size / 2;
        ctx.beginPath();
        ctx.moveTo(-s, -s * .6); ctx.lineTo(s * .7, -s); ctx.lineTo(s, s * .5); ctx.lineTo(-s * .4, s);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'streak') {
        // Sharp impact line: a short stroke along the velocity, for the
        ctx.strokeStyle = p.color; ctx.lineWidth = .14;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .07, p.y - p.vy * .07); ctx.stroke();
      } else if (p.kind === 'smoke') {
        // Soft smoke puff.
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size / 2);
        g.addColorStop(0, '#ffeec8d9'); g.addColorStop(1, '#ffeec800');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, TAU); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
