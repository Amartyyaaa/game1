# Isleforge

A 3D sandbox you play in the browser. Every floating island is a game, and you can make your own without writing any code.

Walk around a hub with other players, jump through portals into islands, then build one yourself. Snap in **Smart Blocks**, stack **Rule Cards** to turn it into a game mode, press Enter to play-test, and share it so anyone can play or remix it.

## What makes it different

- **Smart Blocks.** Blocks already know how to behave. Bounce pads, boost strips, ice, lava, crumbling floors, blink blocks that swap on a beat, conveyors, climbable vines, lamps, checkpoints, a finish line and coins. You build gameplay just by placing blocks.
- **Rule Cards.** Stack cards on an island to change how it plays: Rising Lava, Double Jump, Glider, Moon Gravity, Speed Up, Tiny, Coin Rush, Countdown, Night and One Life. For example, Rising Lava plus Double Jump makes a tower escape, and Coin Rush plus Countdown makes a treasure hunt.
- **Instant Build ⇄ Test.** Press Enter to drop into your island exactly as a player would. Press Enter again to go back to building, right where you were.
- **Share codes, a gallery and Remix.** Every island fits in a short text code you can paste anywhere. Publish it to the community gallery, and anyone can play it or remix their own copy.
- **Play together.** Other players appear live in the hub and on every island, with chat bubbles and emotes.
- **Wardrobe.** Earn coins by clearing islands (with a bonus for your first clear) and spend them on colours, hats and accessories.

There are four featured islands to start with: Sunny Steps, Lava Tower, Coin Canyon and Moonlight Garden.

## Controls

| Playing | |
| --- | --- |
| Move | W A S D |
| Jump (press again in the air with Double Jump, hold with Glider) | Space |
| Look around | Drag with the mouse (or turn on *Capture mouse* in Settings) |
| Zoom / first person | Mouse wheel / V |
| Turn the camera | Q E |
| Back to your checkpoint | R |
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

On phones and tablets there's a stick on the left for moving and on-screen jump buttons. Drag anywhere to look around.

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
  engine/   renderer, input, audio, particles, sprites
  world/    voxel world, chunk mesher with ambient occlusion, block shader, block registry, raycasts
  player/   controller (jump buffer, coyote time, double jump, glide, climb), physics, avatar, camera
  game/     game flow, play sessions, build mode, rule cards, featured islands, share-code codec, cosmetics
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

**A new featured island.** Write a builder in `src/game/islands.js`, using the `Builder` helpers (`island`, `box`, `pad`, `tree`...), and add it to `FEATURED`.
