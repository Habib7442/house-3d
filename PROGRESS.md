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
| Day / Night switch (no Dusk) | Done with the final bake, waiting for review |
| 5. Other extras | Not started. Do not start before the owner says so |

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
- Night: add `night` as the last word of `bake`, `view`, `export` or `still`. It uses the same `.blend` and light coordinates with daylight off and lamps on (`opened()` in `build.py`), and writes only `*-night-*` files. The GLB and the day files are not touched. Quick bake: `bake 16 512 night`, 2 minutes. Final: `bake 64 1024 night`, 17 minutes, then `view 64 night` and `export night`.

## Day and Night

- `src/night.js` blends everything with one number from 0 (day) to 1 (night). At 0 every value is the old one, so Day does not change. `setNight()` in `main.js` runs the 1 second fade. `?mode=night` starts at night.
- Night files (about 1.1 MB) are fetched on first use by `loadNight()` in `room.js`. If that fails, the page stays in Day and says so.
- Outside lamps are not real lights. Their light is worked out once into two small 3D tables (`prepareOutside`). A new lamp is one `lamp(...)` line in `night.js`.
- Street lamps, gate lanterns and lit neighbour windows exist only at night.
- Baked at night: living, dining and the ground floor stairs. All other rooms use the shader lamps in `indoor.js`, up to 4 per room, without shadows: guest room, kitchen, utility and bathroom on the ground floor, the whole first floor, and the terrace stair room.
- Brightness: `roomLight.nightGain` for the baked room, `uLampPower` and `uLampFill` in `night.js` for the others.
- Nearest parts are drawn first (`layers` in `main.js`), so hidden parts cost nothing.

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

## Stage 5: automatic tour (done, waiting for approval)

- Stops, looks and their order are in `house.js` (`tour`). The logic is in `src/walk/tour.js`, the buttons in `main.js` and `ui.js`.
- 13 stops, about 2 min 30 s with the flights in and out. `tour` walks slower and turns more gently than a normal walk (`calm` in `walker.js`).
- Dragging, tapping the picture or a walking key pauses it. Play goes on from where the visitor is standing. Space also plays and pauses.
- `npm run check` runs the whole tour against the walls, once straight through and once with random pauses and detours.
- Real browser run: 58 fps, no jump. The only pause was the first switch to Night (0.8 s).
- Not started: Dusk, walking person.

## Branding

- `src/brand.js`: name, logo, colours, link, WhatsApp number and texts. `vite.config.js` puts them into `index.html` and `plan.html` in place of `{{name}}` and so on.
- After changing the brand, run `node tools/brand/make-images.mjs <dev server port>`. It makes the link preview and phone icon again.
- The link preview needs the full site address. Vercel gives it by itself; elsewhere fill in `site` in `brand.js`.
- The loading screen closes when the living room is ready, when it fails, or 12 seconds after the house is built.
- Buttons, hint, room name, room list and floor labels were measured at 10 screen sizes, 320 to 1366 px wide, with no overlap.
- Street-lamp glow at night was made smaller and softer (`night.js`).
- `tools/video/record.mjs` records a walkthrough video. It records the tour by day or by night with the logo and room names, about 14 minutes for both side by side in Full HD. Videos stay in `videos/`, outside git.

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
- Wall lights are off by day (`lamp.emissiveIntensity` 0, `glow` hidden). `night.js` turns them on.
- Indoor light is worked out in the material shader, per room, so it never shines through walls and needs no real lamps. `night.js` changes its values at night.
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
