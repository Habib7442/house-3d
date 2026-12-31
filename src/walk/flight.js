// One continuous camera shot between the street and the inside of a floor.
import * as THREE from 'three';
import { floors, heights as H } from '../house.js';
import { v3 } from '../build/builder.js';
import { EYE } from './world.js';

export const LOOK = { x: 12, y: 12, z: 12.5 }; // middle of the house, what the street view looks at
const smooth = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };

// Where each floor is entered. Glass doors open on their right half.
export const ENTRY = Object.fromEntries(floors.map((f) => {
  const z = H.plinth + f.level;
  const s = f.openings.find((o) => o.type === 'sliding');
  if (!s) return [f.id, { x: 6.5, y: 8, z, door: null, look: { x: 10, y: 24, z: z + 4 } }];
  const x = s.from + s.w * 0.745;
  return [f.id, { x, y: 5, z, door: s.id, look: { x: x + 1.2, y: 19, z: z + EYE - 0.7 } }];
}));

// from: three.js camera position anywhere outside. Returns pose(t) for t from 0 to 1.
export function flight(from, floorId) {
  const e = ENTRY[floorId], eye = e.z + EYE, s = { x: from.x, y: -from.z, z: from.y };
  const pts = [s];
  if (s.y > -24) {
    // Beside or behind the house: go round the side first, clear of roof, tree and car
    const left = s.x < 12, sx = left ? -26 : 50;
    if (s.y > 2) pts.push({ x: sx, y: Math.min(s.y, 24), z: Math.max(24, s.z * 0.75) });
    pts.push({ x: left ? -14 : 36, y: -32, z: Math.max(14, Math.min(24, s.z * 0.6)) });
  }
  if (e.door) pts.push({ x: e.x, y: -20, z: eye + 1.2 }, { x: e.x, y: -8, z: eye + 0.35 }, { x: e.x, y: 0.4, z: eye }, { x: e.x, y: e.y, z: eye });
  else pts.push({ x: e.x, y: -16, z: eye + 6 }, { x: e.x, y: -2, z: eye + 2.6 }, { x: e.x, y: e.y, z: eye });
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => v3(p.x, p.y, p.z)), false, 'centripetal');
  curve.arcLengthDivisions = 500;
  const length = curve.getLength(), a = v3(LOOK.x, LOOK.y, LOOK.z), b = v3(e.look.x, e.look.y, e.look.z);
  const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
  return {
    entry: e, length, seconds: Math.max(4.5, Math.min(8, 2.6 + length / 26)),
    pose(t, pos, quat) {
      const u = smooth(0, 1, t);
      curve.getPointAt(u, pos);
      at.lerpVectors(a, b, smooth(0.15, 0.85, u));
      quat.setFromRotationMatrix(m.lookAt(pos, at, up));
      return u;
    },
  };
}
