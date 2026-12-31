// Writes everything Blender needs for one baked room, straight from src/house.js.
// Run: node tools/room/export.mjs living-dining
import fs from 'node:fs';
import * as H from '../../src/house.js';
import { bakedRooms } from '../../src/baked.js';
import { Builder } from '../../src/build/builder.js';
import { makeMaterials } from '../../src/build/materials.js';
import { buildShell } from '../../src/build/shell.js';

const id = process.argv[2] || 'living-dining', B = bakedRooms.find((b) => b.id === id);
Builder.keep = true;
const { root, groups } = buildShell(makeMaterials());
const f = H.floors.find((q) => q.id === B.floor), base = H.heights.plinth + f.level, top = H.heights.floorToFloor - H.heights.slab;
const near = (a, b) => Math.abs(a - b) < 0.03;
const round = (a) => Array.from(a, (v) => +v.toFixed(4));
const tri = (s) => { const p = s.geo.attributes.position.array, o = []; for (let i = 0; i < p.length; i += 3) o.push(p[i], -p[i + 2], p[i + 1] - base); return round(o); };

// ---------- wall and ceiling faces of the rooms, with holes for the openings ----------
// Each face: corners in house coordinates, z from the finished floor, looking into the room
const faces = [], GAP = 0.012; // just in front of the plain walls
let plane = 0; const planes = {}, onPlane = (k) => { plane = planes[k] ||= ++count; }; let count = 0; // faces on one wall share a plane, so its light has no joins
const face = (kind, a, b, c, d, own = true) => faces.push({ kind, plane: own ? ++count : plane, p: [a, b, c, d].map(round) });
function wall(along, at, dir, s0, s1, z1, holes) {
  onPlane(`${along} ${at.toFixed(2)} ${dir}`);
  const v = (s, z) => (along === 'x' ? [s, at + dir * GAP, z] : [at + dir * GAP, s, z]);
  const flip = along === 'x' ? dir > 0 : dir < 0;
  const quad = (a, b, lo, hi) => { if (b - a > 1e-3 && hi - lo > 1e-3) flip ? face('wall', v(b, lo), v(a, lo), v(a, hi), v(b, hi), false) : face('wall', v(a, lo), v(b, lo), v(b, hi), v(a, hi), false); };
  let s = s0;
  for (const h of holes.sort((p, q) => p[0] - q[0])) { quad(s, h[0], 0, z1); quad(h[0], h[1], 0, h[2]); quad(h[0], h[1], h[3], z1); s = h[1]; }
  quad(s, s1, 0, z1);
}
const stairRoom = f.rooms.find((r) => r.id.startsWith('stair'));
for (const r of [...f.rooms.filter((q) => B.rooms.includes(q.id)), stairRoom]) {
  const c = H.clearRect(f, r), z1 = r === stairRoom ? H.heights.floorToFloor : top;
  for (const [along, key, dir] of [['x', 'y0', 1], ['x', 'y1', -1], ['y', 'x0', 1], ['y', 'x1', -1]]) {
    if (near(c[key], r[key]) && !f.walls.some((w) => w.along === along && near(along === 'x' ? w.y0 : w.x0, c[key]))) continue; // open side
    const holes = f.openings.filter((o) => { const w = H.wallOf(f, o); return w.along === along && (near(along === 'x' ? w.y0 : w.x0, c[key]) || near(along === 'x' ? w.y1 : w.x1, c[key])); })
      .map((o) => (o.sill ? [o.from + 0.004, o.from + o.w - 0.004, o.sill + 0.004, o.sill + o.h - 0.004] : [o.from, o.from + o.w, o.sill, o.sill + o.h]));
    const [s0, s1] = along === 'x' ? [c.x0, c.x1] : [c.y0, c.y1];
    if (along === 'y' && key === 'x1' && near(c.x1, 14)) continue; // side open to the stairs; the storage wall is added below
    wall(along, c[key], dir, s0, s1, z1, holes.filter((h) => h[1] > s0 && h[0] < s1));
  }
  if (r !== stairRoom) { onPlane('ceiling'); face('ceiling', [c.x0, c.y0, top - GAP], [c.x0, c.y1, top - GAP], [c.x1, c.y1, top - GAP], [c.x1, c.y0, top - GAP], false); }
}
// Loose walls standing inside the zone, and the beam: their boxes grown by the gap
const grow = (r, z0, z1, kind) => { const g = GAP, a = r.x0 - g, b = r.x1 + g, c = r.y0 - g, d = r.y1 + g; const e = z0 - (z0 > 0 ? g : 0);
  face(kind, [b, c, e], [b, d, e], [b, d, z1], [b, c, z1]); face(kind, [a, d, e], [a, c, e], [a, c, z1], [a, d, z1]); face(kind, [a, c, e], [b, c, e], [b, c, z1], [a, c, z1]); face(kind, [b, d, e], [a, d, e], [a, d, z1], [b, d, z1]);
  if (z0 > 0) face(kind, [a, d, e], [b, d, e], [b, c, e], [a, c, e]); };
const S = H.stairs;
grow(S.beam, top - S.beamDrop, top - GAP * 2, 'beam');
{ // storage wall: two sides around its door
  const w = f.walls.find((q) => q.id === 'g-under-stair'), o = f.openings.find((q) => q.wall === w.id), h = top - S.beamDrop;
  wall('y', w.x0, -1, w.y0, w.y1, h, [[o.from, o.from + o.w, o.sill, o.sill + o.h]]);
  face('wall', [w.x0 - GAP, w.y0 - GAP, 0], [w.x1, w.y0 - GAP, 0], [w.x1, w.y0 - GAP, h], [w.x0 - GAP, w.y0 - GAP, h]);
}
{ // end of the wall between living room and guest room
  const w = f.walls.find((q) => q.id === 'g-living-guest'), y = w.y1 + GAP;
  face('wall', [14.02, y, 0], [w.x0 - GAP, y, 0], [w.x0 - GAP, y, top], [14.02, y, top]);
  face('wall', [w.x0 - GAP, y, 0], [w.x0 - GAP, 14, 0], [w.x0 - GAP, 14, top], [w.x0 - GAP, y, top]);
}
// Window reveals: from the inner wall face to the frame
for (const o of f.openings.filter((q) => ['window', 'high-window'].includes(q.type))) {
  const w = H.wallOf(f, o), mid = [o.from + o.w / 2, (w.y0 + w.y1) / 2]; if (w.along !== 'y') continue;
  if (!(mid[0] > B.zone.y0 && mid[0] < B.zone.y1 && w.x0 < B.zone.x1)) continue;
  const left = w.x0 < 1, a = left ? w.x1 + GAP : w.x0 - GAP, c = (w.x0 + w.x1) / 2 + (left ? 0.14 : -0.14), y0 = o.from + 0.004, y1 = o.from + o.w - 0.004, z0 = o.sill + 0.004, z1 = o.sill + o.h - 0.004;
  face('reveal', [c, y0, z0], [a, y0, z0], [a, y1, z0], [c, y1, z0]); face('reveal', [c, y1, z1], [a, y1, z1], [a, y0, z1], [c, y0, z1]);
  face('reveal', [a, y0, z0], [c, y0, z0], [c, y0, z1], [a, y0, z1]); face('reveal', [c, y1, z0], [a, y1, z0], [a, y1, z1], [c, y1, z1]);
}

const all = Object.values(groups).flatMap((g) => g.userData.solids).filter((s) => s.geo);
const own = all.filter((s) => s.baked).map((s) => ({ id: s.id, mat: s.mat, box: !!s.box, x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, z0: s.z0 - base, z1: s.z1 - base, tri: s.box ? undefined : tri(s) }));
// Everything else only blocks and bounces light: walls, slabs, balcony, boundary, paving
const FAR = 60, block = all.filter((s) => !s.baked && !s.furniture && !/glass/.test(s.id || '') && s.mat !== 'glass' && !/^(land|road|kerb)/.test(s.id || '') && s.x0 > -FAR && s.x1 < FAR + 24)
  .map((s) => ({ id: s.id, mat: s.mat, tri: tri(s) }));
// Neighbouring houses and road: only so the view through the glass is not empty
const scenery = [];
for (const name of ['street', 'across']) root.getObjectByName(name).traverse((o) => {
  if (!o.isMesh) return;
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position.array, c = g.attributes.color.array, by = new Map();
  for (let i = 0; i < p.length; i += 9) { const k = round(c.slice(i, i + 3)).join(); if (!by.has(k)) by.set(k, []); for (let j = 0; j < 9; j += 3) by.get(k).push(p[i + j], -p[i + j + 2], p[i + j + 1] - base); }
  for (const [k, t] of by) scenery.push({ color: k.split(',').map(Number), tri: round(t) });
});
// Door leaves: they block light and show in the still picture. The website draws its own, because they move
const leaves = f.openings.filter((o) => o.type === 'door' || o.type === 'storage').map((o) => {
  const g = groups[f.id].getObjectByName(o.id); g.updateMatrixWorld(true); const b = {};
  g.traverse((m) => { if (!m.isMesh) return; const q = m.geometry.clone().applyMatrix4(m.matrixWorld); q.computeBoundingBox(); const { min, max } = q.boundingBox; (b[m.name] ||= []).push([min.x, max.x, -max.z, -min.z, min.y - base, max.y - base].map((v) => +v.toFixed(4))); });
  return { id: o.id, parts: b };
});
const items = H.furniture.filter((q) => q.floor === f.id && B.rooms.includes(q.room));
const inZone = (q) => q.floor === f.id && (q.x ?? q.x0) < B.zone.x1 && (q.y ?? q.y0) < B.zone.y1;
fs.mkdirSync(new URL('./cache/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL(`./cache/${id}.json`, import.meta.url), JSON.stringify({
  id, base, top, zone: B.zone, faces, own, block, scenery, leaves, furniture: items, rugs: H.rugs.filter(inZone), lights: H.ceilingLights.filter(inZone), fans: H.fans.filter(inZone),
  openings: f.openings.map((o) => ({ ...o, along: H.wallOf(f, o).along, rect: H.openingRect(f, o) })), // Night only: lamps of the rooms next door, seen through the open doors, and the stair landing
  nightFill: [...H.ceilingLights.filter((q) => q.floor === f.id && !inZone(q)).map((q) => ({ x: q.x, y: q.y, z: top - 1, w: 420 })), { x: 21, y: 19.5, z: 9, w: 100 }],
  sun: [-26 - 12, -42 - 14, 52], // same sun as main.js: towards the light
}));
console.log(`${id}: ${faces.length} faces, ${own.length} own solids, ${block.length} light blockers`);
