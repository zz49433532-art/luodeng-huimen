// node tools/dialog/test.js <browser exe> <game dir> [lines|flow] [pc,land,port]
// lines: plays every acted scene and every comic page at speed and measures each line: on the screen, nothing cut off, in the right font.
// flow:  plays the opening and the first sale with real taps and keys, as a player would. Google's fonts are blocked: this is how an offline phone sees it.
const { wait, serve, browser, VIEWS, DAY } = require('./lib.js'), path = require('path');
const [,, EXE, GAME, WHAT = 'lines,flow', ONLYV = 'pc,land,port'] = process.argv;
const PROBE = `window.__L = { n: 0, bad: [], seen: new Set(), sc: '' };
  const vis = (el, tag) => { const r = el.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(el); const q = t.getBoundingClientRect(), L = window.__L, txt = el.textContent.slice(0, 40); L.n++; L.seen.add(el.textContent);
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) L.bad.push([L.sc, tag, 'off screen', txt, [r.left, r.top, r.right, r.bottom].map(Math.round)]);
    if (q.left < r.left || q.right > r.right + 1 || q.top < r.top - 2 || q.bottom > r.bottom + 2) L.bad.push([L.sc, tag, 'words outside the ink', txt]); };
  { const b0 = bubble; bubble = function (a, h, o) { const e = b0(a, h, o); if (e.block) vis(e.el, 'line'); else if (!e.el.classList.contains('want')) setTimeout(() => { if (e.el.isConnected && a.x !== undefined) { const r = e.el.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) window.__L.bad.push([window.__L.sc, 'note', 'off screen', e.el.textContent.slice(0, 40)]); window.__L.n++; } }, 120); return e; }; }
  window.__drive = setInterval(() => { if (!CS.on) return; for (const e of CS.says.slice()) if (e.block) { revealAll(e); endSay(e); } if (CM.res) { const r = CM.res; CM.res = null; r(); } for (let i = 0; i < 6; i++) csUpdate(.05); }, 15);`;
const SCENES = ['zhou2', 'fell', 'soulq', 'zhou4', 'zhou6', 'horse', 'temple', 'kid', 'kid0', 'bride', 'brideend', ...[2, 3, 4, 5].flatMap(n => ['0', 'a', 'n', 'b', 'end'].map(p => 'c' + n + p)), 'c6m', 'c6mgh', 'c6gh'];
async function lines(B, S, v, out) {
  const p = await B.page(S.url + 'index.html#test', VIEWS[v], { offline: true }); await p.T(`${DAY} window.__day = day; window.__night = night; $('startScreen').classList.remove('on'); FILMSEEN = { f1: 1, f2: 1, f3: 1, f4: 1, f5: 1 }; ${PROBE} 1`);
  const START = { zhou2: `__day(2, {}); enterShop()`, fell: `__day(3, { horse: true }, { fell: 1, charm: 1, zhouSaid: 'horse' }); enterShop()`, soulq: `__day(2, { soul: true }); enterShop()`, zhou4: `__day(4, { horse: true, xiaoman: true }); enterShop()`, zhou6: `__day(6, { horse: true, xiaoman: true, temple: true, bride: true }); enterShop()`,
    horse: `__day(2, {}, { zhouDay: 2 }); genCustomers(); SAVE.arrived = 2; enterShop(); setTimeout(() => deliver(SAVE.cust.findIndex(c => c.story)), 100)`, temple: `__day(4, { horse: true, xiaoman: true }, { zhouDay: 4 }); genCustomers(); SAVE.arrived = 4; enterShop(); setTimeout(() => deliver(SAVE.cust.findIndex(c => c.story)), 100)`,
    kid: `__day(2, { horse: true }); __night(); G.npc = { x: G.p.x + 70, y: G.p.y - 12, gone: false }; xiaomanScene(G)`, kid0: `__day(2, {}); __night(); G.npc = { x: G.p.x + 70, y: G.p.y - 12, gone: false }; xiaomanScene(G)`, bride: `__day(3, { horse: true, xiaoman: true, temple: true }); __night(); G.bossDone = 1; brideIntro(G)`, brideend: `__day(3, { horse: true, xiaoman: true, temple: true }); __night(); brideEnd(G, G.p.x + 44, G.p.y - 8)` };
  const per = {};
  for (const sc of SCENES) {
    await p.T(`if (CS.on) skipScene(); 1`); await p.until('!CS.on', 8000).catch(() => {});
    const n0 = await p.T(`window.__L.sc = '${sc}'; window.__L.n`);
    await p.T(`(${START[sc] ? `() => { ${START[sc]} }` : `() => { __day(8, {}); chapTest('${sc}'); }`})(); 1`);
    let idle = 0; for (let i = 0; i < 90 && idle < (/^c\dn$/.test(sc) && i < 45 ? 99 : 8); i++) { await wait(100); idle = await p.T('CS.on') ? 0 : idle + 1; }
    per[sc] = await p.T('window.__L.n') - n0;
  }
  // every line of the story tables, whichever branch it sits in, and the longest things a customer can say
  await p.T(`window.__L.sc = 'tables'; __day(3, { horse: true, xiaoman: true }, { zhouDay: 3 }); if (CS.on) skipScene(); 1`); await wait(300);
  await p.T(`clearInterval(window.__drive); genCustomers(); SAVE.arrived = 3; enterShop(); const all = new Set(); for (const k in ZL) for (const [w, t] of ZL[k]) if (w.length === 1) all.add(t); for (const k in GOSSIP) for (const s in GOSSIP[k]) for (const [w, t] of GOSSIP[k][s] || []) all.add(t); for (const n in CHAPS) for (const c of [CHAPS[n].A, CHAPS[n].B]) for (const t of [...c.lines, ...c.again]) all.add(t); for (const k in HEARTS) for (const t of [...HEARTS[k].lines, ...HEARTS[k].again, ...HEARTS[k].done]) all.add(t);
    const z = custA.find(Boolean); for (const t of all) { const e = bubble(z, t, { block: true, name: '私塾先生' }); endSay(e); } window.__tables = all.size; 1`);
  // a customer speaks and 阿烬 answers before the line is gone (and the order tags are up): no words over other words
  await p.until('SCENE === "shop" && CAMY < 60');   // the shop's own view, not the last night's
  const over = JSON.parse(await p.T(`(() => { const bad = []; let n = 0; const ls = []; for (const c of SAVE.cust) for (const t of c.lines) ls.push(t); refreshWants();
    for (const a of custA.filter(Boolean)) for (const t of ls) { CS.says.filter(e => !e.block && !e.el.classList.contains('want')).forEach(endSay); note(a, t, 60); note(AJ, '这就给您备。', 60); CS.says.forEach(revealAll); CS.says.forEach(e => { e.w = 0; }); placeBubbles(); n++;
      const R = CS.says.filter(e => !e.block && e.el.isConnected).map(e => [e.el.textContent.slice(0, 20), e.el.getBoundingClientRect()]); 
      R.forEach(([x, r], i) => { if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push(['off screen', x, [r.left, r.top, r.right, r.bottom].map(Math.round)]); if (x.startsWith('阿烬') && r.top < $('shopBar').getBoundingClientRect().bottom) bad.push(['on the goods bar', x]); for (let j = 0; j < i; j++) { const q = R[j][1]; if (r.left < q.right - 1 && r.right > q.left + 1 && r.top < q.bottom - 1 && r.bottom > q.top + 1) bad.push(['over', x, R[j][0]]); } }); }
    return JSON.stringify({ n, nbad: bad.length, bad: bad.slice(0, 8), scene: SCENE, cut: CS.on, cam: [CAMX, CAMY].map(Math.round), sc: +SC.toFixed(2), aj: [AJ.x, AJ.y].map(Math.round), cust: custA.filter(Boolean).map(a => [a.x, a.y].map(Math.round)) }); })()`));
  // comic pages: each balloon inside its panel, none over another
  const comics = await p.T(`(async () => { const bad = []; let n = 0; const root = $('comic'); root.classList.add('on'); const w0 = csWait, n0 = comicNext; const real = comicOff; comicNext = async () => {}; csWait = async () => {}; 
    comicOff = () => {}; for (const k in COMIC) for (const pg of COMIC[k]) { await comic([pg]); for (const c of root.querySelectorAll('.cpanel')) { const P = c.getBoundingClientRect(), bs = [...c.querySelectorAll('.cbal')].map(b => { b.style.transition = 'none'; b.classList.add('on'); return b; }), R = bs.map(b => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight })); n += bs.length;
      R.forEach((r, i) => { if (r.x < 0 || r.y < 0 || r.x + r.w > c.clientWidth + 1 || r.y + r.h > c.clientHeight + 1) bad.push([k, 'outside its panel', bs[i].textContent]); if (bs[i].scrollWidth > bs[i].clientWidth + 1) bad.push([k, 'words cut', bs[i].textContent]); for (let j = 0; j < i; j++) { const q = R[j]; if (r.x < q.x + q.w - 2 && q.x < r.x + r.w - 2 && r.y < q.y + q.h - 2 && q.y < r.y + r.h - 2) bad.push([k, 'covers another', bs[i].textContent]); } }); } }
    csWait = w0; comicNext = n0; comicOff = real; comicOff(); return JSON.stringify({ n, bad }); })()`);
  const r = JSON.parse(await p.T(`JSON.stringify({ n: window.__L.n, kinds: window.__L.seen.size, tables: window.__tables, bad: window.__L.bad })`));
  out.push({ view: v, what: 'lines', measured: r.n, different: r.kinds, tables: r.tables, comic: JSON.parse(comics), together: over, silent: Object.keys(per).filter(k => !per[k]), bad: r.bad.slice(0, 12), nbad: r.bad.length, errors: p.errors });
  await p.close();
}
async function flow(B, S, v, out) {
  const p = await B.page(S.url + 'index.html#test', VIEWS[v], { offline: true, fresh: true }), V = VIEWS[v], log = [], fail = m => log.push('FAIL ' + m), mid = [V.w / 2, V.h * .3], strip = async () => JSON.parse(await p.ev(`JSON.stringify((e => { if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(document.querySelector('.bubble.line')))`));
  await p.tapOn('#startBtn'); await p.until('CS.on');
  let said = 0, first = 0, comicTaps = 0, onStrip = 0; const t0 = Date.now();
  while (await p.T('CS.on') && Date.now() - t0 < 70000) {
    const st = JSON.parse(await p.T(`JSON.stringify((e => e ? { id: e.el.textContent, typing: !!e.ch && e.shown < e.ch.length, t: e.t } : { comic: $('comic').classList.contains('on') && !!CM.res })(CS.says.find(s => s.block)))`));
    if (st.id) {
      if (st.t < .3) { await wait(120); continue; }
      const at = said % 2 ? await strip() || mid : mid; if (said % 2) onStrip++;            // every other line is tapped on the ink itself
      const press = () => v === 'pc' && said % 3 === 2 ? p.key('Space', ' ') : p.tap(...at);
      if (st.typing) { await press(); if (await p.T(`(e => !!e && e.el.textContent === ${JSON.stringify(st.id)} && e.shown < e.ch.length)(CS.says.find(s => s.block))`)) fail('first press did not finish the line: ' + st.id); first++; }
      await press(); if (await p.T(`!!CS.says.find(s => s.block && s.el.textContent === ${JSON.stringify(st.id)})`)) { await wait(150); if (await p.T(`!!CS.says.find(s => s.block && s.el.textContent === ${JSON.stringify(st.id)})`)) fail('second press did not move on: ' + st.id); }
      said++;
      if (said === 2) { const f = await p.send('DOM.getDocument', {}); }
    } else { if (st.comic) { await p.tap(...mid); comicTaps++; } await wait(80); }
  }
  if (await p.T('CS.on')) fail('opening did not end'); log.push(`opening: ${said} lines, ${first} finished early, ${onStrip} pressed on the ink, ${comicTaps} comic taps`);
  await p.until('SAVE.cust && SAVE.cust.length && SAVE.cust.every((c, i) => c.arrived) && !CS.on', 40000);
  // which font really drew the words
  await p.until(`CS.says.some(e => e.el.classList.contains('tut'))`, 12000);
  await p.send('DOM.enable'); await p.send('CSS.enable'); const doc = await p.send('DOM.getDocument', { depth: 0 }), nd = await p.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '.bubble.tut' }), pf = await p.send('CSS.getPlatformFontsForNode', { nodeId: nd.result.nodeId });
  const fonts = (pf.result?.fonts || []).map(f => f.familyName + ':' + f.glyphCount + (f.isCustomFont ? '' : '(system)')); log.push('fonts ' + fonts.join(' ')); if ((pf.result?.fonts || []).some(f => !f.isCustomFont)) fail('a system font was used');
  // the first sale, by tapping: a customer who lacks goods, over to the desk, make them, hand them over
  const cust = async () => JSON.parse(await p.T(`JSON.stringify((a => [(a.x - CAMX) * SC, (a.y - CAMY - 14) * SC])(custA[0]))`));
  await p.tap(...await cust()); await p.until(`POP && POP.kind === 'cust'`, 8000); await wait(400);
  let r = await p.tapOn('#popClose'); if (!r.hit) fail('close is covered'); await wait(200); if (await p.T('!!POP')) fail('close did not close'); log.push(`close ${Math.round(r.w)}x${Math.round(r.h)}`);
  await p.T(`for (const k in SAVE.cust[0].want) SAVE.goods[k] = 0; 1`); await p.tap(...await cust()); await p.until(`POP && POP.kind === 'cust'`, 8000); await wait(400);
  const box = JSON.parse(await p.ev(`JSON.stringify([...document.querySelectorAll('#pop,#pop .sbtn,#popClose')].map(e => { const r = e.getBoundingClientRect(); return [e.id || e.textContent, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }))`));
  for (const b of box) if (b[1] < -1 || b[2] < -1 || b[3] > V.w + 1 || b[4] > V.h + 1) fail('off screen ' + b); 
  r = await p.tapOn('#pop [data-act=goto]'); if (!r.hit) fail('goto is covered'); log.push(`answer ${Math.round(r.w)}x${Math.round(r.h)}`); await p.until(`POP && POP.kind === 'desk'`, 9000);
  if (await p.T(`$('pop').classList.contains('ask')`)) fail('desk slip took the ink look');
  await p.T(`for (const k in SAVE.cust[0].want) SAVE.goods[k] = SAVE.cust[0].want[k]; closePop(); refreshWants(); 1`); const money = await p.T('SAVE.money');
  await p.tap(...await cust()); await p.until(`POP && POP.kind === 'cust'`, 8000); await wait(400); r = await p.tapOn('#pop [data-act=deliver]'); if (!r.hit) fail('deliver is covered'); await wait(300);
  if (!await p.T('SAVE.cust[0].done') || await p.T('SAVE.money') <= money) fail('the order was not handed over');
  await wait(600); await p.T(`if (CS.on) skipScene(); 1`); await p.until('!CS.on', 8000);
  // the skip button ends a scene in one press
  await p.T(`runScene(async () => { await say(AJ, '第一句。'); await say(AJ, '第二句。'); }); 1`); await wait(400); r = await p.tapOn('#skipBtn'); if (!r.hit) fail('skip is covered'); await wait(300); if (await p.T('CS.on')) fail('skip did not end the scene'); log.push(`skip ${Math.round(r.w)}x${Math.round(r.h)}`);
  out.push({ view: v, what: 'flow', log, errors: p.errors }); await p.close();
}
(async () => {
  const S = await serve(path.resolve(GAME)), out = [], jobs = []; for (const v of ONLYV.split(',')) for (const w of WHAT.split(',')) jobs.push([w, v]);
  const worker = async () => { const B = await browser(EXE); for (let j; (j = jobs.shift());) try { await (j[0] === 'lines' ? lines : flow)(B, S, j[1], out); } catch (e) { out.push({ view: j[1], what: j[0], crash: String(e.message).slice(0, 400) }); } await B.close(); };
  await Promise.all([worker(), worker(), worker()]);
  let bad = S.missing.length; for (const o of out) { console.log(JSON.stringify(o)); if (o.crash || (o.errors && o.errors.length) || o.nbad || (o.comic && o.comic.bad.length) || (o.together && (o.together.nbad || !o.together.n)) || (o.log && o.log.some(l => /^FAIL/.test(l)))) bad++; }
  if (S.missing.length) console.log('missing files', S.missing); S.close(); console.log(bad ? 'PROBLEMS' : 'ALL GOOD'); process.exit(bad ? 1 : 0);
})();
