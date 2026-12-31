// The shell: walls, slabs, openings, stairs, balcony, terrace, plot and street.
// Every position comes from house.js.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addFacade } from './facade.js';
import { Garden, potted } from './plants.js';
import { buildCar } from './car.js';
import { buildStreet } from './street.js';
import { addFinishes } from './finishes.js';
import { addFurniture } from './furniture.js';
import { bakeIndoor } from './indoor.js';
import { floors, heights as H, outline, plot, site, stairs as S, INNER, wallOf, facade } from '../house.js';

const FR = 2 / 12;       // frame width
const WALL_H = H.floorToFloor - H.slab;

// Turns "along the wall / across the wall" into a plan rectangle
const cross = (w) => (w.along === 'x' ? [w.y0, w.y1] : [w.x0, w.x1]);
const flat = (w, a0, a1, c0, c1) => (w.along === 'x' ? { x0: a0, x1: a1, y0: c0, y1: c1 } : { x0: c0, x1: c1, y0: a0, y1: a1 });

function wallHeight(w, f) {
  if (w.kind === 'parapet') return H.parapet;
  if (f.id === 'terrace') return H.stairRoom;
  return w.id === 'g-under-stair' ? WALL_H - S.beamDrop : WALL_H;
}

function addWalls(b, f) {
  for (const w of f.walls) {
    const h = wallHeight(w, f), [c0, c1] = cross(w);
    let at = w.along === 'x' ? w.x0 : w.y0;
    const end = w.along === 'x' ? w.x1 : w.y1;
    const holes = f.openings.filter((o) => o.wall === w.id).sort((p, q) => p.from - q.from);
    for (const o of holes) {
      b.box('wall', flat(w, at, o.from, c0, c1), 0, h, w.id);
      at = o.from + o.w;
      if (o.sill) b.box('wall', flat(w, o.from, at, c0, c1), 0, o.sill, `${o.id} sill`);
      b.box('wall', flat(w, o.from, at, c0, c1), o.sill + o.h, h, `${o.id} head`);
    }
    b.box('wall', flat(w, at, end, c0, c1), 0, h, w.id);
  }
}

function addFrame(b, mat, w, o, c0, c1, bottom) {
  const a0 = o.from, a1 = o.from + o.w, z0 = o.sill, z1 = o.sill + o.h, foot = bottom ? z0 + FR : z0;
  b.box(mat, flat(w, a0, a0 + FR, c0, c1), z0, z1, `${o.id} frame`);
  b.box(mat, flat(w, a1 - FR, a1, c0, c1), z0, z1, `${o.id} frame`);
  b.box(mat, flat(w, a0 + FR, a1 - FR, c0, c1), z1 - FR, z1, `${o.id} frame`);
  if (bottom) b.box(mat, flat(w, a0 + FR, a1 - FR, c0, c1), z0, foot, `${o.id} frame`);
  return { a0: a0 + FR, a1: a1 - FR, z0: foot, z1: z1 - FR };
}

function addWindow(b, w, o) {
  const [c0, c1] = cross(w), c = (c0 + c1) / 2;
  const i = addFrame(b, 'frame', w, o, c - 0.14, c + 0.14, true);
  const n = o.w > 3 ? 2 : 1, step = (i.a1 - i.a0) / n;
  for (let k = 0; k < n; k++) {
    const g0 = i.a0 + k * step + (k ? 0.06 : 0), g1 = i.a0 + (k + 1) * step - (k < n - 1 ? 0.06 : 0);
    if (k) b.box('frame', flat(w, g0 - 0.12, g0, c - 0.1, c + 0.1), i.z0, i.z1, `${o.id} mullion`);
    b.box('glass', flat(w, g0, g1, c - 0.02, c + 0.02), i.z0, i.z1, `${o.id} glass`);
  }
}

// A door leaf or sliding panel with its own origin, so later stages can move it
function movable(b, o, parts, materials, origin) {
  const local = new Builder(b.name, b.base);
  parts(local);
  const g = local.finish(materials);
  g.name = o.id;
  g.children.forEach((m) => m.geometry.translate(-origin[0], 0, origin[1]));
  g.position.set(origin[0], 0, -origin[1]);
  g.userData.solids = undefined;
  b.extras.push(g);
  return { g, solids: local.solids };
}

function addSliding(b, w, o, materials) {
  const [c0, c1] = cross(w), c = (c0 + c1) / 2;
  const i = addFrame(b, 'frame', w, o, c - 0.22, c + 0.22, false);
  b.box('frame', flat(w, i.a0, i.a1, c - 0.22, c + 0.22), 0, 0.04, `${o.id} track`);
  const mid = (i.a0 + i.a1) / 2, s = 0.15, z0 = 0.05, z1 = i.z1 - 0.01;
  [[i.a0 + 0.01, mid + s / 2, c - 0.1], [mid - s / 2, i.a1 - 0.01, c + 0.1]].forEach(([a0, a1, at], k) => {
    const { g, solids } = movable(b, { id: `${o.id}-${k}` }, (p) => {
      const r = (x, y) => flat(w, x, y, at - 0.07, at + 0.07);
      p.box('frame', r(a0, a0 + s), z0, z1, o.id);
      p.box('frame', r(a1 - s, a1), z0, z1, o.id);
      p.box('frame', r(a0 + s, a1 - s), z0, z0 + s, o.id);
      p.box('frame', r(a0 + s, a1 - s), z1 - s, z1, o.id);
      p.box('glass', flat(w, a0 + s, a1 - s, at - 0.02, at + 0.02), z0 + s, z1 - s, `${o.id} glass`);
    }, materials, [0, 0]);
    g.userData.sliding = { id: o.id, panel: k, travel: (k ? -1 : 1) * (i.a1 - i.a0) / 2 };
    b.solids.push(...solids);
  });
}

function addDoor(b, w, o, materials) {
  const [c0, c1] = cross(w), T = 1.6 / 12;
  const i = addFrame(b, 'teak', w, o, c0 - 0.04, c1 + 0.04, false);
  const swing = o.swing || -1, face = swing > 0 ? c1 : c0; // storage door faces the dining room
  const lo = (o.hinge || 'lo') === 'lo';
  const span = (d0, d1) => [Math.min(d0, d1), Math.max(d0, d1)];
  const leaf = flat(w, i.a0 + 0.015, i.a1 - 0.015, ...span(face, face - swing * T));
  const hinge = lo ? i.a0 + 0.015 : i.a1 - 0.015;
  const free = lo ? i.a1 - 0.25 : i.a0 + 0.25;
  const knob = (p, side) => {
    const d = side > 0 ? face : face - swing * T, out = side * swing;
    p.box('metal', flat(w, free - 0.05, free + 0.05, ...span(d, d + out * 0.16)), o.h * 0.45, o.h * 0.45 + 0.45, `${o.id} handle`);
  };
  const origin = w.along === 'x' ? [hinge, face] : [face, hinge];
  const { g, solids } = movable(b, o, (p) => {
    p.box('teak', leaf, 0.03, i.z1 - 0.015, `${o.id} leaf`);
    if (o.main) {
      // Outside: long pull handle and thin brass inlays
      const out = face - swing * T, bar = (a0, a1, d0, d1, z0, z1, mat) => p.box(mat, flat(w, a0, a1, ...span(out - swing * d0, out - swing * d1)), z0, z1, `${o.id} trim`);
      bar(free - 0.05, free + 0.05, 0.12, 0.2, 2.2, 5.2, 'brass');
      for (const z of [2.4, 4.9]) bar(free - 0.03, free + 0.03, 0, 0.12, z, z + 0.08, 'brass');
      for (const z of [1.2, 2.5, 3.8, 5.1, 6.4]) bar(i.a0 + 0.75, i.a1 - 0.1, 0, 0.012, z, z + 0.05, 'brass');
    }
    knob(p, 1);
    if (o.type === 'door' && !o.main) knob(p, -1);
  }, materials, origin);
  if (o.type === 'door') {
    // Quarter turn that takes "towards the free edge" to "the swing side"
    const dir = lo ? 1 : -1;
    const angle = (w.along === 'x' ? 1 : -1) * dir * swing * Math.PI / 2;
    const outside = o.main || o.id === 'd-terrace';
    g.userData.door = { id: o.id, angle };
    g.rotation.y = outside ? 0 : angle; // room doors stand open
  } else b.solids.push(...solids);
}

function addSlab(b, cut) {
  const o = outline, z = [-H.slab, 0];
  b.box('wall', { ...o, y1: cut.y0 }, ...z, 'slab');
  b.box('wall', { ...o, y0: cut.y1 }, ...z, 'slab');
  b.box('wall', { x0: o.x0, x1: cut.x0, y0: cut.y0, y1: cut.y1 }, ...z, 'slab');
  b.box('wall', { x0: cut.x1, x1: o.x1, y0: cut.y0, y1: cut.y1 }, ...z, 'slab');
  b.box('wall', S.beam, -H.slab - S.beamDrop, -H.slab, 'stair beam');
}

const slope = S.riser / S.tread, half = S.riser * (S.treadsPerFlight + 1);
const lx = S.landing.x0, landBottom = half - S.waist;
const under1 = (x) => (x - 14) * slope - S.waist;         // underside of flight 1
const under2 = (x) => half + (lx - x) * slope - S.waist;  // underside of flight 2

function addStairs(b, f) {
  const n = S.treadsPerFlight, r = S.riser, t = S.tread;
  const up = [], back = [];
  for (let i = 0; i < n; i++) {
    up.push([14 + i * t, i * r], [14 + i * t, (i + 1) * r]);
    back.push([lx - i * t, half + i * r], [lx - i * t, half + (i + 1) * r]);
  }
  // Flight 1 runs on under the landing until its underside meets the landing's
  const meet = 14 + half / slope;
  b.profile('stair', [...up, [lx, n * r], [lx, landBottom], [meet, landBottom], [14, -S.waist]], S.flight1.y0, S.flight1.y1, 'flight 1');
  b.profile('stair', [...back, [14, half + n * r], [14, under2(14)], [lx, landBottom]], S.flight2.y0, S.flight2.y1, 'flight 2');
  b.box('stair', S.landing, landBottom, half, 'landing');

  // Railings on the inner edge of both flights and across the landing
  const h = H.railing, y1 = S.flight1.y1 - 0.12, y2 = S.flight2.y0 + 0.12;
  const rail = (za, zb, x0, x1, y) => b.bar('teak', [x0, y, za], [x1, y, zb], 0.16, 'handrail');
  const nose1 = (x) => r + (x - 14) * slope, nose2 = (x) => half + r + (lx - x) * slope;
  rail(nose1(14.12) + h, nose1(lx) + h, 14.12, lx, y1);
  rail(nose2(lx) + h, nose2(14.12) + h, lx, 14.12, y2);
  for (let i = 0; i < n; i++) {
    const a = 14 + (i + 0.5) * t, c = lx - (i + 0.5) * t;
    b.box('metal', { x0: a - 0.03, x1: a + 0.03, y0: y1 - 0.03, y1: y1 + 0.03 }, (i + 1) * r, nose1(a) + h, 'baluster');
    b.box('metal', { x0: c - 0.03, x1: c + 0.03, y0: y2 - 0.03, y1: y2 + 0.03 }, half + (i + 1) * r, nose2(c) + h, 'baluster');
  }
  addRailing(b, { x0: lx + 0.12, x1: lx + 0.12, y0: y1, y1: y2 }, half);

  if (f.id !== 'ground') return;
  const P = S.panels, start = 14 + S.waist / slope;
  b.profile('wall', [[start, 0], [lx, 0], [lx, under1(lx)]], P.flight1.y0, P.flight1.y1, 'panel under flight 1');
  b.profile('wall', [[14, 0], [lx, 0], [lx, landBottom], [14, under2(14)]], P.flight2.y0, P.flight2.y1, 'panel under flight 2');
  b.box('wall', P.end, 0, landBottom, 'panel under landing');
}

// Straight stair railing with balusters about 5 in apart
function addRailing(b, r, z = 0) {
  const len = r.y1 - r.y0, n = Math.max(1, Math.round(len / 0.42)), t = 0.03;
  b.box('teak', { x0: r.x0 - 0.08, x1: r.x0 + 0.08, y0: r.y0, y1: r.y1 }, z + H.railing - 0.16, z + H.railing, 'railing');
  for (let i = 0; i <= n; i++) {
    const y = r.y0 + 0.06 + (i / n) * (len - 0.12);
    b.box('metal', { x0: r.x0 - t, x1: r.x0 + t, y0: y - t, y1: y + t }, z, z + H.railing - 0.16, 'baluster');
  }
}

function addBalcony(b, f) {
  b.box('wall', f.balcony, -H.slab, 0, 'balcony');
  const { x0, x1, y0, y1 } = f.balcony, e = 0.2, h = H.railing;
  const glass = (r) => b.box('glass', r, 0.12, h - 0.1, 'balcony glass');
  const cap = (r) => { b.box('metal', r, h - 0.1, h, 'balcony rail'); b.box('metal', r, 0, 0.12, 'balcony shoe'); };
  const g0 = 0.05, g1 = 0.09, c0 = 0, c1 = 0.14, n = 5, w = (x1 - x0 - 2 * e) / n;
  for (let i = 0; i < n; i++) glass({ x0: x0 + e + i * w + 0.02, x1: x0 + e + (i + 1) * w - 0.02, y0: y0 + g0 + 0.05, y1: y0 + g1 + 0.05 });
  cap({ x0: x0 + 0.05, x1: x1 - 0.05, y0: y0 + 0.05 + c0, y1: y0 + 0.05 + c1 });
  for (const s of [[x0 + 0.05, 1], [x1 - 0.05, -1]]) {
    const at = (a, c) => ({ x0: Math.min(s[0] + s[1] * a, s[0] + s[1] * c), x1: Math.max(s[0] + s[1] * a, s[0] + s[1] * c), y0: y0 + e, y1: s[1] > 0 ? y1 : y1 - facade.stoneDepth });
    glass(at(g0, g1));
    cap(at(c0, c1));
  }
}

function buildSite(materials) {
  const b = new Builder('site', 0), p = plot, o = outline, far = 320;
  b.box('paving', site.parking, -0.5, 0, 'parking');
  b.box('yard', { x0: p.x0, x1: o.x0, y0: 0, y1: p.y1 }, -0.5, 0, 'left side');
  b.box('yard', { x0: o.x1, x1: p.x1, y0: 0, y1: p.y1 }, -0.5, 0, 'right side');
  b.box('yard', { x0: o.x0, x1: o.x1, y0: o.y1, y1: p.y1 }, -0.5, 0, 'back');
  b.box('stair', site.porch, 0, H.plinth, 'porch');
  b.box('stair', site.porchStep, 0, H.plinth / 2, 'porch step');
  // Street and land around the plot
  const road = p.y0 - 0.5;
  b.box('kerb', { x0: -far, x1: far + 24, y0: road, y1: p.y0 }, -0.5, -0.05, 'kerb');
  b.box('road', { x0: -far, x1: far + 24, y0: road - 22, y1: road }, -0.6, -0.3, 'road');
  for (let x = -far + 4; x < far + 20; x += 12) b.box('line', { x0: x, x1: x + 5, y0: road - 11.2, y1: road - 10.8 }, -0.3, -0.28, 'road line');
  b.box('ground', { x0: -far, x1: far + 24, y0: road - far, y1: road - 22 }, -0.6, -0.15, 'land across the road');
  b.box('ground', { x0: -far, x1: p.x0, y0: p.y0, y1: far }, -0.6, -0.15, 'land on the left');
  b.box('ground', { x0: p.x1, x1: far + 24, y0: p.y0, y1: far }, -0.6, -0.15, 'land on the right');
  b.box('ground', { x0: p.x0, x1: p.x1, y0: p.y1, y1: far }, -0.6, -0.15, 'land behind');
  return b.finish(materials);
}

// Car, planters, tree and pots standing on the paving
function buildGarden(materials) {
  const b = new Builder('garden', 0), g = new Garden(materials);
  for (const p of site.beds) {
    const t = 0.2, h = p.h, inner = { x0: p.x0 + t, x1: p.x1 - t, y0: p.y0 + t, y1: p.y1 - t };
    const mat = p.id === 'wall-planter' ? 'stone' : 'coping';
    b.box(mat, { ...p, y1: inner.y0 }, 0, h, p.id);
    b.box(mat, { ...p, y0: inner.y1 }, 0, h, p.id);
    b.box(mat, { ...inner, x0: p.x0, x1: inner.x0 }, 0, h, p.id);
    b.box(mat, { ...inner, x0: inner.x1, x1: p.x1 }, 0, h, p.id);
    b.box('soil', inner, 0, h - 0.1, `${p.id} soil`);
    const long = p.x1 - p.x0 > p.y1 - p.y0, len = long ? p.x1 - p.x0 : p.y1 - p.y0, n = Math.round(len / 1.15);
    for (let i = 0; i < n; i++) {
      const a = 0.6 + i * (len - 1.2) / (n - 1), x = long ? p.x0 + a : (p.x0 + p.x1) / 2, y = long ? (p.y0 + p.y1) / 2 : p.y0 + a;
      if (long && i % 3 === 1) g.spikes(x, y, h - 0.1, 1.7, 20);
      else g.bush(x, y, h + 0.3, 0.72, 0.62, 0.75 + (i % 2) * 0.2, 170, i % 2 ? { hue: 0.23, light: 0.33 } : {});
    }
  }
  g.tree(site.tree.x, site.tree.y, site.tree.h);
  site.pots.filter((p) => p.floor === 'site').forEach((p) => potted(g, p, 0));
  b.extras.push(...g.finish(), buildCar(site.car, site.car.h, materials));
  return b.finish(materials);
}

// Low wall on both sides and the back; the front is open between gate posts
function buildBoundary(materials) {
  const b = new Builder('boundary', 0), p = plot, { h, t, postW: w, postH } = site.boundary, back = p.y1, z = [0, h];
  b.box('wall', { x0: p.x0, x1: p.x0 + t, y0: p.y0 + w, y1: back }, ...z, 'left boundary');
  b.box('wall', { x0: p.x1 - t, x1: p.x1, y0: p.y0 + w, y1: back }, ...z, 'right boundary');
  b.box('wall', { x0: p.x0 + t, x1: p.x1 - t, y0: back - t, y1: back }, ...z, 'back boundary');
  const e = 0.07, cap = (r) => b.box('coping', r, h, h + 0.14, 'boundary cap');
  cap({ x0: p.x0 - e, x1: p.x0 + t + e, y0: p.y0 + w, y1: back + e });
  cap({ x0: p.x1 - t - e, x1: p.x1 + e, y0: p.y0 + w, y1: back + e });
  cap({ x0: p.x0 + t + e, x1: p.x1 - t - e, y0: back - t - e, y1: back + e });
  for (const x of [p.x0, p.x1 - w]) {
    b.box('stone', { x0: x, x1: x + w, y0: p.y0, y1: p.y0 + w }, 0, postH, 'gate post');
    b.box('coping', { x0: x - 0.1, x1: x + w + 0.1, y0: p.y0 - 0.1, y1: p.y0 + w + 0.1 }, postH, postH + 0.2, 'gate post cap');
  }
  return b.finish(materials);
}

export function buildShell(materials) {
  const root = new THREE.Group(), groups = { site: buildSite(materials) };
  for (const f of floors) {
    const b = new Builder(f.id, H.plinth + f.level);
    if (f.id === 'ground') b.box('wall', outline, -H.plinth, 0, 'plinth');
    else addSlab(b, S.slabCut);
    addWalls(b, f);
    for (const o of f.openings) {
      const w = wallOf(f, o);
      if (o.type === 'door' || o.type === 'storage') addDoor(b, w, o, materials);
      else if (o.type === 'sliding') addSliding(b, w, o, materials);
      else addWindow(b, w, o);
    }
    if (f.id !== 'terrace') addStairs(b, f);
    // Data gives the edge line; the railing stands just inside it on the floor
    for (const r of f.railings) if (r.kind === 'stair') addRailing(b, { ...r, x0: r.x0 - 0.1 });
    if (f.balcony) addBalcony(b, f);
    addFacade(b, f, materials);
    addFinishes(b, f);
    const before = b.solids.length;
    addFurniture(b, f, materials);
    for (const s of b.solids.slice(before)) s.furniture = true;
    const g = new Garden(materials), pots = site.pots.filter((p) => p.floor === f.id);
    if (pots.length) { pots.forEach((p) => potted(g, p, b.base + (f.id === 'first' ? 0.02 : 0))); b.extras.push(...g.finish()); }
    groups[f.id] = b.finish(materials);
  }
  groups.garden = buildGarden(materials);
  groups.boundary = buildBoundary(materials);
  const t = floors[2], left = t.walls.find((w) => w.id === 't-stair-left'), fw = t.walls.find((w) => w.id === 't-stair-front'), bw = t.walls.find((w) => w.id === 't-stair-back');
  const roof = new Builder('roof', H.plinth + t.level + H.stairRoom);
  roof.box('wall', { x0: left.x0 - 0.5, x1: 24, y0: fw.y0 - 0.5, y1: bw.y1 + 0.5 }, 0, H.slab, 'stair room roof'); // ASSUMED 6 in overhang
  groups.roof = roof.finish(materials);
  root.add(...Object.values(groups));
  bakeIndoor(Object.values(groups).flatMap((g) => g.userData.solids));
  const street = buildStreet(materials);
  root.add(street.near, street.across);
  return { root, groups, across: street.across, windows: street.windows };
}
