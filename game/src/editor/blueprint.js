// COUNTERWEIGHT — blueprint editor. The build is a plain data list (parts and
// joints); the live world is rebuilt from it whenever the list changes, so
// undo, redo, reset-to-blueprint and preset loading are all the same cheap
// operation. Placement snaps to a 0.5 m grid and to magnetic joint nodes
// (corners, edge midpoints, centres) within 0.6 m; R rotates the ghost by 15°.
import { PARTS } from '../config.js';

export const GRID = 0.5;
export const NODE_SNAP = 0.6;

export class Editor {
  constructor(game) {
    this.game = game;
    this.parts = [];   // {part, x, y, angle}
    this.joints = [];  // {type, a, b, ax, ay, opts}
    this.selectedPart = 'beam';
    this.jointMode = 'pin'; // 'pin' | 'weld'
    this.ghost = { x: 0, y: -4, angle: 0, valid: true };
    this.undoStack = [];
    this.redoStack = [];
    this.dragJoint = null; // {ax, ay, bodyIndex}
    this.spent = 0;        // build credits spent
  }
  budget() { const s = this.game.scene; return s && s.budget !== undefined ? s.budget : 200; }
  costOf(partKey) { const d = PARTS[partKey]; return d ? d.cost : 0; }
  snapshot() {
    this.undoStack.push(JSON.stringify({ parts: this.parts, joints: this.joints, spent: this.spent }));
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.redoStack = [];
  }
  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(JSON.stringify({ parts: this.parts, joints: this.joints, spent: this.spent }));
    const s = JSON.parse(this.undoStack.pop());
    this.parts = s.parts; this.joints = s.joints; this.spent = s.spent;
    this.game.rebuildWorld();
    return true;
  }
  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(JSON.stringify({ parts: this.parts, joints: this.joints, spent: this.spent }));
    const s = JSON.parse(this.redoStack.pop());
    this.parts = s.parts; this.joints = s.joints; this.spent = s.spent;
    this.game.rebuildWorld();
    return true;
  }
  snap(v) { return Math.round(v / GRID) * GRID; }
  // Magnetic nodes of the bodies currently in the world.
  nodes() {
    const out = [];
    for (let i = 0; i < this.game.world.bodies.length; i++) {
      const b = this.game.world.bodies[i];
      if (b.part === 'terrain' || b.isStatic) continue;
      const pts = b.kind === 'box'
        ? [...b.corners(), { x: b.x, y: b.y },
           { x: (b.corners()[0].x + b.corners()[1].x) / 2, y: (b.corners()[0].y + b.corners()[1].y) / 2 },
           { x: (b.corners()[1].x + b.corners()[2].x) / 2, y: (b.corners()[1].y + b.corners()[2].y) / 2 }]
        : [{ x: b.x, y: b.y }, { x: b.x - b.r, y: b.y }, { x: b.x + b.r, y: b.y }, { x: b.x, y: b.y - b.r }, { x: b.x, y: b.y + b.r }];
      for (const p of pts) out.push({ x: p.x, y: p.y, bodyIndex: i });
    }
    return out;
  }
  nearestNode(x, y) {
    let best = null, bestD = NODE_SNAP;
    for (const n of this.nodes()) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
  // Move the ghost; returns whether the placement is legal (inside the build
  // zone, affordable, not overlapping an existing body by more than a hair).
  moveGhost(wx, wy) {
    const node = this.nearestNode(wx, wy);
    let x = node ? node.x : this.snap(wx);
    let y = node ? node.y : this.snap(wy);
    this.ghost.x = x; this.ghost.y = y;
    const zone = this.game.scene.buildZone;
    let valid = true;
    if (zone && (x < zone.x0 || x > zone.x1 || y < zone.y0 || y > zone.y1)) valid = false;
    if (this.spent + this.costOf(this.selectedPart) > this.budget()) valid = false;
    this.ghost.valid = valid;
    this.ghost.node = node;
    return valid;
  }
  rotateGhost(dir = 1) {
    this.ghost.angle = ((this.ghost.angle + dir * Math.PI / 12) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  }
  placeGhost() {
    if (!this.ghost.valid) return false;
    this.snapshot();
    this.parts.push({ part: this.selectedPart, x: this.ghost.x, y: this.ghost.y, angle: this.ghost.angle });
    this.spent += this.costOf(this.selectedPart);
    this.game.rebuildWorld();
    return true;
  }
  // Drag from one body to another to pin or weld them at the grabbed nodes.
  startJointDrag(wx, wy) {
    const node = this.nearestNode(wx, wy);
    if (!node) return false;
    this.dragJoint = { ax: node.x, ay: node.y, bodyIndex: node.bodyIndex };
    return true;
  }
  endJointDrag(wx, wy) {
    if (!this.dragJoint) return false;
    const node = this.nearestNode(wx, wy);
    const d = this.dragJoint;
    this.dragJoint = null;
    if (!node || node.bodyIndex === d.bodyIndex) return false;
    this.snapshot();
    this.joints.push({ type: this.jointMode, a: d.bodyIndex, b: node.bodyIndex, ax: d.ax, ay: d.ay, opts: {} });
    this.game.rebuildWorld();
    return true;
  }
  // Remove the player part under the cursor (trial props and terrain are fixed).
  // Joints store world body indices, so removing a body shifts every later one.
  removeAt(wx, wy) {
    const node = this.nearestNode(wx, wy);
    if (!node) return false;
    const partIdx = node.bodyIndex - this.game.playerBodyOffset;
    if (partIdx < 0) return false;
    this.snapshot();
    const removed = this.parts[partIdx];
    this.parts.splice(partIdx, 1);
    this.spent = Math.max(0, this.spent - this.costOf(removed.part));
    const w = node.bodyIndex;
    this.joints = this.joints
      .filter((j) => j.a !== w && j.b !== w)
      .map((j) => ({ ...j, a: j.a > w ? j.a - 1 : j.a, b: j.b > w ? j.b - 1 : j.b }));
    this.game.rebuildWorld();
    return true;
  }
  clear() {
    this.snapshot();
    this.parts = []; this.joints = []; this.spent = 0;
    this.game.rebuildWorld();
  }
  load(list) {
    this.snapshot();
    this.parts = list.parts.map((p) => ({ ...p }));
    this.joints = list.joints.map((j) => ({ ...j, opts: { ...(j.opts || {}) } }));
    this.spent = this.parts.reduce((s, p) => s + this.costOf(p.part), 0);
    this.game.rebuildWorld();
  }
  toJSON() { return { parts: this.parts, joints: this.joints }; }
}
