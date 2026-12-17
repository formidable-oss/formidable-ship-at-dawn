# One night in 96 seconds

A flying builder can take a bad hit and still see sunrise. **The first question is whether you can light the column. The next is how much you can ship on the same night as a friend.**

## Why a courier game

A prediction market already makes comparing token burn social. For this game the interesting decision is what to do when a new release lands halfway through a build. A feed simulator would make the best jokes disposable. An idle data center would reward waiting. Steering through a gate lets players make a choice at speed and immediately feel it change the bike.

The first leg teaches the gold lane, red hazards and a single upgrade. Success adds an agent. Easy and Normal introduce blue detours on the second leg. Hard and Nightmare put the first decision on the opening leg. Moving red walls, paired hazards and tighter gaps raise the risk. The last delivery comes just as the night sky breaks. Six legs of sixteen seconds line up with the six eight-bar phrases of the original 120 BPM score.

## What counts

The [difficulty selector](../press/difficulty.png) sets the course, pickup radius, roadblocks, quotas and minimum tower height. The clock stays at 96 seconds across modes.

| Mode | Cargo quotas in delivery order | Tower | Pickup radius | Gates per leg |
| --- | --- | --- | --- | --- |
| Easy | 12 / 19 / 17 / 24 / 19 / 26 | 4 | 6.9% | 0 |
| Normal | 17 / 30 / 22 / 32 / 24 / 34 | 4 | 6.3% | 0 |
| Hard | 27 / 38 / 28 / 40 / 28 / 40 | 5 | 5.6% | 1 |
| Nightmare | 29 / 40 / 29 / 42 / 30 / 42 | 6 | 4.9% | 2 |

The pickup radius is the vertical distance from the courier as a fraction of the playable height, before upgrades. On Nightmare, a missed delivery immediately puts the tower out of reach. R or the circular arrow lets a player retry that course and keep the ghost. Finishing for points remains possible.

Every bank starts a fresh leg. An unfinished leg costs its tower level. A clean delivery adds 3,000 points, a successful delivery with a hit adds 1,500. Secured levels stay lit.

- Gold scores 100 base points, blue 200. Hitting a glitch costs up to four cargo and breaks the streak. A second consecutive missed main-line pickup also breaks it. Taking the blue lane counts. A [red gate](../press/roadblock.png) can take eight tokens. Its endcaps show the collision boundary. Five connected blue tokens form a detour around each one.
- White brackets appear 0.65 seconds before the gate arrives when Dash is ready. This leaves 0.10 seconds of coverage even if you dash the instant the brackets appear. Consecutive gates have at least six seconds between them.
- Every ten consecutive pickups raises the multiplier by one, up to 5×. Dash lasts 0.75 seconds, breaks red glitches and doubles pickup points. Its base cooldown is four seconds.
- Agents follow a sampled copy of the rider’s path with staggered delays and lateral offsets. They can recover misses or echo charged pickups for extra points. Watch what happens when you thread the gap between two lanes.
- A successful first, third or fifth tower level adds an agent, up to five with Swarm.

| Drop | One choice | Other choice |
| --- | --- | --- |
| After leg one's token run | Swarm adds two agents for echoes and rescues | Long context widens the rider’s catch radius |
| After leg three's token run | Flash cuts the dash cooldown to two seconds | Local absorbs one hit per leg |
| Before the fifth bank | Overclock doubles future scoring | Open weights gives six cargo now and six at the start of the final leg |

Aim above or below the centerline when the gate reaches the courier. Gate order varies by route. The last choice matters most when the player is a few tokens short of a required level.

## Fairness and calibration

[The course generator](../src/game/course.ts) preserves the original Easy curves and remixes the other three modes with distance limits between successive turns. Ordinary glitches leave clearance on the gold path. A roadblock interrupts that line where the player can commit to the connected alternative. Every score decision runs on the same eighth-second pulse grid over a 120 Hz simulation. The renderer can interpolate independently. When played back, the same sampled positions and accepted dash ticks drive the same scoring code. The receiver rejects invalid lengths, impossible altitude jumps and impossible dash cadence. A determined person can still construct a plausible tape. This is friendly asynchronous competition.

## Control simulations

Use `node scripts/balance.mjs 366` to run the [scripted pilots](../scripts/pilots.mjs) on 366 daily seeds starting 3 April 2027 UTC. The table shows simulated wins out of 366 for a selection of the 16 policies. These figures measure how the rules respond to input timing. Human win rates are unknown.

| Policy | Easy | Normal | Hard | Nightmare |
|---|---:|---:|---:|---:|
| Stationary | 0 | 0 | 0 | 0 |
| Stationary, dash whenever ready | 3 | 0 | 0 | 0 |
| Gold line, no dashes | 366 | 366 | 0 | 0 |
| Gold line, dash whenever ready | 366 | 366 | 25 | 0 |
| Reactive pointer, 233 ms lag | 366 | 150 | 0 | 0 |
| Original practiced aiming, reserves dash for gates | 366 | 366 | 209 | 0 |
| Steady pointer, 175 ms lag | 366 | 366 | 332 | 20 |
| Keyboard, 167 ms aim lag | 366 | 366 | 366 | 185 |
| Precise pointer, 108 ms lag | 366 | 366 | 366 | 354 |
| Expert, keyboard, blue pointer and blue keyboard | 366 | 366 | 366 | 366 |

The main calibration picks Swarm, Flash and Overclock. Skill policies with latency interpolate visible gold pickup positions, sample the predicted target and queue it for later steering. The delayed keyboard taps every 133 ms and uses only up, neutral or down. Timed dashes reserve charge for upcoming blockers. The no-dash and dash-on-cooldown policies isolate route design.

Two routes to a clean finish matter. A gold-line pilot has to budget Dash, especially when an ordinary red glitch tempts them before a gate. A pilot who reads the bends can take every blue detour and save Dash for points. The [regression suite](../tests/difficulty.test.mjs) checks each mode, both approaches and the original Easy route.

## The world and the jokes

The golden hourglass, four-point spark, terminal lettering and growing column come from [Formidable Builders](https://formidable.builders/). Bucharest gives the courier a place to leave and a skyline to return to. A hand-built pixel rider, parallax streets, moving forest, procedural accretion disk and live particles frame the interactive course. The five source paintings are documented in [Art direction](ART.md).

The swarm is a visual joke about [parallel agent worktrees](https://openai.com/index/introducing-the-codex-app/). Long context and the collapsing sky play with [context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents). A clean first delivery earns a tiny tribute to [the pelican-on-a-bicycle test](https://simonwillison.net/2024/oct/25/pelicans-on-a-bicycle/). Radio handles, upgrades and statistics are invented for the game. It never fetches a real social feed.
