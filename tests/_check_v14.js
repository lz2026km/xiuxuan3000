/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.4 专项验收：五域大世界 / 门派 / 任务 / NPC / 悬浮提示 / 响应式 */
const fs=require('fs');
const CDP_PORT=9341;
const http=require('http');
const WebSocket=global.WebSocket;

function cdp(method,params,ws){
  return new Promise((resolve,reject)=>{
    const id=++cdp.seq;
    cdp.pending[id]={resolve,reject};
    ws.send(JSON.stringify({id,method,params}));
  });
}
cdp.seq=0;cdp.pending={};

async function main(){
  const {spawn}=require('child_process');
  const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
  const userDir=path.join(REPO_ROOT, 'cdp_v14');
  const proc=spawn(chrome,['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage',
    '--no-proxy-server','--remote-debugging-port='+CDP_PORT,'--user-data-dir='+userDir,
    'about:blank'],{stdio:'ignore',detached:false});
  await new Promise(r=>setTimeout(r,1600));
  const list=await new Promise((resolve,reject)=>{
    http.get('http://127.0.0.1:'+CDP_PORT+'/json/list',res=>{
      let d='';res.on('data',c=>d+=c);res.on('end',()=>resolve(JSON.parse(d)));
    }).on('error',reject);
  });
  const page=list.find(x=>x.type==='page');
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  ws.onmessage=(ev)=>{
    const m=JSON.parse(ev.data);
    if(m.id&&cdp.pending[m.id]){
      const p=cdp.pending[m.id];delete cdp.pending[m.id];
      m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);
    }
  };
  await cdp('Page.enable',{},ws);
  await cdp('Runtime.enable',{},ws);
  const target=process.argv[2]||'file:///' + path.join(REPO_ROOT, 'out', 'game_v14.html');
  await cdp('Page.navigate',{url:target},ws);
  await new Promise(r=>setTimeout(r,2000));
  async function ev(expr){
    const r=await cdp('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true},ws);
    if(r.exceptionDetails) throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));
    return r.result.value;
  }
  const results=[];
  function ok(n,c,d){results.push({n,c:!!c,d:d||''});}

  /* 入道 */
  for(let i=0;i<20;i++){
    if(await ev("!!document.querySelector('[data-act=start-begin]')")) break;
    await new Promise(r=>setTimeout(r,200));
  }
  await ev("document.querySelector('[data-act=start-begin]').click()");
  await new Promise(r=>setTimeout(r,500));
  console.log('  [DBG] typeof WORLD_VIEW=',await ev("typeof WORLD_VIEW"),'TABS=',await ev("typeof WORLD_TABS"),'worldSects=',await ev("typeof worldSects"),'BTN_TIPS=',await ev("typeof BTN_TIPS"),'audio=',await ev("typeof sfxPlay"),'buildInfo=',await ev("typeof __BUILD_INFO"));

  /* ---------------- 数据层 ---------------- */
  let r=await ev("({v:GAME_VERSION,regions:WORLD_REGIONS.length,sects:WORLD_SECTS.length,qs:WORLD_QUESTS.length,a:WORLD_NPCS_A.length,b:WORLD_NPCS_B.length})");
  ok('版本号格式正常',/^v\d+(\.\d+)*$/.test(r.v),r.v);
  ok('五域 5 条',r.regions===5,String(r.regions));
  ok('门派 50 条',r.sects===50,String(r.sects));
  ok('世界任务 160 条',r.qs===160,String(r.qs));
  ok('NPC 500 条',r.a+r.b===500,r.a+'+'+r.b);

  r=await ev("(function(){var m=WORLD_QUESTS.filter(function(q){return q[1]==='main'}),s=WORLD_QUESTS.filter(function(q){return q[1]==='side'});return {m:m.length,s:s.length};})()");
  ok('主线 60 / 支线 100',r.m===60&&r.s===100,r.m+'/'+r.s);

  r=await ev("(function(){var a=WORLD_NPCS_A.concat(WORLD_NPCS_B),n={},d=0;a.forEach(function(x){if(n[x[1]])d++;n[x[1]]=1;});return {uniq:Object.keys(n).length,d:d};})()");
  ok('NPC 姓名无重复',r.d===0,'唯一 '+r.uniq+'，重复 '+r.d);

  r=await ev("(function(){var ids={},d=0;WORLD_SECTS.forEach(function(s){if(ids[s.id])d++;ids[s.id]=1;});return d;})()");
  ok('门派 ID 无重复',r===0,String(r));

  r=await ev("(function(){var all=SECT_QUESTS.concat(SECT_QUESTS_V3).map(function(q){return q[0]}),d=0;WORLD_QUESTS.forEach(function(q){if(all.indexOf(q[4])>=0)d++;});return d;})()");
  ok('世界任务名不与宗门任务重名',r===0,'重名 '+r);

  r=await ev("({seen:S.worldSeen,tracked:S.worldTracked,met:S.worldNpcMet})");
  ok('状态含大世界三字段',typeof r.seen==='object'&&Array.isArray(r.tracked)&&typeof r.met==='object',JSON.stringify(r));

  /* ---------------- 大世界按钮与面板 ---------------- */
  r=await ev("(function(){var b=document.querySelector('#worldBtn');return {has:!!b,title:b&&b.getAttribute('title'),label:b&&b.querySelector('.lb')&&b.querySelector('.lb').textContent};})()");
  ok('大世界按钮存在',r.has,JSON.stringify(r));
  ok('大世界按钮有悬浮说明',!!r.title&&r.title.length>6,r.title);
  ok('按钮文案为大世界',/世界/.test(r.label||''),r.label);

  await ev("openSheet('world', worldSheetHtml('map'), worldTitle('map'), 'map')");
  await new Promise(r=>setTimeout(r,350));
  r=await ev("({show:document.querySelector('#sheetWrap').classList.contains('show'),title:document.querySelector('#sheetTitle').textContent,nodes:document.querySelectorAll('.sect-node').length,blobs:document.querySelectorAll('.realm-blob').length})");
  ok('大世界面板可打开',r.show,JSON.stringify(r));
  ok('面板标题正确',/大世界/.test(r.title),r.title);
  ok('地图五域区块',r.blobs===5,String(r.blobs));
  ok('地图 50 门派节点',r.nodes===50,String(r.nodes));

  /* 门派详情 */
  r=await ev("(function(){var n=document.querySelector('.sect-node');if(!n)return {noNode:1,html:document.querySelector('#sheetBody').innerHTML.slice(0,120)};n.click();return {clicked:1};})()");
  if(r.noNode){ console.log('  [DBG] 节点缺失:',JSON.stringify(r.html),'wrap:',await ev("document.getElementById('sheetWrap').className"),'keys:',await ev("SHEET.key+'/'+SHEET.tab+' world='+typeof worldSheetHtml")); }
  await new Promise(r=>setTimeout(r,250));
  r=await ev("({txt:document.querySelector('#sheetBody').textContent,back:!!document.querySelector('[data-act=world-back]')})");
  ok('门派详情可打开',/背景设定/.test(r.txt)&&/代表故事/.test(r.txt),r.txt.slice(0,40));
  ok('详情有返回入口',r.back);
  await ev("document.querySelector('[data-act=world-back]').click()");
  await new Promise(r=>setTimeout(r,200));
  ok('返回舆图',await ev("document.querySelectorAll('.sect-node').length===50"));

  /* 域志 */
  await ev("document.querySelector('[data-act=world-region-info]').click()");
  await new Promise(r=>setTimeout(r,250));
  ok('域志可打开',await ev("/特色体系/.test(document.querySelector('#sheetBody').textContent)"));
  await ev("document.querySelector('[data-act=world-back]').click()");
  await new Promise(r=>setTimeout(r,200));

  /* 门派志 + 分页 */
  await ev("(function(){var t=[].slice.call(document.querySelectorAll('[data-act=world-tab]'));var x=t.filter(function(e){return e.getAttribute('data-t')==='sects'})[0];if(x)x.click();})()");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("({cards:document.querySelectorAll('.wt-card').length,pager:document.querySelectorAll('[data-act=world-page]').length,title:document.querySelector('#sheetTitle').textContent})");
  ok('门派志每页 10 条',r.cards===10,String(r.cards));
  ok('门派志有分页',r.pager>=4,String(r.pager));
  ok('门派志标题',/门派志/.test(r.title),r.title);

  /* 地域筛选 */
  await ev("(function(){var t=[].slice.call(document.querySelectorAll('[data-act=world-region]'));var x=t.filter(function(e){return e.getAttribute('data-r')==='north'})[0];if(x)x.click();})()");
  await new Promise(r=>setTimeout(r,250));
  ok('地域筛选生效',await ev("document.querySelectorAll('.wt-card').length===10 && /北域/.test(document.querySelector('#sheetBody').textContent)"));

  /* 天下任务 + 追踪 */
  await ev("(function(){var t=[].slice.call(document.querySelectorAll('[data-act=world-tab]'));var x=t.filter(function(e){return e.getAttribute('data-t')==='quests'})[0];if(x)x.click();})()");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("({cards:document.querySelectorAll('.wt-q').length,grid:document.querySelectorAll('.wt-q-grid').length,txt:document.querySelector('#sheetBody').textContent})");
  ok('任务每页 12 条',r.cards===12,String(r.cards));
  ok('任务四要素齐备',r.grid===12&&/触发/.test(r.txt)&&/奖励方向/.test(r.txt),String(r.grid));
  const before=await ev("S.worldTracked.length");
  await ev("document.querySelector('[data-act=world-track]').click()");
  await new Promise(r=>setTimeout(r,250));
  const after=await ev("S.worldTracked.length");
  ok('任务追踪可切换',after===before+1,before+'→'+after);

  /* 人物志 */
  await ev("(function(){var t=[].slice.call(document.querySelectorAll('[data-act=world-tab]'));var x=t.filter(function(e){return e.getAttribute('data-t')==='npcs'})[0];if(x)x.click();})()");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("({cards:document.querySelectorAll('.wt-npc').length,txt:document.querySelector('#sheetBody').textContent})");
  ok('人物志每页 20 条',r.cards===20,String(r.cards));
  ok('人物六要素齐备',/所属/.test(r.txt)&&/性情/.test(r.txt)&&/关联/.test(r.txt));
  const met0=await ev("Object.keys(S.worldNpcMet).length");
  await ev("document.querySelector('[data-act=world-npc]').click()");
  await new Promise(r=>setTimeout(r,250));
  ok('人物结识可标记',await ev("Object.keys(S.worldNpcMet).length")===met0+1);

  /* ---------------- 按钮悬浮提示 ---------------- */
  await ev("document.querySelector('[data-act=close-sheet]').click()");
  await new Promise(r=>setTimeout(r,180));
  r=await ev("(function(){var b=[].slice.call(document.querySelectorAll('button[data-act]')),miss=b.filter(function(x){return !x.getAttribute('title')});return {total:b.length,miss:miss.length,sample:miss.slice(0,5).map(function(x){return x.getAttribute('data-act')})};})()");
  ok('全部按钮有悬浮提示',r.miss===0,'共 '+r.total+' 个，缺 '+r.miss+' '+r.sample.join(','));

  /* 功法卡片悬浮详情 */
  await ev("document.querySelector('[data-sheet=arts]').click()");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("({tips:document.querySelectorAll('#sheetBody [data-tip]').length,arts:document.querySelectorAll('[data-act=learn-art],[data-act=up-art]').length})");
  ok('功法卡片挂上悬浮详情',r.tips>=r.arts&&r.tips>0,r.tips+'/'+r.arts);
  r=await ev("(function(){var e=document.querySelector('#sheetBody [data-tip]');if(!e)return {ok:false};var ev=document.createEvent('MouseEvents');ev.initEvent('mouseover',true,true);e.dispatchEvent(ev);var f=document.querySelector('#wtipFloat');return {ok:!!f&&f.style.display==='block'&&/效果/.test(f.innerHTML)};})()");
  ok('悬浮详情浮层可显示',r.ok,JSON.stringify(r));

  /* 丹药卡片悬浮详情 */
  await ev("document.querySelector('[data-sheet=market]').click()");
  await new Promise(r=>setTimeout(r,250));
  ok('丹药/道具卡片挂上悬浮详情',await ev("document.querySelectorAll('#sheetBody [data-tip]').length>20"));

  /* ---------------- 响应式 ---------------- */
  await ev("document.querySelector('[data-act=close-sheet]').click()");
  const viewports=[[1440,900],[1024,768],[800,600],[640,360],[480,800],[390,844],[360,640],[320,568],[319,480]];
  const overflow=[];
  for(const [w,h] of viewports){
    await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false},ws);
    await new Promise(r=>setTimeout(r,140));
    const rr=await ev("({sw:document.documentElement.scrollWidth,iw:window.innerWidth,world:!!document.querySelector('#worldBtn')})");
    if(rr.sw>rr.iw+1) overflow.push(w+'x'+h+':'+rr.sw+'>'+rr.iw);
  }
  ok('9 种视口无横向溢出',overflow.length===0,overflow.join(' '));
  await cdp('Emulation.clearDeviceMetricsOverride',{},ws);

  /* ---------------- 旧档兼容 ---------------- */
  r=await ev("(function(){var o=JSON.parse(JSON.stringify(S));delete o.worldSeen;delete o.worldTracked;delete o.worldNpcMet;localStorage.setItem('xiuxian_sim_save_v2',JSON.stringify(o));loadGame(true);return {a:typeof S.worldSeen,b:Array.isArray(S.worldTracked),c:typeof S.worldNpcMet};})()");
  ok('旧档补齐大世界字段',r.a==='object'&&r.b&&r.c==='object',JSON.stringify(r));

  /* ---------------- 汇总 ---------------- */
  const bad=results.filter(x=>!x.c);
  console.log('\n=== v1.4 专项验收 ===');
  results.forEach(x=>console.log((x.c?'  [OK]   ':'  [FAIL] ')+x.n+(x.d?' · '+x.d:'')));
  console.log('\n通过 '+(results.length-bad.length)+' / '+results.length+'，失败 '+bad.length);
  try{ proc.kill(); }catch(e){}
  process.exit(bad.length?1:0);
}
main().catch(e=>{ console.error(e); process.exit(1); });
