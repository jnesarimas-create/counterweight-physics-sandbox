// COUNTERWEIGHT — constraints between bodies: pin, weld, spring, cable,
// motor drive and thruster force. Every joint carries a breakForce: when the
// peak impulse in a substep passes it, the joint snaps, throws debris and
// records stress on both bodies. Loads come only from the solver.
import { WORLD } from '../config.js';

let NEXT_JOINT = 1;

// anchor: world-space point at creation, stored local so the joint follows
export function makeJoint(type, a, b, ax, ay, opts = {}) {
  const la = a.localPoint(ax, ay);
  const lb = b.localPoint(opts.bx ?? ax, opts.by ?? ay);
  const j = {
    id: NEXT_JOINT++,
    type, a, b,
    ax: la.x, ay: la.y, bx: lb.x, by: lb.y,
    restLength: opts.restLength ?? (Math.hypot((opts.bx ?? ax) - ax, (opts.by ?? ay) - ay) || Math.hypot(b.x - a.x, b.y - a.y)),
    stiffness: opts.stiffness ?? 4000,
    damping: opts.damping ?? 40,
    breakForce: opts.breakForce ?? 900,
    motorSpeed: opts.motorSpeed ?? 0,
    motorTorque: opts.motorTorque ?? 0,
    thrust: opts.thrust ?? 0,
    blueprintX: ax, blueprintY: ay,
    // blueprint position; the heatmap marks breaks HERE, not where the
    breakX: null, breakY: null,
    broken: false,
    stress: 0,                          // ..1 this substep
    peakLoad: 0,
    maxPeak: 0,
    stepImpulse: 0,                     // accumulated lambda: < 0 tension, > 0 compression
    bias: 0,
    mass: 0,
    sling: !!opts.sling,
  };
  attachJointHooks(j);
  return j;
}

function worldAnchor(j, body, lx, ly) { return body.worldPoint(lx, ly); }

// Solve one distance-style constraint (pin / weld anchor / cable) by applying
// coincide (target 0); a cable only pulls once taut (target = rest length).
function solveDistance(j, world, h, { maxLen = Infinity } = {}) {
  const pa = worldAnchor(j, j.a, j.ax, j.ay);
  const pb = worldAnchor(j, j.b, j.bx, j.by);
  let dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return 0;
  // A slack cable pulls nothing: only a taut cable constrains.
  if (maxLen !== Infinity && dist < maxLen - .02) return 0;
  dx /= dist; dy /= dist;
  // No warm start: re-applying the previous substep's impulse froze the
  // trebuchet arm (angVel .00 despite counterweight torque). The clamped
  const va = j.a.velocityAt(pa.x, pa.y), vb = j.b.velocityAt(pb.x, pb.y);
  const rvx = vb.x - va.x, rvy = vb.y - va.y;
  const vn = rvx * dx + rvy * dy;
  const raX = pa.x - j.a.x, raY = pa.y - j.a.y;
  const rbX = pb.x - j.b.x, rbY = pb.y - j.b.y;
  const rnA = raX * dy - raY * dx, rnB = rbX * dy - rbY * dx;
  const k = j.a.invMass + j.b.invMass + j.a.invInertia * rnA * rnA + j.b.invInertia * rnB * rnB;
  if (k <= 0) return 0;
  const target = maxLen !== Infinity ? maxLen : 0;
  // Baumgarte bias, clamped: for a large positional error (a stretched
  // 5 m/s corrects any realistic error within a few substeps.
  const bias = Math.max(-5, Math.min(5, (WORLD.baumgarte / h) * (target - dist) * .5));
  const lambda = (-vn + bias) / k;
  j.a.applyImpulse(-lambda * dx, -lambda * dy, pa.x, pa.y);
  j.b.applyImpulse(lambda * dx, lambda * dy, pb.x, pb.y);
  j.stepImpulse += lambda;
  const load = Math.abs(lambda);
  j.peakLoad = Math.max(j.peakLoad, load);
  j.maxPeak = Math.max(j.maxPeak, load);
  j.stress = Math.min(1, load / Math.max(1, j.breakForce));
  j.a.stress = Math.max(j.a.stress, j.stress);
  j.b.stress = Math.max(j.b.stress, j.stress);
  return load;
}

export const JointSolver = {
  // Per-substep forces: wheel motors, spring-dampers and thruster thrust.
  preStep(joint, world, h) {
    const j = joint;
    if (j.type === 'spring') {
      const pa = worldAnchor(j, j.a, j.ax, j.ay);
      const pb = worldAnchor(j, j.b, j.bx, j.by);
      let dx = pb.x - pa.x, dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-6) {
        dx /= dist; dy /= dist;
        const va = j.a.velocityAt(pa.x, pa.y), vb = j.b.velocityAt(pb.x, pb.y);
        const vn = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
        const force = -j.stiffness * (dist - j.restLength) - j.damping * vn;
        const impulse = Math.max(-800, Math.min(800, force * h));
        j.a.applyImpulse(-impulse * dx, -impulse * dy, pa.x, pa.y);
        j.b.applyImpulse(impulse * dx, impulse * dy, pb.x, pb.y);
        const load = Math.abs(impulse);
        j.peakLoad = Math.max(j.peakLoad, load);
        j.maxPeak = Math.max(j.maxPeak, load);
        // Stress is a slowly-decaying running max (decayed once per step
        // reads ~0 even under a 600 N·s load. The renderer reads j.stress
        j.a.stress = Math.max(j.a.stress, j.stress);
        j.b.stress = Math.max(j.b.stress, j.stress);
      }
      return;
    }
    if (j.type === 'wheel' && j.motorSpeed !== 0) {
      // Drive the wheel toward its target angular velocity. The reaction
      // back, but in this engine the .25 reaction made the hauler rock on
      const target = j.motorSpeed;
      const dv = target - j.b.angVel;
      const impulse = Math.max(-j.motorTorque * h, Math.min(j.motorTorque * h, dv * j.b.inertia));
      j.b.angVel += impulse * j.b.invInertia;
    }
    if (j.type === 'thruster' && j.thrust !== 0) {
      // Thrust along the thruster body's local -Y (its nozzle points down).
      const a = j.b;
      const tx = Math.sin(a.angle) * j.thrust, ty = -Math.cos(a.angle) * j.thrust;
      a.vx += tx * a.invMass * h; a.vy += ty * a.invMass * h;
      world.events.push({ type: 'thrust', x: a.x, y: a.y, angle: a.angle });
    }
  },
  solve(joint, world, h) {
    const j = joint;
    if (j.type === 'pin' || j.type === 'weld') {
      solveDistance(j, world, h);
      if (j.type === 'weld') {
        // Weld also locks relative angle: apply an angular impulse.
        const rel = j.b.angle - j.a.angle;
        const target = j.weldAngle ?? 0;
        let diff = rel - target;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        const k = j.a.invInertia + j.b.invInertia;
        if (k > 0) {
          const lambda = (-(j.b.angVel - j.a.angVel) + (WORLD.baumgarte / h) * -diff * .5) / k;
          j.a.angVel -= lambda * j.a.invInertia;
          j.b.angVel += lambda * j.b.invInertia;
          j.peakLoad = Math.max(j.peakLoad, Math.abs(lambda));
          j.maxPeak = Math.max(j.maxPeak, Math.abs(lambda));
        }
      }
    } else if (j.type === 'spring') {
      // Springs are forces, applied once per substep in preStep — nothing to
      return;
    } else if (j.type === 'cable') {
      // Cable: free while slack, rigid once taut.
      solveDistance(j, world, h, { maxLen: j.restLength });
    }
  },
  // Snap a joint and wake both bodies so the pieces fall at once.
  breakJoint(world, j) {
    j.broken = true;
    j.a.sleeping = false; j.a.sleepTimer = 0;
    j.b.sleeping = false; j.b.sleepTimer = 0;
    world.events.push({ type: 'break', joint: j, x: (j.a.x + j.b.x) / 2, y: (j.a.y + j.b.y) / 2 });
  },
};

// Wire the solver's per-joint hooks onto a joint object.
export function attachJointHooks(joint) {
  joint.preStep = (world, h) => JointSolver.preStep(joint, world, h);
  joint.solve = (world, h) => JointSolver.solve(joint, world, h);
  return joint;
}

// Detonate a blast keg: radial impulse to everything nearby, then the keg goes.
export function detonate(world, keg, rng) {
  const R = 7;
  for (const b of world.bodies) {
    if (b === keg || b.isStatic) continue;
    const dx = b.x - keg.x, dy = b.y - keg.y;
    const d = Math.hypot(dx, dy);
    if (d > R || d < 1e-6) continue;
    const force = 9000 * (1 - d / R) * b.invMass;
    b.vx += (dx / d) * force; b.vy += (dy / d) * force - 600 * b.invMass;
    b.angVel += (rng ? rng.range(-6, 6) : 0) * b.invInertia * b.mass * .02;
    b.sleeping = false; b.sleepTimer = 0;
  }
  world.events.push({ type: 'explode', x: keg.x, y: keg.y });
  world.removeBody(keg);
}
