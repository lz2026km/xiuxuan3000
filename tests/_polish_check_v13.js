/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.3 精品化验收：字体层级 / 响应式 / 按钮状态 / 动画 / 配色对比 */
const fs=require('fs'),http=require('http');
const {spawn}=require('child_process');
const WebSocket=global.WebSocket;
const PORT=9352;
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE=path.join(REPO_ROOT, 'cdp_v13_polish_')+Date.now();
let seq=0;const pending={};
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

async function main(){
  const proc=spawn(CHROME,['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage',
    '--no-proxy-server','--remote-debugging-port='+PORT,'--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await sleep(1600);
  const list=await new Promise((res,rej)=>http.get('http://127.0.0.1:'+PORT+'/json/list',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)));}).on('error',rej));
  const page=list.find(x=>x.type==='page');
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(m.id&&pending[m.id]){const p=pending[m.id];delete pending[m.id];m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}};
  function send(method,params){const id=++seq;return new Promise((res,rej)=>{pending[id]={res,rej};ws.send(JSON.stringify({id,method,params:params||{}}));setTimeout(()=>{if(pending[id]){delete pending[id];rej(new Error('timeout '+method));}},20000);});}
  async function ev(expr){const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}
  await send('Page.enable',{});await send('Runtime.enable',{});
  await send('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')});
  await sleep(1800);
  for(let i=0;i<20;i++){if(await ev("!!document.querySelector('[data-act=start-begin]')"))break;await sleep(200);}
  await ev("document.querySelector('[data-act=start-begin]').click()");await sleep(700);

  const R=[];function ok(n,c,d){R.push({n,c,d:d||''});}

  /* A. 字体层级达标（用户明确要求） */
  const fonts=await ev(`(function(){
    function fs(sel){var e=document.querySelector(sel);return e?parseFloat(getComputedStyle(e).fontSize):null;}
    function lh(sel){var e=document.querySelector(sel);if(!e)return null;var s=getComputedStyle(e);return parseFloat(s.lineHeight)/parseFloat(s.fontSize);}
    return {
      body:fs('body'), bodyLh:lh('body'),
      note:fs('.note'), cardD:fs('.card .d'), row:fs('.row'),
      h2:fs('#sheetTitle'),
      btn:fs('.btn'),
      chip:fs('.hchip'),
      hint:fs('#hint')
    };
  })()`);
  ok('body 正文 ≥17px',fonts.body>=17,'实际 '+fonts.body);
  ok('body 行高 ≥1.9',fonts.bodyLh>=1.9,'实际 '+fonts.bodyLh);
  ok('.note 正文 ≥16px',fonts.note===null||fonts.note>=16,'实际 '+fonts.note);
  ok('.row ≥17px',fonts.row===null||fonts.row>=17,'实际 '+fonts.row);
  ok('.btn ≥17px',fonts.btn>=17,'实际 '+fonts.btn);
  ok('hchip ≥14px',fonts.chip===null||fonts.chip>=14,'实际 '+fonts.chip);

  /* B. 状态反馈样式存在 */
  const css=await ev(`(function(){
    var s=document.querySelector('style').textContent;
    return {
      hover:s.indexOf(':hover')>=0,
      active:s.indexOf(':active')>=0,
      disabled:s.indexOf(':disabled')>=0,
      focus:s.indexOf(':focus')>=0,
      transition:s.indexOf('transition')>=0,
      keyframes:s.indexOf('@keyframes')>=0,
      reducedMotion:s.indexOf('prefers-reduced-motion')>=0
    };
  })()`);
  ok('按钮 hover 态',css.hover);
  ok('按钮 active 态',css.active);
  ok('按钮 disabled 态',css.disabled);
  ok('focus 态',css.focus);
  ok('过渡动画',css.transition);
  ok('关键帧动画',css.keyframes);
  ok('降低动态无障碍',css.reducedMotion);

  /* C. 多视口布局（含新增道基按钮） */
  const vps=[[320,568],[360,740],[390,844],[414,896],[640,360],[768,1024],[1024,768],[1280,720],[1920,1080]];
  for(const [w,h] of vps){
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    await sleep(220);
    const m=await ev(`(function(){
      var b=document.body, app=document.querySelector('#app'), nav=document.querySelector('#actions');
      var btns=nav.querySelectorAll('button');
      var maxR=0,minL=9999;
      btns.forEach(function(x){var r=x.getBoundingClientRect();if(r.width>0){maxR=Math.max(maxR,r.right);minL=Math.min(minL,r.left);}});
      return {ow:b.scrollWidth,cw:b.clientWidth,navW:nav.scrollWidth,navCW:nav.clientWidth,maxR:maxR,minL:minL,vw:window.innerWidth,btnCount:btns.length};
    })()`);
    ok('视口 '+w+'x'+h+' 无横向溢出',m.ow<=m.cw+2,'body '+m.ow+'/'+m.cw);
    ok('视口 '+w+'x'+h+' 导航不溢出',m.navW<=m.navCW+2,'nav '+m.navW+'/'+m.navCW);
    ok('视口 '+w+'x'+h+' 按钮在视口内',m.maxR<=m.vw+2&&m.minL>=-2,'right '+m.maxR+' vw '+m.vw);
  }
  await send('Emulation.clearDeviceMetricsOverride',{});

  /* D. DOM 唯一性 */
  const dup=await ev(`(function(){
    var ids={},dup=[];
    document.querySelectorAll('[id]').forEach(function(e){if(ids[e.id])dup.push(e.id);ids[e.id]=1;});
    return dup;
  })()`);
  ok('无重复 id',dup.length===0,JSON.stringify(dup));

  /* E. 道基面板各视口可用 */
  await ev("document.querySelector('#foundationBtn').click()");await sleep(300);
  for(const [w,h] of [[320,568],[640,360],[1280,720]]){
    await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
    await sleep(200);
    const m=await ev(`(function(){
      var body=document.querySelector('#sheetBody');
      var btns=body.querySelectorAll('[data-act=up-foundation]');
      var r=btns.length?btns[0].getBoundingClientRect():null;
      return {n:btns.length,w:r?r.width:0,cw:body.clientWidth,sw:body.scrollWidth};
    })()`);
    ok('道基面板 '+w+'x'+h+' 四按钮可见',m.n===4&&m.w>0,JSON.stringify(m));
    ok('道基面板 '+w+'x'+h+' 无溢出',m.sw<=m.cw+2,'sw '+m.sw+' cw '+m.cw);
  }
  await send('Emulation.clearDeviceMetricsOverride',{});

  let p=0,f=0;R.forEach(x=>x.c?p++:f++);
  console.log('\n====================================================');
  console.log('v1.3 精品化验收：通过 '+p+' 项，失败 '+f+' 项');
  if(f){console.log('\n失败明细：');R.filter(x=>!x.c).forEach(x=>console.log('  ✗ '+x.n+(x.d?'  → '+x.d:'')));}
  console.log('====================================================');
  ws.close();proc.kill();process.exit(f?1:0);
}
main().catch(e=>{console.error('FATAL',e.message);process.exit(2);});
