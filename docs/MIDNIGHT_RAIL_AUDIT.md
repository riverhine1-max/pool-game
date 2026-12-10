# The Midnight Rail: audit of the V3 handoff against the game as it is today

Read: MASTER_PROMPT, START_HERE, IMAGE_MANIFEST, specs 01 to 04, 06, 07 and the start of 08, plus the reference sheets for the room and the menus. Specs 05 (secrets), 09 (customisation details) and the rest of 08 were only skimmed. Nothing has been built yet.

## A. Facts in the specs that I checked against the code (these hold)
- The campaign mode keys (`eight`, `nine`, `challenge`, `eightHard`, `nineHard`), the `CampaignProgress.complete` getter (all chapters cleared), the seven powers (`explosion, ghost, pull, second, curve, shield, swap`) and `analyseShot` all exist as described.
- The replay auto-finish the spec wants removed is real: `src/game/game.js` line 167 resumes 2.6 s after a replay ends.
- The Trophy Room is a good precedent: a real room behind a real door, one continuous camera move out (I added list-of-points camera paths to `World.goTo` for it, which is what spec 08 needs).

## B. Parts that are out of date or contradict the game (need a decision before building)
1. **Rules snapshot is stale (written 2026-12-04; the rules changed 2026-12-10).** Spec 07 says "preserve exact rules" and describes: last-pocket always on, 8 on the break spotted, 9-ball with no three-foul rule, no push out. The game now has: a **Bar rules** switch (last pocket + 8 on the break wins, on by default) with the national BCA rules behind it, choice cards for an illegal break / 8 on the break, **9-ball push out and three-consecutive-fouls loss of rack**. Decision needed: do club matches inherit the Settings switch (my suggestion) or fix one rule set?
2. **"No overlay, no fade, no cut" vs the new versus opening.** The versus screen I added covers the whole scene with opaque halves and a flash, and the story scenes and many menus fade to black. Spec 08 forbids exactly this for every club route, including versus intros and results. The club needs its own in-world versus intro (portraits as UI over the live scene, no full-screen cover).
3. **Where the hatch goes.** The only upstairs rug is under the pool table (4.6 x 3.2 m), so a floor hatch there would be blocked by the table. Spec 01 also says "do not rearrange upstairs". A new rug on clear floor (for example in front of the sofa) is needed, which is a small upstairs change.
4. **Room size is ambiguous.** "2.5 times the original floor area" is about 290 m2 if measured against the main room's 16 x 14 floor plane, but only about 120 m2 if measured against the table area. A 2.5 m pool table in a 17 x 17 m room reads as an empty hall. Needs a number. It also has to sit below the upstairs room (floor at y = -0.8, ceiling 3.2) and clear of the Trophy Room hall to the west.
5. **Two stations fight for the south-west corner.** Spec 01 puts the Lounge on the south-west half of the west wall and the Challenge Wall on the south-west of the south wall. The Vault door and the Dressing Station share the east wall. These need a floor plan with real dimensions.
6. **Chapter order vs wall order.** Frames read I, II, V, IV, III (Rico, Selene, Vincent, Ivy, Duke) but unlock order is Rico, Selene, Duke, Ivy, Vincent, so progress jumps from left to far right to centre. Works, but needs clear "next" highlighting.
7. **Style Point economy does not need matches.** The 25 challenges pay 10,750 SP. Buying all 24 shop items costs 8,050 SP. The Aristocrat (V06) needs 10,000 lifetime SP. So finishing the challenges alone buys everything and unlocks V06 with 2,700 to spare; trickshot matches earn nothing anyone needs. Suggest raising prices (about 1.6x) or lowering challenge rewards, and counting V06 from match SP only.
8. **Reward size in the art.** The results mock-up shows +750 SP for one match; the spec's per-shot values (25 to 150, +200 finish) cap a normal match near 350. Illustrative only, but pick the real range.
9. **Vault hero cue is named "Blackrail Legacy".** The brief calls "Underground" and "Blackroom" obsolete; "Blackrail" is probably intentional but should be confirmed.
10. **Powers and V08.** V08 needs zero power activations against Vincent, while hard campaign variants may force powers; check the existing campaign power policy before enabling that vault item.

## C. Art that does not match the written specs (the specs win)
- The environment sheet is titled THE UNDERGROUND (old name). North wall in the art is four small frames either side of one big one; the spec is five in a row with Vincent largest in the middle.
- Main menu art lists Dressing Station and Settings; spec: Play, Inner Circle, Cosmetics, Challenges, Laboratory, Replay Theater, Upstairs, no second Settings.
- Vault art shows several collection walls and extra items; spec: one collection wall, nine cases.
- Gameplay art shows a perspective table on a rug; spec: the existing overhead view.
- Room plan art is an octagon with rounded corners; spec: a rectangle.

## D. Gaps nobody has built (genuine work, not just specs)
- Upper-body avatar: no model, rig or licence exists. Needs a licensed model, or a procedural low-poly bust as a stated stand-in.
- 25 puzzle layouts need an engine-driven solver and fixtures (each one proven solvable).
- Five trickshot AIs (bank, spin, combination, kick, all-round) with a classifier for Style Points.
- Replay library (50 clips, IndexedDB), the replay no-auto-resume fix, Replay Theater.
- The club room, stairs, Vault and ten hidden objects as real geometry; the Laboratory editor; 30 + 9 cosmetics with save migration.

## E. Suggested build order (each step shippable)
1. Replay fix (remove the 2.6 s auto-resume, table-click to continue, save replay) - small and benefits the whole game.
2. Club shell: unlock flag, new rug and hatch upstairs, stairs, the empty hall with the Grand Table and a continuous camera route down and back.
3. Portrait wall + Inner Circle campaign using the existing five match variants.
4. Lounge casual matches, then the trickshot AI profiles and Style Points.
5. Cosmetics / avatar / Vault, then Challenge Wall, Laboratory, secrets.
