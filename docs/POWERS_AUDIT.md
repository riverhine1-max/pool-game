# Powers audit

Scope: Explosion, Ghost Shot, Pocket Pull, Second Chance (code in `src/physics/powers.js`, `src/game/powers.js`, `src/game/game.js`, `src/progress/data.js`, `src/ai/ai.js`). Balance numbers come from headless physics runs (600 random 8-ball layouts for Explosion, 800 shots for Pocket Pull). They measure the physics, not how a person plays.

## How powers work today
- A cue brings at most two powers: the one built into the cue (Inferno = Explosion, Phantom = Ghost, Gravity = Pull) plus one free slot.
- Powers are available from the first shot of the match, never on the break, one power per shot.
- Uses per match: Explosion 1, Pocket Pull 1, Second Chance 1, Ghost Shot 3 (not on back-to-back shots).
- Unlocks: Explosion L3, Second Chance L8, Ghost Shot L12, Pocket Pull L18. Each has three tiers (second and third at L9/16, 14/17, 21/24, 23/22).
- Only Elite and World Champ opponents carry powers, and the AI only ever uses Pocket Pull and Explosion.

## Measured balance
| Power | Tier 1 | Tier 2 | Tier 3 |
|---|---|---|---|
| Explosion: shots that move something >10 cm | 56% | 65% | 72% |
| Explosion: cue ball scratches (1.8% without) | 2.7% | 3.7% | 5.0% |
| Explosion: object balls pocketed per shot (0.07 without) | 0.08 | 0.09 | 0.09 |
| Pocket Pull: near-pocket shot potted (49% without) | 96% | 98% | 100% |

## Findings, most important first
1. **Pocket Pull is a near-guaranteed pot, and its tiers do nothing.** A ball 0.4-1 m from the pocket with up to a 5 degree aim error goes in 96% of the time at tier 1 (49% without). Tiers II and III add 2 and 4 points, plus more balls held (1, 2, 3). It is the strongest power by a wide margin and the one the AI uses most.
2. **Ghost Shot and Second Chance have no tier effects at all.** `powerStats` has no numbers for them, so levels 14/23 (Second Chance) and 17/22 (Ghost Shot) unlock nothing you can feel. Only Explosion and Pocket Pull scale.
3. **Explosion is chaos, not an advantage.** It changes the table on 56-72% of shots but barely improves potting (0.07 to 0.09 pots per shot), and its scratch risk almost triples at tier 3. It also spends the single use when the first contact is illegal ("no blast" toast), which feels like a bug.
4. **There is no decision to make.** Powers start full, never recharge, and have no cost or risk beyond "one use". The sensible play is to use each as early as a good moment appears. Nothing gets built up, saved, or traded off.
5. **Feedback is weak, Ghost Shot most of all.** In capture the ghost cue ball hardly changes (a thin line and a dot), the explosion is a flat starburst with no scorch or shove, and the Second Chance clock is the part you disliked. Pocket Pull's swirl is the one that works. Proposed looks are in the mockup film.
6. **The AI barely participates.** It never uses Ghost Shot or Second Chance, never on the break, and only on Elite and World Champ. Powers are almost a player-only feature, so matches feel the same with or without them.
7. **Progression is slow and lopsided.** One power at L3, a second at L8, then nothing until L12, and Pocket Pull (the best one) at L18. The two-power cap means later unlocks are swaps, not additions.
8. **Test coverage is thin.** 15 tests cover mechanics. Nothing guards balance (pot rates, scratch rates) or tier scaling, so changes to powers can silently shift the game.

## Plan
**Phase 1, make them feel right (no balance change)**
- New looks for all four from the mockups; Second Chance becomes the tape-bar rewind.
- Explosion that skips (illegal first contact) refunds the use.
- A short "what it will do" preview on arm (Explosion radius ring, Ghost path through the ball, Pull range) so the choice is readable.

**Phase 2, balance and tiers**
- Pocket Pull: shrink the pull so tier 1 helps (about +20 points on a miss) and tier 3 helps a lot (about +40), instead of 96% flat.
- Explosion: put the scratch risk on a clear rule (the cue ball is never pushed) or make that the power's cost, then tune radius and force per tier.
- Give Ghost Shot and Second Chance real tiers (for example Ghost: more uses, then passes through two balls; Second Chance: also undoes the opponent's last foul at tier 3).
- Add balance tests that fail if pot or scratch rates drift outside a band.

**Phase 3, decisions and AI**
- Make powers charge from play (pots, runs, clean breaks) so there is something to save and a reason to take a shot.
- Let every opponent from Hustler up use powers, including Ghost Shot and Second Chance, with simple rules.
- Rebalance unlock levels so a new power lands every few levels.

## Open questions for the owner
1. Is Pocket Pull supposed to be an almost-guaranteed pot, or a help for hard shots?
2. Charging powers from play (finding 4), or keep "full from the start"?
3. Should the AI use powers at every difficulty, or only the top two?
