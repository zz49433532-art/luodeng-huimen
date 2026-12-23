// node tools/dialog/shots.js <browser exe> <game dir> <out dir> [prefix] [name,name] [view,view]
// Pictures of every place where someone speaks, on a PC screen and on a phone held both ways.
const { wait, serve, browser, VIEWS, DAY } = require('./lib.js'), path = require('path');
const [,, EXE, GAME, OUT, PRE = '', ONLY, ONLYV] = process.argv;
// plays a scene until the wanted line is up, then shows all of it
const upTo = (p, t) => p.until(`(() => { const e = CS.says.find(s => s.block); if (!e) { if (CM.res) { const r = CM.res; CM.res = null; r(); } return false; } if (e.el.textContent.includes(${JSON.stringify(t)})) { revealAll(e); return true; } endSay(e); return false; })()`, 25000);
const shop3 = `${DAY} day(3, { horse: true, xiaoman: true }, { zhouDay: 3, money: 86 }); SAVE.cust = [ { who: '李嫂', sp: 'li', want: { yb: 2 }, pay: 14, lines: ['阿烬，给我两份元宝。小满他爹的忌日也近了。'], reply: ['好。'], thanks: ['多谢。'], done: false, arrived: true }, { who: '私塾先生', sp: 'shu', want: { zr: 1, xz: 2 }, pay: 40, lines: ['劳烦扎一个纸人。先父生前最怕冷清，一个人待不住。'], reply: ['好。'], thanks: ['多谢。'], done: false, arrived: true } ]; SAVE.arrived = 3; enterShop();`;
const SHOTS = {
  '01_说话_短': async p => { await p.T(`${DAY} day(2, {}); enterShop();`); await upTo(p, '昨夜河边有孩子在哭'); },
  '02_说话_长': async p => { await p.T(`${DAY} day(8, {}); chapTest('c5_0'.replace('_', '')); 1`); await upTo(p, '她是外乡人'); },
  '03_说话_带数值': async p => { await p.T(`${DAY} day(3, { horse: true }, { fell: 1, charm: 1, zhouSaid: 'horse' }); enterShop();`); await upTo(p, '鬼挠你也轻些'); },
  '04_客人单子': async p => { await p.T(shop3 + ' 1'); await wait(500); await p.T(`openPop('cust', 0); 1`); },
  '05_客人单子_缺货': async p => { await p.T(shop3 + ' 1'); await wait(500); await p.T(`openPop('cust', 1); 1`); },
  '06_头顶小话': async p => { await p.T(shop3 + ' 1'); await wait(500); await p.T(`note(custA[1], SAVE.cust[1].lines[0], 60); note(AJ, '这就给您备。', 60); CS.says.forEach(revealAll); 1`); },
  '07_教学': async p => { await p.T(`${DAY} day(1, {}, { guide: 0, zhouDay: 1 }); genCustomers(); SAVE.arrived = 1; enterShop(); 1`); await p.until(`(() => { const e = CS.says.find(s => s.el.classList.contains('tut')); if (e) revealAll(e); return !!e; })()`); },
  '08_夜里小话': async p => { await p.T(`${DAY} day(3, { horse: true, xiaoman: true }); night(); G.soul = null; 1`); await wait(2600); await p.T(`note(G.p, '灯油不多了……撑不住就往牌坊走。', 60); CS.says.forEach(revealAll); 1`); },
  '09_夜里对话': async p => { await p.T(`${DAY} day(3, { horse: true, xiaoman: true, temple: true }); night(); G.bossDone = 1; brideIntro(G); 1`); await upTo(p, '他在哪'); },
  '10_旁白字幕': async p => { await p.T(`${DAY} day(2, {}); enterShop(); skipScene(); 1`); await wait(300); await p.T(`runScene(async () => { fade(.55, .1); await caption('七月初一 · 子夜', 60); }); 1`); await wait(700); },
  '11_分镜气泡': async p => { await p.T(`${DAY} day(3, { horse: true }); enterShop(); skipScene(); 1`); await wait(400); await p.T(`runScene(() => comic([COMIC.end4[1]])); 1`); for (let i = 0; i < 6; i++) { await wait(900); if (await p.T(`document.querySelectorAll('.cbal').length === document.querySelectorAll('.cbal.on').length`)) break; await p.T('comicAdvance(); comicAdvance(); 1'); } await p.T(`document.querySelectorAll('.cbal').forEach(b => b.classList.add('all')); 1`); await wait(700); },
  '12_分镜气泡_红': async p => { await p.T(`${DAY} day(3, { horse: true }); enterShop(); skipScene(); 1`); await wait(400); await p.T(`runScene(() => comic([COMIC.end3[0]])); 1`); for (let i = 0; i < 9; i++) { await wait(900); if (await p.T(`document.querySelectorAll('.cbal').length === document.querySelectorAll('.cbal.on').length`)) break; await p.T('comicAdvance(); comicAdvance(); 1'); } await p.T(`document.querySelectorAll('.cbal').forEach(b => b.classList.add('all')); 1`); await wait(700); }
};
(async () => {
  const S = await serve(path.resolve(GAME)), jobs = [];
  for (const n in SHOTS) if (!ONLY || ONLY.split(',').some(o => n.startsWith(o))) for (const v in VIEWS) if (!ONLYV || ONLYV.split(',').includes(v)) jobs.push([n, v]);
  let bad = 0;
  // one page at a time in each browser: several at once starved each other until it hung
  const worker = async () => {
    const B = await browser(EXE);
    for (let j; (j = jobs.shift());) {
      const [n, v] = j; let p;
      try { p = await B.page(S.url + 'index.html#test', VIEWS[v]); await p.T(`$('startScreen').classList.remove('on'); 1`); await SHOTS[n](p); await wait(450); await p.shot(path.join(OUT, `${PRE}${n}_${v}.png`)); if (p.errors.length) { bad++; console.log(n, v, 'ERRORS', p.errors.slice(0, 3)); } }
      catch (e) { bad++; console.log(n, v, String(e.message).slice(0, 300)); }
      if (p) await p.close();
    }
    await B.close();
  };
  await Promise.all([worker(), worker()]);
  if (S.missing.length) { bad++; console.log('missing files', [...new Set(S.missing)]); }
  S.close(); console.log(bad ? bad + ' problems' : 'ok'); process.exit(bad ? 1 : 0);
})();
