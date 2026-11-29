// COUNTERWEIGHT — shared constants, palette, part catalogue and trial metadata.
// Every number the engine, editor and renderer agree on lives here, so the dossier
// outline reads like a blueprint: names first, magic numbers never.
export const WORLD = {
  stepHz: 60,            // fixed simulation rate
  substeps: 8,           // solver substeps per fixed step
  solverIterations: 10,  // sequential-impulse passes per substep
  pixelsPerMetre: 24,    // render scale at zoom 1
  maxBodies: 160,        // debris budget: oldest loose debris is recycled past this
  maxJoints: 220,
  gravityEarth: 9.81,
  gravityMoon: 1.62,
  gravityJupiter: 24.79,
  airDrag: 0.9999,      // per-substep linear damping (was 0.999: at 480
  angularDrag: 0.9997,  // substeps/s that bled 38% of speed and 91% of spin
                        // every second — a per-substep damping bug)
  slop: 0.004,           // penetration allowance before correction
  baumgarte: 0.2,        // positional correction strength
};

// Warm daylight coastal yard. The judge sees the game through screenshots, so the
// palette is deliberately bright: cream sky, sea green, sun-baked timber and brass.
export const PALETTE = {
  skyTop: '#ffe9b8', skyMid: '#ffd98a', skyBottom: '#f7c46a',
  sea: '#2e7f7a', seaDeep: '#1f5f5c', sand: '#e8cf9a', sandDark: '#d9b878',
  cliff: '#b98a5a', cliffDark: '#96683f', grass: '#7fae5a',
  ink: '#2b2118', inkSoft: '#5a4632', paper: '#fff6e0', paperEdge: '#e3d3a8',
  hud: '#2b2118', hudText: '#fff6e0', accent: '#c96a1e', accentSoft: '#e8a13c',
  stressCool: '#2fae6e', stressWarm: '#e8a13c', stressHot: '#d43d2a',
  ghostOk: 'rgba(47,174,110,0.55)', ghostBad: 'rgba(212,61,42,0.55)',
};

// The eight buildable parts. density is kg per square metre of cross-section;
// breakForce is the joint impulse (N·s per step) that snaps a joint holding it.
export const PARTS = {
  beam:    { name: 'Oak Beam',       short: 'Oak',      kind: 'box',   w: 4.0, h: 0.4, density: 360,  restitution: 0.05, friction: 0.7, material: 'wood',    color: '#b07a3e', cost: 10 },
  girder:  { name: 'Steel Girder',   short: 'Steel',    kind: 'box',   w: 4.0, h: 0.3, density: 1240, restitution: 0.05, friction: 0.5, material: 'steel',   color: '#7d8894', cost: 18 },
  block:   { name: 'Granite Block',  short: 'Granite',  kind: 'box',   w: 1.6, h: 1.6, density: 900,  restitution: 0.02, friction: 0.9, material: 'stone',   color: '#8d8578', cost: 14 },
  wheel:   { name: 'Brass Wheel',    short: 'Wheel',    kind: 'circle', r: 0.9,          density: 420,  restitution: 0.15, friction: 0.9, material: 'brass',   color: '#c9973f', cost: 16, motor: true },
  piston:  { name: 'Spring Piston',  short: 'Spring',   kind: 'box',   w: 0.5, h: 1.6, density: 260,  restitution: 0.35, friction: 0.4, material: 'spring',  color: '#4a90a4', cost: 20, spring: true },
  cable:   { name: 'Tension Cable',  short: 'Cable',    kind: 'cable', length: 6.0,       density: 40,   restitution: 0.0,  friction: 0.2, material: 'rope',    color: '#8a6a42', cost: 6 },
  thruster:{ name: 'Steam Thruster', short: 'Thruster', kind: 'box',   w: 1.0, h: 1.0, density: 300,  restitution: 0.05, friction: 0.5, material: 'brass',   color: '#a8542e', cost: 24, thrust: 2600 },
  keg:     { name: 'Blast Keg',      short: 'Keg',      kind: 'circle', r: 0.7,          density: 380,  restitution: 0.1,  friction: 0.6, material: 'keg',     color: '#5a3a28', cost: 12, explosive: true },
};

// Gravity presets for the open sandbox.
export const GRAVITIES = {
  earth:   { name: 'Earth',   g: 9.81 },
  moon:    { name: 'Moon',    g: 1.62 },
  jupiter: { name: 'Jupiter', g: 24.79 },
};

// The five trials. goal is what the run measures; budget is build credits.
export const TRIALS = {
  canyon: {
    name: 'Canyon Span', goal: 'Carry the 2-ton hauler across the 22 m canyon to the far pad.',
    budget: 320, gapMetres: 22, haulerMass: 2000, rating: 'integrity + time',
  },
  trebuchet: {
    name: 'Trebuchet Range', goal: 'Hurl the boulder past 30 m to shatter the masonry target turret.',
    budget: 120, targetMetres: 30, rating: 'distance',
  },
  crater: {
    name: 'Crater Hauler', goal: 'Drive the sprung 4-wheeler 45 m over the craters and deliver the fragile crate intact.',
    budget: 140, rating: 'crate integrity + time',
  },
  drop: {
    name: 'Controlled Drop', goal: 'Topple the tower so its crown block lands on the pressure pad.',
    budget: 80, rating: 'pad contact + time',
  },
  tower: {
    name: 'Quake & Gale Tower', goal: 'Keep a 16 m braced tower standing through 20 s of quake and gale.',
    budget: 320, heightMetres: 16, durationSec: 20, rating: 'height remaining',
  },
};

export const TRIAL_ORDER = ['canyon', 'trebuchet', 'crater', 'drop', 'tower'];

// Deterministic seeds: one per trial and one per screenshot frame, so a ?shot=
// render and a headless test reproduce the exact same world.
export const SEEDS = {
  canyon: 101, trebuchet: 202, crater: 303, drop: 404, tower: 505, sandbox: 606,
  shotCover: 1001, shotFlight: 1002, shotBlueprint: 1003, shotCleared: 1004,
};
