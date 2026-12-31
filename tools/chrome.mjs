import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export async function chrome(w = 1280, h = 720, args = []) {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-')), c = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--use-angle=d3d11', '--ignore-gpu-blocklist', `--window-size=${w},${h}`, ...args, 'about:blank'], { stdio: 'ignore' });
  let port; for (let i = 0; i < 100 && !port; i++) { await new Promise((r) => setTimeout(r, 150)); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
  const log = [];
  async function page(url, mobile = false, W = w, H = h) {
    const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let n = 0; const wait = new Map(); const bytes = {};
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') log.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) log.push(m.params.args.map((a) => a.value).join(' ').slice(0, 300)); else if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) log.push(m.params.response.status + ' ' + m.params.response.url); };
    const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    for (const d of ['Runtime', 'Page', 'Network']) await send(d + '.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: mobile ? 2 : 1, mobile }); if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.navigate', { url });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval'); return r.result.result.value; };
    const until = async (x) => { for (let i = 0; i < 200; i++) { try { if (await ev(x)) return; } catch {} await new Promise((r) => setTimeout(r, 150)); } throw new Error('timeout ' + x); };
    return { ev, until, send, shot: async (f) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); } };
  }
  return { page, log, close: async () => { c.kill(); await new Promise((r) => setTimeout(r, 800)); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} } };
}
