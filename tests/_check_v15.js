/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.5.1 专项验收：存档三件套 / 交互提速 / 大世界联动 / 引导与状态可视化 */
const http=require('http');
const WebSocket=global.WebSocket;
const PORT=9351;
function cdp(m,p,ws){return new Promise((res,rej)=>{const id=++cdp.seq;cdp.pending[id]={res,rej};ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp.seq=0;cdp.pending={};
(async()=>{
  const {spawn}=require('child_process');
  const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',
     '--remote-debugging-port='+PORT,'--user-data-dir=' + path.join(REPO_ROOT, 'cdp_v15'),'about:blank'],{stdio:'ignore'});
  await new Promise(r=>setTimeout(r,1600));
  const list=await new Promise((res,rej)=>http.get('http://127.0.0.1:'+PORT+'/json/list',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)));}).on('error',rej));
  const ws=new WebSocket(list.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&cdp.pending[m.id]){const p=cdp.pending[m.id];delete cdp.pending[m.id];m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}};
  await cdp('Page.enable',{},ws);await cdp('Runtime.enable',{},ws);
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1800));
  async function ev(x){const r=await cdp('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true},ws);if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));return r.result.value;}
  const results=[];function ok(n,c,d){results.push([n,!!c,d||'']);}
  async function click(sel){await ev("(function(){var b=document.querySelector(\""+sel.replace(/"/g,'\\"')+"\");if(b)b.click();return !!b;})()");await new Promise(r=>setTimeout(r,250));}
  async function clickAct(act,attr){await click('[data-act="'+act+'"]'+(attr?'['+attr+']':''));}

  await ev("try{localStorage.clear()}catch(e){}");
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1500));
  await ev("document.querySelector('[data-act=start-begin]').click()");
  await new Promise(r=>setTimeout(r,400));
  await ev("(function(){S.stone=1234;S.sect.contrib=777;saveGame(true);})()");

  let r=await ev("({slot:S.saveSlot,k1:!!localStorage.getItem('xiuxian_sim_save_v2_s1')})");
  ok('默认槽位 1 且写入槽键',r.slot===1&&r.k1,JSON.stringify(r));

  await ev("openSheet('saves', saveSheetHtml(), '玉简 · 存档管理')");
  await new Promise(r=>setTimeout(r,300));
  r=await ev("({cards:document.querySelectorAll('#sheetBody .card').length,ta:!!document.getElementById('saveIO')})");
  ok('存档面板三槽卡+导出框',r.cards>=4&&r.ta,JSON.stringify(r));

  await ev("document.querySelector('[data-act=\"save-export\"]').click()");
  await new Promise(r=>setTimeout(r,150));
  r=await ev("document.getElementById('saveIO').value.slice(0,40)");
  ok('导出生成玉简明文',/^\{/.test(r)&&r.length>10,r.slice(0,20)+'…');
  const exported=await ev("document.getElementById('saveIO').value");

  r=await ev("(function(){var ok=importSave('{{{垃圾');return {rej:ok===false};})()");
  ok('导入坏文被拒绝',r.rej);

  /* 真正的导入恢复：先导出、再清槽归零、再导入 */
  await ev("document.querySelector('[data-act=\"save-export\"]').click()");
  await new Promise(r=>setTimeout(r,150));
  await ev("window.__exp=document.getElementById('saveIO').value");
  await ev("(function(){localStorage.removeItem('xiuxian_sim_save_v2_s1');S.stone=0;S.sect.contrib=0;})()");
  r=await ev("(function(){document.getElementById('saveIO').value=window.__exp;var ok=importSave(window.__exp);return {ok:ok,stone:S.stone};})()");
  ok('导入后数值恢复',r.ok&&r.stone===1234,'灵石 '+r.stone);

  /* 三槽写入与读取 */
  await ev("openSheet('saves', saveSheetHtml(), '玉简 · 存档管理')");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("(function(){var b=document.querySelector('[data-act=\"save-to\"][data-slot=\"2\"]');if(!b)return {btn:false};b.click();return {btn:true,slot:S.saveSlot};})()");
  ok('存入 2 号槽并切换',r.btn&&r.slot===2,JSON.stringify(r));
  r=await ev("!!localStorage.getItem('xiuxian_sim_save_v2_s2')");
  ok('2 号槽落盘',r===true);
  await ev("(function(){S.stone=555;saveGame(true);})()");
  await ev("openSheet('saves', saveSheetHtml(), '玉简 · 存档管理')");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("(function(){var b=document.querySelector('[data-act=\"load-slot\"][data-slot=\"1\"]');if(!b)return {btn:false,dis:true};if(b.disabled)return {btn:true,dis:true};b.click();return {btn:true,dis:false};})()");
  ok('1 号槽读取按钮可用',r.btn&&!r.dis,JSON.stringify(r));
  r=await ev("({stone:S.stone,slot:S.saveSlot})");
  ok('读取 1 号槽恢复',r.stone===1234&&r.slot===1,'灵石 '+r.stone+' 槽 '+r.slot);

  /* 旧档迁移 */
  r=await ev("(function(){var legacy=localStorage.getItem('xiuxian_sim_save_v2_s1');localStorage.setItem('xiuxian_sim_save_v2',legacy);localStorage.removeItem('xiuxian_sim_save_v2_s1');S.saveSlot=1;var ok=loadGame();return {ok:ok,mig:!!localStorage.getItem('xiuxian_sim_save_v2_s1')};})()");
  ok('旧主键存档迁移到 1 号槽',r.ok&&r.mig,JSON.stringify(r));

  /* 快捷键面板 */
  await ev("(function(){var b=document.querySelector('[data-act=\"close-sheet\"]');if(b)b.click();})()");
  r=await ev("(function(){openSheet('keys',keysSheetHtml(),'修行指南 · 快捷键');var rows=document.querySelectorAll('.key-table tr').length;return {rows:rows,txt:document.querySelector('#sheetBody').textContent.length};})()");
  ok('快捷键总览面板',r.rows>=15,'表行 '+r.rows);

  /* 连打按钮：强制开战保证可测 */
  await ev("(function(){var b=document.querySelector('[data-act=\"close-sheet\"]');if(b)b.click();})()");
  await ev("startAdventure('zhulin')");
  await new Promise(r=>setTimeout(r,300));
  await ev("(function(){if(S.adv){S.adv.eventChecked=true;if(!S.adv.fighting){S.adv.fighting=true;}}})()");
  r=await ev("({adv:!!S.adv,fighting:S.adv&&S.adv.fighting})");
  if(r.adv&&r.fighting){
    await ev("openSheet('adv', advSheetHtml(), '历练')");
    r=await ev("(function(){var b=document.querySelector('[data-act=\"adv-burst3\"]');if(!b)return {has:false};b.click();return {has:true};})()");
    ok('连打三回合按钮',r.has);
    r=await ev("({rounds:S.adv?(S.adv.round||0):-1,done:!S.adv})");
    ok('连打后回合推进',r.rounds>=3||r.done,'回合 '+r.rounds);
    await ev("(function(){if(S.adv){clearInterval(advTimer);S.adv=null;}})()");
  } else ok('连打三回合按钮',false,'未能进入战斗');

  /* ×10 购买（坊市全部页装备在前，断言任一商品 ×10） */
  await ev("(function(){S.stone=999999;S.items={};S.equip=[];})()");
  await clickAct('open','data-sheet="market"');
  await ev("(function(){var b=document.querySelector('[data-act=\"buy10\"]');if(b)b.click();})()");
  await new Promise(r=>setTimeout(r,200));
  r=await ev("(function(){var ks=Object.keys(S.items);var ten=ks.some(function(k){return S.items[k]===10;});return {ten:ten,n:ks.length};})()");
  ok('×10 批量购买',r.ten&&r.n===1,JSON.stringify(r));

  /* ×5 连服（直注 10 颗聚气丹，刷新背包页后连服） */
  await ev("(function(){S.items[0]=10;})()");
  await clickAct('open','data-sheet="bag"');
  r=await ev("(function(){var b=document.querySelector('[data-act=\"use-item5\"][data-i=\"0\"]');if(!b)return {has:false};b.click();return {has:true,before:10,after:S.items[0]||0};})()");
  ok('×5 连服丹药',r.has&&r.after===5,'10→'+r.after);

  ok('toastWrap aria-live',await ev("document.getElementById('toastWrap').getAttribute('aria-live')==='polite'"));

  /* NPC → 本门任务联动 */
  await ev("(function(){var b=document.querySelector('[data-act=\"close-sheet\"]');if(b)b.click();})()");
  await ev("openSheet('world', worldSheetHtml('npcs'), worldTitle('npcs'), 'npcs')");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("(function(){var b=document.querySelector('[data-act=\"world-goto\"][data-w=\"quests\"]');if(!b)return {has:false};b.click();return {has:true,title:document.querySelector('#sheetTitle').textContent};})()");
  ok('人物志→本门任务联动',r.has&&/天下任务/.test(r.title||''),r.title||'');

  /* 任务难度筛选 */
  await ev("WORLD_VIEW.detail='';WORLD_VIEW.npcFilter='';WORLD_VIEW.sect='';openSheet('world', worldSheetHtml('quests'), worldTitle('quests'), 'quests')");
  r=await ev("(function(){var t=[].slice.call(document.querySelectorAll('[data-act=\"world-qtier\"]'));var x=t.filter(function(e){return e.getAttribute('data-t')==='4'})[0];if(!x)return {has:false};x.click();var cards=document.querySelectorAll('.wt-q').length;return {has:true,cards:cards};})()");
  ok('任务难度阶位筛选',r.has&&r.cards>0,r.cards+' 张四阶卡');
  if(!r.has){
    var dbg=await ev("(function(){var t=[].slice.call(document.querySelectorAll('[data-act]'));var qs=t.filter(function(e){return e.getAttribute('data-act')==='world-qtier';});return JSON.stringify({n:qs.length,qs:qs.map(function(e){return e.getAttribute('data-t')}),tab:document.querySelector('#sheetTitle').textContent});})()");
    console.log('  [DBG] qtier tabs:',dbg);
  }

  /* 主线金框 */
  await clickAct('world-clear-sect');
  ok('主线任务卡金框',await ev("document.querySelectorAll('.wt-q-main').length>0"));

  /* 门派详情内嵌任务 */
  await ev("WORLD_VIEW.detail='east01';refreshSheet();");
  await new Promise(r=>setTimeout(r,250));
  ok('门派详情内嵌任务',await ev("/此门任务/.test(document.querySelector('#sheetBody').textContent)"));

  /* 追踪芯片 */
  await ev("WORLD_VIEW.detail='';openSheet('world', worldSheetHtml('quests'), worldTitle('quests'), 'quests')");
  await ev("(function(){var b=document.querySelector('[data-act=\"world-track\"]');if(b)b.click();})()");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("({chip:document.getElementById('hTrackChip').style.display!=='none',n:document.getElementById('hTrackCount').textContent})");
  ok('追踪任务 HUD 芯片',r.chip&&r.n==='1',JSON.stringify(r));

  /* 新手引导 */
  r=await ev("(function(){return {step:S.guideStep,bar:document.getElementById('guideBar').style.display!=='none',txt:document.getElementById('guideBar').textContent.slice(0,12)};})()");
  ok('新手引导条显示',r.bar&&r.step===1,r.txt);
  await clickAct('guide-skip');
  r=await ev("({step:S.guideStep,bar:document.getElementById('guideBar').style.display})");
  ok('引导可跳过',r.step===4&&r.bar==='none');

  /* 状态可视化 */
  await ev("(function(){S.hp=1;renderHUD();})()");
  ok('残血头像警示',await ev("document.getElementById('hAvatar').classList.contains('low-hp')"));
  await ev("(function(){S.demon=80;renderHUD();})()");
  ok('心魔黑雾',await ev("document.body.classList.contains('demon-haze')"));
  await ev("(function(){S.hp=maxHp();S.demon=0;renderHUD();})()");
  ok('状态恢复即解除',await ev("!document.body.classList.contains('demon-haze')&&!document.getElementById('hAvatar').classList.contains('low-hp')"));

  /* 突破金光 */
  r=await ev("(function(){breakFlash();return {cls:document.body.classList.contains('break-flash'),fx:!!document.getElementById('breakFx')};})()");
  ok('突破金光特效',r.cls&&r.fx,JSON.stringify(r));

  /* expGain 口径 */
  r=await ev("(function(){var ai=ARTS.findIndex(function(a){return a[0]==='周天星斗大法'});var m0=expGainMul();S.arts.push({id:ai,lv:5});var m1=expGainMul();S.arts.pop();return {d:m1-m0,gt:m1>m0};})()");
  ok('年度事件吃功法 expGain',r.gt,'倍率增 '+r.d.toFixed(2));

  /* 未历页分页 */
  await ev("openSheet('evlog', eventLogSheetHtml('next'), '岁月 · 事件年鉴', 'next')");
  r=await ev("({pages:/\\d+ \\/ \\d+/.test(document.body.innerHTML),cells:document.querySelectorAll('.ev-cell').length})");
  ok('未历页分页（60/页）',r.pages&&r.cells===60,JSON.stringify(r));

  const bad=results.filter(x=>!x[1]);
  console.log('\n=== v1.5.1 专项验收 ===');
  results.forEach(x=>console.log((x[1]?'  [OK]   ':'  [FAIL] ')+x[0]+(x[2]?' · '+x[2]:'')));
  console.log('\n通过 '+(results.length-bad.length)+' / '+results.length);
  try{proc.kill();}catch(e){}
  process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
