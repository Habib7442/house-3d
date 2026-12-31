// Outside doors and glass doors: they open as you come near and close behind you.
import { planBox } from './world.js';

const SPEED = { swing: 1.25, slide: 0.95 }; // share of full travel per second
const ease = (t) => t * t * (3 - 2 * t);

export class Doors {
  constructor(root) {
    this.list = [];
    const add = (id, kind, object, apply, fixed) => {
      const d = { id, kind, p: 0, want: false, hold: false, apply };
      const box = (p) => { apply(p); object.updateMatrixWorld(true); return planBox(kind === 'swing' ? object.children.find((m) => m.name === 'teak') : object); };
      if (kind === 'swing') { apply(1); object.updateMatrixWorld(true); d.fixedOpen = object.children.filter((m) => m.name !== 'teak').map(planBox); }
      d.openBox = box(1); d.shutBox = box(0); d.fixed = fixed;
      // Nobody may step into the space a leaf is swinging through
      const o = d.openBox, s = d.shutBox;
      d.sweep = kind === 'swing' ? { x0: Math.min(o.x0, s.x0), x1: Math.max(o.x1, s.x1), y0: Math.min(o.y0, s.y0), y1: Math.max(o.y1, s.y1), z0: s.z0, z1: s.z1 } : s;
      d.x = (d.shutBox.x0 + d.shutBox.x1) / 2; d.y = (d.shutBox.y0 + d.shutBox.y1) / 2; d.z = d.shutBox.z0;
      this.list.push(d);
    };
    for (const id of ['main-door', 'd-terrace']) {
      const o = root.getObjectByName(id), a = o.userData.door.angle;
      add(id, 'swing', o, (p) => { o.rotation.y = a * ease(p); });
    }
    // The right-hand panel slides behind the left one
    for (const id of ['g-slider', 'f-slider']) {
      const o = root.getObjectByName(`${id}-1`), x = o.position.x, t = o.userData.sliding.travel;
      add(id, 'slide', o, (p) => { o.position.x = x + t * ease(p); }, planBox(root.getObjectByName(`${id}-0`)));
    }
  }

  get(id) { return this.list.find((d) => d.id === id); }

  // Obstacles right now, or with every door open for route planning
  boxes(allOpen) {
    if (!allOpen && this.now) return this.now;
    const out = this.list.flatMap((d) => {
      const open = allOpen || d.p > 0.95;
      return [open ? d.openBox : d.p > 0 ? d.sweep : d.shutBox, ...(d.fixed ? [d.fixed] : []), ...(open && d.fixedOpen ? d.fixedOpen : [])];
    });
    if (!allOpen) this.now = out;
    return out;
  }

  // ahead: points you are about to reach. Returns true while a door is moving.
  update(dt, person, ahead = []) {
    let moving = false;
    for (const d of this.list) {
      if (person) {
        const dist = (q) => (Math.abs(q.z - d.z) < 3 ? Math.hypot(q.x - d.x, q.y - d.y) : 99);
        const here = dist(person);
        if (here < (person.keys ? (d.kind === 'swing' ? 7.5 : 5.5) : 3) || ahead.some((q) => dist(q) < 1.8)) d.want = true;
        else if (here > 10) d.want = false;
      } else d.want = false;
      const goal = d.want || d.hold ? 1 : 0;
      if (d.p === goal) continue;
      d.p = goal > d.p ? Math.min(1, d.p + dt * SPEED[d.kind]) : Math.max(0, d.p - dt * SPEED[d.kind]);
      d.apply(d.p);
      moving = true;
    }
    if (moving) this.now = null;
    return moving;
  }
}
