// COUNTERWEIGHT — deterministic screenshot frames. ?shot=<name>&seed=<n> loads a
// trial, drops in its preset solution, runs the simulation a fixed number of
// steps and frames the camera, so every screenshot is a real render of the
// game's own code and reproduces exactly. The page sets window.__shotReady
// when the frame is settled and Playwright captures it.
import { getScene } from './sim/challenges.js';
import { WORLD } from './config.js';

export const SHOTS = {
  // Cover: the canyon bridge, hauler mid-crossing, toolbar and far pad in one frame.
  cover: { trial: 'canyon', steps: 60 * 14, camera: { x: 0, y: -6 } },
  // Flight: the trebuchet at release, boulder mid-air with its trajectory arc.
  // Camera at y=-14: at 4 s the boulder is near its apex (~-27 m), and the
  // frame must hold both it and the trebuchet below.
  flight: { trial: 'trebuchet', steps: 60 * 4, camera: { x: -8, y: -14 } },
  // Blueprint: the braced tower in build mode, ghost preview and node snap on.
  blueprint: { trial: 'tower', steps: 0, camera: { x: 0, y: -8 } },
  // Cleared: the tower toppled, crown block on the pressure pad, banner up.
  cleared: { trial: 'drop', steps: 60 * 8, camera: { x: 2, y: -6 } },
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
  if (name === 'flight') {
    // The trebuchet fires the moment the run starts.
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
    game.trackFlightBody();
  } else if (name === 'cleared') {
    game.startRun();
    // Detonate the keg at the tower base, then let the tower fall.
    const keg = game.world.bodies.find((b) => b.part === 'keg');
    if (keg) game.detonateKeg(keg, { silent: true });
    for (let i = 0; i < def.steps; i++) game.fixedStep();
    game.lastGoal = game.scene.goalCheck(game);
    if (game.lastGoal.passed) { game.banner = 'TRIAL CLEARED — ' + game.lastGoal.label; game.bannerWin = true; }
  } else if (def.steps > 0) {
    game.startRun();
    for (let i = 0; i < def.steps; i++) game.fixedStep();
  }
  // Frame the shot: centre the camera on the named point, inside the bounds.
  game.renderer.camera.zoom = WORLD.pixelsPerMetre;
  game.renderer.follow(def.camera.x, def.camera.y, game.scene.bounds);
  game.hud.refresh();
  window.__shotReady = true;
  return true;
}

// Stitch the dossier-view/v1 contact sheet locally (cover 768x480 on top,
// the rest in a row beneath) so the maker can see what the judge will see.
export function contactSheet(shots, width = 768) {
  const coverH = 480;
  const thumbW = Math.floor(width / 3), thumbH = Math.floor((thumbW * 800) / 1280);
  const c = document.createElement('canvas');
  c.width = width; c.height = coverH + thumbH + 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff6e0'; ctx.fillRect(0, 0, c.width, c.height);
  const draw = (img, x, y, w, h) => ctx.drawImage(img, x, y, w, h);
  const load = (src) => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = rej; img.src = src;
  });
  return Promise.all(shots.map(load)).then((imgs) => {
    draw(imgs[0], 0, 0, width, coverH);
    imgs.slice(1).forEach((img, i) => draw(img, i * thumbW, coverH + 8, thumbW, thumbH));
    return c.toDataURL('image/jpeg', 0.85);
  });
}
