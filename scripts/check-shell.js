// Builds the 3D shell without a browser and tests it. Run: npm run check
import * as THREE from 'three';
import { makeMaterials } from '../src/build/materials.js';
import { buildShell } from '../src/build/shell.js';
import { Builder } from '../src/build/builder.js';
import { floors, heights as H, stairs as S, openingRect, doorSwing, wallOf, clearRect, site } from '../src/house.js';

const errs = [];
Builder.keep = true;
const { root, groups } = buildShell(makeMaterials());
// Pieces drawn by the GLB are tested from the same data the GLB is made from
for (const g of Object.values(groups)) for (const s of g.userData.solids) if (s.baked) { const m = new THREE.Mesh(s.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.name = s.mat; root.add(m); }
root.updateMatrixWorld(true);
const solids = Object.values(groups).flatMap((g) => g.userData.solids);
const carBox = new THREE.Box3().setFromObject(root.getObjectByName('car')), cr = site.car;
if (Math.abs(carBox.min.y) > .02) errs.push(`car wheels are at height ${carBox.min.y.toFixed(2)}`);
if (carBox.min.x < cr.x0 - .05 || carBox.max.x > cr.x1 + .05 || carBox.max.z > -cr.y0 + .1 || carBox.min.z < -cr.y1 - .1) errs.push('car is bigger than its space');
const E = 1e-4, AX = ['x', 'y', 'z'];

// 1. No thin or inside-out boxes
for (const s of solids) for (const a of AX) if (!(s[a + 1] - s[a + 0] > E)) errs.push(`${s.floor}/${s.id} has no thickness in ${a}`);

// 2. Flicker: two boxes showing faces on the same plane, facing the same way, overlapping
const boxes = solids.filter((s) => s.box);
const flick = new Set(), slabs = floors.map((f) => H.plinth + f.level);
for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
  const a = boxes[i], b = boxes[j];
  for (const n of AX) for (const side of [0, 1]) {
    if (Math.abs(a[n + side] - b[n + side]) > 0.003) continue;
    if (n === 'z' && !side && slabs.some((t) => a.z0 > t - .01 && a.z0 < t + .07)) continue; // undersides resting on a floor, tile or rug
    if (AX.filter((k) => k !== n).every((k) => Math.min(a[k + 1], b[k + 1]) - Math.max(a[k + 0], b[k + 0]) > 0.003)) flick.add(`${a.floor}/${a.id} and ${b.floor}/${b.id} share a face (${n}${side}) ${a[n + side].toFixed(3)}`);
  }
}
errs.push(...flick);

// 3. Floating: everything must touch something that leads back to the ground
const touch = (a, b) => AX.every((k) => a[k + 0] <= b[k + 1] + 0.02 && b[k + 0] <= a[k + 1] + 0.02);
const seen = new Set([solids.find((s) => s.id === 'plinth')]), todo = [...seen];
while (todo.length) { const a = todo.pop(); for (const b of solids) if (!seen.has(b) && touch(a, b)) { seen.add(b); todo.push(b); } }
for (const s of solids) if (!seen.has(s)) errs.push(`${s.floor}/${s.id} floats`);

// Rays against the real meshes
const rayc = new THREE.Raycaster();
const meshes = []; root.traverse((o) => o.isMesh && o.name !== 'glow' && meshes.push(o));
const ray = (x, y, z, dx, dy, dz, far = 60, only = null) => {
  rayc.set(new THREE.Vector3(x, H.plinth + z, -y), new THREE.Vector3(dx, dz, -dy)); rayc.far = far;
  return rayc.intersectObjects(only ? meshes.filter((m) => only.includes(m.name)) : meshes, false)[0];
};

// 4. Stairs: every step at its exact height, with headroom above
let low = 99, steps = 0;
for (const base of [0, H.floorToFloor]) {
  const at = [];
  for (let i = 0; i < 8; i++) at.push([14 + (i + .5) * S.tread, (S.flight1.y0 + S.flight1.y1) / 2, (i + 1) * S.riser]);
  at.push([22, 19.5, 9 * S.riser]);
  for (let i = 0; i < 8; i++) at.push([S.landing.x0 - (i + .5) * S.tread, (S.flight2.y0 + S.flight2.y1) / 2, (10 + i) * S.riser]);
  at.push([13.8, (S.flight2.y0 + S.flight2.y1) / 2, 18 * S.riser]);
  for (const [x, y, z] of at) {
    steps++;
    const down = ray(x, y, base + z + 1, 0, 0, -1), up = ray(x, y, base + z + .1, 0, 0, 1);
    if (!down || Math.abs(down.distance - 1) > .022) errs.push(`step at x ${x.toFixed(1)}, height ${(base + z).toFixed(2)} is at the wrong height`);
    const head = up ? up.distance + .1 : 99; low = Math.min(low, head);
    if (head < 6.67) errs.push(`headroom ${head.toFixed(2)} ft at x ${x.toFixed(1)}, height ${(base + z).toFixed(2)}`);
  }
}

// 5. Openings: open doors are clear, shut ones and glass are filled, room heights are right
for (const f of floors) {
  for (const o of f.openings) {
    const w = wallOf(f, o), r = openingRect(f, o), alongX = w.along === 'x';
    const cx = alongX ? o.from + o.w * .3 : r.x0 - .5, cy = alongX ? r.y0 - .5 : o.from + o.w * .3;
    const hit = ray(cx, cy, f.level + o.sill + o.h / 2, alongX ? 0 : 1, alongX ? 1 : 0, 0, r.x1 - r.x0 + r.y1 - r.y0 - o.w + 1);
    const open = o.type === 'door' && !o.main && o.id !== 'd-terrace';
    if (open && hit) errs.push(`${o.id} is blocked by ${hit.object.name}`);
    if (!open && !hit) errs.push(`${o.id} has nothing in it`);
    if (hit && /wall|stone|teakDark/.test(hit.object.name)) errs.push(`${o.id} is not cut through the wall`);
  }
  for (const r of f.rooms) {
    if (r.open || r.id.startsWith('stair')) continue;
    const c = clearRect(f, r), x = c.x0 + 1.2, y = c.y1 - 1.2;
    const up = ray(x, y, f.level + 1, 0, 0, 1, 60, ['wall']), down = ray(x, y, f.level + 1, 0, 0, -1, 60, ['tileIn', 'bathTile']);
    if (!up || Math.abs(up.distance + 1 - 10) > .01) errs.push(`${r.id}: ceiling is not at 10 ft`);
    if (!down || Math.abs(down.distance - 1) > .03) errs.push(`${r.id}: floor is missing`);
  }
}

// Open leaves must sit where the plan draws them
for (const f of floors) for (const o of f.openings.filter((d) => d.type === 'door')) {
  const g = root.getObjectByName(o.id), was = g.rotation.y, d = doorSwing(f, o);
  g.rotation.y = g.userData.door.angle; g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g), cx = (b.min.x + b.max.x) / 2, cy = -(b.min.z + b.max.z) / 2;
  if (Math.hypot(cx - (d.hinge.x + d.open.x) / 2, cy - (d.hinge.y + d.open.y) / 2) > .35) errs.push(`${o.id} opens to the wrong place`);
  g.rotation.y = was; g.updateMatrixWorld(true);
}

// 6. Drops at x = 14: terrace railing stops you, arriving flight does not, storage is shut
const yOf = (f) => (f.y0 + f.y1) / 2;
for (let y = S.flight1.y0 + .1; y < S.flight2.y0; y += .1) {
  if (!ray(13, y, 21 + 3.42, 1, 0, 0, 2)) { errs.push(`terrace drop is open at y ${y.toFixed(1)}`); break; }
}
if (ray(13, yOf(S.flight2), 21 + 3, 1, 0, 0, 5)) errs.push('arriving flight is blocked on the terrace');
if (ray(13, yOf(S.flight1), 3, 1, 0, 0, 1.5)) errs.push('first flight is blocked on the ground floor');
for (let y = S.flight2.y0 + .1; y < S.flight2.y1; y += .1) for (const z of [.5, 3, 7, 9]) if (!ray(13, y, z, 1, 0, 0, 1.5)) errs.push(`storage open at y ${y.toFixed(1)}, z ${z}`);
for (let x = 14.2; x < S.landing.x0; x += .2) if (!ray(x, 19.5, .5, 0, 1, 0, 2)) errs.push(`storage open to the gap at x ${x.toFixed(1)}`);

const tris = meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3 * (m.count || 1), 0);
console.log(`\nShell: ${solids.length} solids, ${meshes.length} meshes, ${tris} triangles, ${steps} steps, lowest headroom ${low.toFixed(2)} ft`);
console.log(errs.length ? `\nPROBLEMS\n- ${errs.join('\n- ')}` : 'Shell checks passed');
process.exitCode = errs.length ? 1 : 0;
