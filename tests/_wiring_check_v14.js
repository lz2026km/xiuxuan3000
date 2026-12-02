/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.4 接线专项：验证「规划未实施」七项修复真实生效 */
const http=require('http');
const WebSocket=global.WebSocket;
const PORT=9345;
function cdp(m,p,ws){return new Promise((res,rej)=>{const id=++cdp.seq;cdp.pending[id]={res,rej};ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp.seq=0;cdp.pending={};
(async()=>{
  const {spawn}=require('child_process');
  const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',
     '--remote-debugging-port='+PORT,'--user-data-dir=' + path.join(REPO_ROOT, 'cdp_wire'),'about:blank'],{stdio:'ignore'});
  await new Promise(r=>setTimeout(r,1500));
  const list=await new Promise((res,rej)=>http.get('http://127.0.0.1:'+PORT+'/json/list',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)));}).on('error',rej));
  const ws=new WebSocket(list.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&cdp.pending[m.id]){const p=cdp.pending[m.id];delete cdp.pending[m.id];m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}};
  await cdp('Page.enable',{},ws);await cdp('Runtime.enable',{},ws);
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1800));
  async function ev(x){const r=await cdp('Runtime.evaluate',{expression:x,returnByValue:true},ws);if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));return r.result.value;}
  const results=[];function ok(n,c,d){results.push([n,!!c,d||'']);}
  await ev("document.querySelector('[data-act=start-begin]').click()");
  await new Promise(r=>setTimeout(r,400));

  /* 1. speed 接入闭关速度 */
  let r=await ev("(function(){var ai=ARTS.findIndex(function(a){return a[0]==='基础身法'});var c0=cultRate();S.arts.push({id:ai,lv:5});var c1=cultRate();S.arts.pop();return {d:c1-c0,gt:c1>c0};})()");
  ok('身法 speed 接入闭关速度',r.gt,'增速 '+r.d.toFixed(2));

  r=await ev("(function(){var ai=ARTS.findIndex(function(a){return a[0]==='空间挪移'});var c0=cultRate();S.arts.push({id:ai,lv:5});var c1=cultRate();S.arts.pop();return {d:c1-c0,gt:c1>c0};})()");
  ok('高阶身法速度更强',r.gt,'增速 '+r.d.toFixed(2));

  /* 2. mind 接入心魔减免 */
  r=await ev("(function(){var ai=ARTS.findIndex(function(a){return a[0]==='太上忘情录'});S.arts.push({id:ai,lv:5});var d0=S.demon;addDemon(100,'测试');var grew=S.demon-d0;S.demon=d0;S.arts.pop();return {grew:grew,lt:grew<100};})()");
  ok('定力 mind 减免心魔',r.lt,'+100 实增 '+r.grew);

  r=await ev("(function(){var eq=makeEquip(ITEM_INDEX['养魂玉佩'],0,2);S.worn.pendant=eq;var d0=S.demon;addDemon(20,'测试');var grew=S.demon-d0;S.demon=d0;S.worn.pendant=null;return {grew:grew,lt:grew<20};})()");
  ok('养魂玉佩 mind 生效',r.lt,'+20 实增 '+r.grew);

  /* 3. herbGain 接入药材倍率 */
  r=await ev("(function(){var ai=ARTS.findIndex(function(a){return a[0]==='丹霞诀'});var h0=herbGainMul();S.arts.push({id:ai,lv:5});var h1=herbGainMul();S.arts.pop();return {d:h1-h0,gt:h1>h0};})()");
  ok('丹霞诀 herbGain 生效',r.gt,'倍率增 '+r.d.toFixed(2));

  /* 4. stealth 接入历练减伤 */
  r=await ev("(function(){var ai=ARTS.findIndex(function(a){return a[0]==='隐息术'});S.arts.push({id:ai,lv:5});var b=artBonus();S.arts.pop();return {v:b.stealth,gt:b.stealth>0};})()");
  ok('隐息术 stealth 入库',r.gt,'stealth='+r.v);

  /* 5. zoneToken 提前解锁 */
  r=await ev("(function(){var z=zoneById('dongfu');S.realm=1;S.zoneToken=0;var a=zoneUnlocked(z);S.zoneToken=1;var b=zoneUnlocked(z);var c=zoneByToken(z);S.realm=8;S.zoneToken=0;return {no:a,yes:b,by:c,ok:!a&&b&&c};})()");
  ok('秘境令提前解锁一阶秘境',r.ok,JSON.stringify(r));

  r=await ev("(function(){S.realm=1;S.zoneToken=1;startAdventure('dongfu');var left=S.zoneToken;var inZone=S.adv&&S.adv.zone.id==='dongfu';if(S.adv){clearInterval(advTimer);S.adv=null;}S.realm=8;return {left:left,inZone:inZone,ok:left===0&&inZone};})()");
  ok('凭秘境令进入时消耗令牌',r.ok,'余 '+r.left);

  /* 6. 年鉴分页 */
  r=await ev("(function(){var bak=S.evLog;S.evLog=[];for(var i=0;i<130;i++)S.evLog.push({y:i+1,t:1,n:'测试事件'+i,e:''});var h=eventLogSheetHtml('all');S.evLog=bak;SHEET.evpage=1;return {pages:h.indexOf('ev-page')>=0,h1:/3 页/.test(h)};})()");
  ok('年鉴 130 条出现分页',r.pages&&r.h1,JSON.stringify(r));

  /* 7. 天下主线串线 */
  r=await ev("(function(){var m=WORLD_QUESTS.filter(function(q){return q[0]>='mq51'&&q[0]<='mq60';});var names=m.map(function(q){return q[4]}).join(',');return {n:m.length,names:names};})()");
  ok('天下主线 mq51-60 十条',r.n===10,r.names);

  r=await ev("(function(){var ids=['mq51','mq52','mq53','mq54','mq55','mq56','mq57','mq58','mq59','mq60'];var miss=[];for(var i=0;i<ids.length;i++){var t=WORLD_QUESTS.filter(function(q){return q[0]===ids[i]})[0];if(!t)miss.push(ids[i]);}return {miss:miss,ok:miss.length===0};})()");
  ok('天下线十条齐备',r.ok,'缺失 '+r.miss.join(','));

  const bad=results.filter(x=>!x[1]);
  console.log('\n=== v1.4 接线专项 ===');
  results.forEach(x=>console.log((x[1]?'  [OK]   ':'  [FAIL] ')+x[0]+(x[2]?' · '+x[2]:'')));
  console.log('通过 '+(results.length-bad.length)+' / '+results.length);
  try{proc.kill();}catch(e){}
  process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
