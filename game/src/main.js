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
    this.flightTrail = null;
    this.flightRebound = null; this.slingTip = null;
    this.flightHitStep = -1;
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
    // A new trial drops the old flight record with it.
    this.flightTrail = null;
    this.flightRebound = null; this.slingTip = null;
    this.flightHitStep = -1;
    this.renderer.camera.zoom = 1;
    this.renderer.follow(this.scene.spawn.x, this.scene.spawn.y, this.scene.bounds);
    if (!opts.quiet) this.hud.refresh();
  }
  // Rebuild the live world from the scene and the editor's build list.
  rebuildWorld() {
    this.renderer.particles = []; this.renderer.rings = [];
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
    this.renderer.fxRng = new Rng(7);
    // Fresh flight record for this run (trebuchet only).
    this.flightTrail = null;
    this.flightRebound = null; this.slingTip = null;
    this.flightHitStep = -1;
    this._trailHit = false; this._hitStep = -1; this._trailStep = 0;
    if (this.scene.id === 'trebuchet') {
      this.flightTrail = [];
      this._target0 = this.world.bodies.filter((b) => b.userData.role === 'target').map((t) => [t.x, t.y]);
    }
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
    // Pass a bound arrow, not the bare method: Rng.next is a closure.
    const rnd = () => this.renderer.fxRng.next();
    this.renderer.burst(keg.x, keg.y, 'spark', 26, rnd);
    this.renderer.burst(keg.x, keg.y, 'dust', 18, rnd);
    this.renderer.ring(keg.x, keg.y);
    this.renderer.shake = 6;
    if (!opts.silent) this.synth.boom();
  }
  // One fixed 1/60 s step: quake and wind, the solver, events, the goal.
  fixedStep() {
    if (this.mode !== 'run') return;
    // stepFx's canyon clamp reads the scene before the first draw() sets it.
    this.renderer.scene = this.scene;
    const dt = 1 / WORLD.stepHz;
    this.runTime += dt;
    if (this.scene.id === 'tower') this.applyQuakeWind(dt);
    this.world.step();
    if (this.scene.onRunStep) this.scene.onRunStep(this);
    // Drain events: splinter uses the sim stream (keeps tower gusts bit-identical); the rest use FX.
    const rnd = () => this.rng.next();
    const fx = () => this.renderer.fxRng.next();
    for (const ev of this.world.events) {
      if (ev.type === 'break') {
        this.brokenJoints++;
        // Both bodies of a snapped joint stay "hot": the renderer keeps the glow.
        if (ev.joint) {
          ev.joint.a.userData.heat = 1;
          ev.joint.b.userData.heat = 1;
        }
        // The event carries the joint's blueprint anchor; keep only the 4 highest-stress breaks so the blueprint never fills with X's.
        this.heatmap.breaks.push({ x: ev.x, y: ev.y, stress: ev.joint ? ev.joint.stress : 1 });
        if (this.heatmap.breaks.length > 4) {
          this.heatmap.breaks.sort((a, b) => (b.stress || 0) - (a.stress || 0));
          this.heatmap.breaks.length = 4;
        }
        this.renderer.burst(ev.x, ev.y, 'splinter', 14, rnd);
        this.renderer.burst(ev.x, ev.y, 'spark', 16, fx, true);
        this.renderer.burst(ev.x, ev.y, 'rubble', 10, fx, true);
        this.synth.snap();
      } else if (ev.type === 'explode') {
        this.renderer.shake = 8;
      } else if (ev.type === 'thrust') {
        this.renderer.burst(ev.x, ev.y + .6, 'spark', 2, fx);
      }
    }
    this.world.events = [];
    // Flight record, live in fixedStep: trail, rebound, sling tip.
    if (this.scene.id === 'trebuchet') this.recordFlight(fx);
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
      // Result card: stars, part count, peak stress (or goal score).
      const parts = this.world.bodies.filter((b) => b.part !== 'terrain' && !b.isStatic).length;
      let peak = 0;
      for (const v of this.heatmap.stress.values()) peak = Math.max(peak, v);
      const stars = goal.passed ? (goal.score >= 85 ? '★★★' : goal.score >= 60 ? '★★' : '★') : '☆';
      const metric = peak > 0 ? `${Math.round(peak * 100)}% STRESS` : `SCORE ${goal.score}`;
      this.banner = goal.passed
        ? `TRIAL CLEARED · ${stars} · ${parts} PARTS · ${metric}`
        : `TRIAL FAILED — ${goal.label}`;
      this.bannerWin = goal.passed;
      // Once a trial clears, hide the force arrows for a clean result frame.
      if (goal.passed) this.renderer.hideArrowsOnClear = true;
      if (goal.passed) this.synth.chime();
      // Cleared celebration, live at the crown when the trial clears.
      if (goal.passed && this.scene.id === 'drop') {
        const crown = this.world.bodies.find((b) => b.userData.role === 'crown');
        if (crown) {
          this.renderer.ring(crown.x, crown.y);
          this.renderer.burst(crown.x, crown.y, 'dust', 36, fx);
          this.renderer.burst(crown.x, crown.y, 'spark', 18, fx);
          this.renderer.burst(crown.x, crown.y, 'rubble', 14, fx);
          this.renderer.burst(crown.x - 2.2, crown.y - 2.0, 'smoke', 8, fx);
        }
      }
      this.hud.refresh();
    }
    this.renderer.stepFx(dt);
  }
  // Flight record (live): trail 1 dot/3 steps; rebound = real post-impact positions, to +25 steps.
  recordFlight(rnd) {
    const boulder = this.world.bodies.find((b) => b.userData.role === 'boulder');
    const arm = this.world.bodies.find((b) => b.userData.role === 'arm');
    if (!boulder || !arm) return;
    const step = this._trailStep++;
    // Sling tip follows the arm's live tip, release or not.
    this.slingTip = [arm.x + 7 * Math.cos(arm.angle), arm.y + 7 * Math.sin(arm.angle)];
    const flying = this.slingJoint && this.slingJoint.broken;
    if (!flying) return;
    if (!this._trailHit) {
      if (step % 3 === 0) {
        this.flightTrail.push([boulder.x, boulder.y]);
        if (this.flightTrail.length > 200) this.flightTrail.shift();
      }
      // Impact: the first step a turret block moves from its start.
      const tgts = this.world.bodies.filter((b) => b.userData.role === 'target');
      if (tgts.some((t, k) => Math.abs(t.x - this._target0[k][0]) > .25 || Math.abs(t.y - this._target0[k][1]) > .25)) {
        this._trailHit = true;
        this._hitStep = step;
        this.flightHitStep = step;
        this.flightTrail.push([boulder.x, boulder.y]);
        const lp = [boulder.x, boulder.y];
        this.flightRebound = [];
        // Impact burst at the real impact point.
        this.renderer.burst(lp[0], lp[1], 'dust', 24, rnd);
        this.renderer.burst(lp[0], lp[1], 'spark', 20, rnd);
        for (let k = 0; k < 16; k++) {
          const a = -.4 + rnd() * 1.4 - (k % 3 ? 0 : .6), sp = 3 + rnd() * 5;
          this.renderer.particles.push({ x: lp[0], y: lp[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.1, age: 0, kind: 'rubble', size: .35 + rnd() * .3 + (k % 3 ? 0 : .3), color: k % 3 ? '#e8dcc0' : '#7a6a4e', gravity: 6, rot: rnd() * 6.283, spin: (rnd() - .5) * 10 });
          this.renderer.particles.push({ x: lp[0], y: lp[1], vx: (rnd() - .5) * 4, vy: -rnd() * 3, life: .9, age: 0, kind: 'dust', size: .4 + rnd() * .35, color: '#6a4a22', gravity: 2, rot: 0, spin: 0 });
        }
        for (let k = 0; k < 12; k++) {
          const a = -.5 + rnd() * 2.6, sp = 3.5 + rnd() * 3;
          this.renderer.particles.push({ x: lp[0], y: lp[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .9, age: 0, kind: 'streak', size: .2, color: k % 3 ? '#ffb347' : '#3a2a1a', gravity: 0, rot: 0, spin: 0 });
        }
      }
    } else if (step - this._hitStep <= 25 && step % 5 === 0) {
      this.flightRebound.push([boulder.x, boulder.y]);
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
    // In shot mode the frame is frozen: setupShot already stepped the sim.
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
    // Peak body stress for the renderer: the sagged deck bay glows with heat.
    let pk = 0; for (const v of this.heatmap.stress.values()) pk = Math.max(pk, v); r.peakStress = pk;
    r.draw(this.world, this.scene);
    if (this.flightTrail) r.drawTrail(ctx, this.flightTrail, this.flightRebound, this.slingTip);
    if (this.mode === 'build') this.drawBlueprint(ctx);
  }
  drawBlueprint(ctx) {
    const r = this.renderer, z = r.camera.zoom;
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-r.camera.x, -r.camera.y);
    // Blueprint grid: 1 m lines, stronger every 4 m, across the build zone.
    const zone = this.scene.buildZone;
    if (zone) {
      ctx.lineWidth = .03;
      for (let gx = Math.ceil(zone.x0); gx <= zone.x1; gx++) {
        const strong = gx % 4 === 0;
        ctx.strokeStyle = strong ? '#2b211842' : '#2b211824';
        ctx.lineWidth = strong ? .06 : .03;
        ctx.beginPath(); ctx.moveTo(gx, zone.y0); ctx.lineTo(gx, zone.y1); ctx.stroke();
      }
      for (let gy = Math.ceil(zone.y0); gy <= zone.y1; gy++) {
        const strong = gy % 4 === 0;
        ctx.strokeStyle = strong ? '#2b211842' : '#2b211824';
        ctx.lineWidth = strong ? .06 : .03;
        ctx.beginPath(); ctx.moveTo(zone.x0, gy); ctx.lineTo(zone.x1, gy); ctx.stroke();
      }
    }
    // Rank loaded bodies by peak stress and tint by third: the hottest third
    // reads crimson, the middle amber, the rest blue.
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
      else { ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.283); ctx.fill(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Brass node rings at every joint anchor, so pins and welds read.
    for (const j of this.world.joints) {
      if (j.broken) continue;
      const pa = j.a.worldPoint(j.ax, j.ay);
      ctx.fillStyle = j.type === 'weld' ? '#8a8f96' : '#e8c268';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .26, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#2b2118'; ctx.lineWidth = .06;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .26, 0, 6.283); ctx.stroke();
      ctx.fillStyle = '#2b2118';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, .09, 0, 6.283); ctx.fill();
    }
    // Build zone outline.
    if (zone) {
      ctx.strokeStyle = '#c96a1ecc';
      ctx.lineWidth = .12;
      ctx.setLineDash([.8, .5]);
      ctx.strokeRect(zone.x0, zone.y0, zone.x1 - zone.x0, zone.y1 - zone.y0);
      ctx.setLineDash([]);
      ctx.fillStyle = '#c96a1ee6';
      ctx.font = 'bold .7px system-ui, sans-serif';
      ctx.fillText('BUILD ZONE', zone.x0 + .4, zone.y0 + .9);
    }
    // Failure heatmap: a high-contrast badge where a joint snapped.
    for (const p of this.heatmap.breaks) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#e8c268';
      ctx.beginPath(); ctx.arc(0, 0, .72, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#d43d2a';
      ctx.beginPath(); ctx.arc(0, 0, .58, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = .1;
      ctx.beginPath(); ctx.arc(0, 0, .58, 0, 6.283); ctx.stroke();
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
    else { ctx.beginPath(); ctx.arc(0, 0, def.r, 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g.valid ? '#2fae6e' : '#d43d2a';
    ctx.lineWidth = .08;
    if (def.kind === 'box') ctx.strokeRect(-def.w / 2, -(def.h || .4) / 2, def.w, def.h || .4);
    else { ctx.beginPath(); ctx.arc(0, 0, def.r, 0, 6.283); ctx.stroke(); }
    ctx.restore();
    // Snap indicator: when the ghost is near a joint node, a glowing brass ring marks it.
    let snap = null, snapD = 0.9;
    const gw = def.kind === 'box' ? (def.w || 4) / 2 : 0;
    const gcx = Math.cos(g.angle), gsy = Math.sin(g.angle);
    for (const j of this.world.joints) {
      if (j.broken) continue;
      const pa = j.a.worldPoint(j.ax, j.ay);
      const d = Math.min(Math.hypot(pa.x - g.x, pa.y - g.y),
        Math.hypot(pa.x - (g.x - gw * gcx), pa.y - (g.y - gw * gsy)),
        Math.hypot(pa.x - (g.x + gw * gcx), pa.y - (g.y + gw * gsy)));
      if (d < snapD) { snapD = d; snap = pa; }
    }
    if (snap && g.valid) {
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = .14;
      ctx.beginPath(); ctx.arc(snap.x, snap.y, .55, 0, 6.283); ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(snap.x, snap.y, .12, 0, 6.283); ctx.fill();
      const deg = Math.round((g.angle * 180) / Math.PI);
      const len = def.kind === 'box' ? (def.w || 4).toFixed(1) : (def.r || 0).toFixed(1);
      // Snap label in a dark pill, on the ghost's side of the node.
      const label = `${deg}° · ${len}m Snap`;
      ctx.font = 'bold .6px system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      const side = g.x < snap.x ? -1 : 1;
      // Clamp the pill inside the build zone from either side.
      const px = zone ? Math.max(zone.x0 + .15 + tw / 2 + .35, Math.min(zone.x1 - .15 - tw / 2 - .35, snap.x + side * (tw / 2 + .85))) : snap.x + side * (tw / 2 + .85);
      ctx.fillStyle = '#1c1610';
      ctx.beginPath();
      ctx.roundRect(px - tw / 2 - .35, snap.y - 1.35, tw + .7, .9, .25);
      ctx.fill();
      ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px, snap.y - .9);
      ctx.textBaseline = 'alphabetic';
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
