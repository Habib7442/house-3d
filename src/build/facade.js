// Stage 2 outside finishes: stone, wood battens, coping, balcony ceiling and wall lights.
import * as THREE from 'three';
import { v3 } from './builder.js';
import { facade as FC, floors, heights as H, outline, stairs, wallOf, INNER } from '../house.js';

const holesOn = (f, wall) => f.openings.filter((o) => o.wall === wall).map((o) => ({ x0: o.from, x1: o.from + o.w, z0: o.sill, z1: o.sill + o.h }));

// Flat sheet on the front wall with openings left out
function sheet(b, mat, r, front, back, holes, id) {
  const cuts = (k0, k1) => [...new Set([r[k0], r[k1], ...holes.flatMap((h) => [h[k0], h[k1]]).filter((v) => v > r[k0] && v < r[k1])])].sort((p, q) => p - q);
  const xs = cuts('x0', 'x1'), zs = cuts('z0', 'z1');
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    if (holes.some((h) => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) continue;
    b.box(mat, { x0: xs[i], x1: xs[i + 1], y0: -front, y1: -back }, zs[j], zs[j + 1], id);
  }
}

function battens(b, r, holes) {
  const base = 0.04, deep = base + 0.1, w = 0.13, n = Math.round((r.x1 - r.x0) / 0.21), step = (r.x1 - r.x0 - w) / (n - 1);
  sheet(b, 'teakDark', r, base, 0, holes, 'wood backing');
  for (let i = 0; i < n; i++) {
    const x0 = r.x0 + i * step;
    let runs = [[r.z0, r.z1]];
    for (const h of holes) if (x0 + w > h.x0 && x0 < h.x1) runs = runs.flatMap(([a, c]) => [[a, Math.min(c, h.z0)], [Math.max(a, h.z1), c]]).filter(([a, c]) => c - a > 0.02);
    for (const [a, c] of runs) b.box('teak', { x0, x1: x0 + w, y0: -deep, y1: -base }, a, c, 'wood batten');
  }
}

// Up-and-down wall light. dir is the way it faces; out is the finish thickness behind it.
function wallLight(b, L, materials) {
  const [dx, dy] = L.dir, o = L.out || 0, w = 0.15, d = 0.3, z = L.z;
  const r = (half, a, c) => (dy ? { x0: L.x - half, x1: L.x + half, y0: L.y + dy * (dy < 0 ? c : a), y1: L.y + dy * (dy < 0 ? a : c) }
    : { x0: L.x + dx * (dx < 0 ? c : a), x1: L.x + dx * (dx < 0 ? a : c), y0: L.y - half, y1: L.y + half });
  b.box('metal', r(w, o, o + d), z - 0.4, z + 0.4, 'wall light');
  b.box('lamp', r(w - 0.03, o + 0.06, o + d - 0.03), z + 0.4, z + 0.43, 'wall light lamp');
  b.box('lamp', r(w - 0.03, o + 0.06, o + d - 0.03), z - 0.43, z - 0.4, 'wall light lamp');
  for (const s of [1, -1]) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3), materials.glow);
    g.position.copy(v3(L.x + dx * (o + 0.03), L.y + dy * (o + 0.03), b.base + z + s * 1.25));
    g.lookAt(g.position.clone().add(v3(dx, dy, 0)));
    g.name = 'glow';
    b.extras.push(g);
  }
}

export function addFacade(b, f, materials) {
  const wallTop = H.floorToFloor - H.slab, p = f.id;
  const holes = p === 'terrace' ? [] : holesOn(f, p === 'ground' ? 'g-front' : 'f-front');
  const D = FC.stoneDepth, right = outline.x1;
  const z = { ground: [-H.plinth, wallTop, -H.plinth], first: [0.02, wallTop, -H.slab], terrace: [-H.slab, H.parapet, -H.slab] }[p];
  sheet(b, 'stone', { ...FC.stone, z0: z[0], z1: z[1] }, D, 0, holes, 'stone cladding');
  b.box('stone', { x0: right, x1: right + D, y0: -D, y1: FC.stoneReturn }, z[2], z[1], 'stone return');
  const wood = p === 'ground' ? FC.woodGround : FC.woodUpper;
  battens(b, { ...wood, z0: p === 'ground' ? 0 : z[0], z1: z[1] }, holes);

  // Thin sills under windows on plain walls
  for (const o of f.openings.filter((q) => q.type.includes('window'))) {
    const w = wallOf(f, o), a = o.from - 0.1, c = o.from + o.w + 0.1, s = [o.sill - 0.12, o.sill];
    if (w.id.endsWith('front')) b.box('coping', { x0: a, x1: c, y0: -D - 0.12, y1: -D }, ...s, `${o.id} outer sill`);
    if (w.id.endsWith('back')) b.box('coping', { x0: a, x1: c, y0: w.y1, y1: w.y1 + 0.15 }, ...s, `${o.id} outer sill`);
    if (w.id.endsWith('left')) b.box('coping', { x0: w.x0 - 0.15, x1: w.x0, y0: a, y1: c }, ...s, `${o.id} outer sill`);
  }
  for (const L of FC.lights.filter((l) => l.floor === p)) wallLight(b, L, materials);

  if (p === 'ground') {
    const t = 0.06, lo = -H.plinth, hi = -0.04, o = outline;
    b.box('plinth', { x0: -t, x1: 0, y0: 0, y1: o.y1 }, lo, hi, 'plinth band');
    b.box('plinth', { x0: right, x1: right + t, y0: FC.stoneReturn, y1: o.y1 }, lo, hi, 'plinth band');
    b.box('plinth', { x0: -t, x1: right + t, y0: o.y1, y1: o.y1 + t }, lo, hi, 'plinth band');
  }
  if (p === 'first') {
    // Balcony floor tiles, and a boarded ceiling with small lights underneath
    const c = f.balcony, n = 8, w = (c.y1 - c.y0 - 0.3) / n, z1 = -H.slab, z0 = z1 - 0.08;
    b.box('tile', { x0: 0.2, x1: c.x1 - 0.2, y0: c.y0 + 0.2, y1: 0 }, 0, 0.02, 'balcony tiles');
    for (let i = 0; i < n; i++) b.box('teak', { x0: 0.1, x1: c.x1 - 0.1, y0: c.y0 + 0.1 + i * w, y1: c.y0 + 0.1 + (i + 1) * w - 0.025 }, z0, z1, 'balcony ceiling');
    for (const x of FC.downlights) b.box('lamp', { x0: x - 0.16, x1: x + 0.16, y0: -2.18, y1: -1.86 }, z0 - 0.02, z0, 'ceiling light');
  }
  if (p === 'terrace') {
    const o = outline, P = INNER, e = 0.08, v = 0.18, c = [H.parapet, H.parapet + 0.12];
    const T0 = f.walls.find((w) => w.id === 't-right-a').y1, T1 = f.walls.find((w) => w.id === 't-right-b').y0;
    const cap = (r) => b.box('coping', r, ...c, 'coping');
    cap({ x0: -v, x1: o.x1 + v, y0: -0.22, y1: P + e });
    cap({ x0: -v, x1: o.x1 + v, y0: o.y1 - P - e, y1: o.y1 + v });
    cap({ x0: -v, x1: P + e, y0: P + e, y1: o.y1 - P - e });
    cap({ x0: o.x1 - P - e, x1: o.x1 + v, y0: P + e, y1: T0 });
    cap({ x0: o.x1 - P - e, x1: o.x1 + v, y0: T1, y1: o.y1 - P - e });
    // Terrace tiles around the stair room
    const sx = f.walls.find((w) => w.id === 't-stair-left').x0, tile = (r) => b.box('tile', r, 0, 0.02, 'terrace tiles');
    tile({ x0: P, x1: o.x1 - P, y0: P, y1: T0 });
    tile({ x0: P, x1: o.x1 - P, y0: T1, y1: o.y1 - P });
    tile({ x0: P, x1: sx - 0.04, y0: T0, y1: T1 });
  }
}
