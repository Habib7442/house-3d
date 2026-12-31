// Floor tiles, skirting, bathroom wall tiles and curtains.
import { clearRect, openingRect, stairs, wallOf } from '../house.js';

const T = 0.02; // floor finish thickness
const wet = (id) => id.includes('bath');

// Strips along the four walls of a room, leaving out doors and windows
function ring(b, mat, f, c, r, z0, z1, d, id) {
  const near = (a, q) => Math.abs(a - q) < 0.03;
  const sides = [['x', 'y0', 1], ['x', 'y1', -1], ['y', 'x0', 1], ['y', 'x1', -1]];
  for (const [along, key, dir] of sides) {
    const face = c[key];
    if (near(face, r[key])) continue; // open side, no wall
    const a = along === 'x' ? [c.x0, r.id === 'dining' ? 13.6 : c.x1] : [c.y0 + (near(c.y0, r.y0) ? 0 : d), c.y1 - (near(c.y1, r.y1) ? 0 : d)]; // full length where the side is open
    const holes = f.openings.filter((o) => { const w = wallOf(f, o); return w.along === along && (near(along === 'x' ? w.y0 : w.x0, face) || near(along === 'x' ? w.y1 : w.x1, face)); })
      .map((o) => [o.from, o.from + o.w, o.sill, o.sill + o.h]).filter((h) => h[1] > a[0] && h[0] < a[1]).sort((p, q) => p[0] - q[0]);
    const strip = (s, e, lo, hi) => { if (e - s > 0.01 && hi - lo > 0.01) { const q = dir > 0 ? [face, face + d] : [face - d, face]; b.box(mat, along === 'x' ? { x0: s, x1: e, y0: q[0], y1: q[1] } : { x0: q[0], x1: q[1], y0: s, y1: e }, lo, hi, id); } };
    let at = a[0];
    for (const h of holes) { strip(at, h[0], z0, z1); strip(h[0], h[1], z0, Math.min(z1, h[2])); strip(h[0], h[1], Math.max(z0, h[3]), z1); at = h[1]; }
    strip(at, a[1], z0, z1);
  }
}

export function addFinishes(b, f) {
  for (const r of f.rooms) {
    if (r.open) continue;
    const c = clearRect(f, r), S = stairs;
    if (r.id.startsWith('stair')) {
      if (f.id === 'ground') b.box('tileIn', { x0: 14, x1: S.landing.x0, y0: S.flight1.y1, y1: S.flight2.y0 }, 0, T, 'floor tiles');
      if (f.id === 'terrace') { b.box('tileIn', { ...c, x1: 14 }, 0, T, 'floor tiles'); }
      continue;
    }
    b.box(wet(r.id) ? 'bathTile' : 'tileIn', r.id === 'dining' ? { ...c, x1: c.x1 - 0.006, y1: c.y1 - 0.006 } : c, 0, T, 'floor tiles');
    if (wet(r.id)) ring(b, 'bathTile', f, c, r, T, 8, 0.03, 'wall tiles');
    else ring(b, 'skirting', f, c, r, T, 0.36, 0.035, 'skirting');
  }
  // Floor under inner doorways
  for (const o of f.openings) {
    const w = wallOf(f, o);
    if (o.type === 'door' && w.kind === 'inner') {
      const q = openingRect(f, o), e = 0.01;
      b.box('skirting', w.along === 'x' ? { ...q, x0: q.x0 + e, x1: q.x1 - e } : { ...q, y0: q.y0 + e, y1: q.y1 - e }, 0, T, 'door sill');
    }
  }
  // Curtains gathered at the sides of the wide openings and bedroom windows
  const drape = (x0, x1, y, z0, z1) => { const n = Math.round((x1 - x0) / 0.12), s = (x1 - x0) / n; for (let i = 0; i < n; i++) b.box('curtain', { x0: x0 + i * s, x1: x0 + (i + 1) * s - 0.012, y0: y + (i % 2 ? 0.05 : 0), y1: y + (i % 2 ? 0.17 : 0.12) }, z0, z1, 'curtain'); };
  const rod = (x0, x1, y, z) => { b.box('brass', { x0, x1, y0: y, y1: y + 0.07 }, z, z + 0.07, 'curtain rod'); for (const x of [x0 + 0.1, x1 - 0.16]) b.box('brass', { x0: x, x1: x + 0.06, y0: y < 18 ? 0.75 : y + 0.01, y1: y < 18 ? y + 0.01 : 35.25 }, z + 0.01, z + 0.06, 'curtain rod'); };
  if (f.id === 'ground') { drape(0.82, 1.28, 0.84, 0.08, 7.4); rod(0.8, 9.7, 0.89, 7.42); drape(14.6, 15.7, 0.84, 0.08, 7.4); drape(21.8, 22.7, 0.84, 0.08, 7.4); rod(14.5, 22.8, 0.89, 7.42); }
  if (f.id === 'first') { drape(1.9, 3.1, 0.84, 0.08, 7.4); drape(10.95, 12.1, 0.84, 0.08, 7.4); rod(1.8, 12.2, 0.89, 7.42); drape(3.4, 4.45, 34.98, 0.08, 7.4); drape(9.55, 10.2, 34.98, 0.08, 7.4); rod(3.3, 10.25, 35.03, 7.42); }
}
