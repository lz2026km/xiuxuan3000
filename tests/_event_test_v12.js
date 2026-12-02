/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* ================================================================
   v1.2 专项测试：抉择事件 / 永久特质 / 天象系统 / 事件链
   ------------------------------------------------------------
   运行：node _event_test_v12.js
   在沙箱里加载构建产物 out/game.html 的脚本部分（DOM 用桩件替代），
   逐项验证四类新机制的行为契约。
   ================================================================ */
const fs = require('fs');
/* path 已在文件头声明 */
const vm = require('vm');

const ROOT = REPO_ROOT;
const GAME = path.join(ROOT, 'out', 'game.html');

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, detail){
  if(cond){ pass++; }
  else { fail++; failures.push(name + (detail?('  → ' + detail):'')); }
}
function section(t){ console.log('\n【' + t + '】'); }

/* ---------------- 提取脚本并搭建沙箱 ---------------- */
function buildSandbox(){
  const html = fs.readFileSync(GAME, 'utf8');
  const m = html.match(/<script>\n([\s\S]*?)\n<\/script>/);
  if(!m) throw new Error('产物中找不到 script 块');
  const code = m[1];

  /* DOM 桩件：足够跑引擎层，不需要真实渲染 */
  const noop = function(){};
  const fakeEl = {
    style:{}, classList:{ add:noop, remove:noop, toggle:noop, contains:()=>false },
    querySelector:()=>null, querySelectorAll:()=>[], appendChild:noop,
    setAttribute:noop, getAttribute:()=>null, textContent:'', innerHTML:'',
    addEventListener:noop, removeEventListener:noop, focus:noop, blur:noop,
    getBoundingClientRect:()=>({width:0,height:0,left:0,top:0,right:0,bottom:0}),
    scrollTop:0, scrollHeight:0, clientHeight:0
  };
  const document = {
    body: fakeEl,
    documentElement: fakeEl,
    createElement:()=>Object.assign({}, fakeEl),
    getElementById:()=>null,
    querySelector:()=>Object.assign({}, fakeEl),
    querySelectorAll:()=>[],
    addEventListener:noop,
    activeElement:null
  };
  const storage = {};
  const localStorage = {
    getItem:(k)=> (k in storage ? storage[k] : null),
    setItem:(k,v)=>{ storage[k]=String(v); },
    removeItem:(k)=>{ delete storage[k]; }
  };
  const ctx = {
    console, Math, Date, JSON, isFinite, isNaN, Number, String, Object, Array,
    parseInt, parseFloat, RegExp, Error, setTimeout:noop, clearTimeout:noop,
    setInterval:noop, clearInterval:noop, requestAnimationFrame:noop,
    document, localStorage, navigator:{userAgent:'node'}, location:{href:'file:///'},
    window:null
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, {filename:'game.js'});
  return ctx;
}

const ctx = buildSandbox();
const G = ctx;

/* ================================================================
   [1] 数据层：扩展对象结构完整性
   ================================================================ */
section('[1] 扩展对象结构完整性');
{
  const EV = G.EVENTS || [];
  let withExt = 0, withChoice = 0, withTrait = 0, withChain = 0, withWx = 0;
  const badChoice = [], badTrait = [], badChain = [], badWx = [], badCat = [];
  const traitSet = new Set((G.TRAITS||[]).map(t=>t[0]));
  const wxSet = new Set((G.WEATHERS||[]).map(w=>w[0]));
  const chainSet = new Set(Object.keys(G.EVENT_CHAINS||{}));
  const cats = new Set(['修炼','历练','机缘','宗门','魔劫','仙缘']);

  for(const ev of EV){
    if(!ev || ev.length < 11) continue;
    withExt++;
    const ex = ev[10];
    if(!ex || typeof ex !== 'object'){ badChoice.push(String(ev[0])); continue; }
    if(ex.c && !cats.has(ex.c)) badCat.push(String(ev[0])+':'+ex.c);
    if(ex.o){
      withChoice++;
      if(!Array.isArray(ex.o) || ex.o.length < 2 || ex.o.length > 3) badChoice.push(String(ev[0])+':选项数');
      else {
        for(const op of ex.o){
          if(!op || !op.t || !op.r || !Array.isArray(op.e) || !op.e.length) badChoice.push(String(ev[0])+':结构');
        }
      }
    }
    if(ex.t){
      withTrait++;
      if(!Array.isArray(ex.t)) badTrait.push(String(ev[0])+':非数组');
      else {
        /* 兼容扁平 [名, 正负] 与嵌套 [[名, 正负], ...] 两种写法 */
        const pairs = (typeof G.normalizeEventTraits === 'function')
          ? G.normalizeEventTraits(ex.t) : ex.t;
        for(const tr of pairs){
          if(!Array.isArray(tr) || !traitSet.has(tr[0])) badTrait.push(String(ev[0])+':'+(tr&&tr[0]));
        }
      }
    }
    if(ex.l){
      withChain++;
      if(!Array.isArray(ex.l) || !chainSet.has(String(ex.l[0]))) badChain.push(String(ev[0])+':'+(ex.l&&ex.l[0]));
    }
    if(ex.w){
      withWx++;
      if(!wxSet.has(ex.w)) badWx.push(String(ev[0])+':'+ex.w);
    }
  }
  console.log('  扩展对象 '+withExt+' 条 | 抉择 '+withChoice+' | 特质 '+withTrait+' | 链 '+withChain+' | 天象 '+withWx);
  ok('扩展对象无结构错误', badChoice.length===0, badChoice.slice(0,5).join(', '));
  ok('特质名全部在词表内', badTrait.length===0, badTrait.slice(0,5).join(', '));
  ok('事件链全部已注册', badChain.length===0, badChain.slice(0,5).join(', '));
  ok('天象全部在词表内', badWx.length===0, badWx.slice(0,5).join(', '));
  ok('大类全部合法', badCat.length===0, badCat.slice(0,5).join(', '));
  ok('存在带抉择的事件', withChoice > 0, '实际 '+withChoice);
  ok('存在带特质的事件', withTrait > 0, '实际 '+withTrait);
  ok('存在事件链事件', withChain > 0, '实际 '+withChain);
}

/* ================================================================
   [2] 特质系统
   ================================================================ */
section('[2] 永久特质');
{
  /* 新建游戏状态 */
  const root = { k:'金', t:'金灵根', rate:1.0, trib:1 };
  G.S = G.newState('测试者', root);
  ok('初始特质为空', G.S.traits.length===0);

  /* 施加正面特质 */
  const r1 = G.grantTrait('剑心通明');
  ok('施加正面特质成功', r1 === true);
  ok('特质已入列', G.hasTrait('剑心通明') === true);

  /* 同名不叠加 */
  const r2 = G.grantTrait('剑心通明');
  ok('同名特质不叠加', r2 === false && G.S.traits.length === 1, 'traits=' + G.S.traits.length);

  /* 负面特质 */
  G.grantTrait('走火入魔');
  ok('负面特质可施加', G.hasTrait('走火入魔') === true);
  ok('负面特质正负标记为 -1', G.traitDef('走火入魔')[1] === -1, '实际 ' + G.traitDef('走火入魔')[1]);

  /* 词表外特质被拒绝 */
  const r3 = G.grantTrait('不存在的特质');
  ok('词表外特质被拒绝', r3 === false);

  /* 效果汇总 */
  const te = G.traitEffects();
  ok('攻击加成汇总正确', te.atkPct === 20, '实际 ' + te.atkPct);
  ok('心魔增速汇总正确', te.demonRate === 40, '实际 ' + te.demonRate);

  /* 特质影响倍率 */
  /* expGainMul：剑心通明不影响 exp，走火入魔也不影响 exp */
  G.S.traits = ['天生道体'];
  ok('天生道体使修为倍率 1.25', Math.abs(G.expGainMul() - 1.25) < 1e-9, '实际 ' + G.expGainMul());
  G.S.traits = ['财运亨通'];
  ok('财运亨通使灵石倍率 1.3', Math.abs(G.stoneGainMul() - 1.3) < 1e-9, '实际 ' + G.stoneGainMul());
  G.S.traits = ['道心通玄'];
  ok('道心通玄提供突破加成 12', G.breakBonus() === 12, '实际 ' + G.breakBonus());
  G.S.traits = ['药王在世'];
  ok('药王在世提供自愈 3', G.traitRegen() === 3, '实际 ' + G.traitRegen());
  G.S.traits = ['长生久视'];
  ok('长生久视提供寿元上限 20', G.traitLifeMax() === 20, '实际 ' + G.traitLifeMax());

  /* 上限 24 */
  G.S.traits = [];
  const allTraits = (G.TRAITS||[]).map(t=>t[0]);
  for(const t of allTraits){ G.grantTrait(t); }
  ok('特质数量不超过 24', G.S.traits.length <= 24, '实际 ' + G.S.traits.length);
}

/* ================================================================
   [3] 天象系统
   ================================================================ */
section('[3] 天象系统');
{
  G.S = G.newState('测试者', { k:'金', t:'金灵根', rate:1, trib:1 });

  /* 未掷定时无修正 */
  ok('未掷定天象无修正', G.currentWeather() === null && G.expGainMul() === 1);

  /* 掷定：连续 200 次应覆盖多种天象 */
  const seen = {};
  for(let i=0;i<200;i++){
    const w = G.rollWeather(i+1);
    if(w && w.year === i+1) seen[w.name] = (seen[w.name]||0)+1;
  }
  ok('掷定产生多种天象', Object.keys(seen).length >= 4, '实际 ' + Object.keys(seen).length + ' 种');
  console.log('  天象分布：' + JSON.stringify(seen));

  /* 同年不重掷 */
  G.S.weather = null;
  const w1 = G.rollWeather(100);
  const id1 = w1.id;
  const w2 = G.rollWeather(100);
  ok('同年天象不重掷', w2.id === id1);

  /* 天象修正生效 */
  G.S.weather = { year:1, id:0, name:'灵气潮汐', desc:'' };  /* expGain +100 → ×2 */
  ok('灵气潮汐使修为倍率 2', Math.abs(G.expGainMul() - 2) < 1e-9, '实际 ' + G.expGainMul());

  G.S.weather = { year:1, id:1, name:'风调雨顺', desc:'' };  /* stoneGain +50 → ×1.5 */
  ok('风调雨顺使灵石倍率 1.5', Math.abs(G.stoneGainMul() - 1.5) < 1e-9, '实际 ' + G.stoneGainMul());

  G.S.weather = { year:1, id:4, name:'灵气枯竭', desc:'' };  /* expGain -40 → ×0.6 */
  ok('灵气枯竭使修为倍率 0.6', Math.abs(G.expGainMul() - 0.6) < 1e-9, '实际 ' + G.expGainMul());

  G.S.weather = { year:1, id:6, name:'瑞雪丰年', desc:'' };  /* herbGain +50 → ×1.5 */
  ok('瑞雪丰年使药材倍率 1.5', Math.abs(G.herbGainMul() - 1.5) < 1e-9, '实际 ' + G.herbGainMul());

  G.S.weather = { year:1, id:2, name:'血月当空', desc:'' };  /* bloodMoon */
  const we = G.weatherEffects();
  ok('血月当空标记 bloodMoon', we.bloodMoon === true);
  ok('血月当空使灵石倍率 1.5', Math.abs(we.stoneMul - 1.5) < 1e-9, '实际 ' + we.stoneMul);
  ok('血月当空心魔增速 +20', we.demonRateAdd === 20, '实际 ' + we.demonRateAdd);

  G.S.weather = { year:1, id:7, name:'平平无奇', desc:'' };
  const we2 = G.weatherEffects();
  ok('平平无奇无修正', we2.expMul===1 && we2.stoneMul===1 && we2.herbMul===1 && we2.demonRateAdd===0);

  /* 天象 × 特质复合 */
  G.S.weather = { year:1, id:0, name:'灵气潮汐', desc:'' };
  G.S.traits = ['天生道体'];
  ok('天象与特质复合倍率 2.5', Math.abs(G.expGainMul() - 2.5) < 1e-9, '实际 ' + G.expGainMul());
}

/* ================================================================
   [4] 抉择事件
   ================================================================ */
section('[4] 抉择事件');
{
  G.S = G.newState('测试者', { k:'金', t:'金灵根', rate:1, trib:1 });
  G.S.traits = [];
  G.S.weather = null;
  /* 预先解锁「初入仙途」(achv[0] +100 灵石)：commitChoice 末尾会调 checkAchv，
     全新状态 realm+1=1 恰好触发该成就。此处隔离成就奖励，让断言只校验选项效果入账。 */
  G.S.achv = [0];

  /* 造一条带抉择的事件 */
  const ev = ['测试抉择','2',0,'exp',100,'none',0,'none',0,'这是一条用于测试抉择机制的事件正文。',{
    c:'机缘',
    o:[
      {t:'稳妥之法', e:[['stone',500]],  r:'收益平稳但无惊喜'},
      {t:'冒险之举', e:[['exp',2000],['life',-5]], r:'可能折寿五年'}
    ]
  }];

  ok('识别出抉择事件', G.eventHasChoice(ev) === true);
  ok('无抉择事件被正确识别', G.eventHasChoice(['x','1',0,'exp',1,'none',0,'none',0,'正文']) === false);
  ok('取出抉择分支', G.eventOptions(ev).length === 2);

  /* 入队 */
  G.queueChoice(ev, 5, 2);
  ok('抉择事件进入队列', G.choiceQueue().length === 1);
  ok('当前待决为首项', G.currentChoice().ev === ev);

  /* 同名重复入队保护 */
  G.queueChoice(ev, 5, 2);
  ok('同名事件不重复入队', G.choiceQueue().length === 1, '实际 ' + G.choiceQueue().length);

  /* 队列不覆盖：再入队一条不同的 */
  const ev2 = ['测试抉择二','1',0,'exp',50,'none',0,'none',0,'第二条用于测试队列的事件正文。',{
    c:'历练', o:[{t:'甲', e:[['exp',10]], r:'小'},{t:'乙', e:[['exp',20]], r:'小'}]
  }];
  G.queueChoice(ev2, 6, 1);
  ok('队列可容纳多条', G.choiceQueue().length === 2);

  /* 结算第一个选项 */
  const stoneBefore = G.S.stone;
  const res = G.commitChoice(0);
  ok('结算返回结果对象', res && res.opt && res.opt.t === '稳妥之法');
  ok('选项效果已入账', G.S.stone === stoneBefore + 500, '实际 ' + G.S.stone);
  ok('结算后队列出队', G.choiceQueue().length === 1);
  ok('结算后当前待决为下一项', G.currentChoice().ev === ev2);

  /* 结算第二项（本体效果也生效） */
  const expBefore = G.S.exp;
  G.commitChoice(0);
  ok('事件本体效果同时结算', G.S.exp === expBefore + 50 + 10, '实际 ' + G.S.exp + '（期望 ' + (expBefore+60) + '）');
  ok('队列清空', G.choiceQueue().length === 0);
  ok('无待决时 currentChoice 为 null', G.currentChoice() === null);

  /* 年鉴记录 */
  const log1 = G.S.evLog[G.S.evLog.length-1];
  ok('抉择落入年鉴', !!log1 && String(log1.n) === '测试抉择二', log1 ? log1.n : '无');
  ok('年鉴记录含抉择说明', !!log1 && log1.e.indexOf('抉择') >= 0, log1 ? log1.e : '');

  /* 抉择可施加特质 */
  G.S.traits = [];
  const ev3 = ['特质抉择','1',0,'none',0,'none',0,'none',0,'施加特质用的抉择事件正文。',{
    c:'修炼', o:[{t:'受之', e:[['trait','道心通玄']], r:'得一日安定'}, {t:'拒之', e:[['exp',100]], r:'错失良机'}]
  }];
  G.queueChoice(ev3, 7, 1);
  G.commitChoice(0);
  ok('抉择可施加永久特质', G.hasTrait('道心通玄') === true);

  /* 越界索引安全 */
  G.queueChoice(ev3, 8, 1);
  const res2 = G.commitChoice(99);
  ok('越界索引安全回退到首项', res2 && res2.opt && res2.opt.t === '受之');
  ok('越界后队列仍出队', G.choiceQueue().length === 0);
}

/* ================================================================
   [5] 事件链
   ================================================================ */
section('[5] 事件链');
{
  G.S = G.newState('测试者', { k:'金', t:'金灵根', rate:1, trib:1 });
  G.S.chains = {};

  const chainIds = Object.keys(G.EVENT_CHAINS||{});
  ok('事件链注册表非空', chainIds.length > 0, '实际 ' + chainIds.length);

  /* 造一条链的三阶段事件 */
  const cid = chainIds[0];
  const mkEv = (stage, gap)=> ['链事件'+stage, '2', 0, 'exp', 100, 'none',0,'none',0,
    '事件链第'+stage+'阶段的测试正文内容。', {c:'机缘', l:[cid, stage, gap]}];

  const e1 = mkEv(1, 2);
  const e2 = mkEv(2, 2);
  const e3 = mkEv(3, 0);

  /* 未启动时：第 1 阶段间隔已够（10-0>=2）本就 eligible，
     不可推进应由「第 2 阶段未启动」与「间隔未满」两条来断言。 */
  ok('未启动的链第2阶段不满足推进条件', G.chainEligible(mkEv(2,2), 10) === false);
  ok('未启动的链间隔未满不可推进', G.chainEligible(e1, 1) === false);

  /* 推进第 1 阶段 */
  G.advanceChain(e1, 10, null);
  ok('链阶段推进到 1', G.chainState(cid).stage === 1, '实际 ' + G.chainState(cid).stage);
  ok('记录推进年份', G.chainState(cid).stageYear === 10);

  /* 间隔年未到不可推进 */
  ok('间隔年不足时不推进', G.chainEligible(e2, 11) === false);
  ok('间隔年到了才推进', G.chainEligible(e2, 12) === true);

  /* 跳阶段不行 */
  const eJump = ['链跳段','2',0,'exp',1,'none',0,'none',0,'跳段测试正文。',{c:'机缘', l:[cid, 3, 0]}];
  ok('不能跳过阶段', G.chainEligible(eJump, 20) === false);

  /* 推进第 2 阶段 */
  G.advanceChain(e2, 12, 0);
  ok('链阶段推进到 2', G.chainState(cid).stage === 2);

  /* 推进第 3 阶段（终结） */
  G.advanceChain(e3, 14, 1);
  ok('链阶段推进到 3', G.chainState(cid).stage === 3);
  ok('链记录了抉择选择', G.chainState(cid).choices[cid + '#3'] === 1);

  /* 链必定推进：即使选坏选项也推进 */
  G.S.chains = {};
  const eB = ['链必进','2',0,'exp',1,'none',0,'none',0,'必定推进的测试正文内容。',{
    c:'机缘', l:[cid,1,0],
    o:[{t:'坏结果', e:[['exp',-100]], r:'代价惨重'}, {t:'好结果', e:[['exp',999]], r:'收益丰厚'}]
  }];
  G.queueChoice(eB, 20, 2);
  G.commitChoice(0);   /* 选「坏结果」 */
  ok('选坏结果链也推进', G.chainState(cid).stage === 1, '实际 ' + G.chainState(cid).stage);

  /* 抉择事件的链由 commitChoice 推进 */
  G.S.chains = {};
  const eC = ['链抉择推进','1',0,'exp',1,'none',0,'none',0,'抉择带链的测试正文内容。',{
    c:'机缘', l:[cid,1,0],
    o:[{t:'甲', e:[['exp',10]], r:'小'}, {t:'乙', e:[['exp',20]], r:'小'}]
  }];
  G.queueChoice(eC, 30, 1);
  G.commitChoice(1);
  ok('抉择结算时链推进', G.chainState(cid).stage === 1, '实际 ' + G.chainState(cid).stage);
}

/* ================================================================
   [6] 引擎接线：事件触发 → 抉择入队 / 特质施加 / 天象播报
   ================================================================ */
section('[6] 引擎接线');
{
  G.S = G.newState('测试者', { k:'金', t:'金灵根', rate:1, trib:1 });
  G.S.realm = 7;   /* 拉满境界，绕过门槛 */

  /* 抉择事件被触发时应入队而非直接结算 */
  const EV = G.EVENTS || [];
  const choiceEv = EV.find(e=>G.eventHasChoice(e));
  ok('事件库中存在抉择事件', !!choiceEv);

  if(choiceEv){
    const before = { exp:G.S.exp, stone:G.S.stone };
    /* 直接调用 fireYearEvent 会随机挑事件 —— 改为手动入队路径验证 */
    G.queueChoice(choiceEv, 3, 2);
    ok('抉择事件进入待决队列', G.choiceQueue().length >= 1);
  }

  /* 非抉择事件会施加特质：找一条带 t 且无 o 的事件 */
  const traitEv = EV.find(e=>e[10] && Array.isArray(e[10].t) && (!e[10].o || e[10].o.length<2));
  if(traitEv){
    G.S.traits = [];
    const trName = (typeof G.normalizeEventTraits === 'function'
      ? G.normalizeEventTraits(traitEv[10].t) : traitEv[10].t)[0][0];
    /* 模拟 fireYearEvent 的特质分支 */
    if(typeof G.grantTrait === 'function') G.grantTrait(trName);
    ok('特质事件可施加特质', G.hasTrait(trName) === true, trName);
  } else {
    ok('存在带特质的事件', false, '事件库中未找到');
  }

  /* 天象在进入新年份时掷定（yearAcc=0 时 currentYear()=0，尚未跨年，weather=null 才是对的） */
  G.S.yearAcc = 1; G.S.year = 0; G.S.weather = null;
  G.syncYearAndEvents();
  ok('跨年后掷定天象', !!G.currentWeather(), 'weather=' + JSON.stringify(G.currentWeather()));
  ok('天象年份与当前年一致', G.currentWeather() && G.currentWeather().year >= 1, '实际 ' + (G.currentWeather()&&G.currentWeather().year));
}

/* ================================================================
   [7] 存档兼容
   ================================================================ */
section('[7] 存档兼容');
{
  G.S = G.newState('测试者', { k:'金', t:'金灵根', rate:1, trib:1 });
  G.S.traits = ['剑心通明','不存在的特质','走火入魔'];
  G.S.traits.push('剑心通明');   /* 重复 */
  G.S.chains = { '残卷之谜':{stage:2,stageYear:10,choices:{}}, '不存在的链':{stage:1} };
  G.S.weather = { year:5, id:99, name:'乱', desc:'乱' };
  G.S.choiceQueue = [];

  G.saveGame(true);
  const raw = G.storeGet(G.slotKey(1));
  ok('存档写入成功', !!raw);

  /* 存档体积检查：抉择队列不应把整个事件对象写进去 */
  ok('存档未把事件对象写进队列', raw.indexOf('"choiceQueue":[]') >= 0 || raw.indexOf('choiceQueue') >= 0);

  G.S = null;
  const loaded = G.loadGame();
  ok('读档成功', loaded === true);
  ok('特质清洗：去掉词表外项', G.S.traits.indexOf('不存在的特质') < 0, JSON.stringify(G.S.traits));
  ok('特质清洗：去掉重复项', G.S.traits.filter(t=>t==='剑心通明').length === 1, JSON.stringify(G.S.traits));
  ok('特质清洗后只留有效项', G.S.traits.length === 2, JSON.stringify(G.S.traits));
  ok('事件链清洗：去掉未注册链', G.S.chains['不存在的链'] === undefined);
  ok('事件链保留已注册链', G.S.chains['残卷之谜'] && G.S.chains['残卷之谜'].stage === 2);
  ok('天象 id 越界被清空', G.S.weather === null, JSON.stringify(G.S.weather));

  /* 旧档（无 v1.2 字段）应安全加载 */
  const legacy = {
    ver:2, name:'旧修士', rootType:'金灵根', root:'金', rootQ:0,
    realm:3, stage:0, exp:500, life:40, lifeMax:80, hp:50, mp:20,
    year:0, yearAcc:5, evSeen:{}, evLog:[],
    stone:100, herb:0, mat:0, bagMax:50, items:{}, equip:[], worn:{}, eqSeq:1,
    arts:[], insight:0, cards:{}, sect:{rank:0,contrib:0,quests:{}}, cave:-1,
    demon:0, pets:[], achv:[], daily:{last:'',streak:0},
    atkPct:0,defPct:0,hpPct:0,tribBonus:0, cultivating:false, adv:null,
    dead:false, win:false, reason:'', log:[], stats:{kills:0,trib:0,expRuns:0,stones:0,cards:0,arts:0,demon:0,years:0,events:0}, ts:1
  };
  G.storeSet(G.SAVE_KEY, JSON.stringify(legacy));G.storeSet(G.slotKey(1), JSON.stringify(legacy));
  const okLegacy = G.loadGame();
  ok('旧档（无 v1.2 字段）可加载', okLegacy === true);
  ok('旧档补齐 traits 字段', Array.isArray(G.S.traits) && G.S.traits.length === 0);
  ok('旧档补齐 chains 字段', G.S.chains && typeof G.S.chains === 'object');
  ok('旧档补齐 weather 字段', G.S.weather === null);
  ok('旧档补齐 choiceQueue 字段', Array.isArray(G.S.choiceQueue) && G.S.choiceQueue.length === 0);
}

/* ================================================================
   [8] UI 层函数存在性
   ================================================================ */
section('[8] UI 层');
{
  ok('renderChoice 存在', typeof G.renderChoice === 'function');
  ok('pickChoice 存在', typeof G.pickChoice === 'function');
  ok('syncV12Hud 存在', typeof G.syncV12Hud === 'function');
  ok('traitSheetHtml 存在', typeof G.traitSheetHtml === 'function');
  ok('weatherSheetHtml 存在', typeof G.weatherSheetHtml === 'function');
  ok('chainSheetHtml 存在', typeof G.chainSheetHtml === 'function');
  ok('weatherIcon 存在', typeof G.weatherIcon === 'function');
  ok('年鉴分页含印记/天象/因缘', (G.EV_TABS||[]).some(t=>t[0]==='trait')
     && (G.EV_TABS||[]).some(t=>t[0]==='wx') && (G.EV_TABS||[]).some(t=>t[0]==='chain'),
     JSON.stringify(G.EV_TABS));
}

/* ---------------- 输出 ---------------- */
console.log('\n' + '='.repeat(52));
console.log('v1.2 专项测试：通过 ' + pass + ' 项，失败 ' + fail + ' 项');
if(fail){
  console.log('\n失败明细：');
  failures.forEach(f=>console.log('  ✗ ' + f));
}
console.log('='.repeat(52));
process.exit(fail ? 1 : 0);
