// Where you can stand and what stops you. Uses the real solids of the 3D model as obstacles.
// Plan coordinates in feet; heights are world heights (paving is 0).
import * as THREE from 'three';
import { floors, heights as H, outline, plot, site, stairs as S } from '../house.js';

export const RADIUS = 0.65, EYE = 5.25;
const STEP = 0.8, BODY_LOW = 0.75, BODY_HIGH = 5.9;
export const BOUNDS = { x0: -14, x1: 38, y0: -41, y1: 42 };
const CELL = 0.5, BUCKET = 2;
const inside = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
const G = H.plinth, UP = H.floorToFloor, half = UP / 2;

// Every surface you could stand on at x, y. Stairs are smooth ramps.
export function surfaces(x, y) {
  if (!inside(BOUNDS, x, y)) return [];
  const out = [];
  if (inside(outline, x, y)) {
    if (inside(S.slabCut, x, y)) {
      const run = S.landing.x0 - 14, up = Math.min(1, (x - 14) / run);
      for (const base of [G, G + UP]) {
        if (x >= S.landing.x0) out.push(base + half);
        else if (y <= S.flight1.y1) out.push(base + half * up);
        else if (y >= S.flight2.y0) out.push(base + UP - half * up);
        else if (base === G) out.push(base);
      }
    } else for (const f of floors) out.push(G + f.level);
    return out;
  }
  if (inside(site.porch, x, y)) out.push(G);
  else if (inside(site.porchStep, x, y)) out.push(G / 2);
  else if (inside(plot, x, y)) out.push(0);
  else if (y < plot.y0) out.push(y > plot.y0 - 0.5 ? -0.05 : y > plot.y0 - 22.5 ? -0.3 : -0.15); // the street, not the neighbours
  if (inside(floors[1].balcony, x, y)) out.push(G + UP);
  return out;
}

export function planBox(object) {
  const b = new THREE.Box3().setFromObject(object);
  return { x0: b.min.x, x1: b.max.x, y0: -b.max.z, y1: -b.min.z, z0: b.min.y, z1: b.max.y };
}

export class World {
  constructor(root, groups, doors) {
    this.doors = doors;
    this.buckets = new Map();
    const moving = new Set(doors.list.map((d) => d.id));
    for (const g of Object.values(groups)) for (const s of g.userData.solids) {
      const id = s.id || '', own = id.replace(/ glass$/, '');
      if (moving.has(own)) continue;                  // sliding panels are handled by Doors
      if (s.box || s.soft || id === 'handrail') this.add(s);    // stair shapes are covered by surfaces()
    }
    // Room doors stand open: use the real leaf and handle
    root.traverse((o) => {
      if (o.userData.door && !moving.has(o.name)) o.children.forEach((m) => this.add(planBox(m)));
    });
    const c = site.car, t = site.tree;
    this.add({ ...c, z0: 0, z1: c.h });
    this.add({ x0: t.x - 0.25, x1: t.x + 0.25, y0: t.y - 0.25, y1: t.y + 0.25, z0: 0, z1: t.h });
    for (const p of site.pots) {
      const z = { site: 0, ground: G, first: G + UP }[p.floor];
      this.add({ x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r, z0: z, z1: z + 3 });
    }
    this.buildGrid();
  }

  add(s) {
    if (s.x1 < BOUNDS.x0 || s.x0 > BOUNDS.x1 || s.y1 < BOUNDS.y0 || s.y0 > BOUNDS.y1) return;
    const c = (v) => Math.floor(v / BUCKET), lim = (v, a, b) => Math.max(a, Math.min(b, v));
    for (let i = c(lim(s.x0, -16, 40) - 1); i <= c(lim(s.x1, -16, 40) + 1); i++) for (let j = c(lim(s.y0, -46, 48) - 1); j <= c(lim(s.y1, -46, 48) + 1); j++) {
      const k = i * 1000 + j;
      if (!this.buckets.has(k)) this.buckets.set(k, []);
      this.buckets.get(k).push(s);
    }
  }

  near(x, y) { return this.buckets.get(Math.floor(x / BUCKET) * 1000 + Math.floor(y / BUCKET)) || []; }

  // First obstacle touching a person at x, y with feet at height z
  hit(x, y, z, r = RADIUS, doorBoxes = this.doors.boxes()) {
    const lo = z + BODY_LOW, hi = z + BODY_HIGH;
    for (const list of [this.near(x, y), doorBoxes]) for (const s of list) {
      if (s.z0 >= hi || s.z1 <= lo) continue;
      const dx = x - Math.max(s.x0, Math.min(x, s.x1)), dy = y - Math.max(s.y0, Math.min(y, s.y1));
      if (dx * dx + dy * dy < r * r) return s;
    }
    return null;
  }

  ground(x, y, z, step = STEP) {
    let best = null;
    for (const s of surfaces(x, y)) if (Math.abs(s - z) <= step && (best === null || Math.abs(s - z) < Math.abs(best - z))) best = s;
    return best;
  }

  // Move by dx, dy, sliding along anything in the way. p is { x, y, z }.
  move(p, dx, dy) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1)), boxes = this.doors.boxes();
    for (let i = 0; i < n; i++) {
      if (!this.tryStep(p, dx / n, dy / n, boxes) && !this.tryStep(p, dx / n, 0, boxes)) this.tryStep(p, 0, dy / n, boxes);
    }
  }

  tryStep(p, dx, dy, boxes) {
    let x = p.x + dx, y = p.y + dy;
    if (!dx && !dy) return false;
    for (let k = 0; k < 4; k++) {
      const s = this.hit(x, y, p.z, RADIUS, boxes);
      if (!s) break;
      const cx = Math.max(s.x0, Math.min(x, s.x1)), cy = Math.max(s.y0, Math.min(y, s.y1)), d = Math.hypot(x - cx, y - cy);
      if (d < 1e-6 || k === 3) return false;
      x = cx + (x - cx) / d * (RADIUS + 1e-4); y = cy + (y - cy) / d * (RADIUS + 1e-4);
    }
    if (Math.hypot(x - p.x, y - p.y) > 0.25) return false; // never squeeze out sideways
    const z = this.ground(x, y, p.z);
    if (z === null) return false;
    p.x = x; p.y = y; p.z = z;
    return true;
  }

  // ---------- route finding ----------
  buildGrid() {
    this.nx = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL) + 1;
    this.ny = Math.round((BOUNDS.y1 - BOUNDS.y0) / CELL) + 1;
    this.nodes = []; this.cells = Array.from({ length: this.nx * this.ny }, () => []);
    const open = this.doors.boxes(true);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const x = BOUNDS.x0 + i * CELL, y = BOUNDS.y0 + j * CELL;
      for (const z of surfaces(x, y)) if (!this.hit(x, y, z, RADIUS + 0.02, open)) {
        const near = this.hit(x, y, z, RADIUS + 0.5, open);
        const n = { id: this.nodes.length, i, j, x, y, z, cost: near ? 1.5 : 1 };
        this.nodes.push(n); this.cells[j * this.nx + i].push(n);
      }
    }
  }

  nearest(x, y, z, reach = 4) {
    let best = null, bd = Infinity;
    const ci = Math.round((x - BOUNDS.x0) / CELL), cj = Math.round((y - BOUNDS.y0) / CELL), r = Math.ceil(reach / CELL);
    for (let j = Math.max(0, cj - r); j <= Math.min(this.ny - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(this.nx - 1, ci + r); i++) {
      for (const n of this.cells[j * this.nx + i]) {
        const d = Math.hypot(n.x - x, n.y - y) + Math.abs(n.z - z) * 2;
        if (Math.abs(n.z - z) < 1.6 && d < bd) { bd = d; best = n; }
      }
    }
    return best;
  }

  beside(i, j, z) { return this.cells[j * this.nx + i].some((n) => Math.abs(n.z - z) < 0.6); }

  // Can you walk straight from a to b?
  clear(a, b, open) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 0.15);
    let z = a.z;
    for (let k = 1; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n, g = this.ground(x, y, z, 0.6);
      if (g === null || this.hit(x, y, g, RADIUS + 0.01, open)) return false;
      z = g;
    }
    return Math.abs(z - b.z) < 0.1;
  }

  // Points from a to b along the floor, or null
  route(a, b) {
    const open = this.doors.boxes(true);
    const s = this.nearest(a.x, a.y, a.z), e = this.nearest(b.x, b.y, b.z);
    if (!s || !e) return null;
    const g = new Float64Array(this.nodes.length).fill(Infinity), from = new Int32Array(this.nodes.length).fill(-1), done = new Uint8Array(this.nodes.length);
    const h = (n) => Math.hypot(n.x - e.x, n.y - e.y);
    const heap = [];
    const push = (f, n) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } }
      return top[1];
    };
    g[s.id] = 0; push(h(s), s);
    while (heap.length) {
      const n = pop();
      if (done[n.id]) continue;
      done[n.id] = 1;
      if (n === e) break;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = n.i + di, j = n.j + dj;
        if ((!di && !dj) || i < 0 || j < 0 || i >= this.nx || j >= this.ny) continue;
        for (const m of this.cells[j * this.nx + i]) {
          if (done[m.id] || Math.abs(m.z - n.z) > 0.6) continue;
          const c = g[n.id] + Math.hypot(di, dj) * CELL * m.cost;
          // Diagonal steps need both squares beside them to be free
          if (c < g[m.id] && (!di || !dj || (this.beside(n.i + di, n.j, n.z) && this.beside(n.i, n.j + dj, n.z)))) { g[m.id] = c; from[m.id] = n.id; push(c + h(m), m); }
        }
      }
    }
    if (!done[e.id]) return null;
    const raw = [];
    for (let k = e.id; k !== -1; k = from[k]) raw.unshift(this.nodes[k]);
    const pts = [{ x: a.x, y: a.y, z: a.z }, ...raw.map(({ x, y, z }) => ({ x, y, z }))];
    const z = this.ground(b.x, b.y, e.z);
    if (z !== null && !this.hit(b.x, b.y, z, RADIUS + 0.01, open)) pts.push({ x: b.x, y: b.y, z });
    // Pull the string tight
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1;) {
      // Longest straight walk from here: double the reach, then close in
      let k = i + 1, bad = Infinity;
      for (let d = 2; i + d < pts.length; d *= 2) { if (this.clear(pts[i], pts[i + d], open)) k = i + d; else { bad = i + d; break; } }
      bad = Math.min(bad, pts.length);
      while (bad - k > 1) { const m = (k + bad) >> 1; if (this.clear(pts[i], pts[m], open)) k = m; else bad = m; }
      out.push(pts[k]); i = k;
    }
    return out;
  }
}
