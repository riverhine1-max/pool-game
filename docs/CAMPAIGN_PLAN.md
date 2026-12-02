# Campaign: plan, rules and reference map

## The rule for everything in the campaign (set by the owner)
**Nothing may just appear.** Every object, light, cover, stamp, panel and piece of text enters, changes and leaves with a real animation, like a professional game. **The camera moves must be excellent.** Concretely:
- No hard visibility toggles anywhere the player can see. Things fade, slide, scale, unfold, sweep or are revealed by something moving. Minimum 0.3 s on any fade.
- Every camera move uses a designed path (a curved `via` path, not a straight lerp), a long ease-in and ease-out, a small amount of settle at the end, and pull-focus (depth of field) onto the subject. No cuts except behind a move or a crossfade that keeps the framing continuous (a match cut).
- Idle life: cloth sways, ropes swing a touch, light shafts carry dust, brass catches glints, the camera drifts a few millimetres, lights breathe. Never a frozen frame.
- Staged reveals: the camera arrives first, then lights come up in sequence, then the UI fades in once the camera has settled.
- UI text and cards animate in and out with the world, never over a cut.

## Structure
Seven chapters, a story campaign alongside free play (Play, Daily Challenge, Practice stay as they are).

| # | Opponent | Venue | AI tier | Powers | Reference |
|---|---|---|---|---|---|
| 1 | Dusty Pete | Walnut Room (home) | Rookie | none | venue-1-walnut, rival-1-pete |
| 2 | Lucy "Lucky" Moreno | Corner Bar (new) | Rookie | none | venue-2-corner-bar, rival-2-lucy |
| 3 | Vince "Two-Fingers" Calloway | Back Room (existing Break Room, redressed) | Hustler | none | venue-3-back-room, rival-3-vince |
| 4 | Mina Okafor | Bowling Lounge (new) | Hustler | none | venue-4-bowling, rival-4-mina |
| 5 | Dr. Elias Hart | Pro Hall (existing) | Elite | 1 | venue-5-pro-hall, rival-5-hart |
| 6 | Sofia "The Comet" Reyes | Rooftop (new) | Elite | 1 | venue-6-rooftop, rival-6-sofia |
| 7 | Julian "The Blast" Voss | World Championship Arena (existing) | World Champ | 2 | venue-7-arena, rival-7-voss |

Tone: gritty hustler noir with warmth. The player is a silent protagonist (never shown). The hook: a hidden league where exploding trick shots are legal, and the old champion who invented them is still on top. Each chapter win unlocks a cue or power, which fits the level unlocks already in the game.

## The campaign wall (south wall)
Seven framed chapter windows in one row (the seventh, the champion, larger, beside a trophy case), a brass picture light over each, brass nameplates, ball-topped brass posts with a red rope between frames, a brass rail on a black marble base. States: **locked** (black velvet with gold fringe and tassels over the frame), **current** (uncovered, spotlit), **beaten** (a gold wax seal pressed over the portrait, the portrait greyed). References: wall-11-locked, wall-12-mid-campaign, wall-13-three-states. The portraits in the frames are the individual rival portraits, not the generic painted faces in the wall renders.

## Build order
1. **The wall and the camera.** Build the south wall in 3D; the Campaign menu entry; the camera glide from the menu round to the wall; the staged light-up; chapter select by sliding the camera along the wall; velvet pull-away and seal stamp animations; the push-in match cut into a venue.
2. **The flow.** Chapter state, saving, difficulty and race-to per chapter, rewards, pre-match story card (portrait and lines), post-match return to the wall.
3. **Venues (built: `src/world/venues2.js`).** Corner Bar, Bowling Lounge and Rooftop are new scenes; the Back Room is the existing Break Room redressed; Pro Hall and Arena exist; the Walnut Room is the home room. One venue at a time, each with its own idle life.
4. **Polish pass** against the rule above, every transition checked frame by frame.

## Reference images (docs/reference/gpt)
Room: room-01-topdown, room-02-wide-high, room-03-menu-camera, room-06-choose-game-wall, room-07-picker-camera-high, room-08-window-camera, room-09-daily-wall, room-10-career-wall, plus two extras. Wall: wall-11-locked, wall-12-mid-campaign, wall-13-three-states, wall-13-closeup-first-try. Venues 1 to 7 and rivals 1 to 7 as named above.

Known gaps in the references: no names-screen camera, no cue-collection camera, no final-stretch close-up of the champion frame (wall-11 and wall-12 show it); Voss's portrait background reads as a colosseum (to redo); the Back Room render looks too like the home room (to redo); the arena, rooftop and pro hall renders carry some home-room furniture (sofa, plants) that should not be copied.
