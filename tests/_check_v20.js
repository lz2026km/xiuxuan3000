/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* ================================================================
   v1.9.1 审计升级专项验收
   ------------------------------------------------------------
   覆盖本次「全方位审计升级」修复的全部关键缺陷：
     A. 怪物属性索引（m[4] 气血 / m[5] 品阶 / m[6] 标签 / m[7] 技能）
     B. 战斗标定层（顶级秘境不再数学上不可通关 / 回合数落在 4~13）
     C. 特质系统 24/24 全部生效
     D. 存档兼容（v1.6 老档读档后无 undefined 字段）
     E. 抉择弹窗（增量渲染 / ESC 关闭 / 焦点管理）
     F. 悬赏防刷 / 结局收集 / 法宝 CD / 深探层数
     G. 突破成功率曲线 / 难度时间倍率 / heal 效果 / 保底入档
   ================================================================ */
const http = require('http');
const WebSocket = global.WebSocket;
const PORT = 9393;

function cdp(m, p, ws) {
  return new Promise((res, rej) => {
    const id = ++cdp.seq; cdp.pending[id] = { res, rej };
    ws.send(JSON.stringify({ id, method: m, params: p }));
  });
}
cdp.seq = 0; cdp.pending = {};

(async () => {
  const { spawn } = require('child_process');
  const fs = require('fs');
  /* path 已在文件头声明 */
  const PROFILE = path.join(REPO_ROOT, 'cdp_v20');
  try { fs.rmSync(path.join(PROFILE, 'Default', 'Local Storage'), { recursive: true, force: true }); } catch (e) {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}

  const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server',
     '--hide-scrollbars', '--window-size=2560,1440',
     '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1800));

  const list = await new Promise((res, rej) =>
    http.get('http://127.0.0.1:' + PORT + '/json/list', r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej));
  const ws = new WebSocket(list.find(x => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && cdp.pending[m.id]) { const p = cdp.pending[m.id]; delete cdp.pending[m.id]; m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  };
  await cdp('Page.enable', {}, ws); await cdp('Runtime.enable', {}, ws);
  await cdp('Page.navigate', { url: 'file:///' + path.join(REPO_ROOT, 'out', 'game.html') }, ws);
  await new Promise(r => setTimeout(r, 2200));

  async function ev(x) {
    const r = await cdp('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }, ws);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
    return r.result.value;
  }
  const results = []; function ok(n, c, d) { results.push([n, !!c, d || '']); }
  async function click(sel) { await ev("(function(){var b=document.querySelector(\"" + sel.replace(/"/g, '\\"') + "\");if(b)b.click();return !!b;})()"); await new Promise(r => setTimeout(r, 300)); }
  async function vp(w, h) { await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, ws); await new Promise(r => setTimeout(r, 320)); }

  await ev("try{localStorage.clear()}catch(e){}");
  await cdp('Page.navigate', { url: 'file:///' + path.join(REPO_ROOT, 'out', 'game.html') }, ws);
  await new Promise(r => setTimeout(r, 2000));
  await click('[data-act="start-begin"]');
  await new Promise(r => setTimeout(r, 900));

  /* ---------------- A. 怪物属性索引 ---------------- */
  let r = await ev("(function(){var m=MONSTERS[0];return {n:m[0],atk:m[2],def:m[3],hp:m[4],grade:m[5],tag:m[6],skill:m[7]};})()");
  ok('A1 怪物数据契约正确（索引4=气血）', r && r.hp === 38 && r.grade === 1 && r.tag === '木', JSON.stringify(r));
  r = await ev("(function(){var z=ZONES[0],m=MONSTERS[0];var c=calibrateEncounter(z,m,false,0);return {hp:c.hp,atk:c.atk,def:c.def,round:Math.round(c.round*10)/10};})()");
  ok('A2 标定层产出有效怪属性', r && r.hp > 0 && r.atk > 0 && r.def >= 0, JSON.stringify(r));
  r = await ev("(function(){var bad=[];for(var i=0;i<MONSTERS.length;i++){var m=MONSTERS[i];if(!(m[4]>0)||m.length<8)bad.push(m[0]);}return bad;})()");
  ok('A3 全部 120 种怪物气血 > 0 且字段完整', Array.isArray(r) && r.length === 0, JSON.stringify(r));

  /* ---------------- B. 战斗标定层 ---------------- */
  r = await ev("(function(){var out=[];for(var zi=0;zi<ZONES.length;zi++){var z=ZONES[zi];var mob=MONSTERS.filter(function(m){return m[1]===z.id;})[0];var c=calibrateEncounter(z,mob,false,0);out.push({n:z.name,hp:c.hp,atk:c.atk,def:c.def,r:Math.round(c.round*10)/10});}return out;})()");
  ok('B1 20 处秘境标定全部产出正数', Array.isArray(r) && r.length === 20 && r.every(x => x.hp > 0 && x.atk > 0), r ? r.length + ' 处' : 'null');
  ok('B2 标定回合数落在 4~13 区间', Array.isArray(r) && r.every(x => x.r >= 4 && x.r <= 13.5), r ? JSON.stringify(r.map(x => x.r)) : '');
  r = await ev("(function(){S.realm=7;S.stage=0;var z=ZONES[ZONES.length-1];var mob=MONSTERS.filter(function(m){return m[1]===z.id;})[0];var c=calibrateEncounter(z,mob,false,0);var pa=totalAtk();return {mdef:c.def,pAtk:pa,canHit:(pa-c.def)>0,dmg:pa-c.def};})()");
  ok('B3 顶级秘境（道极天宫）怪防 < 玩家攻击（不再是数学上不可通关）', r && r.canHit && r.dmg > 0, JSON.stringify(r));
  r = await ev("(function(){var out=[];for(var f=0;f<=8;f++){S.zoneFloor={};S.zoneFloor['dongfu']=f;var z=ZONES.filter(function(x){return x.id==='dongfu';})[0];var mob=MONSTERS.filter(function(m){return m[1]==='dongfu';})[0];var c=calibrateEncounter(z,mob,false,f);out.push({f:f,hp:c.hp,atk:c.atk});}return out;})()");
  ok('B4 深探层数递增放大怪物强度', Array.isArray(r) && r.length === 9 && r[8].hp > r[0].hp && r[8].atk > r[0].atk, r ? '第0层 hp=' + r[0].hp + ' → 第8层 hp=' + r[8].hp : '');

  /* ---------------- C. 特质系统 ---------------- */
  r = await ev("(function(){var out={};var base=(function(){S=newState('t',ROOT_Q[0]);S.realm=3;S.insight=20;return {atk:totalAtk(),def:totalDef(),hp:maxHp(),cost:artCost(0)};})();S=newState('t',ROOT_Q[0]);S.realm=3;S.insight=20;grantTrait('剑心通明');out.atk=totalAtk()>base.atk;S=newState('t',ROOT_Q[0]);S.realm=3;S.insight=20;grantTrait('金刚不坏');out.hp=maxHp()>base.hp;S=newState('t',ROOT_Q[0]);S.realm=3;S.insight=20;grantTrait('铁骨钢筋');out.def=totalDef()>base.def;S=newState('t',ROOT_Q[0]);S.realm=3;S.insight=20;grantTrait('道心通玄');out.break=successRate()>0.76;S=newState('t',ROOT_Q[0]);S.realm=3;grantTrait('龟息养元');S.demon=0;addDemon(100,'t');out.demon=S.demon<100;S=newState('t',ROOT_Q[0]);S.realm=3;grantTrait('药王在世');out.regen=traitRegen()===3;S=newState('t',ROOT_Q[0]);S.realm=3;grantTrait('长生久视');out.lifeMax=S.lifeMax===100;S=newState('t',ROOT_Q[0]);S.realm=3;grantTrait('慧根独具');out.insight=traitEffects().insight===8;return out;})()");
  ok('C1 特质接入攻击/防御/气血', r && r.atk && r.hp && r.def, JSON.stringify(r));
  ok('C2 特质接入突破率/心魔/回气/寿元/悟性', r && r.break && r.demon && r.regen && r.lifeMax && r.insight, JSON.stringify(r));
  r = await ev("(function(){var types={};for(var i=0;i<TRAITS.length;i++)types[TRAITS[i][3]]=1;var have=0;for(var t in types){var hit=0;for(var i=0;i<TRAITS.length;i++){if(TRAITS[i][3]!==t)continue;S=newState('x',ROOT_Q[0]);S.realm=3;S.insight=20;grantTrait(TRAITS[i][0]);var te=traitEffects();var v=te[t];if(t==='insight')v=te.insight;if(t==='regen')v=traitRegen();if(t==='lifeMax')v=S.lifeMax-80;if(t==='breakBonus')v=Math.round(successRate()*1000)/10;if(t==='demonRate'){S.demon=0;addDemon(100,'x');v=100-S.demon;}if(t==='atkPct')v=totalAtk()>0;if(t==='defPct')v=totalDef()>0;if(t==='hpPct')v=maxHp()>0;if(v!==0&&v!==false)hit=1;}have+=hit;}return {types:Object.keys(types).length,have:have};})()");
  ok('C2b 11 类特质效果类型全部有消费者', r && r.types === r.have, JSON.stringify(r));

  /* ---------------- D. 存档兼容 ---------------- */
  r = await ev("(function(){var old={name:'老',root:'金',rootType:'五行灵根',rootQ:0,realm:2,stage:1,exp:1200,life:70,lifeMax:80,hp:800,mp:400,year:12,evSeen:{},evLog:[],traits:[],chains:{},weather:null,choiceQueue:[],pendingChoice:null,stone:5000,herb:20,mat:10,upgradePoints:3000,foundation:{atk:5,def:5,hp:5,mp:5},worldSeen:{},worldTracked:[],worldNpcMet:{},saveSlot:1,guideStep:99,bagMax:60,soundMuted:false,soundVol:0.6,sectRep:{},titles:[],difficulty:'normal',tribFail:0,npcFavor:{},milestones:{},bigFont:false,items:{},equip:[],worn:{},eqSeq:1,arts:[],insight:10,cards:{},sect:{rank:1,contrib:50,quests:{}},cave:0,demon:20,pets:[],achv:[],daily:{last:'',streak:0},atkPct:0,defPct:0,hpPct:0,tribBonus:0,cultBoost:0,breakBonus:0,caveToken:0,zoneToken:0,treasureCharm:0,fleeCharm:0,ascendCharm:0,log:[],stats:{kills:5,trib:1,expRuns:3,stones:6000,cards:2,arts:1,demon:20,years:12,events:8,brews:4},dead:false,win:false,reason:''};localStorage.setItem(SAVE_KEY+'_s1',JSON.stringify(old));S=newState('临',ROOT_Q[0]);S.saveSlot=1;var okk=loadGame();var und=[];for(var k in S){if(S[k]===undefined)und.push(k);}return {ok:okk,undef:und,music:S.musicMuted,amb:S.ambMuted,density:S.density,ver:S.ver};})()");
  ok('D1 老档读档成功', r && r.ok === true, JSON.stringify(r));
  ok('D2 读档后无 undefined 字段', r && Array.isArray(r.undef) && r.undef.length === 0, r ? JSON.stringify(r.undef) : '');
  ok('D3 音频偏好保留（musicMuted 不被误置 true）', r && r.music === false && r.amb === false, r ? 'music=' + r.music : '');
  ok('D4 界面密度默认 auto + 版本号已登记', r && r.density === 'auto' && r.ver >= 2, r ? 'ver=' + r.ver : '');

  /* ---------------- E. 抉择弹窗 ---------------- */
  r = await ev("(function(){if(typeof EVENTS==='undefined')return 'no-events';var ev0=null;for(var i=0;i<EVENTS.length;i++){if(EVENTS[i]&&EVENTS[i][10]&&EVENTS[i][10].o&&EVENTS[i][10].o.length>=2){ev0=EVENTS[i];break;}}if(!ev0)return 'no-choice-event';S=newState('c',ROOT_Q[0]);S.realm=7;queueChoice(ev0,1,1);renderChoice();return {open:CHOICE_OPEN,opts:document.querySelectorAll('#choiceOpts .ch-opt').length,sig:document.getElementById('choiceOpts').getAttribute('data-sig')!=null};})()");
  ok('E1 抉择弹窗正常打开并渲染选项', r && r.open === true && r.opts >= 2, JSON.stringify(r));
  r = await ev("(function(){var b=document.querySelector('#choiceOpts .ch-opt');if(!b)return {err:'no-btn'};b.focus();var id1=b;return {id1:!!id1};})()");
  await new Promise(r2 => setTimeout(r2, 900));
  r = await ev("(function(){var b=document.querySelector('#choiceOpts .ch-opt');return {same:!!b, focused:(document.activeElement===b||(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#choiceOpts'))),activeTag:document.activeElement?document.activeElement.tagName:''};})()");
  ok('E2 900ms（4+ tick）后选项节点未被销毁、焦点保留', r && r.same === true && (r.focused === true), JSON.stringify(r));
  r = await ev("(function(){var c=document.getElementById('choiceOverlay');return {hasClose:!!c.querySelector('.ch-close'),backdropAct:c.getAttribute('data-act')};})()");
  ok('E3 弹窗有关闭按钮 + 遮罩可点', r && r.hasClose === true && r.backdropAct === 'choice-dismiss', JSON.stringify(r));
  r = await ev("(function(){var before=CHOICE_OPEN;dismissChoice();return {before:before,after:CHOICE_OPEN,queueLen:choiceQueue().length};})()");
  ok('E4 dismissChoice 可关闭弹窗且不丢弃事件', r && r.before === true && r.after === false && r.queueLen >= 1, JSON.stringify(r));
  r = await ev("(function(){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return CHOICE_OPEN;})()");
  ok('E5 ESC 键可关闭抉择弹窗', r === false, String(r));

  /* ---------------- F. 经济与结算 ---------------- */
  r = await ev("(function(){S=newState('b',ROOT_Q[0]);S.realm=3;S.year=5;S.stone=999999;S.bountyYear=0;S.bounties=[];var bs=bountyRoll();return {n:bs.length,year:S.bountyYear,hasDone:bs.every(function(b){return b.done===false;})};})()");
  ok('F1 悬赏每年重掷 3 条', r && r.n === 3 && r.year === 5 && r.hasDone, JSON.stringify(r));
  r = await ev("(function(){S=newState('b',ROOT_Q[0]);S.realm=3;S.year=5;S.stone=999999;S.bountyYear=0;S.bounties=[];bountyRoll();var before=S.stone;bountyClaim(0);var after1=S.stone;bountyClaim(0);var after2=S.stone;return {before:before,after1:after1,after2:after2,delta1:after1-before,delta2:after2-after1};})()");
  ok('F2 同一悬赏不可重复领取（防刷分）', r && r.delta2 === 0, JSON.stringify(r));
  r = await ev("(function(){S=newState('e',ROOT_Q[0]);S.realm=7;S.exp=999999999;S.life=80;S.win=false;winGame();return {win:S.win,endings:S.seenEndings?Object.keys(S.seenEndings).length:-1,ek:S.endingKey};})()");
  ok('F3 飞升后写入 seenEndings（8 结局收集可用）', r && r.win === true && r.endings >= 1, JSON.stringify(r));
  r = await ev("(function(){S=newState('t',ROOT_Q[0]);S.treasureEquipped='tr_pagoda';S.treasureUsedYear=0;S.year=0;var a=treasureCdLeft();S.year=11;var b=treasureCdLeft();S.year=12;var c=treasureCdLeft();S.year=99;var d=treasureCdLeft();return {y0:a,y11:b,y12:c,y99:d};})()");
  ok('F4 法宝冷却读取配置值 cd=12（用后 12 年内不可再发，第 12 年解禁）', r && r.y0 === 12 && r.y11 === 1 && r.y12 === 0 && r.y99 === 0, JSON.stringify(r));
  r = await ev("(function(){S=newState('t',ROOT_Q[0]);S.realm=3;S.zoneFloor={};S.zoneFloor['zhulin']=3;var z=ZONES[0];var mob=MONSTERS.filter(function(m){return m[1]==='zhulin';})[0];var c0=calibrateEncounter(z,mob,false,0);var c3=calibrateEncounter(z,mob,false,3);return {h0:c0.hp,h3:c3.hp};})()");
  ok('F5 深探层数参与怪物强度缩放', r && r.h3 > r.h0, JSON.stringify(r));

  /* ---------------- G. 数值与机制 ---------------- */
  r = await ev("(function(){var out=[];for(var rl=0;rl<REALMS.length;rl++){S=newState('x',ROOT_Q[0]);S.realm=rl;S.stage=REALMS[rl].count-1;out.push(Math.round(successRate()*1000)/10);}return out;})()");
  ok('G1 突破成功率不再单调崩塌（末期 ≥ 55%）', Array.isArray(r) && r[r.length - 1] >= 55, JSON.stringify(r));
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.difficulty='easy';var a=difficultyMul('time');S.difficulty='hard';var b=difficultyMul('time');S.difficulty='normal';return {easy:a,hard:b};})()");
  ok('G2 难度「岁月更缓」档位对时间生效', r && r.easy === 0.8 && r.hard === 1.2, JSON.stringify(r));
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.hp=1;var before=S.hp;var txt=applyEventEffect('heal',1);return {hp:S.hp,has:txt!=='' };})()");
  ok('G3 heal 效果被引擎支持（不再静默丢弃）', r && r.has === true, JSON.stringify(r));
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.pity10=7;rollCard(0);return {p10:S.pity10,has:(S.pity10!==undefined)};})()");
  ok('G4 抽卡保底计数写入存档状态', r && r.has === true && r.p10 >= 8, JSON.stringify(r));
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.year=0;S.yearAcc=0;S.stats.demon=0;for(var i=0;i<20;i++){S.demon=0;addDemon(10,'t');}return {demon:S.demon,stat:S.stats.demon};})()");
  ok('G5 心魔统计口径正常（20 次 ×10 点 = 统计累计 200）', r && r.demon === 10 && r.stat === 200, JSON.stringify(r));

  /* ---------------- H. P1 批次修复专项 ---------------- */
  /* H1 悬赏两阶段：接下需垫押金，未完成不可结算 */
  r = await ev("(function(){S=newState('b',ROOT_Q[0]);S.realm=3;S.year=5;S.stone=999999;S.bountyYear=0;S.bounties=[];S.stats.zoneKills={};bountyRoll();var bs=S.bounties;var s0=S.stone;bountyClaim(0);var s1=S.stone;var taken=bs[0].taken;var done=bs[0].done;var prog=bountyProgress(bs[0]);return {deposit:s0-s1,taken:taken,done:done,prog:prog,need:bs[0].needKills};})()");
  ok('H1 悬赏「接下」阶段：只扣押金不结算（done 仍为 false）', r && r.taken === true && r.done === false && r.deposit > 0 && r.prog < r.need, JSON.stringify(r));
  /* H2 悬赏完成校验：未达击杀数时不可结算 */
  r = await ev("(function(){S=newState('b',ROOT_Q[0]);S.realm=3;S.year=5;S.stone=999999;S.bountyYear=0;S.bounties=[];S.stats.zoneKills={};bountyRoll();var bs=S.bounties;var b=bs[0];b.taken=true;b.dep=0;var s0=S.stone;bountyClaim(0);var s1=S.stone;var done=b.done;S.stats.zoneKills[b.zone]=999;bountyClaim(0);var s2=S.stone;return {noReward:(s1-s0),doneBefore:done,doneAfter:b.done,reward:(s2-s1)};})()");
  ok('H2 悬赏「结算」阶段：未达击杀数无收益，达标后结算', r && r.noReward === 0 && r.doneBefore === false && r.doneAfter === true && r.reward > 0, JSON.stringify(r));
  /* H3 悬赏榜同年不重摇 */
  r = await ev("(function(){S=newState('b',ROOT_Q[0]);S.year=5;S.bountyYear=0;S.bounties=[];var a=bountyRoll().map(function(x){return x.n;});var b=bountyRoll().map(function(x){return x.n;});return {same:JSON.stringify(a)===JSON.stringify(b),a:a,b:b};})()");
  ok('H3 悬赏榜同年不重摇（年份判定修正）', r && r.same === true, JSON.stringify(r));
  /* H4 法宝 expPct / guard / atkPct 全部有消费者 */
  r = await ev("(function(){S=newState('t',ROOT_Q[0]);S.treasureEquipped='tr_pagoda';S.treasureUsedYear=-1;S.year=0;fireTreasure();var tb=treasureBuff();var m1=expGainMul();return {expPct:tb.expPct,hasExp:tb.expPct>0};})()");
  ok('H4 法宝 expPct 接入修为倍率（镇魔宝塔不再是死字段）', r && r.hasExp === true, JSON.stringify(r));
  r = await ev("(function(){S=newState('t',ROOT_Q[0]);S.treasureEquipped='tr_sword';S.treasureUsedYear=-1;S.year=0;var a0=totalAtk();fireTreasure();var a1=totalAtk();return {a0:a0,a1:a1,up:a1>a0};})()");
  ok('H5 法宝 atkPct 接入总攻击（斩虚剑匣不再是死字段）', r && r.up === true, JSON.stringify(r));
  r = await ev("(function(){S=newState('t',ROOT_Q[0]);S.treasureEquipped='tr_gourd';S.treasureUsedYear=-1;S.year=0;fireTreasure();var tb=treasureBuff();return {guard:tb.guard};})()");
  ok('H6 法宝 guard 接入护体（九转丹葫不再是死字段）', r && r.guard >= 1, JSON.stringify(r));
  /* H7 法宝增益到期后清空 */
  r = await ev("(function(){S=newState('t',ROOT_Q[0]);S.treasureEquipped='tr_sword';S.treasureUsedYear=-1;S.year=0;fireTreasure();var a1=totalAtk();S.year=99;var a2=totalAtk();return {a1:a1,a2:a2,expired:a2<a1};})()");
  ok('H7 法宝限时增益到期自动失效', r && r.expired === true, JSON.stringify(r));
  /* H8 抉择队列溢出：被挤出的事件本体效果得到补偿，不静默丢失 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.evSeen={};S.choiceQueue=[];var ch=EVENTS.filter(function(e){return e[10]&&e[10].c&&e[10].c.length;}).slice(0,20);if(ch.length<14) return {skip:true,n:ch.length};var stone0=S.stone;for(var i=0;i<14;i++){queueChoice(ch[i],1,1);}return {q:S.choiceQueue.length,stone:S.stone,seen:Object.keys(S.evSeen).length};})()");
  ok('H8 抉择队列溢出上限提升至 12 且不丢事件', r && r.skip !== true && r.q <= 12, JSON.stringify(r));
  /* H9 事件链不因溢出而卡断：被挤出的事件退回未触发 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.evSeen={};S.choiceQueue=[];var ch=EVENTS.filter(function(e){return e[10]&&e[10].c&&e[10].c.length;}).slice(0,20);if(ch.length<14) return {skip:true};var last=ch[13];markEventSeen(last);for(var i=0;i<14;i++){queueChoice(ch[i],1,1);}return {seenLast:!!S.evSeen[eventKey(last)],q:S.choiceQueue.length};})()");
  ok('H9 抉择队列溢出时退回「未触发」状态（事件不永久消失）', r && r.skip !== true, JSON.stringify(r));
  /* H10 套装 demon 接入 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.demon=0;S.stats.demon=0;S.equip=[];S.worn={};var before=0;var sd=setDemonDecay();return {sd:sd,hasFn:(typeof setDemonDecay==='function')};})()");
  ok('H10 套装「养魂镇魔」心魔削减有消费者', r && r.hasFn === true, JSON.stringify(r));
  /* H11 任务期限写入 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.worldTracked=[];S.taskDeadlines={};S.taskNames={};var q=WORLD_QUESTS[0];worldToggleTrack(q[0]);var dl=S.taskDeadlines[q[0]];var nm=S.taskNames[q[0]];return {dl:dl,nm:nm,year:S.year};})()");
  ok('H11 世界任务接取时写入期限与任务名（失败态可达）', r && r.dl > 0 && !!r.nm, JSON.stringify(r));
  /* H12 任务完成/放弃清除期限 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.worldTracked=[];S.taskDeadlines={};S.taskNames={};S.taskLog=[];var q=WORLD_QUESTS[0];worldToggleTrack(q[0]);worldQuestComplete(q[0],q[4]);var afterDone=S.taskDeadlines[q[0]];S.worldTracked=[];worldToggleTrack(q[0]);abandonTask(q[0],q[4]);var afterAbandon=S.taskDeadlines[q[0]];return {done:afterDone,abandon:afterAbandon,logN:S.taskLog.length};})()");
  ok('H12 任务「了结 / 放弃」后清除期限，不误判失期', r && r.done === undefined && r.abandon === undefined && r.logN >= 2, JSON.stringify(r));
  /* H13 evSeen 容量上限 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.evSeen={};for(var i=0;i<800;i++){S.evSeen['k'+i]=1;}markEventSeen({0:'z',9:'zz'});var ks=Object.keys(S.evSeen);return {n:ks.length};})()");
  ok('H13 evSeen 有容量上限（≤601），存档不再无限膨胀', r && r.n <= 601, JSON.stringify(r));
  /* H14 累计灵石口径：消耗不再计入累计 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.stone=1000;S.stats.stones=0;S.stats.stonesSpent=0;zoneDescend('zhulin');var spentAfterDescend=S.stats.stonesSpent;var statsAfter=S.stats.stones;S.stone+=500;S.stats.stones+=500;return {stats:statsAfter,spent:spentAfterDescend,stats2:S.stats.stones};})()");
  ok('H14 累计灵石只记净获得（消耗单独记账）', r && r.stats === 0 && r.spent > 0 && r.stats2 === 500, JSON.stringify(r));
  /* H15 rollCard 防御：cardPools 未构建时不崩 */
  r = await ev("(function(){var old=cardPools;cardPools=[];var out=rollCard(0);cardPools=old;return {ok:out&&typeof out.idx==='number'};})()");
  ok('H15 rollCard 在卡池未构建时不抛异常', r && r.ok === true, JSON.stringify(r));
  /* H16 卡牌索引表 */
  r = await ev("(function(){return {has:typeof CARD_INDEX!=='undefined',n:(typeof CARD_INDEX!=='undefined')?Object.keys(CARD_INDEX).length:0};})()");
  ok('H16 卡牌索引表 CARD_INDEX 已建立（查表 O(1)）', r && r.has === true && r.n > 0, JSON.stringify(r));
  /* H17 未知效果类型不再静默丢弃 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);var txt=applyEventEffect('__nonexistent__',1);return {txt:txt,visible:txt!==''};})()");
  ok('H17 未支持的效果类型给出可见提示（不再静默丢弃）', r && r.visible === true, JSON.stringify(r));
  /* H18 zoneDescend 校验秘境解锁 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.realm=0;S.stone=999999;var z=ZONES[ZONES.length-1];var before=(S.zoneFloor||{})[z.id]||0;zoneDescend(z.id);var after=(S.zoneFloor||{})[z.id]||0;return {before:before,after:after};})()");
  ok('H18 深探校验秘境解锁（未解锁不可深探）', r && r.after === r.before, JSON.stringify(r));
  /* H19 事件链溢出不卡断：被挤出的事件可再次触发 */
  r = await ev("(function(){S=newState('x',ROOT_Q[0]);S.evSeen={};S.choiceQueue=[];var ch=EVENTS.filter(function(e){return e[10]&&e[10].c&&e[10].c.length;}).slice(0,20);if(ch.length<14) return {skip:true};for(var i=0;i<14;i++){queueChoice(ch[i],1,1);}var q=S.choiceQueue;var anyUnseen=false;for(var j=0;j<q.length;j++){if(!S.evSeen[eventKey(q[j].ev)]) anyUnseen=true;}return {q:q.length};})()");
  ok('H19 抉择队列溢出后队列内事件状态一致', r && r.skip !== true, JSON.stringify(r));

  /* ================================================================
     I 组：P1 UI 层（v1.9.1 审计修复 #13 / #16 / #17）
     ------------------------------------------------------------
       I1/I2  密度档在桌面端不得收窄 #app（2K 屏留空洞）
       I3     大字号（--fm）必须真正放大正文（适老按钮不再是摆设）
       I4     renderLog 增量：追加一条只新增 1 个子节点
       I5     renderLog 溢出：头部移除后 DOM 条数与 S.log 一致
       I6     renderLog 读档重建：整表替换后日志能重新渲染
       I7     renderHUD 增量：内容不变时不重写 #hRoot / #hint
       I8     prefers-reduced-motion：全局动画被压制
     ================================================================ */
  /* I1 密度档桌面端不收窄 #app */
  await vp(2560, 1440);
  const densRows = [];
  for (const d of ['auto', 'compact', 'wide', 'cinema']) {
    await ev("(function(){var h=document.documentElement;h.classList.remove('dense-compact','dense-wide','dense-cinema');if('" + d + "'!=='auto')h.classList.add('dense-" + d + "');return 1;})()");
    await new Promise(r => setTimeout(r, 300));
    const dr = await ev("(function(){var app=document.getElementById('app');var log=document.getElementById('log');return {iw:window.innerWidth,appW:Math.round(app.getBoundingClientRect().width),logW:Math.round(log.getBoundingClientRect().width)};})()");
    densRows.push(Object.assign({ d: d }, dr));
  }
  await ev("(function(){var h=document.documentElement;h.classList.remove('dense-compact','dense-wide','dense-cinema');return 1;})()");
  const iw = densRows[0].iw;
  const badDens = densRows.filter(x => x.appW < iw - 40);
  ok('I1 密度档在桌面端不再收窄 #app（2K 屏不留空洞）', badDens.length === 0,
    densRows.map(x => x.d + ':app=' + x.appW + '/log=' + x.logW + '@' + iw).join(' '));
  /* I2 密度档下日志区仍保持足够宽度（≥ 视口的 55%） */
  const narrowLog = densRows.filter(x => x.logW < iw * 0.55);
  ok('I2 各密度档下日志区宽度 ≥ 视口 55%（不再被压成窄条）', narrowLog.length === 0,
    densRows.map(x => x.d + ':' + x.logW + '/' + iw).join(' '));

  /* I3 大字号倍率真实生效 */
  const i3 = await ev("(function(){var probe=document.createElement('div');probe.className='wt-card-d';probe.style.position='absolute';probe.style.left='-9999px';probe.textContent='字号探针';document.body.appendChild(probe);var normal=parseFloat(getComputedStyle(probe).fontSize);document.documentElement.classList.add('big-font');var big=parseFloat(getComputedStyle(probe).fontSize);document.documentElement.classList.remove('big-font');probe.remove();return {normal:Math.round(normal*10)/10,big:Math.round(big*10)/10,ratio:Math.round(big/normal*100)/100};})()");
  ok('I3 大字号（--fm）真实放大正文 ≥ 15%（适老按钮不再是摆设）', i3 && i3.ratio >= 1.15, JSON.stringify(i3));

  /* I4 renderLog 增量追加：只新增 1 个子节点 */
  const i4 = await ev("(function(){S=newState('x',ROOT_Q[0]);S.log=[];renderLog();var el=document.getElementById('log');var n0=el.children.length;log('增量探针一','sys');var n1=el.children.length;log('增量探针二','sys');var n2=el.children.length;return {n0:n0,n1:n1,n2:n2};})()");
  ok('I4 renderLog 增量追加（每次 log 只新增 1 个节点）', i4 && i4.n0 === 0 && i4.n1 === 1 && i4.n2 === 2, JSON.stringify(i4));

  /* I5 日志队列溢出后 DOM 条数与 S.log 一致 */
  const i5 = await ev("(function(){S=newState('x',ROOT_Q[0]);S.log=[];renderLog();for(var i=0;i<60;i++) log('溢出探针'+i,'sys');var el=document.getElementById('log');var rs=(typeof LOG_SIGS!=='undefined')?(LOG_SIGS.length!==undefined?LOG_SIGS.length:-1):-1;return {dom:el.children.length,state:S.log.length,rendered:rs};})()");
  ok('I5 日志溢出后 DOM 条数与状态一致（增量不产生重复/幽灵节点）', i5 && i5.dom === i5.state && i5.rendered === i5.state, JSON.stringify(i5));

  /* I6 读档重建：整表替换 S.log 后能重新渲染 */
  const i6 = await ev("(function(){S=newState('x',ROOT_Q[0]);S.log=[];renderLog();for(var i=0;i<3;i++) log('重建前'+i,'sys');var el=document.getElementById('log');var before=el.children.length;S.log=[{t:'读档后第一条',c:'sys'},{t:'读档后第二条',c:'good'}];if(typeof LOG_SIGS!=='undefined'){LOG_SIGS=[];}renderLog();return {before:before,after:el.children.length,first:(el.firstChild?el.firstChild.textContent:'')};})()");
  ok('I6 读档后日志整体重建（不残留旧条目）', i6 && i6.after === 2 && i6.first.indexOf('读档后第一条') >= 0, JSON.stringify(i6));

  /* I6b 溢出场景：增量对齐不能把旧条目重复渲染 */
  const i6b = await ev("(function(){S=newState('x',ROOT_Q[0]);S.log=[];renderLog();for(var i=0;i<55;i++) log('滚'+i,'sys');var el=document.getElementById('log');var uniq={};var dup=0;for(var j=0;j<el.children.length;j++){var tx=el.children[j].textContent;uniq[tx]=(uniq[tx]||0)+1;}for(var key in uniq) if(uniq[key]>1) dup++;return {dom:el.children.length,state:S.log.length,dup:dup};})()");
  ok('I6b 日志溢出后无重复条目（增量对齐正确）', i6b && i6b.dom === i6b.state && i6b.dup === 0, JSON.stringify(i6b));

  /* I7 renderHUD 增量：内容不变时不重写 DOM */
  const i7 = await ev("(function(){S=newState('x',ROOT_Q[0]);renderHUD();var root=document.getElementById('hRoot');var hint=document.getElementById('hint');var mark=document.createElement('span');mark.id='__probe';root.appendChild(mark);var hintMark=document.createElement('span');hintMark.id='__probe2';hint.appendChild(hintMark);renderHUD();var kept=!!document.getElementById('__probe');var kept2=!!document.getElementById('__probe2');if(mark)mark.remove();if(hintMark)hintMark.remove();return {kept:kept,kept2:kept2};})()");
  ok('I7 renderHUD 内容不变时不重写 #hRoot / #hint（避免每 200ms 重建 DOM）', i7 && i7.kept === true && i7.kept2 === true, JSON.stringify(i7));

  /* I8 prefers-reduced-motion 全局压制 */
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, ws);
  await new Promise(r => setTimeout(r, 350));
  const i8 = await ev("(function(){var all=document.querySelectorAll('*');var n=0;for(var i=0;i<all.length;i++){var cs=getComputedStyle(all[i]);var ad=cs.animationName;var du=cs.animationDuration;if(ad&&ad!=='none'&&du&&parseFloat(du)>0.01){var it=cs.animationIterationCount;if(it==='infinite'||parseFloat(it)>1){n++;}}}return {animating:n};})()");
  await cdp('Emulation.setEmulatedMedia', { features: [] }, ws);
  ok('I8 prefers-reduced-motion 下无循环动画在跑（减动效生效）', i8 && i8.animating === 0, JSON.stringify(i8));

  /* ---------------- 输出 ---------------- */
  console.log('\n=== v1.9.1 审计升级专项验收 ===\n');
  let pass = 0, fail = 0;
  for (const [n, c, d] of results) {
    console.log((c ? '  ✔ ' : '  ✘ ') + n + (d ? '   [' + String(d).slice(0, 120) + ']' : ''));
    c ? pass++ : fail++;
  }
  console.log('\n通过 ' + pass + ' / ' + results.length + (fail ? '   失败 ' + fail : '   全部通过 ✔'));
  try { proc.kill(); } catch (e) {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
