# Rail Club — 8-ball and 9-ball pool

A pool game with real cue-sports physics, a lit 3D billiards room, a four-level AI opponent, and a camera
that moves through the room between screens. Plain ES modules plus Three.js; no build step for development.

```bash
npm install          # three.js (runtime) and esbuild (only for the one-file build)
npm start            # http://localhost:5173
npm test             # physics, rules (8-ball, 9-ball, practice) and AI tests, Node 20+
npm run build        # dist/rail-club.html: one file (JS, CSS, fonts, AI worker inlined), opens from disk
```

## The room and the cameras

One persistent room (walnut table with real pocket cut-outs, brass lips and diamonds, napped cloth, leather
chesterfield, brass lamps, cue rack, a second table in the distance). Five named cameras live in
`src/world/views.js`:

| View | Camera | Notes |
|---|---|---|
| `menu` | low, beside the near rail, balls 1 and 9 large | shallow depth of field |
| `select` | square-on to the wooden sign board | the board's HTML controls are projected onto the 3D board |
| `cues` | close, the cue lying diagonally across the felt | camera stays still while you change finishes |
| `gameplay` | **orthographic overhead** | still for the whole match; the room is not even drawn |
| `results` | low, beside the winning pocket | the 8 or the 9 at the pocket lip |

Moves are eased (about 0.8 s into the board, 1.1 s into the overhead view). Moving into gameplay is a dolly-zoom:
the lens narrows while the camera rises, so the perspective frame converges on the orthographic one and the
hand-over has no jump. `prefers-reduced-motion` makes every move a short fade.

## Playing

| Action | Mouse + keyboard | Touch |
|---|---|---|
| Aim | move the mouse; the cue follows it | drag on the table |
| Precise aim | hold `Shift` while moving, or mouse wheel / `←` `→` | the ◄ ► buttons |
| Shoot | **hold the button** (power builds, aim locks), **release** to shoot | hold **SHOOT** and release, or drag the power bar |
| Cancel a charge | right-click or `Esc` | |
| English / spin | drag the dot on the cue-ball pad (double-click resets) | |
| Chalk | click the chalk bar or press `C` | |
| Place the cue ball | click a spot, or `Space` to keep it | tap |
| Call the 8-ball pocket | click a pocket (otherwise it picks the one you aim at) | |
| Pause | `Esc` or the menu button | |

Modes: **8-ball**, **9-ball**, **Practice** (free table). Matches are race-to-N (default 3). Settings hold both
player names, opponent level, race length, aim guide, sound, graphics, **Pool Pool** and **Wavepool**
(a water table with ripples and drag, and a wave machine that pushes moving balls), and the cue collection.

Rules are WPA-style. 8-ball: open table, groups from the first legal pocket, called pocket for the 8, spotted 8 on
the break. 9-ball: lowest ball first, the 9 wins on any legal shot, a 9 pocketed on a foul is spotted.

## Opponents

Share of *attempted pots* that went in, over 80 random mid-game layouts per level (`tests/ai.test.js`):
What's a Scratch? ~36%, Local Bar Champ ~53%, Pool Shark ~77%, World Champ ~96%. The AI simulates its best
candidates with the real physics engine, measures how wide the pocketing window of its chosen shot really is, and
scales its execution error to that window. **It runs in a Web Worker**, so thinking never costs a frame.

## Performance

Overhead gameplay draws about 70 draw calls and 80,000 triangles per frame (shadow pass included; it was 116 and 153,000). Only balls and the cue cast shadows,
the room is skipped from the overhead camera, and the AI is off the main thread. Quality adapts: **Graphics: Auto**
steps from High (MSAA, bloom, 2x pixels) to Medium to Low if frames stay slow. Force a tier with Settings or `?q=1..3`.

## Physics

`src/physics/engine.js` is event-driven (exact time of impact for balls, rails, knuckles and pockets), with
sliding/rolling/spinning cloth, ball-ball throw, Han-style cushions (contact height, speed-dependent restitution),
and cue strikes with english, follow, draw and masse. Tests check known results (90° rule, 5/7 roll onset,
follow/draw, throw direction, energy never increasing, determinism, step-size independence).

## Layout

```
src/physics/   constants, table geometry, engine
src/rules/     racks, 8-ball, 9-ball, practice
src/ai/        opponent (ai.js), worker, client
src/world/     Three.js room: table, balls, cue, room, cameras, post-processing, procedural textures
src/render/    scene3d (3D + 2D guide overlay), the old 2D renderer (fallback when WebGL is unavailable)
src/game/      controller, water, settings
src/audio/     procedural WebAudio
src/ui/        HUD and stylesheet
tests/         node:test suites
```

## Known gaps

* The reference table is wider than a regulation 2:1 table. Playing proportions are regulation (physics and pocket
  geometry depend on them), so the overhead frame fills about 84% of the width where the reference fills about 94%.
* Assets are procedural (generated geometry and textures), not modelled in Blender: Blender is not available in
  the build environment and a zero-asset single file was a goal. The textures are good but not photographic.
* Frame times were measured here only on a software renderer; use Graphics: Auto or Low on weak machines.
* No online play, replays or stats screen. AI plays kicks and safeties but not deliberate bank pots.

Display font: Oswald (SIL Open Font License, in `assets/fonts`).
