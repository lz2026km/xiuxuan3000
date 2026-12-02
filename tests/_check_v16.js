/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.6 全量施工专项验收 */
const http=require('http');
const WebSocket=global.WebSocket;
const PORT=9370;
function cdp(m,p,ws){return new Promise((res,rej)=>{const id=++cdp.seq;cdp.pending[id]={res,rej};ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp.seq=0;cdp.pending={};
(async()=>{
  const {spawn}=require('child_process');
  const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',
     '--remote-debugging-port='+PORT,'--user-data-dir=' + path.join(REPO_ROOT, 'cdp_v16'),'about:blank'],{stdio:'ignore'});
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

  await ev("try{localStorage.clear()}catch(e){}");
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1500));

  /* 难度选择 */
  await click('[data-act="set-diff"][data-d="hard"]');
  let r=await ev("START_DIFF");
  ok('入道难度选择',r==='hard',r);
  await click('[data-act="start-begin"]');
  r=await ev("({diff:S.difficulty,ver:typeof GAME_VERSION})");
  ok('难度入档',r.diff==='hard');

  /* 事件 B1 合并 */
  r=await ev("(function(){var n=0;for(var i=0;i<EVENTS.length;i++){if(EVENTS[i][0]==='五域会盟余波'||EVENTS[i][0]==='观潮帖抄本')n++;}return {total:EVENTS.length,b1:n};})()");
  ok('五域联动事件 30 条已合并',r.b1>=2&&r.total>=1140,'EVENTS '+r.total);

  /* 新丹方与道具 */
  r=await ev("(function(){var ix=ITEM_INDEX['金罡丹'];if(ix===undefined)return {has:false};S.realm=1;S.herb=99;S.mat=99;S.stone=9999;S.items={};craftRecipe(30);return {has:true,got:(S.items[ix]||0)>0,crafts:S.stats.brews};})()");
  ok('五行丹方开炉',r.has&&r.crafts>=1,JSON.stringify(r));
  r=await ev("ITEM_INDEX['渡厄丹']!==undefined && ITEM_INDEX['破妄丹']!==undefined && ITEM_INDEX['紫府丹']!==undefined");
  ok('新道具入册',r===true);

  /* 拜山见面礼 */
  await ev("S.stone=0;S.sectRep={};");
  await ev("openSheet('world', worldSheetHtml('map'), worldTitle('map'), 'map')");
  await click('[data-act="world-sect"][data-s="east01"]');
  r=await ev("({rep:S.sectRep.east01,stone:S.stone,seen:S.worldSeen.east01})");
  ok('首次拜山得声望与见面礼',r.rep===5&&r.stone>=60&&r.seen===1,JSON.stringify(r));

  /* 供奉 */
  await ev("S.stone=10000;");
  await click('[data-act="sect-donate"][data-s="east01"]');
  r=await ev("({rep:S.sectRep.east01,stone:S.stone,grade:sectRepGrade(S.sectRep.east01)})");
  ok('供奉加声望',r.rep===8&&r.stone===9500,JSON.stringify(r));
  r=await ev("({g1:sectRepGrade(0),g2:sectRepGrade(25),g3:sectRepGrade(50),g4:sectRepGrade(80),g5:sectRepGrade(95)})");
  ok('声望五档判定',r.g1==='陌生'&&r.g2==='知名'&&r.g3==='尊敬'&&r.g4==='敬仰'&&r.g5==='传说',JSON.stringify(r));

  /* 称号 */
  r=await ev("(function(){S.stats.kills=100;checkAchv();renderHUD();return {titles:S.titles,hud:document.getElementById('hTitle').textContent};})()");
  ok('称号授予与 HUD 展示',r.titles.indexOf('百斩')>=0&&/百斩/.test(r.hud),JSON.stringify(r));

  /* 里程碑 */
  r=await ev("(function(){S.year=100;checkMilestones();return {m:S.milestones.y100};})()");
  ok('百载里程碑',r.m===true);

  /* 连败保护 */
  r=await ev("(function(){S.tribFail=0;var r0=successRate();S.tribFail=3;var r1=successRate();S.tribFail=0;return {d:r1-r0,gt:r1>r0};})()");
  ok('天劫连败保护',r.gt,'成功率 +'+(r.d*100).toFixed(1)+'%');

  /* 结局分支 */
  await ev("S.reason='寿元耗尽，气血枯竭。';showEnd(false);");
  /* v1.9.1：建议文案在 v1.8 迭代后由「若再来一回」改为「下一世」，
     断言改为语义等价（关键词任一命中即可），标题断言不变。 */
  r=await ev("({t:document.getElementById('endBox').textContent,adv:/寿元终有时|下一世|若再来一回/.test(document.getElementById('endBox').textContent),key:S.endingKey})");
  ok('坐化结局分支与建议',/坐 化/.test(r.t)&&r.adv&&r.key==='sit',JSON.stringify(r));
  await ev("document.getElementById('endOverlay').classList.remove('show');S.reason='心魔反噬。';showEnd(false);");
  r=await ev("({t:document.getElementById('endBox').textContent,key:S.endingKey})");
  ok('入魔结局分支',/入 魔/.test(r.t)&&r.key==='demon',JSON.stringify(r));
  await ev("document.getElementById('endOverlay').classList.remove('show');");

  /* 兑换台 */
  await ev("S.sect.contrib=300;S.items={};");
  await ev("openSheet('sect', sectSheetHtml('shop'), '宗门', 'shop')");
  await click('[data-act="sect-exchange"][data-x="2"]');
  r=await ev("({contrib:S.sect.contrib,seal:(S.items[ITEM_INDEX['破禁符']]||0)})");
  ok('贡献兑换破禁符',r.contrib===200&&r.seal===1,JSON.stringify(r));

  /* NPC 论道 */
  await ev("S.stone=500;S.npcFavor={};WORLD_VIEW.detail='';");
  await ev("openSheet('world', worldSheetHtml('npcs'), worldTitle('npcs'), 'npcs')");
  r=await ev("(function(){var b=document.querySelector('[data-act=\"npc-chat\"]');if(!b)return {noBtn:1};b.click();var k=Object.keys(S.npcFavor)[0];return {fav:S.npcFavor[k]||0};})()");
  ok('NPC 论道加好感',r.fav===8,JSON.stringify(r));

  /* 行脚商人 */
  await ev("S.stone=9999;WORLD_VIEW.detail='';");
  await ev("openSheet('world', worldSheetHtml('map'), worldTitle('map'), 'map')");
  r=await ev("(function(){var b=document.querySelector('[data-act=\"world-spot\"][data-e=\"peddler\"]');if(!b)return {has:false};b.click();var bb=document.querySelector('[data-act=\"peddler-buy\"]');if(!bb)return {has:false};bb.click();return {has:true,left:S.items[ITEM_INDEX['聚气丹']]||0};})()");
  ok('行脚商人购物',r.has&&r.left>=1,JSON.stringify(r));
  await click('[data-act="close-sheet"]');

  /* 古迹寻宝 */
  await ev("WORLD_VIEW.detail='';openSheet('world', worldSheetHtml('map'), worldTitle('map'), 'map');");
  r=await ev("(function(){var s0=S.stone;S.lastTreasure=0;var b=document.querySelector('[data-act=\"world-spot\"][data-e=\"treasure\"]');if(!b)return {gain:-999};b.click();return {gain:S.stone-s0};})()");
  ok('古迹寻宝有进益',r.gain>0,'+'+r.gain);

  /* 大字号 */
  await ev("openSheet('keys', keysSheetHtml(), '快捷键', 'keys');");
  r=await ev("(function(){var b=document.querySelector('[data-act=\"toggle-font\"]');if(!b)return {noBtn:1};b.click();return {big:S.bigFont,cls:document.documentElement.classList.contains('big-font')};})()");
  ok('大字号档',r.big===true&&r.cls===true,JSON.stringify(r));
  await ev("(function(){var b=document.querySelector('[data-act=\"toggle-font\"]');if(b)b.click();})()");

  /* 音量滑杆 */
  await ev("openSheet('sound', soundSheetHtml(), '音效', 'sound')");
  r=await ev("(function(){var r=document.querySelector('[data-act=\"sound-vol\"]');if(!r)return {has:false};r.value='0.25';r.dispatchEvent(new Event('change',{bubbles:true}));return {has:true,vol:S.soundVol};})()");
  ok('音量滑杆持久化',r.has&&Math.abs(r.vol-0.25)<0.01,String(r.vol));

  /* title 全覆盖 */
  await click('[data-act="close-sheet"]');
  r=await ev("(function(){var b=[].slice.call(document.querySelectorAll('button[data-act]')),miss=b.filter(function(x){return !x.getAttribute('title')});return miss.length;})()");
  ok('按钮 title 全覆盖',r===0,'缺 '+r);

  const bad=results.filter(x=>!x[1]);
  console.log('\n=== v1.6 全量施工专项 ===');
  results.forEach(x=>console.log((x[1]?'  [OK]   ':'  [FAIL] ')+x[0]+(x[2]?' · '+x[2]:'')));
  console.log('\n通过 '+(results.length-bad.length)+' / '+results.length);
  try{proc.kill();}catch(e){}
  process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
