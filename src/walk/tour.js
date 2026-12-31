// The automatic tour: walks from room to room and looks around in each. No browser code, so it is tested in Node.
import { yawTo } from './walker.js';

const RAD = Math.PI / 180, ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Tour {
  // stops: { x, y, z, lx, ly, look: [[seconds, degrees left, degrees up], ...] }
  constructor(walker, stops) { this.walker = walker; this.stops = stops; this.reset(); }

  reset() { this.i = 0; this.part = -1; this.playing = false; this.tries = 0; }
  get finished() { return this.i >= this.stops.length; }

  // Start, or carry on after a pause, from wherever the person is standing
  play() {
    this.playing = true;
    if (this.finished) return;
    const s = this.stops[this.i], p = this.walker.p;
    if (this.part >= 0 && Math.hypot(p.x - s.x, p.y - s.y) < 0.4 && Math.abs(p.z - s.z) < 0.5) this.look(this.part); else this.walk();
  }

  // Comes to rest gently, even in the middle of a turn
  pause() {
    if (!this.playing) return;
    const spin = this.part >= 0 ? this.spin : this.walker.turn;
    this.playing = false; this.walker.stop(); this.walker.lookFree = true; this.walker.turn = spin;
  }

  walk() {
    this.part = -1;
    for (; !this.finished; this.i++, this.tries = 0) {
      const s = this.stops[this.i];
      if (this.tries < 3 && this.walker.go(s, { x: s.lx, y: s.ly }, false, true)) return;
    }
  }

  look(part) {
    const w = this.walker, s = this.stops[this.i];
    w.stop(); w.lookFree = true; w.turn = 0;
    const goal = yawTo(s, { x: s.lx, y: s.ly }) + s.look.slice(0, part + 1).reduce((a, l) => a + l[1], 0) * RAD;
    Object.assign(this, { part, t: 0, spin: 0, from: w.yaw, by: turn(w.yaw, goal), pitch: w.pitch });
  }

  // Call after walker.update. Returns true while the tour is running.
  update(dt) {
    const w = this.walker;
    if (!this.playing || this.finished) return false;
    if (this.part < 0) {
      const s = this.stops[this.i];
      if (w.path) return true;
      if (!w.arrived || Math.hypot(w.p.x - s.x, w.p.y - s.y) > 0.35) { this.tries++; this.walk(); return true; }
      if (w.face && Math.abs(turn(w.yaw, yawTo(w.p, w.face))) > 0.03) return true;
      this.look(0);
      return true;
    }
    const [seconds, , up] = this.stops[this.i].look[this.part], yaw = w.yaw;
    this.t = Math.min(1, this.t + dt / seconds);
    const k = ease(this.t);
    w.yaw = this.from + this.by * k;
    w.pitch = this.pitch + (up * RAD - this.pitch) * k;
    this.spin = dt ? (w.yaw - yaw) / dt : 0;
    if (this.t < 1) return true;
    if (this.part + 1 < this.stops[this.i].look.length) this.look(this.part + 1);
    else { this.i++; this.tries = 0; this.walk(); }
    return true;
  }
}
