// Makes the link preview (night street view with the logo) and the phone icon from src/brand.js.
// Needs the dev server and Google Chrome. Run: node tools/brand/make-images.mjs <port>
import fs from 'node:fs'; import { chrome } from '../chrome.mjs'; import { brand } from '../../src/brand.js';
const W = 1200, H = 630, pub = (f) => new URL(`../../public${f}`, import.meta.url), c = await chrome(W, H), p = await c.page(`http://localhost:${process.argv[2] || 5173}/?mode=night`, false, W, H);
await p.until('!!window.__house'); await p.ev('(async()=>{await __house.rooms;return 1})()'); await new Promise((r) => setTimeout(r, 1500));
const save = (f, url) => fs.writeFileSync(pub(f), Buffer.from(url.split(',')[1], 'base64'));
const svg = fs.readFileSync(pub(brand.logo), 'utf8').replace('<svg ', '<svg width="464" height="560" ');
const [preview, icon] = await p.ev(`(async () => {
  const b = ${JSON.stringify(brand)}, h = __house, c = h.camera, pin = new Image(); pin.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(${JSON.stringify(svg)}))); await pin.decode();
  const make = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; }, ratio = pin.width / pin.height;
  h.controls.enabled = false; h.renderer.setPixelRatio(2); c.fov = 38; c.position.set(3, 6.5, 47); c.lookAt(8.5, 10.8, -8); c.updateProjectionMatrix(); c.updateMatrixWorld(); h.night.follow(c); h.renderer.render(h.scene, c);
  const [cv, g] = make(${W}, ${H}); g.imageSmoothingQuality = 'high'; g.drawImage(h.renderer.domElement, 0, 0, ${W}, ${H});
  const s = g.createLinearGradient(0, ${H} - 230, 0, ${H}); s.addColorStop(0, b.colors.navy + '00'); s.addColorStop(0.75, b.colors.navy + 'e6'); s.addColorStop(1, b.colors.navy); g.fillStyle = s; g.fillRect(0, ${H} - 230, ${W}, 230);
  g.drawImage(pin, 56, ${H} - 148, 104 * ratio, 104); g.fillStyle = '#fff'; g.font = '700 54px "Segoe UI", system-ui, sans-serif'; g.fillText(b.name, 164, ${H} - 92); g.font = '400 29px "Segoe UI", system-ui, sans-serif'; g.fillStyle = '#ffffffd9'; g.fillText(b.title, 166, ${H} - 50);
  const [ic, k] = make(180, 180); k.fillStyle = b.colors.navy; k.fillRect(0, 0, 180, 180); k.drawImage(pin, 90 - 62 * ratio, 28, 124 * ratio, 124);
  return [cv.toDataURL('image/jpeg', 0.88), ic.toDataURL('image/png')];
})()`);
save(brand.preview, preview); save(brand.phoneIcon, icon); console.log('made', brand.preview, brand.phoneIcon, 'errors', c.log); await c.close(); process.exit();
