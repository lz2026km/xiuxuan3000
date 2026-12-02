/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.4.2 3D 舆图专项：渲染 / 节点点击 / 拖拽 / 缩放 / 模式切换 / 视口 */
const http=require('http');
const WebSocket=global.WebSocket;
const PORT=9346;
function cdp(m,p,ws){return new Promise((res,rej)=>{const id=++cdp.seq;cdp.pending[id]={res,rej};ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp.seq=0;cdp.pending={};
(async()=>{
  const {spawn}=require('child_process');
  const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',
     '--remote-debugging-port='+PORT,'--user-data-dir=' + path.join(REPO_ROOT, 'cdp_w3d'),'about:blank'],{stdio:'ignore'});
  await new Promise(r=>setTimeout(r,1500));
  const list=await new Promise((res,rej)=>http.get('http://127.0.0.1:'+PORT+'/json/list',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)));}).on('error',rej));
  const ws=new WebSocket(list.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&cdp.pending[m.id]){const p=cdp.pending[m.id];delete cdp.pending[m.id];m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}};
  await cdp('Page.enable',{},ws);await cdp('Runtime.enable',{},ws);
  const results=[];function ok(n,c,d){results.push([n,!!c,d||'']);}
  async function ev(x){const r=await cdp('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true},ws);if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));return r.result.value;}
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1800));
  /* 复用的 user-data-dir 可能带旧存档：清掉后重载，确保落在入道页 */
  if(!(await ev("!!document.querySelector('[data-act=start-begin]')"))){
    await ev("try{localStorage.clear()}catch(e){}");
    await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
    await new Promise(r=>setTimeout(r,1800));
  }
  await ev("document.querySelector('[data-act=start-begin]').click()");
  await new Promise(r=>setTimeout(r,400));

  /* 3D 默认渲染 */
  await ev("document.querySelector('#worldBtn').click()");
  await new Promise(r=>setTimeout(r,350));
  let r=await ev("({scene:!!document.querySelector('#w3dScene'),plates:document.querySelectorAll('.w3d-plate').length,nodes:document.querySelectorAll('.w3d-plate .sect-node').length,stage:!!document.getElementById('w3dStage')})");
  ok('3D 场景渲染',r.scene&&r.stage,JSON.stringify(r));
  ok('3D 五大域板块',r.plates===5,String(r.plates));
  ok('3D 五十门派节点',r.nodes===50,String(r.nodes));

  /* 节点可点击 → 门派详情 */
  await ev("document.querySelector('.w3d-plate .sect-node').click()");
  await new Promise(r=>setTimeout(r,250));
  ok('3D 节点点击开门派详情',await ev("/背景设定/.test(document.querySelector('#sheetBody').textContent)"));

  /* 返回舆图仍是 3D，拖拽改变视角 */
  await ev("document.querySelector('[data-act=world-back]').click()");
  await new Promise(r=>setTimeout(r,250));
  r=await ev("(function(){var st=document.getElementById('w3dStage');var b=st.getBoundingClientRect();var sx=b.left+b.width/2, sy=b.top+b.height/2;function fire(type,x,y){var e=new PointerEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:1});st.dispatchEvent(e);}fire('pointerdown',sx,sy);fire('pointermove',sx+90,sy-20);fire('pointerup',sx+90,sy-20);/* 真实浏览器在拖拽后会派发一记余波 click，此处手动补发以消费拦截标志 */st.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));var ry=WORLD_VIEW.ry;var sc=document.getElementById('w3dScene');var tf=getComputedStyle(sc).transform;return {ry:ry,tf:tf!==''&&tf!=='none'};})()");
  ok('拖拽改变旋转角',r.ry!==0&&r.tf,'ry='+r.ry);

  /* 滚轮缩放 */
  r=await ev("(function(){var st=document.getElementById('w3dStage');var b=st.getBoundingClientRect();st.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:b.left+50,clientY:b.top+50,deltaY:-120}));return {z:WORLD_VIEW.zoom,gt:WORLD_VIEW.zoom>1};})()");
  ok('滚轮缩放生效',r.gt,'zoom='+r.z);

  /* 复位 */
  await ev("(function(){var b=[].slice.call(document.querySelectorAll('[data-act=w3d-reset]'))[0];b.click();})()");
  ok('复位视角',await ev("WORLD_VIEW.rx===58&&WORLD_VIEW.ry===0&&WORLD_VIEW.zoom===1"));

  /* 板块点击域志 */
  await ev("document.querySelector('.w3d-plate').click()");
  await new Promise(r=>setTimeout(r,250));
  ok('板块点击开域志',await ev("/特色体系/.test(document.querySelector('#sheetBody').textContent)"));

  /* 切平面图 → 节点仍在；切回 3D */
  await ev("document.querySelector('[data-act=world-back]').click()");
  await new Promise(r=>setTimeout(r,250));
  await ev("(function(){var b=[].slice.call(document.querySelectorAll('[data-act=w3d-mode]'))[0];b.click();})()");
  await new Promise(r=>setTimeout(r,300));
  r=await ev("({map:!!document.querySelector('.world-map'),nodes:document.querySelectorAll('.world-map .sect-node').length})");
  ok('平面图切换可用',r.map&&r.nodes===50,JSON.stringify(r));
  await ev("(function(){var b=[].slice.call(document.querySelectorAll('[data-act=w3d-mode]'))[0];b.click();})()");
  await new Promise(r=>setTimeout(r,300));
  ok('切回 3D 正常',await ev("!!document.getElementById('w3dScene')"));

  /* 自动旋转开关 */
  await ev("(function(){var b=[].slice.call(document.querySelectorAll('[data-act=w3d-spin]'))[0];b.click();})()");
  await new Promise(r=>setTimeout(r,300));
  r=await ev("({spin:WORLD_VIEW.spin,ry:WORLD_VIEW.ry})");
  ok('自动旋转开启',r.spin===true,'ry='+r.ry);
  await ev("document.querySelector('[data-act=close-sheet]').click()");
  await new Promise(r=>setTimeout(r,150));
  ok('关面板停止旋转',await ev("typeof W3D_SPIN_TIMER!=='undefined'&&W3D_SPIN_TIMER===null"));

  /* 显眼按钮 */
  r=await ev("(function(){var b=document.querySelector('#worldBtn');return {has:!!b,anim:getComputedStyle(b).animationName};})()");
  ok('主界面大世界按钮有呼吸光',r.has&&/worldBreathe/.test(r.anim),r.anim);

  /* 多视口无溢出（3D 模式开着） */
  await ev("document.querySelector('#worldBtn').click()");
  await new Promise(r=>setTimeout(r,300));
  /* v1.8：加入 2K / 超宽 / 4K 视口矩阵 */
  const viewports=[[3840,2160],[3440,1440],[2560,1440],[1920,1080],[1440,900],[800,600],[640,360],[390,844],[320,568]];
  const overflow=[];
  for(const [w,h] of viewports){
    await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false},ws);
    await new Promise(r=>setTimeout(r,150));
    const rr=await ev("({sw:document.documentElement.scrollWidth,iw:window.innerWidth})");
    if(rr.sw>rr.iw+1) overflow.push(w+'x'+h+':'+rr.sw+'>'+rr.iw);
  }
  ok('9 视口 3D 舆图无横向溢出',overflow.length===0,overflow.join(' '));
  await cdp('Emulation.clearDeviceMetricsOverride',{},ws);

  const bad=results.filter(x=>!x[1]);
  console.log('\n=== 3D 舆图专项 ===');
  results.forEach(x=>console.log((x[1]?'  [OK]   ':'  [FAIL] ')+x[0]+(x[2]?' · '+x[2]:'')));
  console.log('通过 '+(results.length-bad.length)+' / '+results.length);
  try{proc.kill();}catch(e){}
  process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
