# Isleforge

A 3D sandbox you play in the browser. Every floating island is a game, and you can make your own without writing any code.

Walk around a hub with other players, jump through a portal into one of 16 games, then build one yourself. Snap in **Smart Blocks**, stack **Rule Cards** to turn it into a game mode, press Enter to play-test, and share it so anyone can play or remix it.

## The games

Every game has a portal in the hub, grouped by genre, and they're all listed in the Games panel (press G). Games marked *vs bots* fill up with computer-controlled players, so they're fun on your own too.

| Genre | Game | What you do |
| --- | --- | --- |
| Obby | Sunny Steps | The classic obstacle run that shows off every smart block |
| Obby | Lava Tower | Double-jump up a spiral before the rising lava catches you |
| Obby | Moonlight Garden | Floaty moon-gravity jumps between glowing islets at night |
| Obby | Cloud Climb | A spiral obby around a cloud tower, built from random sections every run |
| Obby | Sky Drop | Fall down four glass shafts, dodge the plates and land in the water |
| Party | Color Crash | Run to the colour that's called before every other tile drops *(vs bots)* |
| Party | Crumble Arena | Three floors that fall away under your feet; last one standing *(vs bots)* |
| Party | Bop Brawl | Bop everyone off a shrinking sky arena; grab the power orb *(vs bots)* |
| Racing | Ring Rush | Glide through glowing rings, ride the updrafts, beat the medal times |
| Racing | Dash Derby | Race five bots over hurdles, gaps, ice and boost strips *(vs bots)* |
| Survival | Disaster Isle | Survive meteors, a tornado, lightning, an earthquake and acid rain *(vs bots)* |
| Survival | Ghost Garden | Grab 8 lanterns in a new hedge maze each night while ghosts hunt you |
| Adventure | Coin Canyon | Collect every coin against the clock and glide from the mesas |
| Adventure | Gem Mine | Dig ores and gems, sell them, upgrade, and reach the Crystal Core |
| Tycoon | Cupcake Tycoon | Build a bakery with droppers, a conveyor, upgraders and a grand opening |
| Chill | Lazy Lagoon | Cast, hook and reel in 12 kinds of fish on a tropical island |

These are original games in popular genres, not copies of existing games.

## What makes it different

- **Smart Blocks.** Blocks already know how to behave. Bounce pads, boost strips, ice, lava, crumbling floors, blink blocks that swap on a beat, conveyors, climbable vines, lamps, checkpoints, a finish line and coins. You build gameplay just by placing blocks.
- **Rule Cards.** Stack cards on an island to change how it plays: Rising Lava, Double Jump, Glider, Moon Gravity, Speed Up, Tiny, Coin Rush, Countdown, Night and One Life. For example, Rising Lava plus Double Jump makes a tower escape, and Coin Rush plus Countdown makes a treasure hunt.
- **Instant Build ⇄ Test.** Press Enter to drop into your island exactly as a player would. Press Enter again to go back to building, right where you were.
- **Share codes, a gallery and Remix.** Every island fits in a short text code you can paste anywhere. Publish it to the community gallery, and anyone can play it or remix their own copy.
- **Play together.** Other players appear live in the hub and on every island, with chat bubbles and emotes.
- **Wardrobe.** Earn coins by clearing islands (with a bonus for your first clear) and spend them on colours, hats and accessories.

- **Good-looking voxels.** Blocks are lit with physically based materials and light from the sky, so plastic shines and ice and water reflect. Grass and flowers sway in the wind, water ripples, there are puffy clouds, fireflies at night, and on *Pretty* quality a soft bloom glow. If a device struggles, the game switches itself to *Fast* once.

## Controls

| Playing | |
| --- | --- |
| Move | W A S D |
| Jump (press again in the air with Double Jump, hold with Glider) | Space |
| Look around | Drag with the mouse (or turn on *Capture mouse* in Settings) |
| Zoom / first person | Mouse wheel / V |
| Turn the camera | Q E |
| Back to your checkpoint | R |
| Game action (bop, dig, cast, reel) | F, or click (hold for digging and reeling) |
| Swim up / dive | Hold Space / Shift in water |
| All games | G |
| Chat / emotes | T, 1 to 4 |
| Menu / help | Esc / H |

| Building | |
| --- | --- |
| Place / remove | Left click / right click |
| Copy a block | Alt + click (or middle click) |
| Fly up / down | Space / Shift |
| Pick a block | 1 to 9, or Tab for all blocks |
| Tools | X erase, P paint, G box fill |
| Undo / redo | Ctrl+Z / Ctrl+Y |
| Rule cards | R |
| Play-test | Enter |

On phones and tablets there's a stick on the left for moving and on-screen jump buttons, plus a yellow action button in games that need one. Drag anywhere to look around.

## Run it

You need Node 20.19+ or 22.12+.

```bash
npm install
```

To work on the game with hot reload (solo play, saves in the browser):

```bash
npm run dev
```

To build it and run the multiplayer server (live players, chat and the shared gallery) at http://localhost:8787:

```bash
npm start
```

`npm start` builds into `dist/` and then runs `server/index.js`. That one Node process serves the game, a WebSocket endpoint at `/ws` for presence and chat, and a small REST API for the gallery. These settings are optional:

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `8787` | Port to listen on |
| `HOST` | `0.0.0.0` | Address to bind |
| `DATA_DIR` | `server/data` | Where the gallery is stored (`gallery.json`) |

A dev build can use a running server if you add `?server=http://localhost:8787` to its URL.

### Where it can run

The game picks a backend when it starts (see `src/net/platform.js`):

- **Served by `server/index.js`:** multiplayer and the shared gallery.
- **As a Claude artifact:** the `room` capability handles live multiplayer, `db` handles cloud saves and the gallery, and `user` gives each player an id. `npm run build:artifact` builds this version into `dist-artifact/`. It ships only the game's own code and loads three.js and the Fredoka font from CDNs the artifact page is allowed to use.
- **Anywhere else** (any static host, or opening `dist/` from disk): solo play, with saves kept in the browser. You can still swap islands with share codes.

## Project layout

```
src/
  engine/   renderer (sky, sky lighting, clouds), post-processing, ambient particles, game thumbnails, input, audio
  world/    voxel world, chunk mesher (ambient occlusion, water, plants), block shader, block registry, raycasts
  player/   controller (jump buffer, coyote time, double jump, glide, climb, swim, knockback), physics, avatar, camera
  game/     game flow, play sessions, hub, build mode, rule cards, islands, bots, minigame base, codec, cosmetics
  game/games/  one file per minigame: its island builder and its rules
  net/      backends (local / server / artifact) and remote players
  ui/       HUD, panels, block icons, touch controls
server/     Node server: static files, WebSocket rooms, gallery API
```

## Extending it

**A new Smart Block.**
1. Add an entry to `DEFS` in `src/world/blocks.js`. Give it an id in `B`, a colour, a pattern from `PAT` and its behaviour flags (`bounce`, `slippery`, `boost`, `conveyor`, `climb`, `kill`...).
2. For a new look, add a pattern branch to the shader in `src/world/blockMaterial.js` and a matching painter in `src/ui/icons.js`.
3. For a new behaviour, handle it in `src/player/controller.js` (movement) or `src/game/session.js` (game events).

**A new Rule Card.**
1. Add it to `RULES` in `src/game/rules.js`.
2. If it changes movement, map it in `rulesToMods`. Otherwise read `this.rules` in `src/game/session.js`.

`sanitizeRules` keeps islands from other players safe, so add any new options there too.

**A new featured island.** Write a builder in `src/game/islands.js`, using the `Builder` helpers (`island`, `box`, `pad`, `tree`, `sprinkle`...), and add it to `FEATURED`. The hub gives it a portal automatically.

**A new minigame.** Add a file in `src/game/games/` that exports an island builder returning `{ world, rules, theme, minigame: { type: 'mygame' } }`, and a class extending `Minigame` (`src/game/minigame.js`) registered with `registerMinigame('mygame', MyGame)`. Override the hooks you need: `start`, `update`, `onAction` (F / click / touch button), `onDeath`, `hud`, `dispose`. Use `spawnBot` and the steering helpers in `src/game/bots.js` for computer players, `startCountdown` for a 3-2-1 start, `announce` for big messages and `finish` to end the game. Then add it to `FEATURED` with a `kind` (genre) and `mg: true`.
