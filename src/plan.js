// Draws the labelled 2D plans from house.js as SVG.
import { floors, plot, site, stairs, heights, clearRect, openingRect, doorSwing, wallOf, ftIn } from './house.js';

const S = 20;                          // SVG units per foot
const X = (x) => +(x * S).toFixed(2);
const Y = (y) => +(-y * S).toFixed(2); // the road is at the bottom
const TEAK = '#9a5a26', GLASS = '#2f7ea8', INK = '#26231f', SOFT = '#6d665c';
const WALL = { outer: '#3b3733', inner: '#8b8379', parapet: '#c9c1b3' };

const rect = (r, a) => `<rect x="${X(r.x0)}" y="${Y(r.y1)}" width="${X(r.x1 - r.x0)}" height="${X(r.y1 - r.y0)}" ${a}/>`;
const line = (x0, y0, x1, y1, a) => `<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" ${a}/>`;
const text = (x, y, t, size = 11, a = '') => `<text x="${X(x)}" y="${Y(y)}" font-size="${size}" ${a}>${t}</text>`;
const turned = (x, y, t, size, a = '') => text(x, y, t, size, `transform="rotate(-90 ${X(x)} ${Y(y)})" ${a}`);

// Label positions moved away from doors and stair arrows
const LABEL = { 'master-bath': [18.7, 5.2], utility: [20.2, 29], bath2: [20.2, 31], guest: [18.7, 6.5], terrace: [7, 9], 'bath-g': [2.78, 31], 'stair-g': [18.3, 19.5], 'stair-f': [18.3, 19.5], 'stair-t': [17.6, 19.5] };

function dimension(a, b, at, vertical) {
  const st = `stroke="${SOFT}" stroke-width="1"`;
  const tick = 0.25, mid = (a + b) / 2;
  return vertical
    ? line(at, a, at, b, st) + line(at - tick, a, at + tick, a, st) + line(at - tick, b, at + tick, b, st) + turned(at - 0.3, mid, ftIn(b - a), 11, `style="fill:${SOFT}"`)
    : line(a, at, b, at, st) + line(a, at - tick, a, at + tick, st) + line(b, at - tick, b, at + tick, st) + text(mid, at + 0.3, ftIn(b - a), 11, `style="fill:${SOFT}"`);
}

function drawStairs(f) {
  const { flight1: a, flight2: b, landing: l, tread, treadsPerFlight: n } = stairs;
  const st = `stroke="#a39a8c" stroke-width="1"`;
  let s = rect(stairs.slabCut, 'fill="#faf8f3"');
  for (const fl of [a, b]) {
    for (let i = 0; i <= n; i++) s += line(fl.x0 + i * tread, fl.y0, fl.x0 + i * tread, fl.y1, st);
    const inner = fl === a ? fl.y1 : fl.y0;
    s += line(fl.x0, inner, fl.x1, inner, st);
  }
  const arrow = (fl, right, label) => {
    const y = (fl.y0 + fl.y1) / 2, x0 = right ? 14.4 : l.x0 - 0.3, x1 = right ? l.x0 - 0.3 : 14.4, d = right ? -0.45 : 0.45;
    const k = `stroke="${INK}" stroke-width="1.5"`;
    return line(x0, y, x1, y, k) + line(x1, y, x1 + d, y + 0.3, k) + line(x1, y, x1 + d, y - 0.3, k) +
      `<rect x="${X(17.4) - 24}" y="${Y(y) - 9}" width="48" height="18" fill="#faf8f3"/>` + text(17.4, y - 0.2, label, 12, 'font-weight="600"');
  };
  if (f.level < 21) s += arrow(a, true, 'UP');
  if (f.level > 0) s += arrow(b, true, 'DOWN');
  if (f.level === 0) {
    for (const p of Object.values(stairs.panels)) s += rect(p, `fill="${WALL.inner}"`);
    s += `<rect x="${X(15.1)}" y="${Y(23.2)}" width="${X(4.6)}" height="18" fill="#faf8f3"/>` + text(17.4, 22.55, 'Storage below', 11);
  }
  if (f.level === 21) s += turned(12.7, 17.4, '3′ standing space', 11);
  s += turned((l.x0 + l.x1) / 2 + 0.2, 19.5, `Landing ${ftIn(l.x1 - l.x0)}`, 11);
  return s;
}

function drawOpening(f, o) {
  const r = openingRect(f, o), w = wallOf(f, o), alongX = w.along === 'x';
  let s = rect(r, 'fill="#fff"');
  if (o.type === 'door') {
    const d = doorSwing(f, o), rad = X(o.w);
    const v1 = { x: d.closed.x - d.hinge.x, y: d.closed.y - d.hinge.y }, v2 = { x: d.open.x - d.hinge.x, y: d.open.y - d.hinge.y };
    const sweep = v1.x * v2.y - v1.y * v2.x > 0 ? 0 : 1; // screen y is flipped
    s += `<path d="M${X(d.closed.x)} ${Y(d.closed.y)} A${rad} ${rad} 0 0 ${sweep} ${X(d.open.x)} ${Y(d.open.y)}" fill="none" stroke="${TEAK}" stroke-width="1" stroke-dasharray="4 3"/>`;
    s += line(d.hinge.x, d.hinge.y, d.open.x, d.open.y, `stroke="${TEAK}" stroke-width="3.5"`);
    const label = `${o.main ? 'Main ' : ''}${ftIn(o.w)} × ${ftIn(o.h)}`;
    const m = o.from + o.w / 2, off = o.swing * 0.55;
    s += alongX
      ? text(m, (o.swing > 0 ? w.y1 + 0.4 : w.y0 - 0.8), label, 9.5, `style="fill:${TEAK}"`)
      : turned((o.swing > 0 ? w.x1 : w.x0) + off + 0.12, m, label, 9.5, `style="fill:${TEAK}"`);
    return s;
  }
  if (o.type === 'storage') {
    return s + rect({ ...r, x0: r.x0 + 0.1, x1: r.x1 - 0.1 }, `fill="${TEAK}"`) + turned(r.x0 - 0.3, o.from + o.w / 2, `Store ${ftIn(o.w)} × ${ftIn(o.h)}`, 9.5, `style="fill:${TEAK}"`);
  }
  const k = `stroke="${GLASS}"`;
  s += rect(r, `fill="#d9ecf5" ${k} stroke-width="1"`);
  const c = alongX ? (r.y0 + r.y1) / 2 : (r.x0 + r.x1) / 2, m = o.from + o.w / 2;
  if (o.type === 'sliding') {
    s += line(r.x0, c - 0.12, m + 0.3, c - 0.12, `${k} stroke-width="3"`) + line(m - 0.3, c + 0.12, r.x1, c + 0.12, `${k} stroke-width="3"`);
  } else {
    s += alongX ? line(r.x0, c, r.x1, c, `${k} stroke-width="2"`) : line(c, r.y0, c, r.y1, `${k} stroke-width="2"`);
  }
  const label = `${{ sliding: 'Sliding ', window: '', 'high-window': 'High ' }[o.type]}${ftIn(o.w)} × ${ftIn(o.h)}`;
  const fill = `style="fill:${GLASS}"`;
  if (alongX) s += text(m, w.y0 < 18 ? w.y1 + 0.35 : w.y0 - 0.75, label, 9.5, fill);
  else s += turned(w.x1 + 0.65, m, label, 9.5, fill);
  return s;
}

function drawRoom(f, r) {
  const c = clearRect(f, r);
  const [x, y] = LABEL[r.id] || [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
  const words = r.name.split(' '), wide = c.x1 - c.x0;
  const lines = r.name.length * 0.42 > wide - 1.5 && words.length > 1
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [r.name];
  let s = lines.map((t, i) => text(x, y + 0.5 - i * 0.8, t, wide < 5 ? 12 : 14, 'font-weight="600"')).join('');
  const below = y - 0.35 - (lines.length - 1) * 0.8;
  if (r.id.startsWith('stair')) return s + text(x, below, `(${r.x1 - r.x0} × ${r.y1 - r.y0})`, 10, `style="fill:${SOFT}"`);
  s += text(x, below, `${ftIn(c.x1 - c.x0)} × ${ftIn(c.y1 - c.y0)}`, 11);
  return s + text(x, below - 0.7, `(${r.x1 - r.x0} × ${r.y1 - r.y0})`, 10, `style="fill:${SOFT}"`);
}

function drawFloor(f) {
  // The ground floor shows the whole plot; upper floors show the house only
  const v = f.level === 0 ? { x0: -6, x1: 28, y0: -23, y1: 45 } : { x0: -3, x1: 25.5, y0: -7, y1: 39 };
  let s = '';
  if (f.level === 0) {
    s += rect({ x0: -6, x1: 28, y0: -23, y1: -18 }, 'fill="#d4d2cd"') + text(12, -20.8, 'ROAD', 14, 'letter-spacing="6"');
    s += rect(plot, `fill="#eef0e4" stroke="${SOFT}" stroke-width="1.5" stroke-dasharray="8 5"`);
    s += rect(site.parking, 'fill="#e9e4da"');
    s += rect(site.porchStep, `fill="#f3efe6" stroke="${SOFT}" stroke-width="1"`) + rect(site.porch, `fill="#f3efe6" stroke="${SOFT}" stroke-width="1"`);
    s += text(7, -2.2, `Porch, ${ftIn(heights.plinth)} above paving`, 11);
    s += rect(site.car, `fill="#fff" stroke="${SOFT}" stroke-width="1.5" rx="16"`) + text((site.car.x0 + site.car.x1) / 2, -10.4, 'Car', 12);
    s += text(7, -11, 'Paved parking', 14, 'font-weight="600"') + text(7, -11.9, '30′ × 18′', 11);
    s += text(12, 38.6, 'Back open space, 6′', 11) + turned(-1.3, 9, 'Side 3′', 11) + turned(25.7, 9, 'Side 3′', 11);
    s += dimension(-3, 27, 43, false) + dimension(-18, 42, -4, true);
  }
  s += rect({ x0: 0, x1: 24, y0: 0, y1: 36 }, 'fill="#fff"');
  if (f.balcony) s += rect(f.balcony, 'fill="#f3efe6"') + text(12, -2.2, 'Balcony, 24′ × 4′', 13, 'font-weight="600"');
  s += drawStairs(f);
  s += f.walls.map((w) => rect(w, `fill="${WALL[w.kind]}"`)).join('');
  s += f.openings.map((o) => drawOpening(f, o)).join('');
  for (const r of f.railings) s += line(r.x0, r.y0, r.x1, r.y1, `stroke="${r.kind === 'glass' ? GLASS : INK}" stroke-width="3"`);
  s += f.rooms.map((r) => drawRoom(f, r)).join('');
  if (f.level > 0) s += dimension(0, 24, 37, false) + dimension(0, 36, -1.2, true);
  return `<section><h2>${f.name}</h2><svg role="img" aria-label="${f.name} plan" viewBox="${X(v.x0)} ${Y(v.y1)} ${X(v.x1 - v.x0)} ${X(v.y1 - v.y0)}">${s}</svg></section>`;
}

document.getElementById('plans').innerHTML = floors.map(drawFloor).join('');
