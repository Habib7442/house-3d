// Walks the real 3D model without a browser. Run: npm run check
// Every small movement of the eye, chest and knee is checked by a ray against the model itself.
import * as THREE from 'three';
import { makeMaterials } from '../src/build/materials.js';
import { buildShell } from '../src/build/shell.js';
import { Builder } from '../src/build/builder.js';
import { Doors } from '../src/walk/doors.js';
import { World, EYE, RADIUS } from '../src/walk/world.js';
import { Walker } from '../src/walk/walker.js';
import { Tour } from '../src/walk/tour.js';
import { flight, ENTRY } from '../src/walk/flight.js';
import { floors, heights as H, places, tour as stops } from '../src/house.js';
import { random } from '../src/build/textures.js';

const errs = [], fail = (m) => { if (errs.length < 25 && !errs.includes(m)) errs.push(m); };
Builder.keep = true;
const { root, groups, across } = buildShell(makeMaterials());
// Pieces drawn by the GLB are tested from the same data the GLB is made from
for (const g of Object.values(groups)) for (const s of g.userData.solids) if (s.baked) { const m = new THREE.Mesh(s.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.name = s.mat; root.add(m); }
root.remove(across); // hidden whenever the camera is outside
root.updateMatrixWorld(true);
const doors = new Doors(root), world = new World(root, groups, doors), w = new Walker(world);
const meshes = [];
root.traverse((o) => o.isMesh && !o.isInstancedMesh && o.name !== 'glow' && o.name !== 'soil' && meshes.push(o));
// Split the model into triangles by area, so thousands of rays stay quick
const tris = new Map(), cell = 3, V = new THREE.Vector3();
const moving = new Set(doors.list.flatMap((d) => (d.kind === 'swing' ? [d.id] : [`${d.id}-1`])));
const isMoving = (o) => { for (; o; o = o.parent) if (moving.has(o.name)) return true; return false; };
for (const m of meshes) {
  if (isMoving(m)) continue;
  const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const t = [0, 1, 2].map((k) => V.fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld).clone());
    t.name = m.name;
    const lo = (a) => Math.max(-20, Math.floor(Math.min(t[0][a], t[1][a], t[2][a]) / cell)), hi = (a) => Math.min(20, Math.floor(Math.max(t[0][a], t[1][a], t[2][a]) / cell));
    for (let x = lo('x'); x <= hi('x'); x++) for (let z = lo('z'); z <= hi('z'); z++) { const k = x * 100 + z; (tris.get(k) || tris.set(k, []).get(k)).push(t); }
  }
}
const ray = new THREE.Ray(), out = new THREE.Vector3(), rc = new THREE.Raycaster(), leaves = meshes.filter(isMoving);
function crosses(a, b) {
  const len = a.distanceTo(b);
  if (len < 1e-7) return null;
  ray.origin.copy(a); ray.direction.subVectors(b, a).divideScalar(len);
  for (const k of new Set([a, b].map((q) => Math.floor(q.x / cell) * 100 + Math.floor(q.z / cell)))) for (const t of tris.get(k) || []) {
    if (ray.intersectTriangle(t[0], t[1], t[2], false, out) && out.distanceTo(a) <= len) return t.name;
  }
  if (doors.list.some((d) => Math.hypot(d.x - a.x, d.y + a.z) < 6)) {
    rc.ray.copy(ray); rc.far = len;
    root.updateMatrixWorld();
    const h = rc.intersectObjects(leaves, false)[0];
    if (h) return `${h.object.parent.name} leaf`;
  }
  return null;
}
const body = [[EYE, 0], [3.4, 0], [1.6, 0], [3.4, 0.5], [3.4, -0.5]]; // height, and offset to each side
const DT = 1 / 60;
let tour = null, frames = 0, feet = 0, maxRise = 0, maxTurn = 0;
function tick(name, keys) {
  const p = w.p, a = { ...p }, e = w.eye, yaw = w.yaw;
  doors.update(DT, { ...p, keys: !!keys }, w.ahead());
  const busy = w.update(DT, keys) | tour?.update(DT);
  frames++; feet += Math.hypot(p.x - a.x, p.y - a.y);
  maxRise = Math.max(maxRise, Math.abs(w.eye - e)); maxTurn = Math.max(maxTurn, Math.abs(w.yaw - yaw));
  if (Math.hypot(p.x - a.x, p.y - a.y) > 9.5 * DT) fail(`${name}: jumped ${Math.hypot(p.x - a.x, p.y - a.y).toFixed(2)} ft`);
  for (const [h, s] of body) {
    const n = crosses(new THREE.Vector3(a.x + s, a.z + h, -a.y), new THREE.Vector3(p.x + s, p.z + h, -p.y));
    if (n) fail(`${name}: went through ${n} at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, height ${p.z.toFixed(1)}`);
  }
  if (world.hit(p.x, p.y, p.z, RADIUS - 0.02)) fail(`${name}: standing inside something at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
  return busy;
}
const zOf = (id) => (id === 'yard' ? 0 : H.plinth + floors.find((f) => f.id === places.find((p) => p.id === id).floor).level);
function walkTo(p, name) {
  if (!w.go({ x: p.x, y: p.y, z: zOf(p.id) }, { x: p.lx, y: p.ly }, true)) return fail(`${name}: no route`);
  let n = 0;
  while (tick(name) && n++ < 60 * 40);
  if (Math.hypot(w.p.x - p.x, w.p.y - p.y) > 0.3 || Math.abs(w.p.z - zOf(p.id)) > 0.05) fail(`${name}: stopped at ${w.p.x.toFixed(1)}, ${w.p.y.toFixed(1)}, ${w.p.z.toFixed(1)}`);
}

// 1. Every place, in order up to the terrace, then back down in reverse, then in mixed order
const yard = places.find((p) => p.id === 'yard'), by = (id) => places.find((p) => p.id === id);
w.place(yard.x, yard.y, 0, 0);
const mixed = ['stair-t', 'kitchen', 'balcony', 'guest', 'terrace', 'utility', 'bath2', 'yard', 'master-bath', 'bath-g', 'bed2'].map(by);
for (const list of [places, [...places].reverse(), mixed]) for (const p of list) walkTo(p, `to ${p.name}`);
// The main door, in and out. Most routes prefer the wide glass door.
for (const [y, z] of [[-2.6, H.plinth], [7, H.plinth], [-2.6, H.plinth]]) {
  let used = 0;
  if (!w.go({ x: 11.5, y, z })) fail('main door: no route');
  for (let n = 0; n < 1500 && tick('main door'); n++) if (Math.abs(w.p.y) < 0.6 && w.p.x > 9.75 && w.p.x < 13.25) used = doors.get('main-door').p;
  if (y > 0 && used < 0.95) fail('main door was not open when walking through');
}
const toured = frames;

// The automatic tour, straight through, then with pauses and detours. It must reach every stop and never turn sharply.
let tourTime = 0, tourTurn = 0;
{
  const old = maxTurn, r = random(11);
  for (const rough of [false, true]) {
    const e = ENTRY.ground; w.place(e.x, e.y, e.z, 0);
    const seen = new Set(); let n = 0;
    tour = new Tour(w, stops); tour.play(); maxTurn = 0;
    for (; !tour.finished && n < 60 * 600; n++) {
      tick('tour');
      if (tour.part >= 0) seen.add(stops[tour.i]?.id);
      if (rough && r() < 1 / 400) {
        tour.pause(); for (let i = 0; i < 40; i++) tick('tour paused');
        if (r() < 0.5) { w.yaw = r() * 6; for (let i = 0; i < 60; i++) tick('tour detour', { forward: 1, side: 0 }); }
        for (let i = 0; i < 60; i++) tick('tour paused');
        if (Math.hypot(w.v.x, w.v.y) > 0.05) fail('tour: still moving while paused');
        tour.play();
      }
    }
    for (const s of stops) if (!seen.has(s.id)) fail(`tour${rough ? ' with pauses' : ''}: never looked around in ${s.name}`);
    if (maxTurn * 57.3 > 1.4) fail(`tour turns ${(maxTurn * 57.3).toFixed(1)} degrees in one frame`);
    if (!rough) tourTime = n * DT;
    tourTurn = Math.max(tourTurn, maxTurn); tour = null;
    const out = ENTRY.terrace; if (!w.go(out, null, true, true)) fail('tour: no way out from the terrace');
    for (let i = 0; i < 3000 && tick('tour way out'); i++);
    if (Math.hypot(w.p.x - out.x, w.p.y - out.y) > 0.3) fail('tour: did not reach the way out');
  }
  maxTurn = Math.max(old, tourTurn);
}
const walked = frames - toured;

// 2. Lean on the keys in random directions from every room: walls must hold
const r = random(5), limit = { x0: -14, x1: 38, y0: -41, y1: 42 };
for (const p of places) for (let k = 0; k < 6; k++) {
  w.place(p.x, p.y, zOf(p.id), r() * 6.28);
  for (let i = 0; i < 240; i++) {
    if (i % 50 === 0) w.yaw = r() * 6.28;
    tick(`pushing in ${p.name}`, { forward: 1, side: Math.sin(i / 40), fast: k % 2 });
  }
  if (w.p.x < limit.x0 || w.p.x > limit.x1 || w.p.y < limit.y0 || w.p.y > limit.y1) fail(`${p.name}: walked off the edge`);
}

// 3. Flights in from every allowed street view, with the doors open as in the app
const pos = new THREE.Vector3(), q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), last = new THREE.Vector3();
let flights = 0, maxJump = 0, maxSwing = 0;
for (const f of floors) {
  doors.list.forEach((d) => { d.p = d.id === ENTRY[f.id].door ? 1 : 0; d.apply(d.p); }); doors.now = null; root.updateMatrixWorld(true);
  for (let az = -52; az <= 52; az += 8) for (const [dist, tilt] of [[36, 1], [36, 20], [50, 12], [70, 35], [125, 1], [125, 30], [60, 69], [36, 69]]) {
    const a = az * Math.PI / 180, t = tilt * Math.PI / 180;
    const from = new THREE.Vector3(12 + dist * Math.cos(t) * Math.sin(a), Math.max(1.5, 12.5 + dist * Math.sin(t)), -12 + dist * Math.cos(t) * Math.cos(a));
    const fl = flight(from, f.id), n = Math.ceil(fl.seconds * 60);
    flights++;
    fl.pose(0, last, q0);
    if (last.distanceTo(from) > 0.01) fail(`flight to ${f.id} jumps at the start`);
    for (let i = 1; i <= n; i++) {
      fl.pose(i / n, pos, q);
      maxJump = Math.max(maxJump, pos.distanceTo(last)); maxSwing = Math.max(maxSwing, q.angleTo(q0));
      const hit = crosses(last, pos);
      if (hit) { fail(`flight to ${f.id} from ${az} deg, ${dist} ft, tilt ${tilt} goes through ${hit}`); break; }
      const h = pos.y, x = pos.x, y = -pos.z;
      if (y > -4.3 && y < 0 && x > 0 && x < 24 && h > 10 && h < 15) fail(`flight to ${f.id} is too close to the balcony`);
      if (Math.hypot(x - 25.6, y + 14.5) < 3.4 && h < 14) fail(`flight to ${f.id} from ${az} deg goes through the tree`);
      last.copy(pos); q0.copy(q);
    }
    const e = ENTRY[f.id];
    if (Math.hypot(last.x - e.x, -last.z - e.y, last.y - e.z - EYE) > 0.01) fail(`flight to ${f.id} ends in the wrong place`);
    if (world.hit(e.x, e.y, e.z)) fail(`${f.id} landing spot is blocked`);
  }
}
if (maxRise > 0.12) fail(`eye height jumps ${maxRise.toFixed(2)} ft in one frame`);
if (maxSwing > 0.09) fail(`flight view swings ${(maxSwing * 57.3).toFixed(1)} degrees in one frame`);
console.log(`\nWalk: ${world.nodes.length} floor points, ${toured} frames on routes and ${walked} on tours, ${frames - toured - walked} pushing at walls, ${Math.round(feet)} ft walked`);
console.log(`Largest change in one frame: height ${(maxRise * 12).toFixed(1)} in, turn ${(maxTurn * 57.3).toFixed(1)} deg. ${flights} flights: ${maxJump.toFixed(1)} ft, ${(maxSwing * 57.3).toFixed(1)} deg`);
console.log(`Tour: ${stops.length} stops in ${tourTime.toFixed(0)} s without the flights, fastest turn ${(tourTurn / DT * 57.3).toFixed(0)} deg a second`);
console.log(errs.length ? `\nPROBLEMS\n- ${errs.join('\n- ')}` : 'Walk checks passed');
process.exitCode = errs.length ? 1 : 0;
