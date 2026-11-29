// COUNTERWEIGHT — deterministic screenshot frames. ?shot=<name>&seed=<n>
// loads a trial, drops in its preset, steps the sim and frames the camera,
// so every screenshot is a real render of the game's own code.
import { getScene } from './sim/challenges.js';
import { WORLD } from './config.js';

export const SHOTS = {
  // Cover: canyon bridge, hauler two-thirds across (t≈8.5 s). The (4,.5)
  // diagonal snaps at t~7 s, with a fresh burst + scar at the break point.
  cover: { trial: 'canyon', steps: 60 * 8.5, camera: { x: 0, y: -2 }, zoom: WORLD.pixelsPerMetre },
  // Flight: boulder shattering the turret — step until a turret block
  // moves (the impact) + .45 s, so the capture is mid-shatter with the
  // blocks airborne/tumbling. Rev 8: launch ~47 deg; the boulder comes
  // down on the turret top at ~10 m/s and the column shatters. Zoom 20
  // frames the whole flat arc; camera y=-12.5 keeps the arm tip below the HUD.
  flight: { trial: 'trebuchet', steps: 60 * 14, camera: { x: -14, y: -12.5 }, zoom: 20, noClamp: true },
  // Blueprint: the braced tower after ~8 s of quake (heatmap built: peak
  // brass node rings, and a Steel Girder ghost snapping to a node at 30°.
  blueprint: { trial: 'tower', steps: 60 * 8, camera: { x: 0, y: -8 }, zoom: WORLD.pixelsPerMetre },
  // Cleared: tower toppled, crown on the glowing pad, compact result card.
  // Zoom 36 tightens ~12% onto the tower, pad and crown; camera y=-6.5
  // lifts the pad ~16 px off the bottom dock (Rev 6: nearly flush).
  cleared: { trial: 'drop', steps: 60 * 8, camera: { x: 3.2, y: -6.5 }, zoom: 36 },
};

export function setupShot(game, params) {
  const name = params.get('shot');
  const def = SHOTS[name];
  if (!def) return false;
  const seed = Number(params.get('seed') || 1);
  game.loadTrial(def.trial, { quiet: true });
  const offset = game.playerBodyOffset;
  const preset = game.scene.preset(offset);
  game.editor.load(preset);
  // Clear stale particles/rings: during synchronous stepping draw() never
  game.renderer.particles = [];
  game.renderer.rings = [];
  if (name === 'flight') {
    game.startRun();
    // Record the boulder's path every 3 steps (launch, parabola, landing,
    const boulder = game.world.bodies.find((b) => b.userData.role === 'boulder');
    const tgts = game.world.bodies.filter((b) => b.userData.role === 'target');
    const t0 = tgts.map((t) => [t.x, t.y]);
    game.flightTrail = []; game.flightRebound = null; game.slingTip = null;
    // Step until a turret block moves (the impact) + 27 steps (.45 s).
    // (Rev 6's +.35 s caught the stack still standing; +.55 s read
    // "Boulder 35 m" in the browser, +.45 s reads 33 m.)
    let hit = -1;
    for (let i = 0; i < def.steps; i++) {
      game.fixedStep();
      // Trail: release to impact only.
      if (hit < 0) {
        const flying = game.slingJoint && game.slingJoint.broken;
        if (flying && i % 3 === 0) game.flightTrail.push([boulder.x, boulder.y]);
        if (flying && tgts.some((t, k) => Math.abs(t.x - t0[k][0]) > .25 || Math.abs(t.y - t0[k][1]) > .25)) { hit = i; game.flightTrail.push([boulder.x, boulder.y]); }
      } else if (i - hit >= 27) break;
    }
    // Sling anchors to the arm's LIVE tip at capture, not the release
    const arm = game.world.bodies.find((b) => b.userData.role === 'arm');
    game.slingTip = [arm.x + 7 * Math.cos(arm.angle), arm.y + 7 * Math.sin(arm.angle)];
    // Burst at the impact point (last trail point).
    const lp = game.flightTrail[game.flightTrail.length - 1];
    game.trackFlightBody();
    // Rebound arc: 5 bright dots from the impact flash to the boulder's
    const rb = game.flightRebound = [];
    for (let k = 1; k < 6; k++) { const t = k / 6; rb.push([lp[0] + (boulder.x - lp[0]) * t, lp[1] + (boulder.y - lp[1]) * t - Math.sin(t * 3.14) * .8]); }
    game.renderer.particles = [];
    game.renderer.rings = [];
    // Rev 9 impact burst: NO shockwave ring (it duplicated Shot 4's blast
    // sharp streak lines radiating forward, pre-aged .25 s.
    const rnd = () => game.rng.next();
    game.renderer.burst(lp[0], lp[1], 'dust', 20, rnd);
    game.renderer.burst(lp[0], lp[1], 'spark', 16, rnd);
    for (let k = 0; k < 13; k++) {
      const a = -.4 + rnd() * 1.4-(k%3?0:.6), sp = 3 + rnd() * 5;
      game.renderer.particles.push({ x: lp[0], y: lp[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.1, age: 0, kind: 'rubble', size: .35 + rnd() * .3+(k%3?0:.3), color: k % 3 ? '#e8dcc0' : '#7a6a4e', gravity: 6, rot: rnd() * 6.283, spin: (rnd() - .5) * 10 });
      game.renderer.particles.push({ x: lp[0], y: lp[1], vx: (rnd() - .5) * 4, vy: -rnd() * 3, life: .9, age: 0, kind: 'dust', size: .4 + rnd() * .35, color: '#6a4a22', gravity: 2 });
    }
    for (const p of game.renderer.particles) { p.age = .25; p.x += p.vx * .25; p.y += p.vy * .25; }
    // Sharp impact lines, added fresh (not pre-aged) so they still radiate
    for (let k = 0; k < 10; k++) {
      const a = -.5 + rnd() * 2.6, sp = 8 + rnd() * 5;
      game.renderer.particles.push({ x: lp[0], y: lp[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .9, age: 0, kind: 'streak', size: .2, color: k % 3 ? '#ffb347' : '#3a2a1a', gravity: 0 });
    }
  } else if (name === 'cleared') {
    game.startRun();
    // Detonate the keg at the tower base, then let the tower fall.
    const keg = game.world.bodies.find((b) => b.part === 'keg');
    if (keg) game.detonateKeg(keg, { silent: true });
    // Step until the goal completes (the crown comes to rest on the pad),
    // Run until the banner lands (not a fixed 8 s: a fixed run can end after
    // the crown was nudged again, leaving lastGoal stale). Then 30 steps
    let n = 0;
    while (!game.banner && n < 60 * 10) { game.fixedStep(); n++; }
    for (let i = 0; i < 30; i++) game.fixedStep();
    // Drop stale particles, then fire a fresh ring + blast at the crown.
    game.renderer.particles = [];
    game.renderer.rings = [];
    const crown = game.world.bodies.find((b) => b.userData.role === 'crown');
    if (crown) {
      const rnd = () => game.rng.next();
      game.renderer.ring(crown.x, crown.y);
      // Bold blast: full dust plume, sparks, rubble chips, warm smoke.
      game.renderer.burst(crown.x, crown.y, 'dust', 56, rnd);
      game.renderer.burst(crown.x, crown.y, 'spark', 28, rnd);
      game.renderer.burst(crown.x, crown.y, 'rubble', 16, rnd);
      // Smoke up/left, behind the crown, not over the star.
      game.renderer.burst(crown.x - 2.2, crown.y - 2.0, 'smoke', 12, rnd);
      // Pre-age: ring .35 s (~4 m double ring); dust/smoke .25 s; rubble
      // only .12 s, so the stones are still mid-flight in an upward fan.
      const ring = game.renderer.rings[game.renderer.rings.length - 1];
      if (ring) ring.age = .35;
      for (const p of game.renderer.particles) {
        const a = p.kind === 'rubble' ? .12 : .25;
        p.age = a; p.x += p.vx * a; p.y += p.vy * a;
      }
      // Fresh rubble fan: 12 stone chips fired up-left to up-right.
      for (let k = 0; k < 12; k++) {
        const a = -3.142*(.15+rnd()*.7), sp = 3 + rnd() * 5;
        game.renderer.particles.push({
          x: crown.x, y: crown.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 1.2, age: 0, kind: 'rubble', size: .3 + rnd() * .25,
          color: '#6a5a42', gravity: 6, rot: rnd() * 6.283, spin: (rnd() - .5) * 10,
        });
      }
      // Crisp bright ember streaks rising above the Crown Block.
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI * (.2 + rnd() * .6), sp = 5 + rnd() * 4;
        game.renderer.particles.push({ x: crown.x, y: crown.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .8, age: 0, kind: 'streak', size: .2, color: k % 2 ? '#ff8c1a' : '#fff3c4', gravity: 0 });
      }
    }
    // The demolition trial's part is the keg, not the default beam: the
    game.editor.selectedPart = 'keg';
  } else if (name === 'blueprint') {
    // Pre-run ~8 s of quake so the heatmap (peak stress + breaks) builds,
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
    game.stopRun();
    // The quake's splinter/dust bursts are stale now — clear them so the
    game.renderer.particles = [];
    game.renderer.rings = [];
    // Ghost: left end anchored on (2,-12), girder projects right at 30 deg.
    game.editor.selectedPart = 'girder';
    game.editor.ghost.angle = .524;
    game.editor.moveGhost(3.73, -11);
    game.editor.ghost.valid = true;
  } else if (name === 'cover') {
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
    game.renderer.particles = [];
    game.renderer.rings = [];
    // Fresh fracture burst at the snapped joint, AFTER the wipe (the wipe
    // would erase it): bold splinters + sparks + rubble, pre-aged .2 s so
    // it reads as an explosion, not specks that vanish at 768×480.
    const rnd = () => game.rng.next();
    for (const j of game.world.joints) {
      if (!j.broken || j.breakX === null || j.breakX === undefined) continue;
      // Burst shifted lower-right into the open bay beneath the break, so
      const bx = j.breakX + 1.5, by = j.breakY + 1.5;
      game.renderer.burst(bx, by, 'splinter', 20, rnd);
      game.renderer.burst(bx, by, 'spark', 20, rnd);
      game.renderer.burst(bx, by, 'rubble', 6, rnd);
      // Downward spray into the open bay below the snap: splinters,
      for (let k = 0; k < 14; k++) {
        const a = 1.57 + (rnd() - .5) * 2.2, sp = 2 + rnd() * 5, c = k % 3;
        game.renderer.particles.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp, life: 1.2, age: 0, kind: 'rubble', size: .25 + rnd() * .25, color: c === 0 ? '#5a3a1a' : c === 1 ? '#8a5a26' : '#ffb347', gravity: 3, rot: rnd() * 6.283 });
      }
      for (let k = 0; k < 6; k++) {
        const a = 1.57 + (rnd() - .5) * 1.6, sp = 2 + rnd() * 4;
        game.renderer.particles.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp, life: 1.2, age: 0, kind: 'spark', size: .28 + rnd() * .2, color: k % 2 ? '#ffd76a' : '#ffb347', gravity: 3 });
      }
    }
    for (const p of game.renderer.particles) { p.age = .2; p.x += p.vx * .2; p.y += p.vy * .2; }
    // ZERO victory banner on the cover, whatever happened.
    game.banner = null;
  } else if (def.steps > 0) {
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
  }
  // Frame the shot: centre the camera on the named point, inside bounds.
  game.renderer.camera.zoom = def.zoom || WORLD.pixelsPerMetre;
  if (def.noClamp) {
    // Set the camera directly: follow() clamps to the scene bounds, which
    const z = game.renderer.camera.zoom;
    game.renderer.camera.x = def.camera.x - game.renderer.w / z / 2;
    game.renderer.camera.y = def.camera.y - game.renderer.h / z / 2;
  } else {
    game.renderer.follow(def.camera.x, def.camera.y, game.scene.bounds);
  }
  game.hud.refresh();
  window.__shotReady = true;
  return true;
}
