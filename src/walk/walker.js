// Moves the person: by keys, or along a route. No browser code here, so it can be tested in Node.
import { EYE } from './world.js';

const turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// yaw 0 looks to the back of the house, positive turns left
export const yawTo = (a, b) => Math.atan2(-(b.x - a.x), b.y - a.y);

export class Walker {
  constructor(world) {
    this.world = world;
    this.p = { x: 0, y: 0, z: 0 };
    this.yaw = 0; this.pitch = 0; this.eye = EYE; this.v = { x: 0, y: 0 }; this.turn = 0;
    this.path = null; this.face = null; this.calm = false;
  }

  place(x, y, z, yaw, pitch = 0) {
    Object.assign(this.p, { x, y, z });
    this.yaw = yaw; this.pitch = pitch; this.eye = z + EYE; this.v = { x: 0, y: 0 }; this.turn = 0; this.stop();
  }

  stop() { this.path = null; this.face = null; this.calm = false; }

  // to: { x, y, z }. face: point to look at on arrival. Long routes go a little faster.
  // calm: the slow, gentle walk of the tour.
  go(to, face, hurry, calm = false) {
    const pts = this.world.route(this.p, to);
    if (!pts) return false;
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = len.at(-1);
    this.path = { pts, len, total, s: 0, stuck: 0, time: 0, speed: calm ? Math.max(4, Math.min(5.8, total / 9)) : hurry ? Math.max(5.5, Math.min(9, total / 7)) : 5.5 };
    this.calm = calm;
    this.face = face || null; this.lookFree = false;
    return true;
  }

  at(s) {
    const { pts, len, total } = this.path;
    if (s >= total) return pts.at(-1);
    let i = 1; while (len[i] < s) i++;
    const t = (s - len[i - 1]) / (len[i] - len[i - 1] || 1), a = pts[i - 1], b = pts[i];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }

  // Points up to 9 ft ahead, so doors can open in time
  ahead() {
    if (!this.path) return [];
    const out = [];
    for (let d = 0; d <= 9; d += 1) if (this.path.s + d <= this.path.total) out.push(this.at(this.path.s + d));
    return out;
  }

  // keys: { forward, side, turn, fast }. Returns true while anything is still moving.
  update(dt, keys = {}) {
    const p = this.p, x0 = p.x, y0 = p.y;
    let wx = 0, wy = 0, wantTurn = keys.turn || 0;
    if (keys.forward || keys.side) {
      this.stop();
      const l = Math.hypot(keys.forward, keys.side), s = keys.fast ? 9 : 5.5, f = keys.forward / l, r = keys.side / l;
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      wx = (-sin * f + cos * r) * s; wy = (cos * f + sin * r) * s;
    } else if (this.path) {
      const q = this.path, left = q.total - q.s, aim = this.at(q.s + 0.8), d = Math.hypot(aim.x - p.x, aim.y - p.y);
      q.time += dt;
      const s = Math.min(q.speed, 1 + left * (this.calm ? 1.5 : 2.2), this.calm ? 0.6 + q.time * 3.5 : 99);
      if (d > 0.02) { wx = (aim.x - p.x) / d * s; wy = (aim.y - p.y) / d * s; }
    }
    const k = 1 - Math.exp(-dt * 9), swing = this.calm ? 0.95 : 1.9, pull = this.calm ? 2.2 : 2.6;
    this.v.x += (wx - this.v.x) * k; this.v.y += (wy - this.v.y) * k;
    if (Math.hypot(this.v.x, this.v.y) < 0.03 && !wx && !wy) this.v.x = this.v.y = 0;
    if (this.v.x || this.v.y) this.world.move(p, this.v.x * dt, this.v.y * dt);
    const went = Math.hypot(p.x - x0, p.y - y0);

    if (this.path) {
      const q = this.path;
      // Advance along the route only as far as the person really got
      for (let n = 0; n < 20 && q.s < q.total; n++) {
        const a = this.at(q.s), b = this.at(Math.min(q.total, q.s + 0.05));
        if (Math.hypot(b.x - p.x, b.y - p.y) > Math.hypot(a.x - p.x, a.y - p.y) + 1e-9) break;
        q.s = Math.min(q.total, q.s + 0.05);
      }
      q.stuck = went < 0.2 * dt ? q.stuck + dt : 0;
      const end = q.pts.at(-1), rest = Math.hypot(end.x - p.x, end.y - p.y) + (Math.abs((end.z ?? p.z) - p.z) > 1 ? 99 : 0); // straight above or below is not there yet
      if (rest < 0.12 || q.stuck > 2.5) { this.arrived = rest < 0.3; this.path = null; }
      else if (!this.lookFree) {
        // Look a few feet ahead, and settle on the view near the end
        const far = this.at(q.s + 3.2), near = this.face && q.total - q.s < 2.5;
        const to = near ? this.face : far;
        if (near || Math.hypot(to.x - p.x, to.y - p.y) > 0.8) wantTurn += Math.max(-swing, Math.min(swing, turnTo(this.yaw, yawTo(p, to)) * pull));
      }
    }
    if (!this.path && this.face && !this.lookFree) {
      const d = turnTo(this.yaw, yawTo(p, this.face));
      if (Math.abs(d) < 0.01) this.face = null; else wantTurn += Math.max(-swing, Math.min(swing, d * pull));
    }
    this.turn += (wantTurn - this.turn) * (1 - Math.exp(-dt * (this.calm ? 5 : 8)));
    if (Math.abs(this.turn) < 0.002 && !wantTurn) this.turn = 0;
    this.yaw += this.turn * dt;
    if ((this.path || this.face) && !this.lookFree) this.pitch += (-0.04 - this.pitch) * (1 - Math.exp(-dt * 2));

    const goal = p.z + EYE;
    this.eye += (goal - this.eye) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - this.eye) < 0.002) this.eye = goal;
    return !!(this.path || this.face || this.v.x || this.v.y || this.turn || this.eye !== goal);
  }
}
