// Very plain neighbouring houses and trees. Flat colours in one mesh each, to stay light on phones.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { neighbours } from '../house.js';
import { random } from './textures.js';

export function buildStreet(materials) {
  const near = new THREE.Group(), across = new THREE.Group(), r = random(3);
  near.name = 'street'; across.name = 'across';
  const lists = { near: [], across: [] };
  let list, panes;
  const tint = (g, color) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    list.push(g);
  };
  const box = (x0, x1, y0, y1, z0, z1, color) => tint(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0).translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2), color);

  function house(h) {
    const { x0, x1, y0, y1, color, floors: n } = h, f = h.front === 'back' ? 1 : -1, face = f < 0 ? y0 : y1, top = 1 + n * 10.4;
    const out = (d0, d1) => (f < 0 ? [face - d1, face - d0] : [face + d0, face + d1]);
    const trim = '#f3f0e8', dark = '#3c464c', w = x1 - x0;
    box(x0, x1, y0, y1, -0.1, top + 3, color);
    box(x0 - 0.2, x1 + 0.2, y0 - 0.2, y1 + 0.2, top + 3, top + 3.35, trim);
    const s = x0 + w * h.stair;
    box(s, s + 9, y0 + 12, y0 + 22, top + 3, top + 8.5, color);
    for (let k = 0; k < n; k++) {
      const z = 1 + k * 10.4;
      if (k) box(x0 + 1, x1 - 1, ...out(0, 3.4), z - 0.5, z, trim);
      if (k) box(x0 + 1, x1 - 1, ...out(3.25, 3.4), z, z + 3.1, h.rail);
      const slots = Math.floor(w / 8), gap = w / slots;
      for (let i = 0; i < slots; i++) {
        const c = x0 + gap * (i + 0.5), doorway = k === 0 ? i === h.door : i === 1;
        const a = doorway ? 1.8 : 2.4, b0 = doorway ? 0 : 3, b1 = 7;
        box(c - a - 0.2, c + a + 0.2, ...out(0, 0.08), z + b0, z + b1 + 0.2, trim);
        box(c - a, c + a, ...out(0.08, 0.12), z + b0, z + b1, doorway && k === 0 ? '#6e4a30' : dark);
        // Some rooms have their light on at night
        if (!doorway && Math.sin((c + k * 17) * 12.9) > 0.15) { const y = out(0.13, 0.13)[0]; panes.push([c, y, z + (b0 + b1) / 2, a * 2, b1 - b0, f, 0.55 + 0.45 * Math.abs(Math.sin(c * 7 + k))]); }
        if (!doorway) box(c - 0.08, c + 0.08, ...out(0.12, 0.16), z + b0, z + b1, trim);
        box(c - a - 0.5, c + a + 0.5, ...out(0, 1.5), z + 7.5, z + 7.75, trim); // sunshade
      }
      for (const [side, d] of [[x0, -1], [x1, 1]]) for (const y of [y0 + 8, y0 + 24]) box(...(d < 0 ? [side - 0.1, side] : [side, side + 0.1]), y - 2, y + 2, z + 3, z + 7, dark);
    }
    // Low front wall with a gap for the gate
    const fy = h.wall, g = x0 + w * 0.55;
    const wall = (a, b) => box(a, b, Math.min(fy, fy + 0.5), Math.max(fy, fy + 0.5), -0.1, 3.8, color);
    wall(x0 - 2.5, g - 5); wall(g + 5, x1 + 2.5);
    for (const x of [g - 5.6, g + 4.6]) box(x, x + 1, fy - 0.25, fy + 0.75, -0.1, 5, trim);
  }

  // Tree: a trunk and a few lumpy balls
  function tree(x, y, h) {
    const base = 0.14 + r() * 0.08;
    tint(new THREE.CylinderGeometry(0.22, 0.38, h * 0.6, 7).translate(x, h * 0.3 - 0.2, -y), '#6d5a47');
    for (let i = 0; i < 6; i++) {
      let g = new THREE.IcosahedronGeometry(h * (0.17 + r() * 0.07), 2);
      g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); // shared corners give smooth shading
      const p = g.attributes.position, a = i / 6 * 6.28 + r(), d = i ? h * 0.17 : 0;
      const k = r() * 9;
      for (let j = 0; j < p.count; j++) {
        const X = p.getX(j), Y = p.getY(j), Z = p.getZ(j), n = 1 + 0.13 * Math.sin(X * 2.3 + k) * Math.sin(Y * 2.7 + k) * Math.sin(Z * 2.1 + k) + 0.05 * Math.sin(X * 6 + Z * 5 + k);
        p.setXYZ(j, X * n, Y * n * 0.82, Z * n);
      }
      g.computeVertexNormals();
      g.translate(x + Math.cos(a) * d, h * (0.7 + r() * 0.16) + (i ? 0 : h * 0.1), -y + Math.sin(a) * d);
      tint(g, new THREE.Color().setHSL(0.25 + r() * 0.05, 0.36, base + r() * 0.035));
    }
  }

  const windows = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, visible: false });
  for (const side of ['near', 'across']) {
    list = lists[side]; panes = [];
    for (const h of neighbours[side].houses) house(h);
    for (const t of neighbours[side].trees) tree(...t);
    if (side === 'near') for (const p of neighbours.yards) box(p.x0, p.x1, p.y0, p.y1, -0.3, -0.05, '#b3aa9a');
    const m = new THREE.Mesh(mergeGeometries(list), materials.plain);
    m.name = 'plain'; m.receiveShadow = side === 'near';
    const lit = new THREE.Mesh(mergeGeometries(panes.map(([x, y, z, w, h, f, b]) => {
      const g = new THREE.PlaneGeometry(w, h); if (f < 0) g.rotateY(0); else g.rotateY(Math.PI);
      g.translate(x, z, -y); const c = new Float32Array(12); for (let i = 0; i < 4; i++) c.set([1.0 * b, 0.60 * b, (i < 2 ? 0.27 : 0.22) * b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
    })), windows);
    lit.name = 'glow';
    (side === 'near' ? near : across).add(m, lit);
  }
  return { near, across, windows };
}
