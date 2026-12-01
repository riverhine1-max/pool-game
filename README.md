# Rail Club — 8-ball pool

A 2D 8-ball pool game with real cue-sports physics, a four-level AI opponent, and a walnut-and-brass look.
No build step, no dependencies: it's plain ES modules.

```bash
npm start            # serves http://localhost:5173
npm test             # physics, rules and AI tests (Node 20+)
```

Any static file server works too (`python3 -m http.server`). Modules need http, so opening `index.html`
straight from disk won't work.

## Playing

| Action | Mouse + keyboard | Touch |
|---|---|---|
| Aim | move the mouse; the cue follows it | drag on the table |
| Precise aim | hold `Shift` while moving, or mouse wheel / `←` `→` | the ◄ ► buttons |
| Shoot | **hold the button** (power builds, aim locks), **release** to shoot | hold **SHOOT** and release, or drag the power bar |
| Cancel a charge | right-click or `Esc` | |
| English / spin | drag the dot on the cue-ball pad (double-click resets) | |
| Chalk | click the chalk bar or press `C` (low chalk + big english risks a miscue) | **CHALK UP** |
| Place cue ball (ball in hand) | click a spot, or `Space` to keep it where it is | tap |
| Call the 8-ball pocket | click a pocket (otherwise it picks the one you're aiming at) | |
| Pause / settings | `Esc` | menu button |

On a mouse the controls sit on the table's own rails so the table can fill the window.

Modes (top right): **Pool Pool** turns the table into a shallow pool (ripples from every ball, water drag).
**Wavepool** adds a wave machine whose swells push moving balls around.

## Rules

WPA-style 8-ball: open table after the break, groups assigned by the first legally pocketed ball, fouls give the
opponent ball in hand (behind the head string only after a scratch on the break), 8-ball on the break is spotted,
and the 8 must be pocketed in the **called pocket** once your group is cleared. Fouls: scratch, no ball hit, wrong
ball first, hitting the 8 first on an open table, no rail after contact, illegal break (< 4 balls to a rail and nothing
pocketed). Losing the 8: early, wrong pocket, with a scratch, or after a wrong first contact.

## Opponents

Each level has its own error model and how deeply it looks ahead. Measured over 80 random mid-game layouts per
level (`tests/ai.test.js` reproduces this), share of *attempted pots* that went in:

| Level | Name | Pots made |
|---|---|---|
| 1 | What's a Scratch? | ~36% |
| 2 | Local Bar Champ | ~53% |
| 3 | Pool Shark | ~77% |
| 4 | World Champ | ~96% |

The AI finds ghost-ball shots for every ball and pocket, simulates its best candidates in the real physics engine
(several powers and spins) to choose position, measures how wide the real pocketing window of its chosen shot is, and
scales its execution error to that window. Hard and World Champ also play safeties and kick shots.

## Physics

`src/physics/engine.js` is event-driven: ball-ball, rail, rail-knuckle and pocket events are found by exact time of
impact, so there's no tunnelling at break speed and results don't depend on frame rate (tested).

* Cloth: sliding friction until the contact point stops slipping, then rolling resistance; english (z-spin) decays
  slowly. A stun shot leaves exactly 5/7 of its speed when it starts rolling.
* Ball-ball: restitution 0.95 with Coulomb friction between the balls, giving cut-induced throw and spin transfer.
* Rails: after Han (2005), including the cushion contact height, speed-dependent restitution and friction, so running
  and reverse english, topspin and draw change the rebound.
* Cue: tip offset gives follow, draw and english; elevation gives masse curves.
* Regulation 9 ft table, 2¼" balls, knuckled pocket jaws.

Tests check known results (90° rule, follow/draw, throw direction, rail rebound falling with speed, energy never
increasing, determinism, step-size independence).

## Layout

```
src/physics/   constants, table geometry, engine
src/rules/     rack, 8-ball rules
src/ai/        opponent
src/render/    table art, per-pixel ball shader (numbers and stripes really roll), cue, aim guides
src/game/      controller, water (Pool Pool / Wavepool), settings
src/audio/     procedural WebAudio sound (no asset files)
src/ui/        HUD and stylesheet
tests/         node:test suites
```

## Not done yet

* 9-ball and other game types (the engine is rack-agnostic; rules and AI are 8-ball only).
* AI bank shots (it plays kicks and safeties, but not deliberate bank pots).
* Online play, shot replays, stats screen.
* The working title "Rail Club" is one string in `index.html` and `src/ui/style.css` away from anything else.

Display font: Oswald (SIL Open Font License, in `assets/fonts`).
