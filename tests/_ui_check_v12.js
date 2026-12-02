/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* ================================================================
   修仙模拟器 v1.2 · CDP 浏览器实测（抉择弹窗 / 天象 / 印记 / 因缘）
   ------------------------------------------------------------
   直连 Chrome DevTools Protocol，在真实浏览器里验证：
     · 抉择事件弹窗能弹出、选项可点、结算生效
     · 天象 / 印记 / 因缘三枚 HUD 芯片正确显隐
     · 年鉴新增三页可正常渲染
     · 抉择弹窗打开时岁月流逝被暂停
     · 多种视口下弹窗不溢出
   ================================================================ */
const { spawn } = require('child_process');
const fs = require('fs');
/* path 已在文件头声明 */
const http = require('http');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const HTML_PATH = path.resolve(process.argv[2] || path.join(REPO_ROOT, 'out', 'game.html'));
const PORT = 9345;
const PROFILE = 'C:\\temp_xxsim\\cdp_v12_' + Date.now();

let pass = 0, fail = 0;
const failures = [];
function ok(cond, msg){
  if(cond){ pass++; console.log('  ✓ ' + msg); }
  else { fail++; failures.push(msg); console.log('  ✗ ' + msg); }
}
function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

class CDP {
  constructor(ws){ this.ws=ws; this.id=0; this.pending=new Map(); this.listeners=[]; }
  static async connect(url){
    const ws = new WebSocket(url);
    await new Promise((res,rej)=>{ ws.onopen=res; ws.onerror=rej; });
    const c = new CDP(ws);
    ws.onmessage = (ev)=>{
      const msg = JSON.parse(ev.data);
      if(msg.id && c.pending.has(msg.id)){
        const {res,rej}=c.pending.get(msg.id); c.pending.delete(msg.id);
        if(msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      } else if(msg.method){ c.listeners.forEach(fn=>fn(msg)); }
    };
    return c;
  }
  on(fn){ this.listeners.push(fn); }
  send(method, params, sessionId){
    const id = ++this.id;
    const payload = {id, method, params: params||{}};
    if(sessionId) payload.sessionId = sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((res,rej)=>{
      this.pending.set(id,{res,rej});
      setTimeout(()=>{ if(this.pending.has(id)){ this.pending.delete(id); rej(new Error('CDP 超时: '+method)); } }, 30000);
    });
  }
}
function getJSON(url){
  return new Promise((res,rej)=>{
    http.get(url, r=>{ let d=''; r.on('data',c=>d+=c); r.on('end',()=>{ try{res(JSON.parse(d));}catch(e){rej(e);} }); }).on('error',rej);
  });
}

(async function main(){
  if(!fs.existsSync(CHROME)){ console.error('未找到 Chrome: '+CHROME); process.exit(1); }
  if(!fs.existsSync(HTML_PATH)){ console.error('未找到产物: '+HTML_PATH); process.exit(1); }
  const fileUrl = 'file:///' + HTML_PATH.replace(/\\/g,'/');

  const chrome = spawn(CHROME, [
    '--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',
    '--remote-debugging-port='+PORT,'--user-data-dir='+PROFILE,
    '--window-size=390,844','--hide-scrollbars','--allow-file-access-from-files',
    'about:blank'
  ], {stdio:'ignore', detached:false});

  let ver = null;
  for(let i=0;i<60;i++){
    try{ ver = await getJSON('http://127.0.0.1:'+PORT+'/json/version'); break; }catch(e){ await sleep(250); }
  }
  if(!ver){ console.error('❌ Chrome 未就绪'); try{chrome.kill();}catch(e){} process.exit(1); }
  console.log('✅ Chrome: ' + ver['Browser']);

  const cdp = await CDP.connect(ver.webSocketDebuggerUrl);
  const { targetId } = await cdp.send('Target.createTarget', {url:'about:blank'});
  const { sessionId } = await cdp.send('Target.attachToTarget', {targetId, flatten:true});

  await cdp.send('Network.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Log.enable', {}, sessionId);

  const consoleErrors = [];
  cdp.on(msg=>{
    if(msg.method==='Runtime.exceptionThrown'){
      consoleErrors.push('未捕获异常: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    }
    if(msg.method==='Log.entryAdded' && msg.params.entry.level==='error'){
      consoleErrors.push('控制台错误: ' + msg.params.entry.text);
    }
  });

  const evaluate = async (expr)=>{
    const r = await cdp.send('Runtime.evaluate',
      {expression: expr, returnByValue:true, awaitPromise:true}, sessionId);
    if(r.exceptionDetails){
      throw new Error('求值异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result.value;
  };

  console.log('\n[1] 页面加载与入道');
  await cdp.send('Emulation.setDeviceMetricsOverride',
    {width:390, height:844, deviceScaleFactor:2, mobile:true}, sessionId);
  await cdp.send('Page.navigate', {url:fileUrl}, sessionId);
  await sleep(2500);

  await evaluate('document.getElementById("nameInput").value = "测试道友"');
  await evaluate('document.querySelector("[data-act=\'start-begin\']").click()');
  await sleep(600);
  ok(await evaluate('!!window.S && !window.S.dead'), '入道成功');

  /* ---------- v1.2 数据表就绪 ---------- */
  console.log('\n[2] v1.2 数据表');
  const evtCount = await evaluate('(window.EVENTS||[]).length');
  ok(evtCount >= 99, '事件库已内建 ' + evtCount + ' 条');
  const traitCount = await evaluate('(window.TRAITS||[]).length');
  ok(traitCount === 24, '特质词表 24 条（实际 ' + traitCount + '）');
  const wxCount = await evaluate('(window.WEATHERS||[]).length');
  ok(wxCount === 8, '天象词表 8 条（实际 ' + wxCount + '）');
  const chainCount = await evaluate('Object.keys(window.EVENT_CHAINS||{}).length');
  ok(chainCount === 10, '事件链注册 10 条（实际 ' + chainCount + '）');
  const evChoice = await evaluate('(window.EVENTS||[]).filter(e=>e[10]&&Array.isArray(e[10].o)&&e[10].o.length>=2).length');
  ok(evChoice > 0, '带抉择的事件 ' + evChoice + ' 条');
  const evTrait = await evaluate('(window.EVENTS||[]).filter(e=>e[10]&&Array.isArray(e[10].t)).length');
  ok(evTrait > 0, '带特质的事件 ' + evTrait + ' 条');
  const evChain = await evaluate('(window.EVENTS||[]).filter(e=>e[10]&&Array.isArray(e[10].l)).length');
  ok(evChain > 0, '带事件链的事件 ' + evChain + ' 条');

  /* ---------- 抉择弹窗 ---------- */
  console.log('\n[3] 抉择弹窗');
  /* 强制入队一条带抉择的事件 */
  await evaluate(`(function(){
    var ev = (window.EVENTS||[]).filter(function(e){return e[10]&&Array.isArray(e[10].o)&&e[10].o.length>=2;})[0];
    if(!ev) return false;
    window.__testEv = ev;
    window.queueChoice(ev, 12, 2);
    window.renderChoice();
    return true;
  })()`);
  await sleep(400);
  const overlayShown = await evaluate('document.getElementById("choiceOverlay") && document.getElementById("choiceOverlay").classList.contains("show")');
  ok(overlayShown, '抉择弹窗已弹出');
  const optCount = await evaluate('document.querySelectorAll("#choiceOpts .ch-opt").length');
  ok(optCount >= 2 && optCount <= 3, '选项数 ' + optCount + '（应为 2-3）');
  const optText = await evaluate('Array.from(document.querySelectorAll("#choiceOpts .ch-opt-t")).map(e=>e.textContent).join(" | ")');
  ok(!!optText, '选项文案: ' + optText);
  const riskText = await evaluate('Array.from(document.querySelectorAll("#choiceOpts .ch-opt-r")).map(e=>e.textContent).join(" | ")');
  ok(riskText.length > 0, '风险提示已显示');
  const bodyText = await evaluate('document.getElementById("choiceBody").textContent.length');
  ok(bodyText > 10, '事件正文已显示（' + bodyText + ' 字）');
  const tierText = await evaluate('document.getElementById("choiceTier").textContent');
  ok(/第 12 年/.test(tierText), '弹窗标注年份与层级: ' + tierText);

  /* 弹窗不应溢出视口 */
  const boxRect = await evaluate(`(function(){
    var b = document.querySelector('.choice-box');
    if(!b) return null;
    var r = b.getBoundingClientRect();
    return {top:r.top, bottom:r.bottom, left:r.left, right:r.right, vh:window.innerHeight, vw:window.innerWidth};
  })()`);
  ok(boxRect && boxRect.top >= -1 && boxRect.bottom <= boxRect.vh + 1,
     '弹窗纵向不溢出视口（top ' + Math.round(boxRect?boxRect.top:0) + ' / bottom ' + Math.round(boxRect?boxRect.bottom:0) + ' / vh ' + (boxRect?boxRect.vh:0) + '）');
  ok(boxRect && boxRect.left >= -1 && boxRect.right <= boxRect.vw + 1,
     '弹窗横向不溢出视口');

  /* 抉择弹窗打开时岁月应暂停 */
  const yearBefore = await evaluate('window.S.yearAcc');
  await sleep(1200);
  const yearAfter = await evaluate('window.S.yearAcc');
  ok(Math.abs(yearAfter - yearBefore) < 0.001, '抉择弹窗打开时岁月流逝已暂停（' + yearBefore.toFixed(3) + ' → ' + yearAfter.toFixed(3) + '）');

  /* 点击第一个选项 */
  const stoneBefore = await evaluate('window.S.stone');
  const expBefore = await evaluate('window.S.exp');
  await evaluate('document.querySelectorAll("#choiceOpts .ch-opt")[0].click()');
  await sleep(500);
  const overlayGone = await evaluate('!document.getElementById("choiceOverlay") || !document.getElementById("choiceOverlay").classList.contains("show")');
  ok(overlayGone, '选择后弹窗关闭');
  const stoneAfter = await evaluate('window.S.stone');
  const expAfter = await evaluate('window.S.exp');
  ok(stoneAfter !== stoneBefore || expAfter !== expBefore,
     '选择后效果已入账（灵石 ' + stoneBefore + '→' + stoneAfter + '，修为 ' + expBefore + '→' + expAfter + '）');
  const evLogHit = await evaluate('(window.S.evLog||[]).some(e=>String(e.e||"").indexOf("抉择")>=0)');
  ok(evLogHit, '抉择已落入年鉴');

  /* ---------- HUD 芯片 ---------- */
  console.log('\n[4] HUD 芯片（天象 / 印记 / 因缘）');
  /* 天象：掷定后应显示 */
  await evaluate('window.rollWeather(3); window.syncV12Hud();');
  await sleep(200);
  const wxVisible = await evaluate('document.getElementById("hWeather").style.display !== "none"');
  ok(wxVisible, '天象芯片已显示');
  const wxText = await evaluate('document.getElementById("hWeatherTxt").textContent');
  ok(!!wxText, '天象芯片文本: ' + wxText);
  const wxIcon = await evaluate('document.getElementById("hWeather").querySelectorAll("svg").length');
  ok(wxIcon >= 1, '天象芯片有图标');

  /* 特质 */
  await evaluate('window.grantTrait("剑心通明"); window.grantTrait("走火入魔"); window.syncV12Hud();');
  await sleep(200);
  const trVisible = await evaluate('document.getElementById("hTrait").style.display !== "none"');
  ok(trVisible, '印记芯片已显示');
  const trText = await evaluate('document.getElementById("hTraitTxt").textContent');
  ok(/印记\s*2/.test(trText), '印记芯片文本: ' + trText);

  /* 事件链 */
  await evaluate('window.advanceChain({0:"测试链事件",10:{l:["残卷之谜",1,0]}}, 5, null); window.syncV12Hud();');
  await sleep(200);
  const chVisible = await evaluate('document.getElementById("hChain").style.display !== "none"');
  ok(chVisible, '因缘芯片已显示');
  const chText = await evaluate('document.getElementById("hChainTxt").textContent');
  ok(/因缘\s*1/.test(chText), '因缘芯片文本: ' + chText);

  /* ---------- 年鉴三新页 ---------- */
  console.log('\n[5] 年鉴新页');
  await evaluate('window.openSheet("evlog", window.eventLogSheetHtml("trait"), "岁月 · 事件年鉴", "trait");');
  await sleep(300);
  const traitCells = await evaluate('document.querySelectorAll("#sheetBody .trait-cell").length');
  ok(traitCells >= 2, '印记页渲染 ' + traitCells + ' 个印记格');
  const traitPos = await evaluate('document.querySelectorAll("#sheetBody .trait-cell.pos").length');
  ok(traitPos >= 1, '正面印记单独着色（' + traitPos + ' 个）');
  const traitNeg = await evaluate('document.querySelectorAll("#sheetBody .trait-cell.neg").length');
  ok(traitNeg >= 1, '负面印记单独着色（' + traitNeg + ' 个）');

  await evaluate('window.openSheet("evlog", window.eventLogSheetHtml("wx"), "岁月 · 事件年鉴", "wx");');
  await sleep(300);
  const wxNow = await evaluate('document.querySelectorAll("#sheetBody .wx-now").length');
  ok(wxNow === 1, '天象页渲染当前天象卡');
  const wxRows = await evaluate('document.querySelectorAll("#sheetBody .wx-row").length');
  ok(wxRows >= 1, '天象页列出影响项 ' + wxRows + ' 条');

  await evaluate('window.openSheet("evlog", window.eventLogSheetHtml("chain"), "岁月 · 事件年鉴", "chain");');
  await sleep(300);
  const chainCells = await evaluate('document.querySelectorAll("#sheetBody .chain-cell").length');
  ok(chainCells >= 1, '因缘页渲染 ' + chainCells + ' 条链');
  const chainSteps = await evaluate('document.querySelectorAll("#sheetBody .ch2-step").length');
  ok(chainSteps >= 3, '因缘页展开阶段说明 ' + chainSteps + ' 步');

  /* 年鉴分页数 */
  const tabs = await evaluate('Array.from(document.querySelectorAll("#sheetBody .tabs .tab")).map(e=>e.textContent).join(",")');
  ok(tabs.indexOf('印记')>=0 && tabs.indexOf('天象')>=0 && tabs.indexOf('因缘')>=0, '年鉴分页含三新页: ' + tabs);

  await evaluate('window.closeSheet();');
  await sleep(200);

  /* ---------- 存档往返 ---------- */
  console.log('\n[6] 存档往返');
  await evaluate('window.saveGame(true);');
  await sleep(200);
  const saved = await evaluate('(function(){ var r = localStorage.getItem(window.slotKey ? window.slotKey(window.S && window.S.saveSlot||1) : window.SAVE_KEY); return r?r.length:0; })()');
  ok(saved > 0, '存档写入 ' + saved + ' 字节');
  const traitPersist = await evaluate(`(function(){
    var raw = localStorage.getItem(window.slotKey ? window.slotKey(window.S && window.S.saveSlot||1) : window.SAVE_KEY);
    var o = JSON.parse(raw);
    return JSON.stringify(o.traits||[]);
  })()`);
  ok(traitPersist.indexOf('剑心通明')>=0, '特质已入存档: ' + traitPersist);
  await evaluate('window.S = null; window.loadGame();');
  await sleep(300);
  const traitRestored = await evaluate('JSON.stringify(window.S.traits||[])');
  ok(traitRestored.indexOf('剑心通明')>=0, '读档后特质恢复: ' + traitRestored);

  /* ---------- 多视口弹窗适配 ---------- */
  console.log('\n[7] 多视口弹窗适配');
  const viewports = [
    {w:320, h:568, n:'小屏 320×568'},
    {w:360, h:740, n:'中屏 360×740'},
    {w:414, h:896, n:'大屏 414×896'},
    {w:640, h:360, n:'横屏 640×360'}
  ];
  for(const vp of viewports){
    await cdp.send('Emulation.setDeviceMetricsOverride',
      {width:vp.w, height:vp.h, deviceScaleFactor:2, mobile:true}, sessionId);
    await sleep(250);
    await evaluate(`(function(){
      var ev = (window.EVENTS||[]).filter(function(e){return e[10]&&Array.isArray(e[10].o)&&e[10].o.length>=2;})[0];
      if(ev) { window.queueChoice(ev, 20, 3); window.renderChoice(); }
    })()`);
    await sleep(300);
    const r = await evaluate(`(function(){
      var b = document.querySelector('.choice-box');
      if(!b) return null;
      var rc = b.getBoundingClientRect();
      var opts = document.querySelectorAll('#choiceOpts .ch-opt');
      var firstOpt = opts[0] ? opts[0].getBoundingClientRect() : null;
      return {top:rc.top, bottom:rc.bottom, left:rc.left, right:rc.right,
              vh:window.innerHeight, vw:window.innerWidth,
              optW: firstOpt?firstOpt.width:0, optRight: firstOpt?firstOpt.right:0,
              optVisible: firstOpt?firstOpt.height>0:false};
    })()`);
    ok(r && r.top >= -2 && r.bottom <= r.vh + 2, vp.n + '：弹窗不溢出（bottom ' + Math.round(r?r.bottom:0) + ' ≤ ' + (r?r.vh:0) + '）');
    ok(r && r.left >= -2 && r.right <= r.vw + 2, vp.n + '：横向不溢出');
    ok(r && r.optVisible, vp.n + '：选项可见');
    await evaluate('if(window.CHOICE_OPEN){window.CHOICE_OPEN=false; document.getElementById("choiceOverlay").classList.remove("show");} window.S.choiceQueue=[];');
    await sleep(150);
  }

  /* ---------- 控制台错误 ---------- */
  console.log('\n[8] 错误审计');
  const realErrors = consoleErrors.filter(e=>/失败|Error|error/i.test(e) && !/favicon/i.test(e));
  ok(realErrors.length === 0, '无 JS 运行时错误（' + realErrors.length + ' 条）');
  realErrors.slice(0,5).forEach(e=>console.log('     ' + e.slice(0,160)));

  /* ---------- 收尾 ---------- */
  try{ chrome.kill(); }catch(e){}
  console.log('\n' + '='.repeat(52));
  console.log('v1.2 UI 实测：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
  if(fail){ console.log('\n失败明细：'); failures.forEach(f=>console.log('  ✗ ' + f)); }
  console.log('='.repeat(52));
  process.exit(fail ? 1 : 0);
})().catch(e=>{
  console.error('测试异常：', e.message);
  try{ require('child_process').execSync('taskkill /F /IM chrome.exe /T'); }catch(x){}
  process.exit(1);
});
