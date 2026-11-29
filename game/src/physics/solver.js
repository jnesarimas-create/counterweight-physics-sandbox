// COUNTERWEIGHT — deterministic rigid-body engine: oriented boxes and circles,
// SAT narrowphase, warm-started sequential impulses, breakable joints.
// Units are metres, kilograms and seconds; the renderer scales to pixels.
// No Date, no Math.random, no iteration over unordered sets: the same seed and
// the same inputs replay bit-for-bit, which the headless tests prove.
import { WORLD } from '../config.js';

let NEXT_ID = 1;

export function resetIds() { NEXT_ID = 1; }

export class Body {
  constructor(opts) {
    this.id = NEXT_ID++;
    this.kind = opts.kind;                 // 'box' | 'circle'
    this.x = opts.x; this.y = opts.y;     // centre, metres (y grows downward)
    this.angle = opts.angle || 0;
    this.vx = 0; this.vy = 0; this.angVel = 0;
    this.w = opts.w || 0; this.h = opts.h || 0; this.r = opts.r || 0;
    this.isStatic = !!opts.isStatic;
    this.material = opts.material || 'wood';
    this.part = opts.part || null;         // part key from PARTS, or 'terrain'/'prop'
    this.restitution = opts.restitution ?? 0.05;
    this.friction = opts.friction ?? 0.6;
    this.userData = opts.userData || {};
    this.debris = !!opts.debris;           // recyclable loose fragment
    this.noCollide = !!opts.noCollide;     // drawn but never collides (visual frame)
    // Collision group: bodies in the same non-zero group never collide with
    // each other. Player/preset parts share group 1 — a welded truss's
    // members overlap at the nodes, and without this they spawn ~130
    // spurious contacts that starve the wheel-ground friction and stall
    // the hauler. A joint break resets both bodies to group 0, so debris
    // collides with everything again.
    this.group = opts.group || 0;
    this.stress = 0;                      // 0..1, hottest joint load touching it
    this.sleeping = false;
    const density = opts.density ?? 200;
    if (this.isStatic) {
      this.mass = Infinity; this.invMass = 0; this.inertia = Infinity; this.invInertia = 0;
    } else if (this.kind === 'circle') {
      this.mass = density * Math.PI * this.r * this.r;
      this.invMass = 1 / this.mass;
      this.inertia = 0.5 * this.mass * this.r * this.r;
      this.invInertia = 1 / this.inertia;
    } else {
      this.mass = density * this.w * this.h;
      this.invMass = 1 / this.mass;
      this.inertia = (this.mass * (this.w * this.w + this.h * this.h)) / 12;
      this.invInertia = 1 / this.inertia;
    }
    this.sleepTimer = 0;
  }
  // Axis-aligned bounds, used by the broadphase.
  aabb() {
    if (this.kind === 'circle') return { minX: this.x - this.r, maxX: this.x + this.r, minY: this.y - this.r, maxY: this.y + this.r };
    const c = Math.abs(Math.cos(this.angle)), s = Math.abs(Math.sin(this.angle));
    const hw = (this.w * c + this.h * s) / 2, hh = (this.w * s + this.h * c) / 2;
    return { minX: this.x - hw, maxX: this.x + hw, minY: this.y - hh, maxY: this.y + hh };
  }
  // World-space corners of a box, in winding order.
  corners() {
    const c = Math.cos(this.angle), s = Math.sin(this.angle), hw = this.w / 2, hh = this.h / 2;
    return [
      { x: this.x + (-hw * c - -hh * s), y: this.y + (-hw * s + -hh * c) },
      { x: this.x + (hw * c - -hh * s), y: this.y + (hw * s + -hh * c) },
      { x: this.x + (hw * c - hh * s), y: this.y + (hw * s + hh * c) },
      { x: this.x + (-hw * c - hh * s), y: this.y + (-hw * s + hh * c) },
    ];
  }
  localPoint(wx, wy) {
    const c = Math.cos(-this.angle), s = Math.sin(-this.angle);
    const dx = wx - this.x, dy = wy - this.y;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }
  worldPoint(lx, ly) {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c };
  }
  velocityAt(px, py) {
    const rx = px - this.x, ry = py - this.y;
    return { x: this.vx - this.angVel * ry, y: this.vy + this.angVel * rx };
  }
  applyImpulse(ix, iy, px, py) {
    if (this.invMass === 0) return;
    this.vx += ix * this.invMass; this.vy += iy * this.invMass;
    const rx = px - this.x, ry = py - this.y;
    this.angVel += this.invInertia * (rx * iy - ry * ix);
  }
}

// A contact point between two bodies, solved by sequential impulses.
export class Contact {
  constructor(a, b, nx, ny, pen, px, py) {
    this.a = a; this.b = b;
    this.nx = nx; this.ny = ny;       // from a into b
    this.pen = pen;
    this.px = px; this.py = py;
    this.normalImpulse = 0;            // warm-started accumulator
    this.tangentImpulse = 0;
    this.massNormal = 0; this.massTangent = 0;
    this.bias = 0;
  }
  prepare() {
    const a = this.a, b = this.b;
    const raX = this.px - a.x, raY = this.py - a.y;
    const rbX = this.px - b.x, rbY = this.py - b.y;
    const rnA = raX * this.ny - raY * this.nx;
    const rnB = rbX * this.ny - rbY * this.nx;
    const kn = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
    this.massNormal = kn > 0 ? 1 / kn : 0;
    const tx = -this.ny, ty = this.nx;
    const rtA = raX * ty - raY * tx;
    const rtB = rbX * ty - rbY * tx;
    const kt = a.invMass + b.invMass + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
    this.massTangent = kt > 0 ? 1 / kt : 0;
    const rest = Math.max(a.restitution, b.restitution);
    const rvx = (b.vx - b.angVel * rbY) - (a.vx - a.angVel * raY);
    const rvy = (b.vy + b.angVel * rbX) - (a.vy + a.angVel * raX);
    const vn = rvx * this.nx + rvy * this.ny;
    this.bias = vn < -1 ? -rest * vn : 0;
    // Positional bias at full Baumgarte strength (was multiplied by an extra
    // 0.2, giving an effective 0.04 — far too soft to hold a bridge level),
    // clamped so a deep penetration cannot demand an absurd velocity.
    const posBias = (WORLD.baumgarte / (1 / WORLD.stepHz / WORLD.substeps)) * Math.max(0, this.pen - WORLD.slop);
    this.bias += Math.max(0, Math.min(5, posBias));
  }
  solve() {
    const a = this.a, b = this.b;
    const raX = this.px - a.x, raY = this.py - a.y;
    const rbX = this.px - b.x, rbY = this.py - b.y;
    let rvx = (b.vx - b.angVel * rbY) - (a.vx - a.angVel * raY);
    let rvy = (b.vy + b.angVel * rbX) - (a.vy + a.angVel * raX);
    const vn = rvx * this.nx + rvy * this.ny;
    let dPn = this.massNormal * (-vn + this.bias);
    const oldPn = this.normalImpulse;
    this.normalImpulse = Math.max(0, oldPn + dPn);
    dPn = this.normalImpulse - oldPn;
    a.applyImpulse(-dPn * this.nx, -dPn * this.ny, this.px, this.py);
    b.applyImpulse(dPn * this.nx, dPn * this.ny, this.px, this.py);
    // Friction, clamped by Coulomb's law against the normal impulse.
    rvx = (b.vx - b.angVel * rbY) - (a.vx - a.angVel * raY);
    rvy = (b.vy + b.angVel * rbX) - (a.vy + a.angVel * raX);
    const tx = -this.ny, ty = this.nx;
    const vt = rvx * tx + rvy * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let dPt = this.massTangent * -vt;
    const maxPt = mu * this.normalImpulse;
    const oldPt = this.tangentImpulse;
    this.tangentImpulse = Math.max(-maxPt, Math.min(maxPt, oldPt + dPt));
    dPt = this.tangentImpulse - oldPt;
    a.applyImpulse(-dPt * tx, -dPt * ty, this.px, this.py);
    b.applyImpulse(dPt * tx, dPt * ty, this.px, this.py);
    return Math.abs(dPn);
  }
}

// --- narrowphase -----------------------------------------------------------
function projectBox(corners, ax, ay) {
  let lo = Infinity, hi = -Infinity;
  for (const p of corners) { const d = p.x * ax + p.y * ay; if (d < lo) lo = d; if (d > hi) hi = d; }
  return { lo, hi };
}

function collideBoxBox(a, b) {
  const ca = a.corners(), cb = b.corners();
  const axes = [
    { x: Math.cos(a.angle), y: Math.sin(a.angle) },
    { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
    { x: Math.cos(b.angle), y: Math.sin(b.angle) },
    { x: -Math.sin(b.angle), y: Math.cos(b.angle) },
  ];
  let bestOverlap = Infinity, bestAxis = null;
  for (const ax of axes) {
    const pa = projectBox(ca, ax.x, ax.y), pb = projectBox(cb, ax.x, ax.y);
    const overlap = Math.min(pa.hi, pb.hi) - Math.max(pa.lo, pb.lo);
    if (overlap <= 0) return [];
    if (overlap < bestOverlap) { bestOverlap = overlap; bestAxis = ax; }
  }
  let nx = bestAxis.x, ny = bestAxis.y;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
  // Two contact points (the two deepest corners) keep a resting box from
  // rocking: a single point is a pivot, a pair is a base.
  const candidates = [];
  for (const p of cb) {
    const local = a.localPoint(p.x, p.y);
    const d = Math.min(a.h / 2 - Math.abs(local.y), a.w / 2 - Math.abs(local.x));
    candidates.push({ p, d });
  }
  for (const p of ca) {
    const local = b.localPoint(p.x, p.y);
    const d = Math.min(b.h / 2 - Math.abs(local.y), b.w / 2 - Math.abs(local.x));
    candidates.push({ p, d });
  }
  candidates.sort((u, v) => v.d - u.d);
  const picked = [];
  for (const c of candidates) {
    if (picked.length >= 2) break;
    if (picked.some((q) => Math.hypot(q.p.x - c.p.x, q.p.y - c.p.y) < 0.1)) continue;
    picked.push(c);
  }
  if (!picked.length) picked.push({ p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d: bestOverlap });
  return picked.map((c) => new Contact(a, b, nx, ny, bestOverlap, c.p.x, c.p.y));
}

function collideCircleBox(c, b) {
  const local = b.localPoint(c.x, c.y);
  const cx = Math.max(-b.w / 2, Math.min(b.w / 2, local.x));
  const cy = Math.max(-b.h / 2, Math.min(b.h / 2, local.y));
  const closest = b.worldPoint(cx, cy);
  let dx = c.x - closest.x, dy = c.y - closest.y;
  let dist = Math.hypot(dx, dy);
  if (dist > c.r) return [];
  if (dist < 1e-6) { dx = 0; dy = -1; dist = 1; }
  const nx = dx / dist, ny = dy / dist;
  // Contact(box, circle): the normal points from the box into the circle.
  return [new Contact(b, c, nx, ny, c.r - dist, closest.x, closest.y)];
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy), sum = a.r + b.r;
  if (dist >= sum) return [];
  const nx = dist > 1e-6 ? dx / dist : 1, ny = dist > 1e-6 ? dy / dist : 0;
  return [new Contact(a, b, nx, ny, sum - dist, a.x + nx * a.r, a.y + ny * a.r)];
}

// Returns an array of contacts (box-box gives two, the rest one), or [].
export function collide(a, b) {
  if (a.kind === 'box' && b.kind === 'box') return collideBoxBox(a, b);
  if (a.kind === 'circle' && b.kind === 'box') {
    const cs = collideCircleBox(a, b);
    return cs ? cs.map((c) => new Contact(c.b, c.a, -c.nx, -c.ny, c.pen, c.px, c.py)) : [];
  }
  if (a.kind === 'box' && b.kind === 'circle') return collideCircleBox(b, a);
  return collideCircleCircle(a, b);
}

// --- world -----------------------------------------------------------------
export class World {
  constructor(gravityY = WORLD.gravityEarth) {
    this.bodies = [];
    this.joints = [];
    this.gravity = { x: 0, y: gravityY };
    this.time = 0;
    this.contacts = [];
    this.brokenThisStep = [];
    this.maxImpulseThisStep = 0;
    this.substepCount = 0; // increments per substep; joints warm-start on it
    this.events = []; // {type:'break'|'land'|'explode', ...} drained by the game
  }
  addBody(body) { this.bodies.push(body); return body; }
  addJoint(joint) { this.joints.push(joint); return joint; }
  removeBody(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
  }
  step() {
    const dt = 1 / WORLD.stepHz;
    const h = dt / WORLD.substeps;
    for (let s = 0; s < WORLD.substeps; s++) this.substep(h);
    this.time += dt;
    // Debris budget: recycle the oldest loose fragments first.
    const debris = this.bodies.filter((b) => b.debris && !b.isStatic);
    if (this.bodies.length > WORLD.maxBodies && debris.length > 0) {
      debris.sort((a, b) => a.id - b.id);
      for (let i = 0; i < this.bodies.length - WORLD.maxBodies && i < debris.length; i++) this.removeBody(debris[i]);
    }
    // Cool stress slowly so the heat tint follows the recent load, not
    // just the current substep: at 0.85/step it decayed to ~0 within a
    // second and the cover showed a cold bridge under the hauler. Joint
    // stress decays here too (once per step, not per substep).
    for (const b of this.bodies) b.stress *= 0.97;
    for (const j of this.joints) j.stress *= 0.97;
  }
  substep(h) {
    this.substepCount++;
    this.brokenThisStep = [];
    this.maxImpulseThisStep = 0;
    // Per-substep impulse resets here, before the solve iterations:
    // stepImpulse must hold only this substep's load, or its sign (the
    // tension/compression colour) is meaningless after thousands of steps.
    for (const j of this.joints) j.stepImpulse = 0;
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.vy += this.gravity.y * h;
      b.vx += this.gravity.x * h;
      // A firing steam thruster pushes along its local -Y (nozzle down).
      if (b.part === 'thruster' && b.userData.firing) {
        const thrust = 2600;
        const tx = Math.sin(b.angle) * thrust, ty = -Math.cos(b.angle) * thrust;
        b.vx += tx * b.invMass * h; b.vy += ty * b.invMass * h;
        this.events.push({ type: 'thrust', x: b.x, y: b.y, angle: b.angle });
      }
      b.vx *= WORLD.airDrag; b.vy *= WORLD.airDrag; b.angVel *= WORLD.angularDrag;
    }
    // Joints apply forces before contacts (motors, springs, thrust).
    for (const j of this.joints) if (!j.broken) j.preStep(this, h);
    // Broadphase: AABB sweep, then narrowphase.
    const contacts = [];
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const aa = a.aabb();
      for (let k = i + 1; k < list.length; k++) {
        const b = list[k];
        if (a.invMass === 0 && b.invMass === 0) continue;
        if (a.noCollide || b.noCollide) continue;
        if (a.group !== 0 && a.group === b.group) continue; // same structure: joints hold it, not contacts
        const ab = b.aabb();
        if (ab.maxX < aa.minX || ab.minX > aa.maxX || ab.maxY < aa.minY || ab.minY > aa.maxY) continue;
        const cs = collide(a, b);
        if (!cs.length) continue;
        // A moving body wakes a sleeping one it touches, before the solve.
        if (a.sleeping && (Math.abs(b.vx) > 0.5 || Math.abs(b.vy) > 0.5 || Math.abs(b.angVel) > 0.5)) { a.sleeping = false; a.sleepTimer = 0; }
        if (b.sleeping && (Math.abs(a.vx) > 0.5 || Math.abs(a.vy) > 0.5 || Math.abs(a.angVel) > 0.5)) { b.sleeping = false; b.sleepTimer = 0; }
        contacts.push(...cs);
      }
    }
    for (const c of contacts) c.prepare();
    for (let it = 0; it < WORLD.solverIterations; it++) {
      for (const c of contacts) this.maxImpulseThisStep = Math.max(this.maxImpulseThisStep, c.solve());
      for (const j of this.joints) {
        if (j.broken || (j.a.sleeping && j.b.sleeping)) continue;
        j.solve(this, h);
      }
    }
    // Break overloaded joints after the solve, from the recorded peak load.
    for (const j of this.joints) {
      if (!j.broken && j.peakLoad > j.breakForce) {
        j.broken = true;
        // The scar position: where the anchor is RIGHT NOW, so the
        // splinters mark the snap point in the live sim.
        const pa = j.a.worldPoint(j.ax, j.ay);
        j.breakX = pa.x; j.breakY = pa.y;
        j.a.sleeping = false; j.a.sleepTimer = 0;
        j.b.sleeping = false; j.b.sleepTimer = 0;
        // NOTE: do NOT reset the collision group here. The members overlap
        // by design at the joints; resetting the group the instant a weld
        // snaps makes the solver resolve a 0.4 m interpenetration in one
        // substep and launches the pieces (the tower flew to y=407). Broken
        // pieces stay in their structure's group and ghost through each
        // other — a minor visual artifact, far better than an explosion.
        this.brokenThisStep.push(j);
        // The event carries the BLUEPRINT anchor (where the joint was
        // built), not the mid-air midpoint of the two bodies — the
        // heatmap X must sit on the tower joint, not float in empty sky.
        this.events.push({ type: 'break', joint: j, x: j.blueprintX ?? (j.a.x + j.b.x) / 2, y: j.blueprintY ?? (j.a.y + j.b.y) / 2 });
      }
      // Stress follows the substep's PEAK load (j.stress is already a
      // running max, updated in solveDistance; here we fold the peak in
      // for welds whose angular part never calls solveDistance). The
      // once-per-step decay lives in World.step, not here — decaying per
      // substep would erase the tint 8x too fast.
      if (!j.broken) {
        j.stress = Math.max(j.stress, j.peakLoad / Math.max(1, j.breakForce));
        j.a.stress = Math.max(j.a.stress, j.stress);
        j.b.stress = Math.max(j.b.stress, j.stress);
      }
      j.peakLoad = 0;
    }
    // Integrate.
    for (const b of this.bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.x += b.vx * h; b.y += b.vy * h; b.angle += b.angVel * h;
    }
    // Sleep: bodies at rest for a full second stop integrating until touched.
    for (const b of this.bodies) {
      if (b.isStatic) continue;
      const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.angVel);
      if (speed < 0.08) { b.sleepTimer += h; if (b.sleepTimer > 1) b.sleeping = true; }
      else b.sleepTimer = 0;
    }
    this.contacts = contacts;
  }
  // Snapshot of every dynamic body's state, for the determinism test.
  snapshot() {
    return this.bodies.map((b) => [b.id, +b.x.toFixed(6), +b.y.toFixed(6), +b.angle.toFixed(6), +b.vx.toFixed(6), +b.vy.toFixed(6)]);
  }
}
