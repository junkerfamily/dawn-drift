# Dawn Drift (working title)

Be the pilot: get a hot air balloon ready at sunrise, fly over the river, land in a farmer's field.

**Play locally:** `python3 -m http.server 8791`, then open http://localhost:8791. No build step.

## What's real
- Sandbags are for *gas* balloons, which drop sand to climb. Hot air balloons use a burner. Here the bags only hold the basket down while people board.
- You steer by changing height, because the wind differs at each level.
- Heat takes 5 to 7 seconds to work, so you burn early and wait.
- Limits: manuals for typical balloons allow 1,000 ft/min up or down, about 250°F at the top, and at most 3 seconds of vent at a time. The gauges go red there. The drop limit shrinks near the ground, set by what a late burn can still catch in this game.
- Made up for play: the propane burn rate (24 gallons is about 9 minutes of burning), the low-fuel levels, how much heat a fast climb spills, the co-pilot taking the burner away at 265°F, and the scolding.
- Order: wind check, fuel, burner test, roll out, cold air from a fan, hot air, board, launch.

The FAA Balloon Flying Handbook blocks automated reading, so these come from AOPA, Balloon Fiesta and crew write-ups. The numbers are tuned for play. This is not flight training.

## Files
| File | What it does |
|---|---|
| `src/sim.js` | Flight model: heat, lift, wind, landing. Tune the feel here. |
| `src/land.js` | The map: river, fields, invited landing fields, power lines |
| `src/preflight.js` | The nine launch-field steps and their wording |
| `src/main.js` | Cameras, controls, coaching messages, logbook |
| `src/world.js`, `balloon.js`, `geo.js` | 3D scenery and balloon (`SCHEMES` holds the colours) |
| `src/trees.js` | Oaks, maples, poplars and firs. `GREEN`, `FALL` and `FIR` hold the leaf colours |
| `src/hunt.js` | Scavenger hunt: the list, hiding places and click checking. Tests: `node tools/test-hunt.mjs` |
| `src/hud.js`, `audio.js` | Instruments, map, sound |
| `vendor/` | three.js 0.188 (MIT) |

To rename it, change "Dawn Drift" in `index.html`.

## Tests
`node tools/test-flight.mjs` flies 30 trips. `node tools/test-events.mjs` checks the splash, power line, treetops, hard landings, the climb, drop and heat limits, and running out of propane.
