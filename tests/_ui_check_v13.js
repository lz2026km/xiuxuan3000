/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.3 浏览器 UI 实测：升级点呈现 + 交互 + 多视口 */
const fs=require('fs');
const CDP_PORT=9338;
const http=require('http');
function cdp(method,params,ws){
  return new Promise((resolve,reject)=>{
    const id=++cdp.seq;
    const pending=cdp.pending;
    pending[id]={resolve,reject};
    ws.send(JSON.stringify({id,method,params}));
  });
}
cdp.seq=0;cdp.pending={};
const WebSocket=global.WebSocket;

async function main(){
  const {spawn}=require('child_process');
  const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
  const userDir=path.join(REPO_ROOT, 'cdp_v13');
  const proc=spawn(chrome,['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage',
    '--no-proxy-server','--remote-debugging-port='+CDP_PORT,'--user-data-dir='+userDir,
    'about:blank'],{stdio:'ignore',detached:false});
  await new Promise(r=>setTimeout(r,1500));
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
    if(m.id&&cdp.pending[m.id]){const p=cdp.pending[m.id];delete cdp.pending[m.id];m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);}
  };
  await cdp('Page.enable',{},ws);
  await cdp('Runtime.enable',{},ws);
  const file='file:///' + path.join(REPO_ROOT, 'out', 'game.html');
  await cdp('Page.navigate',{url:file},ws);
  await new Promise(r=>setTimeout(r,1800));
  async function ev(expr){
    const r=await cdp('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true},ws);
    if(r.exceptionDetails) throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));
    return r.result.value;
  }
  const results=[];
  function ok(n,c,d){results.push({n,c, d:d||''});}

  /* 入道：等待起始按钮出现后点击 */
  for(var wi=0;wi<20;wi++){
    var ready=await ev("!!document.querySelector('[data-act=start-begin]')");
    if(ready) break;
    await new Promise(r=>setTimeout(r,200));
  }
  console.log('[stage] 入道按钮就绪，点击');
  await ev("document.querySelector('[data-act=start-begin]').click()");
  await new Promise(r=>setTimeout(r,700));
  console.log('[stage] 入道完成，S='+await ev("typeof S!=='undefined' && !!S"));

  let r=await ev("({has:!!document.querySelector('#hUpgrade'),val:document.querySelector('#hUpgrade')&&document.querySelector('#hUpgrade').textContent,dot:!!document.querySelector('#foundationBtn.has-points'),btn:!!document.querySelector('#foundationBtn')})");
  ok('HUD 升级点元素存在',r.has,JSON.stringify(r));
  ok('HUD 初始显示 5000',r.val==='5000','实际 '+r.val);
  ok('道基按钮存在',r.btn);
  ok('道基按钮有可升级提示',r.dot);

  /* 打开道基面板 */
  console.log('[stage] 道基按钮存在='+await ev("!!document.querySelector('#foundationBtn')"));
  await ev("document.querySelector('#foundationBtn').click()");
  await new Promise(r=>setTimeout(r,400));
  r=await ev("({show:document.querySelector('#sheetWrap').classList.contains('show'),title:document.querySelector('#sheetTitle').textContent,btns:document.querySelectorAll('[data-act=up-foundation]').length,pts:document.querySelector('#fndPoints')&&document.querySelector('#fndPoints').textContent})");
  ok('道基面板可打开',r.show,JSON.stringify(r));
  ok('面板标题正确',/道基/.test(r.title),r.title);
  ok('面板四脉按钮',r.btns===4,'实际 '+r.btns);
  ok('面板显示余额',r.pts==='5000','实际 '+r.pts);

  /* 点击强化 */
  console.log('[stage] 面板show='+await ev("document.querySelector('#sheetWrap').classList.contains('show')"));
  console.log('[stage] 强化按钮数='+await ev("document.querySelectorAll('[data-act=up-foundation]').length"));
  await ev("document.querySelectorAll('[data-act=up-foundation]')[0].click()");
  await new Promise(r=>setTimeout(r,400));
  r=await ev("({pts:document.querySelector('#fndPoints')&&document.querySelector('#fndPoints').textContent,hud:document.querySelector('#hUpgrade').textContent,state:S.upgradePoints,lv:S.foundation.atk})");
  ok('强化后面板余额同步',r.pts==='4980','面板 '+r.pts);
  ok('强化后 HUD 同步',r.hud==='4980','HUD '+r.hud);
  ok('强化后状态一致',r.state===4980,'状态 '+r.state);
  ok('强化后等级+1',r.lv===1,'等级 '+r.lv);

  /* 保存读档 */
  await ev("saveGame(true)");
  await ev("(function(){var b=document.querySelector('[data-act=save]');if(b)b.click();})()");
  await new Promise(r=>setTimeout(r,300));
  r=await ev("(function(){var raw=localStorage.getItem(slotKey(S.saveSlot||1));var o=JSON.parse(raw);return {pts:o.upgradePoints,fnd:o.foundation&&o.foundation.atk};})()");
  ok('持久化升级点',r.pts===4980,'实际 '+r.pts);
  ok('持久化道基等级',r.fnd===1,'实际 '+r.fnd);

  /* 多视口无溢出 */
  const viewports=[[320,568],[360,740],[414,896],[640,360],[768,1024],[1280,720]];
  for(const [w,h] of viewports){
    await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false},ws);
    await new Promise(r=>setTimeout(r,250));
    const o=await ev("(function(){var b=document.body;var sw=document.querySelector('#sheetWrap');return {ow:b.scrollWidth,cw:b.clientWidth,sh:sw&&sw.getBoundingClientRect().height,vh:window.innerHeight};})()");
    ok('视口 '+w+'x'+h+' 无横向溢出',o.ow<=o.cw+2,'scroll '+o.ow+' client '+o.cw);
  }
  await cdp('Emulation.clearDeviceMetricsOverride',{},ws);

  /* 错误审计 */
  const errs=await ev("(window.__errs||[]).length");
  ok('无 JS 运行时错误',errs===0,'实际 '+errs);

  let pass=0,fail=0;
  results.forEach(x=>{x.c?pass++:fail++;});
  console.log('\n====================================================');
  console.log('v1.3 浏览器实测：通过 '+pass+' 项，失败 '+fail+' 项');
  if(fail){console.log('\n失败明细：');results.filter(x=>!x.c).forEach(x=>console.log('  ✗ '+x.n+(x.d?'  → '+x.d:'')));}
  console.log('====================================================');
  ws.close();proc.kill();
  process.exit(fail?1:0);
}
main().catch(e=>{console.error('FATAL',e.message);process.exit(2);});
