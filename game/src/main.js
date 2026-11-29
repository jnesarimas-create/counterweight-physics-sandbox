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
    this.renderer.burst(keg.x, keg.y, 'spark', 26, this.rng.next);
    this.renderer.burst(keg.x, keg.y, 'dust', 18, this.rng.next);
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
    for (const ev of this.world.events) {
      if (ev.type === 'break') {
        this.brokenJoints++;
        this.heatmap.breaks.push({ x: ev.x, y: ev.y });
        this.renderer.burst(ev.x, ev.y, 'splinter', 14, this.rng.next);
        this.synth.snap();
      } else if (ev.type === 'explode') {
        this.renderer.shake = 8;
      } else if (ev.type === 'thrust') {
        this.renderer.burst(ev.x, ev.y + 0.6, 'spark', 2, this.rng.next);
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
      if (b.stress > 0.7 && this.rng.next() < 0.1) this.synth.creak(b.stress);
    }
    // Thrusters fire while held (Space or click): the solver applies the force.
    const goal = this.scene.goalCheck(this);
    this.lastGoal = goal;
    if (goal.done && !this.banner) {
      this.banner = (goal.passed ? 'TRIAL CLEARED — ' : 'TRIAL FAILED — ') + goal.label;
      this.bannerWin = goal.passed;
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
    if (t > 3 && this.rng.next() < dt * 0.4) {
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
    if (this.mode === 'run' && !this.paused) {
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
    if (this.mode === 'run') {
      const focus = this.world.bodies.find((b) => b.userData.role === 'hauler' || b.userData.role === 'boulder' || b.userData.role === 'chassis');
      if (focus) r.follow(focus.x, focus.y - 4, this.scene.bounds);
    }
    r.draw(this.world, this.scene, 1 / 60, this.rng.next);
    if (this.flightBody) r.drawTrajectory(ctx, this.flightBody, this.world);
    if (this.mode === 'build') this.drawBlueprint(ctx);
  }
  drawBlueprint(ctx) {
    const r = this.renderer, z = r.camera.zoom;
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-r.camera.x, -r.camera.y);
    // Build zone outline.
    const zone = this.scene.buildZone;
    if (zone) {
      ctx.strokeStyle = 'rgba(201,106,30,0.8)';
      ctx.lineWidth = 0.12;
      ctx.setLineDash([0.8, 0.5]);
      ctx.strokeRect(zone.x0, zone.y0, zone.x1 - zone.x0, zone.y1 - zone.y0);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(201,106,30,0.9)';
      ctx.font = 'bold 0.7px system-ui, sans-serif';
      ctx.fillText('BUILD ZONE', zone.x0 + 0.4, zone.y0 + 0.9);
    }
    // Failure heatmap: red X where joints snapped last run.
    for (const p of this.heatmap.breaks) {
      ctx.strokeStyle = '#d43d2a'; ctx.lineWidth = 0.18;
      ctx.beginPath();
      ctx.moveTo(p.x - 0.5, p.y - 0.5); ctx.lineTo(p.x + 0.5, p.y + 0.5);
      ctx.moveTo(p.x + 0.5, p.y - 0.5); ctx.lineTo(p.x - 0.5, p.y + 0.5);
      ctx.stroke();
    }
    // Ghost preview of the part under the cursor.
    const g = this.editor.ghost;
    const def = PARTS[this.editor.selectedPart];
    if (def) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = g.valid ? '#2fae6e' : '#d43d2a';
    if (def.kind === 'box') ctx.fillRect(-def.w / 2, -(def.h || 0.4) / 2, def.w, def.h || 0.4);
    else { ctx.beginPath(); ctx.arc(0, 0, def.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g.valid ? '#2fae6e' : '#d43d2a';
    ctx.lineWidth = 0.08;
    if (def.kind === 'box') ctx.strokeRect(-def.w / 2, -(def.h || 0.4) / 2, def.w, def.h || 0.4);
    else { ctx.beginPath(); ctx.arc(0, 0, def.r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    }
    // Joint drag line.
    if (this.editor.dragJoint) {
      const d = this.editor.dragJoint;
      ctx.strokeStyle = '#c96a1e'; ctx.lineWidth = 0.12; ctx.setLineDash([0.4, 0.3]);
      ctx.beginPath(); ctx.moveTo(d.ax, d.ay); ctx.lineTo(this.controls.mouse.x, this.controls.mouse.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}
