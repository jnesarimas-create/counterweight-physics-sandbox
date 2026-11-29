// COUNTERWEIGHT — the game itself. Owns the world, the trial scene, the
// blueprint editor, the renderer, the synth and the HUD; runs a fixed-step
// loop (60 Hz, 8 solver substeps) so a run replays exactly from its seed.
// Modes: build (place parts, pin joints) and run (simulate, measure the goal).
// The failure heatmap records peak stress and break points, so resetting to
// the blueprint shows what failed and where.
import { WORLD, GRAVITIES, PARTS, SEEDS } from './config.js';
import { Rng } from './rng.js';
import { World, resetIds } from './physics/solver.js';
import { makeJoint, detonate } from './physics/joints.js';
import { buildWorldBodies, getScene } from './sim/challenges.js';
import { buildTextures } from './render/textures.js';
import { Renderer } from './render/renderer.js';
import { Synth } from './audio/synth.js';
import { Editor } from './editor/blueprint.js';
import { Hud } from './ui/hud.js';
import { Controls } from './input/controls.js';
import { setupShot } from './shots.js';

export class Game {
  constructor(canvas, hudRoot) {
    this.canvas = canvas;
    this.textures = buildTextures();
    this.renderer = new Renderer(canvas, this.textures);
    this.synth = new Synth();
    this.rng = new Rng(SEEDS.sandbox);
    this.mode = 'build';
    this.paused = false;
    this.timeScale = 1;
    this.showForces = true;
    this.runTime = 0;
    this.gravityKey = 'earth';
    this.brokenJoints = 0;
    this.totalJoints = 0;
    this.crateMaxStress = 0;
    this.heatmap = { stress: new Map(), breaks: [] };
    this.banner = null;
    this.bannerWin = false;
    this.lastGoal = null;
    this.slingJoint = null;
    this.flightBody = null;
    this.flightTrail = null;
    this.flightRebound = null; this.slingTip = null;
    this.editor = new Editor(this);
    this.hud = new Hud(this, hudRoot);
    this.controls = new Controls(this, canvas);
    this.partKeys = Object.keys(PARTS);
    this.accumulator = 0;
    this.lastT = 0;
    this.loadTrial('canyon', { quiet: true });
    this.resize();
    window.addEventListener('resize', () => this.resize());
    const params = new URLSearchParams(window.location.search);
    this.shotMode = setupShot(this, params);
    requestAnimationFrame((t) => this.loop(t));
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.resize(w, h, Math.min(2, window.devicePixelRatio || 1));
  }
  loadTrial(id, opts = {}) {
    this.scene = getScene(id);
    this.trialId = id;
    this.rng = new Rng(this.scene.seed);
    this.mode = 'build';
    this.paused = false;
    this.runTime = 0;
    this.banner = null;
    this.lastGoal = null;
    this.heatmap = { stress: new Map(), breaks: [] };
    this.editor = new Editor(this);
    this.world = new World(GRAVITIES[this.gravityKey].g);
    this.rebuildWorld();
    this.renderer.camera.zoom = 1;
    this.renderer.follow(this.scene.spawn.x, this.scene.spawn.y, this.scene.bounds);
    if (!opts.quiet) this.hud.refresh();
  }
  // Rebuild the live world from the scene and the editor's build list.
  rebuildWorld() {
    resetIds();
    const bodies = buildWorldBodies(this.scene, this.editor.parts);
    this.playerBodyOffset = this.scene.terrain.length + this.scene.props.length;
    this.world = new World(GRAVITIES[this.gravityKey].g);
    this.world.time = 0;
    for (const b of bodies) this.world.addBody(b);
    // The trial's own joints (props) come first.
    for (const j of this.scene.propJoints || []) {
      const joint = makeJoint(j.type, this.world.bodies[j.a], this.world.bodies[j.b], j.ax, j.ay, j.opts || {});
      this.world.addJoint(joint);
    }
    // The player's joints, with break force from the joined parts.
    for (const j of this.editor.joints) {
      const a = this.world.bodies[j.a], b = this.world.bodies[j.b];
      if (!a || !b) continue;
      const opts = { ...(j.opts || {}) };
      if (opts.breakForce === undefined) {
        const pa = a.part ? PARTS[a.part] : null, pb = b.part ? PARTS[b.part] : null;
        const girder = (pa && pa.material === 'steel') || (pb && pb.material === 'steel');
        opts.breakForce = girder ? 3200 : 1600;
      }
      const joint = makeJoint(j.type, a, b, j.ax, j.ay, opts);
      if (j.type === 'weld') joint.weldAngle = b.angle - a.angle;
      this.world.addJoint(joint);
    }
    this.totalJoints = this.world.joints.length;
    this.brokenJoints = 0;
    this.slingJoint = this.world.joints.find((j) => j.sling) || null;
  }
  selectPart(key) { this.editor.selectedPart = key; this.hud.refresh(); }
  toggleJointMode() {
    this.editor.jointMode = this.editor.jointMode === 'pin' ? 'weld' : 'pin';
    this.hud.refresh();
  }
  cycleGravity() {
    const keys = Object.keys(GRAVITIES);
    this.gravityKey = keys[(keys.indexOf(this.gravityKey) + 1) % keys.length];
    this.world.gravity.y = GRAVITIES[this.gravityKey].g;
    this.hud.refresh();
  }
  startRun() {
    if (this.mode === 'run') return;
    this.rebuildWorld();
    this.mode = 'run';
    this.paused = false;
    this.runTime = 0;
    this.brokenJoints = 0;
    this.crateMaxStress = 0;
    this.banner = null;
    this.lastGoal = null;
    this.heatmap = { stress: new Map(), breaks: [] };
    this.renderer.hideArrowsOnClear = false;
    this.scene.onRunStart(this);
    this.hud.refresh();
  }
  stopRun() { this.mode = 'build'; this.rebuildWorld(); this.hud.refresh(); }
  toggleRun() {
    if (this.mode === 'build') this.startRun();
    else if (this.paused) { this.paused = false; this.hud.refresh(); }
    else this.stopRun();
  }
  resetToBlueprint() {
    this.mode = 'build';
    this.paused = false;
    this.banner = null;
    this.rebuildWorld();
    this.hud.refresh();
  }
  bodyAt(x, y) {
    for (let i = this.world.bodies.length - 1; i >= 0; i--) {
      const b = this.world.bodies[i];
      if (b.part === 'terrain' || b.isStatic) continue;
      if (b.kind === 'circle') { if (Math.hypot(b.x - x, b.y - y) <= b.r) return b; }
      else {
        const l = b.localPoint(x, y);
        if (Math.abs(l.x) <= b.w / 2 && Math.abs(l.y) <= b.h / 2) return b;
      }
    }
    return null;
  }
  detonateKeg(keg, opts = {}) {
    detonate(this.world, keg, this.rng);
    // Pass a bound arrow, not the bare method: Rng.next is a closure today,
    const rnd = () => this.rng.next();
    this.renderer.burst(keg.x, keg.y, 'spark', 26, rnd);
    this.renderer.burst(keg.x, keg.y, 'dust', 18, rnd);
    this.renderer.ring(keg.x, keg.y);
    this.renderer.shake = 6;
    if (!opts.silent) this.synth.boom();
  }
  trackFlightBody() {
    this.flightBody = this.world.bodies.find((b) => b.userData.role === 'boulder') || null;
  }
  // One fixed 1/60 s step: quake and wind, the solver, events, the goal.
  fixedStep() {
    if (this.mode !== 'run') return;
    const dt = 1 / WORLD.stepHz;
    this.runTime += dt;
    if (this.scene.id === 'tower') this.applyQuakeWind(dt);
    this.world.step();
    if (this.scene.onRunStep) this.scene.onRunStep(this);
    // Drain events into particles and sound.
    const rnd = () => this.rng.next();
    for (const ev of this.world.events) {
      if (ev.type === 'break') {
        this.brokenJoints++;
        // Both bodies of a snapped joint stay "hot": the renderer keeps
        if (ev.joint) {
          ev.joint.a.userData.heat = 1;
          ev.joint.b.userData.heat = 1;
        }
        // The event already carries the joint's BLUEPRINT anchor (see
        // 4 highest-stress breaks so the blueprint never fills with X's.
        this.heatmap.breaks.push({ x: ev.x, y: ev.y, stress: ev.joint ? ev.joint.stress : 1 });
        if (this.heatmap.breaks.length > 4) {
          this.heatmap.breaks.sort((a, b) => (b.stress || 0) - (a.stress || 0));
          this.heatmap.breaks.length = 4;
        }
        this.renderer.burst(ev.x, ev.y, 'splinter', 14, rnd);
        this.synth.snap();
      } else if (ev.type === 'explode') {
        this.renderer.shake = 8;
      } else if (ev.type === 'thrust') {
        this.renderer.burst(ev.x, ev.y + .6, 'spark', 2, rnd);
      }
    }
    this.world.events = [];
    // Track peak stress for the heatmap and the fragile crate.
    for (const b of this.world.bodies) {
      if (b.stress > 0) {
        const prev = this.heatmap.stress.get(b.id) || 0;
        this.heatmap.stress.set(b.id, Math.max(prev, b.stress));
      }
      if (b.userData.role === 'crate') this.crateMaxStress = Math.max(this.crateMaxStress, b.stress);
      if (b.stress > .7 && this.rng.next() < .1) this.synth.creak(b.stress);
    }
    // Thrusters fire while held (Space or click): the solver applies the force.
    const goal = this.scene.goalCheck(this);
    this.lastGoal = goal;
    if (goal.done && !this.banner) {
      // Compact result card, not a billboard: stars by score, the size of
      // "1 PARTS"), and the peak stress the structure survived. Trials
      // whose bodies carry no joints (the drop tower) record 0% stress, so
      // the card falls back to the goal score instead of printing 0%.
      const parts = this.world.bodies.filter((b) => b.part !== 'terrain' && !b.isStatic).length;
      let peak = 0;
      for (const v of this.heatmap.stress.values()) peak = Math.max(peak, v);
      const stars = goal.passed ? (goal.score >= 85 ? '★★★' : goal.score >= 60 ? '★★' : '★') : '☆';
      const metric = peak > 0 ? `${Math.round(peak * 100)}% STRESS` : `SCORE ${goal.score}`;
      this.banner = goal.passed
        ? `TRIAL CLEARED · ${stars} · ${parts} PARTS · ${metric}`
        : `TRIAL FAILED — ${goal.label}`;
      this.bannerWin = goal.passed;
      // Once a trial clears, hide the force arrows: the result frame
      if (goal.passed) this.renderer.hideArrowsOnClear = true;
      if (goal.passed) this.synth.chime();
      this.hud.refresh();
    }
  }
  // Quake: a horizontal ground shake that ramps up; wind: seeded gusts.
  applyQuakeWind(dt) {
    const t = this.runTime;
    const amp = Math.min(1, t / 20) * 2.5;
    const shake = amp * Math.sin(2 * Math.PI * 1.2 * t);
    for (const b of this.world.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.vx += shake * dt;
    }
    if (t > 3 && this.rng.next() < dt * .4) {
      const gust = this.rng.range(60, 200) * this.rng.sign();
      for (const b of this.world.bodies) {
        if (b.isStatic || b.y > -8) continue;
        b.vx += gust * b.invMass * dt * 8;
      }
      this.renderer.shake = Math.max(this.renderer.shake, 1.5);
    }
  }
  loop(t) {
    const dtMs = Math.min(100, t - (this.lastT || t));
    this.lastT = t;
    // In shot mode the frame is frozen: setupShot already stepped the
    if (this.mode === 'run' && !this.paused && !this.shotMode) {
      this.accumulator += (dtMs / 1000) * this.timeScale;
      let n = 0;
      while (this.accumulator >= 1 / WORLD.stepHz && n < 5) {
        this.fixedStep();
        this.accumulator -= 1 / WORLD.stepHz;
        n++;
      }
      if (n === 5) this.accumulator = 0;
    }
    this.render();
    // The HUD is DOM: refresh it a few times a second, not every frame.
    this.hudTick = (this.hudTick || 0) + 1;
    if (this.hudTick % 10 === 0) this.hud.refresh();
    requestAnimationFrame((tt) => this.loop(tt));
  }
  render() {
    const r = this.renderer, ctx = r.ctx;
    // Follow the action in run mode: the hauler, the boulder, the tower top.
    if (this.mode === 'run' && !this.shotMode) {
      const focus = this.world.bodies.find((b) => b.userData.role === 'hauler' || b.userData.role === 'boulder' || b.userData.role === 'chassis');
      if (focus) r.follow(focus.x, focus.y - 4, this.scene.bounds);
    }
    // Peak body stress for the renderer: the sagged deck bay glows with
    let pk = 0; for (const v of this.heatmap.stress.values()) pk = Math.max(pk, v); r.peakStress = pk;
    r.draw(this.world, this.scene, 1 / 60, this.rng.next);
    if (this.flightTrail) r.drawTrail(ctx, this.flightTrail, this.flightRebound, this.slingTip);
    if (this.mode === 'build') this.drawBlueprint(ctx);
  }
  drawBlueprint(ctx) {
    const r = this.renderer, z = r.camera.zoom;
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-r.camera.x, -r.camera.y);
    // Blueprint grid: 1 m lines, stronger every 4 m, across the build zone.
    // (rgba 255,246,224) that were invisible against the cream sky.
    const zone = this.scene.buildZone;
    if (zone) {
      ctx.lineWidth = .03;
      for (let gx = Math.ceil(zone.x0); gx <= zone.x1; gx++) {
        const strong = gx % 4 === 0;
        ctx.strokeStyle = strong ? 'rgba(43,33,24,.26)' : 'rgba(43,33,24,.14)';
        ctx.lineWidth = strong ? .06 : .03;
        ctx.beginPath(); ctx.moveTo(gx, zone.y0); ctx.lineTo(gx, zone.y1); ctx.stroke();
      }
      for (let gy = Math.ceil(zone.y0); gy <= zone.y1; gy++) {
        const strong = gy % 4 === 0;
        ctx.strokeStyle = strong ? 'rgba(43,33,24,.26)' : 'rgba(43,33,24,.14)';
        ctx.lineWidth = strong ? .06 : .03;
        ctx.beginPath(); ctx.moveTo(zone.x0, gy); ctx.lineTo(zone.x1, gy); ctx.stroke();
      }
    }
    // Rank loaded bodies by peak stress, tint by third. The quake drives
    // every member to .87–.97, so a stretched scale still paints most of
    const loaded = [];
    for (const b of this.world.bodies) {
      const peak = this.heatmap.stress.get(b.id) || 0;
      if (peak > 0 && b.part !== 'terrain') loaded.push([peak, b]);
    }
    loaded.sort((a, b) => a[0] - b[0]);
    const third = Math.max(1, Math.floor(loaded.length / 3));
    for (let i = 0; i < loaded.length; i++) {
      const b = loaded[i][1];
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.angle);
      if (i >= 2 * third) { ctx.globalAlpha = .55; ctx.fillStyle = '#d43d2a'; }
      else if (i >= third) { ctx.globalAlpha = .5; ctx.fillStyle = '#e8a13a'; }
      else { ctx.globalAlpha = .45; ctx.fillStyle = '#7fa8c9'; }
      if (b.kind === 'box') ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      else { ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Brass node rings at every joint anchor, so pins and welds read.
    for (const j of this.world.joints) {
      if (j.broken) continue;
      const pa = j.a.worldPoint(j.ax, j.ay);
      ctx.fillStyle = j.type === 'weld' ? '#8a8f96' : '#e8c268';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .26, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2b2118'; ctx.lineWidth = .06;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .26, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#2b2118';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .09, 0, Math.PI * 2); ctx.fill();
    }
    // Build zone outline.
    if (zone) {
      ctx.strokeStyle = 'rgba(201,106,30,.8)';
      ctx.lineWidth = .12;
      ctx.setLineDash([.8, .5]);
      ctx.strokeRect(zone.x0, zone.y0, zone.x1 - zone.x0, zone.y1 - zone.y0);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(201,106,30,.9)';
      ctx.font = 'bold .7px system-ui, sans-serif';
      ctx.fillText('BUILD ZONE', zone.x0 + .4, zone.y0 + .9);
    }
    // Failure heatmap: a high-contrast badge where a joint snapped — a
    for (const p of this.heatmap.breaks) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#e8c268';
      ctx.beginPath(); ctx.arc(0, 0, .72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d43d2a';
      ctx.beginPath(); ctx.arc(0, 0, .58, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = .1;
      ctx.beginPath(); ctx.arc(0, 0, .58, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = .22; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-.32, -.32); ctx.lineTo(.32, .32);
      ctx.moveTo(.32, -.32); ctx.lineTo(-.32, .32);
      ctx.stroke();
      ctx.restore();
    }
    // Ghost preview of the part under the cursor.
    const g = this.editor.ghost;
    const def = PARTS[this.editor.selectedPart];
    if (def) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.globalAlpha = .55;
    ctx.fillStyle = g.valid ? '#2fae6e' : '#d43d2a';
    if (def.kind === 'box') ctx.fillRect(-def.w / 2, -(def.h || .4) / 2, def.w, def.h || .4);
    else { ctx.beginPath(); ctx.arc(0, 0, def.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g.valid ? '#2fae6e' : '#d43d2a';
    ctx.lineWidth = .08;
    if (def.kind === 'box') ctx.strokeRect(-def.w / 2, -(def.h || .4) / 2, def.w, def.h || .4);
    else { ctx.beginPath(); ctx.arc(0, 0, def.r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    // Snap indicator: when the ghost is near a joint node, a glowing brass
    let snap = null, snapD = .9;
    for (const j of this.world.joints) {
      if (j.broken) continue;
      const pa = j.a.worldPoint(j.ax, j.ay);
      const d = Math.hypot(pa.x - g.x, pa.y - g.y);
      if (d < snapD) { snapD = d; snap = pa; }
    }
    if (snap && g.valid) {
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = .14;
      ctx.beginPath(); ctx.arc(snap.x, snap.y, .55, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(snap.x, snap.y, .12, 0, Math.PI * 2); ctx.fill();
      const deg = Math.round((g.angle * 180) / Math.PI);
      const len = def.kind === 'box' ? (def.w || 4).toFixed(1) : (def.r || 0).toFixed(1);
      // The label sits inside a high-contrast dark rounded pill — the old
      const label = `${deg}° · ${len}m · Snap`;
      ctx.font = 'bold .6px system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = '#1c1610';
      ctx.beginPath();
      ctx.roundRect(snap.x - tw / 2 + .05, snap.y - 1.35, tw + .7, .9, .25);
      ctx.fill();
      ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center';
      ctx.fillText(label, snap.x + .4, snap.y - .9);
    }
    }
    // Joint drag line.
    if (this.editor.dragJoint) {
      const d = this.editor.dragJoint;
      ctx.strokeStyle = '#c96a1e'; ctx.lineWidth = .12; ctx.setLineDash([.4, .3]);
      ctx.beginPath(); ctx.moveTo(d.ax, d.ay); ctx.lineTo(this.controls.mouse.x, this.controls.mouse.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}
