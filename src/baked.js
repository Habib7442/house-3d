// Rooms whose surfaces and furniture come from a GLB made in Blender (see tools/room/).
// The code-made pieces listed here are not drawn; their sizes still count as obstacles.
export const bakedRooms = [
  {
    id: 'living-dining', floor: 'ground', rooms: ['living', 'dining'],
    zone: { x0: 0, x1: 14, y0: 0, y1: 25 }, stair: { x0: 14, x1: 24, y0: 14, y1: 25 },
    doors: ['d-guest', 'd-bath-g', 'd-kitchen', 'd-storage'], // frames and leaves with the new wood
    mainDoor: 'main-door',                                    // outside keeps its look
    glb: '/rooms/living-dining.glb', lightmaps: '/rooms/living-dining-',
    nightmaps: '/rooms/living-dining-night-', parts: ['shell', 'wood', 'stairs', 'floor', 'seats', 'small', 'leaves', 'soft'],
  },
];
const STAIR = /^(flight|landing|panel under|handrail|baluster|railing)/, FINISH = /^(floor tiles|skirting|door sill|curtain)/;
const holds = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

export const bakedRoom = (floor, room) => bakedRooms.find((b) => b.floor === floor && b.rooms.includes(room));
export const bakedAt = (floor, x, y) => bakedRooms.find((b) => b.floor === floor && holds(b.zone, x, y));
// Is this solid drawn by the GLB instead?
export function isBaked(s) {
  return bakedRooms.some((b) => {
    if (b.floor !== s.floor || !s.id) return false;
    if (STAIR.test(s.id)) return true;
    if (b.doors.some((d) => s.id === `${d} frame`)) return true;
    const x = (s.x0 + s.x1) / 2, y = (s.y0 + s.y1) / 2;
    return FINISH.test(s.id) && (holds(b.zone, x, y) || holds(b.stair, x, y));
  });
}
