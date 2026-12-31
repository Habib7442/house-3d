// Plants made from small folded leaves, drawn as one instanced mesh per group.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { v3 } from './builder.js';
import { random } from './textures.js';

// Leaf 1 long and 1 wide, starting at the origin and pointing along +z, folded along its spine
function leafGeometry() {
  const p = [[0, 0, 0], [0.5, 0.14, 0.45], [0, 0, 0.5], [-0.5, 0.14, 0.45], [0, -0.08, 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, 1, 0, 3, 2, 2, 4, 1, 3, 4, 2].flatMap((i) => p[i]), 3));
  g.computeVertexNormals();
  return g;
}

export class Garden {
  constructor(materials) { this.m = materials; this.leaves = []; this.solid = { pot: [], soil: [], bark: [] }; this.r = random(12); this.o = new THREE.Object3D(); }

  leaf(at, dir, len, wide, hue, light) {
    const o = this.o;
    o.position.copy(at); o.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.98) o.up.set(1, 0, 0);
    o.lookAt(at.clone().add(dir));
    o.rotateZ((this.r() - 0.5) * 0.9);
    o.scale.set(wide, len * 0.6, len); o.updateMatrix();
    this.leaves.push({ m: o.matrix.clone(), c: new THREE.Color().setHSL(hue + (this.r() - 0.5) * 0.035, 0.36 + this.r() * 0.14, light * (0.72 + this.r() * 0.5)) });
  }

  // Rounded bush: leaves on and just inside an ellipsoid shell
  bush(x, y, z, rx, ry, rz, n, o = {}) {
    const c = v3(x, y, z), r = this.r;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, t = Math.acos(1 - r() * (o.under ? 2 : 1.35)), k = 0.55 + 0.45 * Math.sqrt(r());
      const d = new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
      const p = c.clone().add(new THREE.Vector3(d.x * rx * k, d.y * rz * k, d.z * ry * k));
      d.x += (r() - 0.5) * 0.9; d.y += r() * 0.6 - 0.1; d.z += (r() - 0.5) * 0.9;
      const s = (o.size || 0.34) * (0.7 + r() * 0.6);
      this.leaf(p, d.normalize(), s, s * (o.wide || 0.5), o.hue || 0.27, (o.light || 0.27) * (0.45 + k * 0.6));
    }
  }

  // Palm: arching stems with narrow leaflets
  palm(x, y, z, height, spread, stems) {
    const c = v3(x, y, z), r = this.r;
    for (let i = 0; i < stems; i++) {
      const a = (i + r() * 0.6) / stems * Math.PI * 2, reach = spread * (0.55 + r() * 0.45), top = height * (0.7 + r() * 0.3);
      const at = (t) => c.clone().add(new THREE.Vector3(Math.cos(a) * reach * t * t, top * (1.55 * t - 0.62 * t * t), Math.sin(a) * reach * t * t));
      const pts = [0, 0.33, 0.66, 1].map(at);
      this.solid.bark.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.028, 4).toNonIndexed());
      for (let k = 0; k < 17; k++) {
        const t = 0.3 + 0.7 * k / 16, p = at(t), f = at(Math.min(1.05, t + 0.05)).sub(p).normalize();
        const side = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
        for (const s of [1, -1]) this.leaf(p, f.clone().multiplyScalar(0.75).addScaledVector(side, s).setY(f.y * 0.5 - 0.12).normalize(), 0.75 * (1.15 - Math.abs(t - 0.6)), 0.11, 0.26, 0.29);
      }
    }
  }

  // Low spiky plant
  spikes(x, y, z, h, n) {
    const c = v3(x, y, z), r = this.r;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, lean = 0.12 + r() * 0.45;
      this.leaf(c.clone().add(new THREE.Vector3(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12)), new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(), h * (0.65 + r() * 0.35), 0.17, 0.29, 0.25);
    }
  }

  pot(x, y, z, rad, h) {
    const pts = [[0, 0], [rad * 0.72, 0], [rad, h], [rad * 0.88, h], [rad * 0.86, h - 0.12]].map((p) => new THREE.Vector2(...p));
    const at = v3(x, y, z);
    this.solid.pot.push(new THREE.LatheGeometry(pts, 20).toNonIndexed().translate(at.x, at.y, at.z));
    this.solid.soil.push(new THREE.CircleGeometry(rad * 0.87, 16).toNonIndexed().rotateX(-Math.PI / 2).translate(at.x, at.y + h - 0.1, at.z));
  }

  tree(x, y, height) {
    const r = this.r, base = v3(x, y, -0.1), fork = v3(x + 0.1, y + 0.1, height * 0.42);
    const limb = (a, b, w) => this.solid.bark.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4)), b]), 6, w, 7).toNonIndexed());
    limb(base, fork, 0.2);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + r(), d = 1 + r() * 0.9, h = height * (0.72 + r() * 0.2);
      const tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
      limb(fork, v3(tx, ty, h), 0.09);
      this.bush(tx, ty, h, 1.45, 1.45, 1.15, 330, { under: true, size: 0.5, wide: 0.42, hue: 0.25, light: 0.24 });
    }
    this.bush(x, y, height * 0.95, 1.6, 1.6, 1.2, 380, { under: true, size: 0.5, wide: 0.42, hue: 0.25, light: 0.25 });
  }

  finish() {
    const out = [], mesh = new THREE.InstancedMesh(leafGeometry(), this.m.leaf, this.leaves.length);
    this.leaves.forEach((l, i) => { mesh.setMatrixAt(i, l.m); mesh.setColorAt(i, l.c); });
    mesh.name = 'leaf'; mesh.castShadow = mesh.receiveShadow = true;
    out.push(mesh);
    for (const [k, list] of Object.entries(this.solid)) if (list.length) {
      const s = new THREE.Mesh(mergeGeometries(list), this.m[k]);
      s.name = k; s.castShadow = s.receiveShadow = true; out.push(s);
    }
    return out;
  }
}

// One potted plant from house.js
export function potted(g, p, z) {
  g.pot(p.x, p.y, z, p.r, p.h);
  const top = z + p.h - 0.1;
  if (p.plant === 'palm') g.palm(p.x, p.y, top, 3.3, 1.5, 9);
  else if (p.plant === 'spikes') g.spikes(p.x, p.y, top, 2.1, 26);
  else g.bush(p.x, p.y, top + 0.45, 0.8, 0.8, 0.95, 260);
}
