// node bench.js <chrome path> <repo dir> <out.json> [quick]
// Draws the same night with one part taken away at a time, to see which part costs; the game runs in a throwaway headless Chrome (GPU on) and measures frame times.
const { spawn, execFileSync } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const [,, CHROME, REPO, OUT, quick] = process.argv;
const S = [1707, 960, 1.5], VERS = ['ba67e68'];
const FREEZE = `update = () => {};`;
// every row but the first stops the game clock, so the same picture is drawn with one part taken away
const PARTS = [
  ['moving', ''], ['frozen', FREEZE],
  ['no darkness overlay', FREEZE + `{ const di = ctx.drawImage.bind(ctx); ctx.drawImage = (...a) => { if (a[0] !== dark) di(...a); }; }`],
  ['no light holes', FREEZE + `dctx.arc = () => {};`],
  ['no ground', FREEZE + `BG.ground = null; BG.tile = null;`],
  ['ground, no scaling', FREEZE + `{ const c = document.createElement('canvas'), n = Math.round(150 * RS); c.width = c.height = n; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(BG.ground, 0, 0, n, n); BG.ground = c; BG.pat = null; }`],
  ['no painted sprites', FREEZE + `drawPainted = () => {};`],
  ['no page text over canvas', FREEZE + `document.querySelectorAll('body *').forEach(e => { if (e !== cv && !e.contains(cv)) e.style.display = 'none'; });`],
  ['draw nothing', FREEZE + `render = () => {};`],
  ['back in the shop after a night', 'SHOP'], ['frozen again', FREEZE]];
const RUNS = PARTS.map(([n, x]) => ['free', 'ba67e68', S, 'night', n, x]);
const wait = ms => new Promise(r => setTimeout(r, ms));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ldbench-'));
const MIME = { html: 'text/html; charset=utf-8', webp: 'image/webp', mp3: 'audio/mpeg', mp4: 'video/mp4' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); r.end(b); }); });
async function chrome(mode, url, w, h, dpr) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ldprof-')), port = 9400 + Math.floor(Math.random() * 500);
  const a = ['--headless=new', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, `--window-size=${w},${h}`];
  if (os.platform() === 'linux') a.push('--no-sandbox'); if (mode === 'free') a.push('--disable-gpu-vsync', '--disable-frame-rate-limit'); a.push('about:blank');
  const pr = spawn(CHROME, a, { stdio: 'ignore' }); let info;
  for (let i = 0; i < 80 && !info; i++) { await wait(150); try { info = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch (e) {} }
  if (!info) throw new Error('chrome did not start');
  const ws = new WebSocket(info.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map(), logs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') logs.push(d.params.exceptionDetails.exception?.description?.slice(0, 200)); };
  const send = (method, params = {}) => new Promise(r => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval'); return r.result.result.value; };
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; i < 100; i++) { await wait(150); if (await ev(`typeof __t === 'function' && document.readyState === 'complete'`).catch(() => false)) break; }
  await wait(500);
  return { ev, T: c => ev('__t(' + JSON.stringify(c) + ')'), logs, close: async () => { await send('Browser.close').catch(() => {}); await wait(700); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} } };
}
const SETUP = {
  shop: `SAVE = freshSave(); SAVE.flags = { intro: true, horse: true, xiaoman: true }; SAVE.guide = 99; persist = () => {}; SAVE.day = 3; SAVE.zhouDay = 3; genCustomers(); SAVE.arrived = 3; enterShop(); 1`,
  night: `SAVE = freshSave(); SAVE.flags = { intro: true, horse: true, xiaoman: true, temple: true, bride: true }; SAVE.guide = 99; persist = () => {}; SAVE.day = 3; startNight(); G.t = 100; G.stage = 3; G.p.hp = G.p.maxhp = 1e6;
    { const ty = ['ghost', 'paper', 'jiang']; for (let i = 0; i < 45; i++) { const a = i * 2.4, d = 60 + i * 4; addEnemy(G, ty[i % 3], G.p.x + Math.cos(a) * d * 1.3, G.p.y + Math.sin(a) * d * .8); } }
    setInterval(() => { if (G.state === 'levelup' && G.picks.length) choose(0); const q = performance.now() / 1500; input.sx = Math.cos(q); input.sy = Math.sin(q); }, 50); 1` };
const PROBE = secs => `new Promise(res => { const a = []; const t0 = performance.now(); let d0 = draw, n = 0, js = 0; draw = function () { n++; const q = performance.now(); d0(); js += performance.now() - q; }; const f = t => { a.push(t); if (performance.now() - t0 < ${secs * 1000}) requestAnimationFrame(f); else { draw = d0; const d = a.slice(1).map((v, i) => v - a[i]).sort((x, y) => x - y), T = (a[a.length - 1] - a[0]) / 1000; res(JSON.stringify({ rafFps: +((a.length - 1) / T).toFixed(1), drawFps: +(n / T).toFixed(1), jsMs: +(js / n).toFixed(2), p50: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * .95)].toFixed(1), max: +d[d.length - 1].toFixed(1), canvas: cv.width + 'x' + cv.height, dpr: +DPR.toFixed(2), q: typeof QLVL === 'undefined' ? null : QLVL, enemies: G.enemies ? G.enemies.length : 0 })); } }; requestAnimationFrame(f); })`;
(async () => {
  for (const v of VERS) { const d = path.join(root, v); fs.mkdirSync(d); execFileSync('git', ['-C', REPO, 'archive', '--format=tar', '-o', path.join(d, 'g.tar'), v, 'game']); execFileSync('tar', ['-xf', 'g.tar'], { cwd: d }); }
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}/`;
  const rows = []; let gpu = null;
  for (const [mode, v, [w, h, dpr], sc, part, code] of RUNS) {
    let p; const row = { part };
    try {
      p = await chrome(mode, base + v + '/game/index.html#perf', w, h, dpr);
      if (!gpu) gpu = await p.ev(`(() => { const g = document.createElement('canvas').getContext('webgl'); if (!g) return 'no webgl'; const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); })()`);
      await p.ev(`document.querySelector('#startScreen')?.classList.add('hidden'); try { localStorage.setItem('luodeng-qlv', 'mid') } catch (e) {} 1`); await p.T(`typeof QUSER !== 'undefined' && (QUSER = true); typeof FCAP !== 'undefined' && (FCAP = 1e4); 1`);
      await p.T(SETUP[sc]); await wait(1500); if (code === 'SHOP') { await p.T(SETUP.shop); await wait(1000); } else if (code) await p.T(code + '; 1'); await wait(500); Object.assign(row, JSON.parse(await p.T(PROBE(2.5)))); if (p.logs.length) row.logs = p.logs.slice(0, 3);
    } catch (e) { row.err = String(e.message).slice(0, 200); }
    rows.push(row); console.log(JSON.stringify(row)); if (p) await p.close();
  }
  fs.writeFileSync(OUT, JSON.stringify({ gpu, cpu: os.cpus()[0].model, rows }, null, 1)); console.log('gpu', gpu);
  srv.close(); fs.rmSync(root, { recursive: true, force: true }); process.exit(0);
})();
