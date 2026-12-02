/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.5.2 专项验收：音效骨架 / 生涯统计 / 入门指南 / 装备对比 */
const http=require('http');
const WebSocket=global.WebSocket;
const PORT=9360;
function cdp(m,p,ws){return new Promise((res,rej)=>{const id=++cdp.seq;cdp.pending[id]={res,rej};ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp.seq=0;cdp.pending={};
(async()=>{
  const {spawn}=require('child_process');
  const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server','--autoplay-policy=no-user-gesture-required',
     '--remote-debugging-port='+PORT,'--user-data-dir=' + path.join(REPO_ROOT, 'cdp_v152'),'about:blank'],{stdio:'ignore'});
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
  async function clickAct(act,attr){await ev("(function(){var b=document.querySelector('[data-act=\""+act+"\"]"+(attr?'['+attr+']':'')+"');if(b)b.click();})()");await new Promise(r=>setTimeout(r,250));}

  await ev("try{localStorage.clear()}catch(e){}");
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1500));
  await ev("document.querySelector('[data-act=start-begin]').click()");
  await new Promise(r=>setTimeout(r,400));

  /* 音效系统 */
  let r=await ev("({muted:S.soundMuted,vol:S.soundVol,fn:typeof sfxPlay})");
  ok('音效偏好入档',r.muted===false&&r.vol===0.6&&r.fn==='function',JSON.stringify(r));
  await ev("audioInit()");
  r=await ev("({ctx:!!(AUDIO.ctx)})");
  ok('AudioContext 已创建',r.ctx);
  r=await ev("(function(){sfxPlay('break');return true;})()");
  ok('突破音效可调用',r===true);
  r=await ev("(function(){S.soundMuted=true;var called=false;var orig=tone;window.__t=tone;tone=function(){called=true;return orig.apply(this,arguments);};sfxPlay('break');tone=window.__t;return {mutedBlocks:!called};})()");
  ok('静音阻断发声',r.mutedBlocks);
  await ev("(function(){S.soundMuted=false;renderHUD();})()");
  r=await ev("document.getElementById('hSoundIcon').textContent");
  ok('静音芯片图标切换',r==='🔊',r);
  await clickAct('toggle-sound');
  r=await ev("({muted:S.soundMuted,icon:document.getElementById('hSoundIcon').textContent,persist:(function(){var o=JSON.parse(localStorage.getItem(slotKey(S.saveSlot)));return o.soundMuted;})()})");
  ok('点击芯片静音并持久化',r.muted===true&&r.icon==='🔇'&&r.persist===true,JSON.stringify(r));
  await clickAct('toggle-sound');
  r=await ev("S.soundMuted");
  ok('再点恢复',r===false);

  /* 音效试听面板 */
  await ev("openSheet('sound', soundSheetHtml(), '闻声 · 音效试听')");
  r=await ev("(function(){var btns=document.querySelectorAll('[data-act=sfx-test]').length;var t=document.querySelector('#sheetBody').textContent;return {btns:btns,ok:/Web Audio/.test(t)};})()");
  ok('音效试听面板',r.btns>=6&&r.ok,JSON.stringify(r));

  /* 生涯统计 */
  await ev("(function(){S.stats.kills=42;S.stats.brews=7;S.worldSeen.east01=1;S.worldNpcMet.n001=1;checkAchv();})()");
  await ev("openSheet('evlog', eventLogSheetHtml('life'), '岁月 · 事件年鉴', 'life')");
  r=await ev("(function(){var t=document.querySelector('#sheetBody').textContent;return {kills:/42/.test(t),brews:/7/.test(t),achv:/成就/.test(t),seen:/到访/.test(t),met:/结识/.test(t)};})()");
  ok('生涯统计六要素',r.kills&&r.brews&&r.achv&&r.seen&&r.met,JSON.stringify(r));
  r=await ev("(function(){var tab=[].slice.call(document.querySelectorAll('[data-act=\"tab\"]')).some(function(e){return e.textContent.indexOf('生涯')>=0;});return tab;})()");
  ok('年鉴出现「生涯」页签',r===true);
  r=await ev("(function(){S.items[0]=3;var o=JSON.parse(JSON.stringify(S));localStorage.setItem(slotKey(S.saveSlot),JSON.stringify(o));loadGame();return typeof S.stats.brews;})()");
  ok('brews 旧档兼容',r==='number',String(r));

  /* 入门指南 */
  await ev("openSheet('guide', guideSheetHtml(), '修行指南 · 入门')");
  r=await ev("(function(){var t=document.querySelector('#sheetBody').textContent;return {s1:/入门四步/.test(t),s2:/五域大世界/.test(t),s3:/常见问题/.test(t),link:!!document.querySelector('#sheetBody [data-act=open-keys]')};})()");
  ok('入门指南三节+跳转',r.s1&&r.s2&&r.s3&&r.link,JSON.stringify(r));
  await ev("(function(){var b=document.querySelector('[data-act=close-sheet]');if(b)b.click();})()");
  r=await ev("document.getElementById('guideBar').textContent.indexOf('指南')>=0");
  ok('引导条含指南入口',r===true);
  await clickAct('open-guide');
  r=await ev("document.querySelector('#sheetTitle').textContent");
  ok('引导条可开指南',/入门/.test(r),r);

  /* 装备对比 */
  await ev("(function(){S.items={};S.equip=[];var a=makeEquip(42,0,1);a.atk=30;a.def=10;S.equip.push(a);var b=makeEquip(42,0,2);b.atk=25;b.def=15;S.equip.push(b);S.items[42]=2;})()");
  await clickAct('open','data-sheet="bag"');
  r=await ev("(function(){var cards=[].slice.call(document.querySelectorAll('#sheetBody .card[data-tip]'));var withCmp=cards.filter(function(t){return /对比/.test(t.getAttribute('data-tip'))});window.__cards=cards.map(function(c){return c.textContent.slice(0,10);});return {tips:cards.length,withCmp:withCmp.length,equipN:S.equip.length,info:cards.map(function(c){return c.textContent.slice(0,8)+'|'+(c.getAttribute('data-tip')||'').slice(0,150);})};})()");
  ok('装备卡差值对比浮层',r.tips>=2&&r.withCmp>=1,JSON.stringify(r));

  /* 回归检查：按钮提示全覆盖仍成立 */
  await ev("(function(){var b=document.querySelector('[data-act=close-sheet]');if(b)b.click();})()");
  r=await ev("(function(){var b=[].slice.call(document.querySelectorAll('button[data-act]')),miss=b.filter(function(x){return !x.getAttribute('title')});return {miss:miss.length,sample:miss.slice(0,4).map(function(x){return x.getAttribute('data-act')})};})()");
  ok('新按钮 title 全覆盖',r.miss===0,JSON.stringify(r));

  const bad=results.filter(x=>!x[1]);
  console.log('\n=== v1.5.2 专项验收 ===');
  results.forEach(x=>console.log((x[1]?'  [OK]   ':'  [FAIL] ')+x[0]+(x[2]?' · '+x[2]:'')));
  console.log('\n通过 '+(results.length-bad.length)+' / '+results.length);
  try{proc.kill();}catch(e){}
  process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
