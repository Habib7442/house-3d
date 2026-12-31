// Records the automatic tour as a video, frame by frame, so it is smooth on any computer.
// Needs the dev server, Google Chrome and ffmpeg. Run: node tools/video/record.mjs <port> <out.mp4> <day|night> [width height]
// The day part ends by turning to night in the street and the night part starts there, so the two can be recorded
// side by side and joined: ffmpeg -f concat -i list.txt -c copy both.mp4. The night part closes with the logo.
// "preview" instead of a video name writes one small picture every 2 seconds into the folder given last.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { chrome } from '../chrome.mjs'; import { brand } from '../../src/brand.js';

const [,, port, out, mode = 'day', W = 1920, H = 1080, dir] = process.argv, FPS = 30, preview = out === 'preview';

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
  function* tour(mode) {
    const h = __house; caption(mode === 'night' ? 'Night' : 'Day');
    yield* street(3.5, 0, 0.12); yield* wait(0.3);
    h.playTour(); let n = 0;
    while (h.touring) {
      if (++n > 30 * 400) throw new Error('the tour does not end');
      const s = h.tour.stops[h.tour.i], p = h.walker.path;
      if (h.mode === 'walk' && s && title !== s.name && (!p || p.total - p.s < 5)) caption(s.name);
      yield;
    }
    yield* wait(1.2);
  }
  function caption(t) { title = t; shown = 0; }
  const pin = new Image(); let card = 0, closing = false;
  window.__plan = async (mode) => {
    pin.src = 'data:image/svg+xml;base64,' + btoa((await (await fetch(${JSON.stringify(brand.logo)})).text()).replace('<svg ', '<svg width="464" height="560" ')); await pin.decode();
    plan = (function* () {
      yield* tour(mode);
      if (mode === 'day') { __house.setNight(true); while (__house.shade < 1) yield; yield* wait(0.5); }
      else { closing = true; yield* wait(4.5); }
    })();
  };
  const NAME = ${JSON.stringify(brand.name)}, SITE = ${JSON.stringify(brand.link.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}, NAVY = ${JSON.stringify(brand.colors.navy)}, FONT = 'px "Segoe UI", system-ui, sans-serif';
  function logo() {
    const u = ${H} / 1080, x = 40 * u, y = 36 * u, h = 68 * u; g.font = '700 ' + 27 * u + FONT;
    const w = g.measureText(NAME).width + 88 * u;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
    g.drawImage(pin, x + 19 * u, y + 12 * u, 44 * u * 116 / 140, 44 * u);
    g.fillStyle = NAVY; g.textBaseline = 'middle'; g.fillText(NAME, x + 65 * u, y + h / 2 + u); g.textBaseline = 'alphabetic';
    if (!closing) return;
    card = Math.min(1, card + 1 / (${FPS} * 0.8)); g.globalAlpha = ease(card);
    const cx = ${W} / 2, cy = ${H} / 2; g.fillStyle = NAVY; g.fillRect(0, 0, ${W}, ${H});
    g.drawImage(pin, cx - 100 * u, cy - 260 * u, 200 * u, 200 * u * 140 / 116);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 ' + 76 * u + FONT; g.fillText(NAME, cx, cy + 90 * u);
    g.font = '400 ' + 36 * u + FONT; g.fillStyle = '#c9d2e3'; g.fillText(SITE, cx, cy + 156 * u); g.textAlign = 'left'; g.globalAlpha = 1;
  }
  function tick() { now += 1000 / ${FPS} * rate; __house.controls.dispatchEvent({ type: 'start' }); const q = queue; queue = []; for (const [, f] of q) f(now); } // the event keeps the page drawing
  window.__tick = () => { tick(); return 1; };
  // One frame. Returns false at the end, else a picture if wanted
  window.__step = (want) => {
    const h = __house; if (plan.next().done) return false;
    tick(); shown += 1 / ${FPS}; frames++;
    if (!want) return 1;
    const s = h.renderer.domElement; if (!cv) { cv = document.createElement('canvas'); cv.width = ${W}; cv.height = ${H}; g = cv.getContext('2d', { alpha: false }); }
    g.drawImage(s, 0, 0, ${W}, ${H});
    const a = Math.min(1, shown / 0.5, (3.2 - shown) / 0.6);
    if (a > 0) {
      const u = ${H} / 1080; g.globalAlpha = a; g.font = '600 ' + 38 * u + FONT;
      g.fillStyle = 'rgba(38,35,31,.85)'; g.beginPath(); g.roundRect(40 * u, ${H} - 112 * u, g.measureText(title).width + 52 * u, 72 * u, 12 * u); g.fill();
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(title, 66 * u, ${H} - 75 * u); g.textBaseline = 'alphabetic'; g.globalAlpha = 1;
    }
    logo();
    return cv.toDataURL('image/jpeg', 0.94);
  };
})();`;

const c = await chrome(+W, +H), p = await c.page('about:blank', false, +W, +H);
await p.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE });
await p.send('Page.navigate', { url: `http://localhost:${port}/` });
await p.until('!!window.__house'); await p.ev('(async()=>{await __house.rooms;return 1})()'); await new Promise((r) => setTimeout(r, 1500));
// Night files ready before the clock starts. The night part starts dark.
await p.ev('(async()=>{await __house.setNight(true)})()');
if (mode === 'night') await p.ev('while (__house.shade < 1) __tick(); 1'); else await p.ev('__house.setNight(false); __tick(); 1');
await p.ev(`__plan(${JSON.stringify(mode)})`);
const ff = preview ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'faster', '-crf', '20', '-g', '60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now(); let n = 0;
for (;; n++) {
  const want = !preview || n % 60 === 0, r = await p.ev(`__step(${want})`);
  if (r === false) break;
  if (want) { const b = Buffer.from(r.split(',')[1], 'base64'); if (preview) fs.writeFileSync(path.join(dir, String(n / 60).padStart(4, '0') + '.jpg'), b); else if (!ff.stdin.write(b)) await new Promise((k) => ff.stdin.once('drain', k)); }
  if (n % 300 === 0) { console.log(`${(n / FPS).toFixed(0)} s of video after ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
}
if (ff) { ff.stdin.end(); await new Promise((k) => ff.on('close', k)); }
console.log('frames', n, 'video', (n / FPS).toFixed(1), 's, took', ((Date.now() - t0) / 60000).toFixed(1), 'min', 'errors', c.log); await c.close(); process.exit();
