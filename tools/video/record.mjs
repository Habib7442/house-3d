// Records the walkthrough as a video, frame by frame, so it is smooth on any computer.
// Needs the dev server, Google Chrome and ffmpeg. Run: node tools/video/record.mjs <port> <out.mp4> [day,night] [width height]
// "preview" instead of a video name writes one small picture every 2 seconds into the folder given last.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { chrome } from '../chrome.mjs';

const [,, port, out, modes = 'day,night', W = 1920, H = 1080, dir] = process.argv, FPS = 30, preview = out === 'preview';
// Where to go, and how to look around there: [seconds, degrees to turn (positive = left), degrees up]
const TOUR = [
  ['living', 'Living room', [[1, 0, -4], [4.5, -58, -2]]], ['dining', 'Dining', [[0.8, 0, -8], [3, -26, -3]]],
  ['kitchen', 'Kitchen', [[0.6, 0, -6], [4, 62, -6]]], ['utility', 'Utility', [[2.5, 25, -4]]], ['bath-g', 'Bathroom', [[2.6, -12, -8]]],
  ['guest', 'Guest bedroom', [[0.6, 0, -6], [3.6, -34, -5]]],
  ['lounge', 'Family lounge', [[0.6, 0, -5], [4, 60, -3]]], ['master', 'Master bedroom', [[0.6, 0, -7], [3.6, 48, -4]]], ['master-bath', 'Dressing and bath', [[2.8, -16, -6]]],
  ['balcony', 'Balcony', [[0.6, 0, -4], [3.4, -62, -5]]], ['bed2', 'Bedroom 2', [[0.6, 0, -7], [3.2, -28, -5]]], ['bath2', 'Bathroom 2', [[2.8, -18, -9]]],
  ['terrace', 'Terrace', [[0.5, 0, -4], [4, -60, -2]]],
];

const PAGE = `(() => {
  // Our own clock: time moves only when a frame is asked for
  let now = 1000, queue = [], id = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (f) => (queue.push([++id, f]), id);
  window.cancelAnimationFrame = (i) => { queue = queue.filter((q) => q[0] !== i); };
  let plan = null, rate = 1, title = '', shown = 0, frames = 0, cv, g;
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  function* wait(s) { for (let i = 0; i < s * ${FPS}; i++) yield; }
  function* street(s, from, to) { const h = __house, c = h.camera, a = c.position.clone(); for (let i = 1; i <= s * ${FPS}; i++) { const k = ease(i / (s * ${FPS})), an = from + (to - from) * k; c.position.set(12 + (a.x - 12) * Math.cos(an) - (a.z + 12) * Math.sin(an) * 0.4, a.y + 1.5 * Math.sin(k * 3.14), a.z); yield; } }
  function* look(list) { const w = __house.walker; for (const [s, deg, up] of list) { const y = w.yaw, p = w.pitch, n = Math.round(s * ${FPS}); w.lookFree = true; w.turn = 0; w.face = null; for (let i = 1; i <= n; i++) { const k = ease(i / n); w.yaw = y + deg * k * Math.PI / 180; w.pitch = p + (up * Math.PI / 180 - p) * k; yield; } } }
  function* tour(list, mode) {
    const h = __house; caption(mode === 'night' ? 'Night' : 'Day');
    yield* street(3.5, 0, 0.12); yield* wait(0.3);
    rate = 0.8; h.enter('ground'); while (h.mode !== 'walk') yield; rate = 0.68; yield* wait(0.4);
    for (const [place, name, moves] of list) {
      h.visit(place); let n = 0; yield; while (h.walker.path || h.walker.face) { if (++n > 3000) throw new Error('stuck on the way to ' + place); if (h.walker.path && h.walker.path.total - h.walker.path.s < 5 && title !== name) caption(name); yield; }
      if (title !== name) caption(name);
      yield* look(moves); yield* wait(0.3);
    }
    h.leave(); while (h.mode !== 'street') yield; rate = 1; yield* wait(2);
  }
  function caption(t) { title = t; shown = 0; }
  window.__plan = (list, modes) => { plan = (function* () { for (const m of modes) { if (m === 'night' && __house.shade < 1) { __house.setNight(true); while (__house.shade < 1) yield; yield* wait(1.2); } (window.__marks ||= []).push([m, frames]); yield* tour(list, m); } })(); };
  // One frame. Returns false at the end, else a picture if wanted
  window.__step = (want) => {
    const h = __house; if (plan.next().done) return false;
    now += 1000 / ${FPS} * rate; shown += 1 / ${FPS}; frames++;
    h.controls.dispatchEvent({ type: 'start' }); // keeps the page drawing
    const q = queue; queue = []; for (const [, f] of q) f(now);
    if (!want) return 1;
    const s = h.renderer.domElement; if (!cv) { cv = document.createElement('canvas'); cv.width = ${W}; cv.height = ${H}; g = cv.getContext('2d', { alpha: false }); }
    g.drawImage(s, 0, 0, ${W}, ${H});
    const a = Math.min(1, shown / 0.5, (3.2 - shown) / 0.6);
    if (a > 0) { const u = ${H} / 1080; g.globalAlpha = a; g.font = '600 ' + 40 * u + 'px "Segoe UI", system-ui, sans-serif'; g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 14 * u; g.fillStyle = '#fff'; g.fillText(title, 64 * u, ${H} - 64 * u); g.shadowBlur = 0; g.globalAlpha = 1; }
    return cv.toDataURL('image/jpeg', 0.94);
  };
})();`;

const c = await chrome(+W, +H), p = await c.page('about:blank', false, +W, +H);
await p.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE });
await p.send('Page.navigate', { url: `http://localhost:${port}/` });
await p.until('!!window.__house'); await p.ev('(async()=>{await __house.rooms;return 1})()'); await new Promise((r) => setTimeout(r, 1500));
if (modes.includes('night')) await p.ev('(async()=>{await __house.setNight(true); __house.setNight(false)})()'); // files ready before the clock starts
await p.ev(`__plan(${JSON.stringify(TOUR)}, ${JSON.stringify(modes.split(','))}); 1`);
const ff = preview ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'faster', '-crf', '20', '-g', '60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now(); let n = 0;
for (;; n++) {
  const want = !preview || n % 60 === 0, r = await p.ev(`__step(${want})`);
  if (r === false) break;
  if (want) { const b = Buffer.from(r.split(',')[1], 'base64'); if (preview) fs.writeFileSync(path.join(dir, String(n / 60).padStart(4, '0') + '.jpg'), b); else if (!ff.stdin.write(b)) await new Promise((k) => ff.stdin.once('drain', k)); }
  if (n % 300 === 0) { console.log(`${(n / FPS).toFixed(0)} s of video after ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
}
if (ff) { ff.stdin.end(); await new Promise((k) => ff.on('close', k)); }
console.log('parts start at frame', JSON.stringify(await p.ev('__marks')));
console.log('frames', n, 'video', (n / FPS).toFixed(1), 's, took', ((Date.now() - t0) / 60000).toFixed(1), 'min', 'errors', c.log); await c.close(); process.exit();
