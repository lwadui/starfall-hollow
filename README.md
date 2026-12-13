# Starfall Hollow — The Lantern Maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/lwadui/starfall-hollow/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/lwadui/starfall-hollow/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original maze game for the make.fun "best maze game" competition.
Dusk has folded the hedge-maze shut: carry your lantern through eight glowing
groves, gather the three moon shards hidden in each, outwit the shades that
hunt the corridors, and step through the golden gate before the stars go out.

![Starfall Hollow mid-run: lantern keeper, hedge maze, golden EXIT gate, trail map](screenshots/1-cover.jpg)

## How to play

- **Walk** with `WASD` or the arrow keys, or **click any tile** to stroll
  there along the shortest path (the dotted trail previews the route).
- The **golden EXIT gate** throws a beacon pillar you can spot from anywhere;
  the entrance is marked `IN`.
- Your **trail map fills in as you explore** — unexplored grove stays dark,
  and the HUD counts explored percent live.
- Every run is **timed and counted**: time, steps vs. par, shards and
  exploration feed a grade (S / A / B / C) at the gate.
- **Tools change the route**: `Shift` dash (stamina meter), `Space` lantern
  flare (reveals the map around you and stuns nearby shades), `H` hint path
  toward the nearest shard for −150 points.
- **Wrong turns cost**: shades hunt you when you stray close — a touch costs
  +5 seconds and sends you back to the entrance; thorn patches cost +3.
- `P` / `Esc` pause, `R` restart the grove, `M` mute. Sound is synthesized
  live with WebAudio — there are no audio or image files; all art is code.

Groves grow from a 13×9 First Light to the 27×17 Heart of the Hollow, each
with its own palette (emerald dawn, violet deep, amber thicket, frost, ember…),
more shades, more thorns and more braided loops. After dawn breaks you can
keep descending into endless deeper groves. Every maze is generated fresh from
a seed (`?seed=123` in the URL reproduces one).

## Source layout

- `game/index.html` — page structure: HUD chips, board, sidebar, overlays
- `game/style.css` — layout, panels, buttons, title screen
- `game/src/main.js` — bootstrap
- `game/src/game.js` — rules: movement, shade AI, flare/hint/dash, grading, HUD
- `game/src/maze.js` — grove generation, BFS distances, pathfinding
- `game/src/render.js` — canvas painting: hedges, gate beacon, minimap
- `game/src/audio.js` — WebAudio synthesized sound effects
- `game/src/rng.js` — seeded random numbers

## Running it

The game is static files under `game/` with no build step and no network
requests. Serve `game/` with any static HTTP server and open it in desktop
Chrome, e.g. `python3 -m http.server -d game 8080`.

`main.ts` is the competition entry program: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` using the kit's vendored `vendor/makefun-game.ts`.

All art, names and sounds are original and generated in code.
