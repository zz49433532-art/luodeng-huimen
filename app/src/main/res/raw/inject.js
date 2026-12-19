/* Added by the Android app (not part of the web game): a 版本 row with 检查更新 in the
   shop's 设置 slip (the ? button) and on the start screen. Talks to window.LuodengApp. */
(function () {
  var A = window.LuodengApp;
  if (!A) return;
  var st = { state: '', version: 0, detail: '' };

  function info() { try { return JSON.parse(A.info()); } catch (e) { return {}; } }

  function label() {
    var i = info();
    var cur = '第 ' + (i.game || '?') + ' 版';
    switch (st.state) {
      case 'checking': return [cur + ' · 正在检查…', null];
      case 'downloading': return [cur + ' · 正在下载第 ' + st.version + ' 版 ' + (st.detail || 0) + '%', null];
      case 'ready': return [cur + ' · 第 ' + st.version + ' 版已下好', ['现在载入', function () { A.reload(); }]];
      case 'latest': return [cur + ' · 已经是最新版', ['再检查一次', function () { A.check(); }]];
      case 'apk': return [cur + ' · 安装包有新版，要重新下载安装一次', ['下载安装包', function () { A.openApk(st.detail); }]];
      case 'error': return [cur + ' · ' + (st.detail || '检查失败'), ['重试', function () { A.check(); }]];
      default:
        if (i.ready) return [cur + ' · 第 ' + i.ready + ' 版已下好', ['现在载入', function () { A.reload(); }]];
        return [cur + ' · 安装包 ' + (i.apkName || ''), ['检查更新', function () { A.check(); }]];
    }
  }

  function fill(row) {
    var l = label();
    var span = row.querySelector('.appupd-t'), btn = row.querySelector('button');
    span.textContent = l[0];
    if (l[1]) { btn.hidden = false; btn.textContent = l[1][0]; btn.onclick = l[1][1]; }
    else btn.hidden = true;
  }

  function makeRow(cls) {
    var row = document.createElement('div');
    row.className = cls;
    var b = document.createElement('b'); b.textContent = '版本';
    var span = document.createElement('span'); span.className = 'appupd-t';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sbtn';
    btn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    row.appendChild(b); row.appendChild(span); row.appendChild(btn);
    fill(row);
    return row;
  }

  function place() {
    // The ? slip in the shop: its first row holds the picture settings.
    var body = document.getElementById('popBody');
    var set = body && body.querySelector('.prev.set.top');
    if (set && !body.querySelector('.appupd')) {
      body.insertBefore(makeRow('prev set top appupd'), body.firstChild);
      var t = document.getElementById('popTitle');
      if (t && t.textContent === '怎么玩') t.textContent = '设置 · 怎么玩';
    }
    // The start screen.
    var box = document.querySelector('#startScreen .box');
    if (box && !box.querySelector('.appupd')) {
      var r = makeRow('appupd appupd-start');
      box.appendChild(r);
    }
  }

  function refresh() {
    var rows = document.querySelectorAll('.appupd');
    for (var k = 0; k < rows.length; k++) fill(rows[k]);
  }

  window.__luodengUpdate = function (state, version, detail) {
    st = { state: state, version: version, detail: detail };
    refresh();
  };

  var css = document.createElement('style');
  css.textContent = '.appupd .appupd-t{flex:1;min-width:8em}' +
    '.appupd-start{position:fixed;top:10px;right:12px;z-index:5;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;font-size:13px;color:#cfc8b3}' +
    '.appupd-start b{font-family:var(--brush);font-weight:400;font-size:16px;color:#f1dfae}.appupd-start .sbtn{font-size:12px;padding:3px 10px}' +
    '.appupd-start .appupd-t{flex:none;min-width:0}';
  document.head.appendChild(css);

  function start() {
    place();
    var q = 0;
    new MutationObserver(function () { if (!q) { q = 1; requestAnimationFrame(function () { q = 0; place(); }); } }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
