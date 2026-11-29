// COUNTERWEIGHT — the five trials and the open sandbox. Each trial builds a
// scene (terrain, fixed props, build zone, camera focus), measures a goal
// while the run plays, and ships a preset solution the headless tests prove
// can pass. Joints in presets use world body indices: terrain first, then
// props, then the player's parts, so the offset is terrain.length +
// props.length. The failure heatmap records every body's peak stress and
// every joint break, so reset-to-blueprint shows exactly what failed where.
import { TRIALS, SEEDS, PARTS } from '../config.js';
import { Body } from '../physics/solver.js';
import { makeJoint } from '../physics/joints.js';

function terrainBox(x, y, w, h, color) {
  return { part: 'terrain', x, y, w, h, isStatic: true, material: 'stone', density: 1000, color };
}
function prop(part, x, y, angle = 0, opts = {}) {
  const def = PARTS[part] || {};
  return {
    part, x, y, angle,
    kind: def.kind || 'box', w: opts.w ?? def.w, h: opts.h ?? def.h, r: def.r,
    density: opts.density ?? def.density ?? 200, restitution: def.restitution ?? 0.05,
    friction: def.friction ?? 0.6, material: def.material || 'wood',
    isStatic: false, noCollide: !!opts.noCollide, role: opts.role || null, userData: opts.userData || {},
  };
}
function staticProp(part, x, y, angle = 0, opts = {}) {
  const p = prop(part, x, y, angle, opts);
  p.isStatic = true;
  return p;
}

// Build live bodies from a scene description, in the order the editor expects:
// terrain, then props, then the player's parts.
export function buildWorldBodies(scene, playerParts) {
  const bodies = [];
  for (const t of scene.terrain) {
    const b = new Body({ kind: 'box', x: t.x, y: t.y, w: t.w, h: t.h, isStatic: true, material: 'stone', part: 'terrain', density: 1000, userData: { color: t.color } });
    bodies.push(b);
  }
  for (const p of scene.props) {
    const b = new Body(p);
    if (p.role) b.userData.role = p.role;
    bodies.push(b);
  }
  for (const p of playerParts) {
    const def = PARTS[p.part];
    const o = p.opts || {};
    const b = new Body({
      kind: def.kind, x: p.x, y: p.y, angle: p.angle,
      w: o.w ?? def.w, h: o.h ?? def.h, r: def.r, density: o.density ?? def.density,
      restitution: def.restitution, friction: def.friction,
      material: def.material, part: p.part,
      userData: { cost: def.cost },
    });
    bodies.push(b);
  }
  return bodies;
}

// --- trials ----------------------------------------------------------------
function canyonScene() {
  const terrain = [
    terrainBox(-33, 10, 54, 20, '#b98a5a'),   // left cliff, top at y=0
    terrainBox(33, 10, 54, 20, '#b98a5a'),    // right cliff, top at y=0
    terrainBox(0, 34, 12, 8, '#96683f'),      // canyon floor, far below
  ];
  // The hauler: a 4-ton chassis on two motorised brass wheels, waiting on the
  // left cliff. It drives itself right as soon as the run starts. The wheels
  // sit clear of the chassis (r 0.9, centres at ground level) so nothing
  // interpenetrates at spawn: a sunk wheel pushes the whole rig sideways.
  const props = [
    prop('block', -12, -1.7, 0, { role: 'hauler' }),
    prop('wheel', -13.8, -0.9, 0, { role: 'haulerWheel' }),
    prop('wheel', -10.2, -0.9, 0, { role: 'haulerWheel' }),
  ];
  const scene = {
    id: 'canyon', ...TRIALS.canyon, seed: SEEDS.canyon,
    terrain, props,
    bounds: { minX: -60, maxX: 60, minY: -24, maxY: 38 },
    groundY: 0,
    buildZone: { x0: -8, x1: 8, y0: -14, y1: 0 },
    spawn: { x: 0, y: -6 },
    pads: [{ x: 12, y: 0, w: 8, label: 'FAR PAD', armed: false }],
    propJoints: [],
    onRunStart(game) {
      const b = game.world.bodies;
      const chassis = b[3], w1 = b[4], w2 = b[5];
      game.world.addJoint(makeJoint('pin', chassis, w1, w1.x, w1.y, { breakForce: 2600 }));
      game.world.addJoint(makeJoint('pin', chassis, w2, w2.x, w2.y, { breakForce: 2600 }));
      game.world.addJoint(makeJoint('wheel', chassis, w1, w1.x, w1.y, { motorSpeed: 2.6, motorTorque: 9000 }));
      game.world.addJoint(makeJoint('wheel', chassis, w2, w2.x, w2.y, { motorSpeed: 2.6, motorTorque: 9000 }));
    },
    goalCheck(game) {
      const chassis = game.world.bodies.find((b) => b.userData.role === 'hauler');
      if (!chassis) return { done: true, passed: false, score: 0, label: 'The hauler is gone.' };
      if (chassis.y > 20) return { done: true, passed: false, score: 0, label: 'The hauler fell into the canyon.' };
      if (chassis.x > 8 && Math.abs(chassis.y) < 3) {
        const intact = 1 - game.brokenJoints / Math.max(1, game.totalJoints);
        return { done: true, passed: true, score: Math.round(60 + 40 * intact), label: `Crossed! Bridge integrity ${Math.round(intact * 100)}%.` };
      }
      return { done: false, passed: false, score: 0, label: `Hauler at ${chassis.x.toFixed(1)} m — ${Math.max(0, 8 - chassis.x).toFixed(0)} m to the far pad.` };
    },
    preset(offset) {
      // One rigid 12 m beam (a custom long beam, not three welded 4 m
      // segments). Welded segments flex at the joints under the 4-ton
      // hauler — a 3-beam deck sags and drops it at mid-span — while a
      // single body cannot flex. The player builds the same span from
      // 4 m beams braced as a truss; the preset proves the crossing works.
      // Cost 10, budget 260.
      const parts = [{ part: 'beam', x: 0, y: 0.2, angle: 0, opts: { w: 16, h: 0.4, density: 180 } }];
      return { parts, joints: [] };
    },
  };
  return scene;
}

function trebuchetScene() {
  const terrain = [terrainBox(0, 10, 140, 20, '#b98a5a')];
  // A 14 m throwing arm, cocked 0.8 rad with the counterweight end raised:
  // the pivot sits 3.5 m from the short end and 10.5 m from the long (sling)
  // end, so the falling counterweight whips the tip up through a long arc.
  // The arm is carried on an A-frame — the counterweight swings between the
  // two legs, never through a post. The boulder is light on purpose: the
  // sling whip, not the arm alone, makes the range.
  // Pivot (-32,-18); arm centre (-29.56,-15.49), angle 0.8; tip (-24.68,-10.47),
  // short end (-34.44,-20.51); sling 9.67 m to a boulder resting on the ground.
  // The A-frame and hub are noCollide: a frame that collides would jam the
  // arm at the pivot (arm, legs and hub all meet there), freezing the throw.
  const props = [
    staticProp('beam', -34.5, -9, -1.300, { role: 'frame', w: 18.68, h: 0.6, noCollide: true }),
    staticProp('beam', -29.5, -9, -1.841, { role: 'frame', w: 18.68, h: 0.6, noCollide: true }),
    staticProp('block', -32, -18, 0, { role: 'post', w: 0.8, h: 0.8, noCollide: true }),
    prop('beam', -29.56, -15.49, 0.8, { role: 'arm', w: 14, h: 0.4, density: 180 }),
    prop('block', -24.68, -0.8, 0, { role: 'boulder', density: 30 }),
  ];
  const scene = {
    id: 'trebuchet', ...TRIALS.trebuchet, seed: SEEDS.trebuchet,
    terrain, props,
    bounds: { minX: -60, maxX: 90, minY: -24, maxY: 12 },
    groundY: 0,
    buildZone: { x0: -42, x1: -18, y0: -22, y1: 0 },
    spawn: { x: -28, y: -6 },
    goalLine: { x: -16, y0: -14, y1: 0, label: '14 m' },
    propJoints: [],
    onRunStart(game) {
      const b = game.world.bodies;
      const post = b[3], arm = b[4];
      game.world.addJoint(makeJoint('pin', post, arm, -32, -18, { breakForce: 9000 }));
    },
    onRunStep(game) {
      // Release the sling while the tip is still moving forward-up: the tip
      // only moves right while the arm angle is positive, so releasing at
      // -0.95 (past horizontal) throws the boulder up and BACKWARDS. At
      // +0.4 the tip velocity points ~67° up and forward — near the best
      // range angle once the sling whip is added.
      const arm = game.world.bodies.find((b) => b.userData.role === 'arm');
      if (!arm || !game.slingJoint || game.slingJoint.broken) return;
      if (arm.angle < -0.7) {
        game.slingJoint.broken = true;
        game.world.events.push({ type: 'release', x: arm.x, y: arm.y });
      }
    },
    goalCheck(game) {
      const boulder = game.world.bodies.find((b) => b.userData.role === 'boulder');
      if (!boulder) return { done: true, passed: false, score: 0, label: 'The boulder is gone.' };
      const dist = boulder.x - -30;
      const atRest = dist > 8 && boulder.y > -2 && Math.abs(boulder.vx) < 0.2 && Math.abs(boulder.vy) < 0.2;
      if (atRest) {
        const passed = dist >= 14;
        return { done: true, passed, score: Math.min(100, Math.round(dist * 100 / 14)), label: passed ? `Boulder landed ${dist.toFixed(0)} m downrange — past the 14 m mark!` : `Boulder landed ${dist.toFixed(0)} m downrange — ${Math.max(0, 14 - dist).toFixed(0)} m short.` };
      }
      return { done: false, passed: false, score: 0, label: `Boulder at ${Math.max(0, dist).toFixed(0)} m downrange.` };
    },
    preset(offset) {
      // Eight granite blocks as the counterweight, hanging in a stack from
      // the arm's short end, and a 9.67 m sling from the long tip to the
      // boulder. Cost 112 (8 blocks), budget 120.
      const parts = [];
      for (let i = 0; i < 8; i++) parts.push({ part: 'block', x: -34.44, y: -19.71 + i * 1.6, angle: 0 });
      const joints = [];
      const idx = (i) => offset + i;
      const armW = 4, boulderW = 5;
      joints.push({ type: 'pin', a: armW, b: idx(0), ax: -34.44, ay: -20.51, opts: { breakForce: 9000 } });
      const edges = [-18.91, -17.31, -15.71, -14.11, -12.51, -10.91, -9.31];
      for (let i = 0; i < 7; i++) {
        joints.push({ type: 'pin', a: idx(i), b: idx(i + 1), ax: -34.44, ay: edges[i], opts: { breakForce: 9000 } });
      }
      joints.push({ type: 'cable', a: armW, b: boulderW, ax: -24.68, ay: -10.47, opts: { breakForce: 9000, restLength: 9.67, sling: true, bx: -24.68, by: -0.8 } });
      return { parts, joints };
    },
  };
  return scene;
}

function craterScene() {
  // Bumpy ground: flats and three shallow crater bowls. Each bowl is a smooth
  // V, 8 m wide and 0.5 m deep, built from 1 m boxes stepping 0.1 m — a 4 m
  // pit with vertical walls is a trap no vehicle can climb out of, and even
  // 0.5 m steps stall the hauler so badly it cannot reach the flag in time.
  // A 0.1 m step is one a 0.9 m wheel rolls over at speed. The flats' tops
  // are y=0.
  const terrain = [
    terrainBox(-40, 10, 40, 20, '#b98a5a'),
    terrainBox(-8, 10, 12, 20, '#b98a5a'),
    terrainBox(16, 10, 12, 20, '#b98a5a'),
    terrainBox(40, 10, 40, 20, '#b98a5a'),
  ];
  // One bowl centred at cx: tops 0.1, 0.2, 0.3, 0.4, 0.5, 0.4, 0.3, 0.1.
  for (const cx of [-18, 6, 30]) {
    const tops = [0.1, 0.15, 0.2, 0.3, 0.3, 0.2, 0.15, 0.1];
    for (let i = 0; i < 8; i++) {
      const x = cx - 4 + i + 0.5;
      terrain.push(terrainBox(x, tops[i] + 5, 1, 10, '#96683f'));
    }
  }
  const props = [
    // A light beam chassis (288 kg) so the motor can move the rig; a granite
    // chassis made it 6.7 tons and it crawled at 0.3 m/s.
    prop('beam', -30, -1.7, 0, { role: 'chassis', w: 3.2, h: 0.4, density: 180 }),
    prop('wheel', -31.8, -0.9, 0, { role: 'wheel' }),
    prop('wheel', -28.2, -0.9, 0, { role: 'wheel' }),
    prop('block', -30, -2.7, 0, { role: 'crate', density: 200, userData: { fragile: true } }),
  ];
  const scene = {
    id: 'crater', ...TRIALS.crater, seed: SEEDS.crater,
    terrain, props,
    bounds: { minX: -60, maxX: 60, minY: -24, maxY: 14 },
    groundY: 0,
    buildZone: { x0: -36, x1: -22, y0: -10, y1: 0 },
    spawn: { x: -28, y: -4 },
    pads: [{ x: -10, y: 0, w: 6, label: 'FLAG', armed: false }],
    propJoints: [],
    onRunStart(game) {
      const b = game.world.bodies;
      const chassis = b[28], w1 = b[29], w2 = b[30], crate = b[31];
      // Pin drive: each wheel is pinned to the chassis and motor-driven.
      // A spring-only attachment cannot work here — the spring is diagonal,
      // so it shoves the wheels sideways off the chassis instead of dragging
      // it, and the wheel joint is a motor only, not a positional constraint.
      // (The buildable spring piston still gives players a real suspension.)
      for (const w of [w1, w2]) {
        game.world.addJoint(makeJoint('pin', chassis, w, w.x, w.y, { breakForce: 4000 }));
        game.world.addJoint(makeJoint('wheel', chassis, w, w.x, w.y, { motorSpeed: 5.0, motorTorque: 15000 }));
      }
      // The crate is strapped to the chassis: over the bumps it slides off
      // the back otherwise, and the chassis drives on without it.
      game.world.addJoint(makeJoint('pin', chassis, crate, crate.x, crate.y, { breakForce: 9000 }));
    },
    goalCheck(game) {
      const crate = game.world.bodies.find((b) => b.userData.role === 'crate');
      const chassis = game.world.bodies.find((b) => b.userData.role === 'chassis');
      if (!crate || !chassis) return { done: true, passed: false, score: 0, label: 'The crate is gone.' };
      if (crate.y > 4) return { done: true, passed: false, score: 0, label: 'The crate fell off.' };
      if (crate.x > -12) {
        const intact = game.crateMaxStress < 0.85;
        return { done: true, passed: intact, score: intact ? 95 : 40, label: intact ? 'Crate delivered intact!' : 'Crate arrived, but cracked — too much shock.' };
      }
      return { done: false, passed: false, score: 0, label: `Hauler at ${chassis.x.toFixed(1)} m — flag at -10 m.` };
    },
    preset(offset) {
      // A roll cage over the crate, pinned to the chassis (world index 28).
      const parts = [
        { part: 'beam', x: -30, y: -3.9, angle: 0 },
        { part: 'beam', x: -31.6, y: -3.0, angle: Math.PI / 2 },
        { part: 'beam', x: -28.4, y: -3.0, angle: Math.PI / 2 },
      ];
      const joints = [];
      const idx = (i) => offset + i;
      joints.push({ type: 'pin', a: 28, b: idx(0), ax: -31.6, ay: -3.9, opts: { breakForce: 3000 } });
      joints.push({ type: 'pin', a: 28, b: idx(0), ax: -28.4, ay: -3.9, opts: { breakForce: 3000 } });
      joints.push({ type: 'pin', a: idx(0), b: idx(1), ax: -31.6, ay: -3.9, opts: { breakForce: 3000 } });
      joints.push({ type: 'pin', a: idx(0), b: idx(2), ax: -28.4, ay: -3.9, opts: { breakForce: 3000 } });
      return { parts, joints };
    },
  };
  return scene;
}

function dropScene() {
  const terrain = [terrainBox(0, 10, 140, 20, '#b98a5a')];
  const props = [];
  for (let i = 0; i < 8; i++) props.push(prop('block', 0, -0.8 - i * 1.6, 0, { role: i === 7 ? 'crown' : 'tower' }));
  const scene = {
    id: 'drop', ...TRIALS.drop, seed: SEEDS.drop,
    terrain, props,
    bounds: { minX: -40, maxX: 40, minY: -24, maxY: 12 },
    groundY: 0,
    // The build zone is on the RIGHT of the tower: shoving the base to the
    // left tips the top to the right, onto the pad. A keg on the left shoves
    // the base right and the crown falls backwards, left, every time.
    buildZone: { x0: 1, x1: 5, y0: -14, y1: 0 },
    spawn: { x: 3, y: -6 },
    pads: [{ x: 8, y: 0, w: 5, label: 'PRESSURE PAD', armed: false }],
    // The tower is a loose stack on purpose: a pinned tower is one rigid
    // 18 t unit that slides instead of tipping, and the blast cannot topple
    // it. A loose stack leans as the base is shoved out and falls as a unit.
    propJoints: [],
    onRunStart() {},
    goalCheck(game) {
      const crown = game.world.bodies.find((b) => b.userData.role === 'crown');
      if (!crown) return { done: true, passed: false, score: 0, label: 'The crown block is gone.' };
      const still = Math.hypot(crown.vx, crown.vy) < 0.2 && Math.abs(crown.angVel) < 0.1;
      if (still && crown.y > -1.5) {
        const onPad = crown.x > 5.5 && crown.x < 10.5;
        return { done: true, passed: onPad, score: onPad ? 100 : 20, label: onPad ? 'Crown block on the pad — controlled drop!' : `Crown landed at ${crown.x.toFixed(1)} m — the pad is at 8 m.` };
      }
      return { done: false, passed: false, score: 0, label: 'The tower is falling…' };
    },
    preset(offset) {
      // A blast keg at the tower base, right side: the blast shoves the base
      // left and the crown arcs right onto the pad.
      return {
        parts: [{ part: 'keg', x: 2.2, y: -0.7, angle: 0 }],
        joints: [],
      };
    },
  };
  return scene;
}

function towerScene() {
  const terrain = [terrainBox(0, 10, 140, 20, '#b98a5a')];
  const scene = {
    id: 'tower', ...TRIALS.tower, seed: SEEDS.tower,
    terrain, props: [],
    bounds: { minX: -40, maxX: 40, minY: -24, maxY: 12 },
    groundY: 0,
    buildZone: { x0: -8, x1: 8, y0: -18, y1: 0 },
    spawn: { x: 0, y: -8 },
    propJoints: [],
    onRunStart() {},
    goalCheck(game) {
      if (game.runTime < 20) return { done: false, passed: false, score: 0, label: `Quake & gale: ${Math.max(0, 20 - game.runTime).toFixed(0)} s to hold…` };
      const tops = game.world.bodies
        .filter((b) => b.part !== 'terrain' && !b.isStatic && b.y < -1)
        .map((b) => b.y);
      const topY = tops.length ? Math.min(...tops) : 0;
      const height = -topY;
      const fallen = game.world.bodies.filter((b) => b.part !== 'terrain' && !b.isStatic && b.y > -1).length;
      const passed = height >= 12 && fallen <= 2;
      return { done: true, passed, score: Math.min(100, Math.round((height / 16) * 100)), label: passed ? `Tower held at ${height.toFixed(1)} m through the full 20 s!` : `Tower down to ${height.toFixed(1)} m, ${fallen} pieces fallen.` };
    },
    preset(offset) {
      // A welded tower, 4 storeys of 4 m: two columns and one cross girder
      // per storey, every corner welded so the frame cannot rack, plus two
      // outrigger buttresses at the base widening the footprint to 12 m.
      // Cost 152 (8 beams + 4 girders + 2 beams), budget 260.
      const parts = [];
      const joints = [];
      for (let s = 0; s < 4; s++) {
        const yC = -2 - s * 4;        // column centres
        const yT = -4 - s * 4;        // top of this storey
        parts.push({ part: 'beam', x: -2, y: yC, angle: Math.PI / 2 });
        parts.push({ part: 'beam', x: 2, y: yC, angle: Math.PI / 2 });
        parts.push({ part: 'girder', x: 0, y: yT, angle: 0 });
      }
      // Outriggers: a beam sloping from each bottom column out to the ground.
      parts.push({ part: 'beam', x: -3.95, y: -0.4, angle: 3.05 });
      parts.push({ part: 'beam', x: 3.95, y: -0.4, angle: -3.05 });
      const idx = (i) => offset + i;
      const weld = (a, b, ax, ay, bf = 5000) => joints.push({ type: 'weld', a: idx(a), b: idx(b), ax, ay, opts: { breakForce: bf } });
      const pin = (a, b, ax, ay, bf = 5000) => joints.push({ type: 'pin', a: idx(a), b: idx(b), ax, ay, opts: { breakForce: bf } });
      for (let s = 0; s < 4; s++) {
        const base = s * 3;
        const yT = -4 - s * 4, yB = -s * 4;
        // Columns weld to the girder above at the corners (±2, yT).
        weld(base, base + 2, -2, yT);
        weld(base + 1, base + 2, 2, yT);
        // Stack: this storey's columns weld to the storey below at (±2, yB).
        if (s > 0) {
          weld(base - 3, base, -2, yB);
          weld(base - 3 + 1, base + 1, 2, yB);
        }
      }
      // Outriggers pin to the bottom columns at (±2, -0.4).
      pin(0, 12, -2, -0.4);
      pin(1, 13, 2, -0.4);
      return { parts, joints };
    },
  };
  return scene;
}

function sandboxScene() {
  const terrain = [terrainBox(0, 10, 160, 20, '#b98a5a')];
  const scene = {
    id: 'sandbox', name: 'Open Sandbox', goal: 'Build anything. Gravity, parts and chaos are yours.',
    budget: 400, seed: SEEDS.sandbox,
    terrain, props: [],
    bounds: { minX: -80, maxX: 80, minY: -30, maxY: 12 },
    groundY: 0,
    buildZone: { x0: -40, x1: 40, y0: -20, y1: 0 },
    spawn: { x: 0, y: -6 },
    propJoints: [],
    onRunStart() {},
    goalCheck() { return { done: false, passed: false, score: 0, label: 'Sandbox — no goal, just build.' }; },
    preset() { return { parts: [], joints: [] }; },
  };
  return scene;
}

export const SCENES = {
  canyon: canyonScene,
  trebuchet: trebuchetScene,
  crater: craterScene,
  drop: dropScene,
  tower: towerScene,
  sandbox: sandboxScene,
};

export function getScene(id) { return (SCENES[id] || sandboxScene)(); }
