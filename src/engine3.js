/* ================================================================
   修仙模拟器 · 引擎层 3：时间轴 / 年度事件系统
   ------------------------------------------------------------
   时间模型：
     游戏内年份 S.year 由「已消耗的寿元」折算推进 ——
     闭关每秒消耗 0.03 年寿元，历练每次 0.1 年，突破/事件亦扣寿元，
     这些消耗累加起来就是「过去了多少年」。
     这样年份与现有寿元体系天然统一，无需额外操作或计时器。

   事件分层：
     层级 1（普通）  —— 每满 1 年触发
     层级 2（重大）  —— 每满 5 年触发
     层级 3（轰动）  —— 每满 10 年触发
   ================================================================ */

/* ---------------- 时间推进 ----------------
   关键语义区分（三种寿元变动，绝不能混为一谈）：
     · spendTime(n) —— 时间流逝：闭关、历练消耗的寿元。岁月真的过去了 → 推进年份
     · loseLife(n)  —— 折寿：突破失败、天劫、事件惩罚扣的寿元。
                      那是「本可活而没活」的寿数，岁月并未因此多走 → 不推进年份
     · gainLife(n)  —— 增寿：丹药、奇遇给的寿元 → 不推进年份
   若把折寿也算成时间流逝，一次天劫扣 10 年会瞬间触发十余个事件，体验失控。 */

/* 时间流逝：扣寿元 + 推进年份 */
function spendTime(n){
  n = safe(n,0);
  if(n<=0 || !S) return 0;
  S.life = Math.max(0, safe(S.life,0) - n);
  /* yearAcc 必须始终是有限数：safe() 对 undefined 会返回 0，但要防 NaN 传入 */
  var acc = safe(S.yearAcc,0);
  if(!isFinite(acc) || acc<0) acc = 0;
  S.yearAcc = acc + n;
  return n;
}
/* 折寿：只扣寿元，不推进年份
   判死收口放在这里 —— 所有折寿路径（事件、天劫、突破失败）都自动获得
   「寿元归零即刻判死」的一致行为，不会出现「HUD 已判死却无结算画面」
   或存档下 life=0/dead=false 的假死档。 */
function loseLife(n){
  n = safe(n,0);
  if(n<=0 || !S) return 0;
  S.life = Math.max(0, safe(S.life,0) - n);
  if(S.life<=0 && !S.dead && !S.win && typeof checkLifeDead === 'function'){
    checkLifeDead();
  }
  return n;
}
/* 增寿：寿元与寿元上限同步增加（保持寿元条比例合理） */
function gainLife(n){
  n = safe(n,0);
  if(n<=0 || !S) return 0;
  S.life = safe(S.life,0) + n;
  S.lifeMax = safe(S.lifeMax,0) + n;
  return n;
}

/* 当前游戏内年份（向下取整，保证不早触发） */
function currentYear(){
  if(!S) return 0;
  return Math.max(0, Math.floor(safe(S.yearAcc,0) + 1e-9));
}

/* 依据当前时间推进年份并触发到期事件。
   跨过多少年就补发多少事件。
   单次补发有上限（防刷屏），但**绝不能静默丢弃事件**：
   预算耗尽时改为「压缩模式」——剩余年份只补发高层级（轰动/重大），
   普通事件按年轮转择要补发，并在结束时明确告知玩家有多少年被略过。 */
function syncYearAndEvents(){
  if(!S || gameOver()) return;
  var y = currentYear();
  if(y <= safe(S.year,0)) return;

  var start = Math.floor(safe(S.year,0));
  var maxFire = 12;                 /* 单次最多补发的事件数，防刷屏 */
  var fired = 0;
  var omitted = [];                 /* 因预算耗尽而未单独触发普通事件的年份 */
  var compressed = false;

  for(var yy = start + 1; yy <= y; yy++){
    /* v1.2：进入新年份时掷定天象（当年生效，覆盖全年） */
    if(typeof rollWeather === 'function'){
      var w = rollWeather(yy);
      if(w && w.year === yy){
        /* 只在年初播报一次，避免每年都刷屏 */
        if(typeof S.weatherLogYear === 'undefined' || S.weatherLogYear !== yy){
          S.weatherLogYear = yy;
          log('【'+esc(w.name)+'】'+esc(w.desc)+'。', w.id===2 ? 'bad' : 'sys');
        }
      }
    }
    /* 该年份应有的层级（从高到低） */
    var tiers = [];
    if(yy % 10 === 0) tiers.push(3);
    if(yy % 5 === 0) tiers.push(2);
    tiers.push(1);

    for(var ti=0; ti<tiers.length; ti++){
      if(fired >= maxFire){
        /* 预算耗尽：高层级仍补发（重大/轰动是玩家期待的内容，不能丢），
           普通事件记入 omitted，稍后压缩为一条提示。 */
        compressed = true;
        if(tiers[ti] >= 2){
          var ev2 = fireYearEvent(tiers[ti], yy);
          if(ev2) fired++;
        } else {
          omitted.push(yy);
        }
        continue;
      }
      var ev = fireYearEvent(tiers[ti], yy);
      if(ev) fired++;
    }
    /* v1.9.1 审计修复 #14：「流星雨」天象声明「事件触发频率翻倍」，
       但 weatherEffects().eventRateMul 此前**没有任何消费者** —— 天象 8 选 1，
       有 1/4 概率抽到后完全无效。
       现在把它接到事件补发上：倍率 M 意味着当年额外补发 M-1 条普通层事件。 */
    var erMul = 1;
    if(typeof weatherEffects==='function'){
      var we = weatherEffects();
      erMul = Math.max(1, safe(we.eventRateMul,1));
    }
    if(erMul > 1){
      var extra = Math.floor(erMul) - 1;
      for(var ei=0; ei<extra; ei++){
        if(fired >= maxFire) break;
        var evx = fireYearEvent(1, yy);
        if(evx) fired++;
      }
    }
    S.year = yy;
    S.stats.years = yy;
    /* v1.8：新年份的例行事务 —— 书信投递 / 悬赏榜换榜 / 任务期限检查 */
    if(typeof letterDeliver === 'function'){
      var lt = letterDeliver();
      if(lt){
        log('一只青鸟落在窗棂，投来'+esc(lt.from)+'的书信。','lore');
        if(typeof toast==='function') toast('📬 收到 '+esc(lt.from)+' 的来信','sys');
        if(typeof sfxPlay==='function') sfxPlay('quest');
      }
    }
    if(typeof bountyRoll === 'function') bountyRoll();
    if(typeof taskFailCheck === 'function') taskFailCheck();
  }
  /* 年份水位推到目标年，避免下次重复堆积 */
  S.year = y;

  /* 压缩模式的告知：让玩家知道这段岁月被合并处理了，而不是以为无事发生 */
  if(compressed){
    if(omitted.length){
      log('岁月倏忽，'+omitted.length+' 年间的琐碎与机缘一掠而过，只余些微痕迹。','sys');
    }
    /* 普通事件若整年都没触发过，则补一条「岁月无事」占位，保证每年都有痕迹 */
    var seenYears = {};
    for(var si=0; si<S.evLog.length; si++){ seenYears[S.evLog[si].y] = 1; }
    var missing = [];
    for(var my=start+1; my<=y; my++){ if(!seenYears[my]) missing.push(my); }
    if(missing.length>0 && missing.length<=40){
      for(var mi=0; mi<missing.length; mi++){
        S.evLog.push({n:'岁月无奇', y:missing[mi], t:1, e:''});
      }
      if(S.evLog.length > 120) S.evLog.splice(0, S.evLog.length-120);
    }
  }
}

/* ---------------- 事件抽取 ---------------- */
function eventsOfTier(tier){
  if(typeof EVENTS === 'undefined' || !EVENTS || !EVENTS.length) return [];
  var out=[], i;
  for(i=0;i<EVENTS.length;i++){
    var e=EVENTS[i];
    if(!e || e.length < 10) continue;
    if(String(e[1]) !== String(tier)) continue;
    out.push(e);
  }
  return out;
}

/* 事件门槛：境界不足的不能触发。 */
function eventUnlocked(ev){
  if(!ev) return false;
  var need = clamp(Math.floor(safe(ev[2],0)),0,REALMS.length-1);
  return S.realm >= need;
}

/* 已触发过的事件不再重复（同一存档内）
   v1.3：事件库存在少量同名不同文的事件（撰写期遗留），若继续以「事件名」为键，
   同名事件会互相遮蔽、其中一条永远无法触发。改用「名 + 正文指纹」复合键；
   同时兼容 v1.2 旧存档里以纯名字写入的键 —— 旧键命中即视为已见。 */
function eventKey(ev){
  var nm = String(ev[0]||'');
  var body = String(ev[9]||'');
  var fp = 0;
  for(var i=0;i<body.length;i++){ fp = ((fp*31 + body.charCodeAt(i))|0); }
  return nm + '#' + (fp>>>0).toString(36);
}
function eventSeen(ev){
  if(!ev) return false;
  if(!S.evSeen) S.evSeen = {};
  /* 旧档兼容：纯名字键存在 → 视为已见 */
  if(S.evSeen[String(ev[0])]) return true;
  return !!S.evSeen[eventKey(ev)];
}
function markEventSeen(ev){
  if(!ev) return;
  if(!S.evSeen) S.evSeen = {};
  S.evSeen[eventKey(ev)] = 1;
  /* v1.9.1 审计修复 #21：evSeen 原本无容量上限，
     长期游玩（尤其大额寿元丹 / 闭关数十年）会让存档无限膨胀。
     现在保留最近 600 条 —— 超出时按插入顺序淘汰最早的。 */
  var ks = Object.keys(S.evSeen);
  if(ks.length > 600){
    for(var i=0;i<ks.length-600;i++) delete S.evSeen[ks[i]];
  }
}
/* v1.9.1 审计修复 #9：撤销「已见」标记 ——
   抉择队列溢出时把被挤出的事件退回未触发状态，玩家日后还能遇到它。 */
function unmarkEventSeen(ev){
  if(!ev || !S.evSeen) return;
  delete S.evSeen[eventKey(ev)];
}

/* 抽取一个本层级可用事件（未见过 + 境界够）。
   候选不足时允许重复已见事件，避免出现「这一年什么也没发生」。
   v1.2：事件链的下一阶段优先于普通候选 —— 链是玩家已经投入的叙事，
   若被随机事件挤掉，玩家会觉得「答应过的事被忘了」。 */
function pickYearEvent(tier){
  var pool = eventsOfTier(tier);
  if(!pool.length) return null;
  var ok=[], i;
  for(i=0;i<pool.length;i++){
    if(eventUnlocked(pool[i]) && !eventSeen(pool[i])) ok.push(pool[i]);
  }
  if(!ok.length){
    for(i=0;i<pool.length;i++) if(eventUnlocked(pool[i])) ok.push(pool[i]);
  }
  if(!ok.length) return null;
  /* v1.2：已启动事件链的下一阶段优先 */
  if(typeof chainEligible === 'function'){
    var year = currentYear();
    var chainable = [];
    for(i=0;i<ok.length;i++){
      if(chainEligible(ok[i], year)) chainable.push(ok[i]);
    }
    if(chainable.length) return pick(chainable);
  }
  return pick(ok);
}

/* ---------------- 事件效果结算 ---------------- */
/* 效果类型 -> 中文名，用于事件年鉴与提示文案 */
var EVENT_EFFECT_LABEL = {
  exp:'修为', stone:'灵石', herb:'药材', mat:'材料', life:'寿元',
  mind:'心魔', insight:'悟性', hp:'气血', mp:'灵力',
  atkPct:'攻击', defPct:'防御', hpPct:'气血上限',
  contrib:'宗门贡献', demonWar:'心魔劫',
  card:'机缘卡', item:'道具', artifact:'法宝', arts:'功法'
};

/* v1.2：特质字段归一化 —— spec §1.3 允许两种写法：
   扁平 t: ['剑心通明', 1]；嵌套 t: [['剑心通明',1], ['走火入魔',-1]]
   统一返回 [[名, 正负], ...]；非法元素直接跳过，避免把字符串拆成单字。 */
function normalizeEventTraits(t){
  if(!t || !Array.isArray(t) || !t.length) return [];
  if(typeof t[0] === 'string') return [[t[0], t[1]]];
  var out = [];
  for(var i=0; i<t.length; i++){
    var tr = t[i];
    if(Array.isArray(tr) && tr.length>=2) out.push([tr[0], tr[1]]);
  }
  return out;
}

/* 结算单个效果，返回展示文本 */
function applyEventEffect(type, val){
  var out='';
  if(val===undefined || val===null) return '';
  switch(type){
    case 'exp':
      if(!val) return '';
      /* v1.2：修为获取受天象与特质修正 */
      if(val>0 && typeof expGainMul==='function') val = Math.round(val*expGainMul());
      S.exp=Math.max(0, S.exp+val);
      out = (val>0?'修为 +':'修为 ') + fmt(val);
      break;
    case 'stone':
      if(!val) return '';
      /* v1.2：灵石获取受天象与特质修正 */
      if(val>0 && typeof stoneGainMul==='function') val = Math.round(val*stoneGainMul());
      S.stone=Math.max(0, S.stone+val);
      if(val>0) S.stats.stones+=val;
      out = (val>0?'灵石 +':'灵石 ') + fmt(val);
      break;
    case 'herb':
      if(!val) return '';
      if(val>0 && typeof herbGainMul==='function') val = Math.round(val*herbGainMul());
      S.herb=Math.max(0, S.herb+val);
      out = (val>0?'药材 +':'药材 ') + fmt(val);
      break;
    case 'mat':
      if(!val) return '';
      S.mat=Math.max(0, S.mat+val);
      out = (val>0?'材料 +':'材料 ') + fmt(val);
      break;
    case 'life':
      if(!val) return '';
      /* 事件里的寿元变动同样是「折寿/增寿」语义，不推进年份 */
      if(val>0) gainLife(val); else loseLife(-val);
      out = (val>0?'寿元 +':'寿元 ') + fmt(val) + ' 年';
      break;
    case 'trait':
      /* v1.2：施加永久特质（抉择分支内使用） */
      if(typeof val!=='string') return '';
      if(typeof grantTrait!=='function') return '';
      if(grantTrait(val)){ out = '特质《'+val+'》'; }
      else { out = '你已有「'+val+'」'; }
      break;
    case 'mind':
      if(!val) return '';
      S.demon=clamp(S.demon+val, 0, 200);
      /* 心魔值变化计入统计（与 addDemon 口径一致） */
      if(val>0) S.stats.demon=(S.stats.demon||0)+val;
      /* 心魔被压到 0 时应同时清掉「心魔劫将至」标志，否则下次突破白吃一次心魔劫 */
      if(S.demon<=0 && S.demonWar){
        S.demonWar=false;
      }
      if(S.demon>=100 && !S.demonWar){
        S.demonWar=true;
        log('心魔反噬之力攒至极限！下次突破将引来 <b>心魔劫</b>。','bad');
      }
      out = (val>0?'心魔 +':'心魔 ') + fmt(val);
      break;
    case 'demon':
      /* 与 mind 等价的心魔值（构筑期白名单允许 'demon'，引擎必须实现，
         否则这类事件的效果会被静默丢弃） */
      if(!val) return '';
      S.demon=clamp(S.demon+val, 0, 200);
      if(val>0) S.stats.demon=(S.stats.demon||0)+val;
      if(S.demon<=0 && S.demonWar) S.demonWar=false;
      if(S.demon>=100 && !S.demonWar){
        S.demonWar=true;
        log('心魔反噬之力攒至极限！下次突破将引来 <b>心魔劫</b>。','bad');
      }
      out = (val>0?'心魔 +':'心魔 ') + fmt(val);
      break;
    case 'insight':
      if(!val) return '';
      S.insight=Math.max(0, S.insight+val);
      out = (val>0?'悟性 +':'悟性 ') + fmt(val);
      break;
    case 'hp':
      if(!val) return '';
      S.hp=clamp(S.hp+val, 0, maxHp());
      /* 气血归零在本作不直接判死（气血可恢复），但必须让玩家知情，
         否则「气血被事件打空」会表现为进秘境第一回合即战败，像被偷了。 */
      if(S.hp<=0 && val<0) out = '气血 '+fmt(val)+'（已尽）';
      else out = (val>0?'气血 +':'气血 ') + fmt(val);
      break;
    /* v1.9.1 审计修复 #8：补齐数据层已使用、引擎层未登记的「heal」效果。
       「雪宫暖泉」（tier1 exp=135 heal=30）此前被 default 分支静默丢弃 ——
       玩家只拿到修为，热泉回血完全失效。
       架构上更重要的是：default 分支现在改为**可见告警**，
       避免下一个新增效果类型再次「无声消失」。 */
    case 'heal':
      if(!val) return '';
      S.hp=clamp(S.hp+val, 0, maxHp());
      out = '气血回复 ' + fmt(val);
      break;
    case 'mp':
      if(!val) return '';
      S.mp=clamp(S.mp+val, 0, maxMp());
      out = (val>0?'灵力 +':'灵力 ') + fmt(val);
      break;
    case 'atkPct':
      if(!val) return '';
      S.atkPct=clamp(S.atkPct+val, -80, 300);
      out = (val>0?'攻击 +':'攻击 ') + val + '%';
      break;
    case 'defPct':
      if(!val) return '';
      S.defPct=clamp(S.defPct+val, -80, 300);
      out = (val>0?'防御 +':'防御 ') + val + '%';
      break;
    case 'hpPct':
      if(!val) return '';
      S.hpPct=clamp(S.hpPct+val, -80, 300);
      out = (val>0?'气血上限 +':'气血上限 ') + val + '%';
      break;
    case 'contrib':
      if(!val) return '';
      S.sect.contrib=Math.max(0, S.sect.contrib+val);
      /* 贡献达标应立即晋封（宗门面板承诺「贡献够了自动晋封」，
         doQuest / sectDaily 都会调 checkRankUp，事件也必须一致） */
      if(val>0 && typeof checkRankUp === 'function') checkRankUp();
      out = (val>0?'宗门贡献 +':'宗门贡献 ') + fmt(val);
      break;
    case 'demonWar':
      if(!val) return '';
      S.demonWar=true;
      /* 心魔劫将至：即使心魔值为 0 也要让玩家看得见，
         故这里把心魔值至少提到 1，避免 HUD 的心魔行整行隐藏 */
      if(S.demon<1){ S.demon=1; }
      out = '心魔劫将至';
      break;
    case 'card':
      if(!val) return '';
      /* v1.9.1 审计修复 #23：改用 CARD_INDEX 哈希表（原为每次线性扫描 CARDS） */
      var cidx = (typeof CARD_INDEX!=='undefined' && CARD_INDEX[val]!==undefined) ? CARD_INDEX[val] : -1;
      if(cidx<0){
        /* 兜底：哈希表未命中时再扫一次（防止数据层新增卡牌未登记索引） */
        for(var ci=0; ci<CARDS.length; ci++){ if(CARDS[ci][0]===val){ cidx=ci; break; } }
      }
      if(cidx>=0){ applyCard(cidx); out = '机缘卡《'+val+'》'; }
      else out = '';
      break;
    case 'item':
      if(!val) return '';
      var iidx = ITEM_INDEX[val];
      if(iidx===undefined){ out = '（道具 '+val+' 已不可得）'; break; }
      if(addItem(iidx,1)) out = '道具《'+val+'》×1';
      else out = '储物袋已满，《'+val+'》只得作罢';   /* 背包满时必须给出提示，不能静默消失 */
      break;
    case 'artifact':
      if(!val) return '';
      var rarIdx = clamp(1 + Math.floor(S.realm/2), 1, RARITY.length-1);
      var baseIdx = 42 + Math.floor(Math.random()*8);
      if(baseIdx>49) baseIdx=49;
      if(!bagFull()){
        S.equip.push(makeEquip(baseIdx, S.realm, rarIdx));
        out = '获得法宝级装备';
      } else {
        out = '储物袋已满，法宝无处安放';
      }
      break;
    case 'arts':
      if(!val) return '';
      var pool2=[], ai;
      for(ai=0; ai<ARTS.length; ai++){
        if(S.realm >= ARTS[ai][5] && !artOwned(ai)) pool2.push(ai);
      }
      if(pool2.length){
        var got = pick(pool2);
        S.arts.push({id:got, lv:1});
        out = '参悟功法《'+ARTS[got][0]+'》';
      } else {
        out = '所习功法已臻圆满，再无可参悟者';   /* 无可选目标时必须提示，不能静默 */
      }
      break;
    default:
      /* v1.9.1 审计修复 #8：default 分支不再静默丢弃 ——
         返回可见文案并在控制台告警，让「数据层用了引擎不支持的效果」立刻暴露，
         而不是表现为「事件照常触发但效果消失」这种最难排查的故障。 */
      if(typeof console!=='undefined' && console.warn){
        console.warn('[事件效果] 未支持的效果类型: '+String(type)+'（值: '+String(val)+'）');
      }
      out = '（未知效果 '+String(type)+'）';
      break;
  }
  return out;
}

/* ---------------- 事件触发 ---------------- */
function fireYearEvent(tier, year){
  if(!S || gameOver()) return null;
  var ev = pickYearEvent(tier);
  if(!ev) return null;
  markEventSeen(ev);
  var name = String(ev[0]);
  var body = String(ev[9]||'');
  var parts = [];

  /* v1.2：抉择型事件 —— 交给 UI 层弹窗，由玩家拍板后才结算。
     引擎层不直接结算本体效果（否则玩家还没选，收益已经入账了）。 */
  if(typeof eventHasChoice==='function' && eventHasChoice(ev)){
    var cls0 = tier===3 ? 'lore' : (tier===2 ? 'sect' : 'sys');
    var tag0 = tier===3 ? '【轰动仙界】' : (tier===2 ? '【大事】' : '【岁月】');
    log(tag0+'第 '+year+' 年 · '+esc(name)+'：'+esc(body), cls0);
    queueChoice(ev, year, tier);
    return ev;
  }

  /* 结算三组效果 */
  var pairs = [[ev[3],ev[4]],[ev[5],ev[6]],[ev[7],ev[8]]];
  for(var i=0;i<pairs.length;i++){
    var t=pairs[i][0], v=pairs[i][1];
    if(!t || t==='none') continue;
    var txt = applyEventEffect(t,v);
    if(txt) parts.push(txt);
  }

  /* v1.2：施加永久特质（兼容扁平 / 嵌套两种写法）
     grantTrait 内部以 hasTrait 去重，同一特质不会重复施加。 */
  if(ev[10] && Array.isArray(ev[10].t)){
    var traitPairs = normalizeEventTraits(ev[10].t);
    for(var ti=0; ti<traitPairs.length; ti++){
      var tarr = traitPairs[ti];
      if(!tarr || !tarr[0]) continue;
      if(typeof grantTrait==='function') grantTrait(String(tarr[0]));
    }
  }

  /* v1.2：推进事件链（无抉择的事件也可能属于某条链） */
  if(ev[10] && ev[10].l && typeof advanceChain==='function'){
    advanceChain(ev, year, null);
  }

  /* 记录到事件年鉴 */
  if(!S.evLog) S.evLog = [];
  S.evLog.push({n:name, y:year, t:tier, e:parts.join('，')});
  if(S.evLog.length > 120) S.evLog.splice(0, S.evLog.length-120);
  S.stats.events = (S.stats.events||0) + 1;

  var cls = tier===3 ? 'lore' : (tier===2 ? 'sect' : 'sys');
  var tag  = tier===3 ? '【轰动仙界】' : (tier===2 ? '【大事】' : '【岁月】');
  log(tag+'第 '+year+' 年 · '+name+'：'+body+(parts.length?('（'+parts.join('，')+'）'):''), cls);
  /* toast / checkAchv 都依赖 UI 层（renderToasts / 成就面板）。
     引擎层不直接调用，改为入队，由 UI 层在渲染循环里消费，
     避免「引擎先于 UI 加载」时的引用缺失导致事件链被中断。
     注意：所有层级都要入队 —— 否则 tier-1（占 69 条）带来的成就判定会被无限延后。 */
  /* v1.3：toast 语义按事件效果正负判定，不再让轰动层恒显「喜讯绿」。
     灾祸类（折寿/心魔/气血损失为主）显示警示色，机缘类显示喜讯色，
     中性事件沿用默认色。 */
  (function(){
    var delta=0;
    for(var pi=3;pi<=8;pi+=2){
      var pt=ev[pi], pv=Number(ev[pi+1]);
      if(!isFinite(pv)||pv===0) continue;
      if(pt==='life'||pt==='hp'||pt==='exp'||pt==='stone'||pt==='herb'||pt==='mat'||pt==='contrib'||pt==='insight'){
        delta += pv;                 /* 正值=收益，负值=损失 */
      } else if(pt==='mind'||pt==='demonWar'){
        delta -= pv;                 /* 心魔/心魔劫：上涨为坏事 */
      }
    }
    var cls = delta<-10?'bad':(delta>10?'good':(tier===3?'lore':''));
    queueYearToast(tag+name, cls);
  })();

  /* 成就判定：checkAchv 内部会调 toast，而 toast 依赖 UI 层。
     toast / log 已做「UI 未就绪则安全降级」处理，故此处可直接调用；
     若 UI 层完全缺失，try-catch 兜底，交给 UI 层每帧的 drainYearToasts 结算。 */
  try{
    if(typeof checkAchv === 'function') checkAchv();
  }catch(e){ /* UI 未就绪时忽略，交给 UI 层兜底 */ }

  /* 事件可能把寿元打到 0（折寿型事件），必须立刻判定身死，
     否则会出现「HUD 已判死但没有结算画面」的假死状态，甚至存下假死档。 */
  if(!S.dead && !S.win && safe(S.life,0) <= 0){
    if(typeof checkLifeDead === 'function') checkLifeDead();
  }
  return ev;
}

/* 事件产生的待办提示，由 UI 层消费 */
function queueYearToast(msg, cls){
  if(!S) return;
  if(!S.evToasts) S.evToasts=[];
  S.evToasts.push({m:String(msg), c:cls||''});
  if(S.evToasts.length>8) S.evToasts.splice(0, S.evToasts.length-8);
}
/* UI 层调用：取出并提示 */
function drainYearToasts(){
  if(!S) return;
  var hasToast = S.evToasts && S.evToasts.length;
  if(hasToast){
    var list = S.evToasts;
    S.evToasts = [];
    for(var i=0;i<list.length;i++){ toast(list[i].m, list[i].c); }
  }
  /* 成就判定每次都跑（不依赖队列是否有内容），保证 tier-1 事件也能及时解锁成就 */
  checkAchv();
}
/* 距离下一次事件的提示（给 HUD 用） */
function nextEventInfo(){
  var base = currentYear();
  var next1 = base + 1;
  var next5 = (Math.floor(base/5)+1)*5;
  var next10 = (Math.floor(base/10)+1)*10;
  return { next1:next1, next5:next5, next10:next10, year:base };
}
