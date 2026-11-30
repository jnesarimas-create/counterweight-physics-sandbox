// COUNTERWEIGHT — deterministic screenshot frames. ?shot=<name>&seed=<n>
// loads a trial, drops in its preset, steps the sim and frames the camera,
// so every screenshot is a real render of the game's own code.
import { WORLD } from './config.js';

export const SHOTS = {
  // Cover: canyon bridge, hauler two-thirds across (t≈8.5 s). The (4,.5)
  // diagonal snaps at t~7 s, with a fresh burst + scar at the break point.
  cover: { trial: 'canyon', steps: 60 * 8.5, camera: { x: 0, y: -2 }, zoom: WORLD.pixelsPerMetre },
  // Flight: boulder shattering the turret — step until a turret block
  // moves (the impact) + .45 s, so the capture is mid-shatter with the
  // blocks airborne/tumbling. Zoom 20 frames the whole flat arc; camera
  // y=-12.5 keeps the arm tip below the HUD.
  flight: { trial: 'trebuchet', steps: 60 * 14, camera: { x: -14, y: -12.5 }, zoom: 20, noClamp: true },
  // Blueprint: the braced tower after ~8 s of quake (heatmap built: peak
  // stress tints, brass node rings, and a Steel Girder ghost bracing the
  // mid-left column node at -60°, its foot on the oak outrigger).
  blueprint: { trial: 'tower', steps: 60 * 8, camera: { x: 0, y: -8 }, zoom: WORLD.pixelsPerMetre },
  // Cleared: tower toppled, crown on the glowing pad, compact result card.
  // Zoom 36 tightens ~12% onto the tower, pad and crown; camera y=-6.5
  // lifts the pad off the bottom dock.
  cleared: { trial: 'drop', steps: 60 * 8, camera: { x: 3.2, y: -6.5 }, zoom: 36 },
};

export function setupShot(game, params) {
  const name = params.get('shot');
  const def = SHOTS[name];
  if (!def) return false;
  game.loadTrial(def.trial, { quiet: true });
  const offset = game.playerBodyOffset;
  const preset = game.scene.preset(offset);
  game.editor.load(preset);
  if (name === 'flight') {
    game.startRun();
    // The trail, rebound, sling tip and impact burst are recorded live
    // by fixedStep; this branch only steps to the capture moment: the
    // impact (the first turret block moves) + 27 steps (.45 s).
    for (let i = 0; i < def.steps; i++) {
      game.fixedStep();
      if (game.flightHitStep >= 0 && i - game.flightHitStep >= 27) break;
    }
  } else if (name === 'cleared') {
    game.startRun();
    // Detonate the keg at the tower base, then let the tower fall.
    const keg = game.world.bodies.find((b) => b.part === 'keg');
    if (keg) game.detonateKeg(keg, { silent: true });
    // Run until the banner lands, then 30 more steps to let the scene settle.
    // The celebration burst fires live in fixedStep when the trial clears.
    let n = 0;
    while (!game.banner && n < 60 * 10) { game.fixedStep(); n++; }
    for (let i = 0; i < 30; i++) game.fixedStep();
    // The demolition trial's part is the keg, not the default beam.
    game.editor.selectedPart = 'keg';
  } else if (name === 'blueprint') {
    // Pre-run ~8 s of quake so the heatmap (peak stress + breaks) builds.
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
    game.stopRun();
    // Ghost: diagonal buttress at -60°, top end on the mid-left column
    // node (-2,-4), bottom end resting on the left oak outrigger (y=-0.4).
    game.editor.selectedPart = 'girder';
    game.editor.ghost.angle = -1.047;
    game.editor.ghost.x = -3.0; game.editor.ghost.y = -2.27;
    game.editor.ghost.valid = true;
  } else if (name === 'cover') {
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
    // Fracture burst is live from the break handler (aged by stepFx).
    // ZERO victory banner on the cover, whatever happened.
    game.banner = null;
  } else if (def.steps > 0) {
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
  }
  // Frame the shot: centre the camera on the named point, inside bounds.
  game.renderer.camera.zoom = def.zoom || WORLD.pixelsPerMetre;
  if (def.noClamp) {
    // Set the camera directly: follow() clamps to the scene bounds.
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
