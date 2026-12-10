# Exploding Pool — 8-ball and 9-ball pool

A pool game with real cue-sports physics, a lit 3D billiards room, a four-level AI opponent, and a camera
that moves through the room between screens. Plain ES modules plus Three.js; no build step for development.

```bash
npm install          # three.js (runtime) and esbuild (only for the one-file build)
npm start            # http://localhost:5173
npm test             # physics, rules (8-ball, 9-ball, practice) and AI tests, Node 20+
npm run build        # dist/exploding-pool.html: one file (JS, CSS, fonts, AI worker inlined), opens from disk
```

## Screens and the cameras

Startup shows a **loading shot** (a low camera behind the 8-ball, the brass lamp over the far rail) rendered from the
real room while everything else is built: all four venues, their card art and the shaders. Its three brass dots are a
CSS animation (a seamless 1.2 s loop that keeps moving while the main thread is busy). When the game is ready the
loading shot crossfades to the **main menu**: the camera eases a few inches along the walnut rail and settles into the
reference framing, the wordmark fades in, then Play, Two Players, Practice, Settings; a brass underline glides to the
focused item and a little dust drifts under the lamp.

Flow: **Play** (vs computer) → game select (8-ball / 9-ball) → **Choose Difficulty** → low-angle arena entrance →
straight-overhead play → results (the overhead lifts off the table and swings down to the winning ball). Every step is a camera move in the one room: the menu camera slides along the rail for
the names screen, glides to the sign board, then to a walnut wall and round table behind the difficulty cards. Start Match
zooms the chosen card to fill the screen; the card is a render of that arena's entrance shot (and the first rack is seeded
to match), so it hands over to the live 3D entrance with no cut, then holds, then orbits up into the overhead. **Two Players** asks for both names, then goes to game select and **Choose Arena**.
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
| `players` | the menu camera a little further along the rail | names screen |
| `select` | square-on to the wooden sign board | the board's HTML controls are projected onto the 3D board |
| `picker` | a dark walnut wall, a brass sconce, the edge of a round table | the Choose Difficulty cards sit over it |
| `entrance` | low, over the rack, per arena | held still for a beat, then the dolly-zoom to the overhead |
| `cues` | close, the cue lying diagonally across the felt | reached by a glide from the menu or game select; still while you change finishes |
| `gameplay` | **orthographic overhead** | still for the whole match; the room is not drawn, post-processing is skipped |
| `results` | low, beside the winning pocket | the 8 or the 9 at the pocket lip |

Moves are eased and timed on the wall clock, so a 0.8 s move takes 0.8 s at any frame rate. Moving into gameplay is an
orbit-style dolly-zoom: the camera swings up over the table while the lens narrows (hiding the ceiling and fading the props that hang over the table), so the perspective frame converges on the orthographic one and the
hand-over has no jump. (An earlier version flew the camera straight up through the ceiling and showed black frames.) Camera moves always animate unless you pick **Camera moves: follow my system** in Settings and
your system asks for reduced motion (then every move is a short dip to black).

## Powers, cues and progression

Four powers, nothing else (`src/physics/powers.js`, `src/game/powers.js`). Each charges on its own from legal pots and trick shots
(bank, combination, double or triple pocket), is spent on use, and only one can be used per shot. Loadouts are read when a match
starts and stay locked for it.

| Power | What it does |
|---|---|
| Explosion | On the cue ball's first *legal* object-ball contact, that ball sends out one short-range impulse (it can open a cluster, move either player's balls, or cause a scratch). Normal rules apply. |
| Ghost Shot | Pick one blocking ball before the shot; the cue ball passes through it once and collides normally afterwards. The first real contact must still be legal. |
| Pocket Pull | Pick a pocket; one moving legal ball near it is bent a few degrees toward the opening (the cue ball and the 8 or 9 are excluded). It never adds speed, and the ball still has to cross the normal pocket edge. |
| Second Chance | Undo your own resolved shot once per game (every rack of a race starts with all powers fresh), before the opponent shoots (a 4 s window is held open). It restores the table, turn, fouls, charge, XP and stats exactly; a shot that used another power, or a rack-ending shot, cannot be rewound. |

Cues: Classic Maple (with the wood finishes), Inferno (built-in Explosion), Voltage, Phantom (Ghost Shot), Frostbite, Gravity (Pocket Pull),
Royal. Each has one customisable power slot (no duplicate of its built-in). The **Cue Collection** is the carousel with the big cue preview;
the slot opens the **Power Locker** (the four-card layout lives only there). In a match only the equipped power and the built-in one show, as
small charge circles beside the English pad (`1` / `2` arm them, right-click disarms, `R` rewinds).

Progression is local (`src/progress/`): XP only from regular matches against the computer (Practice and two-player earn none). Per ball 10, bank 25,
combination 30, double pocket 50 or triple 100 (one per shot, each bonus once per shot), victory 150, flawless victory 300. Fouls earn nothing and a
rewound shot hands back everything it earned. Levels cap at 25. Unlocks: L3 Inferno and Explosion, L5 Hustler arena, L7 Voltage, L8 Second Chance,
L10 Elite arena, L12 Phantom and Ghost Shot, L15 Frostbite, L18 Gravity and Pocket Pull, L20 World Champ arena, L25 Royal and the Champion title.
Power tiers (I to III) arrive at fixed levels and only make small, capped changes (a slightly larger Explosion impulse or Pocket Pull bend, a little
faster charging). **Career** shows level, XP, matches, wins, losses, win rate, balls, trick shots, best streak, unlocks and the next reward.
Saves keep working across the rename; Shockwave becomes Explosion and removed powers are cleared from loadouts.

Difficulty is the opponent and the room: Rookie (Walnut Room, forgiving and generous aim help), Hustler (Break Room), Elite (Pro Hall, carries Explosion and
uses it situationally), World Champ (Championship Arena, carries Explosion and Pocket Pull, shortest aiming help). Table geometry and ordinary physics are identical everywhere.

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
(a water table with ripples and drag, and a wave machine that pushes moving balls). The **Cue Collection** is a button on the main menu (and a link on the game-select board): the camera glides down to the cue on the felt and glides back to where you came from. The computer gets a fresh random name each match; Two Players asks for both names.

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
src/audio/     WebAudio: music director, recorded table sounds, generated tones (assets in assets/audio)
src/ui/        HUD and stylesheet
tests/         node:test suites
```

## Known gaps

* The arenas are stylised procedural builds (generated geometry, canvas textures, crowd silhouettes), not photographic
  and not modelled in Blender. They are close to the references in layout and mood, not in finish.
* The overhead view shows about a quarter-metre of venue around the table (the table is about 80% of the width). Far
  more would need a smaller table on screen; the room there is a painted floor plan, not 3D.
* Rails are charcoal brushed metal or ebony, close to but not exactly the references' black rails; the corner and
  side pocket plates are rings, not the reference's large corner caps.
* Frame times were measured here only on a software renderer; use Graphics: Auto or Low on weak machines.
* No online play, replays or stats screen. AI plays kicks and safeties but not deliberate bank pots.

Display font: Oswald (SIL Open Font License, in `assets/fonts`).

## Settings, audio and credits

- **Settings** is the same walnut board as Choose Your Game: Settings on the main menu uses Play's camera move and timing, the controls fade into the wood as the camera settles, and Back or Done reverse the move. Tabs: Gameplay (Player 1 name, race to, aim guide), Display (camera moves, graphics), Audio (music volume, sound effects volume, ambience, mute all). Opened from a paused match it is the same board as a panel over the table and returns to the pause menu (the rack is untouched). Everything applies immediately and is saved in `localStorage`.
- **Music** (Kevin MacLeod, CC BY 4.0): "I Knew a Guy" on the menu and Cue Collection, then one track per arena: Rookie "Walking Along", Hustler "Backbay Lounge", Elite "Hard Boiled", World Champ "George Street Shuffle". One playback path with crossfades; each track is loop-crossfaded so it has no seam, and the arena tracks are loudness-matched. The track runs through pause, rack changes and rematch. Audio starts as soon as the page opens, over the loading screen, wherever the browser permits it. Browsers that block autoplay start it on the first press, touch or key.
- **Sounds** are bundled (no streaming). Credits for every asset (title, creator, source, license, edits) are in `assets/audio/CREDITS.md`, shipped beside the build, and in Settings > Credits.
- **Testing build**: `TEST_LEVEL` at the top of `src/main.js` starts every save at level 25 so all cues, powers and arenas can be tried. Set it to `0` to play the real progression.

- **Message slot**: every in-match tip and shot result appears in one fixed pill under the player names (FOUL and SCRATCH in copper, MISS in muted gold, TIP in soft teal). Shot results win over tips; Settings > Gameplay > Show Gameplay Tips hides the tips only.
- **Powers**: Ghost Shot and Pocket Pull pick their target automatically from your aim (the first ball in the line; the best pocket for the ball you are about to hit), so you aim, hold and release as usual. Click a pocket mouth to choose a different pocket.

- **Power effects**: the particles (sparks, embers, smoke, shards, shock rings, light spikes, ghost copies) are drawn on the GPU in the 3D scene by `src/world/fx3d.js` (two instanced draw calls, procedural shaders, no textures), driven by the recipes in `src/render/fx.js` and tied to real physics events. Explosions also shake the view and flash the table with a coloured light. Two Players is a plain game with no powers.

- **Power rules**: powers are not charged; they are ready from the start of a match and run out. Explosion, Pocket Pull and Second Chance are once per match. Ghost Shot is three uses a match, never on two of your shots in a row. No power can be used on the break. Pocket Pull reaches 0.47 / 0.53 / 0.60 m at tiers I / II / III. Practice gives every power, unlimited. A cue with nothing chosen for its slot starts with your first unlocked power.

- **Power Rules**: against the computer, Start Match on the game board flies the camera to the walnut wall for CHOOSE POWER RULES (Powers Off first and selected, then Powers On), and Start Match there flies it to the night windows for the opponent and arena cards. Back retraces the path. Two Players has no powers, so it skips Power Rules and goes straight to the maps; Practice always has every power. The choice is saved.

## Living arena backgrounds
- Each arena's overhead play area is a picture (Walnut Room, Break Room, Pro Hall, World Championship Arena) laid under the live table
  and scaled so the table sits on its marked spot; the picture continues under the table and covers the whole screen.
- `src/world/venuelife.js` animates them: flickering lamps, pendants and aisle lights as an additive light layer, and in the World
  Championship Arena an instanced crowd (a random half of the stands cheers for every ball that drops; the whole crowd cheers
  when the match ends, then the camera leaves the table for the win/lose shot).
- Powers On is locked until level 3 (the level of the first power).
- Returning to the main menu from a match or Practice retraces the move into a match: the camera lifts off the overhead and swings down into the menu framing.
- YOUR TURN / OPPONENT'S TURN card: grows from the middle of the table (200 ms), flips, holds 1.4 s, then shrinks into the name of the player whose turn it is (200 ms). Shown only when the turn changes hands and at the start of a rack, never in Practice, and it never blocks input.
- Pocket Pull holds up to 1, 2 or 3 balls at levels 1, 2 and 3.
- Arena light effects are deliberately calm: slow breathing glows and a gentle candle sway, no fast flicker or twinkle.

## Settings: Aim Assist, Calm Mode, Accessibility
- **Gameplay:** Aim Assist (Easy: full guide in every arena and a gentler opponent; Normal: as before; Hard: a short guide and a sharper opponent), Turn Card on/off, Shot Replays (All / Big Shots / Off; used by the replay step).
- **Display > Calm Mode:** one master switch with four parts (quiet arena lights, quiet crowd cheers, no screen shake, softer power flashes).
- **Accessibility:** colorblind-safe balls (patterns or high contrast, painted by `src/world/ballstyle.js` for the 3D balls, tray balls and the preview), large text, sound-off indicator, reduce flashing, high-visibility aim guides.
- Panes with more than four rows scroll with a fade hint at the bottom.

## Results stats, Daily Challenge, shot replays
- **Match stats** (balls potted, accuracy, longest run, best shot, win streak with your best, powers used) are tracked per match in `Game.matchStats` and shown on the results screen.
- **Daily Challenge** (`src/progress/daily.js`, puzzles in `dailyChallenges.js`): one fixed trick-shot puzzle per calendar day, three attempts, XP (80 / 120 / 160 by difficulty) plus a streak bonus (5% per streak day, up to 50%), a week strip and a history. Every puzzle was generated by `tools/genDaily.mjs`, which simulates thousands of shots to prove a solution exists (`tests/daily.test.js` re-checks them). In the room, DAILY CHALLENGE sits under PLAY; the camera glides right of the menu to a board on the south wall, START CHALLENGE orbits up into a one-table puzzle with its own HUD bar, and the result uses the results camera with a Challenge Complete / Out of Attempts panel.
- **Shot replays** (Settings > Gameplay > Shot Replays): every shot is recorded (ball positions, spin and events). Double or triple pockets, banks and combinations (or any pot on "All") play back in slow motion under letterbox bars with a scrub bar, speed badge (0.25x / 0.5x / 1x), Space / arrow / R / Esc keys, Replay Again and Continue; it carries on by itself after a moment.

## Save & Resume
- A match against the computer or a Two Players match is saved at the start of every turn (when the table is at rest), and when the tab is hidden or closed. It stores the ball positions and spin, rules, score, powers, XP so far and match stats (`src/game/savegame.js`).
- The main menu then shows **CONTINUE** at the top with a one-line summary (e.g. "8-BALL · ROOKIE · 1 – 0"). It fades to the saved arena and orbits up into the match at the start of the saved turn. A finished match clears the save; Practice and Daily Challenges are never saved; starting a new match replaces it.

## Opponent tuning and the spin preview
- **Spin preview:** with follow, draw or side spin dialled in on the spin pad (and the Pro guide on), a dotted cyan line shows where the cue ball goes after it hits the first ball. It is a short simulation of a copy of the table, redone only when the aim, spin, charge or table changes.
- **Opponent:** `tools/aimatch.mjs` plays headless AI-vs-AI racks to measure each difficulty. Breaks now come from the middle of the head string at ~95% power with a touch of follow (about 8% illegal, was ~30%). Strong opponents also check whether a miss would foul and whether a shot still works when the table is stepped another way, so they foul less. Medium and Easy racks are shorter (medium ~30 shots, was ~37; easy ~43, was ~49).

## Aiming: 3D view, zoom and fine control
- **3D button (or V)** moves the camera behind the cue ball and looks down the exact line the cue is pointing, with the ball and the cue still in frame and a 3D aim line, ghost ball and (with a spin dialled in) the cue ball's path after contact. It is a view you can play from: move the mouse to turn, hold to charge, release to shoot. The view returns to the overhead for ball-in-hand, game over, or any time you press the button again.
- **Zoom (magnifier button or Z)** eases the overhead camera in on the cue ball and the first thing it will hit, and back out when you shoot. It shares one mutable view with the pointer mapping, so aiming stays exact while zoomed (`Scene.setZoom`, `Scene3D._tickZoom`).
- **Fine aim:** the `◄ 342.5° ►` control under the spin pad (hold to repeat), mouse wheel, arrow keys; Shift makes every one of them finer. The readout is the aim angle in degrees.

## Pockets, breaks, look and performance
- A ball pocketed hard no longer shoots out of the cup: the drop animation caps its speed and is clamped to the pocket.
- The rack has sub-millimetre jitter, so breaks scatter like real ones instead of repeating one symmetric pattern.
- The cloth is shaded in its own shader (warm centre, shade toward the cushions) and a light vignette frames the screen: no extra draw calls.
- Weaker devices (few cores, low memory, touch with modest cores) start one quality step down, and a very slow device steps down faster. Quality still only goes down on its own; Settings > Quality overrides it.

## Power effects pass, and three new powers
**Looks (Phase 1 of `docs/POWERS_AUDIT.md`).** Explosion: white-hot flash, a fireball that runs white, yellow, orange, red, soot, a shockwave with a chalky dust ring, streaking sparks, long-lived embers, big lit smoke and a scorch mark on the cloth that stays for the shot. Ghost Shot: the cue ball turns to glass (see-through, cool rim), leaves a denser echo trail and cold mist, and rings ripple out as it passes through the blocker (palette is now cyan, not violet). Pocket Pull: the felt dips into a dark bowl around the pocket and rings slide in toward it, over the existing vortex and tractor streams. Second Chance: the clock is gone; the cloth drains of colour with scanlines, a tape bar runs back along the table and every rewinding ball leaves red/blue colour-split copies. Arming Explosion shows its blast reach around the first ball in line. An Explosion whose first contact is illegal now gives the use back.

**Availability.** Explosion and Second Chance are ready from the start of a match. Ghost Shot, Pocket Pull and the three new powers become available after your first turn (the button reads `READY AFTER YOUR FIRST TURN`).

**Opponents.** Rookie and Hustler carry no powers. Elite carries one, World Champ two, a different set each match (Elite: Explosion, Shield, Curve Shot or Swap; World Champ: a pair such as Explosion + Pull, Pull + Shield, Explosion + Swap, Curve + Pull). They use them by simple rules: Explosion to break up a cluster, Pull on a pot that is not a sure thing, Shield on the 8 once you are down to it (or the 9 near a pocket), Swap to trade a stranded ball of theirs for one of yours sitting at a pocket without spoiling their planned shot, and Curve Shot to bend around a blocker when there is no good straight pot (it searches for a bend that arrives at a ghost ball with the right heading; in a synthetic test the first contact was legal 99% of the time and it potted a ball of its own about 30% of the time).

**Pocket Pull rebalance.** It now helps hard pots instead of making them. It bends *moving* legal balls toward the pocket (a stationary ball no longer creeps in) with bend 5 / 7 / 9 degrees, pull 0.5 / 0.7 / 0.8 and reach 0.47 / 0.53 / 0.6 m. On pots missing the line by a wide margin the pot rate goes from 22% to about 42 / 58 / 71%; near misses go from 48% to about 64 / 75 / 81%. A test keeps tier I helping, the tiers climbing, and tier III under a sure thing.

**Sounds.** Curve Shot (rising electric zap), Shield going up (glassy chime), a Shield turning a ball away (metal clank) and Swap (two crossing sweeps) are generated tones, like the armed and Pull sounds. **Save and resume** now keeps a Shield that is still up.

**New powers** (all once per game, no use on the break, one power per shot, keys `5` `6` `7` in Practice):
- **Curve Shot** (level 5, built into the Voltage cue; bend 16 / 22 / 30 degrees). The cue ball's heading turns steadily as it rolls, a fixed angle per metre, so the bend does not depend on how hard it is hit, and stops at the first ball it touches. The key arms it bending right, a second press bends left, a third cancels. A dashed lime preview shows the exact path (`curvePath` is the same maths as the physics). The straight guide is hidden while it is armed.
- **Shield** (level 10, built into Frostbite; 1 / 2 / 3 balls). Click a ball (it starts on your ball closest to a pocket): nothing can pocket it until your opponent's next shot is over. The engine turns a shielded ball away at the pocket's mouth (`engine.shield`, a `shield` event) with a teal bubble and a spark ring. It never blocks your own shots.
- **Swap** (level 15, built into Royal; reach 1.0 m / 1.6 m / anywhere). Click two balls and they trade places on the spot; the shot then goes ahead. The cue ball cannot be swapped. The power is spent when the second ball is chosen and the following shot counts as using it (so Second Chance cannot undo it).

Tiers follow the usual levels (Curve 5/11/19, Shield 10/16/22, Swap 15/20/25). The Power Locker now has seven cards. Tests cover the bend angle and side, speed independence, the preview matching the real path, the shield turning a ball away, and the use/target rules.

## The Career wall
Career is now a place in the room, not a panel. Choosing it swings the camera round, away from the table, to the west wall directly behind the main-menu camera (`CAREER_VIA` bends the path out round the south side so it turns instead of spinning on the spot), where the Career board hangs. The wall is its own small Hall of Fame (`buildCareerWall` in `src/world/room.js`, deliberately not a copy of the Daily wall): midnight-blue wall with a gold diamond lattice, two freestanding glass trophy cabinets (walnut plinth and doors, solid sides, lit cornice, glass shelves with cups, a golden 8-ball and medals on ribbons), a walnut sideboard under the board with trophies on it, brass picture lights, and soft floor shadows so everything sits on the floor. The Career content (level, XP, stats, cues, seven powers, next reward) is laid out on the board in container units like the Daily board.

## Campaign (first build: the wall and the flow)
- **Menu:** CAMPAIGN is the new top entry. To keep the menu short, TWO PLAYERS and PRACTICE share one row under PLAY, and CUE COLLECTION and CAREER share another, so the menu has six lines (seven with Continue), one fewer than before.
- **The wall (`src/world/campaignwall.js`):** the south wall holds seven framed chapter windows (chapter 1 on the left as seen from the north), each with a brass picture light, nameplate, ball-topped posts, a swaying red rope, a brass rail on a marble base, and a trophy case at the end. A frame is covered by black velvet (locked), uncovered and lit (current), or sealed with a gold wax seal over a greyed portrait (beaten). The rival portraits are embedded (`src/campaign/portraits.js`, 122 KB).
- **Everything animates (the owner's rule, `docs/CAMPAIGN_PLAN.md`):** the camera arcs out round the main table and turns to the wall in about three seconds; the pendant lamps melt away so they don't hang in front of it; the lights come up along the wall one frame at a time and then the current cover is pulled away; the velvet and ropes sway and dust drifts in the light; the camera drifts a centimetre or two. Choosing a chapter slides the camera along the wall on a curved path to its frame; BEGIN pushes in on the portrait, dips through black and opens the match on the venue's entrance shot; after a win the screen comes back through black, the seal is stamped down with a thud and a shake, the portrait drains of colour, and the camera slides on to the next frame as its cover is pulled away. Timing uses real time, so slow frames don't slow the animation.
- **Chapters (`src/campaign/chapters.js`):** Rookie x2 (race to 3), Hustler x2 (race to 4), Elite x2 (race to 5, one signature power each: Shield, Curve Shot) and World Champ (race to 7, Explosion and Pocket Pull). Powers follow the Power Rules setting. Progress (`src/progress/campaign.js`) is kept in order, one chapter at a time, and a beaten chapter can be replayed without changing progress. Campaign matches are not saved for resuming. Keys on the wall: left and right between chapters, Enter to begin, Escape to step back.
- **Also built since:** rewards, typed story scenes, challenges, Hard Mode, resume and venue sound (see the sections below). Voices are covered below.

## Campaign venues
Every chapter now plays in its own room (`CAMPAIGN_ARENAS` in `src/world/arenas.js`; they never appear in the four-card difficulty picker, only chapters send you there, and `arenaById` finds both lists). The builders live in `src/world/venues2.js`; each venue has three parts and costs no extra real lights:
- **3D dressing for the cinematic views** (entrance, results, intros), built while the loading screen shows like the other rooms.
- **A painted overhead background** for the match, drawn on a canvas in code (no image files, so the bundle does not grow), with its own light list in `venuelife.js` so the lamps, neon, candles and string lights animate over it exactly like the existing rooms.
- **An idle-life `tick(dt, calm)`** called from `world.update` while the room is on screen. Everything loops or eases (nothing pops): bulbs twinkle and candles flicker through instanced colours, rain streaks scroll down glass, and Calm Mode eases the lights down (and eases them back up) and stops new bowling rolls, with no snap.

| Chapter | Room | What lives in it |
|---|---|---|
| 2 | **The Corner Bar** (`cornerbar`) | brick and dado, back bar with instanced bottles, brass taps and glasses, a breathing neon eight-ball sign, a jukebox whose arch bulbs chase, dartboard cabinet, candlelit tables, a leather booth, a rain-streaked street window, string lights, green glass pendants |
| 3 | **The Back Room** (`backroom`) | the Break Room redressed: green-shaded caged pendants, green-tinted brick and overhead picture, a poker table with chips, green washes and drifting haze |
| 4 | **The Bowling Lounge** (`bowling`) | swirl carpet, a raised deck of four lanes beyond a neon divider, ten instanced pins per lane, **a ball rolls down a lane every few seconds and the pins topple, sink and rise again**, neon tubes that chase, a shelf of pins and balls, teal booths, retro cone pendants |
| 6 | **The Rooftop** (`rooftop`) | open sky and a two-layer skyline with twinkling windows and a blinking beacon, glass balustrade, glowing patio heaters, a rain-streaked glass canopy, rain ripples on the wet deck, swaying curtains, string lights |

Chapter rooms keep their chapter's difficulty (Corner Bar easy, Back Room and Bowling Lounge medium, Rooftop hard), their own cloth, rails and hardware (`applyTableTheme`), scoreboard skin and music track. Caveats: the rooms were built from the GPT reference images by eye and verified only on a software renderer here, so pacing and brightness on a real GPU are unconfirmed; the Back Room is the Break Room's geometry with a new palette and props, not a new shell.

**Transition polish.** The room's dressing now dissolves into (and out of) the painted overhead floor as one (`World._dressFade`: every dressing material's opacity is scaled together, gone before the group is hidden, restored on any cut or landing), and the match balls and cue melt away during the swing into the results shot (`Balls3D.setFade`) instead of switching off. Venue ticks that drive their own opacity multiply by `venue.dfa` so they dissolve with the rest. The rooftop's canopy and curtains clear the table earlier on the climb (`userData.fadeEarly`).

## Campaign rewards
Beating a rival for the first time pays out (`src/campaign/rewards.js`, granted by `Progress.grantChapter`, saved under `owned` in the progress save; beating a chapter again pays nothing). Everything is cosmetic and none of it touches the cue ball:
- **Seven campaign cues**, one per chapter, with their own procedural art in `cueStyles.js`: Pete's Old Maple, Lucky Charm (denim and gold coins), Two-Finger Pinstripe (with a banknote wrap), Strike Zone (retro bowling neon), Angle of Attack (blueprint), Comet Tail and The Blast (obsidian and ember). They sit in the Cue Collection carousel (now two rows), are locked until the chapter is won (the lock reads "CHAPTER n"), and have a free power slot like the Classic Maple.
- **Four table cloths** (Burgundy Felt, Midnight Violet, Rooftop Slate, Champion Ember) from chapters 2, 4, 6 and 7. The TABLE CLOTH row in the Cue Collection puts one on the table in every room (`World.setCloth`, `applyTableTheme`); the first swatch is each room's own cloth.
- **Seven titles** (Regular ... World Champion); the best one earned shows on the Career board.
- **A trophy case that fills as you win:** the glass case on the campaign wall holds seven rival trophies (cup, lucky coin, roll of cash, golden pin, angle globe, comet, the golden eight). Each one rises into its slot with a little overshoot after the wax seal lands.
- **Where you see them:** the chapter card lists a chapter's rewards (ticked once owned), and the results screen shows the new ones as chips flying in under the score (the match stats tile is hidden then to keep the panel on screen).

## Cue follow-through
After the strike the stick no longer rides along with the cue ball. It is anchored at the point of contact, pushes on a short way along its own line (further on a hard hit, never into a ball standing just ahead of it), holds a moment, then backs off and fades, so it looks right however the ball curves away.

## Career board layout
The Career board's content was taller than the board and ran into the BACK button. Its type and tiles are now sized in the board's own container units so the content fits the body at every window size (checked from 800x600 to 1920x1080 and wide and tall windows).

## Fixed: camera jumping to the campaign wall in a match
The wall's invisible chapter click targets (`.camp-hit`) kept `pointer-events: auto` even after the wall screen was closed, so clicking where a frame used to be (to place the cue ball or aim) during a campaign match sent the camera flying back to the wall with the match HUD still up. The targets now only take clicks while the wall is on screen, and `focusChapter` ignores calls when it is not.

## Campaign, second pass
- **Powers are always on in the campaign.** The Power Rules toggle belongs to Play. In a chapter you bring your equipped cue's powers and the rival brings their signature ones, but only once you have powers of your own, so an early player is never out-gunned.
- **Venue sound** (`src/audio/venuesound.js`, all synthesised): each campaign room has its own ambience bed that fades across when the room changes and follows the SFX volume, mute and the Ambience switch: bar talk, a muffled jukebox bass line, glass clinks and a dart thunk; the Back Room's smoky quiet with card shuffles and chips; the Bowling Lounge's lane rumble, where **the ball rolling down the lane and the pins crashing and resetting are sounded in time with the animation** (`venue.emit`); the Rooftop's rain, wind, city and far-off horn and thunder.
- **Typed story scenes** (`playScene`): before each chapter the screen goes black, the rival's portrait slides in, and two lines type out (`SCENES`); click or Space skips a line, a skip is instant with Reduced Motion. After the last chapter's first win an epilogue plays the same way (`EPILOGUE`).
- **One challenge per chapter** (`CHALLENGES` in `rewards.js`): Clean Sweep, Lucky Bank, Run of Four, Double Strike, Pure Geometry, Sharpshooter, The Perfect Finish. They read the match stats on a win, can be passed on any win (replays too), pay once, and show on the chapter card and the results screen.
- **Hard Mode** (`chapterFor`): opens when the first run is finished (a button on the overview card). The same seven rivals a tier tougher, a rack longer, and all armed; its own progress on the wall (the brass warms to ember), and its own rewards (`HARD_REWARDS`). Hard saves without the first run finished are dropped.
- **More looks to earn**, all in the Cue Collection's looks tabs (TABLE CLOTH, RAILS, HARDWARE, BALL SET, CHALK): rails (Midnight Ebony, Brushed Carbon, Heritage Walnut), hardware (Polished Gold, Mirror Chrome, Satin Nickel), object-ball sets (Neon, Jewel, Pastel; the cue ball is never recoloured) and chalk (Gold, Ember, Lime, Rose; it colours the cue tip). Locked looks say where they come from. They are applied by `applyLooks()` through `World.setCloth / setTableLook / setBallSet / setChalk`.
- **Resume a campaign match:** the save now carries the chapter (and Hard Mode), the Continue button reads "CAMPAIGN · CHAPTER n", and continuing drops you back into the chapter so winning or losing returns to the wall as usual.
- **Still not done:** the Voss portrait background and the Back Room reference were not regenerated (they need new images), and nothing has been checked on a real GPU or touch device.

## Campaign (per-chapter matches)
Every rival offers five ways to play, shown on a wooden shelf: **8-Ball**, **9-Ball**, a **Challenge** (an 8-Ball match with an objective such as "Clean Sweep"), and **8-Ball Hard** and **9-Ball Hard** (a tier tougher, a rack longer, the rival armed). Both standard matches are open when a chapter opens; winning either one clears the chapter and opens the next. A standard win unlocks its own Hard match ("Win 9-Ball to unlock"). Every win earns a badge: a gold check on the shelf and a brass medallion in the plaque under the rival's portrait on the wall. Finished matches stay playable. Progress is saved per chapter and per match (`src/progress/campaign.js`, with a migration from the first campaign saves). BACK always returns to the main menu. The wall has a gilt frieze and cornice, numeral crests, wax seals, velvet swags and a trophy case (`src/world/campaignwall.js`); portraits stay in colour once a rival is beaten.

## Trophy Room
Career has a **TROPHY ROOM** button. The camera glides along the Career wall to a door, the doors swing open, and it flies straight on through a short lit passage into a hall that really lies behind that door (`src/world/trophyroom.js`, built on first use; its floor is the billiards room's floor and its doorway meets the passage, so there is no cut or fade). Four walls of lit niches, each with a real 3D trophy (`src/world/trophies3d.js`):
- **North, The Challenges**: the seven Challenge cups. **West, 8-Ball**: the seven 8-Ball trophies below, the seven 8-Ball Hard laurels above. **East, 9-Ball**: the same for 9-Ball. **South, The Rivals**: each rival's trophy under their portrait and the Grand Slam, either side of the door.
- That is 35 match trophies (5 per chapter) plus 7 rival trophies and the Grand Slam. A trophy you have not earned stands in its niche as a black shadow of itself, its plaque reading "? ? ?". Arriving at a wall plays the shadow turning into the trophy for anything earned since your last visit (remembered in `explodingpool.trophyseen.v1`).
- Trophies get finer with the chapter (bronze, steel, silver, brass, gold, rose gold, champion gold on obsidian) and more ornamented (collars, gems, crown); the shape follows the match (ball on a plinth, cup, ball in a laurel).
- Arrows (or the arrow keys) turn the camera to the next wall; click a trophy for a close-up and an info card (what it is, and how to earn it); Escape or BACK steps out. The way out is ONE unbroken move from wherever the camera is (any wall or close-up): it turns toward the door the short way round, flies down the hall and through the doorway, then bends left and glides on to the Career board while the doors swing shut behind it. Position and look-at each run along a single Catmull-Rom curve (`via` / `viaTarget` in `World.goTo` accept a list of points), so there are no stops and no second turn.
- **Furnishing:** both rooms are dressed so any camera angle looks right, with nothing in the way of a trophy or its close-up camera. The hall has a rug, leather benches flush against the walls, four small potted palms tucked into the corners, corner sconces and three chandeliers; the passage has a runner and sconces; the main-room side of the door has a rug, flanking lamps and a plant.

## Rewards
Every match type pays its own rewards the first time it is won: **8-Ball 1** (the rival's cue), **9-Ball 1**, **Challenge 2**, **8-Ball Hard 2** and **9-Ball Hard 2**, 8 per chapter and 56 in all, getting better with the match and with the chapter. All of it is cosmetic: cues, 11 table cloths, 7 rails, 7 hardware metals, 7 ball sets, 8 chalks and 13 titles, plus the rival's trophy in the wall's case when a chapter is first cleared. The full table is `MODE_REWARDS` in `src/campaign/rewards.js`; a test checks every cosmetic is earned exactly once. A save made before the rewards were spread out is made whole at start-up (`Progress.syncCampaign`).

## Room ambience
The four campaign rooms that have sound (Corner Bar, Back Room, Bowling Lounge, Rooftop) play real CC0 field recordings as seamless loops (`tools/ambience`, embedded by `scripts/build-ambience.mjs` into `src/audio/ambdata.js`). Only the bowling lounge's ball roll, pin crash and pinsetter are synthesised, because they have to land on the animation. The earlier noise-based beds were replaced because they sounded like static.

## Voices
The story scenes, the Hard Mode tag, the epilogue and each rival's parting quote on the wall are spoken (26 short clips, about 80 seconds, 400 KB of mp3 embedded in `src/audio/voicedata.js`). They are synthetic: rendered offline with the Kokoro-82M neural text-to-speech model (Apache 2.0, credited on the Credits screen), one voice per rival plus a narrator, each with its own pace. `tools/voices` has the line list, the render script and notes; `scripts/build-voices.mjs` embeds the result. At runtime `audio.playVoice(id)` decodes a clip on first use, plays it on the effects bus and ducks the music under it; the typed text in a scene is paced to the clip; click or Space cuts the line. A VOICES switch in Settings > Audio turns them off (the text still types), and they follow the effects volume and mute. I could not listen to the voices here, so they were chosen by pitch and checked for length and decoding, not by ear: re-render any clip you dislike with another Kokoro voice or speed (`CFG` in `synth.py`).

## Table edge and aiming polish
- **Cloth edge:** the lamps are up and to the left, so the cloth beside the top and left cushions sat in a soft shadow and read as a clear edge while the right and bottom blended into the rail. The cloth shader (`table3d.js`) now draws the same soft shadow beside the right and bottom cushions, plus a slightly deeper green along all four sides, so the edge of the cloth is easy to see all the way round.
- **Aim glides instead of jumping:** the pointer sets the true aim, and the stick, guide lines and power overlays follow a short ease (`aimShown`, `_tickAim`), so quick moves and moves close to the cue ball sweep smoothly. At the start of a turn (including after the opponent's) the stick now comes up already pointing at the pointer and fades in over about a quarter of a second, instead of appearing at a default angle and snapping to the pointer on the first move.

## Rules check, the break, the results camera and the menu 8-ball
- **Illegal break is a re-rack, not a free placement.** In both 8-ball and 9-ball a break that pockets nothing and drives fewer than four balls to a rail (or misses the rack) used to give the other player the cue ball in hand anywhere, which is not the WPA rule, and it could look like a free placement for no reason. Now the balls are re-racked and the other player breaks (the next rack still alternates from the original breaker). Only a **scratch on the break** gives ball in hand, and only **behind the head string**, with no re-rack. Any other foul after the break gives ball in hand anywhere. `EightBall` / `NineBall` set `result.reRack`; `Game._resolveShot` re-racks after a short pause.
- A new rack starts with nothing carried over: a fresh rules object (open table, no groups), and now also no leftover Shield, Second Chance, shot or placement state from the previous rack.
- Rules confirmed against the WPA text and covered by tests: legal break (pocket or four rails), open table after the break, groups set by the first legal pocket on an open table, scratch or wrong first contact is a foul (ball in hand anywhere), no rail after contact is a foul, the 8 needs a called pocket, and pocketing the 8 early, in the wrong pocket or with a foul loses the rack; the 8 on the break is spotted.
- **Win/lose swing fixed:** when the camera swung down to the results shot on one side of the table it flipped about 100 degrees in a single step (the "up" blend lined up with the view direction); the orbit now swings along its arc and spreads any twist smoothly over the whole move (`World._orbit`).
- **The menu's black 8** is its own ball (`menuEight`) that always rests in the same pocket on the menu screens; the ball that ended a match (the 8 or the 9, and its pocket) belongs to the results shot only, so what the last match was no longer moves the 8 on the other screens.


## The window wall
The east wall's window looks out over a rainy city at night (`src/world/room.js`): moonlit sky, three skyline layers with lit windows, an art-deco tower, neon signs, a lit bridge and a river that mirrors the lights, rain on the glass. Tower beacons blink and cars cross the bridge (sprites updated in the room's `tick`).

## Match opening, faces and full names
- **Versus opening** (`src/ui/versus.js`, `.vs` in `style.css`): campaign and normal matches open on a split screen. The two halves slam together along a gold slash with a screen shake and flash, the rival's portrait (or, for players without one, a real 3D pool ball) fills each side, the full names reveal beneath, a VS crest bursts with two shockwave rings and sparks, and a brass bar gives the race and venue. Click, Space, Enter or Esc skips to the end. In the campaign it follows the story scene; the match is set up behind it and the halves part onto the entrance shot. Reduced motion gets a plain fade.
- **Scoreboard faces:** a round face sits beside each name in a match (the rival's portrait in the campaign, a ball with the player's initial otherwise); the player whose turn it is lights up. `hud.faces` carries the portraits.
- **Full names:** names are never cut with "..." now. `fitText` (`src/ui/faces.js`) shrinks a name to fit its box and breaks it onto a second line when it must; the scoreboard widens a little for long names. The campaign shows the rival's whole name (for example Vince "Two-Fingers" Calloway) on the scoreboard, in the versus opening and on the results screen.
- **Real 3D balls and personal backdrops** (`src/world/ballshow.js`, `lookFor` / `ballFor` in `src/ui/faces.js`): each player without a portrait gets a live, slowly turning 3D ball built from the game's own ball model and textures (clear-coat, studio lights, reflection map; the equipped ball set shows), and a backdrop of their own: a colour family and a line / dot / ray pattern with a huge watermark initial, all derived from the name, so the same name always looks the same and the two sides never share a colour family. The ball number also comes from the name. The same ball is the round face on the scoreboard. If WebGL is not available it falls back to a flat picture.

## 8-ball last-pocket rule, per-player spin and chalk, 3D aim and zoom
- **Last pocket:** once a player is on the 8-ball it must go in the same pocket as the last ball of their group (`EightBall.forcedPocket`, `lastPocket` per group). That pocket is called for them automatically and is the only one that glows; clicking another pocket explains why not. The 8 anywhere else loses the game. The AI only plays the 8-ball at that pocket. If the pocket is not known (a position set up by hand), any called pocket still works.
- **Spin and chalk per player:** `game.english` and `game.chalk` now belong to whoever is shooting (`_ps` per player), so in two-player each player keeps their own spin and chalk, the AI's spin no longer leaks into yours, and the pad and chalk meter switch with the turn. A new match starts everyone at centre spin and full chalk.
- **3D aim:** the mouse is locked to the game while aiming in 3D (Pointer Lock), so turning never stops at the screen edge; up and down tilt the camera over the ball, the wheel moves it nearer or farther, Esc frees the mouse and clicking the table locks it again. Where locking is not allowed, pushing the mouse into the left or right screen edge keeps turning.
- **Zoom:** the 2D zoom now only goes as far as keeps both the cue ball and the end of the aim line inside the middle of the screen, clear of the spin pad and the shot panel.
- **3D spin keys:** in the 3D view the mouse is locked, so the spin pad cannot be clicked; instead a vertical TOP / DRAW slider appears beside the pad and W / S step it (A / D step left / right, Shift = finer). The slider can also be dragged when the mouse is free. Clicking while the mouse is locked no longer raises a `setPointerCapture` error.
- **Pocket rings and the cue over the rail:** the brass ring around each pocket is back (the plates beside it stay removed). Near a rail the cue now rides high enough to pass over the wooden rail top instead of cutting through it (the butt's rise is worked out from the distance to the rail, up to about 38 degrees, as a real player raises it).
- **Pockets are plain again:** the brass rings, plates and the round knuckle posts at the pocket mouths are all gone. In the 3D aim view the cue is drawn faint while aiming (it runs back toward the camera and hid the table) and solid for the stroke; the rail-raising of the cue only applies in the overhead view.
- **3D spin ball and where the cue ball goes (3D view):** the spin control in 3D is now a real 3D cue ball (`englishBall` in `src/world/ballshow.js`) with a red strike marker that moves over its surface (W S A D, or drag on it; double-click centres it) and a note under it (TOP: follows through, BOTTOM: draws back, side). The path the cue ball takes after it hits is drawn as one continuous ribbon ending in a ghost ball: green when it follows through, orange when it draws back, blue for side spin (it is the same physics simulation the 2D preview uses).
- **3D camera:** scroll (wheel or trackpad) or Up / Down (also PageUp / PageDown) moves the camera out and up, or back in and down; the range is wide enough to look over the whole shot.
- **Pocket brass is back:** the brass rings and the corner / side plates around the pockets are drawn again. The round knuckle posts at the pocket mouths stay removed.

## National (BCA) rules
The rule set now follows the US national BCA rules (8-ball) and the BCA / WPA world-standardized rules (9-ball): the full rule-by-rule list, what is in and what is not, is in [`docs/RULES.md`](docs/RULES.md). Changes: hitting the 8 first on an open 8-ball table is legal but nothing scores and the turn is lost (it was a foul); an illegal break, or the 8 on the break, now gives the incoming player / breaker a **choice card** (accept the table, re-rack and who breaks, spot the 8) instead of an automatic re-rack; 9-ball gets the **push out** (button or P) and the **three-consecutive-fouls** loss of rack; the 8-ball is called by pocket as in the BCA rules, and the earlier "last pocket" rule is now an optional house rule in Settings (Gameplay: LAST POCKET, off by default). **Two players:** both players can now place the cue ball by hand when they have ball in hand (only the first player could before).
- **Bar rules switch** (Settings → Gameplay → BAR RULES, on by default): the 8 must go in the pocket of your last ball, and the 8 sunk on the break wins (a scratch with it loses). Off gives the national BCA rules (called pocket; the 8 on the break is spotted or re-racked).
- **Replays hold:** a shot replay no longer resumes by itself after 2.6 s. It stays on its last frame until you press Continue (or Enter), or click the table; clicking controls or empty screen does nothing, and Esc skips to the held last frame. (Midnight Rail phase 1; Save Replay and the 50-clip library are not built yet.)

## The Midnight Rail (phase 1: the shell)
After the original campaign is complete a **THE MIDNIGHT RAIL** entry appears on the main menu (`src/progress/midnightrail.js` keeps its own save: unlocked, first reveal seen). Choosing it plays ONE continuous camera move in the same scene (no fade, no cut): the rug upstairs slides aside, the hatch in the floor opens, and the camera passes over the opening, down a real staircase (22 treads in a shaft, `src/world/midnightrail.js`) and into a 12 x 10 m club under the hall with the Grand Table, a rug, lamps, plants and the Inner Circle portrait wall (Rico, Selene, Vincent largest, Ivy, Duke, from the supplied portraits in `src/campaign/mrportraits.js`). UPSTAIRS reverses the same path and shuts the hatch. The floor upstairs now has a real opening for the hatch. Not built yet: stations (Lounge, Dressing Station, Vault, Challenge Wall, Laboratory, Replay Theater), the campaign and trickshot AIs, cosmetics and Style Points; the Grand Table here is scenery until matches are wired in. Audit and plan: `docs/MIDNIGHT_RAIL_AUDIT.md`.
- **Powers in Two Players:** Two Players now goes through the same camera move to the Power Rules wall as a game against the computer. With Powers On both players bring the equipped loadout (each with their own charges, shown on their turn); Off is classic pool.
- **Opponents and spin:** the computer now chooses spin by difficulty: Medium (campaign chapters 3 and 4) uses follow and draw, Hard (chapters 5 and 6) adds side spin and diagonals, and Impossible (the World Champion) tries eleven spin settings including strong draw and follow, so it plays position like a master. Every candidate is still checked in the real physics.

## The Midnight Rail (phase 2)
The club is furnished (lounge sofas, 8 / 9 board, theatre screen, dressing wardrobe with mirror and mannequin, challenge plaques, workbench, chandelier, sconces, cue racks) and has working stations reached by continuous camera moves from the hub: **Inner Circle** (five rivals, five match types each with the real gates, challenge objectives), **Lounge** (casual 8 / 9-ball against any open rival), **Cosmetics** (Style Point shop for all 30 regular items, owned / equip) and the **Vault** (9 accomplishments with progress). Data and rules: `src/midnight/` (catalogue, state with idempotent Style Point settlement, shot classifier) with tests. Matches start by the camera climbing the stairs and crossing the hall to the main table (the upstairs table is the match table for now), then play as normal; legal bank / kick / combination / double / triple pots earn Style Points, and wins clear chapters and grant rewards. **Not built:** Challenge Wall puzzles, Laboratory, Replay Theater and the saved-replay library, the avatar and its poses, the ten hidden objects, specialist trickshot AI profiles (the rivals use existing difficulties), cosmetics showing in matches.
The game is called **Exploding Pool** (storage keys and the file name are unchanged so saves carry over).

## The Midnight Rail (the club under the hall)

Reached from the main menu (rug slides, hatch opens, down the stairs). The hall is a second copy of the upstairs room, re-dressed from the Underground reference
(`src/world/midnightrail.js` builds the shell, `src/world/mrdetail.js` the furnishing). Matches, puzzles, the Laboratory and clips are all played **on the club's own Grand
Table**: the hall is slid so its table lands on the match table (`World.setClubMatch`), and the camera is carried with it, so nothing visibly jumps.

- **Inner Circle / Lounge:** five rivals with their own AI styles (`src/ai/ai.js`), the eight match types, Style Points (`src/midnight/`).
- **Challenge Wall:** 25 puzzles (bank, spin, combo, kick, mixed; five levels each), generated and verified by `tools/genWall.mjs` into `src/midnight/wallPuzzles.js`
  (a test replays every stored solution). Unlimited tries; the first solve of each pays Style Points and opens the next level.
- **Laboratory:** free practice on the Grand Table, every power ready, no opponent, no XP.
- **Replay Theater:** every replay-worthy shot is kept (last 50, `src/midnight/clips.js`, guarded local storage) and can be replayed on the Grand Table.
- **Dressing Station / Vault:** cosmetics for Style Points; nine Vault items for achievements.
- **Avatar:** stands in front of the vanity mirror and wears what you equip at the Dressing Station (shirt, outer layer, hairstyle, accessory) and strikes the equipped pose (`src/world/avatar.js`).
