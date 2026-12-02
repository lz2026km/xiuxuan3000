/* ================================================================
   修仙模拟器 · v1.2 事件系统扩展引擎
   ------------------------------------------------------------
   在 v1.1 的年度事件之上补齐四类标杆机制：
     · 永久特质  —— 事件留下不可移除的印记（正/负两面）
     · 天象系统  —— 每年一种环境修正，覆盖全年收益与风险
     · 事件链    —— 跨年份多阶段连续剧情，链必定推进
     · 抉择事件  —— 部分事件弹出 2-3 选项，风险收益明示

   设计约束（与 v1.1 一致）：
     · 引擎层不直接调用 UI 函数；跨层通信走 queueYearToast 通道
     · 折寿（loseLife）不推进年份，增寿（gainLife）同步 lifeMax
     · 所有新字段都要兼容 v1.1 存档（旧档缺字段时安全补齐）
   ================================================================ */

/* ================================================================
   一、永久特质
   ================================================================ */

/* 取特质定义（按名） */
function traitDef(name){
  if(typeof TRAITS==='undefined' || !TRAITS) return null;
  for(var i=0;i<TRAITS.length;i++){
    if(TRAITS[i][0]===name) return TRAITS[i];
  }
  return null;
}

/* 已持有的特质名列表 */
function traitList(){
  if(!S) return [];
  if(!Array.isArray(S.traits)) S.traits=[];
  return S.traits;
}

function hasTrait(name){
  var l=traitList();
  for(var i=0;i<l.length;i++){ if(l[i]===name) return true; }
  return false;
}

/* 施加特质：同名单次生效（不叠加），正面负面同名不重复。
   返回是否成功施加（重复时返回 false，不算失败）。 */
function grantTrait(name){
  var def = traitDef(name);
  if(!def) return false;
  if(hasTrait(name)) return false;
  var l = traitList();
  l.push(name);
  if(S.traits.length > 24) S.traits.shift();
  var sign = def[1];
  var label = (sign>0 ? '<b>'+esc(name)+'</b>' : '<b>'+esc(name)+'</b>');
  /* v1.9.1 审计修复 #2：lifeMax 类特质（「长生久视」+20 / 「命途多舛」-15）
     必须在施加瞬间就改写寿元上限，否则 traitLifeMax() 无处消费。
     同时按当前剩余寿元同步调整 S.life —— 否则上限提高但剩余寿元不变，
     玩家会看到「上限 100 / 剩余 80」而无法真正多活那 20 年。 */
  var ty = def[3], v = def[4];
  if(ty==='lifeMax'){
    var oldMax = safe(S.lifeMax,0);
    var newMax = Math.max(1, oldMax + v);
    S.lifeMax = newMax;
    S.life = clamp(safe(S.life,0) + (newMax - oldMax), 0, newMax);
  }
  log('此事于你身上留下烙印 —— '+label+'（'+def[2]+'）。', sign>0 ? 'good' : 'bad');
  return true;
}

/* 汇总所有已持有特质的效果（按类型累加）
   返回 { atkPct:0, defPct:0, hpPct:0, insight:0, expGain:0, stoneGain:0,
           herbGain:0, demonRate:0, breakBonus:0, regen:0, lifeMax:0 } */
function traitEffects(){
  var acc = {
    atkPct:0, defPct:0, hpPct:0, insight:0, expGain:0, stoneGain:0,
    herbGain:0, demonRate:0, breakBonus:0, regen:0, lifeMax:0
  };
  var l = traitList();
  for(var i=0;i<l.length;i++){
    var d = traitDef(l[i]);
    if(!d) continue;
    var ty = d[3], v = d[4];
    if(typeof acc[ty] === 'number') acc[ty] += v;
  }
  return acc;
}

/* ================================================================
   二、天象系统
   ================================================================ */

/* 掷定当年天象：新年份首次进入时掷一次，全年不变 */
function rollWeather(year){
  if(!S) return null;
  if(!S.weather || typeof S.weather!=='object') S.weather={};
  var w = S.weather;
  if(w.year === year && typeof w.id === 'number') return w;
  /* 掷定：按 WEATHER_WEIGHTS 加权随机 */
  var total=0, i;
  for(i=0;i<WEATHER_WEIGHTS.length;i++) total += WEATHER_WEIGHTS[i][1];
  var r = Math.random()*total, acc=0, chosen=WEATHER_WEIGHTS.length-1;
  for(i=0;i<WEATHER_WEIGHTS.length;i++){
    acc += WEATHER_WEIGHTS[i][1];
    if(r <= acc){ chosen = WEATHER_WEIGHTS[i][0]; break; }
  }
  w.year = year;
  w.id = chosen;
  w.name = WEATHERS[chosen][0];
  w.desc = WEATHERS[chosen][1];
  return w;
}

/* 当年天象（不掷定，只读） */
function currentWeather(){
  if(!S || !S.weather || typeof S.weather.id!=='number') return null;
  return S.weather;
}

/* 天象提供的修正（叠加特质修正）
   返回 { expMul:1, stoneMul:1, herbMul:1, demonRateAdd:0, eventRateMul:1, bloodMoon:false }
   ⚠️ WEATHERS 的结构是 [天象名, 说明, 效果类型, 效果值] —— 索引 2/3，不是 3/4。
      之前写成 def[3]/def[4] 会取到效果值当类型、undefined 当数值，
      导致 switch 全部落空、天象修正静默失效（天象页「无甚增减」）。 */
function weatherEffects(){
  var r = { expMul:1, stoneMul:1, herbMul:1, demonRateAdd:0, eventRateMul:1, bloodMoon:false };
  var w = currentWeather();
  if(!w) return r;
  var def = WEATHERS[w.id];
  if(!def) return r;
  var type = def[2], val = def[3];
  switch(type){
    case 'expGain':
      /* 值 100 表示 ×2；-40 表示 ×0.6 */
      r.expMul = 1 + (val/100);
      break;
    case 'stoneGain':
      r.stoneMul = 1 + (val/100);
      break;
    case 'herbGain':
      r.herbMul = 1 + (val/100);
      break;
    case 'demonRate':
      r.demonRateAdd = val;
      break;
    case 'eventRate':
      r.eventRateMul = 1 + (val/100);
      break;
    case 'bloodMoon':
      r.bloodMoon = true;
      r.stoneMul = 1.5;
      r.demonRateAdd += 20;
      break;
  }
  return r;
}

/* ================================================================
   三、事件链
   ================================================================ */

/* 事件链状态：S.chains = { 链ID: { stage:已完成阶段数, stageYear:上次推进年, choices:{} } } */
function chainState(id){
  if(!S) return null;
  if(!S.chains || typeof S.chains!=='object') S.chains={};
  if(!S.chains[id]) S.chains[id] = { stage:0, stageYear:0, choices:{} };
  return S.chains[id];
}

/* 事件是否属于某个已启动的链，且是下一阶段 */
function chainEligible(ev, year){
  if(!ev || !ev[10] || !ev[10].l) return false;
  var L = ev[10].l;
  var id = L[0], stage = parseInt(L[1],10), gap = parseInt(L[2],10);
  var st = chainState(id);
  if(!st) return false;
  if(stage !== st.stage + 1) return false;   /* 只推进下一阶段 */
  if(year - st.stageYear < Math.max(1,gap)) return false;  /* 间隔年未到 */
  return true;
}

/* 推进事件链：把该链的阶段水位推进一格。
   链必定推进 —— 即使玩家选了「坏结果」的选项，链也照常前进，
   避免「选错卡死」的死状态。 */
function advanceChain(ev, year, choiceIdx){
  if(!ev || !ev[10] || !ev[10].l) return false;
  var L = ev[10].l;
  var id = L[0], stage = parseInt(L[1],10), gap = parseInt(L[2],10);
  var st = chainState(id);
  if(!st) return false;
  st.stage = stage;
  st.stageYear = year;
  if(choiceIdx !== undefined && choiceIdx !== null && choiceIdx >= 0){
    st.choices[id + '#' + stage] = choiceIdx;
  }
  var meta = (typeof EVENT_CHAINS!=='undefined') ? EVENT_CHAINS[id] : null;
  if(meta){
    var hint = meta[2] && meta[2][Math.min(stage-1, meta[2].length-1)];
    log('【'+esc(meta[0])+'】'+esc(hint||'又有新的进展')+'（第 '+stage+' 阶段）。','sect');
  }
  return true;
}

/* 是否还有后续阶段 */
function chainHasNext(ev){
  if(!ev || !ev[10] || !ev[10].l) return false;
  var L = ev[10].l;
  var gap = parseInt(L[2],10);
  return gap > 0;
}

/* ================================================================
   四、抉择事件
   ================================================================ */

/* 事件是否带抉择 */
function eventHasChoice(ev){
  return !!(ev && ev[10] && Array.isArray(ev[10].o) && ev[10].o.length >= 2);
}

/* 取出抉择分支 */
function eventOptions(ev){
  if(!eventHasChoice(ev)) return null;
  return ev[10].o;
}

/* 结算某个选项的效果（返回可读文本数组） */
function resolveChoiceOption(ev, idx){
  var outs = [];
  var opts = eventOptions(ev);
  if(!opts || idx<0 || idx>=opts.length) return outs;
  var e = opts[idx].e;
  if(!Array.isArray(e)) return outs;
  for(var i=0;i<e.length;i++){
    var pair = e[i];
    if(!pair || pair.length<2) continue;
    var t = pair[0], v = pair[1];
    if(t==='none' || t===undefined || t===null) continue;
    var txt = applyEventEffect(t, v);
    if(txt) outs.push(txt);
  }
  return outs;
}

/* 抉择队列：同年可能同时触发多个层级的事件（例：第 10 年既有仙变又有大事），
   若只留一个槽位，后触发的事件会被静默覆盖、玩家永远选不到。
   故用队列 FIFO 排队，UI 层逐个弹出。 */
function choiceQueue(){
  if(!S) return [];
  if(!Array.isArray(S.choiceQueue)) S.choiceQueue=[];
  return S.choiceQueue;
}

/* 抉择事件入队：交给 UI 层弹出选择窗口。
   引擎层不直接弹窗（跨层解耦），把待决事件放进队列，
   UI 层在渲染循环里消费。

   v1.9.1 审计修复 #9 / #10：
   #9 —— 队列满 6 条时 shift() 丢弃最旧事件，而该事件在入队前已被
         markEventSeen() 置位 ⇒ 既没结算本体效果、也不会再触发，
         玩家**永久损失**该事件的收益，且事件链就此卡断。
         现在溢出时：① 把被挤出的事件退回「未触发」状态，
         ② 立即结算它的本体效果作为补偿，③ 上限提到 12。
   #10 —— 去重此前按「纯事件名」，而 eventKey 已用「名 + 正文哈希」
         解决同名遮蔽。两者不一致 ⇒ 同名不同文的事件会互相吞掉。
         现在统一用 eventKey。 */
var CHOICE_QUEUE_MAX = 12;
function queueChoice(ev, year, tier){
  if(!S || !ev) return;
  var q = choiceQueue();
  /* 同一事件（名 + 正文）不应让玩家连选两次 */
  var k = (typeof eventKey==='function') ? eventKey(ev) : String(ev[0]);
  for(var i=0;i<q.length;i++){
    if(q[i] && q[i].ev){
      var qk = (typeof eventKey==='function') ? eventKey(q[i].ev) : String(q[i].ev[0]);
      if(qk===k) return;
    }
  }
  /* 溢出保护：挤出的事件不能凭空消失 */
  while(q.length >= CHOICE_QUEUE_MAX){
    var dropped = q.shift();
    if(!dropped || !dropped.ev) continue;
    /* ① 退回未触发状态（让玩家日后还能遇到） */
    if(typeof unmarkEventSeen==='function') unmarkEventSeen(dropped.ev);
    /* ② 立即结算本体效果作为补偿，避免收益凭空蒸发 */
    var pairs=[[dropped.ev[3],dropped.ev[4]],[dropped.ev[5],dropped.ev[6]],[dropped.ev[7],dropped.ev[8]]];
    var gained=[];
    for(var pi=0;pi<pairs.length;pi++){
      var pt=pairs[pi][0], pv=pairs[pi][1];
      if(!pt || pt==='none') continue;
      if(typeof applyEventEffect==='function'){
        var ptxt = applyEventEffect(pt, pv);
        if(ptxt) gained.push(ptxt);
      }
    }
    if(gained.length && typeof log==='function'){
      log('抉择之事积压过多，「'+esc(String(dropped.ev[0]))+'」的机缘已由天道先行代偿：'+gained.join('，')+'。','sys');
    }
  }
  q.push({ ev: ev, year: year, tier: tier });
}

/* 当前待决事件（队列首项） */
function currentChoice(){
  var q = choiceQueue();
  if(!q.length) return null;
  return q[0];
}

/* 玩家做出抉择后调用：结算该选项 + 推进事件链 + 落年鉴 */
function commitChoice(idx){
  var q = choiceQueue();
  if(!q.length) return null;
  var pc = q.shift();
  var ev = pc.ev, year = pc.year, tier = pc.tier;
  var opts = eventOptions(ev);
  /* v1.9.1 审计修复 #27：eventOptions 可能返回**空数组**（事件被数据结构损坏
     或扩展对象缺失时）。此前 `idx>=opts.length` 会把 idx 归 0，
     但空数组的 opts[0] 是 undefined —— 后面 `opts[idx].t` 直接抛 TypeError，
     整个抉择流程崩掉，队列被 shift 掉的事件就此丢失。
     现在：选项为空时只结算事件本体效果，不做分支结算，并给出可见提示。 */
  var hasOpts = !!(opts && opts.length);
  if(!hasOpts) idx=0;
  else if(idx<0 || idx>=opts.length) idx=0;
  var parts = resolveChoiceOption(ev, idx);
  /* 事件本体效果仍要结算（有些事件既有本体效果又有抉择） */
  var pairs = [[ev[3],ev[4]],[ev[5],ev[6]],[ev[7],ev[8]]];
  for(var i=0;i<pairs.length;i++){
    var t=pairs[i][0], v=pairs[i][1];
    if(!t || t==='none') continue;
    var txt = applyEventEffect(t, v);
    if(txt) parts.push(txt);
  }
  /* 事件链推进（无论选哪个都推进，避免卡死） */
  if(ev[10] && ev[10].l) advanceChain(ev, year, idx);
  /* 落年鉴 */
  if(!S.evLog) S.evLog=[];
  var note = hasOpts ? ('抉择：' + (opts[idx].t || '（未名）')) : '抉择：此事无从择（数据有缺）';
  S.evLog.push({n:String(ev[0]), y:year, t:tier, e:parts.join('，') + '｜' + note});
  if(S.evLog.length > 120) S.evLog.splice(0, S.evLog.length-120);
  S.stats.events = (S.stats.events||0) + 1;
  var tag = tier===3 ? '【轰动仙界】' : (tier===2 ? '【大事】' : '【岁月】');
  if(hasOpts){
    log(tag+'第 '+year+' 年 · '+esc(String(ev[0]))+'：你选择了「'+esc(opts[idx].t||'—')+'」'
        + (parts.length?('（'+parts.join('，')+'）'):'')
        + (opts[idx].r?('　'+esc(opts[idx].r)):''), tier===3?'lore':(tier===2?'sect':'sys'));
  } else {
    log(tag+'第 '+year+' 年 · '+esc(String(ev[0]))+'：此事本无可择之处，机缘自现。'
        + (parts.length?('（'+parts.join('，')+'）'):''), tier===3?'lore':(tier==2?'sect':'sys'));
  }
  queueYearToast('抉择 · '+String(ev[0]), tier===3?'good':'');
  try{ if(typeof checkAchv==='function') checkAchv(); }catch(e){}
  /* 折寿型事件可能致死 */
  if(!S.dead && !S.win && safe(S.life,0)<=0){
    if(typeof checkLifeDead==='function') checkLifeDead();
  }
  return { parts:parts, opt:hasOpts ? opts[idx] : null };
}

/* ================================================================
   五、特质/天象 与既有系统的接线
   ================================================================ */

/* 修为获取倍率：基础 1 + 天象 + 特质 + 功法 expGain（v1.5 口径统一：
   历练奖励已直接乘 artBonus().expGain，此处补齐年度事件同权） */
function expGainMul(){
  var m = 1;
  m *= difficultyMul('exp');   /* v1.6 难度倍率 */
  var we = weatherEffects();
  m *= we.expMul;
  var te = traitEffects();
  m *= (1 + te.expGain/100);
  m *= (1 + safe(artBonus().expGain,0));
  /* v1.9.1 审计修复 #13：接入法宝限时增益（镇魔宝塔 修为 +30%） */
  var tb = (typeof treasureBuff==='function') ? treasureBuff() : {expPct:0};
  m *= (1 + safe(tb.expPct,0)/100);
  return Math.max(0, m);
}

/* 灵石获取倍率 */
function stoneGainMul(){
  var m = 1;
  var we = weatherEffects();
  m *= we.stoneMul;
  var te = traitEffects();
  m *= (1 + te.stoneGain/100);
  return Math.max(0, m);
}

/* 药材获取倍率：天象 + v1.4 接线修复的功法 herbGain（丹霞诀「炼丹事半功倍」） */
function herbGainMul(){
  var m = 1;
  var we = weatherEffects();
  m *= we.herbMul;
  var ab = artBonus();
  m *= (1 + safe(ab.herbGain,0));
  return Math.max(0, m);
}

/* 心魔增速倍率（<1 为减缓，>1 为加快） */
function demonRateMul(){
  var m = 1;
  var te = traitEffects();
  m *= (1 + te.demonRate/100);
  var we = weatherEffects();
  m *= (1 + we.demonRateAdd/100);
  return Math.max(0, m);
}

/* 突破成功率加成（百分点） */
function breakBonus(){
  return traitEffects().breakBonus;
}

/* 每回合气血自愈（可为负） */
function traitRegen(){
  return traitEffects().regen;
}

/* 特质提供的寿元上限加成 */
function traitLifeMax(){
  return traitEffects().lifeMax;
}
