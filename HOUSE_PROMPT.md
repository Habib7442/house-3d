# 3D House Walkthrough: Build Brief

Build a 3D walkthrough of the sample house below that runs in a browser. I see it from the street, click a floor, fly in through the glass door and walk through every room. It is an invented house, for visualization only, not for construction.

## How to work

1. Read this whole file and look at every picture in `references/`. If a picture is missing, use the materials listed below. If a picture disagrees with a size here, this file wins.
2. Put all room, wall, door and window data in one file, `src/house.js`. Draw a labelled 2D floor plan from it, as `plan.html`, for the ground floor, first floor and terrace.
3. **Stop there.** Tell me how to open the plan, list anything that does not fit, and wait until I say "go".
4. After "go", build in the stages below. Run and check each stage before starting the next. Keep a short `PROGRESS.md` so that work can continue if the session stops.

## Tech

- Vite, plain JavaScript and Three.js from npm. No backend, no accounts, no API keys.
- Generate the 2D plan and the 3D model from the same `src/house.js`.
- 1 unit = 1 foot.
- Make simple materials and furniture in code. If you use an outside texture or model, its licence must allow reuse; list it in `CREDITS.md`.
- Must run on phones and slower laptops: limit pixel ratio, reuse geometry and materials, keep few shadow-casting lights.

## House data

Plot 30 ft wide x 60 ft deep, in India, road on the front. Open space: front 18 ft (paved parking), back 6 ft, each side 3 ft. House 24 ft wide x 36 ft deep, 2 floors plus terrace, no lift.

Floor-to-floor height 10 ft 6 in. Outer walls 9 in, inner walls 4.5 in. For the outer walls, the outside face sits on the 24 x 36 outline.

Coordinates in feet, seen from the road: x goes from 0 (left) to 24 (right), y goes from 0 (front) to 36 (back). Rooms use grid lines, so the clear inside size is slightly smaller.

### Ground floor

| Room | x | y | Openings |
|---|---|---|---|
| Living, 14 x 14 | 0-14 | 0-14 | Main door and sliding glass door on front; open to dining |
| Guest bedroom, 10 x 14 | 14-24 | 0-14 | Door from living; wide window on front |
| Dining, 14 x 11 | 0-14 | 14-25 | Open to living and staircase; window on left |
| Staircase, 10 x 11 | 14-24 | 14-25 | Open to dining along x = 14 |
| Bathroom, 5 x 11 | 0-5 | 25-36 | Door from dining; high window on back |
| Kitchen, 9 x 11 | 5-14 | 25-36 | Door from dining; window on back |
| Utility, 10 x 11 | 14-24 | 25-36 | Door from kitchen; window on back |

### First floor

| Room | x | y | Openings |
|---|---|---|---|
| Master bedroom, 14 x 14 | 0-14 | 0-14 | Door from lounge; sliding glass door to balcony |
| Master dressing and bathroom, 10 x 14 | 14-24 | 0-14 | Door from master bedroom; small high window on front |
| Family lounge, 14 x 11 | 0-14 | 14-25 | Open to staircase; window on left |
| Staircase, 10 x 11 | 14-24 | 14-25 | Open to lounge along x = 14 |
| Bedroom 2, 14 x 11 | 0-14 | 25-36 | Door from lounge; window on back |
| Bathroom 2, 10 x 11 | 14-24 | 25-36 | Door from Bedroom 2; high window on back |

Balcony: 24 x 4 ft across the front (y from -4 to 0), glass railing.

### Terrace

Open, 3 ft 6 in parapet, 10 x 11 stair room above the staircase with a door on its left side.

### Doors, windows and stairs

- Main door 3 ft 6 in x 7 ft. Bedroom, kitchen and utility doors 3 x 7 ft. Bathroom doors 2 ft 6 in x 7 ft. Sliding glass doors 8 x 7 ft.
- Normal windows 5 ft wide x 4 ft high (front guest window 6 ft wide), sill at 3 ft. High windows 2 x 2 ft, sill at 5 ft.
- U-shaped stairs, 18 risers of 7 in per floor, 8 treads of 10 in per flight. The first flight starts at the open side (x = 14) and rises to the right, to a landing of about 3 ft against the right wall. The second flight comes back and ends at x = 14 on the floor above. The same stairs continue to the terrace.
- Cut the floor slab above the stairs so there is headroom.

## Look

- Outside: off-white walls, beige stone cladding, teak main door and wood panels, black window frames, glass balcony railing, warm wall lights, a few plants, one simple unbranded car in the parking.
- Inside: light beige vitrified tiles, off-white walls, warm ceiling lights, teak furniture. Kitchen: off-white and teak cabinets, black granite top. Bathrooms: beige stone-look tiles, glass shower partition.
- Basic furniture that fits the real room size and never blocks a door.

## Build stages (after "go")

1. **Shell:** walls, slabs, doors, windows, stairs, balcony, terrace, plot and street.
2. **Outside look:** match `references/front` and `references/side`.
3. **Moving around:**
   - Start on the street. Clicking a floor opens its glass door and flies the camera inside in one smooth shot, with no black fade.
   - Click or tap the floor to walk, drag to look, and pick any room from a list. Add WASD and arrow keys on computers.
   - No passing through walls. Walking on the stairs changes the height smoothly.
4. **Inside:** floors, lights and furniture for every room.
5. **Extras:** automatic tour with play and pause, Day / Dusk / Night switch, and a plain grey 6 ft person walking around to show scale.

## Test before showing me

- Every room can be reached on foot, and the stairs work both ways, up to the terrace.
- The tour never jumps or goes through a wall.
- Nothing floats, flickers or blocks a door.
- If you can take browser screenshots, check every room, the front in all three light modes, and a phone-size screen. If you cannot, say so plainly.
- `npm run build` finishes without errors.

## When finished

Tell me the command to run it, then give three short lists: what came from this brief, what you assumed, and what you could not test. Then ask which three things look most fake to me, and improve only those next.

Do not deploy or publish it unless I ask.
