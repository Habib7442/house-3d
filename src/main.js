import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeMaterials } from './build/materials.js';
import { buildShell } from './build/shell.js';
import { loadNight, loadRooms, roomAround, roomLight } from './build/room.js';
import { indoor } from './build/indoor.js';
import { makeNight, prepareOutside } from './night.js';
import { sky } from './build/textures.js';
import { v3 } from './build/builder.js';
import { floors, heights as H, places, tour as tourStops } from './house.js';
import { Doors } from './walk/doors.js';
import { World, surfaces } from './walk/world.js';
import { Walker } from './walk/walker.js';
import { flight, ENTRY, LOOK } from './walk/flight.js';
import { Tour } from './walk/tour.js';
import { makeUI } from './ui.js';

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  document.getElementById('error').hidden = false;
  document.getElementById('loading').remove();
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // refreshed only while a door moves
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const canvas = renderer.domElement;
document.body.prepend(canvas);

const scene = new THREE.Scene();
{
  const s = sky(), pm = new THREE.PMREMGenerator(renderer);
  scene.background = s;
  scene.environment = pm.fromEquirectangular(s).texture;
  scene.environmentIntensity = 0.55;
  pm.dispose();
}
scene.fog = new THREE.Fog('#d6dede', 60, 118);
const hemi = new THREE.HemisphereLight('#f4f7ff', '#d6cdbf', 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d8', 3);
sun.position.set(-26, 52, 42);
sun.target.position.set(12, 0, -14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { near: 1, far: 160 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const materials = makeMaterials(), { root, groups, across, windows } = buildShell(materials);
const night = makeNight({ scene, sun, hemi, materials, indoor, windows, roomLight });
across.visible = false; // houses over the road: hidden while the camera stands there
scene.add(root);

// Fit the shadow area to the whole house, so no corner is lit by mistake
{
  const cam = sun.shadow.camera, house = new THREE.Box3(), p = new THREE.Vector3(), fit = new THREE.Box3();
  for (const [k, g] of Object.entries(groups)) if (k !== 'site' && k !== 'boundary') house.expandByObject(g);
  cam.position.copy(sun.position);
  cam.lookAt(sun.target.position);
  cam.updateMatrixWorld();
  for (let i = 0; i < 8; i++) {
    p.set(i & 1 ? house.max.x : house.min.x, i & 2 ? house.max.y : house.min.y, i & 4 ? house.max.z : house.min.z);
    fit.expandByPoint(p.applyMatrix4(cam.matrixWorldInverse));
  }
  Object.assign(cam, { left: fit.min.x - 1, right: fit.max.x + 1, bottom: fit.min.y - 1, top: fit.max.y + 1 });
  cam.updateProjectionMatrix();
}

root.updateMatrixWorld(true);
const doors = new Doors(root), world = new World(root, groups, doors), walker = new Walker(world), tour = new Tour(walker, tourStops);

const OUT_FOV = 50;
const camera = new THREE.PerspectiveCamera(OUT_FOV, 1, 0.3, 900);
camera.rotation.order = 'YXZ';
const inFov = () => (camera.aspect < 0.8 ? 68 : 58);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { maxPolarAngle: Math.PI * 0.53, minDistance: 36, maxDistance: 130, enablePan: false, minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9, minPolarAngle: 0.35, enableDamping: true, dampingFactor: 0.09 });
controls.target.copy(v3(LOOK.x, LOOK.y, LOOK.z));

// ---------- state ----------
let mode = 'street';       // 'street' | 'flying' | 'walk'
let air = null;            // the flight in progress
let home = true;           // street view not yet touched
let queued = [];           // what to do on landing
let touring = null;        // null | 'play' | 'pause'
const keys = new Set();

const homePosition = () => {
  // Far enough back for the whole front to fit, however narrow the screen
  const half = Math.tan(OUT_FOV / 2 * Math.PI / 180), d = Math.max(46, Math.min(112, 21 / (half * Math.min(camera.aspect, 1.2))));
  return v3(5, -d, 6.5 + (d - 46) * 0.12);
};
const zOfPlace = (p) => (p.id === 'yard' ? 0 : H.plinth + floors.find((f) => f.id === p.floor).level);

function enter(floorId, then) {
  if (mode !== 'street') return;
  const f = flight(camera.position.clone(), floorId);
  mode = 'flying'; controls.enabled = false; home = false;
  air = { f, t: 0, dir: 1, q0: camera.quaternion.clone(), floorId };
  queued = then ? [then] : [];
  ui.setMode(mode); hideHover(); wake();
}

function leave(calm = false) {
  if (mode !== 'walk') return;
  const floorId = floors.reduce((a, f) => (Math.abs(H.plinth + f.level - walker.p.z) < Math.abs(H.plinth + a.level - walker.p.z) ? f : a)).id;
  const e = ENTRY[floorId];
  const lift = () => {
    const eye = v3(e.x, e.y, walker.eye);
    mode = 'flying'; keys.clear();
    air = { f: flight(homePosition(), floorId), t: 0, dir: -1, q0: camera.quaternion.clone(), p0: camera.position.clone().sub(eye), floorId };
    ui.setMode(mode); wake();
  };
  if (Math.hypot(walker.p.x - e.x, walker.p.y - e.y) < 0.4) return lift();
  if (walker.go({ x: e.x, y: e.y, z: e.z }, null, true, calm)) { queued = [lift]; if (!calm) ui.say('Walking to the way out'); wake(true); }
}

function visit(id) {
  const p = places.find((q) => q.id === id);
  const walk = () => {
    if (!walker.go({ x: p.x, y: p.y, z: zOfPlace(p) }, { x: p.lx, y: p.ly }, true)) ui.say('No way to get there from here');
    wake(true);
  };
  if (mode === 'walk') { queued = []; walk(); } else if (mode === 'street') enter(p.floor, walk);
}

// ---------- automatic tour ----------
let awake = null; // keeps a phone screen on while the tour plays
function setTouring(s) {
  touring = s; ui.setTour(s, Math.min(tour.i + 1, tourStops.length), tourStops.length);
  if (s === 'play') awake ||= navigator.wakeLock?.request('screen').catch(() => null); else { awake?.then((l) => l?.release()); awake = null; }
}
function goOn() { if (tour.finished) leave(true); else tour.play(); wake(true); }
function playTour() {
  if (touring === 'play' || (!touring && mode === 'flying')) return;
  const fresh = !touring;
  if (fresh) tour.reset();
  ui.closeRooms(); keys.clear(); showRing(null); hideHover();
  setTouring('play');
  if (mode === 'walk') { queued = []; goOn(); }
  else if (mode === 'street') enter('ground', () => { if (touring === 'play') goOn(); });
  else wake(); // paused in the air
}
function pauseTour() {
  if (touring !== 'play') return;
  if (mode === 'walk') { queued = []; tour.pause(); walker.stop(); }
  setTouring('pause'); wake();
}
function endTour() { pauseTour(); setTouring(null); wake(); }

function fly(dt) {
  // A paused tour slows to a stop in the air
  air.rate = touring === 'pause' ? Math.max(0, (air.rate ?? 1) - dt * 2.5) : Math.min(1, (air.rate ?? 1) + dt * 2.5);
  if (!air.rate) return false;
  dt *= air.rate;
  const door = air.f.entry.door && doors.get(air.f.entry.door);
  air.t = Math.min(1, air.t + dt / air.f.seconds);
  const t = air.dir > 0 ? air.t : 1 - air.t, q = air.q || (air.q = new THREE.Quaternion());
  const u = air.f.pose(t, camera.position, q);
  // The glass door is fully open well before the camera reaches it, and shuts after it has gone
  across.visible = air.dir > 0 ? u > 0.6 : air.t < 0.3; // changes only while they are behind the camera
  if (door) door.hold = air.dir > 0 ? u > 0.3 : t > 0.35;
  const k = THREE.MathUtils.smootherstep(air.t, 0, 0.3);
  camera.quaternion.slerpQuaternions(air.q0, q, k);
  if (air.p0) camera.position.addScaledVector(air.p0, 1 - k);
  camera.fov = THREE.MathUtils.lerp(OUT_FOV, inFov(), THREE.MathUtils.smoothstep(u, 0.45, 1));
  camera.updateProjectionMatrix();
  if (air.t < 1) return true;
  const { floorId, dir } = air, e = air.f.entry;
  if (door) door.hold = false;
  air = null;
  if (dir > 0) {
    camera.rotation.setFromQuaternion(camera.quaternion);
    walker.place(e.x, e.y, e.z, camera.rotation.y, camera.rotation.x);
    mode = 'walk';
  } else {
    mode = 'street'; controls.enabled = true; home = true;
    controls.update();
    if (touring) setTouring(null);
  }
  ui.setMode(mode);
  const next = queued.shift();
  if (next) next();
  return true;
}

// ---------- which room am I in ----------
function placeName() {
  const { x, y, z } = walker.p, f = floors.find((q) => Math.abs(H.plinth + q.level - z) < 1.3);
  if (y < 0 && z > 5) return 'Balcony';
  if (x < 0 || x > 24 || y < 0 || y > 36) return y >= -4 && z > 1 ? 'Porch' : y > -18 ? 'Front yard' : 'Street';
  if (!f) return 'Stairs';
  const r = [...f.rooms].reverse().find((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
  return r ? r.name : f.name;
}

// ---------- pointing at things ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), solid = [], touchable = [];
root.traverse((o) => o.isMesh && !['leaf', 'glow', 'glass'].includes(o.name) && solid.push(o));
root.traverse((o) => o.isMesh && !['leaf', 'glow'].includes(o.name) && touchable.push(o));
function pick(ev, among = solid) {
  ndc.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(among, false)[0];
  if (!hit) return null;
  const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  return { x: hit.point.x, y: -hit.point.z, z: hit.point.y, n, distance: hit.distance };
}
// Highlight box for each floor
const shell = floors.map((f, i) => new THREE.Box3(
  v3(-0.3, f.id === 'terrace' ? 36.3 : 36, 0).setY(i ? H.plinth + f.level - 0.5 : 0),
  v3(24.3, f.id === 'terrace' ? -0.3 : -4.1, 0).setY(H.plinth + f.level + (f.id === 'terrace' ? 9 : 10)),
));
// The floor you can see under the pointer, glass included
function floorAt(ev) {
  const h = pick(ev, touchable);
  if (!h || h.x < -1 || h.x > 25 || h.y < -5 || h.y > 37) return null;
  return [...floors].reverse().find((f) => f.level === 0 || h.z > H.plinth + f.level - H.slab - 0.1).id;
}

const hover = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.2, depthWrite: false }));
hover.visible = false;
const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb55e', transparent: true, opacity: 0.9, depthWrite: false }));
ring.visible = false;
scene.add(hover, ring);
function hideHover() { hover.visible = false; ui.highlight(null); canvas.style.cursor = ''; }
function showHover(id) {
  hover.visible = !!id; ui.highlight(id);
  canvas.style.cursor = id ? 'pointer' : 'grab';
  if (id) {
    const b = shell[floors.findIndex((f) => f.id === id)];
    b.getCenter(hover.position); b.getSize(hover.scale); hover.scale.addScalar(0.12);
  }
  draw();
}
function showRing(p) { ring.visible = !!p; if (p) ring.position.copy(v3(p.x, p.y, p.z + 0.05)); }

// Where a click on the model asks to walk to
function floorPoint(hit) {
  const x = hit.x + hit.n.x * 0.9, y = hit.y - hit.n.z * 0.9;
  let best = null, bd = 2.5;
  const lift = hit.n.y > 0.7 ? 0 : 1; // a wall was clicked: use the floor in front of it
  for (const z of surfaces(x, y)) {
    const d = lift ? (z <= hit.z + 0.6 ? (hit.z - z) / 5 : 99) : Math.abs(z - hit.z);
    if (d < bd) { bd = d; best = z; }
  }
  if (best === null) return null;
  const n = world.nearest(x, y, best);
  if (!n) return null;
  return !world.hit(x, y, best, 0.67, doors.boxes(true)) ? { x, y, z: best } : n;
}

// Tap or click, as opposed to a drag
let down = null, fingers = 0;
canvas.addEventListener('pointerdown', (ev) => {
  fingers++;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  ui.closeRooms();
  down = fingers === 1 && ev.button === 0 ? { x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, moved: false, id: ev.pointerId } : null;
  if (mode === 'walk' && down) canvas.setPointerCapture(ev.pointerId);
  if (mode === 'street') wake();
});
canvas.addEventListener('pointermove', (ev) => {
  if (down && ev.pointerId === down.id) {
    if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 7) down.moved = true;
    if (mode === 'walk' && down.moved) {
      // The view follows the finger, as if holding the picture
      const k = camera.fov * Math.PI / 180 / innerHeight * 1.25;
      walker.yaw += (ev.clientX - down.lx) * k;
      walker.pitch = Math.max(-1.2, Math.min(1.2, walker.pitch + (ev.clientY - down.ly) * k));
      pauseTour();
      walker.lookFree = true; walker.turn = 0; if (!walker.path) walker.face = null;
      ui.used('look'); wake();
    }
    down.lx = ev.clientX; down.ly = ev.clientY;
    if (mode === 'street' && down.moved) { home = false; hideHover(); }
  } else if (ev.pointerType === 'mouse' && !ev.buttons) {
    if (mode === 'street') showHover(floorAt(ev));
    else if (mode === 'walk' && !walker.path && touring !== 'play') { const h = pick(ev); const p = h && h.distance < 60 && floorPoint(h); showRing(p); canvas.style.cursor = p ? 'pointer' : 'grab'; draw(); }
  }
});
const up = (ev) => {
  fingers = Math.max(0, fingers - 1);
  if (!down || ev.pointerId !== down.id) return;
  const click = !down.moved && ev.type === 'pointerup';
  down = null;
  if (!click) return;
  if (mode === 'street') { const id = floorAt(ev); if (id) enter(id); }
  else if (touring === 'play') pauseTour(); // like tapping a video
  else if (mode === 'walk') {
    const h = pick(ev), p = h && floorPoint(h);
    if (p && walker.go(p)) { queued = []; showRing(p); ui.used('walk'); wake(true); } else ui.say('You cannot walk there');
  }
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('pointerleave', () => { if (mode === 'street') { hideHover(); draw(); } else if (!walker.path) { showRing(null); draw(); } });

const MOVE = { KeyW: 1, KeyS: 1, KeyA: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, ShiftLeft: 1, ShiftRight: 1 };
addEventListener('keydown', (ev) => {
  if (ev.code === 'Escape') ui.closeRooms(true);
  if (ev.code === 'Space' && touring && !ev.target.closest?.('button, a')) { ev.preventDefault(); if (touring === 'play') pauseTour(); else playTour(); return; }
  if (mode !== 'walk' || !MOVE[ev.code] || ev.ctrlKey || ev.metaKey || ev.altKey || ui.roomsOpen()) return;
  ev.preventDefault();
  if (!ev.code.startsWith('Shift')) pauseTour();
  keys.add(ev.code);
  if (!ev.code.startsWith('Shift')) { queued = []; showRing(null); ui.used('walk'); }
  wake();
});
addEventListener('keyup', (ev) => keys.delete(ev.code));
addEventListener('blur', () => keys.clear());
const held = (...c) => (c.some((k) => keys.has(k)) ? 1 : 0);
function readKeys() {
  return {
    forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
    side: held('KeyD') - held('KeyA'),
    turn: (held('ArrowLeft') - held('ArrowRight')) * 1.7,
    fast: held('ShiftLeft', 'ShiftRight'),
  };
}

// ---------- draw what is nearest first, so the parts hidden behind it cost nothing ----------
let baked = [], order = '';
const opaque = (g) => { const l = []; g.traverse((o) => { if (o.isMesh && o.name !== 'glow' && !o.material.transparent) l.push(o); }); return l; };
const layers = Object.fromEntries([...Object.entries(groups), ['street', root.getObjectByName('street')], ['across', across]].map(([k, g]) => [k, opaque(g)]));
scene.onBeforeRender = (_, __, c) => {
  const { x, y, z } = c.position, level = y - H.plinth, inside = x > 0 && x < 24 && z < 0 && z > -36 && level > 0;
  const f = inside ? [...floors].reverse().find((q) => level > q.level).id : 'out', key = roomAround(c.position) ? 'room' : f;
  if (key === order) return;
  order = key;
  for (const [k, l] of Object.entries(layers)) { const o = k === f ? -2 : f === 'out' && /garden|boundary|ground|first|terrace/.test(k) ? -1 : /street|across/.test(k) ? 2 : 0; for (const m of l) m.renderOrder = o; }
  for (const m of baked) m.renderOrder = key === 'room' ? -3 : f === 'out' ? 1 : -1;
};

// ---------- frame loop: runs only while something moves ----------
const ui = makeUI({ enter, leave, visit, toggleNight: () => setNight(!nightOn), playTour, pauseTour, endTour });
const middle = new THREE.Vector3(12, 10, -12);
let running = false, last = 0, idle = 0, single = false;
function render() {
  night.follow(camera);
  // Haze hides the edge of the land but always starts well behind the house
  const d = camera.position.distanceTo(middle);
  scene.fog.near = d + 40; scene.fog.far = d + 200;
  renderer.render(scene, camera);
  if (mode === 'street') ui.placeLabels(camera);
}
function draw() {
  if (running || single) return;
  single = true;
  requestAnimationFrame(() => { single = false; if (!running) render(); });
}
function wake(fresh) {
  idle = 0;
  if (fresh) last = performance.now(); // time spent finding a route is not walking time
  if (running) return;
  running = true; last = performance.now();
  requestAnimationFrame(frame);
}
function advance(dt) {
  let busy = fade(dt);
  if (mode === 'flying') busy = fly(dt) || busy;
  else if (mode === 'walk') {
    const k = readKeys(), on = k.forward || k.side, had = !!walker.path;
    busy = walker.update(dt, k) || !!(on || k.turn) || busy;
    if (had && !walker.path) {
      showRing(null);
      const next = queued.shift();
      if (next && walker.arrived) next();
    }
    if (mode === 'walk' && touring === 'play' && !tour.finished) {
      const i = tour.i;
      busy = tour.update(dt) || busy;
      if (tour.i !== i) { if (tour.finished) goOn(); else { setTouring('play'); wake(true); } }
    }
    if (mode === 'walk') {
      camera.position.copy(v3(walker.p.x, walker.p.y, walker.eye));
      camera.rotation.set(walker.pitch, walker.yaw, 0);
      ui.setPlace(placeName());
    }
  } else busy = controls.update() || busy;
  const person = mode === 'walk' ? { ...walker.p, keys: keys.size > 0 } : null;
  if (doors.update(dt, person, walker.ahead())) { renderer.shadowMap.needsUpdate = true; busy = true; }
  return busy;
}
// ---------- day and night ----------
const FADE = 1; // seconds
let nightOn = new URLSearchParams(location.search).get('mode') === 'night', nightReady = false, shade = nightOn ? 1 : 0;
function fade(dt) {
  const to = nightOn && nightReady ? 1 : 0;
  if (shade === to || (nightOn && !nightReady)) return false;
  shade = to ? Math.min(1, shade + dt / FADE) : Math.max(0, shade - dt / FADE);
  night.set(shade);
  return true;
}
async function setNight(on) {
  if (on) prepareOutside(renderer);
  nightOn = on; ui.setNight(on);
  const u = new URL(location.href); if (on) u.searchParams.set('mode', 'night'); else u.searchParams.delete('mode');
  history.replaceState(null, '', u);
  if (on && !nightReady) {
    const sign = setTimeout(() => ui.loading(true), 150);
    try { await loadNight(renderer); nightReady = true; }
    catch (e) { console.error(e); if (nightOn) { ui.say('Night could not be loaded. Check the connection and try again.'); setNight(false); } }
    clearTimeout(sign); ui.loading(false);
  }
  wake();
}

// On slow devices the picture gets a little less sharp instead of jerky
let slow = 0, ratio = renderer.getPixelRatio();
function pace(ms) {
  if (ms > 250) return; // a pause, not a slow frame
  slow = Math.max(0, slow + (ms > 36 ? 1 : -1));
  if (slow < 25 || ratio <= 0.75) return;
  slow = 0; ratio = Math.max(0.75, ratio * 0.85); renderer.setPixelRatio(ratio);
}
function frame(now) {
  pace(now - last);
  // Slow frames are split into small steps, and a long pause never turns into a jump
  let dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), busy = false;
  last = now;
  do { const s = Math.min(dt, 1 / 40); busy = advance(s) || busy; dt -= s; } while (dt > 1e-6);
  render();
  idle = busy || down ? 0 : idle + 1;
  if (idle < 4) requestAnimationFrame(frame); else running = false;
}
controls.addEventListener('change', () => { if (mode === 'street') draw(); });
controls.addEventListener('start', () => wake());
canvas.addEventListener('wheel', () => { if (mode === 'street') { home = false; hideHover(); wake(); } }, { passive: true });

function resize() {
  camera.aspect = innerWidth / innerHeight;
  if (mode === 'walk') camera.fov = inFov();
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (mode === 'street' && home) { camera.position.copy(homePosition()); controls.update(); }
  draw();
}
addEventListener('resize', resize);
resize();
ui.setMode(mode);
if (nightOn) prepareOutside(renderer);
night.set(shade);
const firstNight = nightOn ? setNight(true) : (ui.setNight(false), null); // a ?mode=night link starts dark, without a flash of day
draw();
// The detailed rooms arrive while the street view is already on screen
// The loading screen waits for them, but never long on a slow connection: the street can be used before
ui.progress(0.3);
const patience = setTimeout(() => ui.progress(true), 12000);
const rooms = loadRooms(root, renderer, firstNight, (e) => ui.progress(0.3 + 0.6 * Math.min(1, e.loaded / (e.total || 4.3e6)))).then(async (meshes) => {
  night.set(shade);
  solid.push(...meshes); touchable.push(...meshes);
  baked = meshes; order = '';
  await renderer.compileAsync(root, camera, scene); draw();
  requestAnimationFrame(() => ui.progress(true));
}).catch((e) => { console.error(e); ui.progress(true); ui.say('The room could not be loaded. Check the connection and reload.'); }).finally(() => clearTimeout(patience));

if (import.meta.env.DEV) window.__house = { setNight, get shade() { return shade; }, ready: () => firstNight, night, materials, indoor, THREE, rooms, roomLight, scene, camera, controls, groups, renderer, doors, world, walker, enter, leave, visit, draw, tour, playTour, pauseTour, endTour, get touring() { return touring; }, get mode() { return mode; } };
