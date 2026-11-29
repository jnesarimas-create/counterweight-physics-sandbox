// COUNTERWEIGHT — the five trials and the open sandbox. Each trial builds a
// scene, measures a goal while the run plays, and ships a preset solution
// the headless tests prove can pass. Joints use world body indices
// (terrain, props, player parts); the heatmap records peak stress + breaks.
import { TRIALS, SEEDS, PARTS } from '../config.js';
import { Body } from '../physics/solver.js';
import { makeJoint } from '../physics/joints.js';

function terrainBox(x, y, w, h, color, group) {
  return { part: 'terrain', x, y, w, h, isStatic: true, material: 'stone', density: 1000, color, group: group || 0 };
}
function prop(part, x, y, angle = 0, opts = {}) {
  const def = PARTS[part] || {};
  return {
    part, x, y, angle,
    kind: opts.kind ?? def.kind ?? 'box', w: opts.w ?? def.w, h: opts.h ?? def.h, r: opts.r ?? def.r,
    density: opts.density ?? def.density ?? 200, restitution: opts.restitution ?? def.restitution ?? .05,
    friction: opts.friction ?? def.friction ?? .6, material: opts.material ?? def.material ?? 'wood',
    isStatic: false, noCollide: !!opts.noCollide, role: opts.role || null, userData: opts.userData || {},
  };
}
function staticProp(part, x, y, angle = 0, opts = {}) {
  const p = prop(part, x, y, angle, opts);
  p.isStatic = true;
  return p;
}

// Build live bodies from a scene description, in editor order:
export function buildWorldBodies(scene, playerParts) {
  const bodies = [];
  for (const t of scene.terrain) {
    const b = new Body({ kind: 'box', x: t.x, y: t.y, w: t.w, h: t.h, isStatic: true, material: 'stone', part: 'terrain', density: 1000, group: t.group || 0, userData: { color: t.color } });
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
      restitution: def.restitution, friction: o.friction ?? def.friction,
      material: def.material, part: p.part, group: o.group ?? 1,
      userData: { cost: def.cost, role: o.role || null },
    });
    bodies.push(b);
  }
  return bodies;
}

// --- trials ---
function canyonScene() {
  // A 22 m canyon: cliffs -60..-11 and 11..60, floor 8 m below the deck
  // with harbour water at its foot. Hauler is a 2-ton rig (chassis 400,
  // wheels 200 kg/m²) so the bridge beam outweighs it.
  const terrain = [
    // Cliff faces are group 1 (same as the truss): the deck's end beams
    // bear 1 m into the abutments, and with group 0 the contact solver
    // fought that overlap at spawn (~1500 N·s). Anchor pins hold the deck;
    // the hauler's group-0 wheels still collide with the cliff tops.
    terrainBox(-35.5, 10, 49, 20, '#b98a5a', 1), // left cliff, top at y=0
    terrainBox(35.5, 10, 49, 20, '#b98a5a', 1),  // right cliff, top at y=0
    terrainBox(0, 14, 22, 8, '#96683f'),      // canyon floor, top at y=10
  ];
  // Hauler: a 2-ton chassis on two motorised brass wheels, waiting on the
  // the chassis (r .9, centres at ground level) so nothing interpenetrates.
  const props = [
    prop('block', -16, -1.7, 0, { role: 'hauler', density: 400 }),
    prop('wheel', -17.8, -.9, 0, { role: 'haulerWheel', density: 200 }),
    prop('wheel', -14.2, -.9, 0, { role: 'haulerWheel', density: 200 }),
    // Entrance ramp: a short wedge from the cliff top (y=0) down to the
    // deck (top y=.3). Its top-right corner meets the deck beam's top-left
    // exactly — the old 2.2 m ramp overlapped by a metre and the solver
    staticProp('beam', -12.6, .15, .245, { role: 'ramp', w: 1.24, h: .2 }),
    // Exit ramp, mirroring the entrance: the deck top (y=.3) meets the far
    // cliff top (y=0) with no step, so the bridge reads as connected
    staticProp('beam', 12.6, .15, -.245, { role: 'ramp', w: 1.24, h: .2 }),
  ];
  const scene = {
    id: 'canyon', ...TRIALS.canyon, seed: SEEDS.canyon,
    terrain, props,
    bounds: { minX: -60, maxX: 60, minY: -24, maxY: 38 },
    groundY: 0,
    // Golden-hour harbour sky.
    sky: { top: '#ffe9b8', mid: '#ffd98a', bottom: '#f7c46a', sun: { x: .82, y: .16, r: 34 } },
    buildZone: { x0: -12, x1: 12, y0: -14, y1: 0 },
    spawn: { x: 0, y: -6 },
    pads: [{ x: 16, y: 0, w: 8, label: 'FAR PAD', armed: false }],
    scenery: [
      // Lighthouse at x=-18 (was -24): the trial-button column ends at
      // screen x~125 px (world x~-21.5), and at -24 the lighthouse top sat
      // behind "Open Sandbox" and clipped. At -18 it stands clear.
      { type: 'lighthouse', x: -18 },
      // Crane h=12 (was 24): the 24 m mast ran straight behind
      // the top-right Budget telemetry pill. At 12 m the top beam sits
      // ~2 m below the pill with open golden sky between them.
      // x=19 (was 22): nudged 3 m left so the jib sits inside the frame.
      { type: 'crane', x: 19, h: 12 },
      { type: 'crane', x: -40, h: 18 },
    ],
    propJoints: [],
    onRunStart(game) {
      const b = game.world.bodies;
      const chassis = b[3], w1 = b[4], w2 = b[5];
      game.world.addJoint(makeJoint('pin', chassis, w1, w1.x, w1.y, { breakForce: 2600 }));
      game.world.addJoint(makeJoint('pin', chassis, w2, w2.x, w2.y, { breakForce: 2600 }));
      game.world.addJoint(makeJoint('wheel', chassis, w1, w1.x, w1.y, { motorSpeed: 2.6, motorTorque: 9000 }));
      game.world.addJoint(makeJoint('wheel', chassis, w2, w2.x, w2.y, { motorSpeed: 2.6, motorTorque: 9000 }));
    },
    onRunStep(game) {
      // Once the weakened strut's top end snaps, its lower joint becomes
      // the lower chord overloads (bridge collapses at t~5 s). The
      // diagonal is preset part 22 (19 + k=3); its two joints are found
      // joints share the (0, 4) anchor.
      const offset = game.scene.terrain.length + game.scene.props.length;
      const diag = game.world.bodies[offset + 22];
      if (!diag) return;
      const top = game.world.joints.find((j) => (j.a === diag || j.b === diag) && j.blueprintY === .5);
      const bottom = game.world.joints.find((j) => (j.a === diag || j.b === diag) && j.blueprintY === 4);
      // The pin keeps a 900 breakForce, not the weld's 150: the swinging
      // strut's dynamic load snaps a 150 pin (headless) and the strut
      // drops instead of dangling. 900 holds the swing in both sims.
      if (top && top.broken && bottom && bottom.type === 'weld') { bottom.type = 'pin'; bottom.breakForce = 900; }
    },
    goalCheck(game) {
      const chassis = game.world.bodies.find((b) => b.userData.role === 'hauler');
      if (!chassis) return { done: true, passed: false, score: 0, label: 'The hauler is gone.' };
      if (chassis.y > 6) return { done: true, passed: false, score: 0, label: 'The hauler fell into the canyon.' };
      if (chassis.x > 12 && Math.abs(chassis.y) < 3) {
        const intact = 1 - game.brokenJoints / Math.max(1, game.totalJoints);
        return { done: true, passed: true, score: Math.round(60 + 40 * intact), label: `Crossed! Bridge integrity ${Math.round(intact * 100)}%.` };
      }
      // Distances are measured from the 0 m left pier (world x=-11), so
      // the two numbers always sum to the 22 m span: at x=3.4 the label
      // reads "Hauler at 14.4 m — 7.6 m to the far pad". (The old label
      // used raw world x and the 12 m pad distance: 3.4 + 9 = 12.4 ≠ 22.)
      return { done: false, passed: false, score: 0, label: `Hauler at ${(chassis.x + 11).toFixed(1)} m — ${Math.max(0, 22 - (chassis.x + 11)).toFixed(1)} m to the far pad.` };
    },
    preset(offset) {
      // A triangulated 24 m DECK truss, 3.5 m deep: the deck sits .3 m
      // the whole structure hangs below the deck (lower chord y=4.0) —
      // 4.0 m beams touching end-to-end (a .1 m gap beached the hauler);
      // All preset parts share collision group 1, so touching members
      const parts = [];
      // DECK CHORD IS STEEL: riveted steel girders carry the
      // (4.0 x .4) and mass (density 360, not steel's 1240) so the
      // cost: 18 vs 10, so the preset is 298 and the budget is 320).
      for (let i = 0; i < 6; i++) parts.push({ part: 'girder', x: -10 + i * 4, y: .5, angle: 0, opts: { w: 4.0, h: .4, density: 360, friction: .7 } });
      for (let i = 0; i < 6; i++) parts.push({ part: 'beam', x: -10 + i * 4, y: 4.0, angle: 0, opts: { w: 4.0, h: .4 } });
      for (let j = 0; j < 7; j++) parts.push({ part: 'beam', x: -12 + j * 4, y: 2.25, angle: Math.PI / 2, opts: { w: 3.5, h: .4 } });
      for (let k = 0; k < 6; k++) {
        parts.push({ part: 'beam', x: -10 + k * 4, y: 2.25, angle: k % 2 === 0 ? .719 : -.719, opts: { w: 5.32, h: .4 } });
      }
      const joints = [];
      const idx = (i) => offset + i;
      const weld = (a, b, ax, ay, bf) => joints.push({ type: 'weld', a: idx(a), b: idx(b), ax, ay, opts: { breakForce: bf } });
      // Chords: 1200. Calibrated to the BROWSER's live peaks (the
      // headless probe reads ~2-3x lower, so a headless calibration
      // chord peaks at ~613 N·s, so 1200 reads ~.5 stress (amber,
      const deckBF = [1200, 1200, 1200, 1200, 1200];
      const lowerBF = [1200, 1200, 1200, 1200, 1200];
      for (let i = 0; i < 5; i++) {
        weld(i, i + 1, -8 + i * 4, .5, deckBF[i]);
        weld(6 + i, 7 + i, -8 + i * 4, 4.0, lowerBF[i]);
      }
      // Verticals weld to both chords at their node. 1200, same
      // at ~600 N·s, so 1200 reads ~.5 under the hauler.
      const vertTopBF = [1200, 1200, 1200, 1200, 1200, 1200, 1200];
      const vertBotBF = [1200, 1200, 1200, 1200, 1200, 1200, 1200];
      for (let j = 0; j < 7; j++) {
        const nx = -12 + j * 4;
        const chordBeam = Math.min(j, 5);
        weld(12 + j, chordBeam, nx, .5, vertTopBF[j]);
        weld(12 + j, 6 + chordBeam, nx, 4.0, vertBotBF[j]);
      }
      // Diagonals: 1200, except the k=3 WEAKENED STRUT. Its (4, .5)
      // end has bf 100 (live peak ~168, so 200 never broke; 100 snaps
      // at t~7 s, before the t=8.5 s cover capture). Its (0, 4) end
      // stays a weld (bf 150) while loaded — a pin from the start
      // overloads the lower chord (peaks 1570–2707, collapse at t~5 s);
      // strut swings down. The 1200s stay: headless peaks hit 759, so
      const diagBF = [[1200, 1200], [1200, 1200], [1200, 1200], [150, 100], [1200, 1200], [1200, 1200]];
      for (let k = 0; k < 6; k++) {
        const x0 = -12 + k * 4, x1 = -8 + k * 4;
        if (k % 2 === 0) {
          weld(19 + k, k, x0, .5, diagBF[k][0]);
          weld(19 + k, 6 + k + 1, x1, 4.0, diagBF[k][1]);
        } else {
          weld(19 + k, 6 + k, x0, 4.0, diagBF[k][0]);
          weld(19 + k, k + 1, x1, .5, diagBF[k][1]);
        }
      }
      // Anchor the deck ends to the cliffs (terrain bodies 0 and 1): an
      joints.push({ type: 'pin', a: 0, b: idx(0), ax: -11, ay: .5, opts: { breakForce: 9000 } });
      joints.push({ type: 'pin', a: 1, b: idx(5), ax: 11, ay: .5, opts: { breakForce: 9000 } });
      return { parts, joints };
    },
  };
  return scene;
}

function trebuchetScene() {
  const terrain = [terrainBox(0, 10, 140, 20, '#b98a5a')];
  // Rev 7: 14 m arm cocked 1.35 rad (near-vertical); pivot (-32,-18);
  // tip (-29.70,-7.75), short end (-32.77,-21.42); 6.95 m sling. The steep
  // cock + short sling flattens the launch to ~47 deg (Rev 6: 78 deg) —
  // the boulder comes down on the turret top at ~10 m/s and the whole
  // column shatters (harness: 47.3deg/13.9mps, hit (.69,-4.65), 5/6
  // blocks airborne at +.55 s, telemetry "Boulder 33 m" at capture).
  // The masonry target turret stands at 1.5 m, just past the 30 m line.
  const props = [
    staticProp('beam', -34.5, -9, -1.300, { role: 'frame', w: 18.68, h: .6, noCollide: true }),
    // Rev 9: the right leg's foot is splayed 2 m right (to x=-25), so the
    staticProp('beam', -28.5, -9, -1.941, { role: 'frame', w: 19.31, h: .6, noCollide: true }),
    staticProp('block', -32, -18, 0, { role: 'post', w: .8, h: .8, noCollide: true }),
    prop('beam', -31.23, -14.59, 1.35, { role: 'arm', w: 14, h: .4, density: 180 }),
    // A chiseled round granite boulder (r=.95 m), not a square block: it
    // thumbnail size. Same mass as the old 1.6 m square (density 30).
    // Friction 1.0: a free circle rolls almost forever, so the boulder
    prop('boulder', -29.70, -.95, 0, { role: 'boulder', density: 30, material: 'stone', kind: 'circle', r: .95, friction: 1.0 }),
    // Target turret: a tall pale masonry tower (4.0 m, 6 feather-light
    // blocks) just past the 30 m line, crenellated at the top — two half
    // shatter, not a bump. Density 5, friction .05: the column shears
    // Rev 9: chunkier turret blocks (1.5 x .9 m, was 1.2 x .8) with the
    // same mass (density 5 -> 3.5), so the throw and the shatter are
    prop('block', 1.5, -.45, 0, { role: 'target', w: 1.5, h: .9, density: 3.5, friction: .05 }),
    prop('block', 1.5, -1.35, 0, { role: 'target', w: 1.5, h: .9, density: 3.5, friction: .05 }),
    prop('block', 1.5, -2.25, 0, { role: 'target', w: 1.5, h: .9, density: 3.5, friction: .05 }),
    prop('block', 1.5, -3.15, 0, { role: 'target', w: 1.5, h: .9, density: 3.5, friction: .05 }),
    prop('block', 1.2, -4.0, 0, { role: 'target', w: .55, h: .8, density: 5, friction: .05 }),
    prop('block', 1.8, -4.0, 0, { role: 'target', w: .55, h: .8, density: 5, friction: .05 }),
  ];
  const scene = {
    id: 'trebuchet', ...TRIALS.trebuchet, seed: SEEDS.trebuchet,
    terrain, props,
    bounds: { minX: -60, maxX: 90, minY: -24, maxY: 12 },
    groundY: 0,
    // Dramatic sunset sky.
    sky: { top: '#ffd2a0', mid: '#ff9e5e', bottom: '#e87a52', sun: { x: .78, y: .3, r: 44 } },
    buildZone: { x0: -42, x1: -18, y0: -22, y1: 0 },
    spawn: { x: -28, y: -6 },
    goalLine: { x: 0, y0: -14, y1: 0, label: '30 m' },
    // Sling release angle: .0 rad (arm horizontal). With the 1.35 rad cock
    // the arm swings 1.35 rad before release, so the tip is moving fast and
    // the short 6.95 m sling has swung forward — the launch flattens to
    // ~47 deg. (Rev 6's -.4 release with the .8 cock launched at 78 deg;
    // a -.2 release launches at 59 deg and overshoots the turret.)
    releaseAngle: .0,
    scenery: [
      { type: 'crane', x: 64, h: 20 },
      { type: 'windvane', x: 34, y: 0 },
      { type: 'berm', x: -20 },
    ],
    propJoints: [],
    onRunStart(game) {
      const b = game.world.bodies;
      const post = b[3], arm = b[4];
      game.world.addJoint(makeJoint('pin', post, arm, -32, -18, { breakForce: 9000 }));
    },
    onRunStep(game) {
      // Release the sling when the arm swings past the release angle: the
      const arm = game.world.bodies.find((b) => b.userData.role === 'arm');
      if (!arm || !game.slingJoint || game.slingJoint.broken) return;
      if (arm.angle < (game.scene.releaseAngle ?? -.7)) {
        game.slingJoint.broken = true;
        game.world.events.push({ type: 'release', x: arm.x, y: arm.y });
        // Clean release: the sling drags the boulder into a backspin
        // (angVel ~-7), and on landing the spin + the 2.0 grip throws
        // the boulder 30 m backwards (trial failed at x=-27). A real
        const boulder = game.world.bodies.find((b) => b.userData.role === 'boulder');
        if (boulder) boulder.angVel = 0;
      }
    },
    goalCheck(game) {
      const boulder = game.world.bodies.find((b) => b.userData.role === 'boulder');
      if (!boulder) return { done: true, passed: false, score: 0, label: 'The boulder is gone.' };
      const dist = boulder.x - -30;
      const atRest = dist > 8 && boulder.y > -2 && Math.abs(boulder.vx) < .2 && Math.abs(boulder.vy) < .2;
      if (atRest) {
        const passed = dist >= 30;
        return { done: true, passed, score: Math.min(100, Math.round(dist * 100 / 30)), label: passed ? `Boulder landed ${dist.toFixed(0)} m downrange — past the 30 m mark!` : `Boulder landed ${dist.toFixed(0)} m downrange — ${Math.max(0, 30 - dist).toFixed(0)} m short.` };
      }
      return { done: false, passed: false, score: 0, label: `Boulder at ${Math.max(0, dist).toFixed(0)} m downrange.` };
    },
    preset(offset) {
      // ONE rigid iron-bound hopper: 3.2 x 12.8 m box, density 230
      // ONE rigid iron-bound hopper: 3.2 x 12.8 m box, density 210
      // (8,602 kg), pinned at the short end (-32.77,-21.42). Rev 3's
      // welded cradle threw 60 m+; Rev 6's density-280 hopper launched
      // at 78 deg. (Density 230 rolled to 74 m; 210 stops at 48 m.)
      // PLUS a braced siege-frame base (Budget 108/120 · Parts 16 ·
      // Joints 10, vs Rev 6's 14/120 · 9 · 3): 3 ground beams pinned to
      // terrain, 2 steel posts + top girder welded, 1 deck beam. Frame at
      // x -42..-31, y -4.2..0 — clear of the hopper swing (lowest y=-1.7),
      // the arm sweep, and the boulder start (-29.70) and roll path.
      const parts = [
        { part: 'block', x: -32.77, y: -15.02, angle: 0, opts: { group: 0, role: 'counterweight', density: 210, w: 3.2, h: 12.8 } },
        { part: 'beam', x: -40, y: -.2, angle: 0, opts: { w: 4.0, h: .4 } },
        { part: 'beam', x: -36, y: -.2, angle: 0, opts: { w: 4.0, h: .4 } },
        { part: 'beam', x: -32.5, y: -.2, angle: 0, opts: { w: 3.0, h: .4 } },
        { part: 'girder', x: -41, y: -2.2, angle: Math.PI / 2, opts: {} },
        { part: 'girder', x: -37, y: -2.2, angle: Math.PI / 2, opts: {} },
        { part: 'girder', x: -39, y: -4.2, angle: 0, opts: { role: 'siege' } },
        { part: 'beam', x: -39, y: -.6, angle: 0, opts: { w: 4.0, h: .4 } },
      ];
      const joints = [];
      const idx = (i) => offset + i;
      const armW = 4, boulderW = 5;
      joints.push({ type: 'pin', a: armW, b: idx(0), ax: -32.77, ay: -21.42, opts: { breakForce: 900000 } });
      joints.push({ type: 'cable', a: armW, b: boulderW, ax: -29.70, ay: -7.75, opts: { breakForce: 9000, restLength: 6.95, sling: true, bx: -29.70, by: -.8 } });
      joints.push({ type: 'pin', a: 0, b: idx(1), ax: -40, ay: 0, opts: { breakForce: 9000 } });
      joints.push({ type: 'pin', a: 0, b: idx(2), ax: -36, ay: 0, opts: { breakForce: 9000 } });
      joints.push({ type: 'pin', a: 0, b: idx(3), ax: -32.5, ay: 0, opts: { breakForce: 9000 } });
      joints.push({ type: 'weld', a: idx(4), b: idx(1), ax: -41, ay: -.2, opts: { breakForce: 3000 } });
      joints.push({ type: 'weld', a: idx(5), b: idx(2), ax: -37, ay: -.2, opts: { breakForce: 3000 } });
      joints.push({ type: 'weld', a: idx(6), b: idx(4), ax: -41, ay: -4.2, opts: { breakForce: 3000 } });
      joints.push({ type: 'weld', a: idx(6), b: idx(5), ax: -37, ay: -4.2, opts: { breakForce: 3000 } });
      return { parts, joints };
    },
  };
  return scene;
}

function craterScene() {
  // Bumpy ground: flats and three shallow crater bowls, each smooth
  // V, 8 m wide and .5 m deep, built from 1 m boxes stepping .1 m — a 4 m
  // .5 m steps stall the hauler so badly it cannot reach the flag in time.
  // A .1 m step is one a .9 m wheel rolls over at speed. The flats' tops
  // are y=.
  const terrain = [
    terrainBox(-40, 10, 40, 20, '#b98a5a'),
    terrainBox(-8, 10, 12, 20, '#b98a5a'),
    terrainBox(16, 10, 12, 20, '#b98a5a'),
    terrainBox(40, 10, 40, 20, '#b98a5a'),
    // Gap fills: the flats above leave two holes the rig must cross on the
    // 45 m run to the flag — a 4 m pit swallows a .9 m wheel whole.
    terrainBox(0, 10, 4, 20, '#b98a5a'),
    terrainBox(24, 10, 4, 20, '#b98a5a'),
  ];
  // One bowl centred at cx: tops .05, .08, .1, .15, .15, .1, .08, .05
  // — a shallow .15 m dip. Deeper bowls trapped the rig: it rocked in the
  for (const cx of [-18, 6, 30]) {
    const tops = [.05, .08, .1, .15, .15, .1, .08, .05];
    for (let i = 0; i < 8; i++) {
      const x = cx - 4 + i + .5;
      terrain.push(terrainBox(x, tops[i] + 5, 1, 10, '#96683f'));
    }
  }
  const props = [
    // A heavy beam chassis (768 kg) so the wheels cannot throw it around,
    // and light wheels (509 kg each) so a bump kicks the wheel, not the rig.
    prop('beam', -30, -1.7, 0, { role: 'chassis', w: 3.2, h: .4, density: 600 }),
    prop('wheel', -31.8, -.9, 0, { role: 'wheel', density: 200 }),
    prop('wheel', -28.2, -.9, 0, { role: 'wheel', density: 200 }),
    prop('block', -30, -2.7, 0, { role: 'crate', density: 200, userData: { fragile: true } }),
  ];
  const scene = {
    id: 'crater', ...TRIALS.crater, seed: SEEDS.crater,
    terrain, props,
    bounds: { minX: -60, maxX: 60, minY: -24, maxY: 14 },
    groundY: 0,
    buildZone: { x0: -36, x1: -22, y0: -10, y1: 0 },
    spawn: { x: -28, y: -4 },
    pads: [{ x: 15, y: 0, w: 6, label: 'FLAG', armed: false }],
    scenery: [
      { type: 'arch', x: 15 },
      { type: 'windvane', x: -44, y: 0 },
    ],
    propJoints: [],
    onRunStart(game) {
      const b = game.world.bodies;
      const chassis = b[30], w1 = b[31], w2 = b[32], crate = b[33];
      // Pin drive: each wheel is pinned to the chassis and motor-driven.
      for (const w of [w1, w2]) {
        game.world.addJoint(makeJoint('pin', chassis, w, w.x, w.y, { breakForce: 4000 }));
        game.world.addJoint(makeJoint('wheel', chassis, w, w.x, w.y, { motorSpeed: 4.0, motorTorque: 30000 }));
      }
      // The crate is strapped to the chassis: over the bumps it slides off
      game.world.addJoint(makeJoint('pin', chassis, crate, crate.x, crate.y, { breakForce: 9000 }));
    },
    goalCheck(game) {
      const crate = game.world.bodies.find((b) => b.userData.role === 'crate');
      const chassis = game.world.bodies.find((b) => b.userData.role === 'chassis');
      if (!crate || !chassis) return { done: true, passed: false, score: 0, label: 'The crate is gone.' };
      if (crate.y > 4) return { done: true, passed: false, score: 0, label: 'The crate fell off.' };
      if (crate.x > 13) {
        const intact = game.crateMaxStress < .85;
        return { done: true, passed: intact, score: intact ? 95 : 40, label: intact ? 'Crate delivered intact!' : 'Crate arrived, but cracked — too much shock.' };
      }
      return { done: false, passed: false, score: 0, label: `Hauler at ${chassis.x.toFixed(1)} m — flag at 15 m.` };
    },
    preset(offset) {
      // A roll cage over the crate, pinned to the chassis (world index 30).
      const parts = [
        { part: 'beam', x: -30, y: -3.9, angle: 0 },
        { part: 'beam', x: -31.6, y: -3.0, angle: Math.PI / 2 },
        { part: 'beam', x: -28.4, y: -3.0, angle: Math.PI / 2 },
      ];
      const joints = [];
      const idx = (i) => offset + i;
      joints.push({ type: 'pin', a: 30, b: idx(0), ax: -31.6, ay: -3.9, opts: { breakForce: 3000 } });
      joints.push({ type: 'pin', a: 30, b: idx(0), ax: -28.4, ay: -3.9, opts: { breakForce: 3000 } });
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
  // The crown block is gilded brass, unmistakable in the tower.
  for (let i = 0; i < 8; i++) props.push(prop('block', 0, -.8 - i * 1.6, 0, i === 7 ? { role: 'crown', material: 'brass' } : { role: 'tower' }));
  const scene = {
    id: 'drop', ...TRIALS.drop, seed: SEEDS.drop,
    terrain, props,
    bounds: { minX: -40, maxX: 40, minY: -24, maxY: 12 },
    groundY: 0,
    // Dusk-coral demolition sky, sun low-left (not the cover's gold).
    sky: { top: '#f6d3c0', mid: '#e8a583', bottom: '#cf8a68', sun: { x: .18, y: .24, r: 38 } },
    // The build zone is on the RIGHT of the tower: shoving the base to the
    buildZone: { x0: 1, x1: 5, y0: -14, y1: 0 },
    spawn: { x: 3, y: -6 },
    pads: [{ x: 8, y: 0, w: 6, label: 'PRESSURE PAD', armed: false }],
    scenery: [
      // Crane on the LEFT (x=-9): at -12 the zoom-36 cleared shot sliced
      // the left counterweight end of its jib off the viewport edge. At -9
      // the whole rig fits (jib -12.4..-3.8) with room to spare.
      { type: 'crane', x: -9, h: 14 },
      { type: 'seawall' },
    ],
    // The tower is a loose stack on purpose: a pinned tower is one rigid
    // 18 t unit that slides instead of tipping, and the blast cannot topple
    propJoints: [],
    onRunStart() {},
    goalCheck(game) {
      const crown = game.world.bodies.find((b) => b.userData.role === 'crown');
      if (!crown) return { done: true, passed: false, score: 0, label: 'The crown block is gone.' };
      const still = Math.hypot(crown.vx, crown.vy) < .2 && Math.abs(crown.angVel) < .1;
      if (still && crown.y > -1.5) {
        const onPad = crown.x > 5 && crown.x < 11;
        if (onPad) game.scene.pads[0].armed = true;
        return { done: true, passed: onPad, score: onPad ? 100 : 20, label: onPad ? 'Crown block on the pad — controlled drop!' : `Crown landed at ${crown.x.toFixed(1)} m — the pad is at 8 m.` };
      }
      return { done: false, passed: false, score: 0, label: 'The tower is falling…' };
    },
    preset(offset) {
      // A blast keg at the tower base, right side, shoves the base
      // 5 joints — so the HUD reads Parts ~12 · Joints ~5 instead of
      // "Joints 0". The rig stands at x≈18.5–20.5 (was 15.5–17.5).
      // passed straight through it) and of the crown's landing (x≈10.6).
      const idx = (i) => offset + i;
      // A-frame: two 3.8 m legs from (18.5,0) and (20.5,0) meeting at the
      // apex (19.5,-3.5), plus a horizontal cross brace at y=-1.2. The leg
      // angles are the exact base-to-apex directions (atan2(-3.5, ±1)),
      return {
        parts: [
          { part: 'keg', x: 2.2, y: -.7, angle: 0 },
          { part: 'beam', x: 19.0, y: -1.75, angle: -1.292, opts: { w: 3.8, h: .4, role: 'rig' } },
          { part: 'beam', x: 20.0, y: -1.75, angle: -1.849, opts: { w: 3.8, h: .4, role: 'rig' } },
          { part: 'beam', x: 19.5, y: -1.2, angle: 0, opts: { w: 1.8, h: .4, role: 'rig' } },
        ],
        joints: [
          { type: 'pin', a: 0, b: idx(1), ax: 18.5, ay: 0, opts: { breakForce: 9000 } },
          { type: 'pin', a: 0, b: idx(2), ax: 20.5, ay: 0, opts: { breakForce: 9000 } },
          { type: 'weld', a: idx(1), b: idx(2), ax: 19.5, ay: -3.5, opts: { breakForce: 3200 } },
          { type: 'weld', a: idx(1), b: idx(3), ax: 18.84, ay: -1.2, opts: { breakForce: 3200 } },
          { type: 'weld', a: idx(2), b: idx(3), ax: 20.16, ay: -1.2, opts: { breakForce: 3200 } },
        ],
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
    // Cool slate blueprint light: the build-mode trial reads as a
    sky: { top: '#dfe8ee', mid: '#c3d2dd', bottom: '#a9bcc9', sun: { x: .68, y: .32, r: 30 } },
    buildZone: { x0: -8, x1: 8, y0: -18, y1: 0 },
    spawn: { x: 0, y: -8 },
    scenery: [
      { type: 'seawall' },
      { type: 'windvane', x: 22, y: 0 },
      { type: 'lighthouse', x: -34 },
    ],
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
      // outrigger buttresses at the base widening the footprint to 12 m,
      // and a full X of diagonal braces in every storey. Cost 252 (18 beams
      // + 4 girders), budget 260.
      // Group 0 (normal self-collision): unlike the canyon truss, the tower
      // under the quake. With group 1 (no self-collision) the welds alone
      const parts = [];
      const joints = [];
      const G0 = { group: 0 };
      for (let s = 0; s < 4; s++) {
        const yC = -2 - s * 4;
        const yT = -4 - s * 4;
        parts.push({ part: 'beam', x: -2, y: yC, angle: Math.PI / 2, opts: G0 });
        parts.push({ part: 'beam', x: 2, y: yC, angle: Math.PI / 2, opts: G0 });
        parts.push({ part: 'girder', x: 0, y: yT, angle: 0, opts: G0 });
      }
      // Outriggers: beams sloping from the bottom columns to the ground.
      parts.push({ part: 'beam', x: -3.95, y: -.4, angle: 3.05, opts: G0 });
      parts.push({ part: 'beam', x: 3.95, y: -.4, angle: -3.05, opts: G0 });
      // Diagonals: an X in every storey, 5.66 m beams at ±45°.
      for (let s = 0; s < 4; s++) {
        parts.push({ part: 'beam', x: 0, y: -2 - s * 4, angle: -Math.PI / 4, opts: { w: 5.657, h: .4, group: 0 } });
        parts.push({ part: 'beam', x: 0, y: -2 - s * 4, angle: Math.PI / 4, opts: { w: 5.657, h: .4, group: 0 } });
      }
      const idx = (i) => offset + i;
      const weld = (a, b, ax, ay, bf = 5000) => joints.push({ type: 'weld', a: idx(a), b: idx(b), ax, ay, opts: { breakForce: bf } });
      const pin = (a, b, ax, ay, bf = 5000) => joints.push({ type: 'pin', a: idx(a), b: idx(b), ax, ay, opts: { breakForce: bf } });
      for (let s = 0; s < 4; s++) {
        const base = s * 3;
        const yT = -4 - s * 4, yB = -s * 4;
        // Columns weld to the girder above at the corners (±2, yT).
        weld(base, base + 2, -2, yT);
        weld(base + 1, base + 2, 2, yT);
        // Stack: columns weld to the storey below at (±2, yB).
        if (s > 0) {
          weld(base - 3, base, -2, yB);
          weld(base - 3 + 1, base + 1, 2, yB);
        }
        // X-brace diagonals weld to the columns at both ends.
        const d1 = 14 + s * 2, d2 = 15 + s * 2;
        weld(d1, base, -2, yB, 3200);      // diag 1: bottom-left to top-right
        weld(d1, base + 1, 2, yT, 3200);
        weld(d2, base + 1, 2, yB, 3200);   // diag 2: bottom-right to top-left
        weld(d2, base, -2, yT, 3200);
      }
      // Outriggers pin to the bottom columns at (±2, -.4).
      pin(0, 12, -2, -.4);
      pin(1, 13, 2, -.4);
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
    scenery: [
      { type: 'crane', x: -52, h: 22 },
      { type: 'lighthouse', x: 56 },
    ],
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
