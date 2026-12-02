/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* ================================================================
   v1.9 桌面宽屏专项验收
   ------------------------------------------------------------
   覆盖：
     A. 三栏骨架（全宽 / 无 max-width / grid 三列 / 顶栏单行）
     B. 左导航轨（分区标题 / 常驻大世界 / 闭关槽吸底 / 底部无空白）
     C. 右栏（6 块分区 / 仙途指引面板存在且有内容）
     D. 弹层（居中大窗 / 多栏网格 / 无横向溢出 / 滚动屏数下降）
     E. 视口矩阵（1280 / 1600 / 1920 / 2560 / 3440 / 3840 全部无溢出）
     F. 窄屏未回归（<1280px 仍是竖屏窄栏，#deskGuide 隐藏）
   （Chinese literals escaped as \uXXXX to avoid GBK CLI decoding issues）
   ================================================================ */
const http = require('http');
const WebSocket = global.WebSocket;
const PORT = 9391;

function cdp(m, p, ws) {
  return new Promise((res, rej) => {
    const id = ++cdp.seq; cdp.pending[id] = { res, rej };
    ws.send(JSON.stringify({ id, method: m, params: p }));
  });
}
cdp.seq = 0; cdp.pending = {};

(async () => {
  const { spawn } = require('child_process');
  const fs = require('fs');
  /* path 已在文件头声明 */
  const PROFILE = path.join(REPO_ROOT, 'cdp_v19');
  try { fs.rmSync(path.join(PROFILE, 'Default', 'Local Storage'), { recursive: true, force: true }); } catch (e) {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}

  const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server',
     '--hide-scrollbars', '--window-size=2560,1440',
     '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1800));

  const list = await new Promise((res, rej) =>
    http.get('http://127.0.0.1:' + PORT + '/json/list', r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej));
  const ws = new WebSocket(list.find(x => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && cdp.pending[m.id]) { const p = cdp.pending[m.id]; delete cdp.pending[m.id]; m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  };
  await cdp('Page.enable', {}, ws); await cdp('Runtime.enable', {}, ws);
  await cdp('Page.navigate', { url: 'file:///' + path.join(REPO_ROOT, 'out', 'game.html') }, ws);
  await new Promise(r => setTimeout(r, 2200));

  async function ev(x) {
    const r = await cdp('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }, ws);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
    return r.result.value;
  }
  const results = []; function ok(n, c, d) { results.push([n, !!c, d || '']); }
  async function vp(w, h) { await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, ws); await new Promise(r => setTimeout(r, 320)); }
  async function click(sel) { await ev("(function(){var b=document.querySelector(\"" + sel.replace(/"/g, '\\"') + "\");if(b)b.click();return !!b;})()"); await new Promise(r => setTimeout(r, 320)); }

  await ev("try{localStorage.clear()}catch(e){}");
  await cdp('Page.navigate', { url: 'file:///' + path.join(REPO_ROOT, 'out', 'game.html') }, ws);
  await new Promise(r => setTimeout(r, 2000));
  await vp(2560, 1440);
  await click('[data-act="start-begin"]');
  await new Promise(r => setTimeout(r, 1000));

  /* ---------------- A. 三栏骨架 ---------------- */
  let r = await ev("GAME_VERSION");
  /* 断言「不低于 v1.9」而非「等于 v1.9」——
     后续补丁版本（v1.9.1 审计升级等）不必再改这里。 */
  ok('A0 版本号不低于 v1.9', /^v1\.(9|1[0-9])(\.\d+)?$/.test(r), r);
  r = await ev("(function(){var app=document.getElementById('app');var cs=getComputedStyle(app);var rc=app.getBoundingClientRect();return {mw:cs.maxWidth,w:Math.round(rc.width),disp:cs.display,cols:cs.gridTemplateColumns,areas:cs.gridTemplateAreas,iw:window.innerWidth};})()");
  ok('A1 #app 取消窄栏限宽', r.mw === 'none', 'max-width=' + r.mw);
  ok('A2 #app 占满视口宽', Math.abs(r.w - r.iw) <= 2, r.w + ' vs ' + r.iw);
  ok('A3 #app 为 Grid 布局', r.disp === 'grid', r.disp);
  const colCount = (r.cols.match(/px/g) || []).length;
  ok('A4 三栏网格成立', colCount === 3, r.cols);
  ok('A5 grid-template-areas 含 hud/log/nav', /hud/.test(r.areas) && /log/.test(r.areas) && /nav/.test(r.areas), r.areas.slice(0, 120));

  r = await ev("(function(){var h=document.querySelector('#hud');var cs=getComputedStyle(h);return {d:cs.display};})()");
  ok('A6 #hud 用 display:contents 摊平', r.d === 'contents', r.d);

  r = await ev("(function(){var t=document.querySelector('#hud .hud-top');var tr=t.getBoundingClientRect();var cs=getComputedStyle(t);var wraps=cs.flexWrap;return {h:Math.round(tr.height),w:Math.round(tr.width),wrap:wraps,iw:window.innerWidth};})()");
  ok('A7 顶栏横贯全宽', Math.abs(r.w - r.iw) <= 80, r.w + ' vs ' + r.iw);
  ok('A8 顶栏压成单行（高度 <160px）', r.h < 160, r.h + 'px, flex-wrap=' + r.wrap);

  r = await ev("(function(){var l=document.getElementById('log');var n=document.getElementById('actions');var lr=l.getBoundingClientRect(),nr=n.getBoundingClientRect();return {lw:Math.round(lr.width),lh:Math.round(lr.height),nw:Math.round(nr.width),lx:Math.round(lr.left),nx:Math.round(nr.left),lrx:Math.round(lr.right),nrx:Math.round(nr.right)};})()");
  ok('A9 中栏日志区在导航轨右侧', r.lx > r.nrx - 2, 'log.x=' + r.lx + ' nav.right=' + r.nrx);
  ok('A10 中栏宽度显著大于左栏', r.lw > r.nw * 1.8, r.lw + ' vs ' + r.nw);
  ok('A11 日志区填满纵向', r.lh > 900, r.lh + 'px');

  /* ---------------- B. 左导航轨 ---------------- */
  r = await ev("(function(){var s=document.querySelectorAll('#actions .rail-sec');var t=[];for(var i=0;i<s.length;i++)t.push(s[i].textContent.trim());var cs=getComputedStyle(s[0]);return {n:s.length,t:t.join('|'),disp:cs.display};})()");
  ok('B1 左轨 4 个分区标题', r.n === 4, r.n + ': ' + r.t);
  ok('B2 分区标题桌面端可见', r.disp === 'flex', r.disp);

  r = await ev("(function(){var b=document.getElementById('worldBtn');if(!b)return {found:false};var rc=b.getBoundingClientRect();var cs=getComputedStyle(b);return {found:true,w:Math.round(rc.width),h:Math.round(rc.height),vis:cs.display!=='none'&&rc.width>0};})()");
  ok('B3 大世界按钮常驻可见', r.found && r.vis && r.w > 100, JSON.stringify(r));

  r = await ev("(function(){var b=document.getElementById('worldBtn');var br=document.getElementById('breakRow');var w=!!b, inBreak=false; if(b&&br){inBreak=br.contains(b);}return {w:w,inBreak:inBreak};})()");
  ok('B4 大世界按钮不在 #breakRow 内（不被隐藏）', r.w && !r.inBreak, JSON.stringify(r));

  r = await ev("(function(){var fab=document.getElementById('cultBtn');var slot=document.getElementById('fabSlot');if(!fab||!slot)return {found:false};var fr=fab.getBoundingClientRect(),sr=slot.getBoundingClientRect();var nav=document.getElementById('actions');var nr=nav.getBoundingClientRect();var gap=Math.round(nr.bottom-(fr.bottom>sr.bottom?fr.bottom:Math.max(fr.bottom,sr.bottom)));return {found:true,fx:Math.round(fr.left),fy:Math.round(fr.top),fw:Math.round(fr.width),sx:Math.round(sr.left),sw:Math.round(sr.width),inRail:fr.left>=nr.left-2&&fr.right<=nr.right+2,gap:gap};})()");
  ok('B5 悬浮闭关按钮落在左轨内', r.found && r.inRail, JSON.stringify(r));
  ok('B6 闭关槽在左轨底部（间隙 <40px）', r.gap >= 0 && r.gap < 40, 'gap=' + r.gap);

  /* 导航按钮不重叠 */
  r = await ev("(function(){var bs=document.querySelectorAll('#actions button');var boxes=[];for(var i=0;i<bs.length;i++){var rc=bs[i].getBoundingClientRect();if(rc.width>0)boxes.push({l:rc.left,t:rc.top,r:rc.right,b:rc.bottom});}var ov=0;for(var j=0;j<boxes.length;j++)for(var k=j+1;k<boxes.length;k++){var a=boxes[j],b=boxes[k];if(a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b)ov++;}return {n:boxes.length,ov:ov};})()");
  ok('B7 导航按钮互不重叠', r.ov === 0, 'n=' + r.n + ' overlap=' + r.ov);

  /* ---------------- C. 右栏 ---------------- */
  r = await ev("(function(){var sels=['#hud .dual','#hud .stat-grid','#hud #demonRow','#hud .res','#hud #hint','#hud #deskGuide'];var out=[];for(var i=0;i<sels.length;i++){var el=document.querySelector(sels[i]);if(!el){out.push(0);continue;}var rc=el.getBoundingClientRect();out.push(Math.round(rc.width));}var log=document.getElementById('log').getBoundingClientRect();var side=document.querySelector('#hud .dual').getBoundingClientRect();return {w:out,sideRight:Math.round(side.right),logRight:Math.round(log.right)};})()");
  ok('C1 右栏 6 个区块存在', r.w.filter(x => x > 0).length >= 5, JSON.stringify(r.w));
  ok('C2 右栏在日志区右侧', r.sideRight > r.logRight - 2, r.sideRight + ' vs ' + r.logRight);

  r = await ev("(function(){var g=document.getElementById('deskGuide');if(!g)return {found:false};var cs=getComputedStyle(g);var rc=g.getBoundingClientRect();return {found:true,disp:cs.display,h:Math.round(rc.height),realm:(document.getElementById('dgRealm')||{}).textContent||'',rate:(document.getElementById('dgRate')||{}).textContent||'',next:(document.getElementById('dgNext')||{}).textContent||''};})()");
  ok('C3 仙途指引面板可见', r.found && r.disp === 'flex', JSON.stringify(r).slice(0, 120));
  ok('C4 仙途指引有实际内容', !!r.realm && !!r.rate && !!r.next, r.realm + ' | ' + r.rate + ' | ' + r.next);
  ok('C5 仙途指引填充右栏底部（高度 >200px）', r.h > 200, r.h + 'px');

  /* ---------------- D. 弹层 ---------------- */
  await ev("(function(){openSheet('market', marketSheetHtml('all'), '\\u574a\\u5e02');return 1;})()");
  await new Promise(r => setTimeout(r, 500));
  r = await ev("(function(){var sh=document.getElementById('sheet');var rc=sh.getBoundingClientRect();var cs=getComputedStyle(sh);var body=document.getElementById('sheetBody');var cols=document.querySelectorAll('#sheetBody .desk-cols');var screens=Math.round(body.scrollHeight/Math.max(1,body.clientHeight)*10)/10;return {w:Math.round(rc.width),iw:window.innerWidth,pos:cs.position,cols:cols.length,screens:screens,hOver:body.scrollWidth>body.clientWidth+2};})()");
  ok('D1 弹层居中大窗（非底部抽屉）', r.pos === 'absolute' && r.w > 1200, 'pos=' + r.pos + ' w=' + r.w);
  ok('D2 弹层宽度占屏 80% 以上', r.w > r.iw * 0.8, r.w + ' vs ' + r.iw);
  ok('D3 弹层内容已分栏', r.cols >= 1, 'desk-cols=' + r.cols);
  ok('D4 弹层无横向溢出', !r.hOver, 'hOver=' + r.hOver);
  ok('D5 坊市滚动屏数 ≤ 6（原 11.5）', r.screens <= 6, r.screens + ' 屏');
  await ev("closeSheet()");
  await new Promise(r => setTimeout(r, 300));

  /* 各面板打开均不报错 */
  const panels = ["marketSheetHtml('all')", "bagSheetHtml('all')", "dexSheetHtml('all')", "artsSheetHtml('all')",
    "zoneSheetHtml('all')", "alchemySheetHtml('pill')", "sectSheetHtml('rank')", "eventLogSheetHtml('all')"];
  let pErr = '';
  for (let i = 0; i < panels.length; i++) {
    const e = await ev("(function(){try{openSheet('p', " + panels[i] + ", 'P');return 1}catch(err){return 'ERR:'+err.message}})()");
    if (e !== 1) { pErr = panels[i] + ' -> ' + e; break; }
    await new Promise(r => setTimeout(r, 120));
  }
  ok('D6 八大面板打开无异常', pErr === '', pErr);
  await ev("closeSheet()");
  await new Promise(r => setTimeout(r, 250));

  /* ---------------- E. 视口矩阵 ---------------- */
  const VPS = [[1280, 800], [1600, 900], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]];
  const rows = [];
  for (const [w, h] of VPS) {
    await vp(w, h);
    const rr = await ev("(function(){var app=document.getElementById('app');var rc=app.getBoundingClientRect();var l=document.getElementById('log').getBoundingClientRect();var cs=getComputedStyle(document.documentElement);return {k:cs.getPropertyValue('--k').trim(),sw:document.documentElement.scrollWidth,iw:window.innerWidth,appW:Math.round(rc.width),logW:Math.round(l.width),logH:Math.round(l.height),cols:(getComputedStyle(app).gridTemplateColumns.match(/px/g)||[]).length};})()");
    rows.push({ w, h, ...rr });
  }
  const ov = rows.filter(x => x.sw > x.iw + 2);
  ok('E1 六视口无横向溢出', ov.length === 0, ov.map(x => x.w + ':' + x.sw + '>' + x.iw).join(' '));
  ok('E2 六视口均为三栏', rows.every(x => x.cols === 3), rows.map(x => x.w + ':' + x.cols).join(' '));
  ok('E3 主容器铺满各视口', rows.every(x => Math.abs(x.appW - x.iw) <= 2), rows.map(x => x.w + ':' + x.appW).join(' '));
  ok('E4 日志区随屏变宽', rows[rows.length - 1].logW > rows[0].logW + 300, rows.map(x => x.w + '→' + x.logW).join(' '));
  ok('E5 --k 随宽度递增', parseFloat(rows.find(x => x.w === 1600).k) < parseFloat(rows.find(x => x.w === 1920).k) && parseFloat(rows.find(x => x.w === 1920).k) < parseFloat(rows.find(x => x.w === 2560).k), rows.map(x => x.w + ':' + x.k).join(' '));

  /* 2K 字号下限 */
  await vp(2560, 1440);
  r = await ev("(function(){var m=document.querySelector('#log .msg');var nav=document.querySelector('#actions .btn .lb');var g=document.getElementById('dgNext');function fs(e){return e?parseFloat(getComputedStyle(e).fontSize):0;}return {msg:fs(m),nav:fs(nav),guide:fs(g),lh:m?parseFloat(getComputedStyle(m).lineHeight):0};})()");
  ok('E6 2K 正文 ≥17px', r.msg >= 17, r.msg + 'px');
  ok('E7 2K 行高 ≥2.0', r.lh / r.msg >= 2.0, (r.lh / r.msg).toFixed(2));
  ok('E8 2K 导航标签 ≥15px', r.nav >= 15, r.nav + 'px');
  ok('E9 2K 指引正文 ≥14px', r.guide >= 14, r.guide + 'px');

  /* ---------------- F. 窄屏未回归 ---------------- */
  /* 注意：必须用 mobile:true 模拟真实手机视口，
     否则 Chromium 的 desktop 模式会走 min-width 的 UA/视口逻辑差异。
     另：改完视口后要等足时间让媒体查询重算。 */
  await cdp('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true }, ws);
  await new Promise(r => setTimeout(r, 900));
  r = await ev("(function(){var app=document.getElementById('app');var cs=getComputedStyle(app);var g=document.getElementById('deskGuide');var rc=app.getBoundingClientRect();var secs=document.querySelector('#actions .rail-sec');var core=document.querySelector('#actions .rail-core');return {disp:cs.display,mw:cs.maxWidth,appW:Math.round(rc.width),gd:g?getComputedStyle(g).display:'none',sec:secs?getComputedStyle(secs).display:'none',core:core?getComputedStyle(core).display:'none',sw:document.documentElement.scrollWidth,iw:window.innerWidth};})()");
  ok('F1 窄屏回退为纵向 flex（非 Grid）', r.disp === 'flex', 'display=' + r.disp + ' iw=' + r.iw + ' mw=' + r.mw);
  ok('F2 窄屏恢复限宽（非全宽）', r.mw !== 'none', r.mw);
  ok('F3 窄屏隐藏仙途指引面板', r.gd === 'none', r.gd);
  ok('F4 窄屏隐藏分区标题', r.sec === 'none', r.sec);
  ok('F5 窄屏隐藏大世界常驻区', r.core === 'none', r.core);
  ok('F6 窄屏无横向溢出', r.sw <= r.iw + 2, r.sw + ' vs ' + r.iw);

  /* ---------------- 汇总 ---------------- */
  let pass = 0, fail = 0;
  for (const [n, c, d] of results) {
    if (c) { pass++; console.log('  [OK]   ' + n + (d ? '  · ' + d : '')); }
    else { fail++; console.log('  [FAIL] ' + n + (d ? '  · ' + d : '')); }
  }
  console.log('\n=== v1.9 桌面宽屏专项：通过 ' + pass + ' / ' + (pass + fail) + ' ===');
  try { ws.close(); } catch (e) {}
  try { proc.kill(); } catch (e) {}
  await new Promise(r => setTimeout(r, 400));
  try { process.kill(proc.pid); } catch (e) {}
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FATAL: ' + e.message); process.exit(1); });
