// Single source of truth for the house. Both the 2D plan and the 3D model read this.
// Units: feet. x: 0 (left) to 24 (right), y: 0 (front, road side) to 36 (back).
// Heights (sill, h) are measured from the finished floor of that level.
// Items marked ASSUMED are not given in HOUSE_PROMPT.md.

const IN = 1 / 12;
export const OUTER = 9 * IN;
export const INNER = 4.5 * IN;
const H = INNER / 2; // inner walls are centred on their grid line

export const plot = { x0: -3, x1: 27, y0: -18, y1: 42 };
export const outline = { x0: 0, x1: 24, y0: 0, y1: 36 };

export const heights = {
  plinth: 14 * IN,     // ASSUMED: ground floor is two 7 in steps above the paving
  floorToFloor: 10.5,
  slab: 6 * IN,        // ASSUMED: leaves 10 ft clear inside
  parapet: 3.5,
  railing: 3.5,        // ASSUMED: balcony and stair railing
  stairRoom: 8,        // ASSUMED: clear height of the terrace stair room
};

// ---------- walls ----------
// Each wall is a solid rectangle. `along` is the direction it runs in.
const wx = (id, x0, x1, y0, y1, kind) => ({ id, along: 'x', x0, x1, y0, y1, kind });
const wy = (id, x0, x1, y0, y1, kind) => ({ id, along: 'y', x0, x1, y0, y1, kind });
// Inner walls, given by grid line and extent
const ix = (id, y, x0, x1) => wx(id, x0, x1, y - H, y + H, 'inner');
const iy = (id, x, y0, y1) => wy(id, x - H, x + H, y0, y1, 'inner');

const L = OUTER, R = 24 - OUTER, F = OUTER, B = 36 - OUTER; // inside faces of outer walls

const shell = (p) => [
  wx(`${p}-front`, 0, 24, 0, F, 'outer'),
  wx(`${p}-back`, 0, 24, B, 36, 'outer'),
  wy(`${p}-left`, 0, L, F, B, 'outer'),
  wy(`${p}-right`, R, 24, F, B, 'outer'),
];

// ---------- openings ----------
// `from` is the start along the wall. hinge: 'lo' | 'hi' end of the opening.
// swing: +1 / -1, the direction the leaf opens along the other axis.
const door = (id, wall, from, w, hinge, swing, connects, extra) =>
  ({ id, wall, type: 'door', from, w, h: 7, sill: 0, hinge, swing, connects, ...extra });
const slider = (id, wall, from, connects) =>
  ({ id, wall, type: 'sliding', from, w: 8, h: 7, sill: 0, connects });
const win = (id, wall, from, w = 5) => ({ id, wall, type: 'window', from, w, h: 4, sill: 3 });
const highWin = (id, wall, from) => ({ id, wall, type: 'high-window', from, w: 2, h: 2, sill: 5 });

const room = (id, name, x0, x1, y0, y1) => ({ id, name, x0, x1, y0, y1 });

// ---------- stairs (same on every floor) ----------
const tread = 10 * IN;
const flightW = 4; // ASSUMED: flight width
const sy0 = 14 + H, sy1 = 25 - H; // clear faces of the stair walls
export const stairs = {
  risers: 18, riser: 7 * IN, treadsPerFlight: 8, tread, flightWidth: flightW,
  // Flight 1 is on the front side and rises to the right; flight 2 comes back.
  flight1: { x0: 14, x1: 14 + 8 * tread, y0: sy0, y1: sy0 + flightW },
  flight2: { x0: 14, x1: 14 + 8 * tread, y0: sy1 - flightW, y1: sy1 },
  landing: { x0: 14 + 8 * tread, x1: R, y0: sy0, y1: sy1 },
  // Hole cut in the first floor and terrace slabs
  slabCut: { x0: 14, x1: R, y0: sy0, y1: sy1 },
};
// Under the stairs, ground floor only: panels that close the storage off from the
// gap between the flights. Their tops follow the underside of the stairs.
const lx = stairs.landing.x0, f1 = stairs.flight1, f2 = stairs.flight2;
stairs.waist = 6 * IN;  // ASSUMED: stair slab thickness, measured vertically
stairs.beamDrop = 7 * IN; // ASSUMED: edge beam below the slab, along x = 14
stairs.beam = { x0: 14 - INNER, x1: 14, y0: sy0, y1: sy1 };
stairs.panels = {
  flight1: { x0: 14, x1: lx, y0: f1.y1 - INNER, y1: f1.y1 },
  flight2: { x0: 14, x1: lx, y0: f2.y0, y1: f2.y0 + INNER },
  end: { x0: lx, x1: lx + INNER, y0: f1.y1 - INNER, y1: f2.y0 + INNER },
};
const well = { x0: 14, x1: 14, y0: sy0 + flightW, y1: sy1 - flightW };

// ---------- floors ----------
const ground = {
  id: 'ground', name: 'Ground floor', level: 0,
  rooms: [
    room('living', 'Living', 0, 14, 0, 14),
    room('guest', 'Guest bedroom', 14, 24, 0, 14),
    room('dining', 'Dining', 0, 14, 14, 25),
    room('stair-g', 'Staircase', 14, 24, 14, 25),
    room('bath-g', 'Bathroom', 0, 5, 25, 36),
    room('kitchen', 'Kitchen', 5, 14, 25, 36),
    room('utility', 'Utility', 14, 24, 25, 36),
  ],
  walls: [
    ...shell('g'),
    iy('g-living-guest', 14, F, 14 + H),
    ix('g-guest-stair', 14, 14 + H, R),
    ix('g-mid-back', 25, L, R),
    iy('g-bath-kitchen', 5, 25 + H, B),
    iy('g-kitchen-utility', 14, 25 + H, B),
    // Closes the storage under flight 2. Sits on the dining side of x = 14.
    wy('g-under-stair', 14 - INNER, 14, f2.y0, sy1, 'inner'),
  ],
  openings: [
    slider('g-slider', 'g-front', 1.25, ['outside', 'living']),
    door('main-door', 'g-front', 9.75, 3.5, 'hi', +1, ['outside', 'living'], { main: true }),
    win('w-guest', 'g-front', 15.75, 6),
    door('d-guest', 'g-living-guest', 10.25, 3, 'hi', +1, ['living', 'guest']),
    win('w-dining', 'g-left', 17),
    door('d-bath-g', 'g-mid-back', 1.5, 2.5, 'lo', +1, ['dining', 'bath-g']),
    door('d-kitchen', 'g-mid-back', 10, 3, 'hi', +1, ['dining', 'kitchen']),
    door('d-utility', 'g-kitchen-utility', 29, 3, 'lo', +1, ['kitchen', 'utility']),
    // ASSUMED size 2 ft 6 in x 5 ft. Stays shut.
    { id: 'd-storage', wall: 'g-under-stair', type: 'storage', from: f2.y0 + 0.75, w: 2.5, h: 5, sill: 0 },
    highWin('w-bath-g', 'g-back', 1.75),
    win('w-kitchen', 'g-back', 7),
    win('w-utility', 'g-back', 16.25),
  ],
  openEdges: [['living', 'dining'], ['dining', 'stair-g']],
  railings: [],
};

const first = {
  id: 'first', name: 'First floor', level: 10.5,
  rooms: [
    room('master', 'Master bedroom', 0, 14, 0, 14),
    room('master-bath', 'Master dressing + bath', 14, 24, 0, 14),
    room('lounge', 'Family lounge', 0, 14, 14, 25),
    room('stair-f', 'Staircase', 14, 24, 14, 25),
    room('bed2', 'Bedroom 2', 0, 14, 25, 36),
    room('bath2', 'Bathroom 2', 14, 24, 25, 36),
  ],
  walls: [
    ...shell('f'),
    ix('f-master-lounge', 14, L, R),
    iy('f-master-bath', 14, F, 14 - H),
    ix('f-mid-back', 25, L, R),
    iy('f-bed2-bath2', 14, 25 + H, B),
  ],
  openings: [
    slider('f-slider', 'f-front', 3, ['balcony', 'master']),
    highWin('w-master-bath', 'f-front', 17.75),
    door('d-master', 'f-master-lounge', 10, 3, 'hi', -1, ['lounge', 'master']),
    door('d-master-bath', 'f-master-bath', 7.75, 2.5, 'lo', +1, ['master', 'master-bath']),
    win('w-lounge', 'f-left', 17),
    door('d-bed2', 'f-mid-back', 10, 3, 'hi', +1, ['lounge', 'bed2']),
    door('d-bath2', 'f-bed2-bath2', 28.5, 2.5, 'lo', +1, ['bed2', 'bath2']),
    win('w-bed2', 'f-back', 4.5),
    highWin('w-bath2', 'f-back', 17.75),
  ],
  openEdges: [['lounge', 'stair-f']],
  railings: [
    { ...well, kind: 'stair' },
    { x0: 0, x1: 24, y0: -4, y1: -4, kind: 'glass' },
    { x0: 0, x1: 0, y0: -4, y1: 0, kind: 'glass' },
    { x0: 24, x1: 24, y0: -4, y1: 0, kind: 'glass' },
  ],
  balcony: { id: 'balcony', name: 'Balcony', x0: 0, x1: 24, y0: -4, y1: 0 },
};

// Stair room walls sit just outside the stair. It reaches 3 ft past the top step
// (to x = 11, clear) so there is flat standing space inside the door.
const SX = 11;
const T0 = sy0 - OUTER, T1 = sy1 + OUTER;
const P = INNER; // ASSUMED: parapet thickness, outside face on the outline
const terrace = {
  id: 'terrace', name: 'Terrace', level: 21,
  rooms: [
    { ...room('terrace', 'Open terrace', 0, 24, 0, 36), open: true },
    room('stair-t', 'Stair room', SX, 24, 14, 25),
  ],
  walls: [
    wx('t-front', 0, 24, 0, P, 'parapet'),
    wx('t-back', 0, 24, 36 - P, 36, 'parapet'),
    wy('t-left', 0, P, P, 36 - P, 'parapet'),
    wy('t-right-a', 24 - P, 24, P, T0, 'parapet'),
    wy('t-right-b', 24 - P, 24, T1, 36 - P, 'parapet'),
    wx('t-stair-front', SX - OUTER, 24, T0, sy0, 'outer'),
    wx('t-stair-back', SX - OUTER, 24, sy1, T1, 'outer'),
    wy('t-stair-left', SX - OUTER, SX, sy0, sy1, 'outer'),
    wy('t-stair-right', R, 24, sy0, sy1, 'outer'),
  ],
  openings: [
    // ASSUMED size 3 x 7. Opens outward.
    door('d-terrace', 't-stair-left', sy1 - flightW + 0.5, 3, 'hi', -1, ['stair-t', 'terrace']),
  ],
  openEdges: [],
  // Open drop beside the top step: everything except the arriving flight
  railings: [{ x0: 14, x1: 14, y0: sy0, y1: f2.y0, kind: 'stair' }],
};

export const floors = [ground, first, terrace];

// ---------- outside ----------
export const site = {
  parking: { x0: -3, x1: 27, y0: -18, y1: 0 },
  porch: { x0: 0, x1: 14, y0: -4, y1: 0 },              // ASSUMED: raised to floor level
  porchStep: { x0: 0, x1: 14, y0: -4 - tread, y1: -4 }, // ASSUMED: one 7 in step
  car: { x0: 17, x1: 22.8, y0: -17, y1: -3.5, h: 4.95 }, // ASSUMED: small hatchback
  // ASSUMED: plants. All clear of doors, the porch step and the car.
  beds: [
    { id: 'wall-planter', x0: 15.4, x1: 22.1, y0: -1.5, y1: -0.25, h: 1.3 },
    { id: 'side-bed', x0: -2.55, x1: -1.35, y0: -15.5, y1: -1, h: 0.45 },
  ],
  pots: [
    { floor: 'ground', x: 0.62, y: -3.2, r: 0.55, h: 1.25, plant: 'palm' },
    { floor: 'site', x: 14.75, y: -2.6, r: 0.5, h: 1.3, plant: 'spikes' },
    { floor: 'first', x: 1.1, y: -1, r: 0.55, h: 1.2, plant: 'bush' },
    { floor: 'first', x: 23, y: -1.1, r: 0.55, h: 1.25, plant: 'palm' },
  ],
  tree: { x: 25.5, y: -14.3, h: 11 },
  // Boundary wall on the sides and back (ASSUMED 4 ft 6 in high), open at the front
  boundary: { h: 4.5, t: INNER, postW: 1.1, postH: 5.6 },
};

// ---------- street around the plot (ASSUMED, only for the setting) ----------
const lot = (x0, x1, color, floors, door, stair, rail, more) => ({ x0, x1, y0: 3, y1: 37, color, floors, door, stair, rail, wall: -17.5, ...more });
const facing = { y0: -84, y1: -52, front: 'back', wall: -44 };
export const neighbours = {
  near: {
    houses: [
      lot(-33, -7, '#d9c9ad', 2, 2, 0.55, '#8b8379'), lot(-66, -39, '#c9d0c6', 1, 0, 0.1, '#8b8379'), lot(-99, -72, '#d8b9a0', 2, 1, 0.5, '#f3f0e8'),
      lot(31, 57, '#d5d3cb', 2, 0, 0.1, '#5a5f63'), lot(63, 90, '#dcc79c', 2, 1, 0.55, '#8b8379'), lot(96, 122, '#c7cfd4', 1, 2, 0.2, '#5a5f63'),
      lot(-24, 4, '#d6cfc0', 1, 1, 0.5, '#8b8379', { y0: 52, y1: 84, front: 'back', wall: 100 }), lot(11, 38, '#d3bfa6', 2, 1, 0.3, '#8b8379', { y0: 52, y1: 84, front: 'back', wall: 100 }),
    ],
    trees: [[-22, -7, 15], [-44, -6, 17], [-70, -8, 14], [61, -7, 16], [93, -8, 15], [-6, 47, 15], [30, 47, 17], [46, 48, 14], [-34, 48, 16]],
  },
  // Only shown once you are inside: the street camera stands here
  across: {
    houses: [
      lot(-44, -18, '#cfd3c8', 2, 1, 0.5, '#8b8379', facing), lot(-11, 16, '#dccdb2', 2, 1, 0.1, '#5a5f63', facing), lot(23, 50, '#d7bda8', 1, 0, 0.5, '#8b8379', facing), lot(57, 84, '#d2d2cc', 2, 2, 0.3, '#8b8379', facing),
    ],
    trees: [[-14.5, -47, 15], [19.5, -48, 17], [54, -47, 14], [-48, -48, 16]],
  },
  yards: [{ x0: -101, x1: -3.05, y0: -18, y1: 46 }, { x0: 27.05, x1: 124, y0: -18, y1: 46 }, { x0: -28, x1: 42, y0: 46, y1: 102 }],
};

// Lamp posts on the kerb, shown only in Night mode (ASSUMED)
export const streetLamps = [[-8, -18.3], [31, -18.3]];

// ---------- outside finishes (ASSUMED layout, materials from the brief) ----------
export const facade = {
  stone: { x0: 14, x1: 24 },        // beige stone, full height on the right bay
  stoneDepth: 1.5 * IN,
  stoneReturn: 4,                   // turns the corner by 4 ft
  woodGround: { x0: 9.25, x1: 14 }, // teak battens around the main door
  woodUpper: { x0: 11.1, x1: 14 },  // and beside the bedroom glass door
  downlights: [2.5, 7, 11.5, 18.7],
  // out: thickness of the finish behind the light. z: height above that floor.
  lights: [
    { floor: 'ground', x: 9.5, y: 0, z: 6, dir: [0, -1], out: 0.14 },
    { floor: 'ground', x: 13.63, y: 0, z: 6, dir: [0, -1], out: 0.14 },
    { floor: 'ground', x: 22.9, y: 0, z: 6, dir: [0, -1], out: 0.125 },
    { floor: 'first', x: 1.6, y: 0, z: 6, dir: [0, -1] },
    { floor: 'first', x: 12.55, y: 0, z: 6, dir: [0, -1], out: 0.14 },
    { floor: 'first', x: 22, y: 0, z: 6, dir: [0, -1], out: 0.125 },
    { floor: 'terrace', x: 10.25, y: 20.4, z: 6, dir: [-1, 0] },
  ],
};

// ---------- places in the room list ----------
// Stand at x, y and look towards lx, ly. Furniture must keep these spots free.
const spot = (id, name, floor, x, y, lx, ly) => ({ id, name, floor, x, y, lx, ly });
export const places = [
  spot('yard', 'Front yard', 'ground', 7, -10, 9, 0),
  spot('living', 'Living', 'ground', 11, 12.6, 3.5, 4),
  spot('dining', 'Dining', 'ground', 11.8, 15.4, 4, 21.5),
  spot('kitchen', 'Kitchen', 'ground', 11.2, 28.2, 7.3, 35),
  spot('utility', 'Utility', 'ground', 16, 32.2, 22.5, 28.5),
  spot('bath-g', 'Bathroom', 'ground', 2.4, 28, 3, 36),
  spot('guest', 'Guest bedroom', 'ground', 15.4, 10.4, 21.5, 4.5),
  spot('lounge', 'Family lounge', 'first', 12.3, 17, 4, 21.5),
  spot('master', 'Master bedroom', 'first', 11.4, 9.6, 2.5, 6),
  spot('master-bath', 'Master dressing + bath', 'first', 18.3, 10.6, 18.3, 0),
  spot('bed2', 'Bedroom 2', 'first', 11.4, 29.6, 2.5, 31),
  spot('bath2', 'Bathroom 2', 'first', 15.9, 32, 22, 29.5),
  spot('balcony', 'Balcony', 'first', 12.2, -2.6, 21, -1.4),
  spot('stair-t', 'Stair room', 'terrace', 12.4, 17.2, 21, 23.5),
  spot('terrace', 'Open terrace', 'terrace', 9, 33.4, 5, 10),
];

// ---------- automatic tour ----------
// Places in walking order, and how to look around there: [seconds, degrees to turn (positive = left), degrees up]
export const tour = [
  ['living', [[1, 0, -4], [4.5, -58, -2]]], ['dining', [[0.8, 0, -8], [3, -26, -3]]], ['kitchen', [[0.6, 0, -6], [4, 62, -6]]],
  ['utility', [[2.5, 25, -4]]], ['bath-g', [[2.6, -12, -8]]], ['guest', [[0.6, 0, -6], [3.6, -34, -5]]],
  ['lounge', [[0.6, 0, -5], [4, 60, -3]]], ['master', [[0.6, 0, -7], [3.6, 48, -4]]], ['master-bath', [[2.8, -16, -6]]],
  ['balcony', [[0.6, 0, -4], [3.4, -62, -5]]], ['bed2', [[0.6, 0, -7], [3.2, -28, -5]]], ['bath2', [[2.8, -18, -9]]],
  ['terrace', [[0.5, 0, -4], [4, -60, -2]]],
].map(([id, look]) => {
  const p = places.find((q) => q.id === id);
  return { ...p, z: heights.plinth + floors.find((f) => f.id === p.floor).level, look };
});

// ---------- furniture (ASSUMED layout) ----------
// Plan rectangle of each piece and the way its front faces: N is the back of the house, S the road.
const put = (type, floor, room, x0, x1, y0, y1, face, more) => ({ type, floor, room, x0, x1, y0, y1, face, ...more });
export const furniture = [
  // Living and dining: drawn by the GLB from tools/room. h: height. solid: [x0, x1, y0, y1, z0, z1] where it is not one block.
  put('sofa', 'ground', 'living', 0.85, 4.05, 5, 12, 'E', { h: 3.3 }),
  put('armchair', 'ground', 'living', 2.5, 5.2, 1.3, 4.5, 'N', { h: 3.4 }),
  put('plant', 'ground', 'living', 0.85, 2.45, 1.1, 2.9, 'N', { h: 4.4 }),
  put('coffee', 'ground', 'living', 5.4, 7.2, 6.9, 10.4, 'E', { h: 1.2 }),
  put('tv', 'ground', 'living', 12.65, 13.79, 4.8, 9.8, 'W', { h: 1.6 }),
  put('lamp', 'ground', 'living', 1, 2.2, 12.6, 13.8, 'E', { h: 5.2 }),
  put('dining', 'ground', 'dining', 2.2, 9.4, 15.6, 21.4, 'N', { h: 2.5, solid: [[3.05, 8.55, 17, 20, 0, 2.5], [3.95, 5.4, 15.6, 17.4, 0, 3.2], [6.2, 7.65, 15.6, 17.4, 0, 3.2], [3.95, 5.4, 19.6, 21.4, 0, 3.2], [6.2, 7.65, 19.6, 21.4, 0, 3.2], [2.2, 3.6, 17.75, 19.25, 0, 3.2], [8, 9.4, 17.75, 19.25, 0, 3.2]] }),
  put('sideboard', 'ground', 'dining', 4.9, 9.1, 23.45, 24.79, 'S', { h: 2.7 }),
  // Kitchen
  put('fridge', 'ground', 'kitchen', 5.22, 7.6, 25.25, 27.65, 'E'),
  put('kitchen', 'ground', 'kitchen', 5.19, 13.81, 27.75, 35.25, 'S', { parts: [[5.19, 7.2, 27.75, 35.25], [7.14, 13.81, 33.24, 35.25]] }),
  // Utility
  put('washer', 'ground', 'utility', 21.15, 23.2, 28.2, 30.3, 'W'),
  put('utilitySink', 'ground', 'utility', 17, 23.25, 33.3, 35.25, 'S'),
  put('shelves', 'ground', 'utility', 17.6, 22.6, 25.2, 26.5, 'N'),
  put('basket', 'ground', 'utility', 21.7, 23, 31, 32.3, 'W'),
  // Ground bathroom
  put('basin', 'ground', 'bath-g', 3.4, 4.79, 28.8, 30.15, 'W'),
  put('wc', 'ground', 'bath-g', 2.65, 4.8, 30.3, 31.5, 'W'),
  put('shower', 'ground', 'bath-g', 0.77, 4.79, 32.1, 35.23, 'S', { open: [0.77, 2.65], head: 'E' }),
  // Guest bedroom
  put('bed', 'ground', 'guest', 16.7, 23.2, 4.3, 9.3, 'W', { tone: 'blanketBlue' }),
  put('bedside', 'ground', 'guest', 21.8, 23.2, 2.85, 4.2, 'W'),
  put('bedside', 'ground', 'guest', 21.8, 23.2, 9.4, 10.75, 'W'),
  put('wardrobe', 'ground', 'guest', 17.7, 23.2, 11.8, 13.79, 'S'),
  // Master bedroom
  put('bed', 'first', 'master', 0.8, 7.5, 4.9, 10.9, 'E', { tone: 'blanketGreen' }),
  put('bedside', 'first', 'master', 0.8, 2.2, 3.45, 4.8, 'E'),
  put('bedside', 'first', 'master', 0.8, 2.2, 11, 12.35, 'E'),
  put('tv', 'first', 'master', 12.5, 13.79, 1.4, 6.6, 'W'),
  // Master dressing and bathroom
  put('wardrobe', 'first', 'master-bath', 14.25, 23.2, 11.8, 13.79, 'S'),
  put('dresser', 'first', 'master-bath', 21.75, 23.23, 8, 11, 'W'),
  put('screen', 'first', 'master-bath', 19.6, 23.23, 7.15, 7.35, 'N'),
  put('vanity', 'first', 'master-bath', 14.21, 15.9, 3.4, 6.9, 'E', { basins: 2 }),
  put('wc', 'first', 'master-bath', 14.2, 16.4, 1.35, 2.65, 'E'),
  put('shower', 'first', 'master-bath', 19.9, 23.23, 0.77, 4.6, 'W', { open: [2.7, 4.6], head: 'E' }),
  // Family lounge
  put('sofa', 'first', 'lounge', 2.7, 9.3, 21.75, 24.75, 'S', { seats: 3, tone: 'fabricWarm' }),
  put('coffee', 'first', 'lounge', 4.4, 7.6, 18.2, 20.1, 'S'),
  put('tv', 'first', 'lounge', 2.6, 8.4, 14.21, 15.5, 'N'),
  put('plant', 'first', 'lounge', 1, 2.2, 23.2, 24.4, 'S'),
  // Bedroom 2
  put('bed', 'first', 'bed2', 0.8, 7.4, 28.95, 33.85, 'E', { tone: 'blanketRust' }),
  put('bedside', 'first', 'bed2', 0.8, 2.2, 27.5, 28.85, 'E'),
  put('bedside', 'first', 'bed2', 0.8, 2.2, 33.9, 35.2, 'E'),
  put('wardrobe', 'first', 'bed2', 2.8, 9.2, 25.21, 27.1, 'N'),
  put('desk', 'first', 'bed2', 10.3, 13.79, 31.7, 35.1, 'W'),
  // Bathroom 2
  put('vanity', 'first', 'bath2', 17.6, 20.6, 25.21, 26.9, 'N', { basins: 1 }),
  put('wc', 'first', 'bath2', 21.05, 23.24, 28.2, 29.5, 'W'),
  put('shower', 'first', 'bath2', 19.3, 23.23, 31.4, 35.23, 'W', { open: [31.4, 33.3], head: 'E' }),
  put('cabinet', 'first', 'bath2', 14.25, 16.6, 33.95, 35.23, 'S'),
  // Balcony and terrace
  put('chair', 'first', 'balcony', 15.6, 17.5, -2.1, -0.3, 'S'),
  put('sidetable', 'first', 'balcony', 17.8, 19, -1.7, -0.5, 'S'),
  put('chair', 'first', 'balcony', 19.3, 21.2, -2.1, -0.3, 'S'),
  put('chair', 'terrace', 'terrace', 1.3, 3.2, 26.5, 28.4, 'E'),
  put('sidetable', 'terrace', 'terrace', 1.6, 2.8, 24.9, 26.1, 'E'),
  put('chair', 'terrace', 'terrace', 1.3, 3.2, 22.6, 24.5, 'E'),
  put('plant', 'terrace', 'terrace', 1, 2.2, 29.2, 30.4, 'E'),
  put('plant', 'terrace', 'terrace', 1, 2.2, 20.4, 21.6, 'E'),
];
// Flat rugs, walked over
export const rugs = [
  { floor: 'ground', x0: 3.3, x1: 8.5, y0: 5, y1: 12.2, tone: 'rug' },
  { floor: 'first', x0: 4.6, x1: 9.2, y0: 3.7, y1: 12.1, tone: 'rug' },
  { floor: 'first', x0: 3, x1: 9, y0: 16.4, y1: 21.9, tone: 'rugWarm' },
  { floor: 'ground', x0: 15.3, x1: 19.6, y0: 3.4, y1: 10.2, tone: 'rugWarm' },
  { floor: 'first', x0: 4.4, x1: 8.6, y0: 28, y1: 34.8, tone: 'rug' },
];
// Ceiling lights. z is below the ceiling only for hanging lamps. fan: a ceiling fan instead of a panel.
const light = (floor, x, y, more) => ({ floor, x, y, ...more });
export const ceilingLights = [
  light('ground', 4, 4), light('ground', 10.4, 4), light('ground', 4, 11.2), light('ground', 10.4, 11.2),
  light('ground', 5.8, 18.5, { hang: 4.2 }), light('ground', 11.6, 20.5),
  light('ground', 9.4, 30.2), light('ground', 18.6, 29.6), light('ground', 2.2, 29.6),
  light('ground', 18.7, 2.6), light('ground', 18.7, 10.6),
  light('first', 9.4, 3.2), light('first', 9.4, 11.4), light('first', 4, 3.2), light('first', 4, 11.8),
  light('first', 18.6, 9.4), light('first', 18, 4),
  light('first', 5.6, 16.8), light('first', 11.4, 19.6), light('first', 5.6, 22.2),
  light('first', 10, 28.4), light('first', 4, 28), light('first', 6.5, 34),
  light('first', 18.6, 30),
  light('terrace', 12.6, 19.5, { low: true }), light('terrace', 19, 19.5, { low: true }),
];
export const fans = [{ floor: 'ground', x: 7.2, y: 7.8 }, { floor: 'ground', x: 19.4, y: 6.8 }, { floor: 'first', x: 5.6, y: 7.8 }, { floor: 'first', x: 7.4, y: 19.4 }, { floor: 'first', x: 5.2, y: 31.4 }];

// ---------- helpers ----------
export const wallOf = (floor, o) => floor.walls.find((w) => w.id === o.wall);

// Rectangle an opening cuts out of its wall
export function openingRect(floor, o) {
  const w = wallOf(floor, o);
  return w.along === 'x'
    ? { x0: o.from, x1: o.from + o.w, y0: w.y0, y1: w.y1 }
    : { x0: w.x0, x1: w.x1, y0: o.from, y1: o.from + o.w };
}

// Floor area swept by a door leaf (bounding square) plus hinge and end points
export function doorSwing(floor, o) {
  const w = wallOf(floor, o);
  const hingeAt = o.hinge === 'lo' ? o.from : o.from + o.w;
  const farAt = o.hinge === 'lo' ? o.from + o.w : o.from;
  const alongX = w.along === 'x';
  const face = o.swing > 0 ? (alongX ? w.y1 : w.x1) : (alongX ? w.y0 : w.x0);
  const pt = (a, b) => (alongX ? { x: a, y: b } : { x: b, y: a });
  const hinge = pt(hingeAt, face), closed = pt(farAt, face), open = pt(hingeAt, face + o.swing * o.w);
  return {
    hinge, closed, open,
    x0: Math.min(hinge.x, closed.x, open.x), x1: Math.max(hinge.x, closed.x, open.x),
    y0: Math.min(hinge.y, closed.y, open.y), y1: Math.max(hinge.y, closed.y, open.y),
  };
}

// Clear inside size of a room: grid edges pulled in to the wall faces
export function clearRect(floor, r) {
  const out = { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 };
  const mx = (r.x0 + r.x1) / 2, my = (r.y0 + r.y1) / 2;
  const near = (a, b) => Math.abs(a - b) < 1;
  for (const w of floor.walls) {
    if (w.along === 'y' && w.y0 < my && w.y1 > my) {
      if (near(w.x0, r.x0) && w.x1 > out.x0) out.x0 = w.x1;
      if (near(w.x1, r.x1) && w.x0 < out.x1) out.x1 = w.x0;
    }
    if (w.along === 'x' && w.x0 < mx && w.x1 > mx) {
      if (near(w.y0, r.y0) && w.y1 > out.y0) out.y0 = w.y1;
      if (near(w.y1, r.y1) && w.y0 < out.y1) out.y1 = w.y0;
    }
  }
  return out;
}

export function ftIn(v) {
  const t = Math.round(v * 12), f = Math.floor(t / 12), i = t % 12;
  return i ? `${f}′${i}″` : `${f}′`;
}
