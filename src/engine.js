/* ================================================================
   修仙模拟器 · 引擎层：状态 / 派生数值 / 道具 / 功法 / 机缘 / 宗门
   ================================================================ */

/* ---------------- 全局状态 ---------------- */
var SAVE_KEY = 'xiuxian_sim_save_v2';
/* 版本号：全游戏唯一数据源，所有显示处引用此处，勿硬编码 */
var GAME_VERSION = 'v1.9.1';
var BAG_BASE = 50;
var S = null;
var pendingRoot = null;
var saveTimer = null, tickTimer = null, advTimer = null;
var memStore = null;
var toasts = [];
var ITEM_INDEX = {};
(function(){ for(var i=0;i<ITEMS.length;i++) ITEM_INDEX[ITEMS[i][0]] = i; })();
/* v1.9.1 审计修复 #23：卡牌索引表 ——
   applyEventEffect 的 case 'card' 此前每次都线性扫描 CARDS（数百张），
   与本文件的 ITEM_INDEX 哈希表写法保持一致。 */
var CARD_INDEX = {};
(function(){ for(var i=0;i<CARDS.length;i++) CARD_INDEX[CARDS[i][0]] = i; })();

/* ================================================================
   宗门任务数据契约 · 归一化层
   ---------------------------------------------------------------
   两张来源表：
     SECT_QUESTS      旧制 17 条（data_a.js），10 元格式
     SECT_QUESTS_V3   新制 50 条（data_quests.js），10 元格式
   统一格式（对象，避免魔法下标）：
     { name, rank, type, times, stone, contrib, item, brief, npc:{n,t}, text, src }
   src: 'legacy' | 'v3'（用于日志与自检分层）
   引擎层只认 SECT_QUESTS_ALL，旧表原样保留作数据溯源。
   ================================================================ */
var QUEST_TYPES = ['日常', '事功', '天命'];
var SECT_QUESTS_ALL = [];

/* 归一化单条（兼容 8 元旧格式 / 10 元新格式 / 12 元扩展格式） */
function normalizeQuest(q, src, idx){
  if(!q) return null;
  var npc = (q[8] && typeof q[8]==='object') ? {n:String(q[8].n||''), t:String(q[8].t||'')} : null;
  var text = (typeof q[9]==='string') ? q[9] : '';
  return {
    name:    String(q[0]||''),
    rank:    clamp(Math.floor(safe(q[1],0)), 0, SECT_RANKS.length-1),
    type:    String(q[2]||'日常'),
    times:   Math.max(1, Math.floor(safe(q[3],1))),
    stone:   Math.max(0, Math.floor(safe(q[4],0))),
    contrib: Math.max(0, Math.floor(safe(q[5],0))),
    item:    q[6] ? String(q[6]) : null,
    brief:   String(q[7]||''),
    npc:     npc,
    text:    text,
    src:     src,
    idx:     idx
  };
}
/* 把来源表灌入统一表；来源表允许缺失（构建期已容错） */
function normalizeQuests(){
  var out = [];
  var srcs = [
    ['legacy', (typeof SECT_QUESTS!=='undefined') ? SECT_QUESTS : []],
    ['v3',     (typeof SECT_QUESTS_V3!=='undefined') ? SECT_QUESTS_V3 : []]
  ];
  for(var s=0;s<srcs.length;s++){
    var list = srcs[s][1] || [];
    for(var i=0;i<list.length;i++){
      var q = normalizeQuest(list[i], srcs[s][0], i);
      if(q && q.name) out.push(q);
    }
  }
  SECT_QUESTS_ALL = out;
  return SECT_QUESTS_ALL;
}
normalizeQuests();

function questByIdx(i){
  var ix = Math.floor(safe(i,-1));
  if(ix<0 || ix>=SECT_QUESTS_ALL.length) return null;
  return SECT_QUESTS_ALL[ix];
}
/* 台词智能分段：把长单行台词切成若干自然段（段间插入 \n）
   —— UI 的 questTextHtml() 按 \n 切 <p>，日志的 richLines() 把 \n 转 <br>，
      两处共用本函数，因此分段一次两处同时受益。
   规则：① 原文已有 \n 则保留；② 否则按句末标点（。！？）切句，
        再按每段 2-4 句聚段；③ 短台词（<80 字）保持单段；
        ④ 绝不改动任何原文字符，只插入 \n。 */
function questText(q){
  if(!q) return '';
  var t = String(q.text||'');
  if(!t && q.npc) t = q.npc.n+'：'+q.brief;
  t = t.replace(/\r\n?/g,'\n').trim();
  if(!t) return '';
  /* 原文已有多行：直接归一化连续空行 */
  if(t.indexOf('\n')>=0){
    return t.split(/\n+/).map(function(s){return s.trim();}).filter(function(s){return s;}).join('\n');
  }
  var body = t.replace(/\s/g,'');
  if(Array.from(body).length < 80) return t;   /* 短台词保持单段 */
  /* 切句：保留句末标点 */
  var sents = t.match(/[^。！？]*[。！？]|[^。！？]+$/g);
  if(!sents || sents.length < 2) return t;
  sents = sents.map(function(s){return s.trim();}).filter(function(s){return s;});
  /* 聚段：每段 2-4 句，段长控制在 60-170 字 */
  var paras = [], buf = [], bufLen = 0;
  for(var i=0;i<sents.length;i++){
    buf.push(sents[i]);
    bufLen += Array.from(sents[i]).length;
    var atEnd = (i===sents.length-1);
    var shouldBreak = (buf.length>=4) || (buf.length>=2 && bufLen>=150) || (bufLen>=190);
    if(shouldBreak || atEnd){
      /* 末段若过短则并回上一段，避免出现孤零零一句 */
      if(atEnd && paras.length && bufLen < 45){
        paras[paras.length-1] += buf.join('');
      } else {
        paras.push(buf.join(''));
      }
      buf = []; bufLen = 0;
    }
  }
  if(!paras.length) return t;
  return paras.join('\n');
}

function newState(name, root){
  return {
    ver:2,
    name:name, root:root.k, rootType:root.t, rootQ:0,
    realm:0, stage:0, exp:0,
    life:80, lifeMax:80, hp:60, mp:30,
    year:0,                        /* 游戏内年份（由已消耗寿元折算推进） */
    yearAcc:0,                     /* 累计流逝的岁月（浮点）。spendTime 累加，折寿不计 */
    evSeen:{},                     /* 已触发事件名 -> 1（避免重复） */
    evLog:[],                      /* 事件年鉴 [{n,y,t,e}] */
    traits:[],                     /* v1.2 永久特质名数组（正负各 12，同名不叠加） */
    chains:{},                     /* v1.2 事件链状态 { 链ID: {stage, stageYear, choices} } */
    weather:null,                  /* v1.2 当年天象 {year, id, name, desc} */
    choiceQueue:[],                /* v1.2 待玩家抉择的事件队列 [{ev, year, tier}] */
    pendingChoice:null,            /* v1.2 兼容字段（v1.2 早期单槽位设计，已由 choiceQueue 取代） */
    evToasts:[],                   /* 跨层事件通知队列（引擎入队，UI 消费） */
    stone:30, herb:0, mat:0,
    /* v1.3 升级点：初始发放 5000，用于「道基强化」，与灵石经济完全独立 */
    upgradePoints:5000,
    foundation:{atk:0, def:0, hp:0, mp:0},  /* 道基四脉强化等级，各 0-20 */
    /* v1.4 大世界：只记录已阅山门、追踪任务与结识人物，不参与数值结算 */
    worldSeen:{}, worldTracked:[], worldNpcMet:{},
    /* v1.5 存档槽位（1-3）与新手引导进度（0 引导中 / 99 已完成，旧档自动视为完成） */
    saveSlot:1, guideStep:1,
    /* v1.5.2 音效偏好（Web Audio 合成，无音源文件） */
    soundMuted:false, soundVol:0.6,
    /* v1.6 全量施工：门派声望 / 称号 / 难度 / 天劫连败 / NPC 好感 / 里程碑 */
    sectRep:{}, titles:[], difficulty:'normal', tribFail:0, npcFavor:{}, milestones:{},
    bigFont:false,
    /* v1.8 新增：法宝 / 秘境层数 / 轮回 / 任务日志 / 书信 / 悬赏 / 音频偏好 / 界面密度 */
    treasures:[], treasureEquipped:'', treasureUsedYear:-1,
    zoneFloor:{}, taskLog:[], taskDeadlines:{}, taskNames:{},
    letters:[], letterYear:-1, letterCount:0,
    bountyYear:0, bounties:[],
    musicMuted:true, ambMuted:true,
    reincCount:0, reincPoints:0, reincTalents:[], seenEndings:{},
    density:'auto', endingKey:'',
    expBonus:0, guardStack:0,
    /* v1.9.1 补登记：这些字段引擎里「有写有读」，但此前 newState() 未定义、
       loadGame() 未兜底 —— 老档读档后为 undefined（各读取点有 ||0 保护，
       暂不崩，但属规范缺陷）。 */
    moveCharm:0, breakSeal:0, weatherLogYear:-1, pedRoll:0, lastTreasure:'',
    pity10:0, pity50:0,
    /* v1.9.1：法宝限时增益 {atkPct, expPct, guard, untilYear} */
    treasureBuff:{atkPct:0,expPct:0,guard:0,untilYear:0},
    ver:3,
    bagMax:BAG_BASE,
    items:{},                     /* 道具索引 -> 数量 */
    equip:[], worn:{}, eqSeq:1,
    arts:[],                      /* 已习功法 [{id, lv}] */
    insight:0,                    /* 悟性（降低功法修习成本） */
    cards:{},                     /* 机缘卡名 -> 数量 */
    sect:{rank:0, contrib:0, quests:{}},
    cave:-1,
    demon:0,                      /* 心魔值 */
    pets:[],                      /* 灵兽 */
    achv:[],
    daily:{last:'', streak:0},
    atkPct:0, defPct:0, hpPct:0, tribBonus:0,
    cultivating:false, adv:null,
    dead:false, win:false, reason:'',
    log:[], stats:{kills:0,trib:0,expRuns:0,stones:0,stonesSpent:0,cards:0,arts:0,demon:0,years:0,events:0,brews:0,zoneKills:{}},
    ts:Date.now()
  };
}

/* ================================================================
   v1.3 道基强化（升级点）
   ----------------------------------------------------------------
   升级点是与灵石完全独立的养成资源：初始发放 5000 点，
   用于滋养道基四脉（剑骨/玄甲/血海/灵泉），不改动任何既有经济与战斗公式。
   每脉 0-20 级，升级消耗随等级递增（20 + 当前级×10），
   单脉满级 2300 点、四脉满级 9200 点 —— 5000 点必然产生取舍。
   ================================================================ */
var FOUNDATION_KEYS = ['atk','def','hp','mp'];
var FOUNDATION_MAX = 20;
function foundationDef(k){
  if(k==='atk') return ['剑骨','攻击','每级 +2 攻击',2];
  if(k==='def') return ['玄甲','防御','每级 +2 防御',2];
  if(k==='hp')  return ['血海','气血','每级 +10 气血上限',10];
  if(k==='mp')  return ['灵泉','灵力','每级 +6 灵力上限',6];
  return null;
}
function foundation(){
  if(!S) return {atk:0,def:0,hp:0,mp:0};
  if(!S.foundation || typeof S.foundation!=='object') S.foundation={atk:0,def:0,hp:0,mp:0};
  return S.foundation;
}
function foundationLevel(k){
  return clamp(Math.floor(safe(foundation()[k],0)),0,FOUNDATION_MAX);
}
function foundationBonus(){
  var r={atk:0,def:0,hp:0,mp:0};
  for(var i=0;i<FOUNDATION_KEYS.length;i++){
    var k=FOUNDATION_KEYS[i], d=foundationDef(k);
    r[k]=foundationLevel(k)*(d?d[3]:0);
  }
  return r;
}
function foundationCost(k){
  var lv=foundationLevel(k);
  return lv>=FOUNDATION_MAX ? Infinity : (20+lv*10);
}
function upgradeFoundation(k){
  if(!S || gameOver()) return false;
  if(FOUNDATION_KEYS.indexOf(k)<0) return false;
  var d=foundationDef(k), cost=foundationCost(k);
  if(!isFinite(cost)){ log('「'+d[0]+'」已臻圆满，无可再进。','sys'); return false; }
  if(safe(S.upgradePoints,0)<cost){ log('升级点不足，滋养「'+d[0]+'」需 '+cost+' 点。','bad'); return false; }
  S.upgradePoints=Math.max(0,Math.floor(safe(S.upgradePoints,0))-cost);
  var f=foundation(), lv=foundationLevel(k)+1;
  f[k]=lv;
  log('你以 '+cost+' 点升级点滋养<b>'+d[0]+'</b>，'+d[1]+'涨至 '+lv+' 级（'+d[2]+'）。','good');
  /* 气血/灵力上限变化后，当前值夹回新上限内（不主动回满，保持核心玩法不变） */
  S.hp=clamp(safe(S.hp,0),0,maxHp());
  S.mp=clamp(safe(S.mp,0),0,maxMp());
  renderHUD(); refreshSheet();
  return true;
}
function upgradePointsVal(){ return Math.max(0,Math.floor(safe(S&&S.upgradePoints,0))); }

/* ---------------- 派生数值 ---------------- */
function realmOf(r){ return REALMS[clamp(Math.floor(safe(r,0)),0,REALMS.length-1)]; }
function stageName(){
  if(S.win) return '渡劫飞升';
  var R=realmOf(S.realm);
  return R.name + R.names[clamp(S.stage,0,R.count-1)];
}
function stageNeed(){
  var R=realmOf(S.realm), s=clamp(Math.floor(safe(S.stage,0)),0,R.count-1);
  var n = (typeof R.need==='function') ? R.need(s) : R.need[s];
  return Math.max(1, Math.floor(safe(n,1)));
}
function isTribStage(){ var R=realmOf(S.realm); return safe(S.stage,0) >= R.count-1; }
function stageIndex(){ var n=0,i; for(i=0;i<S.realm;i++) n+=REALMS[i].count; return n + S.stage + 1; }
function baseStats(){
  var R=realmOf(S.realm), s=clamp(Math.floor(safe(S.stage,0)),0,R.count-1);
  return {
    atk: Math.round(R.atk + R.atkStep*s),
    def: Math.round(R.def  + R.defStep*s),
    hp : Math.round(R.hp  + R.hpStep*s),
    mp : Math.round(R.mp  + R.mpStep*s)
  };
}
/* 功法加成汇总 */
function artBonus(){
  var b={atk:0,def:0,hp:0,mp:0,cult:0,expGain:0,mind:0,speed:0,crit:0,treasure:0,herbGain:0,drain:0,all:0,hpPct:0,stealth:0};
  var i,j,k;
  for(i=0;i<S.arts.length;i++){
    var a=S.arts[i];
    if(!a) continue;
    var def=ARTS[a.id];
    if(!def) continue;
    var lv=clamp(a.lv||1,1,5), mul=1+(lv-1)*0.25;   /* 每级 +25% 效果 */
    var e=def[3];
    if(!e) continue;
    for(k in e){
      if(b[k]===undefined) continue;
      b[k]+= e[k]*mul;
    }
  }
  /* 灵兽加成 */
  for(i=0;i<S.pets.length;i++){
    var p=S.pets[i];
    if(!p) continue;
    b.atk+=p.atk||0; b.def+=p.def||0; b.cult+=p.cult||0; b.expGain+=p.exp||0; b.mind+=p.mind||0;
  }
  return b;
}
function wornEq(){ var o=[],k; for(k in S.worn){ if(S.worn[k]) o.push(S.worn[k]); } return o; }
function eqBonus(){
  var a=0,d=0,o=wornEq(),i;
  for(i=0;i<o.length;i++){ if(o[i]){ a+=safe(o[i].atk,0); d+=safe(o[i].def,0); } }
  return {atk:a,def:d};
}
/* v1.9.1 审计修复 #2：特质系统全面脱钩。
   此前 traitEffects() 汇总了 11 类效果，但引擎只在 expGain/stoneGain/herbGain
   三条路径上消费它 —— 24 个特质中 17 个的数值效果对游戏零影响，
   而「因缘/印记」面板却把说明文案原样展示给玩家（承诺与实现不一致）。

   现在把 atkPct / defPct / hpPct 接入三条派生数值公式。
   注意：特质是**永久印记**，与 S.atkPct 这类「可增减的百分比字段」并列，
   两者都是乘区，相加后统一乘一次（见下方 pctv）。 */
function traitStats(){
  if(typeof traitEffects!=='function') return {atkPct:0,defPct:0,hpPct:0};
  var te = traitEffects();
  return { atkPct:safe(te.atkPct,0), defPct:safe(te.defPct,0), hpPct:safe(te.hpPct,0) };
}
function totalAtk(){
  var b=baseStats(), e=eqBonus(), ab=artBonus(), fb=foundationBonus();
  var sb = (typeof setBonus==='function') ? setBonus() : {atk:0,def:0,hp:0,mind:0,speed:0,drain:0};
  var ts = traitStats();
  /* v1.9.1 审计修复 #13：接入法宝限时增益（斩虚剑匣 +60% 攻击） */
  var tb = (typeof treasureBuff==='function') ? treasureBuff() : {atkPct:0};
  var pctv = ab.atk + ab.all + safe(S.atkPct,0) + ts.atkPct + safe(tb.atkPct,0);
  return Math.max(1, Math.round((b.atk+e.atk+fb.atk+sb.atk)*(1+pctv/100)));
}
function totalDef(){
  var b=baseStats(), e=eqBonus(), ab=artBonus(), fb=foundationBonus();
  var sb = (typeof setBonus==='function') ? setBonus() : {atk:0,def:0,hp:0,mind:0,speed:0,drain:0};
  var ts = traitStats();
  var pctv = ab.def + ab.all + safe(S.defPct,0) + ts.defPct;
  return Math.max(0, Math.round((b.def+e.def+fb.def+sb.def)*(1+pctv/100)));
}
function maxHp(){
  var b=baseStats(), ab=artBonus(), fb=foundationBonus();
  var sb = (typeof setBonus==='function') ? setBonus() : {atk:0,def:0,hp:0,mind:0,speed:0,drain:0};
  var ts = traitStats();
  /* hp/hpPct 均为百分比；hpPct 额外乘区；fb.hp 为道基固定加成 */
  var pctAll = ab.hp + ab.all + safe(S.hpPct,0) + ts.hpPct;
  return Math.max(1, Math.round((b.hp+fb.hp+sb.hp)*(1+pctAll/100)*(1+ab.hpPct/100)));
}
function maxMp(){
  var b=baseStats(), ab=artBonus(), fb=foundationBonus();
  return Math.max(1, Math.round((b.mp+fb.mp)*(1+(ab.mp+ab.all)/100)));
}
/* v1.4 接线修复：身法 speed 此前只入库未生效 —— 现在折算进闭关速度
   （御风靴「闭关更速」的说明文字即出处），功法身法与装备身法叠加。 */
function eqExtraSum(key){
  var sum=0, o=wornEq(), i;
  for(i=0;i<o.length;i++){ if(o[i] && o[i].extra && o[i].extra[key]) sum+=o[i].extra[key]; }
  return sum;
}
function speedTotal(){
  var sb = (typeof setBonus==='function') ? setBonus() : {speed:0};
  return artBonus().speed + eqExtraSum('speed') + sb.speed;
}
function mindTotal(){
  var sb = (typeof setBonus==='function') ? setBonus() : {mind:0};
  return artBonus().mind + eqExtraSum('mind') + sb.mind;
}
function cultRate(){
  var ab=artBonus();
  var rq = (ROOT_Q[clamp(S.rootQ,0,ROOT_Q.length-1)]||ROOT_Q[0]).rate;
  var rt = safe(rootDef(S.root).rate,0);   /* 灵根类型修正 */
  return Math.max(1, realmOf(S.realm).cult * (1 + rq + rt + ab.cult + speedTotal()));
}
function rootTribBonus(){
  var q = (ROOT_Q[clamp(S.rootQ,0,ROOT_Q.length-1)]||ROOT_Q[0]).trib;
  return q + safe(rootDef(S.root).trib,0);   /* 灵根类型修正 */
}
function rootQName(){ return (ROOT_Q[clamp(S.rootQ,0,ROOT_Q.length-1)]||ROOT_Q[0]).n; }
function itemCount(i){ return safe(S.items[i],0); }
function pillTotal(){ var n=0,k; for(k in S.items) n+=safe(S.items[k],0); return n; }
function bagCount(){ return pillTotal() + (S.equip?S.equip.length:0); }
function bagMax(){ return clamp(Math.floor(safe(S.bagMax,BAG_BASE)),BAG_BASE,200); }
function bagFull(){ return bagCount() >= bagMax(); }
function gameOver(){ return !!(S.dead || S.win || safe(S.life,0) <= 0); }
function sectRank(){ return SECT_RANKS[clamp(S.sect.rank,0,SECT_RANKS.length-1)]; }
function caveInfo(){ return CAVES[clamp(S.cave,0,CAVES.length-1)]; }

/* ---------------- 日志 ---------------- */
var LOG_TAGS = {sys:'宗门', me:'我', good:'造化', bad:'凶兆', fight:'战报', item:'所得',
                lore:'机缘', death:'终局', sect:'门派', art:'功法', card:'机缘', quest:'委托'};
function log(text, cls){
  if(!S) return;
  cls = cls || 'sys';
  S.log.push({t:String(text), c:cls});
  if(S.log.length > 50) S.log.splice(0, S.log.length-50);
  /* renderLog 属于 UI 层（ui.js），UI 未就绪时安全降级为仅入日志队列 */
  if(typeof renderLog === 'function') renderLog();
}
/* 长文本（委托台词）：仅还原 <b>，换行转 <br>，其余一律转义 */
function richLines(s){
  return rich(String(s==null?'':s)).replace(/\r\n?/g,'\n').replace(/\n/g,'<br>');
}
/* ================================================================
   renderLog()：岁月日志流渲染
   ------------------------------------------------------------
   ⚠ v1.9.1 审计修复 #16：全量重写改为增量追加。
     原实现每次 log() 都把 S.log（最多 50 条）全部重新拼 HTML
     并写进 el.innerHTML —— 50 条日志约 4~8KB HTML，
     每秒可能触发多次（事件年鉴 + 提示 + 抉择），
     造成大面积 DOM 销毁重建：
       · 已渲染节点全部被销毁重建 → CSS 动画重放、焦点丢失
       · 滚动位置在重建后需要重新置底

     现在改为「指纹序列对齐」的增量渲染：
       维护 LOG_SIGS —— 已渲染条目的指纹数组，与 DOM 子节点一一对应。
       每次渲染时求「最长 k，使已渲染序列的**尾部 k 条**等于新序列的**头部 k 条**」：
         · 追加（A,B,C → A,B,C,D,E）：k=3 → 删 0 条、追 2 条   ← 最常见路径
         · 溢出（A..50 → 2..51）：  k=49 → 删 1 条、追 1 条   ← 删的是失效头
         · 整体替换（读档）：      k=0  → 删全部、追全部
       只有真正新增的条目才会创建 DOM 节点。

     ⚠ 不能只用一个「已渲染条数」计数器：
       读档会整表替换 S.log，计数器归零后旧 DOM 节点仍在，
       会产生「旧条目 + 新条目」重复渲染（v1.9.1 专项 I6 实测复现）。
       指纹序列比对能自行识别所有三种情况，且不依赖外部维护计数。
   ================================================================ */
var LOG_SIGS = [];       /* 已渲染条目的指纹，与 DOM 子节点一一对应 */
function logSigOf(m){
  return (m && m.c ? m.c : 'sys') + '|' + (m && m.t ? m.t : '');
}
function renderLog(){
  var el = $('#log'); if(!el || !S) return;
  var logs = S.log;
  var L = LOG_SIGS.length;
  if(!logs || !logs.length){
    if(L || el.childNodes.length){ el.innerHTML = ''; LOG_SIGS = []; }
    return;
  }
  var N = logs.length;
  /* DOM 与状态不一致（首次渲染 / 外部改动）→ 全量重建 */
  if(el.childElementCount !== L){
    el.innerHTML = '';
    LOG_SIGS = [];
    L = 0;
  }
  /* 求最长 k：已渲染序列的尾部 k 条 == 新序列的头部 k 条 */
  var k = 0;
  for(var t = Math.min(L, N); t >= 0; t--){
    var match = true;
    for(var u = 0; u < t; u++){
      if(LOG_SIGS[L - t + u] !== logSigOf(logs[u])){ match = false; break; }
    }
    if(match){ k = t; break; }
  }
  /* 移除失效的头部节点（对应被 splice 掉或被替换掉的旧条目） */
  var drop = L - k;
  if(drop > 0 && el.firstChild && typeof el.removeChild === 'function'){
    for(var d = 0; d < drop && el.firstChild; d++) el.removeChild(el.firstChild);
  } else if(drop > 0){
    /* 无 removeChild 的降级环境（单元测试的最小 DOM）：整体重写 */
    el.innerHTML = '';
    LOG_SIGS = [];
    k = 0; L = 0;
  }
  /* 只追加真正新增的条目 */
  if(k < N){
    var html = '';
    for(var i = k; i < N; i++){
      var m = logs[i];
      var body = (m.c === 'quest') ? richLines(m.t) : rich(m.t);
      html += '<div class="msg '+esc(m.c)+'"><span class="who-tag">'+esc(LOG_TAGS[m.c]||'宗门')+'</span>'+body+'</div>';
    }
    /* 优先用 insertAdjacentHTML（不销毁已有节点，保留 CSS 动画与焦点）；
       没有该 API 时退回 innerHTML 拼接。 */
    if(typeof el.insertAdjacentHTML === 'function'){
      el.insertAdjacentHTML('beforeend', html);
    } else {
      el.innerHTML = (el.innerHTML || '') + html;
    }
  }
  /* 更新指纹序列：存活的旧条目 + 新增条目 */
  LOG_SIGS = LOG_SIGS.slice(drop);
  for(var q = k; q < N; q++) LOG_SIGS.push(logSigOf(logs[q]));
  el.scrollTop = el.scrollHeight;
}
function toast(msg, cls){
  toasts.push({m:msg, c:cls||''});
  if(toasts.length>4) toasts.shift();
  /* renderToasts 属于 UI 层（ui.js）。引擎层先于 UI 层加载时（如仅跑引擎的
     单元测试、或事件在 UI 就绪前触发）该函数可能不存在 —— 安全降级为仅入队。 */
  if(typeof renderToasts === 'function') renderToasts();
}

/* ---------------- 道具 ---------------- */
function itemDef(i){ return ITEMS[i]; }
function addItem(i, n){
  n = n||1;
  if(i===undefined || i===null) return false;
  if(bagFull()) return false;
  S.items[i] = itemCount(i) + n;
  return true;
}
function removeItem(i, n){
  n = n||1;
  var c = itemCount(i);
  if(c<=0) return false;
  S.items[i] = Math.max(0, c-n);
  if(S.items[i]===0) delete S.items[i];
  return true;
}
function hasItem(name, n){
  var i = ITEM_INDEX[name];
  return i===undefined ? false : itemCount(i) >= (n||1);
}
/* 使用道具：一个道具可能带多个效果，依次结算 */
function useItem(i){
  if(!S || gameOver()) return;
  if(itemCount(i)<=0) return;
  var it = ITEMS[i], e = it[5];
  var nm = it[0];
  /* 装备类走穿戴流程 */
  if(it[2]==='装备'){ log(nm+' 需在背包中点击「穿戴」。','sys'); return; }
  /* 这些效果不由主动使用触发 */
  if(e.guard||e.replace){ log(nm+' 会在渡劫失败时自动生效，无需手动使用。','sys'); return; }
  if(e.talent){ log(nm+' 需在机缘中开启。','sys'); return; }
  if(e.msg){ log('你捏碎 '+nm+'，一缕神念传向宗门。','sect'); removeItem(i,1); renderHUD(); refreshSheet(); saveGame(true); return; }

  var got=[], acted=false;
  if(e.trib){
    if(S.tribBonus>=3){ log('渡劫加持已至上限（3 次）。','bad'); return; }
    S.tribBonus += e.trib; acted=true;
    got.push('下次突破/渡劫成功率 +'+pct(S.tribBonus*0.15));
  }
  if(e.defPct){ S.defPct=Math.min(300,S.defPct+e.defPct); acted=true; got.push('防御力永久 +'+e.defPct+'%'); }
  if(e.atkPct){ S.atkPct=Math.min(300,S.atkPct+e.atkPct); acted=true; got.push('攻击力永久 +'+e.atkPct+'%'); }
  if(e.hpPct){ S.hpPct=Math.min(300,S.hpPct+e.hpPct); acted=true; got.push('气血上限永久 +'+e.hpPct+'%'); }
  if(e.expPct){ var g=Math.floor(stageNeed()*e.expPct); S.exp=Math.max(0,S.exp+g); acted=true; got.push('修为 +'+fmt(g)); }
  if(e.expAll){ var g2=stageNeed(); S.exp=Math.max(0,S.exp+g2); acted=true; got.push('修为 +'+fmt(g2)); }
  if(e.healFull){ S.hp=maxHp(); S.mp=maxMp(); acted=true; got.push('气血灵力尽复'); }
  if(e.healPct){ S.hp=Math.min(maxHp(), S.hp+maxHp()*e.healPct); acted=true; got.push('气血恢复 '+Math.round(e.healPct*100)+'%'); }
  if(e.heal){ S.hp=Math.min(maxHp(),S.hp+maxHp()*0.3); acted=true; got.push('伤势稍缓'); }
  if(e.life){ gainLife(e.life); acted=true; got.push('寿元 +'+e.life+' 年'); }
  if(e.demon){ S.demon=Math.max(0,S.demon-e.demon); acted=true; got.push('心魔消退 '+e.demon+' 点'); }
  if(e.cultPct){ S.cultBoost=(S.cultBoost||0)+e.cultPct; acted=true; got.push('下次闭关速度 +'+e.cultPct+'%'); }
  if(e.break){ S.breakBonus=(S.breakBonus||0)+e.break; acted=true; got.push('下次突破 +'+pct(e.break)); }
  if(e.comprehend){ S.insight+=e.comprehend; acted=true; got.push('悟性 +'+fmt(e.comprehend)); }
  if(e.rootUp){
    if(S.rootQ>=ROOT_Q.length-1){ log('灵根已臻天品，无可再进。','bad'); return; }
    S.rootQ++; acted=true; got.push('灵根晋为 <b>'+rootQName()+'</b>');
  }
  if(e.move){ S.moveCharm=(S.moveCharm||0)+1; acted=true; got.push('下一次历练免疫伏击'); }
  if(e.breakSeal){ S.breakSeal=(S.breakSeal||0)+1; acted=true; got.push('禁制松动'); }
  if(e.flee){ S.fleeCharm=(S.fleeCharm||0)+1; acted=true; got.push('遁光符护体一次'); }
  if(e.treasure){ S.treasureCharm=(S.treasureCharm||0)+1; acted=true; got.push('寻宝气运提升一次'); }
  if(e.cave){ S.caveToken=(S.caveToken||0)+1; acted=true; got.push('洞府开启凭证 +1'); }
  if(e.zone){ S.zoneToken=(S.zoneToken||0)+1; acted=true; got.push('秘境凭证 +1'); }
  if(e.ascend){ S.ascendCharm=(S.ascendCharm||0)+1; acted=true; got.push('飞升之兆已藏于心间'); }

  if(!acted){ log(nm+' 暂时无法使用。','sys'); return; }
  removeItem(i,1);
  if(typeof sfxPlay==='function') sfxPlay('use');
  log('你服下 '+nm+'，'+got.join('，')+'。','good');
  checkAchv();
  renderHUD(); refreshSheet(); saveGame(true);
}
/* 购买道具 */
function buyItem(i, n){
  n = n||1;
  var it = ITEMS[i]; if(!it) return;
  if(gameOver()) return;
  var price = it[4]*n;
  if(S.stone < price){ log('灵石不足，买不起'+it[0]+'。','bad'); return; }
  if(bagFull()){ log('储物袋已满（'+bagCount()+'/'+bagMax()+'），先清理一番。','bad'); return; }
  S.stone -= price; S.stats.stones += price;
  S.items[i] = itemCount(i)+n;
  if(typeof sfxPlay==='function') sfxPlay('buy');
  log('你以 '+fmt(price)+' 灵石购得 '+it[1]+it[0]+' ×'+n+'。','item');
  renderHUD(); refreshSheet();
}

/* ---------------- 装备 ---------------- */
function makeEquip(baseIdx, tier, rarIdx){
  tier = clamp(Math.floor(safe(tier,0)),0,REALMS.length-1);
  var it = ITEMS[baseIdx], e = it[5];
  var rar = RARITY[rarIdx];
  var scale = 1 + tier*0.62;
  var atk = Math.round((e.atkBase||0)*rar.mul*scale);
  var df  = Math.round((e.defBase||0)*rar.mul*scale);
  var extra = {};
  if(e.speed) extra.speed = e.speed;
  if(e.mind)  extra.mind  = e.mind;
  if(e.drain) extra.drain = e.drain;
  if(e.all){
    /* 混元道戒：攻防并臻 */
    atk = Math.round(atk + (e.atkBase||0)*rar.mul*scale*0.5);
    df  = Math.round(df  + (e.defBase||0)*rar.mul*scale*0.5);
  }
  return {
    uid:S.eqSeq++, base:baseIdx, name:it[0]+(rarIdx>=2?'·'+rar.n:''), rName:rar.n, rColor:rar.c,
    type:e.type, atk:atk, def:df, tier:tier, rar:rarIdx, extra:extra
  };
}
function equipItem(uid){
  if(!S || gameOver()) return;
  var idx=-1,i; for(i=0;i<S.equip.length;i++) if(S.equip[i].uid===uid) idx=i;
  if(idx<0) return;
  var eq=S.equip[idx];
  var old=S.worn[eq.type];
  S.worn[eq.type]=eq;
  S.equip.splice(idx,1);
  if(old) S.equip.push(old);
  S.hp=Math.min(S.hp,maxHp());
  log('你换上 <b>'+esc(eq.name)+'</b>（'+eq.rName+'）：攻 +'+fmt(eq.atk)+'，防 +'+fmt(eq.def)+'。','item');
  renderHUD(); refreshSheet();
}
function unequipItem(uid){
  if(!S || gameOver()) return;
  var idx=-1,i; for(i=0;i<S.equip.length;i++) if(S.equip[i].uid===uid) idx=i;
  if(idx<0) return;
  var eq=S.equip[idx];
  if(bagCount()>=bagMax()){ log('储物袋已满（'+bagCount()+'/'+bagMax()+'），无处安放。','bad'); return; }
  if(S.worn[eq.type]===eq) S.worn[eq.type]=null;
  S.equip.splice(idx,1);
  log('你卸下 '+esc(eq.name)+'，收入储物袋。','sys');
  renderHUD(); refreshSheet();
}
function equipBest(){
  if(!S || gameOver()) return;
  var best={}, i;
  for(i=0;i<S.equip.length;i++){
    var e=S.equip[i];
    var score = (e.type==='weapon')?e.atk:(e.type==='armor')?e.def:(e.atk+e.def);
    if(!best[e.type] || score > best[e.type].score) best[e.type]={e:e,score:score};
  }
  var changed=false;
  for(var t in best){
    var cur=S.worn[t], nw=best[t].e;
    if(!cur || (nw.atk+nw.def) > (cur.atk+cur.def)){
      /* 直接替换，避免 equipItem 的往返 */
      if(cur){ var ci=-1; for(i=0;i<S.equip.length;i++) if(S.equip[i].uid===cur.uid) ci=i; if(ci>=0) S.equip.splice(ci,1); }
      var ni=-1; for(i=0;i<S.equip.length;i++) if(S.equip[i].uid===nw.uid) ni=i;
      if(ni>=0){ S.equip.splice(ni,1); S.worn[t]=nw; changed=true; log('你换上 <b>'+esc(nw.name)+'</b>（'+nw.rName+'）。','item'); }
    }
  }
  if(!changed) log('现有装备已是最优，无须更换。','sys');
  renderHUD(); refreshSheet();
}

/* ---------------- 功法 ---------------- */
function artOwned(id){ for(var i=0;i<S.arts.length;i++) if(S.arts[i].id===id) return S.arts[i]; return null; }
function artCost(id){
  var def=ARTS[id];
  /* v1.9.1 审计修复 #2：接入特质「慧根独具 / 五感失灵」的悟性加成。
     悟性 = S.insight（可增减） + 特质提供的固定值（永久印记）。 */
  var insight = safe(S.insight,0);
  if(typeof traitEffects==='function') insight += safe(traitEffects().insight,0);
  var reduce = clamp(insight,0,80);
  return Math.max(1, Math.round(def[4]*(1-reduce/100)));
}
function learnArt(id){
  if(!S || gameOver()) return;
  var def=ARTS[id]; if(!def) return;
  if(artOwned(id)){ log('你已修习《'+def[0]+'》，可继续参悟提升。','art'); return; }
  if(S.realm < def[5]){ log('境界不足，需 '+realmName(def[5])+'期方可参悟《'+def[0]+'》。','bad'); return; }
  var cost=artCost(id);
  if(S.stone<cost){ log('灵石不足，修习《'+def[0]+'》尚需 '+fmt(cost)+' 灵石。','bad'); return; }
  S.stone-=cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+cost;
  S.arts.push({id:id, lv:1}); S.stats.arts++;
  log('你在藏经阁参悟《<b>'+def[0]+'</b>》，豁然开朗！','art');
  checkAchv();
  renderHUD(); refreshSheet();
}
function upgradeArt(id){
  if(!S || gameOver()) return;
  var a=artOwned(id); if(!a) return;
  if(a.lv>=5){ log('《'+ARTS[id][0]+'》已至大成，无法再进。','art'); return; }
  var cost=Math.round(ARTS[id][4]*(1+a.lv*0.9));
  if(S.stone<cost){ log('灵石不足，参悟《'+ARTS[id][0]+'》需 '+fmt(cost)+' 灵石。','bad'); return; }
  S.stone-=cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+cost;
  a.lv++;
  log('你将《<b>'+ARTS[id][0]+'</b>》参悟至 <b>'+a.lv+' 层</b>。','art');
  renderHUD(); refreshSheet();
}

/* ---------------- 机缘抽卡 ---------------- */
var CARD_RATES = [0.58,0.26,0.11,0.04,0.01];
/* v1.9.1 审计修复 #15：保底计数原先是模块级变量，不入存档 ——
   读档后 pity10/pity50 归零，玩家可通过「抽卡→存档→读档」重置保底，
   10 抽必出灵品 / 50 抽必出玄品 的承诺形同虚设。
   现在改为存入 S（state），并保留模块变量作为兜底镜像。 */
var pity10 = 0, pity50 = 0;
var cardPools = [];
function buildCardPools(){
  cardPools = [[],[],[],[],[]];
  for(var i=0;i<CARDS.length;i++){
    var r = parseInt(CARDS[i][1],10)-1;
    if(r>=0&&r<5) cardPools[r].push(i);
  }
}
/* 保底计数读写：优先用 S 中的持久化值 */
function pityGet(){
  if(S){
    pity10=Math.max(0,Math.floor(safe(S.pity10,0)));
    pity50=Math.max(0,Math.floor(safe(S.pity50,0)));
  }
  return {p10:pity10, p50:pity50};
}
function pitySet(p10,p50){
  pity10=Math.max(0,Math.floor(p10));
  pity50=Math.max(0,Math.floor(p50));
  if(S){ S.pity10=pity10; S.pity50=pity50; }
}
function rollCard(zoneBoost){
  /* v1.9.1 审计修复 #19：cardPools 初始为 []，
     buildCardPools() 之前调用会读 cardPools[0].length 抛 TypeError。
     这里补一道防御：缺池子就地构建。 */
  if(!Array.isArray(cardPools) || !cardPools.length){
    if(typeof buildCardPools==='function') buildCardPools();
  }
  var ab=artBonus();
  var treasure = (safe(S.treasureCharm,0)>0 ? 0.15 : 0) + ab.treasure;
  var rates = CARD_RATES.slice();
  if(treasure>0){ for(var i=4;i>=1;i--){ rates[i]+=rates[i-1]*treasure*0.5; rates[i-1]-=rates[i-1]*treasure*0.5; } }
  if(zoneBoost){ for(var j=3;j>=1;j--){ rates[j]+=rates[j-1]*zoneBoost; rates[j-1]-=rates[j-1]*zoneBoost; } }
  var total=0,i; for(i=0;i<rates.length;i++) total+=rates[i];
  var r=Math.random()*total, ri=0;
  for(i=0;i<rates.length;i++){ r-=rates[i]; if(r<=0){ ri=i; break; } }
  /* 保底 */
  var p=pityGet();
  var n10=p.p10+1, n50=p.p50+1;
  if(n50>=50){ ri=Math.max(ri,2); n50=0; n10=0; }
  else if(n10>=10){ ri=Math.max(ri,1); n10=0; }
  pitySet(n10,n50);
  if(!cardPools[ri] || !cardPools[ri].length){ for(i=cardPools.length-1;i>=0;i--) if(cardPools[i] && cardPools[i].length){ ri=i; break; } }
  var pool=cardPools[ri];
  if(!pool || !pool.length) return { idx:-1, rar:0 };
  return { idx: pool[Math.floor(Math.random()*pool.length)], rar:ri };
}
function applyCard(idx){
  var c = CARDS[idx];
  var nm=c[0], rar=parseInt(c[1],10), eff=c[3], icon=c[4], desc=c[5];
  S.cards[nm]=(S.cards[nm]||0)+1;
  S.stats.cards++;
  var extra='';
  switch(c[2]){
    case 'stone': S.stone+=eff; S.stats.stones+=eff; extra='💎 灵石 +'+fmt(eff); break;
    case 'herb':  S.herb+=eff; extra='🌿 药材 +'+fmt(eff); break;
    case 'mat':   S.mat+=eff; extra='⛏ 材料 +'+fmt(eff); break;
    case 'exp':
      var g=eff; S.exp=Math.max(0,S.exp+g);
      extra='修为 +'+fmt(g);
      break;
    case 'life':  gainLife(eff); extra='寿元 +'+eff+' 年'; break;
    case 'mind':  S.insight+=eff; extra='悟性 +'+fmt(eff); break;
    case 'heart': S.demon=Math.max(0,S.demon-eff); extra='心魔 -'+eff; break;
    case 'sect':  S.sect.contrib+=eff; extra='宗门贡献 +'+fmt(eff); break;
    case 'tech':  S.insight+=eff*0.5; extra='功法感悟 +'+fmt(eff*0.5); break;
    case 'heal':  S.hp=Math.min(maxHp(),S.hp+maxHp()*0.35);
                  S.mp=Math.min(maxMp(),S.mp+maxMp()*0.35); extra='伤势缓解'; break;
    case 'item': {
      /* 效果值为道具名或道具索引 */
      var iname = (typeof eff==='number') ? ITEMS[eff][0] : String(eff);
      var iix = ITEM_INDEX[iname];
      if(iix!==undefined && addItem(iix,1)) extra='获得 '+ITEMS[iix][1]+iname+'×1';
      else extra='储物袋已满，'+iname+'只得作罢';
      break; }
    case 'treasure': extra='寻宝气运 +'+Math.round(eff*100)+'%'; S.insight+=eff*0.3; break;
    case 'cave':  S.caveToken=(S.caveToken||0)+1; extra='获得洞府开启凭证'; break;
    case 'zone':  S.zoneToken=(S.zoneToken||0)+eff; extra='获得秘境凭证 ×'+eff; break;
    case 'talent':
      S.pets.push({n:nm, atk:Math.round(3*eff), def:Math.round(2*eff), cult:0.01*eff, exp:0.01*eff, mind:eff*2});
      extra='灵兽「'+nm+'」认主';
      break;
    case 'equip': {
      var got=[];
      for(var k=0;k<eff;k++){
        if(bagFull()) break;
        var bases=[42,43,44,45,46,47,48,49];
        var bi=bases[Math.floor(Math.random()*bases.length)];
        /* 稀有度索引 0-4（凡品→神品） */
        var rr=Math.min(4, Math.floor(Math.random()*(1+Math.floor(S.realm/2)+1)));
        var e2=makeEquip(bi,S.realm,rr);
        S.equip.push(e2); got.push(e2.name);
      }
      extra='获得装备：'+(got.join('、')||'（储物袋已满）');
      break; }
    case 'artifact': {
      var bases2=[44,45,47,48,49];
      var bi2=bases2[Math.floor(Math.random()*bases2.length)];
      var e3=null;
      if(!bagFull()){ e3=makeEquip(bi2,S.realm,4); S.equip.push(e3); }
      extra='获得仙品法宝：'+(e3?e3.name:'（储物袋已满）');
      break; }
    case 'demon': S.demon+=eff; extra='心魔 +'+eff; break;
    default: extra='有所收获';
  }
  if(typeof sfxPlay==='function') sfxPlay(rar>=4?'rare':'click');
  var rarObj = RARITY[rar-1];
  log('【'+rarObj.n+'机缘】'+icon+'<b>'+esc(nm)+'</b> —— '+extra,'card');
  checkAchv();
  return {name:nm, rar:rar, icon:icon, desc:desc, extra:extra};
}
function drawCards(n){
  if(!S || gameOver()) return [];
  n = n||1;
  var cost = n*100;
  if(S.stone<cost){ log('灵石不足，机缘需 '+fmt(cost)+' 灵石。','bad'); return []; }
  S.stone-=cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+cost;
  var res=[];
  for(var i=0;i<n;i++){
    var r=rollCard(0);
    res.push(applyCard(r.idx));
  }
  log('你于机缘之地抽得 '+n+' 道机缘。','lore');
  renderHUD(); saveGame(true);
  return res;
}
function drawZoneCard(zone){
  if(!S || gameOver() || !zone) return null;
  var cost = 60 + zone.tier*40;
  if(S.stone<cost) return null;
  S.stone-=cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+cost;
  var r=rollCard(clamp(zone.tier*0.05,0,0.2));
  var res=applyCard(r.idx);
  renderHUD();
  return res;
}

/* ---------------- 宗门 ---------------- */
/* 下一职阶所需的贡献门槛；已是最高阶返回 null */
function nextRankGate(){
  var r=clamp(S.sect.rank,0,SECT_RANKS.length-1);
  if(r>=SECT_RANKS.length-1) return null;
  return SECT_RANKS[r+1].contrib;
}
function checkRankUp(){
  var r=S.sect.rank;
  while(r<SECT_RANKS.length-1 && S.sect.contrib>=SECT_RANKS[r+1].contrib){
    r++;
    S.sect.rank=r;
    var rk=SECT_RANKS[r];
    log('宗门震动！论功行赏，你受封 <b>'+rk.n+'</b>，自此平步青云。','sect');
    toast('晋封 ' + rk.n, 'sect');
  }
  if(r!==S.sect.rank) S.sect.rank=r;
}
function doQuest(qi){
  if(!S || gameOver()) return;
  var q=questByIdx(qi); if(!q) return;
  var need=SECT_RANKS[q.rank];
  if(S.sect.rank < q.rank){ log('身份不足，需 '+need.n+' 方可接取「'+q.name+'」。','bad'); return; }
  var key=String(qi);
  var rec=S.sect.quests[key]||{count:0,day:''};
  var today=new Date().toDateString();
  if(rec.day!==today){ rec.count=0; rec.day=today; }
  if(rec.count>=q.times){ log('「'+q.name+'」今日次数已尽，明日再来。','bad'); return; }
  rec.count++;
  S.sect.quests[key]=rec;
  var st=q.stone, ct=q.contrib;
  S.stone+=st; S.stats.stones+=st;
  S.sect.contrib+=ct;
  var msg='你完成了「<b>'+esc(q.name)+'</b>」，得 💎'+fmt(st)+' 灵石、宗门贡献 +'+ct+'。';
  if(q.item){
    var iix=ITEM_INDEX[q.item];
    if(iix!==undefined){
      if(addItem(iix,1)) msg+=' 得 '+ITEMS[iix][1]+esc(ITEMS[iix][0])+'×1。';
      else msg+='（储物袋已满，'+esc(ITEMS[iix][0])+'未能收下）';
    }
  }
  log(msg,'sect');
  /* v1.8：宗门委托完成记入任务日志 */
  if(typeof taskLogPush==='function') taskLogPush({name:q.name, kind:'宗门', result:'done', desc:'得灵石 '+st+'、贡献 '+ct+'。'});
  /* 完整委托台词单独入日志（长文本独立样式，便于阅读）
     存原始文本（带 \n），由 renderLog 在渲染时统一转义+换行，存档安全。 */
  var txt=questText(q);
  if(txt) log(txt, 'quest');
  checkRankUp(); checkAchv();
  renderHUD();
  /* 刷新弹层但保留滚动位置，避免领取任务后用户被弹回面板顶部 */
  var sb=$('#sheetBody'); var keep=sb?sb.scrollTop:0;
  refreshSheet();
  var sb2=$('#sheetBody'); if(sb2) sb2.scrollTop=keep;
  saveGame(true);
}
function sectDaily(){
  var today=new Date().toDateString();
  if(S.daily.last===today) return null;
  var streak=(S.daily.last===new Date(Date.now()-86400000).toDateString())?(S.daily.streak||0)+1:1;
  S.daily.last=today; S.daily.streak=streak;
  var rewards=[{s:200,c:10},{s:400,c:20},{s:800,c:40},{s:1600,c:80},{s:3000,c:150},{s:6000,c:300},{s:12000,c:600}];
  var r=rewards[Math.min(streak-1,rewards.length-1)];
  S.stone+=r.s; S.stats.stones+=r.s; S.sect.contrib+=r.c;
  log('每日签到 · 第 '+streak+' 日：得 💎'+fmt(r.s)+' 灵石、贡献 +'+r.c+'。','sect');
  checkRankUp();
  return {streak:streak, stone:r.s, contrib:r.c};
}

/* ---------------- 洞府 ---------------- */
/* useToken 为真时优先消耗洞府令 */
function buildCave(useToken){
  if(!S || gameOver()) return;
  if(S.cave>=CAVES.length-1){ log('你已拥有仙品洞府，无以复加。','sect'); return; }
  var next=CAVES[S.cave+1];
  if(useToken && (S.caveToken||0)>0){
    S.caveToken--; S.cave++;
    log('洞府令牌化开，一处洞天福地在你名下成型：<b>'+CAVES[S.cave].n+'</b>。','sect');
    toast('洞府已成 · '+CAVES[S.cave].n, 'sect');
  }
  else if((S.caveToken||0)>0 && !useToken){
    /* 默认路径：有令牌也允许用灵石，但按钮另有「用令牌开启」 */
    if(S.stone<next.cost){ log('开辟'+next.n+'需 '+fmt(next.cost)+' 灵石（现有 '+fmt(S.stone)+'）。','bad'); return; }
    S.stone-=next.cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+next.cost; S.cave++;
    log('你耗尽灵石，于灵脉之上开辟出 <b>'+CAVES[S.cave].n+'</b>。','sect');
    toast('洞府已成 · '+CAVES[S.cave].n, 'sect');
  }
  else {
    if(S.stone<next.cost){ log('开辟'+next.n+'需 '+fmt(next.cost)+' 灵石（现有 '+fmt(S.stone)+'）。','bad'); return; }
    S.stone-=next.cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+next.cost; S.cave++;
    log('你耗尽灵石，于灵脉之上开辟出 <b>'+CAVES[S.cave].n+'</b>。','sect');
    toast('洞府已成 · '+CAVES[S.cave].n, 'sect');
  }
  checkAchv();
  renderHUD(); refreshSheet(); saveGame(true);
}

/* ---------------- 炼丹 / 炼器 ---------------- */
function craftRecipe(idx){
  var r = RECIPES[idx];
  if(!r || !S || gameOver()) return;
  var iix = ITEM_INDEX[r[0]];
  if(iix===undefined){ log('此丹方已失传。','bad'); return; }
  if(S.realm < r[4]){ log('境界不足，需 '+realmName(r[4])+'期方可炼制'+r[0]+'。','bad'); return; }
  if(S.herb<r[1] || S.mat<r[2] || S.stone<r[3]){ log('材料不足，无法开炉。','bad'); return; }
  if(bagFull()){ log('储物袋已满，无处安放新丹。','bad'); return; }
  S.herb-=r[1]; S.mat-=r[2]; S.stone-=r[3]; S.stats.stonesSpent=(S.stats.stonesSpent||0)+r[3];
  if(S.stats) S.stats.brews=(S.stats.brews||0)+1;
  var rate = 0.72 + 0.035*Math.min(4,S.realm);
  if(Math.random()<rate){
    addItem(iix,1);
    log('丹炉霞光一闪，'+ITEMS[iix][1]+esc(ITEMS[iix][0])+' 丹成！','good');
    toast('丹成 · '+ITEMS[iix][0], 'good');
    if(typeof sfxPlay==='function') sfxPlay('use');
  } else {
    log('炉火失控，一炉'+esc(r[0])+'化作飞灰……材料尽毁。','bad');
    if(typeof sfxPlay==='function') sfxPlay('fail');
  }
  checkAchv();
  renderHUD(); refreshSheet(); saveGame(true);
}
function forgeEquip(idx){
  var g = FORGE[idx];
  if(!g || !S || gameOver()) return;
  var iix = ITEM_INDEX[g[0]];
  if(iix===undefined){ log('此图纸已失传。','bad'); return; }
  if(S.realm < g[5]){ log('境界不足，需 '+realmName(g[5])+'期方可开炉。','bad'); return; }
  if(S.herb<g[3] || S.mat<g[2] || S.stone<g[4]){ log('材料不足，无法开炉。','bad'); return; }
  if(bagFull()){ log('储物袋已满，无处安放新器。','bad'); return; }
  S.herb-=g[3]; S.mat-=g[2]; S.stone-=g[4]; S.stats.stonesSpent=(S.stats.stonesSpent||0)+g[4];
  if(Math.random()<0.18){
    log('炉中金铁失控炸开，一炉材料尽数湮灭。','bad');
  } else {
    var rr = Math.min(4, 1+Math.floor(Math.random()*(1+Math.floor(S.realm/2))));
    var eq = makeEquip(iix, S.realm, rr);
    eq.name = g[0] + (rr>=2 ? '·'+RARITY[rr].n : '');
    S.equip.push(eq);
    log('锻器出炉！得 <b>'+esc(eq.name)+'</b>（'+eq.rName+'，攻 +'+fmt(eq.atk)+'，防 +'+fmt(eq.def)+'）。','good');
    toast('炼器成功 · '+eq.name, 'good');
  }
  checkAchv();
  renderHUD(); refreshSheet(); saveGame(true);
}

/* ---------------- 心魔 ---------------- */
function addDemon(n, why){
  n=Math.round(n);
  if(n<=0) return;
  /* v1.9.1 审计修复 #12：接入套装「养魂镇魔」三档的 demon:8 ——
     setBonus() 正确返回了它，但此前**没有任何消费者**，
     玩家集齐三件套期待「温养神魂，心魔难侵」，实际零效果。
     现在心魔增速按套装值削减（上限五成，与定力减免可叠加）。 */
  var sd = (typeof setDemonDecay==='function') ? safe(setDemonDecay(),0) : 0;
  if(sd>0){
    var sdRed = Math.min(0.5, sd/100);
    var sOld = n;
    n = Math.max(1, Math.round(n*(1-sdRed)));
    if(n<sOld) why=(why||'')+'（养魂镇魔，心魔增速 −'+Math.round(sdRed*100)+'%）';
  }
  /* v1.4 接线修复：定力（mind）此前只入库未生效 —— 现按「定力/200」折算减免，
     上限五成。功法定力、养魂玉佩与灵兽定力共同计入。 */
  var red = Math.min(0.5, mindTotal()/200);
  /* v1.9.1 审计修复 #2：接入特质「龟息养元 / 明心见性 / 走火入魔 / 疑神疑鬼」。
     特质的 demonRate 单位是**百分比**（-30 表示心魔增速减缓 30%），
     通过 demonRateMul() 统一作为倍率消费（此前该函数定义了却无人调用）。 */
  if(typeof demonRateMul==='function'){
    var dm = demonRateMul();
    if(dm>0 && dm!==1){
      var old = n;
      n = Math.max(1, Math.round(n*dm));
      if(n!==old) why=(why||'')+'（心魔印记影响，增速 ×'+dm.toFixed(2)+'）';
    }
  }
  if(red>0){
    var saved=n;
    n=Math.max(1, Math.round(n*(1-red)));
    if(n<saved) why=(why||'')+'（定力护心，减免 '+Math.round(red*100)+'%）';
  }
  S.demon=Math.min(200,S.demon+n);
  S.stats.demon+=n;
  if(S.demon>=100 && !S.demonWar){
    S.demonWar=true;
    log('心魔反噬之力攒至极限！下次突破将引来 <b>心魔劫</b>，须以极强意志渡过。','bad');
  }
  log('心魔滋生 '+n+' 点（当前 '+S.demon+'）：'+(why||'心绪不宁，杂念丛生。'),'bad');
}
function clearDemon(){ S.demon=0; S.demonWar=false; log('你静心凝神，种种杂念尽数消散，心魔归零。','good'); }

/* ================= v1.6 宗门贡献兑换台 ================= */
var SECT_EXCHANGES=[
  ['洗髓丹',200,'灵根晋阶之丹，永久提升灵根品质'],
  ['解厄丹',150,'下次突破/渡劫成功率 +15%'],
  ['破禁符',100,'历练中可发现隐藏洞府'],
  ['灵石 500',50,'以贡献兑换 500 灵石']
];
function sectExchange(ix){
  if(!S || gameOver()) return;
  var x=SECT_EXCHANGES[ix];
  if(!x) return;
  if(S.sect.contrib < x[1]){ toast('贡献不足，还差 '+(x[1]-S.sect.contrib)+' 点','bad'); return; }
  if(ix===3){
    S.sect.contrib-=x[1]; S.stone+=500; S.stats.stones+=500;
    log('你以 '+x[1]+' 点贡献兑得 500 灵石。','item');
    if(typeof sfxPlay==='function') sfxPlay('buy');
  } else {
    var iix=ITEM_INDEX[x[0]];
    if(iix===undefined){ toast('此物暂缺','bad'); return; }
    if(bagFull()){ toast('储物袋已满','bad'); return; }
    S.sect.contrib-=x[1];
    addItem(iix,1);
    log('你以 '+x[1]+' 点贡献兑得 '+ITEMS[iix][1]+x[0]+'。','item');
    if(typeof sfxPlay==='function') sfxPlay('buy');
  }
  renderHUD(); refreshSheet(); saveGame(true);
}

/* v1.5 突破金光特效：body 挂一次性 class，动画结束后移除 */
function breakFlash(){
  try{
    document.body.classList.remove('break-flash');
    void document.body.offsetWidth;
    document.body.classList.add('break-flash');
    setTimeout(function(){ document.body.classList.remove('break-flash'); },1400);
  }catch(e){}
}

/* v1.5 历练连打：一口气打完三回合（任一战况终结即停，末帧统一刷新） */
function advBurst3(){
  if(!S || !S.adv || !S.adv.fighting) return;
  if(gameOver()) return;
  for(var i=0;i<3;i++){
    if(!S.adv || !S.adv.fighting || S.dead || S.win) break;
    fightRound(S.adv);
  }
  if(S.adv){
    renderHUD();
    if(typeof refreshSheet==='function') refreshSheet();
  }
}

/* ---------------- 成就 ---------------- */
function checkAchv(){
  if(!S) return;
  var vals = {
    realm:S.realm+1, stage:stageIndex(), win:S.win?1:0,
    kills:S.stats.kills, trib:S.stats.trib, stones:S.stats.stones,
    items:Object.keys(S.items).length, arts:S.arts.length, cards:Object.keys(S.cards).length,
    cave:S.cave+1, contrib:S.sect.contrib, rank:S.sect.rank
  };
  for(var i=0;i<ACHIEVEMENTS.length;i++){
    var a=ACHIEVEMENTS[i];
    if(S.achv.indexOf(i)>=0) continue;
    var v=vals[a[2]];
    if(v===undefined) continue;
    if(v>=a[3]){
      S.achv.push(i);
      S.stone+=a[4]; S.stats.stones+=a[4];
      if(a[5]) S.sect.contrib+=a[5];
      if(a[6]){ var ix=ITEM_INDEX[a[6]]; if(ix!==undefined) addItem(ix,1); }
      log('🏅 <b>成就达成</b>：'+a[0]+' —— '+a[1]+'（💎'+fmt(a[4])+(a[5]?'，贡献 +'+a[5]:'')+'）','good');
      toast('成就达成 · ' + a[0], 'achv');
      if(typeof sfxPlay==='function') sfxPlay('achv');
    }
  }
  checkTitles();
  checkMilestones();
}

/* ---------------- 突破 / 渡劫 ---------------- */
/* ================= v1.6 门派声望（五档） ================= */
function sectRepGrade(v){
  v=Math.max(0,safe(v,0));
  return v>=90?'传说':(v>=70?'敬仰':(v>=45?'尊敬':(v>=20?'知名':'陌生')));
}
function sectRepVal(sid){ return clamp(Math.floor(safe(S&&S.sectRep?S.sectRep[sid]:0,0)),0,100); }
function addSectRep(sid, n){
  if(!S||!sid) return;
  if(!S.sectRep) S.sectRep={};
  var before=sectRepVal(sid);
  S.sectRep[sid]=clamp(before+n,0,100);
  var after=S.sectRep[sid];
  if(after>before){
    var g=sectRepGrade(after), g0=sectRepGrade(before);
    if(g!==g0) toast(worldSectName(sid)+' 声望晋为「'+g+'」','sect');
    saveGame(true);
  }
}
/* ================= v1.6 称号 ================= */
var TITLE_DEFS=[
  ['初出茅庐',function(){ return S.year>=1; },'踏入仙途满一年'],
  ['百斩',function(){ return S.stats.kills>=100; },'累计斩妖百头'],
  ['千斩',function(){ return S.stats.kills>=1000; },'累计斩妖千头'],
  ['百年修行',function(){ return S.year>=100; },'修行岁月满百年'],
  ['天劫行者',function(){ return S.stats.trib>=10; },'历经天劫十次'],
  ['富甲一方',function(){ return S.stats.stones>=100000; },'累计灵石十万'],
  ['人脉满天下',function(){ var n=0,k; for(k in (S.worldNpcMet||{})) if(S.worldNpcMet[k]) n++; return n>=50; },'结识人物五十位'],
  ['万法初窥',function(){ return (S.arts||[]).length>=20; },'修习功法二十门']
];
function checkTitles(){
  if(!S) return;
  if(!S.titles) S.titles=[];
  for(var i=0;i<TITLE_DEFS.length;i++){
    var t=TITLE_DEFS[i];
    if(S.titles.indexOf(t[0])<0 && t[1]()){
      S.titles.push(t[0]);
      toast('🎖 获得称号「'+t[0]+'」 —— '+t[2],'achv');
      if(typeof sfxPlay==='function') sfxPlay('achv');
    }
  }
}
/* ================= v1.6 难度倍率 ================= */
function difficultyMul(kind){
  var d=(S&&S.difficulty)||'normal';
  if(kind==='exp') return d==='easy'?1.2:(d==='hard'?0.8:1);
  if(kind==='foe') return d==='easy'?0.85:(d==='hard'?1.25:1);
  if(kind==='time') return d==='easy'?0.8:(d==='hard'?1.2:1);
  return 1;
}
/* ================= v1.6 里程碑 ================= */
function checkMilestones(){
  if(!S) return;
  if(!S.milestones) S.milestones={};
  var marks=[[100,'修行百载'],[500,'修行五百载'],[1000,'修行千载']];
  for(var i=0;i<marks.length;i++){
    var y=marks[i][0], nm=marks[i][1];
    if(S.year>=y && !S.milestones['y'+y]){
      S.milestones['y'+y]=true;
      toast('📜 '+nm+'！岁月为你记下这一笔。','achv');
      if(typeof sfxPlay==='function') sfxPlay('achv');
    }
  }
}
function successRate(){
  var r = 0.80;
  /* v1.9.1 审计修复 #17：渡劫惩罚改为**递减**（幂次 0.7），
     原式 -0.045×境界 会让 R7 飞升关只有 48.5% 基础成功率，
     每次失败还扣 10 年寿元 → 后期极易反复坐化。
     改后 R7 = 0.80 - 0.158 = 64.2%，难度递增但仍有希望。 */
  if(isTribStage()) r -= 0.045 * Math.pow(S.realm, 0.7);
  else r -= 0.015 * Math.pow(S.realm + S.stage/4, 0.7);
  r += rootTribBonus();
  r += 0.15 * Math.min(3, safe(S.tribBonus,0));
  r += safe(S.breakBonus,0);
  /* v1.9.1 审计修复 #2：接入特质「道心通玄 / 道基不稳 / 心眼有疾」。
     特质的 breakBonus 单位是**百分点**（12 表示 +12%），
     而本函数的 r 是 0~1 的比例 → 必须除以 100。 */
  if(typeof traitEffects==='function'){
    r += safe(traitEffects().breakBonus,0)/100;
  }
  /* v1.6 天劫连败保护：连续失败每败 +4%，上限 +12% */
  r += Math.min(0.12, safe(S.tribFail,0)*0.04);
  r -= Math.min(0.25, S.demon*0.002);
  return clamp(r, 0.05, 0.99);
}
function tryBreak(){
  if(!S || gameOver()) return;
  if(S.life<=0){ die('寿元耗尽，气血枯竭，道消身殒。'); return; }
  var need=stageNeed();
  if(S.exp<need){ log('修为尚浅，尚差 '+fmt(need-S.exp)+' 修为，不足以冲关。','bad'); return; }

  var trib=isTribStage(), rate=successRate();
  var demonWar = S.demonWar;
  if(S.tribBonus>0){ S.tribBonus--; log('你燃尽一枚渡劫丹，天地灵气为你所夺（本次成功率 '+pct(rate)+'）。','item'); }
  if(S.breakBonus){ log('破障之力生效，本次额外 +'+pct(S.breakBonus)+'。','item'); S.breakBonus=0; }

  if(Math.random()<rate){
    S.exp=Math.max(0,S.exp-need);
    if(demonWar){ S.demon=Math.max(0,S.demon-40); S.demonWar=false; log('心魔劫中你守住本心，一念不差！心魔 -40。','good'); }
    if(trib){
      S.stats.trib++;
      if(S.realm>=REALMS.length-1){
        if((S.ascendCharm||0)>0){ S.ascendCharm--; log('飞升符碎作漫天金屑，替你挡下最后一道天劫！','lore'); }
        S.exp=0; S.win=true; winGame(); return;
      }
      var gain=50+rndI(0,150);
      gainLife(gain);
      var from=stageName();
      S.realm++; S.stage=0;
      S.tribFail=0;   /* v1.6 突破成功，连败归零 */
      log('雷劫散尽，天光垂青！你自 <b>'+from+'</b> 踏入 <b>'+realmName(S.realm)+'初期</b>，寿元 +'+gain+' 年。','good');
      log('天音梵唱——'+S.name+'，当真突破了！','good');
    } else {
      var prev=stageName(); S.stage++;
      S.tribFail=0;
      log('水到渠成，境界圆融，你自 <b>'+prev+'</b> 更进一步，踏入 <b>'+stageName()+'</b>。','good');
    }
    S.hp=maxHp(); S.mp=maxMp();
    /* v1.5：突破成功的全屏金光涟漪（纯 CSS，reduced-motion 下自动豁免） */
    if(typeof breakFlash==='function') breakFlash();
    if(typeof sfxPlay==='function') sfxPlay('break');
    log('当前境界：<b>'+stageName()+'</b>　气血灵力尽复','sys');
  } else {
    if(demonWar){
      addDemon(20,'心魔劫失败，反噬加剧');
      S.tribFail=(S.tribFail||0)+1;   /* v1.6 连败保护计数 */
      S.exp=Math.max(0,S.exp*0.5);
      /* 心魔劫已过，标志清掉；但若心魔仍 ≥100，必须重新置起「心魔劫将至」，
         否则心魔明明满格，下一次突破却不再引来心魔劫。 */
      S.demonWar=false;
      if(S.demon>=100){
        S.demonWar=true;
        log('心魔翻涌不退，反噬之力再度凝聚——<b>心魔劫将至</b>。','bad');
      }
      log('心魔劫中你一念失守！修为倒退五成，心魔暴涨。','bad');
    }
    else if(trib){
      S.stats.trib++;
      if(itemCount(ITEM_INDEX['护身玉符'])>0){
        removeItem(ITEM_INDEX['护身玉符'],1);
        loseLife(5);
        log('九霄雷罚落下，护身玉符碎裂，替你挡下天罚！修为无损，寿元 -5 年。','good');
      } else if(itemCount(ITEM_INDEX['替命符'])>0){
        removeItem(ITEM_INDEX['替命符'],1);
        S.exp=Math.max(0,S.exp*0.7); loseLife(10);
        log('替命符燃作一团金光，挡下死劫！但修为倒退三成，寿元 -10 年。','bad');
      } else if(Math.random()<0.6){
        S.exp=Math.max(0,S.exp*0.7); loseLife(10);
        addDemon(12,'天雷灌顶，道心受损');
      S.tribFail=(S.tribFail||0)+1;
        log('天雷灌顶，护体灵光尽碎——修为倒退三成，寿元 -10 年，心魔滋长。','bad');
      } else {
        die('天劫之下，形神俱灭。雷海之中，你最后一缕意识也随之消散。');
        return;
      }
    } else {
      S.exp=Math.max(0,S.exp*0.8); loseLife(1);
      addDemon(8,'冲关受阻，气机紊乱');
      log('冲关受阻，气机紊乱——修为倒退两成，寿元 -1 年。','bad');
    }
  }
  if(!S.dead&&!S.win&&S.life<=0) die('寿元耗尽，气血枯竭，道消身殒。');
  checkAchv();
  renderHUD(); saveGame(true);
}
/* ---------------- 闭关 ---------------- */
/* 统一的寿元守卫：任何路径下寿元归零都应立即判定身死 */
function checkLifeDead(){
  if(!S || S.dead || S.win) return false;
  if(S.life>0) return false;
  S.life=0;
  die('寿元耗尽，气血枯竭，道消身殒。');
  return true;
}
function toggleCultivate(){
  if(!S || gameOver()) return;
  if(S.adv){ log('尚在历练之中，无暇打坐。','bad'); return; }
  S.cultivating=!S.cultivating;
  log(S.cultivating?'你盘膝坐下，双目微阖，运转周天吐纳之法。':'收功起身，神识渐清。','sys');
  renderHUD();
}
function cultivateTick(dt){
  if(!S || S.dead || S.win) return;
  if(checkLifeDead()) return;
  if(!S.cultivating) return;
  dt=clamp(dt,0,2);
  var ab=artBonus();
  var rate = cultRate() * (1 + (S.cultBoost||0)/100);
  if(S.cultBoost){ S.cultBoost=0; }
  /* 洞府加成 */
  if(S.cave>=0){ rate *= (1 + caveInfo().exp); }
  S.exp=Math.max(0, S.exp+rate*dt);
  /* 闭关消耗的寿元 = 时间流逝，推进年份（可能触发年度事件）
     v1.9.1 审计修复 #18：接入 difficultyMul('time') ——
     「简单」难度承诺「岁月更缓」，此前此档对时间流逝完全无效。 */
  var timeMul = difficultyMul('time');
  spendTime(0.03*dt*timeMul);
  S.mp=Math.min(maxMp(), S.mp+maxMp()*0.10*dt);
  /* v1.9.1 审计修复 #2：接入特质「药王在世」（气血自行恢复）/「药毒缠身」（气血流失）。
     特质的 regen 是**独立的每 tick 气血变动**（气血上限的百分比，可正可负），
     与基础打坐回气（2%/tick）分开结算 ——
     若合并进基础率，负向特质会与基础回气相互抵消，导致「气血流失」名存实亡。 */
  S.hp=Math.min(maxHp(), S.hp+maxHp()*0.02*dt);
  var regenPct = (typeof traitRegen==='function') ? safe(traitRegen(),0) : 0;
  if(regenPct!==0){
    S.hp = clamp(S.hp + maxHp()*(regenPct/100)*dt, 0, maxHp());
  }
  /* 宗门俸禄 */
  var pay=sectRank().pay*dt;
  if(pay>0){ S.stone+=pay; S.stats.stones+=pay; }
  checkLifeDead();
}
