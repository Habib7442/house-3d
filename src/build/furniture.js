// Furniture made from simple parts, placed from the list in house.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Garden } from './plants.js';
import { bakedAt, bakedRoom } from '../baked.js';
import { ceilingLights, fans, furniture, heights as H, rugs } from '../house.js';

const WALL = 0.02; // floor tile thickness: furniture stands on top of it

// Local axes for one piece: u runs left to right seen from its front, v from its back to its front
class Piece {
  constructor(b, f, garden) {
    this.b = b; this.f = f; this.garden = garden;
    const wide = f.face === 'N' || f.face === 'S';
    this.w = wide ? f.x1 - f.x0 : f.y1 - f.y0;
    this.d = wide ? f.y1 - f.y0 : f.x1 - f.x0;
  }
  at(u, v) {
    const { x0, x1, y0, y1, face } = this.f;
    return face === 'S' ? [x0 + u, y1 - v] : face === 'N' ? [x1 - u, y0 + v] : face === 'E' ? [x0 + v, y0 + u] : [x1 - v, y1 - u];
  }
  r(u0, u1, v0, v1) { const [a, b] = this.at(u0, v0), [c, d] = this.at(u1, v1); return { x0: Math.min(a, c), x1: Math.max(a, c), y0: Math.min(b, d), y1: Math.max(b, d) }; }
  box(mat, u0, u1, v0, v1, z0, z1, id) { this.b.box(mat, this.r(u0, u1, v0, v1), z0 + WALL, z1 + WALL, id || this.f.type); }
  // Rounded, for cushions and china
  soft(mat, u0, u1, v0, v1, z0, z1, rad = 0.12) {
    const r = this.r(u0, u1, v0, v1), w = r.x1 - r.x0, d = r.y1 - r.y0, h = z1 - z0;
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(rad, w / 2.01, d / 2.01, h / 2.01));
    this.put(mat, g, r, z0, z1);
  }
  put(mat, g, r, z0, z1) {
    const z = this.b.base + WALL;
    g.translate((r.x0 + r.x1) / 2, z + (z0 + z1) / 2, -(r.y0 + r.y1) / 2);
    this.b.put(mat, g, { id: this.f.type, soft: true, ...r, z0: z + z0, z1: z + z1 });
  }
  cyl(mat, u, v, rad, z0, z1, top = rad, seg = 20) {
    const [x, y] = this.at(u, v), m = Math.max(rad, top);
    this.put(mat, new THREE.CylinderGeometry(top, rad, z1 - z0, seg), { x0: x - m, x1: x + m, y0: y - m, y1: y + m }, z0, z1);
  }
  ball(mat, u, v, z, rad, flat = 1) {
    const [x, y] = this.at(u, v);
    this.put(mat, new THREE.SphereGeometry(rad, 16, 12).scale(1, flat, 1), { x0: x - rad, x1: x + rad, y0: y - rad, y1: y + rad }, z - rad * flat, z + rad * flat);
  }
  legs(mat, u0, u1, v0, v1, z, t = 0.13) { for (const u of [u0, u1 - t]) for (const v of [v0, v1 - t]) this.box(mat, u, u + t, v, v + t, 0, z); }
}

// Cupboard fronts: panels with thin gaps and a small handle
function fronts(p, mat, u0, u1, v, z0, z1, n, handle = 'metal', high = false) {
  const w = (u1 - u0) / n;
  for (let i = 0; i < n; i++) {
    const a = u0 + i * w + 0.012, b = a + w - 0.024;
    p.box(mat, a, b, v, v + 0.06, z0 + 0.012, z1 - 0.012);
    const h = i % 2 ? a + 0.1 : b - 0.13, z = high ? (z0 + z1) / 2 - 0.4 : z1 - 0.75;
    if (handle) p.box(handle, h, h + 0.035, v + 0.06, v + 0.1, z, z + (high ? 0.8 : 0.5));
  }
}
function drawers(p, mat, u0, u1, v, z0, z1, n) {
  const h = (z1 - z0) / n;
  for (let i = 0; i < n; i++) {
    p.box(mat, u0 + 0.012, u1 - 0.012, v, v + 0.06, z0 + i * h + 0.012, z0 + (i + 1) * h - 0.012);
    const m = (u0 + u1) / 2;
    p.box('metal', m - 0.25, m + 0.25, v + 0.06, v + 0.1, z0 + (i + 0.72) * h, z0 + (i + 0.72) * h + 0.035);
  }
}
const mirror = (p, u0, u1, z0, z1) => { p.box('brass', u0 - 0.05, u1 + 0.05, -0.035, 0.05, z0 - 0.05, z1 + 0.05, 'mirror'); p.box('mirror', u0, u1, 0.05, 0.06, z0, z1, 'mirror'); };
function tap(p, u, v, z, h = 0.55) { p.box('steel', u - 0.04, u + 0.04, v, v + 0.08, z, z + h); p.box('steel', u - 0.035, u + 0.035, v + 0.08, v + 0.42, z + h - 0.08, z + h); }
function books(p, u0, u1, v0, v1, z, seed) {
  const mats = ['bookA', 'bookB', 'bookC', 'fabricWarm'];
  for (let u = u0, i = seed; u < u1 - 0.12; i++) { const w = 0.09 + (i * 7 % 5) * 0.018, h = 0.62 + (i * 5 % 7) * 0.035; p.box(mats[i % 4], u, u + w - 0.006, v0, v1 - (i % 3) * 0.05, z, z + h); u += w; }
}

const make = {
  sofa(p) {
    const { w, d } = p, n = p.f.seats, t = p.f.tone, arm = 0.62, s = (w - arm * 2) / n;
    p.legs('teak', 0.15, w - 0.15, 0.2, d - 0.2, 0.42);
    p.soft(t, 0, w, 0.05, d - 0.08, 0.38, 1.0, 0.1);
    p.soft(t, 0.05, w - 0.05, 0, 0.75, 0.6, 2.6, 0.18);
    for (const u of [0, w - arm]) p.soft(t, u, u + arm, 0.06, d - 0.05, 0.42, 1.95, 0.16);
    for (let i = 0; i < n; i++) {
      const u = arm + i * s;
      p.soft(t, u + 0.015, u + s - 0.015, 0.7, d, 0.95, 1.5, 0.14);
      p.soft(t, u + 0.03, u + s - 0.03, 0.62, 1.15, 1.42, 2.72, 0.2);
    }
    p.soft('cushion', arm + 0.1, arm + 1.4, 1.1, 1.5, 1.48, 2.5, 0.2);
    p.soft('linen', w - arm - 1.45, w - arm - 0.15, 1.1, 1.5, 1.48, 2.5, 0.2);
    picture(p, w / 2 - 2.1, 1.8, 2.4, 4.1); picture(p, w / 2 + 0.3, 1.8, 2.4, 4.1, 1);
  },
  armchair(p) {
    const { w, d } = p, t = p.f.tone;
    p.legs('teak', 0.12, w - 0.12, 0.15, d - 0.15, 0.45);
    p.soft(t, 0, w, 0, 0.6, 0.45, 2.7, 0.2);
    for (const u of [0, w - 0.45]) p.soft(t, u, u + 0.45, 0.3, d - 0.1, 0.45, 1.85, 0.16);
    p.soft(t, 0.4, w - 0.4, 0.4, d, 0.5, 1.45, 0.16);
    p.soft('linen', 0.6, w - 0.6, 0.58, 0.95, 1.42, 2.3, 0.17);
  },
  coffee(p) {
    const { w, d } = p;
    p.box('teak', 0, w, 0, d, 1.15, 1.28); p.legs('teak', 0.12, w - 0.12, 0.12, d - 0.12, 1.15, 0.15);
    p.box('teak', 0.2, w - 0.2, 0.2, d - 0.2, 0.42, 0.48);
    p.box('bookA', w * 0.2, w * 0.2 + 0.85, d * 0.3, d * 0.3 + 0.62, 1.28, 1.36); p.box('linen', w * 0.2 + 0.05, w * 0.2 + 0.75, d * 0.3 + 0.03, d * 0.3 + 0.56, 1.36, 1.43);
    p.cyl('ceramic', w * 0.72, d * 0.5, 0.16, 1.28, 1.62, 0.24);
    const [x, y] = p.at(w * 0.72, d * 0.5); p.garden.bush(x, y, p.b.base + 1.8, 0.27, 0.27, 0.2, 45, { size: 0.2 });
  },
  tv(p) {
    const { w, d } = p, m = w / 2;
    p.box('teak', 0, w, 0.02, d - 0.07, 0.5, 1.6); drawers(p, 'offwhite', 0.05, w / 3, d - 0.07, 0.55, 1.55, 2); drawers(p, 'offwhite', w * 2 / 3, w - 0.05, d - 0.07, 0.55, 1.55, 2);
    p.box('niche', w / 3 + 0.05, w * 2 / 3 - 0.05, d - 0.07, d - 0.05, 0.6, 1.5); p.legs('metal', 0.2, w - 0.2, 0.15, d - 0.2, 0.5, 0.1);
    p.box('teak', 0.1, w - 0.1, -0.03, 0.045, 2.1, 6.5); // wood wall panel
    p.box('metal', m - 1.95, m + 1.95, 0.045, 0.17, 2.7, 4.95); p.box('screen', m - 1.9, m + 1.9, 0.17, 0.18, 2.75, 4.9);
    p.cyl('ceramic', 0.45, d * 0.5, 0.14, 1.6, 2.15, 0.09); books(p, w - 1.1, w - 0.45, 0.35, 0.8, 1.6, 2);
  },
  lamp(p) { const c = p.w / 2; p.cyl('metal', c, c, 0.42, 0, 0.08); p.cyl('metal', c, c, 0.04, 0.08, 4.4, 0.04, 8); p.cyl('shade', c, c, 0.58, 4.2, 5.2, 0.42, 24); },
  dining(p) {
    const { w, d } = p, a = 1.05, z = 2.45;
    p.box('teak', a, w - a, a, d - a, z - 0.14, z); p.legs('teak', a + 0.15, w - a - 0.15, a + 0.15, d - a - 0.15, z - 0.14, 0.22);
    p.box('linen', a + 0.6, w - a - 0.6, d / 2 - 0.45, d / 2 + 0.45, z, z + 0.012);
    p.cyl('ceramic', w / 2, d / 2, 0.36, z + 0.012, z + 0.24, 0.5); for (const [u, v] of [[-0.16, 0], [0.14, 0.1], [0.02, -0.17]]) p.ball('cushion', w / 2 + u, d / 2 + v, z + 0.28, 0.15);
    const chair = (u, v, du, dv) => { // seat centre and the direction it faces
      const s = 0.72, bx = (m, a0, a1, b0, b1, z0, z1, soft) => { const q = du ? [u + du * b0, u + du * b1, v + a0, v + a1] : [u + a0, u + a1, v + dv * b0, v + dv * b1]; const r = [Math.min(q[0], q[1]), Math.max(q[0], q[1]), Math.min(q[2], q[3]), Math.max(q[2], q[3])]; soft ? p.soft(m, ...r, z0, z1, 0.07) : p.box(m, ...r, z0, z1); };
      for (const e of [-s, s - 0.1]) { bx('teak', e, e + 0.1, -s, -s + 0.1, 0, 3); bx('teak', e, e + 0.1, s - 0.12, s - 0.02, 0, 1.38); }
      bx('teak', -s, s, -s + 0.1, s - 0.02, 1.38, 1.46); bx('linen', -s + 0.03, s - 0.03, -s + 0.12, s - 0.03, 1.46, 1.62, true);
      bx('teak', -s + 0.1, s - 0.1, -s + 0.02, -s + 0.08, 2.7, 2.98); bx('teak', -s + 0.1, s - 0.1, -s + 0.02, -s + 0.08, 2.15, 2.4);
    };
    for (const u of [w / 2 - 1.15, w / 2 + 1.15]) { chair(u, 0.8, 0, 1); chair(u, d - 0.8, 0, -1); }
    chair(0.8, d / 2, 1, 0); chair(w - 0.8, d / 2, -1, 0);
    for (const u of [w / 2 - 1.15, w / 2 + 1.15]) for (const v of [a + 0.55, d - a - 0.55]) { p.cyl('ceramic', u, v, 0.3, z, z + 0.04, 0.42, 24); }
  },
  sideboard(p) {
    const { w, d } = p;
    p.box('teak', 0, w, 0.01, d - 0.06, 0.4, 2.7); fronts(p, 'offwhite', 0.05, w - 0.05, d - 0.06, 0.45, 2.65, 4); p.legs('metal', 0.2, w - 0.2, 0.15, d - 0.2, 0.4, 0.1);
    p.cyl('ceramic', 0.6, d / 2, 0.18, 2.7, 3.4, 0.1); p.cyl('pot', w - 0.6, d / 2, 0.2, 2.7, 3.05, 0.25);
    const [x, y] = p.at(w - 0.6, d / 2); p.garden.bush(x, y, p.b.base + 3.4, 0.38, 0.38, 0.38, 90, { size: 0.24 });
    picture(p, w / 2 - 1.1, 2.2, 1.6, 4.3, 2);
  },
  fridge(p) {
    const { w, d } = p;
    p.box('steel', 0, w, 0.03, d - 0.16, 0.08, 5.9); p.soft('steel', 0.01, w - 0.01, d - 0.15, d, 0.12, 3.6, 0.05); p.soft('steel', 0.01, w - 0.01, d - 0.15, d, 3.64, 5.88, 0.05);
    p.box('metal', w - 0.25, w - 0.19, d, d + 0.08, 2.2, 3.4); p.box('metal', w - 0.25, w - 0.19, d, d + 0.08, 3.85, 4.8); p.box('metal', 0.05, w - 0.05, 0.1, d - 0.2, 0, 0.08);
  },
  // L-shaped: along the left wall, then under the back window. Drawn directly in plan coordinates.
  kitchen(p) {
    const { x0, x1, y0, y1 } = p.f, b = p.b, D = 1.95, T = 2.8, z = b.base, t = WALL;
    const box = (m, a, c, e, f, g, h, id = 'kitchen') => b.box(m, { x0: a, x1: c, y0: e, y1: f }, g + t, h + t, id);
    const left = new Piece(b, { ...p.f, x1: x0 + D, y1: y1 - D, face: 'E' }, p.garden), back = new Piece(b, { ...p.f, x0: x0 + D, y0: y1 - D, face: 'S' }, p.garden);
    box('metal', x0 + 0.01, x0 + D - 0.3, y0, y1 - 0.01, 0, 0.32); box('metal', x0 + D - 0.3, x1 - 0.01, y1 - D + 0.3, y1 - 0.01, 0, 0.32); // toe space
    box('offwhite', x0 + 0.01, x0 + D - 0.1, y0, y1 - 0.01, 0.32, T); box('offwhite', x0 + D - 0.1, x1 - 0.01, y1 - D + 0.1, y1 - 0.01, 0.32, T);
    fronts(left, 'offwhite', 0.02, 1.6, D - 0.1, 0.36, T - 0.05, 1); drawers(left, 'teak', 1.6, 3.8, D - 0.1, 0.36, T - 0.05, 3); fronts(left, 'offwhite', 3.8, left.w - 0.05, D - 0.1, 0.36, T - 0.05, 1);
    fronts(back, 'offwhite', 0.1, back.w - 0.03, D - 0.1, 0.36, T - 0.05, 4);
    // Black granite, with a gap for the sink
    const sx = 9.5, sy = y1 - D / 2 - 0.02, sw = 0.95, sd = 0.62, e = 0.06, top = [T, T + 0.13];
    box('granite', x0 + 0.005, x0 + D + e, y0, y1 - 0.005, ...top); box('granite', x0 + D + e, sx - sw, y1 - D - e, y1 - 0.005, ...top); box('granite', sx + sw, x1 - 0.005, y1 - D - e, y1 - 0.005, ...top);
    box('granite', sx - sw, sx + sw, y1 - D - e, sy - sd, ...top); box('granite', sx - sw, sx + sw, sy + sd, y1 - 0.005, ...top);
    box('steel', sx - sw, sx + sw, sy - sd, sy + sd, T + 0.003, T + 0.03); // bowl floor
    b.box('steel', { x0: sx - 0.05, x1: sx + 0.05, y0: sy + sd + 0.06, y1: sy + sd + 0.15 }, T + 0.13 + t, T + 1.1 + t, 'tap'); b.box('steel', { x0: sx - 0.04, x1: sx + 0.04, y0: sy, y1: sy + sd + 0.06 }, T + 1.02 + t, T + 1.1 + t, 'tap');
    // Hob, chimney and wall cupboards on the left wall
    left.box('screen', 1.7, 3.7, 0.35, 1.6, T + 0.13, T + 0.17); for (const [u, v, q] of [[2.2, 1.2, 0.2], [3.2, 1.2, 0.26], [2.2, 0.7, 0.26], [3.2, 0.7, 0.2]]) { left.cyl('metal', u, v, q, T + 0.17, T + 0.22); }
    left.cyl('steel', 2.2, 0.72, 0.36, T + 0.22, T + 0.62); left.box('metal', 2.2 - 0.04, 2.2 + 0.04, 1.08, 1.6, T + 0.5, T + 0.56);
    left.box('steel', 1.7, 3.7, 0.04, 1.5, 5.15, 5.35); left.box('steel', 2.25, 3.15, 0.04, 0.85, 5.35, 10 - t); 
    for (const [a, c, n] of [[0.02, 1.68, 1], [3.72, left.w + D - 1.25, 2]]) { left.box('teak', a, c, 0.005, 1.05, 4.75, 7.4); fronts(left, 'teak', a, c, 1.05, 4.75, 7.4, n, null); }
    back.box('teak', back.w - 1.72, back.w - 0.01, 0.005, 1.05, 4.75, 7.4); fronts(back, 'teak', back.w - 1.72, back.w - 0.01, 1.05, 4.75, 7.4, 1, null);
    // Tiles behind the worktop
    left.box('bathTile', 0, left.w + D - 0.01, 0.0, 0.03, T + 0.13, 4.75); back.box('bathTile', 0.0, 7 - x0 - D - 0.05, 0.0, 0.03, T + 0.13, 4.75); back.box('bathTile', 12.05 - x0 - D, back.w, 0.0, 0.03, T + 0.13, 4.75);
    back.cyl('ceramic', back.w - 0.7, 0.8, 0.17, T + 0.13, T + 0.75, 0.13); back.box('teak', back.w - 1.9, back.w - 1.1, 0.35, 0.43, T + 0.13, T + 1.3); back.cyl('steel', 0.6, 0.9, 0.2, T + 0.13, T + 0.6);
  },
  washer(p) {
    const { w, d } = p;
    p.soft('white', 0, w, 0.05, d, 0.05, 2.85, 0.05); p.legs('metal', 0.15, w - 0.15, 0.2, d - 0.2, 0.06);
    const [x, y] = p.at(w / 2, d + 0.03), g = new THREE.CylinderGeometry(0.62, 0.62, 0.08, 28).rotateZ(Math.PI / 2), g2 = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 28).rotateZ(Math.PI / 2);
    p.put('steel', g, { x0: x - 0.04, x1: x + 0.04, y0: y - 0.62, y1: y + 0.62 }, 0.75, 1.99); p.put('screen', g2, { x0: x - 0.05, x1: x + 0.05, y0: y - 0.46, y1: y + 0.46 }, 0.91, 1.83);
    p.box('screen', w * 0.55, w - 0.2, d, d + 0.015, 2.4, 2.65);
  },
  utilitySink(p) {
    const { w, d } = p, T = 2.8;
    p.box('offwhite', 0.01, w - 0.01, 0.01, d - 0.12, 0.3, T); fronts(p, 'offwhite', 0.03, w - 0.03, d - 0.12, 0.33, T - 0.04, 4); p.box('niche', 0.02, w - 0.02, 0.02, d - 0.35, 0, 0.3);
    p.box('granite', 0, w - 0.005, 0.005, d, T, T + 0.13); p.box('steel', 1.2, 3.2, 0.45, 1.6, T + 0.13, T + 0.15); p.box('screen', 1.35, 3.05, 0.58, 1.48, T + 0.15, T + 0.155); tap(p, 2.2, 0.22, T + 0.13, 0.9);
    p.cyl('plastic', 4.6, 0.9, 0.3, T + 0.13, T + 0.65, 0.38); p.cyl('white', 5.5, 0.7, 0.16, T + 0.13, T + 0.9, 0.12);
  },
  shelves(p) {
    const { w, d } = p;
    for (const u of [0, w - 0.08]) p.box('teak', u, u + 0.08, 0.005, d, 0, 6.5);
    for (const z of [0.4, 1.9, 3.4, 4.9, 6.4]) p.box('teak', 0.08, w - 0.08, 0.005, d - 0.02, z, z + 0.07);
    for (let i = 0; i < 9; i++) { const u = 0.35 + (i % 3) * 1.5, z = 0.47 + Math.floor(i / 3) * 1.5; i % 2 ? p.soft('linen', u, u + 1.1, 0.15, d - 0.15, z, z + 0.9, 0.06) : p.cyl(i % 4 ? 'plastic' : 'white', u + 0.5, d / 2, 0.38, z, z + 0.85, 0.42); }
  },
  basket(p) { const c = p.w / 2; p.cyl('wicker', c, c, 0.5, 0, 1.6, 0.62, 20); p.ball('linen', c, c, 1.6, 0.52, 0.35); },
  basin(p) {
    const { w, d } = p;
    p.box('teak', 0.05, w - 0.05, 0.005, d - 0.14, 1.3, 2.55); fronts(p, 'teak', 0.05, w - 0.05, d - 0.14, 1.3, 2.55, 2); p.soft('ceramic', 0, w, 0.005, d, 2.55, 2.85, 0.07);
    p.box('ceramicIn', 0.28, w - 0.28, 0.42, d - 0.16, 2.85, 2.856); tap(p, w / 2, 0.16, 2.85, 0.5); mirror(p, 0.1, w - 0.1, 3.9, 6.5);
  },
  vanity(p) {
    const { w, d } = p, n = p.f.basins, s = w / n;
    p.box('teak', 0, w, 0.005, d - 0.12, 0.9, 2.55); fronts(p, 'teak', 0.02, w - 0.02, d - 0.12, 0.92, 2.53, n * 2); p.box('granite', -0.02, w + 0.02, 0.005, d - 0.02, 2.55, 2.67);
    for (let i = 0; i < n; i++) {
      const c = s * (i + 0.5), [x, y] = p.at(c, d * 0.52), g = new THREE.LatheGeometry([[0, 0.05], [0.42, 0.09], [0.6, 0.38], [0.65, 0.38], [0.5, 0.02], [0, 0]].map((q) => new THREE.Vector2(...q)).reverse(), 28).translate(0, -0.19, 0);
      p.put('ceramic', g, { x0: x - 0.65, x1: x + 0.65, y0: y - 0.65, y1: y + 0.65 }, 2.67, 3.05); tap(p, c, 0.12, 2.67, 0.85);
      if (n > 1) mirror(p, c - 0.65, c + 0.65, 3.9, 6.6);
    }
    if (n === 1) mirror(p, 0.2, w - 0.2, 3.9, 6.6);
  },
  wc(p) {
    const { w, d } = p, c = w / 2;
    p.soft('ceramic', c - 0.6, c + 0.6, 0.005, 0.62, 1.2, 2.6, 0.08); p.soft('ceramic', c - 0.62, c + 0.62, 0, 0.66, 2.6, 2.7, 0.04); p.box('steel', c - 0.1, c + 0.1, 0.28, 0.42, 2.7, 2.72);
    const [x, y] = p.at(c, d - 0.72), along = p.f.face === 'E' || p.f.face === 'W', sx = along ? 1.24 : 1, sy = along ? 1 : 1.24;
    const oval = (mat, r0, r1, z0, z1) => p.put(mat, new THREE.CylinderGeometry(r1, r0, z1 - z0, 28).scale(sx, 1, sy), { x0: x - r1 * sx, x1: x + r1 * sx, y0: y - r1 * sy, y1: y + r1 * sy }, z0, z1);
    p.soft('ceramic', c - 0.42, c + 0.42, 0.2, 1.4, 0, 1.25, 0.12); oval('ceramic', 0.38, 0.58, 0.02, 1.25); oval('white', 0.58, 0.58, 1.25, 1.36);
    p.box('steel', w - 0.16, w - 0.1, 0.02, 0.1, 1.6, 2.3); // health faucet
  },
  shower(p) {
    const f = p.f, b = p.b, t = WALL, h = 6.6, g = 0.04, [a, c] = f.open, side = f.face; // open: the gap you walk through, on the front side
    const box = (m, r, z0, z1, id = 'shower') => b.box(m, r, z0 + t, z1 + t, id);
    const pane = (r, lengthwise) => { // glass with a slim black foot and head
      box('glass', r, 0.12, h, 'shower glass');
      const e = 0.03, q = lengthwise ? { ...r, y0: r.y0 - e, y1: r.y1 + e } : { ...r, x0: r.x0 - e, x1: r.x1 + e };
      box('frame', q, 0, 0.12); box('frame', q, h, h + 0.08);
    };
    if (side === 'S') { box('coping', { x0: a, x1: c, y0: f.y0 - 0.03, y1: f.y0 + 0.07 }, 0, 0.12); pane({ x0: c, x1: f.x1, y0: f.y0, y1: f.y0 + g }, true); }
    else {
      const low = a <= f.y0 + 0.01, open = low ? [f.y0 + g, c] : [a, f.y1 - g]; // front is the x0 side
      box('coping', { x0: f.x0 - 0.03, x1: f.x0 + 0.07, y0: open[0], y1: open[1] }, 0, 0.12);
      pane(low ? { x0: f.x0, x1: f.x0 + g, y0: c, y1: f.y1 } : { x0: f.x0, x1: f.x0 + g, y0: f.y0, y1: a }, false);
      const y = low ? f.y0 : f.y1 - g; pane({ x0: f.x0 + 0.08, x1: f.x1, y0: y, y1: y + g }, true);
    }
    // Shower set on the right-hand wall
    const y = (f.y0 + f.y1) / 2 + (side === 'W' ? (a <= f.y0 + 0.01 ? 0.9 : -0.7) : 0.2), x = f.x1 - 0.004 + 0.02;
    box('steel', { x0: x - 0.1, x1: x, y0: y - 0.04, y1: y + 0.04 }, 3.2, 6.9); box('steel', { x0: x - 1.1, x1: x - 0.1, y0: y - 0.035, y1: y + 0.035 }, 6.82, 6.9);
    p.put('steel', new THREE.CylinderGeometry(0.36, 0.36, 0.06, 24), { x0: x - 1.4, x1: x - 0.68, y0: y - 0.36, y1: y + 0.36 }, 6.7, 6.82); box('steel', { x0: x - 0.16, x1: x - 0.01, y0: y - 0.25, y1: y + 0.25 }, 3.4, 3.6);
    box('steel', { x0: x - 0.5, x1: x, y0: y + 0.6, y1: y + 1.05 }, 4, 4.04); p.b.box('white', { x0: x - 0.35, x1: x - 0.18, y0: y + 0.68, y1: y + 0.85 }, 4.06, 4.55, 'shower');
  },
  bed(p) {
    const { w, d } = p, m = w / 2;
    p.box('teak', -0.12, w + 0.12, 0.005, 0.2, 0.2, 3.7); p.box('linen', 0.1, w - 0.1, 0.2, 0.32, 1.8, 3.5); p.box('teak', 0.04, w - 0.04, 0.2, d, 0.35, 0.95); p.box('niche', 0.3, w - 0.3, 0.4, d - 0.3, 0, 0.35);
    p.soft('bedding', 0.06, w - 0.06, 0.3, d - 0.05, 0.93, 1.75, 0.16);
    p.soft('bedding', 0.0, w, 2.1, d - 0.02, 1.15, 1.86, 0.14); p.soft(p.f.tone, -0.03, w + 0.03, d - 2.6, d + 0.02, 1.1, 1.93, 0.12);
    for (const s of [-1, 1]) { const c = m + s * w * 0.24; p.soft('bedding', c - w * 0.21, c + w * 0.21, 0.42, 1.75, 1.7, 2.15, 0.2); p.soft(p.f.tone, c - 0.65, c + 0.65, 1.35, 1.8, 1.8, 2.6, 0.18); }
    picture(p, m - 1.5, 3, 1.7, 4.4, 1);
  },
  bedside(p) {
    const { w, d } = p, m = w / 2;
    p.box('teak', 0, w, 0.01, d - 0.06, 0.35, 1.8); drawers(p, 'teak', 0.02, w - 0.02, d - 0.06, 0.37, 1.76, 2); p.legs('metal', 0.1, w - 0.1, 0.1, d - 0.15, 0.35, 0.08);
    p.cyl('brass', m, d * 0.45, 0.2, 1.8, 1.86); p.cyl('brass', m, d * 0.45, 0.035, 1.86, 2.5, 0.035, 8); p.cyl('shade', m, d * 0.45, 0.36, 2.4, 3.05, 0.26, 24);
  },
  wardrobe(p) {
    const { w, d } = p, n = Math.max(2, Math.round(w / 1.65)), glass = Math.floor(n / 2);
    p.box('teak', 0, w, 0.01, d - 0.07, 0.25, 7.6); p.box('niche', 0.05, w - 0.05, 0.05, d - 0.2, 0, 0.25); fronts(p, 'offwhite', 0.03, w - 0.03, d - 0.07, 0.3, 7.55, n, 'brass', true);
    const s = (w - 0.06) / n, u = 0.03 + glass * s; p.box('mirror', u + 0.2, u + s - 0.2, d - 0.01, d + 0.0, 1, 7.1);
  },
  dresser(p) {
    const { w, d } = p;
    p.box('teak', 0, w, 0.01, d - 0.06, 2, 2.6); drawers(p, 'offwhite', 0.03, w / 2, d - 0.06, 2.03, 2.5, 1); drawers(p, 'offwhite', w / 2, w - 0.03, d - 0.06, 2.03, 2.5, 1); p.legs('teak', 0.05, w - 0.05, 0.08, d - 0.1, 2, 0.12);
    mirror(p, 0.4, w - 0.4, 3, 6.3); p.cyl('ceramic', 0.4, 0.5, 0.1, 2.6, 3, 0.06); p.cyl('brass', w - 0.45, 0.5, 0.08, 2.6, 2.95, 0.08);
  },
  screen(p) { // slatted teak divider
    const { w, d } = p, n = Math.round(w / 0.3);
    p.box('teak', 0, w, 0, d, 0, 0.12); p.box('teak', 0, w, 0, d, 7.4, 7.55);
    for (let i = 0; i < n; i++) { const u = i * (w - 0.1) / (n - 1); p.box('teak', u, u + 0.1, 0.02, d - 0.02, 0.12, 7.4); }
  },
  desk(p) {
    const { w, d } = p, T = 2.45, D = 1.85;
    p.box('teak', 0, w, 0.01, D, T - 0.1, T); drawers(p, 'offwhite', 0.05, 1.05, D - 0.1, 0.4, T - 0.12, 3); p.box('teak', 0.05, 1.05, 0.05, D - 0.1, 0.4, T - 0.1); for (const v of [0.12, D - 0.22]) p.box('metal', w - 0.2, w - 0.1, v, v + 0.1, 0, T - 0.1); p.legs('metal', 0.1, 1, 0.15, D - 0.2, 0.4, 0.08);
    p.box('metal', 1.4, 2.5, 0.55, 1.3, T, T + 0.05); p.box('screen', 1.4, 2.5, 0.48, 0.52, T + 0.02, T + 0.78); books(p, 0.15, 0.95, 0.15, 0.6, T, 5);
    for (const z of [4.6, 5.7]) p.box('teak', 0.2, w - 0.2, -0.03, 0.75, z, z + 0.09); books(p, 0.3, 1.5, 0.08, 0.6, 4.69, 1); books(p, 1.9, 2.7, 0.08, 0.6, 5.79, 3); p.cyl('ceramic', 2.4, 0.38, 0.15, 4.69, 5.2, 0.1);
    const c = 1.95, v = d - 0.8; // chair
    for (let i = 0; i < 5; i++) { // star base
      const [x, y] = p.at(c, v);
      p.put('metal', new THREE.BoxGeometry(0.75, 0.14, 0.11).translate(0.375, 0, 0).rotateY(i / 5 * Math.PI * 2), { x0: x - 0.7, x1: x + 0.7, y0: y - 0.7, y1: y + 0.7 }, 0, 0.14);
    } p.cyl('metal', c, v, 0.06, 0.14, 1.4, 0.06, 8); p.soft('fabric', c - 0.72, c + 0.72, v - 0.7, v + 0.7, 1.4, 1.68, 0.12); p.soft('fabric', c - 0.66, c + 0.66, v + 0.58, v + 0.76, 1.9, 3.3, 0.09); p.box('metal', c - 0.05, c + 0.05, v + 0.66, v + 0.72, 1.5, 2.2);
  },
  cabinet(p) { const { w, d } = p; p.box('teak', 0, w, 0.03, d - 0.06, 0.3, 6.4); fronts(p, 'offwhite', 0.03, w - 0.03, d - 0.06, 0.34, 6.36, 2, 'metal', true); p.box('niche', 0.05, w - 0.05, 0.05, d - 0.2, 0, 0.3); },
  chair(p) { // outdoor lounge chair
    const { w, d } = p;
    p.legs('metal', 0, w, 0.1, d, 1.9, 0.09); for (const u of [0, w - 0.18]) p.box('teak', u - 0.02, u + 0.2, 0.08, d + 0.02, 1.9, 1.98);
    p.box('metal', 0.09, w - 0.09, 0.15, d - 0.05, 1, 1.08); p.soft('linen', 0.1, w - 0.1, 0.2, d, 1.08, 1.42, 0.12); p.soft('linen', 0.1, w - 0.1, 0.05, 0.38, 1.3, 2.75, 0.14); p.box('metal', 0.09, w - 0.09, 0.1, 0.16, 1.08, 2.4);
  },
  sidetable(p) { const c = p.w / 2; p.cyl('teak', c, c, 0.58, 1.45, 1.55, 0.58, 28); p.cyl('metal', c, c, 0.05, 0.05, 1.45, 0.05, 8); p.cyl('metal', c, c, 0.4, 0, 0.05, 0.4, 24); p.cyl('ceramic', c + 0.15, c, 0.1, 1.55, 1.8, 0.13); },
  plant(p) { const c = p.w / 2, [x, y] = p.at(c, c), z = p.b.base + WALL; p.cyl('ceramic', c, c, 0.42, 0, 1.2, 0.55, 24); p.cyl('soil', c, c, 0.5, 1.1, 1.205, 0.5); p.garden.palm(x, y, z + 1.2, 3, 1.25, 9); },
};
// Framed picture on the wall behind a piece
function picture(p, u, w, h, z, k = 0) {
  p.box('teak', u, u + w, -0.1, 0.07, z, z + h, 'picture'); p.box('linen', u + 0.09, u + w - 0.09, 0.07, 0.08, z + 0.09, z + h - 0.09, 'picture');
  const c = [['cushion', 'fabric'], ['blanketGreen', 'cushion'], ['blanketRust', 'blanketBlue']][k], m = u + w / 2;
  p.box(c[0], m - w * 0.28, m + w * 0.12, 0.08, 0.084, z + h * 0.25, z + h * 0.62, 'picture'); p.box(c[1], m - w * 0.05, m + w * 0.28, 0.084, 0.088, z + h * 0.4, z + h * 0.78, 'picture');
}

export function addFurniture(b, f, materials) {
  const garden = new Garden(materials), top = f.id === 'terrace' ? H.stairRoom : H.floorToFloor - H.slab;
  for (const item of furniture.filter((q) => q.floor === f.id)) if (bakedRoom(f.id, item.room)) {
    // Drawn by the GLB: keep only its size, so nobody walks through it
    for (const p of item.solid || [[item.x0, item.x1, item.y0, item.y1, 0, item.h]]) b.solids.push({ id: item.type, floor: f.id, proxy: true, soft: true, x0: p[0], x1: p[1], y0: p[2], y1: p[3], z0: b.base + WALL + p[4], z1: b.base + WALL + p[5] });
  } else make[item.type](new Piece(b, item, garden));
  const drawn = (q) => q.floor === f.id && !bakedAt(f.id, q.x ?? q.x0, q.y ?? q.y0);
  for (const r of rugs.filter(drawn)) {
    b.box(r.tone, r, WALL, WALL + 0.035, 'rug');
    const e = 0.3; b.box('linen', { x0: r.x0 + e, x1: r.x1 - e, y0: r.y0 + e, y1: r.y1 - e }, WALL + 0.035, WALL + 0.043, 'rug'); b.box(r.tone, { x0: r.x0 + e + 0.12, x1: r.x1 - e - 0.12, y0: r.y0 + e + 0.12, y1: r.y1 - e - 0.12 }, WALL + 0.043, WALL + 0.051, 'rug');
  }
  const disc = (mat, x, y, r, z0, z1, id, seg = 28, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, z1 - z0, seg).translate(x, b.base + (z0 + z1) / 2, -y); b.put(mat, g, { id, soft: true, x0: x - r, x1: x + r, y0: y - r, y1: y + r, z0: b.base + z0, z1: b.base + z1 }); };
  for (const l of ceilingLights.filter(drawn)) {
    if (l.hang) { // three pendants over the table
      for (const d of [-1.3, 0, 1.3]) { disc('metal', l.x + d, l.y, 0.02, top - l.hang + 0.5, top, 'pendant', 6); disc('metal', l.x + d, l.y, 0.42, top - l.hang, top - l.hang + 0.5, 'pendant', 28, 0.12); disc('ceilingLamp', l.x + d, l.y, 0.36, top - l.hang - 0.02, top - l.hang + 0.02, 'pendant'); }
    } else { disc('white', l.x, l.y, 0.5, top - 0.09, top, 'ceiling light', 32); disc('ceilingLamp', l.x, l.y, 0.44, top - 0.11, top - 0.09, 'ceiling light', 32); }
  }
  for (const q of fans.filter(drawn)) {
    disc('white', q.x, q.y, 0.05, top - 1.1, top, 'fan', 8); disc('white', q.x, q.y, 0.34, top - 1.35, top - 1.1, 'fan', 24, 0.28);
    for (let i = 0; i < 3; i++) {
      const g = new THREE.BoxGeometry(1.75, 0.03, 0.42).rotateX(0.16).translate(1.15, 0, 0).rotateY(i / 3 * Math.PI * 2 + 0.4).translate(q.x, b.base + top - 1.24, -q.y);
      b.put('white', g, { id: 'fan', soft: true, x0: q.x - 2, x1: q.x + 2, y0: q.y - 2, y1: q.y + 2, z0: b.base + top - 1.3, z1: b.base + top - 1.2 });
    }
  }
  if (garden.leaves.length) b.extras.push(...garden.finish());
}

export { WALL as FLOOR_TILE };
