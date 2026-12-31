# Progress

Brief: `HOUSE_PROMPT.md`. Work stage by stage and stop after each stage for approval.

| Stage | State |
|---|---|
| 2D plan | Done and approved, 2026-12-30 |
| 1. Shell | Done and approved |
| 2. Outside look | Done and approved |
| 3. Moving around | Done and approved |
| 4. Inside | Done and approved |
| Test: realistic living and dining room, made in Blender | Done, waiting for review |
| 5. Extras | Not started. Do not start before the owner says so |

## Commands

- `npm run dev` opens the 3D model, `npm run plan` opens the 2D plan
- `npm run check` tests the layout data, the 3D shell, then walks every route
- `npm run build` makes the production build in `dist/`

## Realistic rooms (Blender)

Only the living and dining room uses this so far. Needs Blender 5.3 (`D:\Blender\blender.exe`) and Python with Pillow and numpy. From the project folder:

1. `python tools/room/assets.py` downloads the CC0 models and textures into `tools/room/cache` (once, not part of the website).
2. `node tools/room/export.mjs living-dining` writes the room from `house.js` for Blender.
3. `blender -b --factory-startup -P tools/room/build.py -- living-dining scene`, then the same with `bake 64 1024`, `view 64`, `export`, and `still 96 tools/room/renders/living-dining-still.png`. For a quick look use `bake 16 512`. Add group names to bake only those.

- Repeat steps 2 and 3 after any change to walls, doors, windows or furniture of this room in `house.js`. Otherwise the picture and the collisions no longer match.
- Another room: add it to `src/baked.js` and write a placement file in `tools/room/rooms/`.
- `src/build/room.js` loads the result. The light is in the lightmaps; `roomLight.exposure` sets the brightness. `RANGE` must be the same there and in `build.py`.
- The checks still test the furniture and walls of a baked room, because `Builder.keep` keeps them as invisible solids.
- Light is fixed at daytime. Stage 5, Dusk and Night: a baked room needs a second set of lightmaps.

## Files

- `src/house.js`: all sizes and positions. Assumptions are marked ASSUMED.
- `src/plan.js`: 2D plan. `src/build/shell.js`: 3D shell. Both read `house.js`.
- `src/build/builder.js`: merges solids by material. `src/build/materials.js`: all materials.
- `src/build/textures.js`: stone, teak, plaster, paving, grass, road and sky, all made in code.
- `src/build/facade.js`: cladding, battens, coping, balcony ceiling, wall lights. `plants.js`, `car.js`: garden and car.
- `src/main.js`: scene, light, mouse, touch and keys, frame loop. `src/ui.js`: buttons, room list, labels.
- `src/walk/world.js`: floor heights, obstacles, route finding. `walker.js`: movement. `doors.js`: automatic doors. `flight.js`: camera shot in and out. None of these need a browser.
- `src/build/street.js`: boundary setting, plain neighbour houses and trees.
- `src/build/finishes.js`: floor tiles, skirting, bathroom wall tiles, curtains. `furniture.js`: every piece of furniture, rugs, lights and fans.
- `src/build/indoor.js`: light inside the rooms.
- 3D coordinates: house (x, y, z up) becomes three.js (x, z, -y). Paving is height 0, ground floor is 1 ft 2 in.

## Decisions by the owner

- Keep the 2 ft 7 in landing and all assumptions from the plan review.
- Terrace stair room reaches x = 11, giving 3 ft standing space. Door on the left, opens outwards.
- 3 ft 6 in railing along x = 14 in the stair room, open only at the arriving flight.
- Storage under the second flight, closed by a wall along x = 14, with a door that stays shut.

## Notes for later stages

- `references/` is missing. Stages 2 and 4 used the written materials list. Compare again if pictures are added.
- Door groups carry `userData.door.angle`; sliding panels carry `userData.sliding.travel`. Room doors stand open; the main, terrace and storage doors are shut.
- Shadows update only while a door moves, and frames are drawn only while something changes. Stage 5 (walking person) must keep the loop awake with `wake()`.
- The gap between the flights is a 2 ft 8 in dead end on the ground floor. The sides under the stairs are panelled so the storage is closed.
- Finish layout, plants and car positions are in `house.js` (`facade`, `site`), marked ASSUMED.
- Wall lights are off by day (`lamp.emissiveIntensity` 0, `glow` hidden). Stage 5, Dusk and Night: raise `lamp.emissiveIntensity`, set `glow.visible` and `glow.opacity`, and add a few lights.
- Indoor light is worked out in the material shader, per room, so it never shines through walls and needs no real lamps. Stage 5: change `indoor.uDayPower`, `uLampPower` and `uDaylight` in `indoor.js`.
- Furniture is a list in `house.js` (`furniture`, `rugs`, `ceilingLights`, `fans`), all ASSUMED. `npm run check` tests that it fits its room and stays 2 ft from doors, out of door swings, off the stairs and off the viewpoints.
- Mirrors and steel show a plain made-up room, not a true reflection (too slow for phones). Ceiling fans do not turn.
- The houses across the road (`across`) are hidden in the street view, because the camera stands there. The street camera only turns on the road side.
- Sharpness drops by itself on slow devices (`pace` in `main.js`). Measured on Intel UHD 620: 20 to 29 ms a frame.
- A route now ends only on the right floor. Before, a target straight above the start counted as reached.
- Haze distance follows the camera (`placeHaze` in `main.js`). Fixed distances hid the house on phones.
- Vite allows one dev server per project. If one is running, use it instead of starting another.
- Obstacles come from the solids recorded by `Builder`, furniture included.
- `places` in `house.js` holds the room list viewpoints. Furniture must keep them clear.
- The Stage 1 buttons that lifted off the upper floors were replaced by clicking a floor.
- The tour (Stage 5) can chain `walker.go()` calls through `places`.
