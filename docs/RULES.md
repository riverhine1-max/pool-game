# Rules in the game: the US national (BCA) rules

Sources: the Billiard Congress of America's 8-ball rules (`8-Ball Rules`, rules 1 to 21) and the World Pool-Billiards Association "Rules of Play" (effective 2026-10-21), which the BCA publishes as the world-standardized rules for 9-ball. The rules are re-worded here, not copied. The code is `src/rules/eightBall.js`, `src/rules/nineBall.js` and the choices in `src/game/game.js` (`_offerChoice`, `_applyChoice`).

## 8-ball (BCA)
| Rule | In the game |
|---|---|
| Call shot: obvious balls and pockets need not be called; the 8-ball's pocket is designated | The 8-ball's pocket is called by clicking a pocket (or the pocket your aim points at). Other shots are treated as obvious. **Bar rules** (Settings, on by default): the 8 must go in the pocket of your group's last ball, and the 8 sunk on the break wins. Turn them off for the national BCA rules |
| Rack: 8 in the centre, a stripe and a solid in the back corners, first ball on the foot spot | Yes |
| Alternating breaks | Yes (the winner of the previous rack does not break twice: breaks alternate) |
| Legal break: pocket a ball, or drive at least four balls to a rail | Yes |
| Illegal break: a foul; the incoming player accepts the table or has it re-racked and chooses who breaks | **Choice card**: play the table as it is, re-rack and I break, or re-rack and the offender breaks again |
| Scratch on a legal break: pocketed balls stay down, the table is open, the incoming player has the cue ball in hand behind the head string | Yes |
| 8 on the break: the breaker may re-rack or have the 8 spotted and keep shooting; with a scratch the incoming player may re-rack, or spot the 8 and shoot with ball in hand behind the head string | **Choice card** (with bar rules on, the 8 on the break without a scratch simply **wins**, and with a scratch it loses) |
| Open table, always right after the break; groups chosen by legally pocketing a ball after the break | Yes |
| On an open table you may hit the 8 first, but nothing scores for you, the turn is lost and the table stays open (not a foul) | Yes |
| Legal shot: hit your group first, then pocket a ball or drive a ball (or the cue ball) to a rail | Yes |
| Foul penalty: cue ball in hand anywhere on the table | Yes (behind the head string only after a scratch on the break) |
| Balls pocketed on a foul stay pocketed | Yes |
| The 8-ball can never be pocketed by a combination | Yes: the first ball hit must be the 8, otherwise it is a foul |
| Playing the 8: a scratch or foul is not a loss unless the 8 is pocketed; the incoming player has ball in hand | Yes |
| Loss of game: foul while pocketing the 8, the 8 with the last ball of the group, the 8 in a pocket other than the one called, the 8 when it is not the legal ball, jumping the 8 | Yes (balls cannot leave the table in this game) |
| Three consecutive fouls are not a loss in 8-ball | Yes |

Not in the game: declaring a safety (pocketing an obvious ball always keeps your turn), the stalemate re-rack, and the rule that an object ball behind the head string cannot be hit first after a break scratch.

## 9-ball (BCA / WPA)
| Rule | In the game |
|---|---|
| Balls in a diamond, 1 at the apex, 9 in the middle on the foot spot; hit the lowest ball first | Yes |
| Legal break: pocket a ball or drive four balls to a rail; an illegal break is answered like 8-ball (accept the table or re-rack) | Yes, **choice card** |
| **Push out** on the second shot of the rack (after a break with no foul): the shooter declares it, wrong-ball-first and no-rail-after-contact are not fouls for that shot, and the incoming player chooses who shoots next | **PUSH OUT button** (or **P**); the incoming player gets a choice card (shoot from here, or pass it back). The 9 pocketed on a push out is spotted |
| Fouls give ball in hand anywhere | Yes |
| The 9 pocketed on a legal shot wins, on the break or in a combination; the 9 on a foul or push out is spotted | Yes |
| **Three consecutive fouls** by one player lose the rack (warning after two) | Yes |

Rule decisions are made by the human player in the choice card; the computer decides at once (it re-racks itself after an illegal break, spots the 8 and carries on, and shoots after a push out).

## Two players
Both players now place the cue ball by hand when they have ball in hand (before, only the first player could).
