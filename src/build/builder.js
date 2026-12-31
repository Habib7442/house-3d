// Collects simple solids by material and merges them into one mesh per material.
// House coordinates (x right, y back, z up) become three.js (x, z, -y).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isBaked } from '../baked.js';

export const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);

// Texture coordinates in feet, projected from the side each face looks at.
// For wood, the grain follows the longest side of the piece.
function mapInFeet(geo, wood, seed) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  let grain = -1, shift = 0;
  if (wood) {
    const d = [wood.x1 - wood.x0, wood.z1 - wood.z0, wood.y1 - wood.y0]; // three.js axis order
    grain = d.indexOf(Math.max(...d));
    shift = (seed * 0.618) % 1 * 5;
  }
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], a = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
    let [u, w] = a[1] > a[0] && a[1] > a[2] ? [0, 2] : a[0] > a[2] ? [2, 1] : [0, 1];
    if (u === grain) [u, w] = [w, u];
    uv[i * 2] = v[u] + shift; uv[i * 2 + 1] = v[w] + shift * 3;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export class Builder {
  constructor(name, base) {
    this.name = name;
    this.base = base;    // height of this floor's finished level
    this.parts = new Map();
    this.solids = [];    // kept for scripts/check-shell.js
    this.extras = [];    // separately movable objects, such as door leaves
  }

  put(mat, geo, solid) {
    if (geo.index) geo = geo.toNonIndexed();
    const s = { mat, floor: this.name, ...solid };
    if (Builder.keep) s.geo = geo; // for tools/room/export.mjs
    if (isBaked(s)) { this.solids.push({ ...s, baked: true }); return; }
    mapInFeet(geo, mat.startsWith('teak') ? solid : null, this.solids.length);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(geo);
    this.solids.push(s);
  }

  // Box from plan rectangle r and heights z0..z1 above this floor
  box(mat, r, z0, z1, id) {
    const g = new THREE.BoxGeometry(r.x1 - r.x0, z1 - z0, r.y1 - r.y0);
    const b = this.base;
    g.translate((r.x0 + r.x1) / 2, b + (z0 + z1) / 2, -(r.y0 + r.y1) / 2);
    this.put(mat, g, { id, box: true, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, z0: b + z0, z1: b + z1 });
  }

  // Side profile [[x, z], ...] pushed along y from y0 to y1
  profile(mat, pts, y0, y1, id) {
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, this.base + z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false });
    g.translate(0, 0, -y1);
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => this.base + p[1]);
    this.put(mat, g, { id, x0: Math.min(...xs), x1: Math.max(...xs), y0, y1, z0: Math.min(...zs), z1: Math.max(...zs) });
  }

  // Square bar between two points [x, y, z]
  bar(mat, a, b, t, id) {
    const p = v3(a[0], a[1], this.base + a[2]), q = v3(b[0], b[1], this.base + b[2]);
    const g = new THREE.BoxGeometry(t, t, p.distanceTo(q));
    const m = new THREE.Object3D();
    m.position.copy(p).lerp(q, 0.5);
    m.lookAt(q);
    m.updateMatrix();
    g.applyMatrix4(m.matrix);
    const lo = (i) => Math.min(a[i], b[i]) - t / 2, hi = (i) => Math.max(a[i], b[i]) + t / 2;
    this.put(mat, g, { id, x0: lo(0), x1: hi(0), y0: lo(1), y1: hi(1), z0: this.base + lo(2), z1: this.base + hi(2) });
  }

  finish(materials) {
    const group = new THREE.Group();
    group.name = this.name;
    for (const [mat, geos] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), materials[mat]);
      mesh.name = mat;
      mesh.castShadow = mat !== 'glass' && this.name !== 'site';
      mesh.receiveShadow = mat !== 'glass';
      group.add(mesh);
    }
    if (this.extras.length) group.add(...this.extras);
    group.userData.solids = this.solids;
    return group;
  }
}
