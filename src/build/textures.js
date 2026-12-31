// Surface textures made in code: no image files, no licences. Every texture repeats without seams.
import * as THREE from 'three';

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Repeating noise, 0..1. px, py: cells across and up.
export function noise(px, py, seed, octaves = 1) {
  const layers = [];
  for (let o = 0; o < octaves; o++) {
    const w = px << o, h = py << o, r = random(seed + o * 17);
    layers.push({ w, h, g: Float32Array.from({ length: w * h }, r) });
  }
  return (u, v) => {
    let sum = 0, amp = 1, total = 0;
    for (const { w, h, g } of layers) {
      const x = (u - Math.floor(u)) * w, y = (v - Math.floor(v)) * h;
      const i = Math.floor(x) % w, j = Math.floor(y) % h, i2 = (i + 1) % w, j2 = (j + 1) % h;
      let s = x - Math.floor(x), t = y - Math.floor(y);
      s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t);
      sum += amp * ((g[j * w + i] * (1 - s) + g[j * w + i2] * s) * (1 - t) + (g[j2 * w + i] * (1 - s) + g[j2 * w + i2] * s) * t);
      total += amp; amp *= 0.5;
    }
    return sum / total;
  };
}

// paint(u, v) returns [red, green, blue (0..255), height]. ft: real size of one repeat.
function surface(size, ft, bump, paint) {
  const [fw, fh] = Array.isArray(ft) ? ft : [ft, ft];
  const px = new Uint8Array(size * size * 4), h = new Float32Array(size * size), nm = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const c = paint((x + 0.5) / size, (y + 0.5) / size);
    px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2]; px[i * 4 + 3] = 255;
    h[i] = c[3];
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size]) * bump;
    const dy = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * bump;
    const l = 127 / Math.hypot(dx, dy, 1);
    nm[i * 4] = 128 - dx * l; nm[i * 4 + 1] = 128 - dy * l; nm[i * 4 + 2] = 128 + l; nm[i * 4 + 3] = 255;
  }
  const make = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.repeat.set(1 / fw, 1 / fh); // geometry UVs are in feet
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: make(px, true), normalMap: make(nm, false) };
}

const shade = (c, k, h) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k), h];

// Beige split-stone cladding in courses of long, uneven blocks
export function stone() {
  const r = random(4), rows = [], n = noise(24, 48, 9, 3), wide = noise(3, 3, 2, 2);
  const cuts = [0];
  while (cuts.at(-1) < 0.93) cuts.push(cuts.at(-1) + 0.05 + r() * 0.045);
  cuts[cuts.length - 1] = 1;
  for (let i = 0; i < cuts.length - 1; i++) {
    const xs = [r() * 0.1];
    while (xs.at(-1) < xs[0] + 0.86) xs.push(xs.at(-1) + 0.13 + r() * 0.2);
    if (xs.at(-1) > xs[0] + 0.9) xs.pop();
    rows.push({ a: cuts[i], b: cuts[i + 1], xs, tone: xs.map(() => [r(), r(), r()]) });
  }
  const tones = [[205, 184, 150], [190, 168, 134], [216, 199, 168], [181, 163, 137]];
  return surface(512, 6, 2.2, (u, v) => {
    const row = rows.find((q) => v < q.b), x = u < row.xs[0] ? u + 1 : u;
    let k = row.xs.length - 1; while (row.xs[k] > x) k--;
    const end = k + 1 < row.xs.length ? row.xs[k + 1] : row.xs[0] + 1;
    const edge = Math.min(x - row.xs[k], end - x, v - row.a, row.b - v) * 512;
    const g = n(u, v), t = row.tone[k], joint = Math.min(1, edge / 2.2);
    return shade(tones[Math.floor(t[0] * 4)], (0.8 + g * 0.3 + (t[1] - 0.5) * 0.1 + (wide(u, v) - 0.5) * 0.1) * (0.5 + 0.5 * joint), joint * (0.9 + t[2] * 0.7) + g * 0.9);
  });
}

// Teak: grain runs up the texture (v)
export function teak() {
  const bend = noise(3, 2, 21, 2), fine = noise(128, 4, 5, 2), broad = noise(7, 1, 8, 2);
  return surface(512, [1.6, 7], 0.5, (u, v) => {
    const w = u + (bend(u, v) - 0.5) * 0.09, rings = 0.5 + 0.5 * Math.sin(w * Math.PI * 2 * 9 + bend(u, v) * 7);
    const f = fine(w, v), k = 0.74 + broad(w, v) * 0.24 + rings * 0.1 + f * 0.14;
    return [164 * k, 113 * k * (0.98 + rings * 0.03), 74 * k, f];
  });
}

export function plaster() {
  const a = noise(48, 48, 3, 2), b = noise(3, 3, 6, 2);
  return surface(256, 8, 0.35, (u, v) => shade([240, 235, 224], 0.975 + a(u, v) * 0.03 + b(u, v) * 0.02, a(u, v)));
}

// Rectangular units with joints. bond: shift every other row.
function units(size, ft, nx, ny, bond, base, joint, spread, seed, bump) {
  const r = random(seed), tone = Array.from({ length: nx * ny }, () => 1 + (r() - 0.5) * spread), g = noise(40, 40, seed + 1, 2);
  return surface(size, ft, bump, (u, v) => {
    const y = v * ny, j = Math.floor(y), x = (u * nx + (bond && j % 2 ? 0.5 : 0)) % nx, i = Math.floor(x);
    const e = Math.min((x - i) / nx, (i + 1 - x) / nx, (y - j) / ny, (j + 1 - y) / ny) * size, s = Math.min(1, e / 1.6);
    const n = g(u, v), k = tone[j * nx + i] * (0.93 + n * 0.12);
    return base.map((c, q) => Math.min(255, (joint[q] * (1 - s) + c * s) * k)).concat(s + n * 0.25);
  });
}
export const pavers = () => units(512, 8, 4, 8, true, [184, 173, 155], [128, 120, 107], 0.13, 31, 1.1);
export const outdoorTile = () => units(256, 4, 2, 2, false, [214, 203, 184], [160, 150, 134], 0.05, 41, 0.6);

export const vitrified = () => units(512, 4, 2, 2, false, [226, 214, 193], [186, 174, 154], 0.025, 51, 0.25);
// Bathroom wall and floor tiles with soft stone clouding
export function stoneTile() {
  const a = noise(5, 5, 61, 4), b = noise(9, 3, 62, 3);
  return surface(512, 4, 0.4, (u, v) => {
    const x = (u * 2) % 1, y = (v * 4) % 1, e = Math.min(x, 1 - x) * 256, f = Math.min(y, 1 - y) * 128, j = Math.min(1, Math.min(e, f) / 1.3);
    const k = 0.92 + a(u, v) * 0.09 + b(u, v) * 0.06;
    return [216 * k * (0.86 + 0.14 * j), 203 * k * (0.86 + 0.14 * j), 182 * k * (0.86 + 0.14 * j), j];
  });
}
export function weave() {
  const n = noise(64, 64, 71, 1);
  return surface(128, 0.7, 0.9, (u, v) => { const w = 0.5 + 0.25 * Math.sin(u * 402) * Math.sin(v * 402), k = 0.86 + w * 0.14 + n(u, v) * 0.08; return [236 * k, 236 * k, 236 * k, w]; });
}

export function grass() {
  const a = noise(96, 96, 11, 2), b = noise(3, 3, 12, 3);
  return surface(512, 12, 1.2, (u, v) => {
    const f = a(u, v), k = 0.62 + f * 0.5, d = b(u, v);
    return [(127 + d * 12) * k, (134 + d * 6) * k, 70 * k, f];
  });
}
export function asphalt() {
  const a = noise(128, 128, 14, 1), b = noise(4, 4, 15, 3);
  return surface(256, 10, 0.8, (u, v) => shade([94, 94, 97], 0.74 + a(u, v) * 0.3 + b(u, v) * 0.18, a(u, v)));
}

// Soft round glow for wall lights
export function glow() {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) + 0.5) / n * 2 - 1, y = (Math.floor(i / n) + 0.5) / n * 2 - 1;
    const k = 255 * Math.max(0, 1 - Math.hypot(x, y)) ** 2;
    d.set([k, k, k, 255], i * 4);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Daytime sky with thin cloud, also used for reflections
export function sky() {
  const w = 1024, h = 512, d = new Uint8Array(w * h * 4), n = noise(6, 10, 77, 5);
  const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const up = (y + 0.5) / h * 2 - 1; // -1 straight down, 1 straight up
    let c;
    if (up < 0) c = mix([214, 222, 222], [150, 148, 128], Math.min(1, Math.max(0, -up - 0.45) * 5));
    else {
      c = mix([214, 222, 222], [92, 142, 190], Math.min(1, up * 1.5) ** 0.75);
      const cloud = Math.max(0, n(x / w, up * 0.5) - 0.52) * 3 * Math.min(1, up * 6) * (1 - up * 0.6);
      c = mix(c, [250, 249, 246], Math.min(0.75, cloud));
    }
    d.set([c[0], c[1], c[2], 255], i * 4);
  }
  const t = new THREE.DataTexture(d, w, h);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
