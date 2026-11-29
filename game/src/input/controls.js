// COUNTERWEIGHT — mouse and keyboard input. Click places, drag joints, right
// click removes, Space runs/pauses and fires thrusters, keys 1–8 pick parts.
import { WORLD } from '../config.js';

export class Controls {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.mouse = { x: 0, y: 0, down: false, jointDrag: false };
    this.keys = new Set();
    canvas.addEventListener('mousemove', (e) => this.onMove(e));
    canvas.addEventListener('mousedown', (e) => this.onDown(e));
    canvas.addEventListener('mouseup', (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const z = this.game.renderer.camera.zoom;
      // Zoom is pixels per metre (24 at 1x); the wheel scales it 0.5x–2.5x.
      this.game.renderer.camera.zoom = Math.max(WORLD.pixelsPerMetre * 0.5, Math.min(WORLD.pixelsPerMetre * 2.5, z * (e.deltaY < 0 ? 1.1 : 0.9)));
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
  }
  toWorld(e) {
    const r = this.canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const cam = this.game.renderer.camera;
    return { x: px / cam.zoom + cam.x, y: py / cam.zoom + cam.y };
  }
  onMove(e) {
    const w = this.toWorld(e);
    this.mouse.x = w.x; this.mouse.y = w.y;
    if (this.game.mode === 'build') this.game.editor.moveGhost(w.x, w.y);
  }
  onDown(e) {
    const w = this.toWorld(e);
    this.game.synth.ensure();
    if (e.button === 2) {
      if (this.game.mode === 'build') this.game.editor.removeAt(w.x, w.y);
      return;
    }
    if (e.button !== 0) return;
    if (this.game.mode === 'run') {
      // Click a blast keg to detonate it; click a thruster to fire it.
      const b = this.game.bodyAt(w.x, w.y);
      if (b && b.part === 'keg') this.game.detonateKeg(b);
      else if (b && b.part === 'thruster') b.userData.firing = true;
      return;
    }
    // Build mode: drag from a body starts a joint; otherwise place a part.
    if (e.shiftKey || this.mouse.jointDrag) return;
    const node = this.game.editor.nearestNode(w.x, w.y);
    if (node && this.game.editor.startJointDrag(w.x, w.y)) {
      this.mouse.jointDrag = true;
      return;
    }
    if (this.game.editor.placeGhost()) this.game.synth.place();
  }
  onUp(e) {
    if (this.mouse.jointDrag) {
      const w = this.toWorld(e);
      if (this.game.editor.endJointDrag(w.x, w.y)) this.game.synth.click();
      this.mouse.jointDrag = false;
    }
    if (this.game.mode === 'run') {
      for (const b of this.game.world.bodies) if (b.part === 'thruster') b.userData.firing = false;
    }
  }
  onKey(e, down) {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (!down) return;
    const g = this.game;
    if (k === ' ') { e.preventDefault(); g.toggleRun(); }
    else if (k === 'r') g.editor.rotateGhost(1);
    else if (k === 'q') g.toggleJointMode();
    else if (k === 'g') g.cycleGravity();
    else if (k === 'm') { const on = g.synth.toggle(); g.hud.soundBtn.textContent = `Sound: ${on ? 'On' : 'Off'}`; }
    else if (k === 'h') g.hud.toggleHelp();
    else if (k === 'escape') { if (g.mode === 'run') g.resetToBlueprint(); }
    else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); g.editor.undo(); }
    else if (k === 'y' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); g.editor.redo(); }
    else if (/^[1-8]$/.test(k)) {
      // partKeys is already the array of part names; Object.keys() on it
      // would return the indices ('0'..'7'), selecting a part that does
      // not exist and crashing the ghost/cost lookups.
      const part = g.partKeys[Number(k) - 1];
      if (part) g.selectPart(part);
    }
    // Space held in run mode fires every thruster.
    if (k === ' ' && g.mode === 'run') {
      for (const b of g.world.bodies) if (b.part === 'thruster') b.userData.firing = true;
    }
  }
}
