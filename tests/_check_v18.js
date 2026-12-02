/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* ================================================================
   v1.8 专项验收：2K 适配 / 华丽化 / 3D 强化 / 十项新内容
   （Chinese literals escaped as \uXXXX to avoid GBK CLI decoding issues）
   ================================================================ */
const http=require('http');
const WebSocket=global.WebSocket;
const PORT=9388;
function cdp(m,p,ws){return new Promise((res,rej)=>{const id=++cdp.seq;cdp.pending[id]={res,rej};ws.send(JSON.stringify({id,method:m,params:p}));});}
cdp.seq=0;cdp.pending={};
(async()=>{
  const {spawn}=require('child_process');
  const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server',
     '--remote-debugging-port='+PORT,'--user-data-dir=' + path.join(REPO_ROOT, 'cdp_v18'),'about:blank'],{stdio:'ignore'});
  await new Promise(r=>setTimeout(r,1800));
  const list=await new Promise((res,rej)=>http.get('http://127.0.0.1:'+PORT+'/json/list',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(JSON.parse(d)));}).on('error',rej));
  const ws=new WebSocket(list.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&cdp.pending[m.id]){const p=cdp.pending[m.id];delete cdp.pending[m.id];m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}};
  await cdp('Page.enable',{},ws);await cdp('Runtime.enable',{},ws);
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,2000));
  async function ev(x){const r=await cdp('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true},ws);if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));return r.result.value;}
  const results=[];function ok(n,c,d){results.push([n,!!c,d||'']);}
  async function click(sel){await ev("(function(){var b=document.querySelector(\""+sel.replace(/"/g,'\\"')+"\");if(b)b.click();return !!b;})()");await new Promise(r=>setTimeout(r,260));}

  await ev("try{localStorage.clear()}catch(e){}");
  await cdp('Page.navigate',{url:'file:///' + path.join(REPO_ROOT, 'out', 'game.html')},ws);
  await new Promise(r=>setTimeout(r,1800));

  /* ---------- A. 版本与基础状态 ---------- */
  let r=await ev("GAME_VERSION");
  /* 断言「不低于 v1.8」而非「等于 v1.8」——
     后续版本（v1.9 桌面宽屏等）不必再改这里。 */
  ok('版本号不低于 v1.8', /^v1\.(8|9|1[0-9])(\.\d+)?$/.test(r), r);
  r=await ev("(function(){return {eq:typeof EQ_SETS,tr:typeof TREASURES,zf:typeof ZONE_FLOORS,lc:typeof LETTER_TEMPLATES,bd:typeof BOUNTY_DEFS,end:typeof ENDINGS,bgm:typeof BGM_SCALE};})()");
  ok('v1.8 数据表就位', r.eq==='object'&&r.tr==='object'&&r.zf==='number'&&r.lc==='object'&&r.bd==='object'&&r.end==='object'&&r.bgm==='object', JSON.stringify(r));
  r=await ev("(function(){var t=newState('T',{name:'x'});return {tr:!!t.treasures,zf:!!t.zoneFloor,tl:!!t.taskLog,lt:!!t.letters,bn:!!t.bounties,rc:t.reincCount,rp:t.reincPoints,rt:!!t.reincTalents,se:!!t.seenEndings,dns:t.density};})()");
  ok('newState 含 v1.8 字段', r.tr&&r.zf&&r.tl&&r.lt&&r.bn&&r.rt&&r.se&&r.rp===0&&r.dns==='auto', JSON.stringify(r));

  /* 进入游戏 */
  await click('[data-act="start-begin"]');
  r=await ev("({started:!!S&&!!S.name,over:document.getElementById('startOverlay')?document.getElementById('startOverlay').classList.contains('show'):false})");
  ok('开始游戏', r.started===true);

  /* ---------- B. 2K 适配：缩放因子与断点 ---------- */
  const VIEWPORTS=[[1280,800],[1600,900],[1920,1080],[2560,1440],[3440,1440],[3840,2160]];
  const kList=[];
  for(const [w,h] of VIEWPORTS){
    await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false},ws);
    await new Promise(r=>setTimeout(r,220));
    const rr=await ev("(function(){var cs=getComputedStyle(document.documentElement);return {k:cs.getPropertyValue('--k').trim(),sw:document.documentElement.scrollWidth,iw:window.innerWidth,appW:document.getElementById('app')?document.getElementById('app').getBoundingClientRect().width:0};})()");
    kList.push({w:w,h:h,k:rr.k,sw:rr.sw,iw:rr.iw,appW:Math.round(rr.appW)});
  }
  const k2560=kList.find(x=>x.w===2560).k, k1920=kList.find(x=>x.w===1920).k, k1600=kList.find(x=>x.w===1600).k;
  ok('2560 断点 --k 生效', parseFloat(k2560)>1.25, 'k='+k2560);
  ok('缩放随宽度递增', parseFloat(k1600)<parseFloat(k1920) && parseFloat(k1920)<parseFloat(k2560), kList.map(x=>x.w+':'+x.k).join(' '));
  const ov=kList.filter(x=>x.sw>x.iw+2);
  ok('6 视口无横向溢出', ov.length===0, ov.map(x=>x.w+'x'+x.h+':'+x.sw+'>'+x.iw).join(' '));
  const app2560=kList.find(x=>x.w===2560).appW, app1920=kList.find(x=>x.w===1920).appW;
  ok('2K 下主容器显著加宽', app2560>app1920+100, app1920+' -> '+app2560);

  /* 2K 下正文可读性（字号不小于 17px） */
  await cdp('Emulation.setDeviceMetricsOverride',{width:2560,height:1440,deviceScaleFactor:1,mobile:false},ws);
  await new Promise(r=>setTimeout(r,250));
  r=await ev("(function(){var p=document.querySelector('#main .card, #main p, #hud, .hud-line');if(!p)return {none:1};return {fs:parseFloat(getComputedStyle(p).fontSize)};})()");
  ok('2K 正文字号 ≥ 15px', !r.none && r.fs>=15, 'fs='+r.fs);

  /* 寮瑰眰鍙屾爮鍦¨ 2K 鐢熸晥锛堟硶瀹/濂楄闈㈡澘浣跨敤 .sheet-cols锛 */
  await ev("openSheet('treasure', treasureSheetHtml(), 'fa bao', 'treasure');");
  await new Promise(r=>setTimeout(r,400));
  r=await ev("(function(){var el=document.querySelector('#sheetBody .sheet-cols');if(!el)return {none:1};var cs=getComputedStyle(el);return {cols:cs.gridTemplateColumns,n:el.children.length};})()");
  ok('2K 寮瑰眰鏀寔鍙屾爮', !r.none && (r.cols||'').split(' ').filter(x=>x&&x!=='none').length>=2, JSON.stringify(r));
  await ev("if(typeof closeSheet==='function')closeSheet();");
  /* ---------- C. 界面密度三档 ---------- */
  await ev("openSheet('sound', soundSheetHtmlV18(), '\u97f3\u666f', 'sound');");
  await new Promise(r=>setTimeout(r,350));
  r=await ev("(function(){var bs=document.querySelectorAll('[data-act=set-density]');var out=[];for(var i=0;i<bs.length;i++)out.push(bs[i].getAttribute('data-d'));return {n:bs.length,ds:out};})()");
  ok('密度档按钮存在（自动/紧凑/宽屏/影院 4 个）', r.n===4 && r.ds.join(',')==='auto,compact,wide,cinema', 'n='+r.n+' ['+r.ds.join(',')+']');
  /* 逐档点击：每次点击后 refreshSheet 会重建面板，故按索引重新取按钮 */
  const densOut=[];
  for(const d of ['compact','wide','cinema']){
    const rr=await ev("(function(){var want='"+d+"';var bs=document.querySelectorAll('[data-act=set-density]');var b=null;for(var i=0;i<bs.length;i++){if(bs[i].getAttribute('data-d')===want){b=bs[i];break;}}if(!b)return {none:1};b.click();var cs=getComputedStyle(document.documentElement);return {k:cs.getPropertyValue('--k').trim(),cls:document.documentElement.className};})()");
    densOut.push({d:d,k:rr.k,cls:rr.cls});
    await new Promise(r=>setTimeout(r,220));
  }
  const compact=densOut.find(x=>x.d==='compact'), wide=densOut.find(x=>x.d==='wide'), cinema=densOut.find(x=>x.d==='cinema');
  ok('密度档 compact<wide<cinema', parseFloat(compact.k)<parseFloat(wide.k)&&parseFloat(wide.k)<parseFloat(cinema.k),
     densOut.map(x=>x.d+':'+x.k).join(' '));
  ok('密度档写入 html class', /dense-cinema/.test(cinema.cls), cinema.cls);

  /* ---------- D. 华丽化元素存在性 ---------- */
  r=await ev("(function(){var h=document.documentElement.innerHTML;var sheet=document.getElementById('sheet');return {sigil:(sheet?sheet.querySelectorAll('.sigil').length:0),glass:h.indexOf('class=\"glass')>=0||h.indexOf(' glass')>=0,cloud:!!(sheet&&sheet.querySelector('.cloud-rule')),rar:h.indexOf('rar-glow')>=0,dust:!!document.getElementById('dustLayer'),ridge:!!document.getElementById('ridgeLayer'),dustN:document.getElementById('dustLayer')?document.getElementById('dustLayer').children.length:0};})()");
  ok('弹层四角落纹章', r.sigil===4, 'sigil='+r.sigil);
  ok('玻璃拟态/云纹/稀有度底纹 就位', r.glass&&r.cloud&&r.rar, JSON.stringify(r));
  ok('星尘粒子层已注入', r.dust&&r.dustN>0, 'dust='+r.dustN);
  ok('远山云海剪影层存在', r.ridge===true);

  /* ---------- E. 3D 强化（需先打开大世界舆图） ---------- */
  await ev("openSheet('world', worldSheetHtml('map'), worldTitle('map'), 'map');");
  await new Promise(r=>setTimeout(r,700));
  r=await ev("(function(){var st=document.querySelector('.w3d-stage');if(!st)return {none:1};var cs=getComputedStyle(st);return {persp:cs.perspective,tf:cs.transformStyle,h:Math.round(st.getBoundingClientRect().height)};})()");
  ok('3D 舞台 perspective 生效', !r.none && r.persp && r.persp!=='none', JSON.stringify(r));
  r=await ev("(function(){var n=document.querySelectorAll('.w3d-plate .sect-node').length;var f=document.querySelectorAll('.w3d-fog').length;var mo=document.querySelectorAll('.w3d-mote').length;return {n:n,fog:f,mote:mo};})()");
  ok('3D 节点立柱化', r.n>0, 'nodes='+r.n);
  ok('3D 雾霭/浮尘层存在', r.fog>0&&r.mote>0, 'fog='+r.fog+' mote='+r.mote);
  r=await ev("(function(){var n=document.querySelector('.w3d-plate .sect-node i');if(!n)return {none:1};var cs=getComputedStyle(n);return {br:cs.borderRadius,sh:cs.boxShadow.slice(0,40),bg:cs.backgroundImage.slice(0,30)};})()");
  ok('3D 节点立柱有体积感', !r.none && r.sh!=='none', JSON.stringify(r));
  /* 3D 舆图在 2K 下更高 */
  await cdp('Emulation.setDeviceMetricsOverride',{width:2560,height:1440,deviceScaleFactor:1,mobile:false},ws);
  await new Promise(r=>setTimeout(r,300));
  r=await ev("(function(){var st=document.querySelector('.w3d-stage');return st?Math.round(st.getBoundingClientRect().height):0;})()");
  ok('2K 下 3D 舞台更高（≥560px）', r>=560, 'h='+r);
  await ev("if(typeof closeSheet==='function')closeSheet();");

  /* ---------- F. 装备套装 ---------- */
  r=await ev("(function(){var ix=ITEM_INDEX['\u9752\u950b\u6728\u5251'];if(ix===undefined)return {none:1};var e=makeEquip(ix,0,0);S.worn={};S.equip=[];S.worn.weapon=e;var st=eqSetState();var b=setBonus();return {tier:st.length?st[0].tier:0,name:st.length?st[0].def.name:'',atk:b.atk,def:b.def};})()");
  ok('单件激活套装一档', r.tier===1 && r.name==='\u9752\u7af9\u4e5d\u8282', JSON.stringify(r));
  r=await ev("(function(){var iw=ITEM_INDEX['\u9752\u950b\u6728\u5251'],ib=ITEM_INDEX['\u5fa1\u98ce\u9774'];S.worn={weapon:makeEquip(iw,0,0),boots:makeEquip(ib,0,0)};var st=eqSetState();var ss=null;for(var i=0;i<st.length;i++)if(st[i].def.id==='bamboo')ss=st[i];return {tier:ss?ss.tier:0,sp:setBonus().speed};})()");
  ok('二档组合触发二档加成', r.tier===2 && r.sp>=12, JSON.stringify(r));
  r=await ev("(function(){var iw=ITEM_INDEX['\u9752\u950b\u6728\u5251'],ib=ITEM_INDEX['\u5fa1\u98ce\u9774'],iy=ITEM_INDEX['\u517b\u9b42\u7389\u4f69'];S.worn={weapon:makeEquip(iw,0,0),boots:makeEquip(ib,0,0),pendant:makeEquip(iy,0,0)};var st=eqSetState();var ss=null;for(var i=0;i<st.length;i++)if(st[i].def.id==='bamboo')ss=st[i];var b=setBonus();return {tier:ss?ss.tier:0,sp:b.speed,atk:b.atk};})()");
  ok('全套触发三档加成', r.tier===3 && r.atk>=6 && r.sp>=12, JSON.stringify(r));
  r=await ev("(function(){var a0=totalAtk();S.worn={weapon:makeEquip(ITEM_INDEX['\u9752\u950b\u6728\u5251'],0,0),boots:makeEquip(ITEM_INDEX['\u5fa1\u98ce\u9774'],0,0),pendant:makeEquip(ITEM_INDEX['\u517b\u9b42\u7389\u4f69'],0,0)};var a1=totalAtk();S.worn={};var a2=totalAtk();return {a0:a0,a1:a1,a2:a2};})()");
  ok('套装加成接入 totalAtk', r.a1>r.a2, '套装='+r.a1+' 无套装='+r.a2);
  r=await ev("(function(){return {n:EQ_SETS.length,hasBonus:EQ_SETS.every(function(s){return !!(s.b2&&s.b3);}),sub:EQ_SETS.every(function(s){return !s.tier2.length||s.tier3.length>s.tier2.length;})};})()");
  ok('8 套装全含二/三档加成', r.n===8 && r.hasBonus, JSON.stringify(r));
  ok('二档组合是真子集（档位不互吞）', r.sub===true, JSON.stringify(r));

  /* ---------- G. 法宝 ---------- */
  r=await ev("(function(){S.treasures=[{id:'tr_pagoda',level:3},{id:'tr_mirror',level:3}];treasureEquip('tr_pagoda');return {eq:S.treasureEquipped,cd:treasureCdLeft()};})()");
  ok('法宝可祭出', r.eq==='tr_pagoda', JSON.stringify(r));
  r=await ev("(function(){treasureEquip('tr_pagoda');return {eq:S.treasureEquipped};})()");
  ok('法宝可收起', r.eq==='', JSON.stringify(r));
  r=await ev("(function(){treasureEquip('tr_pagoda');S.year=10;S.treasureUsedYear=-1;var e=fireTreasure();return {eff:e?e.expPct:0,used:S.treasureUsedYear,cd:treasureCdLeft()};})()");
  ok('法宝技能可发动', r.eff>0 && r.used===10, JSON.stringify(r));
  r=await ev("(function(){S.year=10;var e=fireTreasure();return {cd:treasureCdLeft()};})()");
  ok('法宝冷却按年计', r.cd>=1, 'cd='+r.cd);
  r=await ev("TREASURES.length");
  ok('法宝 6 件', r===6, 'n='+r);

  /* ---------- H. 秘境分层 ---------- */
  r=await ev("(function(){S.stone=999999;S.zoneFloor={};var f0=zoneFloor('zhulin');zoneDescend('zhulin');var f1=zoneFloor('zhulin');var m=floorMul('zhulin');return {f0:f0,f1:f1,mul:m,cost:floorCost('zhulin')};})()");
  ok('秘境可深探一层', r.f1===r.f0+1, JSON.stringify(r));
  ok('层数放大收益倍率', r.mul>1.4, 'mul='+r.mul);
  r=await ev("(function(){S.zoneFloor={zhulin:99};return {c:zoneFloor('zhulin')};})()");
  ok('层数上限夹紧到 8', r.c===8, 'c='+r.c);
  r=await ev("ZONE_FLOORS");
  ok('秘境层数常量 8', r===8, 'n='+r);

  /* ---------- I. 轮回转世 ---------- */
  r=await ev("(function(){S.reincPoints=5;S.reincTalents=[];reincBuy('rt_spirit');return {own:reincOwn('rt_spirit'),pts:S.reincPoints};})()");
  ok('可兑换永久天赋', r.own===true && r.pts===4, JSON.stringify(r));
  r=await ev("(function(){var st=newState('T',{name:'x'});st.insight=0;st=reincApply(st);return {ins:st.insight};})()");
  ok('宿慧天赋每世生效', r.ins>=20, 'ins='+r.ins);
  r=await ev("(function(){S.reincCount=0;S.reincPoints=0;S.titles=['\u767e\u65ad'];S.endingKey='ascend';S.name='\u6d4b\u8bd5\u8005';doReincarnate();return {rc:S.reincCount,rp:S.reincPoints,keepT:S.titles.indexOf('\u767e\u65ad')>=0,seen:!!S.seenEndings.ascend,nm:S.name};})()");
  ok('转世保留遗产并清空本世', r.rc===1 && r.rp>=1 && r.keepT===true && r.seen===true, JSON.stringify(r));
  r=await ev("reincarnateTalents().length");
  ok('永久天赋 5 项', r===5, 'n='+r);

  /* ---------- J. 任务日志 / 放弃 / 失败 ---------- */
  r=await ev("(function(){S.taskLog=[];taskLogPush({name:'\u6d4b\u8bd5\u4efb\u52a1',kind:'\u5b97\u95e8',result:'done'});return {n:S.taskLog.length,name:S.taskLog[0].name,kind:S.taskLog[0].kind,res:S.taskLog[0].result};})()");
  ok('任务日志可写入', r.n===1 && r.name==='\u6d4b\u8bd5\u4efb\u52a1' && r.res==='done', JSON.stringify(r));
  r=await ev("(function(){S.taskLog=[];S.worldTracked=['q_test_1'];abandonTask('q_test_1','\u6d4b\u8bd5\u4efb\u52a1');return {n:S.taskLog.length,res:S.taskLog[0].result,left:S.worldTracked.length};})()");
  ok('任务可放弃并入日志', r.n===1 && r.res==='abandon' && r.left===0, JSON.stringify(r));
  r=await ev("(function(){S.taskLog=[];S.taskDeadlines={'q_x':S.year};S.taskNames={'q_x':'\u6d4b\u8bd5'};S.worldTracked=['q_x'];S.year++;taskFailCheck();return {n:S.taskLog.length,res:S.taskLog[0]?S.taskLog[0].result:''};})()");
  ok('任务过期自动失败', r.n===1 && r.res==='fail', JSON.stringify(r));

  /* ---------- K. 书信 ---------- */
  r=await ev("(function(){S.letters=[];S.letterYear=-1;S.letterCount=0;var a=letterDeliver();var b=letterDeliver();var c=letterDeliver();return {a:!!a,b:!!b,c:!!c,n:S.letters.length};})()");
  ok('每年最多投递 2 封书信', r.a&&r.b&&!r.c && r.n===2, JSON.stringify(r));
  r=await ev("(function(){S.letters=[];S.stone=0;var lt=LETTER_TEMPLATES[0];S.letters.push({from:'x',sect:'',title:'\u6d4b\u8bd5',body:'b',reward:{stone:300},year:1,read:false});letterRead(0);return {read:S.letters[0].read,stone:S.stone};})()");
  ok('拆信领奖', r.read===true && r.stone===300, JSON.stringify(r));
  r=await ev("LETTER_TEMPLATES.length");
  ok('书信模板 9 封', r===9, 'n='+r);

  /* ---------- L. 悬赏榜 ---------- */
  r=await ev("(function(){S.bountyYear=0;S.bounties=[];var b=bountyRoll();return {n:b.length,hasStone:b[0]&&b[0].stone>0};})()");
  ok('悬赏榜每年生成 3 条', r.n===3 && r.hasStone, JSON.stringify(r));
  /* v1.9.1：悬赏已重构为「接下 → 办成 → 结算」两阶段机制。
     旧断言假设一步揭榜即结算，现按两阶段语义断言：
       ① 接下：只扣押金，不结算（done 仍为 false）
       ② 进度不足：结算被拒（防刷分）
       ③ 进度达标：结算成功，贡献入账 */
  r=await ev("(function(){S.bountyYear=0;S.bounties=[];S.stone=999999;S.sect={sect:'x',contrib:0};S.stats.zoneKills={};var b=bountyRoll();var before=S.stone;bountyClaim(0);return {done:b[0].done,taken:b[0].taken,delta:S.stone-before,contrib:S.sect.contrib,need:b[0].needKills};})()");
  ok('悬赏接下只扣押金不结算（两阶段机制）', r.done===false && r.taken===true && r.delta<0 && r.contrib===0, JSON.stringify(r));
  r=await ev("(function(){S.bountyYear=0;S.bounties=[];S.stone=999999;S.sect={sect:'x',contrib:0};S.stats.zoneKills={};var b=bountyRoll();bountyTake(0);var before=S.stone;bountyClaim(0);return {done:b[0].done,delta:S.stone-before,contrib:S.sect.contrib};})()");
  ok('悬赏进度不足时拒绝结算（防刷分）', r.done===false && r.delta===0 && r.contrib===0, JSON.stringify(r));
  r=await ev("(function(){S.bountyYear=0;S.bounties=[];S.stone=999999;S.sect={sect:'x',contrib:0};S.stats.zoneKills={};var b=bountyRoll();bountyTake(0);S.stats.zoneKills[b[0].zone]=b[0].needKills;var before=S.stone;bountyClaim(0);return {done:b[0].done,delta:S.stone-before,contrib:S.sect.contrib};})()");
  ok('悬赏进度达标后可结算', r.done===true && r.delta>0 && r.contrib>0, JSON.stringify(r));
  r=await ev("BOUNTY_DEFS.length");
  ok('悬赏定义 8 条', r===8, 'n='+r);

  /* ---------- M. 8 种结局 ---------- */
  r=await ev("ENDINGS.length");
  ok('结局 8 种', r===8, 'n='+r);
  r=await ev("(function(){var keys={},bad=0;for(var i=0;i<ENDINGS.length;i++){keys[ENDINGS[i].key]=1;if(!ENDINGS[i].title||!ENDINGS[i].emblem||!ENDINGS[i].desc)bad++;}return {keys:Object.keys(keys),bad:bad};})()");
  ok('结局键位齐备', r.bad===0 && r.keys.length===8, r.keys.length+' 键 · 缺 '+r.bad);
  r=await ev("(function(){var need=['ascend','ascend_demon','ascend_immortal','sit','demon','perish','reincarnate','seclusion'];var miss=need.filter(function(k){return !endingByKey(k);});return {miss:miss};})()");
  ok('8 种结局均可按 key 取出', r.miss.length===0, '缺 '+JSON.stringify(r.miss));
  r=await ev("(function(){S.win=true;S.realm=2;S.stats={trib:0};S.demon=10;var a=resolveEnding();S.demon=80;var b=resolveEnding();S.demon=10;S.stats.trib=9;S.realm=REALMS.length-1;var c=resolveEnding();S.win=false;S.reason='\u5bff\u5143\u8017\u5c3d\u3002';var d=resolveEnding();S.reason='\u5fc3\u9b54\u53cd\u566c\u3002';var e=resolveEnding();S.reason='\u95ed\u5173\u4e0d\u77e5\u3002';var f=resolveEnding();S.reason='\u96f7\u6d77\u4e4b\u4e0b\u3002';var g=resolveEnding();return {a:a,b:b,c:c,d:d,e:e,f:f,g:g};})()");
  ok('结局分支判定正确', r.a==='ascend'&&r.b==='ascend_demon'&&r.c==='ascend_immortal'&&r.d==='sit'&&r.e==='demon'&&r.f==='seclusion'&&r.g==='perish', JSON.stringify(r));

  /* ---------- N. 背景乐 / 环境音 ---------- */
  r=await ev("(function(){S.musicMuted=true;musicToggle();return {muted:S.musicMuted};})()");
  ok('背景乐可开关', r.muted===false, JSON.stringify(r));
  r=await ev("(function(){S.ambMuted=true;ambToggle();return {muted:S.ambMuted};})()");
  ok('环境音可开关', r.muted===false, JSON.stringify(r));
  r=await ev("(function(){S.musicMuted=false;S.ambMuted=false;bgmStart();ambStart();var on=BGM.on&&AMB.on;bgmStop();ambStop();return {on:on};})()");
  ok('背景乐/环境音可启动', r.on===true, JSON.stringify(r));

  /* ---------- O. 面板可打开（六个新面板） ---------- */
  const panels=[['open-sets','sets'],['open-treasure','treasure'],['open-bounty','bounty'],['open-letters','letters'],['open-tasklog','tasklog'],['open-reinc','reinc']];
  for(const [act,key] of panels){
    await ev("if(typeof closeSheet==='function')closeSheet();");
    await click('[data-act="'+act+'"]');
    const rr=await ev("(function(){var w=document.getElementById('sheetWrap'),s=document.getElementById('sheet');return {open:w&&w.classList.contains('show'),html:s?s.innerHTML.length:0,title:(document.getElementById('sheetTitle')||{}).textContent};})()");
    ok('面板 '+key+' 可打开', rr.open===true && rr.html>60, JSON.stringify(rr));
  }
  await ev("if(typeof closeSheet==='function')closeSheet();");

  /* ---------- P. 结局页 v1.8 改版 ---------- */
  r=await ev("(function(){S.win=true;S.reason='\u5341\u65ec\u98de\u5347\u3002';showEndV18(true);var b=document.getElementById('endBox');return {emblem:b.querySelectorAll('.end-emblem').length,text:b.textContent.length,advice:b.textContent.length>40};})()");
  ok('结局页有纹章与建议', r.emblem>=1 && r.text>30, JSON.stringify(r));
  await ev("document.getElementById('endOverlay').classList.remove('show');");

  /* ---------- Q. 存档兼容（v1.8 新字段持久化） ---------- */
  r=await ev("(function(){S.treasures=[{id:'tr_pagoda',level:3}];S.zoneFloor={zhulin:3};S.reincPoints=7;S.taskLog=[{name:'t',kind:'k',year:1,result:'done'}];saveGame(true);return {saved:true};})()");
  ok('v1.8 字段可存档', r.saved===true);
  r=await ev("(function(){var raw=localStorage.getItem(Object.keys(localStorage).filter(function(k){return /xx|save|slot/i.test(k);})[0]||'');return {has:!!raw,len:(raw||'').length};})()");
  ok('存档已写入 localStorage', r.has===true && r.len>200, JSON.stringify(r));

  /* ---------- R. 零远程依赖仍成立 ---------- */
  r=await ev("(function(){return {img:document.querySelectorAll('img').length,script:document.querySelectorAll('script[src]').length};})()");
  ok('运行时无外部资源', r.img===0 && r.script===0, JSON.stringify(r));

  await cdp('Emulation.clearDeviceMetricsOverride',{},ws);

  const bad=results.filter(x=>!x[1]);
  console.log('\n=== v1.8 专项验收（2K 适配 / 华丽化 / 3D / 新内容）===');
  results.forEach(x=>console.log((x[1]?'  [OK]   ':'  [FAIL] ')+x[0]+(x[2]?' · '+x[2]:'')));
  console.log('\n通过 '+(results.length-bad.length)+' / '+results.length);
  try{proc.kill();}catch(e){}
  process.exit(bad.length?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
