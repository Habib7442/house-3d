// Sanity checks on src/house.js. Run: npm run check
import * as H from '../src/house.js';
const errs = [];
const bad = (c, m) => { if (c) errs.push(m); };
const hit = (a, b, e = 0.001) => a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.y0 < b.y1 - e && a.y1 > b.y0 + e;
const s = H.stairs;
bad(Math.abs(s.risers * s.riser - H.heights.floorToFloor) > 1e-6, 'risers do not add up to floor height');
bad(s.flight1.y1 > s.flight2.y0, 'stair flights overlap');

for (const f of H.floors) {
  f.walls.forEach((a, i) => f.walls.slice(i + 1).forEach((b) => bad(hit(a, b), `${a.id} overlaps ${b.id}`)));
  const swings = [];
  for (const o of f.openings) {
    const w = H.wallOf(f, o);
    if (!w) { errs.push(`${o.id}: no wall ${o.wall}`); continue; }
    const [lo, hi] = w.along === 'x' ? [w.x0, w.x1] : [w.y0, w.y1];
    bad(o.from < lo || o.from + o.w > hi, `${o.id} runs past its wall`);
    const r = H.openingRect(f, o);
    const g = w.along === 'x' ? { ...r, y0: r.y0 - .1, y1: r.y1 + .1 } : { ...r, x0: r.x0 - .1, x1: r.x1 + .1 };
    f.walls.forEach((v) => bad(v !== w && hit(g, v), `${o.id} runs into ${v.id}`));
    f.openings.forEach((p) => bad(p !== o && p.wall === o.wall && p.from >= o.from && p.from < o.from + o.w, `${o.id} overlaps ${p.id}`));
    if (o.type === 'door') swings.push([o, H.doorSwing(f, o)]);
  }
  swings.forEach(([o, a], i) => {
    f.walls.forEach((w) => bad(hit(a, w), `${o.id} leaf hits ${w.id}`));
    f.openings.forEach((p) => bad(p !== o && hit(a, H.openingRect(f, p)), `${o.id} leaf hits opening ${p.id}`));
    swings.slice(i + 1).forEach(([p, b]) => bad(hit(a, b), `${o.id} and ${p.id} leaves clash`));
    bad(hit(a, s.slabCut), `${o.id} swings over the stairs`);
  });
  console.log(`\n${f.name}`);
  for (const r of f.rooms) {
    const c = H.clearRect(f, r);
    console.log(`  ${r.name.padEnd(24)} grid ${r.x1 - r.x0} x ${r.y1 - r.y0}   clear ${H.ftIn(c.x1 - c.x0)} x ${H.ftIn(c.y1 - c.y0)}`);
  }
  // Every room must be reachable
  const links = [...f.openings.filter((o) => o.connects).map((o) => o.connects), ...f.openEdges];
  const start = f.rooms.find((r) => r.id.startsWith('stair')).id;
  const seen = new Set([start]);
  for (let n = -1; n !== seen.size;) { n = seen.size; links.forEach(([a, b]) => { if (seen.has(a)) seen.add(b); if (seen.has(b)) seen.add(a); }); }
  f.rooms.forEach((r) => bad(!seen.has(r.id), `${r.id} cannot be reached`));
}
// Stairs: feet of flights stay open, every other edge at x = 14 is closed or railed
for (const f of H.floors) {
  const closed = [...f.walls, ...f.railings].filter((w) => w.x0 <= 14 && w.x1 >= 14);
  const covered = (y) => closed.some((w) => w.y0 <= y && w.y1 >= y);
  const span = (a, open, what) => { for (let y = a.y0 + .05; y < a.y1; y += .1) if (covered(y) === open) { errs.push(`${f.id}: ${what}`); break; } };
  if (f.level < 21) span(s.flight1, true, 'start of flight 1 is blocked'); else span(s.flight1, false, 'open drop at flight 1');
  if (f.level > 0) { span(s.flight2, true, 'top of flight 2 is blocked'); span({ y0: s.flight1.y1, y1: s.flight2.y0 }, false, 'open drop between flights'); }
  else span(s.flight2, false, 'storage is not closed');
}
// Furniture stays in its room, off the doorways, door swings, viewpoints and other furniture
for (const f of H.floors) {
  const items = H.furniture.filter((q) => q.floor === f.id).flatMap((q) => (q.parts ? q.parts.map(([x0, x1, y0, y1]) => ({ ...q, x0, x1, y0, y1 })) : [q]));
  items.forEach((a, i) => {
    const name = `${a.room} ${a.type}`, r = f.rooms.find((q) => q.id === a.room), c = r ? H.clearRect(f, r) : f.balcony;
    bad(a.x0 < c.x0 - .001 || a.x1 > c.x1 + .001 || a.y0 < c.y0 - .001 || a.y1 > c.y1 + .001, `${name} does not fit in the room`);
    items.slice(i + 1).forEach((b) => bad(!(a.parts && a.parts === b.parts) && hit(a, b), `${name} overlaps ${b.room} ${b.type}`));
    for (const o of f.openings) {
      if (!/door|sliding|storage/.test(o.type)) continue;
      const q = H.openingRect(f, o), d = 2; if (o.type === 'sliding') q.x0 = (q.x0 + q.x1) / 2; // only the right half opens
      const zone = H.wallOf(f, o).along === 'x' ? { ...q, y0: q.y0 - d, y1: q.y1 + d } : { ...q, x0: q.x0 - d, x1: q.x1 + d };
      bad(hit(a, zone), `${name} is within 2 ft of ${o.id}`);
      if (o.type === 'door') bad(hit(a, H.doorSwing(f, o)), `${name} is in the swing of ${o.id}`);
    }
    bad(f.level < 21 && hit(a, { x0: 11.8, x1: 24, y0: s.slabCut.y0, y1: s.slabCut.y1 }), `${name} is too close to the stairs`);
    H.places.filter((p) => p.floor === f.id && p.id !== 'yard').forEach((p) => bad(hit(a, { x0: p.x - .7, x1: p.x + .7, y0: p.y - .7, y1: p.y + .7 }), `${name} is on the ${p.name} viewpoint`));
  });
}

// Plants and car keep clear of doors, the step up to the porch, and each other
const S2 = H.site, things = [
  ...S2.beds.map((b) => ({ ...b, floor: 'site' })), { id: 'car', floor: 'site', ...S2.car },
  { id: 'tree', floor: 'site', x0: S2.tree.x - .3, x1: S2.tree.x + .3, y0: S2.tree.y - .3, y1: S2.tree.y + .3 },
  ...S2.pots.map((p, i) => ({ id: `pot ${i}`, floor: p.floor, x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r }))];
things.forEach((a, i) => {
  const f = H.floors.find((q) => q.id === a.floor);
  if (f) f.openings.filter((o) => o.wall.endsWith('front') && /door|sliding/.test(o.type)).forEach((o) => bad(hit(a, { x0: o.from, x1: o.from + o.w, y0: -4, y1: 0 }), `${a.id} is in front of ${o.id}`));
  if (a.floor === 'site') { bad(hit(a, S2.porch) || hit(a, S2.porchStep), `${a.id} is on the porch`); bad(a.x0 < -3 || a.x1 > 27 || a.y0 < -18, `${a.id} is outside the plot`); }
  things.slice(i + 1).forEach((b) => bad(a.floor === b.floor && hit(a, b), `${a.id} overlaps ${b.id}`));
});
const t = H.floors[2], stand = 14 - H.clearRect(t, t.rooms[1]).x0;
bad(stand < 3 - 1e-6, 'less than 3 ft standing space at the terrace door');
console.log(`\nTerrace standing space ${H.ftIn(stand)}`);
const l = s.landing;
console.log(`\nStair: flights ${H.ftIn(s.flightWidth)} wide, landing ${H.ftIn(l.x1 - l.x0)} deep, gap ${H.ftIn(s.flight2.y0 - s.flight1.y1)}`);
console.log(errs.length ? `\nPROBLEMS\n- ${errs.join('\n- ')}` : '\nAll checks passed');
process.exitCode = errs.length ? 1 : 0;
