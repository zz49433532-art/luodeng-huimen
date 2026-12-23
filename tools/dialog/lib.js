// Shared by the dialogue checks: a small file server for game/ and a throwaway headless browser driven over the DevTools protocol.
// Nothing to install: Node 22+ and any Chromium-family browser. The browser gets its own temporary profile and only that one is closed.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const wait = ms => new Promise(r => setTimeout(r, ms));
const MIME = { html: 'text/html; charset=utf-8', webp: 'image/webp', mp3: 'audio/mpeg', mp4: 'video/mp4', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const VIEWS = {
  pc: { w: 1920, h: 1080, dpr: 1, touch: false },          // 电脑
  land: { w: 844, h: 390, dpr: 2, touch: true },           // 手机横屏
  port: { w: 390, h: 844, dpr: 2, touch: true }            // 手机竖屏
};
function serve(root) {
  const missing = [];
  const srv = http.createServer((q, r) => {
    const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (e, b) => { if (e) { if (!/favicon/.test(q.url)) missing.push(q.url); r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); r.end(b); });
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}/`, missing, close: () => srv.close() })));
}
async function browser(exe, extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ld-dialog-'));
  const pr = spawn(exe, ['--headless=new', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', '--user-data-dir=' + dir, ...extra, 'about:blank'], { stdio: 'ignore' });
  let port = 0; for (let i = 0; i < 100 && !port; i++) { await wait(100); try { port = +fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) {} }
  if (!port) { pr.kill(); throw new Error('browser did not start'); }
  const base = `http://127.0.0.1:${port}`;
  async function page(url, view, o = {}) {
    const info = await (await fetch(base + '/json/new?about:blank', { method: 'PUT' })).json();
    const ws = new WebSocket(info.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(), errors = [];
    ws.onmessage = m => {
      const d = JSON.parse(m.data);
      if (d.id) { const f = pend.get(d.id); pend.delete(d.id); if (f) f(d); }
      else if (d.method === 'Runtime.exceptionThrown') errors.push(String(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300));
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value || a.description).join(' ').slice(0, 300));
    };
    const send = (method, params = {}) => new Promise((r, j) => { const n = ++id, t = setTimeout(() => { pend.delete(n); j(new Error('no answer to ' + method)); }, 40000); pend.set(n, d => { clearTimeout(t); r(d); }); ws.send(JSON.stringify({ id: n, method, params })); });
    const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.error || r.result.exceptionDetails) throw new Error(r.error?.message || r.result.exceptionDetails.exception?.description || 'eval'); return r.result.result.value; };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
    if (o.offline) await send('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'] });
    await send('Emulation.setDeviceMetricsOverride', { width: view.w, height: view.h, deviceScaleFactor: view.dpr, mobile: view.touch });
    if (view.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (o.fresh) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'localStorage.clear()' });   // a page before this one may have left a save
    await send('Page.navigate', { url });
    for (let i = 0; i < 150; i++) { await wait(100); if (await ev(`typeof __t === 'function' && document.readyState === 'complete'`).catch(() => false)) break; }
    await ev('document.fonts.ready.then(() => 1)');
    const T = c => ev('__t(' + JSON.stringify(c) + ')');
    const until = async (c, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await T(c)) return true; await wait(40); } throw new Error('timeout: ' + c.slice(0, 120)); };
    const tap = async (x, y) => {
      if (view.touch) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); }
    };
    const tapOn = async sel => { const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); return { x, y, w: b.width, h: b.height, hit: !!t && (t === e || e.contains(t)) }; })()`); if (!r) throw new Error('no ' + sel); await tap(r.x, r.y); return r; };
    const key = async (code, k) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k || code }); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k || code }); };
    const shot = async (file, clip) => { const r = await send('Page.captureScreenshot', Object.assign({ format: 'png' }, clip ? { clip: Object.assign({ scale: 1 }, clip) } : {})); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
    return { send, ev, T, until, tap, tapOn, key, shot, errors, view, close: async () => { await send('Page.close').catch(() => {}); ws.close(); } };
  }
  return { page, close: async () => {   // ends this browser and its helpers, by process id, then removes its profile
    const gone = new Promise(r => pr.once('exit', r)); if (pr.exitCode === null) { if (os.platform() === 'win32') spawn('taskkill', ['/PID', String(pr.pid), '/T', '/F'], { stdio: 'ignore' }); else pr.kill(); await Promise.race([gone, wait(5000)]); }
    for (let i = 0; i < 10; i++) { await wait(200); try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch (e) {} }
  } };
}
// a day of the story, as the game's own #cut tests set it up; persist is stubbed so nothing is saved
const DAY = `const day = (d, flags, extra) => { CS.auto = false; SAVE = freshSave(); persist = () => {}; SAVE.guide = 99; SAVE.day = d; SAVE.flags = Object.assign({ intro: true }, flags); SAVE.mats = { zhu: 9, zhi: 9, hui: 9 }; SAVE.goods = Object.assign(freshSave().goods, { yb: 4, xz: 4, dl: 4, ma: 1 }); Object.assign(SAVE, extra); };
  const night = () => { startNight(); G.t = 40; G.stage = 1; G.p.hp = G.p.maxhp = 1e6; for (let i = 0; i < 14; i++) spawnOne(G); };`;
module.exports = { wait, serve, browser, VIEWS, DAY };
