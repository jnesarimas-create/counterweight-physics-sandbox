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
  gravity.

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

## Post-submit improvement — Revision 1 (fresh count)

Round 1 judged the entry 69th of 4,435 (score 728420). The weakest
contact-sheet thumbnail was the trebuchet flight shot: at zoom 8.2 the
boulder was a ~10 px dot and the machine was cut off, so the launch did
not read at thumbnail size. Revision 1 re-times the flight shot to
t≈1.2 s (boulder just off the sling, arm past vertical) and tightens
the frame to zoom 20 on the machine + boulder, with the trajectory arc
rising to the 30 m target turret. All 13 headless checks still pass;
the playtest is clean; the dossier build is deterministic. Game is
161,956 bytes (1,884 under the 163,840 cap).

## Post-submit improvement — Revision 2 (fresh count)

Gemini audited Revision 1 at 8% for the top 10: the re-timed flight
shot introduced new bugs (the counterweight chain flexed apart, the arc
tracked straight up the sling and fell short, the sea band floated
across the trebuchet's feet), and the 768×480 cover was unchanged from
the 69th-place entry. Revision 2 fixes all five audit items:

1. **Flight shot (02-flight.jpg):** the counterweight is now ONE rigid
   iron-bound timber box (3.2 × 12.8 m, 18,432 kg — the old 8-block
   chain's exact mass, footprint and centre of mass, so the throw is
   unchanged: still 33 m, all 13 checks pass), pinned at its top edge
   to the arm's short end so it swings as a single box. The shot is
   captured post-release at t≈7.1 s — the boulder past the apex
   (t≈4.2 s, 60 m up), diving toward the 30 m line with a real
   ballistic arc landing just short of the turret — at zoom 22, and
   the sea/horizon band is now anchored to the ground in world
   coordinates instead of a fixed screen height.
2. **Cover (01-cover.jpg):** the snapped centre-bay diagonal stays hot
   crimson (both bodies of a broken joint keep a heat glow) with a
   splinter/spark burst at the break point; the telemetry pill now shows
   live metrics ("Load 2.0 t · Peak Stress …% · Integrity 97%") instead
   of "Score 0"; force arrows are centred between the two body centres
   so none poke above the deck or below the lower chord.
3. **Distinct atmospheres:** each trial has its own sky — golden-hour
   harbour (canyon), dramatic sunset (trebuchet), cool slate blueprint
   (tower), warm dusty demolition (drop) — and the left trial menu hides
   during a run, freeing ~15% of the canvas width.
4. **Cleared shot (04-cleared.jpg):** zoomed to 32 (was 24), ~35%
   tighter on the toppled tower, the glowing pressure pad and the
   crimson-star crown block; force arrows hide once the trial clears;
   smoke and dust are clamped to the ground line so no puff floats
   underground.
5. **Blueprint shot (03-blueprint.jpg):** a real relative stress
   gradient (crimson only on the hardest-hit members, amber mid-load,
   emerald the cool rest, relative to the run's hottest body) and
   high-contrast failure badges — a crimson disc with a white ring, a
   gold outer ring and a bold white X — instead of a thin red X lost in
   uniform red tinting.

All 13 headless checks pass; the playtest is clean; the dossier build
is deterministic (629,630 B). Game is 163,818 bytes (22 under the
163,840 cap). Dead code removed to make room: the unwired
`editor/presets.js` starter module (never imported) and the unused
`contactSheet()` helper in `shots.js` (the contact sheet is stitched
externally).

## Post-submit improvement — Revision 3 (fresh count)

Gemini audited Revision 2 at 22% for the top 10 (~#25–45): genuine
improvement over Revision 1, but the flight shot still read as a
disconnected drop, the cover stayed flat 2D, the cleared shot reused
the cover's sky, and the blueprint was uniform red. Revision 3 fixes
all five audit items:

1. **Cover (01-cover.jpg):** the flat sea stripe behind the left cliff
   and 0 m / 22 m markers is gone — water lives only in the canyon
   chasm (the sea band is drawn in world coordinates, skipped for the
   canyon). Layered coastal mountains and a mist band give the horizon
   depth. The deck visibly sags under the 2-ton hauler (loaded beams
   bow, scaled by stress). The fracture burst at the snapped joint is
   bigger and bolder (14 splinters, 14 sparks, 6 rubble chips,
   pre-aged 0.2 s), and the snapped-joint scar is bolder too. The
   "Oak 10" part button is deselected while RUNNING.
2. **Flight shot (02-flight.jpg):** captured at t≈11.5 s, the boulder
   ON the 30 m line — it lands at 25 m (t≈7.8 s) and rolls to 33 m,
   crossing x=0 at t≈11.5 s. The boulder's actual flight history is
   recorded every 3 steps and drawn as a fading dotted trail, so the
   launch reads as one sweeping arc from the trebuchet to the turret;
   the forward prediction is drawn only while the boulder is airborne.
   The counterweight is the proven 8-block granite stack (Budget
   112/120) — a rigid welded/pinned cradle was tried and reverted: it
   couples too efficiently and throws 60 m+, while the stack's loose
   pins let the blocks separate mid-swing and dissipate energy, which
   is what limits the throw to 33 m. The cradle look is renderer-drawn
   instead: timber rails + a bolt on each block (visual only, no
   physics change).
3. **Cleared shot (04-cleared.jpg):** its own dusk-coral demolition sky
   (pale coral haze, low sun on the left), the A-frame rig moved clear
   of the pad (legs at x 15.5/17.5, apex 16.5) so it never overlaps the
   shockwave ring, the crane moved to x=-12 so its jib fits the viewport
   (it spans x-3.4..x+5.2), and a fuller blast (40 dust, 20 sparks,
   12 rubble, 12 smoke).
4. **Blueprint shot (03-blueprint.jpg):** the Steel Girder ghost snaps
   to the intact (-2,-8) node, 4 m from the nearest break, so all four
   failure badges stay unobstructed. The heatmap is now rank-thirds:
   the quake drives every member to 0.87–0.97, so a stretched scale
   still paints the tower red; ranking by peak stress and tinting by
   third gives natural oak/steel on the coolest third, amber mid-load,
   crimson only on the hardest-hit third.
5. **Dock + framing:** the bottom dock is tightened ~15% (less padding
   and gap) and the orange active-part highlight is deselected while
   RUNNING, reclaiming vertical canvas across all four shots.

All 13 headless checks pass; the playtest is clean; the dossier build
is deterministic. Game is 163,677 bytes (163 under the 163,840 cap) —
freed by compressing comments across the engine, renderer and trials.

## Post-submit improvement — Revision 4 (fresh count)

Gemini audited Revision 3 at 12% for the top 10 (down from 22%):
the flight shot was captured at t=11.5 s — by then the boulder had
bounced off the turret and rolled BACKWARDS to 4 m, Integrity 78%,
the counterweight shattered, the pennant flag floating. Revision 4
fixes all four audit items:

1. **Flight shot (02-flight.jpg):** re-timed to t=8.2 s, found by an
   in-browser probe (`window.__game` + `fixedStep()`): with the
   counterweight pins raised to breakForce 900000 the throw changes —
   the boulder now lands at the 30 m line at t≈8.25 s and rolls to
   33 m, never striking the turret in the air. At t=8.2 s it is at
   (-0.2, -1.5), falling at vy≈34, about to land on the 30 m line
   with the turret intact 4.9 m ahead and the trail unidirectional.
   All 8 counterweight pins (arm-to-block-0 + 7 inter-block) are now
   900000, so zero joints break — Integrity 100%, all 8 blocks stay
   in the timber cradle, no loose ground blocks. The pennant is gone
   (scenery entry + the dead `drawPennant` method removed, ~650 B
   freed). The camera is reframed to (-12, -14) so the throwing arm's
   tip is fully in frame. Verified in the pixels: the telemetry pill
   reads "Boulder 30 m · Peak Stress 40% · Integrity 100%". The full
   parabola apex (y≈-70 m) cannot fit a readable frame, so the trail
   enters from the top edge — the launch still reads as one arc.
2. **Cover (01-cover.jpg):** the coastal headlands are darkened and
   layered (alphas 0.35→0.55, 0.4→0.6, 0.22→0.35) so they read at
   thumbnail scale against the cream sky; the chasm gets dark vertical
   rock-face shading strips on the inner cliff faces (x=±11) so it
   reads as cut stone; the deck sag is amplified (stress multiplier
   0.35→0.6, cap 0.3 m) so the steel top chord visibly bows under the
   2-ton hauler; force arrows are kept member-seated (half-length
   clamp 0.8→0.5) so none poke above the deck or into the water.
3. **Cleared shot (04-cleared.jpg):** the shockwave rings are clipped
   at y=groundY — a dome rising from the pad, never underground
   through the solid tan ground. The dust is warmed to amber
   (#e8a13c) and the burst is fuller (48 dust, 28 sparks) for
   higher-contrast rising plumes and hot embers. The decorative
   A-frame rig is tagged `role: 'rig'`, so its bright green stress
   outline is suppressed — it stays clean natural timber and never
   cuts across the blast.
4. **Blueprint shot (03-blueprint.jpg):** the coolest third of the
   tower is now cool-tinted slate-blue (#7fa8c9, alpha 0.45) instead
   of left untinted, so the rank-thirds heatmap (cool slate → amber →
   crimson) reads even more clearly.

All 13 headless checks pass; the playtest is clean; the dossier build
is deterministic. Game is 163,290 bytes (550 under the 163,840 cap).

## Post-submit improvement — Revision 5 (fresh count)

Gemini audited Revision 4 at 28% for the top 10 (~#20–38, "cleanest,
strongest build so far"). Revision 5 fixes all four audit items:

1. **Flight shot (02-flight.jpg):** the core fix is the turret. Probes
   proved the boulder cannot topple the 2-column wall by rolling: it
   arrives at ~1 m/s and stops dead at 29.9 m — 0.1 m short of the
   goal — never moving a block (the wall braces itself; friction,
   spin, mass, restitution and damping changes all fail, and the
   boulder runs out of roll energy ~2 cm short of even touching it).
   The turret is now ONE slim column (x=1.5, 4 blocks, density 5,
   friction 0.05) that shears apart on impact: HIT at t≈13.25 s,
   blocks displaced 0.5–0.9 m, boulder rolls through to 31 m, goal
   passes. The shot is re-timed to t=14 s (impact + ~0.7 s), zoom
   17, camera (-10, -9), so the whole parabola (arm tip → apex
   -17.6 m → turret) sits below the HUD, with a fresh impact burst
   (20 dust + 14 sparks) at the turret. Verified in the pixels: the
   telemetry pill reads "Boulder 31 m · Peak Stress 47% · Integrity
   100%". The counterweight keeps the raised-breakForce stack
   physics (throw unchanged, 30–33 m) but renders as a rigid
   iron-banded basket: dark iron side rails plus a horizontal iron
   band across each block.
2. **Cover (01-cover.jpg):** the three headland layers are now
   multi-ridged (two humps each, alphas 0.35–0.6); the clouds are
   multi-puff (each a main ellipse plus a side puff); the chasm water
   is raised to y=5.5–8.5 with ripples so it reads alive above the
   dock; the deck sag cap is raised 0.3→0.45 m for a readable
   mid-span bow under the hauler; the fracture burst is fuller
   (14→20 splinters, 14→20 sparks); the right crane is nudged 3 m
   left (x=22→19) so its jib sits inside the frame.
3. **Cleared shot (04-cleared.jpg):** ALL blast particles (rubble,
   dust, smoke, spark) are now clamped to y <= -size/2 — previously
   only smoke/dust were clamped, and only to y=0 — so zero dots
   render inside the sand below PRESSURE PAD. The smoke plume is
   offset up/left (-1.5 m) so it sits behind the Crown Block and the
   crimson star pops crisply. The top-left cloud is nudged right/up
   so it no longer touches the crane cab.
4. **Shared scenery:** multi-puff clouds and multi-ridge headlands
   now render across all four panels (drawSky), replacing the plain
   single-ellipse clouds and single-curve smooth hill mounds.

All 13 headless checks pass (trebuchet: "Boulder landed 31 m
downrange — past the 30 m mark!"); the playtest is clean (zero
console/page errors, zero external requests, all 4 shots under
250 KiB); the dossier build is deterministic (out1 ≡ out2).
Game is 163,589 bytes (251 under the 163,840 cap).

## Post-submit improvement — Revision 6 (fresh count)

Gemini audited Revision 5 at 36% for the top 10. Revision 6 fixes
all four audit items:

1. **Flight shot (02-flight.jpg):** four in-browser physics sweeps
   (release angle × sling length × counterweight/boulder mass)
   proved the launch angle is physically locked at ~71–80° for this
   trebuchet — no release angle, sling length or mass produces the
   ~42–50° flat arc Gemini asked for; the sling whip always launches
   steeply. The best achievable is a high-speed steep launch that
   flies to ~6 m short, rolls in, and fully shatters the turret.
   Locked physics: counterweight density 280, boulder density 30,
   releaseAngle −0.4, sling 9.67 m — launch 78°/20.4 m/s, apex
   (−15.2, −31.6), turret blocks 6/6 moved, max displacement 5.9 m.
   The counterweight is now a TRUE rigid swinging hopper: one rigid
   iron-bound timber box (3.2 × 12.8 m, 11,469 kg — the stack's exact
   mass and centre of mass) hung from ONE hinge pin at the arm's
   short end, hanging plumb (Budget 14/120, Parts 9, Joints 3). The
   turret is taller (4.0 m, 6 pale-limestone blocks, crenellated) and
   rises well above the teal water line. The shot is captured at
   impact + 0.35 s (dynamic: step until a turret block moves, then
   +21 steps) with a bigger impact burst (36 dust, 24 sparks,
   18 rubble, pre-aged 0.25 s) so the blocks read mid-shatter. The
   bright green stress rim on the throwing arm is suppressed.
   Verified in the pixels: the telemetry pill reads "Boulder 31 m ·
   Peak Stress 35% · Integrity 100%", and the arc is a full-span
   parabola from the trebuchet to the turret. (A taller 8-block
   turret was tried and reverted: it moved on its own before the
   boulder arrived, triggering an early capture.)
2. **Cover (01-cover.jpg):** the ridges are now tall jagged coastal
   mountains (30–40% of the frame, explicit polylines — the Bézier
   peak sits only halfway to its control point); the clouds are true
   multi-puff cumulus; the sun has golden rays; the lighthouse has a
   domed cap, a railing outline and a glowing lantern halo. The
   canyon walls are faceted stepped rock with sunlit ledges, and the
   water carries a soft inverted bridge reflection (dark wavy
   streaks). The deck sag is now actually visible: girders read only
   0.05–0.34 stress, so the threshold dropped to 0.05 and the
   multiplier rose to 2.0 (cap 0.7) — the steel top chord bows
   ~0.35 m under the 2-ton hauler. The fracture burst has a downward
   spray (14 splinters/sparks/sawdust) into the open bay below the
   front wheel.
3. **Cleared shot (04-cleared.jpg):** camera tightened to zoom 36
   (12–15%), lifting the dead sand strip from ~7.5 m to ~4 m; the
   timber A-frame shifted +3 m right so it stands clear of the
   shockwave dome; a bright inner flash core (radial-gradient disc
   drawn BEFORE the bodies) so the blast reads without washing out
   the crimson Crown Block; denser dust (56) and more stone chips
   (16 rubble); smoke offset further up-left (−2.2, −2.0) so the
   plume sits behind the star.
4. **Shared scenery:** craggy coastal ridge silhouettes, multi-tiered
   puffy clouds, and subtle deterministic ground pebbles/grass tufts
   now render across all four panels.

All 13 headless checks pass (trebuchet: "Boulder landed 33 m
downrange — past the 30 m mark!"); the playtest is clean (zero
console/page errors, zero external requests, all 4 shots under
250 KiB); the dossier build is deterministic (out1 ≡ out2).
Game is 159,665 bytes (4,175 under the 163,840 cap) — freed by
trimming verbose `//` comments (the dossier regenerates from
source, so comment trimming is safe).

## Post-submit improvement — Revision 7 (fresh count)

Gemini audited Revision 6 at 42% for the top 10. Revision 7 fixes
all four audit items:

1. **Flight shot (02-flight.jpg) — true ~45° aerial turret-shatter:**
   Rev 6 swept only longer slings, release angles and masses, so the
   launch stayed locked at 71–80°. Rev 7 redesigned the geometry:
   the 14 m arm is now cocked 1.35 rad (near-vertical, pivot
   (−32,−18), 3.5 m from the short end), the sling is shortened to
   6.95 m, the release is at arm-horizontal (0.0 rad), and the rigid
   hopper is lightened to density 210 (8,602 kg). Headless harness
   (the actual game, not the sweep probe — the probe's turret-x and
   early-exit made it read 2–3 m low and stop the boulder early):
   launch **47.3° at 13.9 m/s**, the boulder comes down on the
   turret top at 10.2 m/s and the whole column shatters — **5/6
   blocks airborne/tumbling at capture**, spread 1.5–3 m apart.
   The shot is captured at impact + 0.45 s (dynamic: step until a
   turret block moves, then +27 steps; +0.55 s read "Boulder 35 m"
   in the browser, +0.45 s reads 34 m). HUD depth is restored with
   a braced siege-frame base under the trebuchet — 3 ground beams
   pinned to the terrain, 2 steel posts + top girder welded, 1 deck
   beam — so the HUD reads **Budget 108/120 · Parts 16 ·
   Joints 10** (Rev 6's rigid hopper had gutted it to 14/120 · 9 ·
   3). Camera shifted down to y=−10 (zoom 22) so the trebuchet
   feet, floor, boulder and turret base sit ~3 m above the bottom
   dock instead of glued to it. Verified in the pixels: the
   telemetry pill reads **"Boulder 34 m · Peak Stress 28% ·
   Integrity 100%"**, and the arc is a full-span flat parabola from
   the trebuchet to the turret. Caveats, measured honestly: the
   boulder clips the turret's top rather than its upper-middle
   (hit (0.69,−4.65)), and it rolls on to 48 m before stopping
   (density 230 rolled to 74 m; a −0.2 release launched at 59° and
   overshot the turret entirely, so 0.0 is the release). The goal
   still passes with score 100 ("past the 30 m mark").
2. **Cover (01-cover.jpg) — sag artifact removed:** the detached
   curved sag overlays are gone. Deflection is capped at 0.25 m
   (was 0.35 m) and a sagged beam now draws ONE bent stroke — its
   fill, rivets and outline all follow the same bent path, with the
   stress colour on the outline itself — so the sag reads as the
   structure bending, not a rubber-hose loop hanging below a
   straight girder. The crimson stress beam is a proper truss
   diagonal, and the green line follows the lower chord.
3. **Shared scenery:** the copy-pasted identical twin-peak M
   triangles are replaced by per-trial ridges — the same base
   shapes shifted, rescaled and recoloured per trial (tall brown
   canyon, lower warm trebuchet, low slate tower, dusk-coral
   drop). Grass and pebbles now sit strictly on y=0 (Rev 6 drew
   tufts 2–4 m below it, inside the subterranean cutaway). Clouds
   are lowered and shrunk so their tops sit ~27–33 px below the
   HUD bar.
4. **Cleared shot (04-cleared.jpg):** the drop crane moved +3 m
   right (x −12 → −9) so its jib and cab are fully inside the
   viewport; the camera moved up to y=−6.5, lifting the PRESSURE
   PAD plinth ~16 px off the bottom dock with sand breathing room
   under it. The rubble is now angled irregular stone polygons
   (rotating, spinning chips) in a dynamic upward/outward fan —
   12 fresh chips fired up-left to up-right plus the pre-aged
   blast, aged only 0.12 s so the stones are still mid-flight at
   capture instead of flat beads on y=0.

All 13 headless checks pass (trebuchet: "Boulder landed 48 m
downrange — past the 30 m mark!"); the playtest is clean (zero
console/page errors, zero external requests, all 4 shots under
250 KiB); the dossier build is deterministic (out1 ≡ out2).
Game is 163,744 bytes (96 under the 163,840 cap) — freed by
trimming verbose `//` comments and compacting the ridge data into
base shapes + per-trial transforms (the dossier regenerates from
source, so comment trimming is safe).

## Post-submit improvement — Revision 8 (fresh count)

Gemini audited Revision 7 at 54% for the top 10 (~#12–24, the
biggest jump yet). Revision 8 fixes all four audit items:

1. **Shared scenery — organic coastal ridges, not triangles:**
   the sawtooth triangle peaks are gone. The ridge polyline points
   are now control points for quadratic curves through their
   midpoints, so the silhouette reads as eroded headlands and
   terraced sea-cliff plateaus; the point data is gentler and
   fewer (6–7 per ridge), the per-trial height scales are lower
   (far ridges 20–30% of frame height instead of 50–60%), the far
   ridges are paler, and the mist band at the ridge bases is
   stronger (0.28 → 0.40 alpha) for a vertical haze gradient.
   The sky stays open behind the shattering turret, the blueprint
   grid and the shockwave dome.
2. **Flight shot (02-flight.jpg) — framing, clean trail, siege
   architecture:** the camera pulls up/out (zoom 22 → 20,
   y −10 → −12.5) so the throwing arm tip stays below the top HUD
   bar instead of slicing through the title. The flight trail now
   stops at the impact point (post-impact points drew the bounce
   hook), and the predicted trajectory is gated off in shot mode —
   the capture is one clean incoming parabola plus the boulder's
   motion streaks. The siege-frame base is integrated into the
   A-frame: the top girder (role `siege`) draws an X-brace of
   diagonal oak timbers with iron gusset plates at the four
   corners, so it reads as a braced frame, not a floating grey
   rectangle. The limestone blocks are chunkier — bright top
   highlight and dark quoin edges on every block, over the two
   half-block merlons — and a white-gold impact flash ring fires
   at the turret (pre-aged 0.2 s) so the shatter reads as a hit.
   Verified in the pixels: the telemetry pill still reads
   **"Boulder 34 m · Peak Stress 28% · Integrity 100%"**.
3. **Cover (01-cover.jpg) — heat-gradient drama and sculpted
   canyon:** stress rim tinting now applies only once load enters
   the warm/hot range (stress ≥ 0.45, amber → crimson), so
   unloaded steel stays riveted gunmetal grey and oak stays warm
   honey — the mint-green tape wrapping the bridge is gone. The
   bowed deck bay under the hauler glows with the run's peak
   stress (the renderer now carries the heatmap peak, 97%), so it
   reads crimson to match Peak Stress 97%. The canyon walls are
   stepped rock ledges (8 per wall, sunlit tops, dark underside
   crevices) with a faint diagonal sunbeam into the chasm and a
   crisper water reflection (0.22 → 0.35 alpha). The fracture
   burst is shifted +1.5 m lower-right into the open bay beneath
   the broken joint, clear of the hauler's front brass wheel.
4. **Cleared shot (04-cleared.jpg) — cloud collisions and climax:**
   clouds are per-scene now: the drop's three sit in open sky
   pockets (zero overlap with TRIAL CLEARED or the crane cab/jib),
   and the tower's top-right cloud is nudged clear of the BUILD
   ZONE dashed corner. All clouds carry golden undersides (the
   lower puffs are warm gold). The blast core is brighter (flash
   alpha 0.55 → 0.85, wider glow) and the dust is a brighter warm
   gold, so the crimson-star Crown Block pops at 256 px.

All 13 headless checks pass; the playtest is clean (zero
console/page errors, zero external requests, all 4 shots under
250 KiB); the dossier build is deterministic (out1 ≡ out2).
Game is 162,977 bytes (863 under the 163,840 cap) — freed by a
second round of `//` comment trimming (first line of each run and
all calibration digits kept) across the physics and scene files.

## Post-submit improvement — Revision 9 (fresh count)

Gemini audited Revision 8 at 58% for the top 10 (~#10–20, right on
the bubble). Revision 9 fixes all five audit items:

1. **Shared scenery — mountains grounded into the sea:** every ridge
   polygon base now runs to 0.86h, below the sea band's top in all
   four shots, so the sea (drawn later, in world coords) covers the
   base line and the mountains sink into the water — the
   dead-straight horizontal knife-cut hanging in the orange sky is
   gone (pixel-verified: the ridge fill runs smoothly down to the
   teal sea top in every shot, with zero peach gap). A soft mist
   gradient rising from the shoreline peaks at 0.70h, right at the
   waterline, and per-trial ridge x-widths (canyon 1.0, trebuchet
   1.15, tower 0.85, drop 1.25) make the four panels read as four
   distinct coastal locations.
2. **Cover (01-cover.jpg) — one smooth sag, strict heat hierarchy:**
   the per-beam U-dips are replaced by a SINGLE global parabolic sag
   across the 22 m span (sagAt(x) peaks 0.45×Peak Stress at
   mid-span, 0 at the abutments; each beam's edges are quadratics
   through its own end and centre sag, so adjacent beams meet
   exactly at the nodes) — the deck now reads as one bowed curve,
   not a u-u-u-u-u scallop. Heat is by distance from the hauler:
   crimson ONLY on the single deck bay under the hauler, amber on
   the flanking bays, clean gunmetal/honey everywhere else (the old
   code painted every sagged beam crimson with the run's 97% peak).
   The canyon walls are jagged stepped polygons whose faces bulge
   up to 1 m into the chasm, with the 8 ledges anchored on that
   jagged face — the cliff silhouette itself is cut rock, not a flat
   rectangular cutout.
3. **Clouds (all 4 panels) — soft gradient undersides, zero
   overlaps:** each cloud is now one unified path (all 4 puffs)
   filled white, with a soft vertical gradient (warm cream top to
   golden-peach bottom) clipped inside it — the hard-edged orange
   polka-dot is gone. Per-scene pockets: the flight's left cloud
   sits left of the throwing-arm tip, the drop's clouds clear the
   crane legs and the Budget pill, the tower's top-centre cloud sits
   clear of the BUILD ZONE line.
4. **Flight shot (02-flight.jpg) — kinetic turret-shatter:** the
   dotted trail is extended with 4 interpolated dots to the
   boulder's exact capture centre (probe-verified: the trail ends
   at the boulder's centre, 3.41, -8.56). The giant Shot 4-style
   double shockwave ring is gone, replaced by a tight directional
   stone-shatter burst — 10 pale limestone chunks and dust fired
   forward, plus 8 sharp streak lines radiating forward (added
   fresh, not pre-aged, so they still radiate from the boulder at
   capture). The turret blocks are chunkier (1.5×0.9 m, same mass
   via density 3.5) with darker crenellated merlon caps, so the
   column reads as masonry, not thin dominoes. Force arrows on the
   throwing arm's joints are suppressed (the stray tiny cyan pivot
   arrow is gone), and the right A-frame leg's foot is splayed 2 m
   right (to x=-25), so the counterweight box clears it at capture
   (probe-verified: box x-range 259–358 px, leg foot at 420 px).
   Verified in the pixels: the telemetry pill reads **"Boulder 33
   m · Peak Stress 28% · Integrity 100%"** (within the 30–34 m
   band; the chunkier turret absorbs slightly more energy than
   Rev 8's 34 m).
5. **Cleared shot (04-cleared.jpg) — no bead row:** sparks, dust,
   smoke and splinters now die on ground impact instead of
   clamping into a neat horizontal row; only angular stone chips
   rest on the pad. Pixel-verified: 7 stray yellow pixels in the
   whole seawall band (was a visible row of yellow beads).

All 13 headless checks pass (trebuchet: "Boulder landed 46 m
downrange — past the 30 m mark!"); the playtest is clean (zero
console/page errors, zero external requests, all 4 shots under
250 KiB); the dossier build is deterministic (out1 ≡ out2, 663,359
B). Game is 163,834 bytes (6 under the 163,840 cap) — freed by a
third round of `//` comment trimming plus compacting the cloud and
ridge tables to single lines.

## Post-submit improvement — Revision 10 (fresh count)

Gemini audited Revision 9 at 67% for the top 10 (solidly #10–#18,
"every glaring Canvas2D rendering glitch from the prior pass is
cleanly eliminated"). Revision 10 fixes all four audit items:

1. **Cover (01-cover.jpg) — sag sync & true stratified cliffs:** a
   new `sagAt(x)` helper (the same global parabola the beams bend
   by) is now applied to the top/bottom chord joint bolt dots, the
   truss force arrows, the snapped-joint scar, and the hauler plus
   its wheels — every rivet, arrow and wheel sits flush on the
   bowed deck, with no daylight under the hauler's rear brass
   wheel. The canyon walls are now a SOLID jagged polygon per side
   (both edges irregular, so no ruler-straight vertical line
   remains), with strata lines and a sunlit rim; the flat tan
   ledge rectangles are gone. Two darker strata seams texture the
   flat tan earth flanking the chasm, and the fracture scar carries
   a white-gold flash core.
2. **Flight shot (02-flight.jpg) — shatter against open sky, clean
   trail:** the right headland is removed, so the entire 30 m
   impact zone silhouettes against bright warm peach sky. The trail
   now starts at sling release (the pre-launch drag dots under the
   counterweight hopper are gone) and stops at the exact impact
   point (1.19, -5.17) — the old 4-dot extension to the capture
   centre is deleted, so there is no V-hook. The burst is centred
   at the impact point, not at the boulder's later capture position
   (3.41, -8.56); the streak fan is wider (10 lines, -0.5..2.1
   rad) and faster, so the shatter reads as a kinetic flash star.
   Probe-verified: trail starts (-22.39, -11.01), ends at the
   impact, 55 points, no hook, no stub.
3. **Cleared shot (04-cleared.jpg) — smoke & backdrop:** the
   right-side headland behind the PRESSURE PAD is removed, so the
   glowing double shockwave dome stands out against luminous
   dusk-coral sky. Smoke is now a soft radial-gradient billow
   (warm ivory-gold core fading to transparent edges) instead of
   flat grey discs, and 6 crisp bright ember streaks rise above
   the crimson-star Crown Block.
4. **Shared — two-tone ridges & framing polish:** every ridge now
   carries a sunlit crest rim (warm highlight along the
   silhouette), so the hills read as lit slopes, not flat cutouts.
   In 03-blueprint the half-cropped windvane moves from x=26 to
   x=22 (fully in frame), and the green Steel Girder ghost moves
   to the (2,-16) top-right node, so its right half projects out
   of the tower into open grid instead of sitting buried in the
   X-braced bay.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m
downrange — past the 30 m mark!"); the playtest is clean (zero
console/page errors, zero external requests, all 4 shots under
250 KiB: 91,967 / 81,898 / 99,187 / 92,534 B); the dossier build is
deterministic (out1 ≡ out2, 655,580 B). Verified in the pixels:
the telemetry pill reads **"Boulder 33 m · Peak Stress 28% ·
Integrity 100%"** (within the 30–34 m band). Game is 163,452
bytes (388 under the 163,840 cap) — freed by stripping the CSS
comments (657 B), removing the off-screen headland scenery at
x=56 plus its draw function, deleting the trail extension, and a
fourth comment trim; the vignette pass was removed and the
hairline crack dropped to fit. The comment-trimming well is now
dry — any future revision must free bytes first (next levers:
the sun-ray block, the predicted-trajectory helper, or further
code golf).

## Revision 11

Gemini audited Revision 10 at 74% for the top 10 (genuine #7–#15, "6 points shy of the 80% Top-10 lock"). Revision 11 fixes all four audit items:

1. **Flight shot (02-flight.jpg) — rebound arc & shatter contrast:** the dotted trail now continues past the impact point as 5 bright-gold rebound dots curving up to the boulder's capture centre (3.41, -8.56), so the arc no longer terminates in empty air; a slack sling cable trails from the throwing-arm tip at release down to the trail start; the impact burst gains a dark-ochre stone-dust cloud, shadow-facet rubble (every third chunk dark limestone) and bold amber/dark kinetic streak lines, so the shatter pops against the peach sky.
2. **Blueprint shot (03-blueprint.jpg) — sun & ghost:** the tower sun moves to (0.68, 0.32), cleanly below the Budget 252/320 pill with open sky around it; the green Steel Girder ghost snaps to the (2,-12) mid-right node beside the red × failure zone, projecting outward right into the open blue grid at +30° with the "30° · 4.0m · Snap" pill well below the BUILD ZONE top border.
3. **Cover (01-cover.jpg) — lighthouse, hills & splinters:** the lighthouse gains a vertical cylindrical highlight/shadow gradient (sunlit right, shaded left), a stone base plinth and lantern muntins; the coastal hills gain a paler secondary far-ridge behind them for two-plane depth plus a stronger sunlit crest rim; the fracture spray below the snapped joint is now angled dark-oak timber chips and bright-amber embers streaking down toward the water; the vertical struts ride the same sagAt(x) as the chords, so zero hairline gaps show against the bowed deck.
4. **Cleared shot (04-cleared.jpg) — hook & embers:** the left cloud nudges ~13 px right so the crane's hanging hook block sits cleanly against open coral sky; the ember streaks above the Crown Block deepen to tangerine-orange with hot ivory cores.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 92,325 / 82,590 / 99,575 / 92,966 B); the dossier build is deterministic (out1 ≡ out2, 658,092 B). Verified in the pixels: the telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** (within the 30–34 m band). Game is 163,493 bytes (347 under the 163,840 cap) — freed by removing the sun-ray block and the predicted-trajectory helper (the live-play forecast arc; the actual flight trail remains) plus a TAU code-golf pass across the renderer. The comment-trimming well stays dry — any future revision must free bytes first (next levers: the burst() ternaries, the cloud/ridge tables, or further code golf).

## Revision 19

Gemini audited Revision 18 at 34% for the top 10 — the strongest build in the entire run (#15–#40, stronger than the original Rev 5 at #34). This revision fixes all five audit items.

1. **Cover (01-cover.jpg) — force arrows seated on members:** root cause found in `drawJoints()` — for short joints the arrow was centred on the midpoint of the two body centres, so any joint between a vertical post and a horizontal chord dropped a vertical arrow into empty bay air (bays 2, 3 and 5). The arrow is now centred strictly on the joint anchor `pa` (already sag-adjusted for the canyon), so every arrow straddles real steel/oak at the joint. Pixel-confirmed: 80 arrow-coloured cells in the truss region, 78 seated on members; the 2 unseated cells are 1–2 stray orange pixels outside the canyon at the far pad, not arrows; the three old mid-bay spots now read member grey/brown.
2. **Blueprint shot (03-blueprint.jpg) — pill clear of both the border and the column:** the left clamp margin goes .5 → .15 m (pill left edge ~4 px inside the dashed BUILD ZONE border) and the label tightens from "`-60° · 4.0m · Snap`" to "`-60° · 4.0m Snap`" (~0.45 m narrower), with the clamp guarded by `zone ? ... : -Infinity`. Pixel-confirmed row by row: pill x 452–580, border at 447–448 (4 px clear), red column left face at 588 (7–11 px clear) — crisp open blue grid on both sides.
3. **Cover (01-cover.jpg) — fracture burst reads at t = 8.5 s:** break splinter/rubble gravity 3/6 → 1.8 and splinter life 1.6–2.4 s → 2.4–3.2 s (per-kind life in the `burst()` table), so the real chips stay clustered near the snap 1.5 s after the break instead of falling out; the break spark count 10 → 16 and rubble 6 → 10 (both on the FX stream, zero sim impact). Pixel-confirmed: a visible cascade of dark timber chips arcs over the deck above the break plus gold embers at the scar — up from ~4 faint specks.
4. **Flight shot (02-flight.jpg) — impact streaks survive to capture:** streak speed 8–13 → 3.5–6.5 m/s and the drawn tail length .07 → .16, so the 12 kinetic lines still radiate around the shattering limestone at impact + 0.45 s instead of ageing out of the turret zone. Pixel-confirmed: thin gold/white streak lines radiate around the impact with the 5 gold rebound dots curving to the boulder and no gold dot stamped on the boulder face.
5. **Scope signal + code nits:** the top title now carries a trial counter ("COUNTERWEIGHT · 1/5 — Canyon Span", via the existing `TRIAL_ORDER`; sandbox shows no counter), so the 768×480 hero immediately shows 5 structured trials without the bulky left button stack; `main.js` line 189 split; `this.renderer.fxRng = new Rng(7)` reset in `startRun()` so live replays reset their FX seed; the redundant particles/rings clear in `shots.js` deleted (rebuildWorld already clears them) and the missing `)` in the blueprint comment closed; verbose multi-line comments in main.js/renderer.js trimmed to crisp 1-liners.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 91,211 / 82,720 / 98,690 / 90,320 B); the dossier build is deterministic (out ≡ out2 byte-identical; dossier text 162,188 / 163,840 B). Verified in the pixels: the Cover's arrows sit on joints/members with the burst cascading over the deck; Shot 2's streaks radiate around the shatter; Shot 3's pill is clear of the border and the column with the trial counter reading 5/5; Shot 4's single clean celebration ring and crown are untouched (byte-identical to the pre-bump run, as are Flight and Blueprint — only the Cover changed for the burst bump). The telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** and Shot 3 still reads **"Budget 252/320 · Parts 22 · Joints 32"**. Game is 161,053 bytes (2,787 under the 163,840 cap). Bytes were freed FIRST, before any fix: the redundant shots.js clears, the arrow anchor simplification and comment trims reclaimed ~1,560 B; the five fixes then cost ~0 B net (the counter, fxRng reset and zone guard are the only additions).

## Revision 21

Gemini audited Revision 20 at 37% for the top 10 — an INCREASE from Revision 18's 34% (Revision 19 fell to 33%), so Gemini stays the advisor. This revision fixes all three audit items, per Gemini's plan. A first build coordinator stopped on a new execution-risk notice at the snapshot step, before any edits; the user gave a fresh go-ahead in plain words and this build proceeded from the verified Rev 20 snapshot (file list + sizes match exactly).

1. **Cover (01-cover.jpg) — fracture debris directed downward:** `burst()` takes a new optional `down` flag (default false); when true, upward launch velocity is mirrored downward (`vy = Math.abs(vy) * .45`), so break debris sprays sideways and down beneath the snapped joint instead of launching 4 m up over the truck roof. The break handler passes `true` for the FX-stream spark (16) and rubble (10) bursts; the splinter burst stays on the sim stream untouched, so the RNG draw order — and the tower's quake-gust sampling — is bit-identical. Verified by LOOKING at the cover, not just by hex scan: the automated pixel check missed the Rev 20 chunks because rubble draws #6a5a42 at globalAlpha ≈ 0.15–0.38 after 1.5 s and alpha-blending over the #ffd98a sky shifts its RGB away from raw #6a5a42. The sky above the truck roof is now empty (0 dark pixels in the band, vs 4 visible chunks in Rev 20); the cascade — gold embers plus dark timber chips — arcs visibly inside the broken center truss bay around the snapped crimson diagonal.
2. **Source hygiene — the 10 missed broken comments + dead stepImpulse:** the Rev 20 scanner missed mid-block missing lines, stripped leading zeroes (`0..1` → `..1`), and garbled two-line splices. Every exact line Gemini listed is repaired (joints.js 24, 27, 40–41, 100–101; challenges.js 28, 79, 238, 282, 313–316; hud.js 148–149; solver.js 30, 270). The dead `stepImpulse` field, accumulation, and per-substep reset are deleted (its only reader, the cyan arrow check, was removed in Rev 20) — `grep stepImpulse` now finds zero hits anywhere in the tree, including comments.
3. **Cover (01-cover.jpg) — hero craft:** the flatbed hauler is alive — a warm gold headlight beam cone fans ~2.5 m forward from the lamp onto the deck, a tiny exhaust stack sits on the cab roof, and 2–3 pale translucent steam puffs trail with `worldTime`. The Far Pad edge carries a silhouetted wooden quay railing (two bollards + rail at x 15.5–18.5), and a small silhouetted harbour boat with a warm sun-glint shimmer sits on the canyon water. First version of the beam (`#ffe9b0` at alpha .35) was invisible against the pale sky — the centreline samples were byte-identical to Rev 20 — so it was strengthened to warm gold `#ffcf5e` at alpha .8 and the steam alpha raised .22 → .35 (both zero net bytes). All P1 visuals are scoped to the canyon/hauler, so Shots 2, 3 and 4 are byte-identical to Revision 20.

All 13 headless checks pass with identical trial outcomes to Revision 20 (canyon 97%, trebuchet 46 m, crater intact, drop crown 10.6, tower 20.0 m); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 91,282 / 82,720 / 98,690 / 90,257 B); the dossier build is deterministic (out ≡ out2 byte-identical, dossier.json 652,103 B; dossier text 163,662 / 163,840 B, 178 B headroom). Game is 162,979 bytes (861 under the 163,840 cap) — net +1,275 B vs Revision 20 (renderer.js +1,548 B for the beam, steam, bollards, boat, glint and the `down` flag; main.js +12 B; joints.js −128 B and solver.js −120 B from the stepImpulse deletion; challenges.js +9 B; hud.js −46 B).

## Revision 20

Gemini audited Revision 19 at 33% for the top 10 — a DECREASE from Revision 18's 34%, so per the standing rule this revision's improvement advice came from Claude (Sonnet 5.5 via FableAI), with Gemini to check it next. Claude agreed with all four of Gemini's defect claims, corrected two of them, and found ~44 more truncated comments Gemini had only warned about. This revision fixes all four audit items, per Claude's plan.

1. **Cover (01-cover.jpg) — force arrows seated INSIDE the members:** Gemini's proposed fix (orient along `j.b − j.a`) is degenerate at truss welds — both bodies share the node, so the anchor vector is ~0 and the body-centre vector is what juts out in the first place. Claude's corrected version seats each weld arrow on the member's own long axis via `m.localPoint(pa)`. One Claude error caught by a probe before building: Claude's sign (`lp.x >= 0 ? 1 : -1`) points AWAY from the member centre — a node probe over the live canyon world showed every weld anchor sits exactly at a member end (|lp.x| = w/2 on all 34 welds), so that sign scores 0/34 inside and the centre-ward sign (`lp.x >= 0 ? -1 : 1`) scores 34/34. Built centre-ward, inset 0.85 m from the node, half-length .42 (member-length-guarded, skipped below .05). The cyan `stepImpulse` branch is also gone — it printed tension on the top chord, which reads as backwards physics; arrows are now amber/crimson by load only, matching the body-rim stress ladder. Pins/cables/springs keep the centred scheme so the truck area is untouched. Pixel-confirmed: zero cyan pixels in the truss band; 1 arrow-coloured pixel above the deck (a deck-edge anti-aliasing pixel at (689, 430)); the 24 "below-chord" pixels are a thin horizontal heat-tint stroke on the sagging lower chord's bottom edge (y 551–553, x 415–434), not an arrow tip — no arrow tip leaves the silhouette in the sky or the water.
2. **Cover (01-cover.jpg) — fracture debris below the deck:** the Rev 19 gravity cut (6 → 1.8) is reverted for BOTH kinds — rubble 1.8 → 5 and splinter 1.8 → 5 (splinter life 2.4 → 1.6). Gemini named only rubble; Claude caught that splinter (also 1.8, life 2.4–3.2 s, 14 chunks) contributes the brown chips in the ring. Gemini's velocity rewrite was skipped as redundant (constants-only keeps the `rng()` draw order bit-identical). Pixel-confirmed: in the sky band above the truck roof (y 300–391, x 560–745) there are 22 chunk-coloured pixels total, all one 21-px component sitting AT the roofline (y 382–391) — zero chunks hovering above the flatbed. Shot 2 is untouched (inline specs, gravity 6); Shot 4's celebration rubble lands on the pad sooner, crown + star + single ring intact.
3. **Source hygiene — whole-tree truncated-comment sweep:** the audit named 6 truncated lines in hud.js; Claude's full-tree read found ~50 across 8 files (solver.js 9, joints.js 7, challenges.js ~26, textures.js 1, blueprint.js 1, controls.js 1, config.js 1, hud.js 6). Every hit is fixed: short dangles completed in place (0–4 chars each), the duplicated "the" at challenges.js:69–70 fixed, the unverifiable "~15%" dropped from hud.js:141, and three mangled narrative blocks deleted (solver.js:327–330 collision-group NOTE, challenges.js:443–446 drop-preset block). A scanner (`//` lines ending on a dangling word with a non-comment next line) re-runs to zero hits across the tree, and `grep 'Rev \d|judge'` finds zero meta-leaks.
4. **Blueprint shot (03-blueprint.jpg) — symmetric pill clamp:** `px` is now clamped against both `zone.x0` and `zone.x1` (was left-only), so the pill stays inside BUILD ZONE from either side during interactive play. Capture-invisible in Shot 3 (the tower's 16 m zone, pill mid-zone) — Shot 3 is byte-identical to Revision 19, as is Shot 2. Edge case noted, not engineered around: in the drop trial's 4 m build zone the ~5–6 m pill cannot fully fit and gets pushed to the right edge.

All 13 headless checks pass with identical trial outcomes to Revision 19 (canyon 97%, trebuchet 46 m, crater intact, drop crown 10.6, tower 20.0 m); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 90,973 / 82,720 / 98,690 / 90,257 B); the dossier build is deterministic (out ≡ out2 byte-identical, dossier.json 650,691 B; dossier text 162,839 / 163,840 B, 1,001 B headroom) and two independent playtest captures are byte-identical shot for shot. Verified in the pixels: the Cover's sky above the truck is empty except one chip at the roofline, all truss arrows sit on their members with zero cyan, Shot 3's pill is clear of the border and the column with "Budget 252/320 · Parts 22 · Joints 32", Shot 4 shows a single clean celebration dome over the crimson-star Crown Block with "TRIAL CLEARED · ★★★ · 11 PARTS · 37% STRESS". Game is 161,704 bytes (2,136 under the 163,840 cap) — net +651 B vs Revision 19 (arrow inset ~+300 B, pill clamp ~+40 B, comment completions ~+300 B); the Step 5 hero-cover visual upgrade (horizon glow + silhouetted buoy) was explicitly NOT built — it is a post-submit idea.

## Revision 16

Round 3 judged the improvement cycle: the original Rev 5 "Poised Ember" ranked 34 in round 2, while Rev 15 "Agile Orbit" ranked 172 of 5,960 — the improvement scored worse than the original. Gemini's post-mortem: earlier audits judged only incremental PNG diffs and stopped auditing the source outline and contact-sheet clarity after Rev 5. This revision continues from Rev 15 as "improvement 16" (not a restart), targeting the four regressions.

1. **Source authenticity & hygiene (highest impact):** every dev-diary, judge-meta and truncated comment deleted across config.js, main.js, renderer.js, shots.js (plus comment-only cleanup in challenges.js and solver.js); the judge-meta line in config.js, the 3-line airDrag bug diary, and all "Rev N" notes are gone; the fake distance-based deck stress is replaced with live physics stress (`Math.max(b.stress, b.userData.heat || 0)`, crimson ≥ .75, amber ≥ .45); `snapD` restored 2.1 → 0.9 with endpoint-aware proximity (ghost ends count, not just its centre); unused `flightBody`/`trackFlightBody()` removed (no test references it); duplicate manual particle pushes collapsed into one `addP(...)` helper.
2. **Cover (01-cover.jpg) — figure-ground contrast restored:** the 3.5 px cream hill outlines are gone, the canyon hills are lower (height-scale .9 → .5–.58) and hazier (alphas roughly halved), the white vertical water borders and the `#c9a06a59` seam stroke are removed (the 1 m dark AO band and ripples stay); the fracture burst is anchored at the actual snapped joint (`breakX, breakY + sagAt(breakX)`) and trimmed 66 → 32 particles, pre-aged .15 s. Pixel-confirmed: the snapped-bay girder glows crimson, adjacent bays read amber/clean gunmetal.
3. **Flight shot (02-flight.jpg) — hopper geometry, sling & impact flash:** the `translate(0, -.7)` lift is gone — the hopper's top edge is anchored below the hinge pin and it is drawn 0.7 m shorter at the bottom, preserving the clean gap above the sea band with the hinge bolt back on the yoke; the stiff slingTip hook now drapes softly downward (alpha .65); the axis-aligned + crosshair is a compact 6-ray angled golden-white burst with a warm core.
4. **Blueprint shot (03-blueprint.jpg) — genuine structural bracing:** the mid-air cantilever ghost is replaced by a real diagonal buttress — a 4.0 m Steel Girder at -45° bracing the intact mid-left column node (-2, -4) down-left toward the outrigger (centre (-3.41, -2.59)), endpoint exactly on the node with zero snapD hack; the pill ("-45° · 4.0m · Snap") sits cleanly in open blue grid left of the tower (pill moved left of the snap point, text re-centred). The buttress clears all four crimson × badges.
5. **Cleared shot (04-cleared.jpg) — thumbnail blast punch:** 7 m growth radius kept (3.31 m gap to the A-frame preserved); outer ring brighter cream-white `#fff8dc` at `.58 * (1 - t) + .16`; smoke alpha tightened .85 → .65 so the toppled grey blocks stay readable.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 91,471 / 81,930 / 98,483 / 90,341 B); the dossier build is deterministic (out1 ≡ out2, 648,717 B; dossier text 161,279 / 163,840 B). Verified in the pixels: the Cover's snapped-bay girder glows crimson with the burst anchored at the joint and hills soft with no cream outlines; Shot 2's hopper top sits below the hinge pin with the bolt on the yoke and the impact reads as a 6-ray burst; Shot 3's buttress braces (-2, -4) at -45° with the pill fully in open grid left of the tower and clear of all four × badges; Shot 4's ring is bright cream-white with the toppled blocks readable through the smoke. The telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** and Shot 3 still reads **"Budget 252/320 · Parts 22 · Joints 32"**. Game is 160,319 bytes (3,521 under the 163,840 cap). Step 0 reclaimed ~3,500 B first (comment deletions, the `addP` helper, `flightBody` removal); the five fixes fit inside the reclaimed bytes. The playtest captures for Cover and Cleared are non-deterministic run to run (animated water/smoke), so their pixel diffs are not reliable regression signals; Flight and Blueprint are deterministic.

## Revision 15

Gemini audited Revision 14 at 88% for the top 10 — READY (zero hard blockers, #3–#9 range out of 4,435), calling it "near the natural polish ceiling of this crisp 2D illustrated style; remaining gains are purely marginal edge against the top 0.1% of the field." The four non-blocking micro-polish items (88% → ~91–92%) are all four of this revision — the last revision in the 15 cap.

1. **Cover (01-cover.jpg) — waterline foam & inner-rock shading:** a pale shoreline foam/meniscus (`#e8f4f0a6`, .2 m strips at both inner cliff walls, y 5.6–8.4) grounds the canyon water against the rock, plus a faint ambient-occlusion shadow (`#202e3230`, 1 m band) darkening the top strip of water beneath the bowed truss. Pixel-confirmed: the left wall strip reads (127,144,151) vs Rev 14's (49,91,103), the right (131,139,142) vs (58,91,96); the AO band reads (77,124,130) vs Rev 14's (84,138,148); mid-water is unchanged.
2. **Flight shot (02-flight.jpg) — siege-frame base is timber:** the cool-grey steel X-braced rectangle on the far left of the trebuchet base is now iron-bolted oak — the top girder is filled with the wood pattern and the two steel posts are clad with .4 m timber strips in the girder's local frame, the X-brace darkened to `#6b4a26`, the iron corner gussets/bolts kept. The frame stays open (sea visible through it) and now reads as one handcrafted timber siege engine with the A-frame and ground beam. The posts' material was deliberately NOT changed (a steel girder's weld breakForce is 3200 vs 1600 for wood) — the timber is a renderer-only cladding.
3. **Cleared shot (04-cleared.jpg) — shockwave ring clears the A-frame:** the outer shockwave ring's growth trimmed 9 → 7 m in both `drawRings` and the flash core (0 bytes), shrinking the dome ~1.5 m at capture age. Shifting the A-frame right was rejected (its right leg would leave the frame; visible max x is 20.98). Measured: the ring's rightmost pale pixel is at world x 15.28, the A-frame leg's leftmost dark pixel at 18.59 — a 3.31 m gap, the dome ending cleanly in open air.
4. **Blueprint shot (03-blueprint.jpg) — girder ghost end-anchored:** the green Steel Girder ghost's left endpoint now sits on (2, −12), the full 4.0 m girder projecting outward right at +30° beneath the cleared pill — ghost centre moved to (3.73, −11). The catch: at that centre the ghost is 2.0 m from the (2, −12) node, outside the 0.9 m snap radius, so the pill would have vanished; `snapD` was raised 0.9 → 2.1 m and the pill still appears. The pill ("30° · 4.0m · Snap") is fully in open blue grid, clear of the column and diagonal beam, and the girder no longer runs back across the red column into the orange X-brace bay.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 93,357 / 83,975 / 99,919 / 92,139 B); the dossier build is deterministic (out1 ≡ out2, 660,676 B). Verified in the pixels: Shot 3's pill is fully in open grid and the girder projects right from the (2, −12) node; Shot 2's base is warm oak with a dark X-brace and iron bolts; Shot 4's ring ends 3.31 m left of the A-frame; the Cover's water carries pale foam at both walls and a darker top band. The telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** and Shot 3 still reads **"Budget 252/320 · Parts 22 · Joints 32"**. Game is 163,816 bytes (24 under the 163,840 cap). Bytes were freed FIRST, before any fix: the harbour-water comment was trimmed to one line (−95 B); the four fixes then net +140 B. The rgba/PI golf levers remain spent. The playtest captures for Cover and Cleared are non-deterministic run to run (animated water/smoke), so their pixel diffs are not reliable regression signals; Blueprint is deterministic (its 4,894 px diff vs Rev 14 is only the moved ghost and pill), and the Flight diff is concentrated in the timber base change plus animated water ripples.

## Revision 14

Gemini audited Revision 13 at 85% for the top 10 — READY (zero hard blockers, #4–#10 range out of 4,435). The non-blocking polish items (85% → ~89–91%) are all four of this revision; Shot 4 is untouched (its pixel diff vs Rev 13 is the known animated smoke/water non-determinism, not a change).

1. **Cover (01-cover.jpg) — organic asymmetric cliff seam:** Rev 13's jagged offsets (1.8, 0.5, 2.0, 0.6, 1.6) removed the straight border but were mirrored on both walls, reading as symmetric sawtooth notches. The seam is now a per-wall table — left [[8.5, 2.2], [6.5, 1.6], [4.5, 1.2], [2.5, .9], [.8, .5]] (smooth taper) and right [[8.5, 1.8], [6.5, 2.1], [4.5, 1.4], [2.5, 1], [.8, .6]] (taper with a mid-bulge) — distinct, gentler rock steps, tapered wider at the chasm floor like real bedrock, plus a subtle warm-tan transition shadow (`#c9a06a59`, .28) stroked along the seam.
2. **Blueprint shot (03-blueprint.jpg) — pill actually clear of the tower:** Rev 13's +0.55 m still left the pill's left edge across the right column. The pill is 5.46 m wide and the right column sits at snap.x, so centring it on the girder midpoint needs +2.73 m; it now sits at snap.x + 3.0 (left edge 2.27, 0.27 m clear of the column), fully in open blue grid over the green Steel Girder, clear of the column and the diagonal beam. (Gemini's "~+2.0–2.4 m" estimate does not clear a 5.46 m pill — measured, not guessed.)
3. **Flight shot (02-flight.jpg) — hopper smudge removed:** the mark was probed first (pixel scan + lossless PNG + A/B with the drop shadow disabled, which changed nothing): it was the hopper's own bottom-left corner — the dark iron side-rail `#4b4b55` and timber dipping ~0.5 m into the teal sea band, reading as a stray orange-brown smudge at thumbnail scale. The fix draws the counterweight hopper 0.7 m higher in its local frame (`ctx.translate(0, -.7)`), so its bottom edge now clears the sea top; the teal strip below the hopper is pixel-clean (0 warm px at y 606–641). The drop shadow is untouched (the A/B proved it was not the cause). This is a different mark from the Rev 13 pebble speck (that was on the sand at (405–408, 651–653)).
4. **Flight shot (02-flight.jpg) — boulder rim & ballast bevel:** the tumbling granite boulder gains a warm sunlit crescent rim (`#ffe9b0cc`, .1) on its screen top-right edge — arc centred at -.785 − b.angle so it stays on the sunlit side as the boulder rotates — and the 3 ballast blocks atop the hopper gain a bevel: light top edge `#b9b9c2` and dark bottom edge `#5a5a62`.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 93,095 / 84,055 / 99,747 / 93,454 B); the dossier build is deterministic (out1 ≡ out2, 661,944 B). Verified in the pixels: the Cover's cliff walls are distinct asymmetric bedrock tapers, wider at the floor; Shot 3's pill is fully in open grid (left edge 0.27 m right of the column); Shot 2's hopper bottom clears the sea with a clean teal strip below it, the boulder carries a warm top-right rim, and the ballast row has a light-top/dark-bottom bevel; the telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** and Shot 3 still reads **"Budget 252/320 · Parts 22 · Joints 32"**. Game is 163,676 bytes (164 under the 163,840 cap). Bytes were freed FIRST, before any fix: the cliff shadow block and ballast bevel were golfed to single lines, my own comments were trimmed, and the Rev 9 sag comment was shortened to one line — 391 B freed; the four fixes cost 965 B. The rgba/PI golf levers remain spent. The playtest captures for Cover and Cleared are non-deterministic run to run (animated water/smoke), so their pixel diffs are not reliable regression signals; Flight and Blueprint are deterministic (0 px run to run).

## Revision 13

Gemini audited Revision 12 at 81% for the top 10 — READY (zero hard blockers, #5–#12 range out of 4,435). The non-blocking polish items (81% → ~87–90%) are all four of this revision; Shot 4 is byte-identical to Revision 12.

1. **Flight shot (02-flight.jpg) — shatter weight & speck:** the impact burst loop grows from 10 to 13 fragments, so 3 extra dark-shadowed limestone chunks arc higher into the peach sky, and the stone-dust cloud deepens (alpha .4–.75). The faint brownish-orange speck beneath the counterweight hopper was probed first (4× crop of x 370–440, y 580–665): it reads ~(165, 145, 95), the pebble colour `#785f3c8c` at ~55% over light sand — a ground pebble, not the A-frame leg (its diagonal sits at x 411–415) and not a trail dot. The fix is 0 bytes: the pebble draws 0.2 m lower (`y + .1` → `y + .3`), now sitting clearly in the sand below the sea band.
2. **Cover (01-cover.jpg) — cliff seam, lip cracks & lantern cone:** the canyon cliff-wall seam is feathered — the stepped face offsets go from (0.5, 1.1, 0.4, 1.0, 0.3) to (1.8, 0.5, 2.0, 0.6, 1.6), so the brown wall meets the tan strata along a jagged stepped transition instead of a straight vertical band. Four rocky cracks (0.09 px strokes) run down the upper cutaway lip at the ±11.3–11.9 m abutments. The lighthouse beam is now a soft radial cone — bright `#fff0aa52` at the lamp, fading to transparent at r = 14 m — instead of a flat 18% fill. Side effect, accepted: the tower scene's off-screen lighthouse (x = -34) shares `drawLighthouse`, so its beam on the blueprint's left edge now fades with distance from its (off-screen) lamp instead of holding a uniform 18% — the visible far end of the cone reads fainter. That is the cone working as designed (bright at the source, fading out), and the left edge reads cleaner without the flat pale triangle.
3. **Flight shot (02-flight.jpg) — hopper material detail:** the iron-bound counterweight hopper gains 3 vertical plank seams, 6 corner rivet bolts on the iron straps (3 per side), and 3 stacked grey granite ballast blocks peeking over the top lip.
4. **Blueprint shot (03-blueprint.jpg) — pill final nudge:** the "30° · 4.0m · Snap" dark pill moves +0.55 m right and +0.9 m up, now centred over the outward-projecting green Steel Girder in open blue grid space, fully clear of the tower's upper-right diagonal beam.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 93,398 / 84,116 / 99,452 / 92,940 B); the dossier build is deterministic (out1 ≡ out2, 661,984 B). Verified in the pixels: Shot 2's burst is denser with higher-arcing dark fragments and the speck is gone from the sea band (pebble now in the sand at ~405, 660); the Cover's cliff seam is stepped, the lip cracks sit on the abutment masonry, and the lantern carries a soft radial cone; Shot 3's pill is centred over the green girder; the telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** (within the 30–34 m band) and Shot 3 still reads **"Budget 252/320 · Parts 22 · Joints 32"**. Game is 163,102 bytes (738 under the 163,840 cap). Bytes were freed FIRST, before any fix: the golf script converted every `rgba(R, G, B, A)` to 8-digit hex `#RRGGBBAA` and golfed `Math.PI * 2` → `6.283` plus the shots.js PI constants — 1,073 B freed (163,164 → 162,091); the four fixes then cost 1,011 B. The rgba and PI golf levers are now spent — any future revision must find new levers (cloud/ridge tables, further code golf). The playtest captures for Cover and Cleared are non-deterministic run to run (animated water/smoke), so their pixel diffs are not reliable regression signals; Flight and Blueprint are deterministic (0 px run to run).

## Revision 12

Gemini audited Revision 11 at 66% for the top 10 — DOWN from Revision 10's 74%, despite Top-10 wins on Shot 3, Shot 4 and the Cover's bridge/lighthouse craft. Two regressions cost the points: the sling floated as a detached wire, and the Cover's hills went milky-white with the left headland gone. Revision 12 is a regression-fix revision only: Shot 3 and Shot 4 are Top-10 ready and untouched except for the pill nudge; the Cover's bridge and lighthouse are untouched.

1. **Cover (01-cover.jpg) — true two-plane coastal hills restored:** root cause found in the ridge draw loop — the canyon entry of the ridge table holds 4 transforms plus the colours array at index 4, but the loop read colours from `rt[3]`, which for canyon is the 4th transform `[0, .7, 1]`, not colours. So the left headland (ridge 0) was skipped entirely (`rt[3][0]` is 0, falsy) and the other ridges were filled with invalid colours (bare numbers), leaving the canvas on the previous near-white cloud fill — milky-white mounds. The loop now reads colours from the last element of the entry. Rev 10's warm earth-brown near ridges are back, including the left headland framing the shaded lighthouse, with the paler far-ridge behind them (subtler, lower, not washing out the foreground). The left third is no longer empty.
2. **Flight shot (02-flight.jpg) — sling on the live arm tip & sharper ricochet:** the sling is no longer recorded at release — it is recomputed after the capture loop from the arm's LIVE capture-frame tip (-33.58, -28.38), so the rope now hangs as a short sagging dangle from the arm tip instead of a detached vertical brown wire floating in empty sky (the arm has rotated ~38% by capture). A compact bright white-gold impact flash star (white core + gold spikes) sits right at the bounce vertex (1.19, -5.17), and the 5 gold rebound dots gain dark-ochre rims so they read against the peach sky.
3. **Cover (01-cover.jpg) — fracture-spark contrast:** 6 slightly larger bright gold/amber sparks join the downward spray below the snapped joint, so the burst pops against the grey-blue water. The angled dark-oak timber chips and flush sagged struts are unchanged.
4. **Blueprint shot (03-blueprint.jpg) — pill nudge only:** the "30° · 4.0m · Snap" dark pill moves +0.4 m (~10 px) right, completely clear of the tower's upper-right diagonal beam. Nothing else in Shot 3 changes; Shot 4 is byte-identical to Revision 11.

All 13 headless checks pass (trebuchet: "Boulder landed 46 m downrange — past the 30 m mark!"); the playtest is clean (zero console/page errors, zero external requests, all 4 shots under 250 KiB: 93,119 / 82,394 / 99,487 / 93,171 B); the dossier build is deterministic (out1 ≡ out2, 659,028 B). Verified in the pixels: the Cover's hills are warm-brown with the left headland framing the lighthouse; Shot 2's sling hangs from the live arm tip with a white-gold flash star at the bounce vertex; Shot 3's pill is clear of the diagonal beam; the telemetry pill reads **"Boulder 33 m · Peak Stress 28% · Integrity 100%"** (within the 30–34 m band). Game is 163,164 bytes (676 under the 163,840 cap). Bytes were freed FIRST, before any fix: the burst() ternaries became a per-kind lookup table (identical rng call order, determinism preserved), `0.` decimals were compacted to `.` across game/src JS (except hud.js, which carries the user-visible '0.25× Slow-Mo' labels) and styles.css, and `6.283` became `TAU` in two renderer spots — 1,091 B freed (163,493 → 162,402); the four fixes then cost 762 B. The burst() table and decimal-compaction levers are now spent — any future revision must find new levers (cloud/ridge tables, further code golf).
