# BREAKLINE

A 90-second 3D surfing game. Ride one peeling beach break, link carves and aerials into a combo, ride clean to bank it, and stay ahead of the whitewater. It opens at `/playground/breakline/`.

## Run it

From `playground-app/`:

- `npm run dev`, then open `http://localhost:3000/playground/breakline/` for live reload.
- `npm run build` exports the static site to `../playground/` (Live Server) and `../_site/`.
- `npm test` runs the simulation tests in `tests/`.

Add `?debug` to the URL to expose the running game as `window.breakline` for playtesting (`debugWorld`, `debugHold`).

## Controls

| On the face | | In the air | |
| --- | --- | --- | --- |
| A / D, ← / → | Steer and carve | A / D | Spin |
| W | Compress: faster, committed line | W / S | Front or back flip |
| S | Stall and scrub speed | Shift | Grab |
| Space | Hold to load, release near the lip to pop | Let go | Rotation settles for the landing |

R restarts, Esc or P pauses, M mutes and Enter starts or replays. Phones and tablets get on-screen buttons that feed the same input.

## How it fits together

All tuning values are in `game/config.ts`.

| Folder | What it does |
| --- | --- |
| `game/` | The simulation, in pure TypeScript with no browser or Three.js code. It runs at a fixed 120 Hz. |
| `game/wave.ts` | The procedural wave and the shared sampling function (`sampleFace`). |
| `game/rider.ts` | Riding, the pop, flight, landing and wipeouts. |
| `game/tricks.ts`, `game/scoring.ts` | Maneuver detection, the combo, banking and diminishing returns. |
| `game/world.ts` | The session: countdown, 90-second clock, results and the attract loop. |
| `game/spots.ts`, `game/boards.ts` | The surf spots (wave size, steepness, peel speed, power) and the AquaEdge quiver (handling multipliers and shape numbers). |
| `game/obstacles.ts` | Optional floating obstacles: spawning, drift, collisions (a wipeout) and clearing them in the air (a hurdle trick). |
| `render/` | Three.js. It draws interpolated simulation state: the wave mesh (with visual-only surface motion), the surfer, spray, the wake and the chase camera. It also draws the open ocean, whose swell sets roll toward the shore, and the coast, which curves into a bay ahead of the rider. |
| `render/spotThemes.ts`, `render/obstacles.ts` | How each spot looks (light, water, coast, landmarks) and the obstacle models. |
| `client/` | The browser loop, keyboard input, pause on focus loss and synthesized Web Audio. |
| `ui/` | The React shell: start screen, HUD, pause, results and touch controls. Styles live in one CSS module. |

### Coordinates

The simulation runs in the wave's frame:

- **+x** runs along the beach in the direction the wave peels.
- **+y** is up.
- **+z** points to shore.
- The lip line sits at z = 0. The face falls toward +z, through the trough, to the flats.

A rider on the face is at `(x, sigma)`. `u = x − curlX` is the distance ahead of the curl. `sigma` is the position up the face: 0 at the base, 1 at the lip, and negative in the trough and on the flats.

Each cross-section is a heightfield, so the rideable surface is continuous and never overhangs. The throwing lip (`curlPoint`) is visual-only geometry, separate from it. The mesh, landings and camera clearance all use the same functions.

### Riding model

- **Steering:** the board's heading turns at a speed-dependent rate. The fins pull the direction of travel toward the heading, and the difference (slip) scrubs speed and throws spray.
- **Speed:** gravity along the face builds speed on the way down and costs it on the way up. Wave power pushes hardest in the pocket and fades on the shoulder.
- **Compress (W):** less drag, more grip, more push.
- **Stall (S):** scrubs speed.
- **Beginner assist:** with no input, the board drifts gently back to a mid-face trim line.

### Air and landings

- **Pop:** launches from the actual takeoff point, using the board's velocity plus a pop impulse. Only releases near the lip make a full aerial.
- **Orientation:** a flight frame carries the board from its takeoff angle to a lined-up landing. The player's spin and flip angles sit on top of it, measured continuously, so alternating inputs cancel out.
- **Landings:** contact is checked against the wave surface. Tilt, yaw against the direction of travel, and impact decide whether a landing is clean, sketchy or a wipeout.

### Scoring

- **Maneuvers:**
  - A **bottom turn** is a sustained turn from heading down to heading up in the lower face.
  - A **top turn** or **snap** is a turn back down near the lip. A sharp, high-slip one counts as a snap.
  - A **cutback** swings back toward the curl, then recovers with a counter-turn.
- **Anti-farming:** each maneuver must re-arm by visiting the other half of the face, has a cooldown, and pays less each time it repeats. Holding a turn or twitching earns nothing.
- **Banking:** the combo banks after 2.2 s of controlled riding. A wipeout drops only the pending combo.

- **Hurdles:** with obstacles on, passing above something floating in the water scores a hurdle trick (for example "Jumped the shark"). Running into one while riding is a wipeout.

## Spots and boards

| Spot | Wave |
| --- | --- |
| AquaEdge Island | The original warm, punchy wave (smiley floats, sharks and turtles). |
| Mavericks | Big, cold wave with bluffs, the radar dome and rocks (seals, kelp, sharks). |
| Nazaré | The biggest wave, under the headland, the fort and its red lighthouse (loose jet skis, gulls, dolphins). |
| Pipeline | Hollow, fast wave in front of green mountains (turtles, coconuts, sharks). |
| The Wedge | Peaky wave off the rock jetty (bodysurfers, gulls, kelp). |
| Isle of Palms | A good day at the pier: a smaller, rolling wave (dolphins, pelicans, buoys). |
| Wave Pool | A perfectly even machine wave with a back wall (rubber ducks, rings, buoys). |

Boards: Razor 5'10" (carbon thruster shortboard), Riptide 5'6" (carbon twin-fin swallow-tail fish), Current 7'0" (carbon twin-fin mid-length), Glider 9'0" (PU single-fin longboard) and Big Blue 6'8" (PU step-up for big surf).

Saved data uses the `localStorage` key `breakline:v1`: the best score at each spot, best combo and trick, the chosen spot and board, the obstacles, sound and quality settings, and whether the first-play controls have been shown. Older saves keep their best as the AquaEdge Island best.
