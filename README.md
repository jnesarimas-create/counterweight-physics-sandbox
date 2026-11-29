# COUNTERWEIGHT — a physics sandbox

[![Best physics sandbox game](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/jnesarimas-create/counterweight-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/jnesarimas-create/counterweight-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2.5D side-view mechanical and structural physics sandbox in a sunlit
golden-hour coastal engineering yard. Build bridges, trebuchets, rovers and
towers from eight parts, then run the simulation and watch joints strain,
snap, and hold.

Entry for the make.fun bounty
[best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

## Play

Open `game/index.html` in a browser (or `node serve.ts` and visit
http://localhost:8080). No build step, no network, no external assets.

- **Build mode:** click to place a part, drag between bodies to pin or weld
  a joint, right-click to remove. Keys 1–8 pick parts, R rotates, Q toggles
  pin/weld, Ctrl+Z / Ctrl+Y undo/redo, G cycles gravity, M mutes, H shows
  help.
- **Run mode:** Space starts and pauses the simulation. Click a blast keg
  to detonate it, click a steam thruster to fire it.
- **Trials:** Canyon Span, Trebuchet Range, Crater Hauler, Controlled Drop,
  Quake & Gale Tower, plus an open sandbox with Earth, Moon and Jupiter
  gravity and four starter contraptions.

## Parts

Oak Beam, Steel Girder, Granite Block, Brass Wheel (motorised), Spring
Piston, Tension Cable, Steam Thruster, Blast Keg. Joints are breakable and
tint emerald → amber → crimson as they approach their breaking load; force
and tension arrows, trajectory arcs and debris particles make the physics
readable at a glance.

## Engine

A custom deterministic physics engine (OBB + circle SAT narrowphase,
warm-started sequential impulse, 8 substeps, fixed 1/60 s timestep, seeded
PRNG — no `Math.random` in the simulation), written as plain ES modules
under `game/src/`. A headless Node test suite in `tests/` verifies
stability, breakable joints, determinism, cable and spring behaviour, and
that every trial's preset solution passes: `node tests/run.mjs`.

## Screenshots

Deterministic frames from the game's own code (`?shot=<name>&seed=1`):
`01-cover.jpg` (canyon crossing), `02-flight.jpg` (trebuchet mid-throw),
`03-blueprint.jpg` (tower in build mode), `04-cleared.jpg` (controlled
drop cleared). Captured at 1280×800, each under 250 KiB.

## Revision 1

First submittable revision. All 13 headless checks pass; the Chrome
playtest is clean (zero console/page errors, zero requests outside
localhost); the dossier build is deterministic (`diff -qr out1 out2`
identical) and 473 KB.
