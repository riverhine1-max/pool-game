# Rail Club — 8-ball and 9-ball pool

A pool game with real cue-sports physics, a lit 3D billiards room, a four-level AI opponent, and a camera
that moves through the room between screens. Plain ES modules plus Three.js; no build step for development.

```bash
npm install          # three.js (runtime) and esbuild (only for the one-file build)
npm start            # http://localhost:5173
npm test             # physics, rules (8-ball, 9-ball, practice) and AI tests, Node 20+
npm run build        # dist/rail-club.html: one file (JS, CSS, fonts, AI worker inlined), opens from disk
```

## Screens and the cameras

Startup shows a **loading shot** (a low camera behind the 8-ball, the brass lamp over the far rail) rendered from the
real room while everything else is built: all four venues, their card art and the shaders. Its three brass dots are a
CSS animation (a seamless 1.2 s loop that keeps moving while the main thread is busy). When the game is ready the
loading shot crossfades to the **main menu**: the camera eases a few inches along the walnut rail and settles into the
reference framing, the wordmark fades in, then Play, Two Players, Practice, Settings; a brass underline glides to the
focused item and a little dust drifts under the lamp.

Flow: **Play** (vs computer) → game select (8-ball / 9-ball) → **Choose Difficulty** → low-angle arena entrance →
straight-overhead play → results. **Two Players** asks for both names, then goes to game select and **Choose Arena**.
**Practice** goes straight from the menu to the overhead table.

Each difficulty is a venue (`src/world/arenas.js`): Club Rookie in the Walnut Room (teal cloth, walnut rails, brass),
League Regular in the Break Room (brick, ebony rails, nickel), Pro Challenger in the Pro Hall (royal blue, black rails,
chrome, a light frame and blue-lit tiers), World Champ in the Championship Arena (stands, banner, trophy, ring of
spotlights, gold). The cards are real renders of each room's entrance shot. The overhead view shows a painted floor
plan of the venue around the table (`src/world/venueArt.js`) that fades in as the camera lands.

| View | Camera | Notes |
|---|---|---|
| `loading` | low behind the 8-ball | held still; drawn before anything else is built |
| `menu` / `menuStart` | low, beside the near rail, balls 1 and 9 large | shallow depth of field; `menuStart` is a few inches along the rail |
| `select` | square-on to the wooden sign board | the board's HTML controls are projected onto the 3D board |
| `entrance` | low, over the rack, per arena | held still for a beat, then the dolly-zoom to the overhead |
| `cues` | close, the cue lying diagonally across the felt | camera stays still while you change finishes |
| `gameplay` | **orthographic overhead** | still for the whole match; the room is not drawn, post-processing is skipped |
| `results` | low, beside the winning pocket | the 8 or the 9 at the pocket lip |

Moves are eased and timed on the wall clock, so a 0.8 s move takes 0.8 s at any frame rate. Moving into gameplay is a
dolly-zoom: the lens narrows while the camera rises, so the perspective frame converges on the orthographic one and the
hand-over has no jump. Camera moves always animate unless you pick **Camera moves: follow my system** in Settings and
your system asks for reduced motion (then every move is a short dip to black).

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

Modes: **8-ball**, **9-ball**, **Practice** (free table). Matches are race-to-N (default 3). Settings hold your name, race length, aim guide, sound, graphics, camera moves, **Pool Pool** and **Wavepool**
(a water table with ripples and drag, and a wave machine that pushes moving balls), and the cue collection. The computer gets a fresh random name each match; Two Players asks for both names.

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
