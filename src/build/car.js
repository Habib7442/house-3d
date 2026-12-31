// A plain, unbranded hatchback. Built nose towards +z, wheels on height 0.
// The body is a stack of rounded outlines, so sides, corners and nose are one smooth skin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lerp = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Straight lines between [x, y] points, eased at the joints
const curve = (pts) => (x) => { let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]]; return lerp(a[1], b[1], Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])))); };
const smoothCurve = (pts) => { const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getSpacedPoints(80).map((p) => [p.x, p.y]); return curve(c); };

export function buildCar(rect, height, M) {
  const L = rect.y1 - rect.y0, half = (rect.x1 - rect.x0) / 2 - 0.36; // mirrors use the rest
  const R = 1.02, RW = 2.45, FW = L - 2.6, ARCH = 1.2, SILL = 0.62;
  const parts = {};
  const add = (mat, g) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); (parts[mat] ||= []).push(g); };

  // Lengths run from 0 (rear bumper) to L (front bumper)
  const rearAt = smoothCurve([[0.5, 0.2], [0.9, 0.03], [1.6, 0], [2.1, 0.12], [2.6, 0.22], [3.3, 0.34]]);
  const frontAt = smoothCurve([[0.5, L - 0.22], [0.9, L - 0.04], [1.5, L], [2.1, L - 0.1], [2.6, L - 0.34], [3.3, L - 0.9]]);
  // Half width by height: sill tucked in, full at the wheels, a crisp shoulder line, then in to the glass
  const wide = curve([[0.5, half - 0.16], [0.85, half - 0.05], [1.5, half], [2.15, half - 0.025], [2.5, half - 0.05], [2.56, half - 0.005], [2.72, half - 0.03], [3.3, half - 0.17]]);
  // Top edge of the lower body: level under the windows, falling along the bonnet
  const beltAt = smoothCurve([[0, 3.12], [2, 3.14], [5, 3.08], [8, 3.02], [9.4, 2.98], [11, 2.8], [12.4, 2.52], [L, 2.28]]);
  const N = 5.2; // squareness of the outline
  const outX = (c, n = N) => (1 - Math.min(1, Math.abs(c)) ** n) ** (1 / n);
  const at = (u, z, side) => { const a = rearAt(z), b = frontAt(z); return new THREE.Vector3(side * wide(z) * outX((u - (a + b) / 2) / ((b - a) / 2)), z, u - L / 2); };
  // Surface from a grid of points
  const skin = (mat, rows, flip) => {
    const w = rows[0].length, p = [], ix = [];
    rows.forEach((r) => r.forEach((v) => p.push(v.x, v.y, v.z)));
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      ix.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix); g.computeVertexNormals();
    add(mat, g);
  };

  // ---------- lower body ----------
  const arch = (u) => { for (const c of [RW, FW]) { const d = Math.abs(u - c); if (d < ARCH) return R + Math.sqrt(ARCH * ARCH - d * d) * 0.98; } return SILL; };
  const us = new Set([0, L]);
  for (let i = 1; i < 14; i++) { const e = 1.1 * (1 - Math.cos(i / 14 * Math.PI / 2)); us.add(e); us.add(L - e); }
  for (let u = 1.1; u <= L - 1.1; u += 0.32) us.add(u);
  for (const c of [RW, FW]) for (let i = 0; i <= 16; i++) { const u = c - ARCH * Math.cos(i / 16 * Math.PI); us.add(u); if (!i || i === 16) us.add(u + (i ? 0.004 : -0.004)); }
  const U = [...us].sort((a, b) => a - b).filter((u, i, l) => !i || u - l[i - 1] > 0.0015);
  const levels = [0, 0.1, 0.25, 0.42, 0.55, 0.68, 0.76, 0.8, 0.83, 0.9, 1];
  // The outline position follows each level's own ends, so nose and tail lean properly
  const point = (u, z, side) => { const a = rearAt(z), b = frontAt(z), t = u / L; return at(lerp(a, b, t), z, side); };
  for (const s of [1, -1]) {
    const low = [], main = [];
    for (const v of levels) main.push(U.map((u) => point(u, lerp(Math.max(arch(u), 0.92), beltAt(u), v), s)));
    for (const v of [0, 0.5, 1]) low.push(U.map((u) => point(u, lerp(Math.min(arch(u), 0.92), 0.92, v), s)));
    skin('carPaint', main, s < 0);
    skin('carTrim', low, s < 0); // black sill and lower bumpers
    // Bonnet and the deck below the windows: from the edge in to the middle, gently crowned
    const deck = [1, 0.97, 0.9, 0.75, 0.5, 0.25, 0].map((k) => U.map((u) => {
      const p = point(u, beltAt(u), s);
      const rib = 0.035 * step(0.2, 0.3, Math.abs(k - 0.75) < 0.01 ? 0.3 : 0.2);
      p.x *= k; p.y += (1 - k * k) * 0.13 * Math.min(1, (L - u) * 1.5) + rib * step(9.5, 10, u) * (1 - step(L - 1.4, L - 0.6, u));
      return p;
    }));
    skin('carPaint', deck, s < 0);
    // Raised lips round the wheel arches
    for (const c of [RW, FW]) {
      const pts = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI, z = R + Math.sin(a) * ARCH; const p = at(c - Math.cos(a) * ARCH, z, s); p.x += s * 0.012; return p; });
      add('carTrim', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.055, 6));
    }
  }

  // ---------- glasshouse ----------
  const top = height - 0.1, base = 2.9;
  const rear = (v) => lerp(0.42, 1.25, v ** 1.1), nose = (v) => lerp(10.05, 6.75, v);
  const cabin = (v) => lerp(half - 0.18, half * 0.76, v ** 1.15);
  const cn = 9;
  const cab = (t, v, side, out = 0) => { // t: 0 rear to 1 front along the side, v: 0 belt to 1 roof
    const a = rear(v), b = nose(v), c = t * 2 - 1;
    return new THREE.Vector3(side * (cabin(v) * outX(c, cn) + out), lerp(base, top, v), lerp(a, b, t) - L / 2 + out * c * 0.4);
  };
  const ts = [0, 0.0015, 0.006, 0.015, 0.03, 0.05, 0.08, 0.13, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.87, 0.92, 0.95, 0.97, 0.985, 0.994, 0.9985, 1];
  const vs = [0, 0.2, 0.4, 0.6, 0.8, 0.9, 0.96, 1];
  for (const s of [1, -1]) {
    skin('carPaint', vs.map((v) => ts.map((t) => cab(t, v, s))), s < 0);
    // Roof: rolls over from the top edge to a soft crown
    skin('carPaint', [1, 0.985, 0.95, 0.88, 0.7, 0.45, 0].map((k) => ts.map((t) => { const p = cab(t, 1, s); p.x *= k; p.y += 0.1 * Math.sqrt(1 - k * k) * Math.min(1, 0.35 + 6 * t * (1 - t)); return p; })), s < 0);
    // Side windows, set in a black surround
    const pane = (mat, t0, t1, v0, v1, out, lean0 = 0, lean1 = 0) => {
      const rows = []; for (let j = 0; j <= 6; j++) { const v = lerp(v0, v1, j / 6), r = []; for (let i = 0; i <= 8; i++) r.push(cab(lerp(t0 + lean0 * (v - v0), t1 + lean1 * (v - v0), i / 8), v, s, out)); rows.push(r); }
      skin(mat, rows, s < 0);
    };
    pane('carTrim', 0.085, 0.925, 0.17, 0.87, 0.008, 0.03, -0.02);
    pane('carGlass', 0.545, 0.905, 0.2, 0.83, 0.016, 0, -0.025); // front door
    pane('carGlass', 0.235, 0.515, 0.2, 0.83, 0.016);            // rear door
    pane('carGlass', 0.105, 0.21, 0.23, 0.8, 0.016, 0.05, 0);      // quarter light
  }
  // Windscreen and rear window
  const across = (mat, end, v0, v1, w, out) => {
    const rows = [];
    for (let j = 0; j <= 6; j++) { const v = lerp(v0, v1, j / 6), r = []; for (let i = 0; i <= 14; i++) {
      const x = (i / 7 - 1) * w, c = outX(x, cn), mid = (rear(v) + nose(v)) / 2, h = (nose(v) - rear(v)) / 2;
      r.push(new THREE.Vector3(x * cabin(v), lerp(base, top, v) + out * 0.6, mid + end * (h * c + out) - L / 2));
    } rows.push(r); }
    skin(mat, rows, end < 0);
  };
  across('carTrim', 1, 0.05, 0.96, 0.93, 0.012); across('carGlass', 1, 0.1, 0.91, 0.89, 0.022);
  across('carTrim', -1, 0.12, 0.9, 0.9, 0.012); across('carGlass', -1, 0.17, 0.85, 0.85, 0.022);

  // ---------- details laid on the body ----------
  // Patch on the nose (end 1) or tail (end -1), x as a share of the half width
  const patch = (mat, end, x0, x1, z0, z1, out = 0.015, slant = 0) => {
    const rows = [];
    for (let j = 0; j <= 4; j++) { const r = []; for (let i = 0; i <= 10; i++) {
      const x = lerp(x0, x1, i / 10), z = lerp(z0, z1, j / 4) + slant * (Math.abs(x) - Math.abs(x0)), a = rearAt(z), b = frontAt(z);
      const p = new THREE.Vector3(x * wide(z), z, (a + b) / 2 + end * (b - a) / 2 * outX(x) - L / 2);
      p.z += end * out; p.x *= 1 + out / 3; r.push(p);
    } rows.push(r); }
    skin(mat, rows, end < 0);
  };
  patch('carTrim', 1, -0.6, 0.6, 1.0, 1.42, 0.02);         // lower air intake
  patch('carTrim', 1, -0.5, 0.5, 1.93, 2.12, 0.02);        // slim grille
  patch('rim', 1, -0.5, 0.5, 2.12, 2.15, 0.03);
  patch('plate', 1, -0.3, 0.3, 1.5, 1.8, 0.05);            // blank plate
  patch('carTrim', -1, -0.72, 0.72, 0.95, 1.2, 0.02);
  patch('plate', -1, -0.3, 0.3, 1.95, 2.25, 0.03);
  patch('carTrim', -1, -0.86, 0.86, 1.5, 1.525, 0.012);    // tailgate edge
  for (const s of [1, -1]) {
    patch('carTrim', 1, ...(s > 0 ? [0.55, 0.935] : [-0.935, -0.55]), 1.86, 2.22, 0.012);
    patch('headlight', 1, ...(s > 0 ? [0.58, 0.925] : [-0.925, -0.58]), 1.9, 2.18, 0.024);
    patch('carTrim', 1, ...(s > 0 ? [0.61, 0.72] : [-0.72, -0.61]), 1.94, 2.14, 0.03);
    patch('carTrim', 1, ...(s > 0 ? [0.75, 0.84] : [-0.84, -0.75]), 1.94, 2.14, 0.03);
    patch('carTrim', 1, ...(s > 0 ? [0.7, 0.88] : [-0.88, -0.7]), 1.1, 1.4, 0.02);
    patch('headlight', 1, ...(s > 0 ? [0.75, 0.83] : [-0.83, -0.75]), 1.18, 1.32, 0.03);
    patch('tail', -1, ...(s > 0 ? [0.66, 0.92] : [-0.92, -0.66]), 2.2, 2.85, 0.022);
    patch('headlight', -1, ...(s > 0 ? [0.68, 0.84] : [-0.84, -0.68]), 2.3, 2.42, 0.03);
    // Thin dark gaps round the doors, and handles
    const gap = (pts, w = 0.014) => { const c = pts.map(([u, z]) => { const p = at(u, z, s); p.x += s * 0.002; return p; }); add('carTrim', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c, false, 'catmullrom', 0.1), 28, w, 4)); };
    const down = (u, a, b, lean = 0) => Array.from({ length: 9 }, (_, i) => [u + lean * (i / 8), lerp(a, b, i / 8)]);
    gap(down(9.2, 0.98, 2.98, 0.1)); gap(down(5.55, 0.98, 3.06));
    gap([[RW + 0.95, 1.95], [RW + 0.75, 2.2], [RW + 0.55, 2.6], [RW + 0.52, 2.98]]);
    gap(Array.from({ length: 12 }, (_, i) => [lerp(RW + 1.22, 9.2, i / 11), 0.98]));
    gap(Array.from({ length: 14 }, (_, i) => { const u = lerp(9.6, L - 0.75, i / 13); return [u, beltAt(u) - 0.05]; }), 0.012); // bonnet edge
    for (const u of [6.05, 3.55]) {
      const p = at(u, 2.72, s), g = new THREE.CapsuleGeometry(0.045, 0.42, 3, 8).rotateX(Math.PI / 2).translate(p.x + s * 0.045, p.y, p.z);
      add('carPaint', g);
    }
    // Mirror on a short arm
    const m = new THREE.SphereGeometry(1, 14, 10).scale(0.22, 0.17, 0.2).translate(s * (half + 0.12), 3.3, 8.75 - L / 2);
    add('carPaint', m);
    add('carTrim', new THREE.BoxGeometry(0.3, 0.07, 0.12).translate(s * (half - 0.05), 3.17, 8.8 - L / 2));

    // Wheels: rounded tyre, dished rim and five double spokes
    for (const u of [RW, FW]) {
      const face = half - 0.07, wd = 0.62;
      const put = (g) => g.rotateZ(-s * Math.PI / 2).translate(s * (face - wd / 2), R, u - L / 2);
      const y = wd / 2;
      const lathe = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 36);
      add('tyre', put(lathe([[0.4, -y], [R - 0.1, -y], [R - 0.02, -y + 0.07], [R, -y + 0.16], [R, y - 0.16], [R - 0.02, y - 0.07], [R - 0.1, y], [0.74, y - 0.01]])));
      add('rim', put(lathe([[0.745, y - 0.0], [0.72, y + 0.012], [0.68, y - 0.01], [0.66, y - 0.2], [0.655, y - 0.28]])));
      add('carTrim', put(lathe([[0.66, y - 0.26], [0, y - 0.24]])));
      add('rim', put(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 16).translate(0, y - 0.07, 0)));
      for (let i = 0; i < 5; i++) for (const o of [-0.075, 0.075]) add('rim', put(new THREE.BoxGeometry(0.075, 0.07, 0.6).translate(o, y - 0.09, 0.38).rotateY(i / 5 * Math.PI * 2)));
      add('carTrim', new THREE.CylinderGeometry(ARCH - 0.02, ARCH - 0.02, 1.0, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(s * (half - 0.95), R, u - L / 2)); // dark wheel well
    }
  }
  add('carTrim', new THREE.BoxGeometry(half * 1.5, 0.25, L - 2).translate(0, 0.8, 0)); // underside
  add('carPaint', new THREE.BoxGeometry(half * 1.12, 0.05, 0.34).translate(0, top + 0.02, 1.26 - L / 2)); // roof spoiler

  const car = new THREE.Group();
  car.name = 'car';
  for (const [mat, list] of Object.entries(parts)) {
    const mesh = new THREE.Mesh(mergeGeometries(list), M[mat]);
    mesh.name = mat; mesh.castShadow = mesh.receiveShadow = true; car.add(mesh);
  }
  car.position.set((rect.x0 + rect.x1) / 2, 0, -(rect.y0 + rect.y1) / 2);
  return car;
}
