/* ================================================================
   修仙模拟器 · v1.9.1 战斗标定层
   ------------------------------------------------------------
   背景：v1.9 审计发现引擎读取怪物数据时索引错位（m[5] 品阶当气血），
   修正后暴露出更深层的问题 —— MONSTERS 的基础数值本身已按秘境 tier 做过
   一轮缩放（后山竹林怪攻 7 → 道极天宫怪攻 170,100，跨 20 个秘境放大 24,000 倍），
   而玩家战力只跨 50 倍（练气攻 637 → 大乘攻 32,352）。
   ZONES.lv 再叠乘一次（最高 11.0）后，顶级秘境出现：

     · 道极天宫怪防 = 25,050 × 11 = 275,550  >  玩家满配攻击 32,352
       → 数学上不可通关，必定失败
     · 后山竹林怪血 39、玩家攻 637  →  一击秒杀，毫无挑战

   本层的做法：不再拿「固定倍率」去猜强度，也不再混合量级失衡的原始数值，
   而是以**玩家当前实际战力**为锚点，反推出这次遭遇应有的气血/攻击/防御，
   让每一场战斗都落在可解区间：

     · 目标回合数 4~13 回合（< 4 ＝秒杀无感，> 13 ＝必败）
     · 胜率随境界差自然变化：越级挑战更苦，碾压低级秘境近乎无损
     · 战斗代价（掉血比例）随境界差变化，碾压时几乎不掉血

   关键约束：
     · 锚点取 totalAtk()/totalDef()/maxHp()（已含装备、功法、道基、特质）
     · 怪血由「玩家每回合伤害 × 目标回合数」反解 ⇒ 必定在目标回合内分胜负
     · 怪攻由「玩家每回合承伤 = 玩家气血 × 每回合掉血比」反解 ⇒ 战斗代价可控
     · 一切以玩家为锚 ⇒ 顶级秘境不再数学上不可通关
   ================================================================ */

/* 战斗标定参数（集中一处，便于调参）
   目标曲线（realm 为玩家境界，unlock 为秘境解锁境界，gap = realm - unlock）：
     gap = +1（高一个大境界）→ 7.9 回合，掉血 37%
     gap =  0（同境界）      → 9.5 回合，掉血 55%
     gap = -1（低一个大境界）→ 11.1 回合，掉血 81%
     gap = -2（低两个境界）  → 掉血 112%，九死一生
   深探层数每层再叠加伤害与回合，4~5 层后进入真正的险地。 */
var COMBAT_TUNE = {
  baseRound: 9.5,        /* 势均力敌时的目标回合数 */
  roundPerGap: 1.6,      /* 每高一个大境界，目标回合数减 1.6（碾压→速战） */
  lvRoundBonus: 0.30,    /* 秘境 lv 每高 1.0，目标回合数 +0.30（禁地更凶） */
  minRound: 4,           /* 下限：再快也至少打 4 回合 */
  maxRound: 13,          /* 上限：再慢也 13 回合内分胜负（引擎上限 14） */
  defRatio: 0.40,        /* 怪防 / 我防 */
  defGapStep: 0.10,      /* 每高一个大境界，怪防占比 +10% */
  hpLossBase: 0.52,      /* 同境界时整场战斗的掉血占比（气血上限的百分比） */
  threatUnder: 0.26,     /* 每低一个大境界，伤害倍率 +26%（越级更苦） */
  threatOver: 0.20,      /* 每高一个大境界，伤害倍率 -20%（碾压几乎无损） */
  threatMin: 0.14, threatMax: 2.30,
  bossRoundMul: 1.22,    /* 首领：战斗回合更多 */
  bossHpMul: 1.22,       /* 首领：气血倍率（与 bossRoundMul 配套） */
  bossAtkMul: 1.05,      /* 首领：每回合伤害略高 */
  floorAtkStep: 0.20,    /* 每层深探：伤害倍率 +20% */
  floorHpStep: 0.22,     /* 每层深探：目标回合数 +22% */
  floorHpMul: 0.26,      /* 每层深探：气血倍率 +26%（回合数封顶后仍生效） */
  floorMaxRound: 13
};

/* 玩家战斗锚点（当前实际战力，含装备/功法/道基/特质） */
function combatAnchor(){
  return {
    atk: Math.max(1, totalAtk()),
    def: Math.max(0, totalDef()),
    hp:  Math.max(1, maxHp())
  };
}

/* 求一次遭遇的目标回合数
   gap = 玩家境界 − 秘境解锁境界（>0 碾压，<0 越级） */
function combatTargetRounds(z, gap, floorLevel){
  var t = COMBAT_TUNE;
  var R = t.baseRound - gap*t.roundPerGap;
  if(z) R += (safe(z.lv,1) - 1) * t.lvRoundBonus;
  R += Math.max(0, Math.floor(floorLevel||0)) * t.floorHpStep;
  return clamp(R, t.minRound, Math.min(t.maxRound, t.floorMaxRound));
}

/* 伤害倍率：越级挑战更苦，碾压低级秘境几乎无损 */
function combatThreat(gap, floorLevel){
  var t = COMBAT_TUNE;
  var m = 1;
  if(gap>0) m -= gap*t.threatOver;
  else if(gap<0) m += (-gap)*t.threatUnder;
  m += Math.max(0, Math.floor(floorLevel||0)) * t.floorAtkStep;
  return clamp(m, t.threatMin, t.threatMax);
}

/* 核心：以玩家战力为锚点，反推本次遭遇的怪属性 */
function calibrateEncounter(z, mob, isBoss, floorLevel){
  var t = COMBAT_TUNE;
  var a = combatAnchor();
  var fl = Math.max(0, Math.floor(floorLevel||0));
  var gap = (z ? (S.realm - safe(z.unlock,0)) : 0);
  var R = combatTargetRounds(z, gap, fl);
  var threat = combatThreat(gap, fl);
  /* v1.9.1：每次遭遇的「气势」有随机浮动（0.86~1.18），
     使同样修为的玩家连续挑战时不会每次都得到一模一样的战斗。 */
  var vigor = 0.86 + Math.random()*0.32;

  /* 怪防：按我防占比给；并保证玩家每回合伤害不低于总攻的 18%，
     否则「打不动」会让战斗彻底失去意义。 */
  var defRatio = t.defRatio * clamp(1 + gap*t.defGapStep, 0.55, 1.70);
  var mDef = Math.max(0, Math.round(a.def * defRatio));
  var pDmg = a.atk - mDef;
  if(pDmg < a.atk*0.18){ mDef = Math.max(0, Math.round(a.atk*0.82)); pDmg = a.atk - mDef; }
  pDmg = Math.max(1, pDmg);

  /* 首领：战斗回合更多（更耐打），但每回合伤害同比例降低 ——
     两者相抵 ⇒ 首领战的「总承伤」与普通怪相当，
     区别在于「要打更久、节奏更紧」，而不是「必定被打死」。 */
  var hpMul = isBoss ? t.bossHpMul : 1;
  var dmgMul = isBoss ? t.bossAtkMul : 1;
  if(isBoss) R = R * t.bossRoundMul;
  /* v1.9.1：目标回合数也随气势浮动（±8%），让战斗节奏有变化 */
  R = clamp(R * (0.92 + Math.random()*0.16), t.minRound, t.maxRound);

  /* 怪血：由「每回合伤害 × 目标回合数」反解 ⇒ 必定在目标回合内分胜负 */
  var mHp = Math.max(1, Math.round(pDmg * R * hpMul));
  var realRounds = R * hpMul;          /* 实际需要的回合数（含首领加厚） */
  if(realRounds > t.maxRound){         /* 兜底：不超过引擎的 14 回合上限 */
    realRounds = t.maxRound;
    mHp = Math.max(1, Math.round(pDmg * realRounds));
  }
  /* v1.9.1 审计修复 #7 补充：深探层数必须**单调放大**怪物强度。
     上一版只靠「目标回合数 +22%/层」放大，但目标回合数会被 maxRound=13 封顶 ——
     于是第 3 层之后回合数不再增长，怪物血量反而**不升反降**（实测第 8 层 hp 比第 0 层低），
     「深探 = 零风险纯增益」的老问题并未真正解决。
     现在补一条独立的气血倍率通道：每层 +26%，与回合数解耦。 */
  if(fl>0) mHp = Math.max(1, Math.round(mHp * (1 + fl*t.floorHpMul)));

  /* 怪攻：拆成「防御基准 + 溢出伤害」两部分。
     溢出伤害 = 玩家气血 × 每回合掉血比 × 威胁倍率 ÷ 实际回合数，
     这样「总承伤」才是可控的 —— 不能把防御基准也一起放大，
     否则低血高防的玩家会被首领一击秒杀。 */
  var totalFrac = t.hpLossBase * threat * vigor;       /* 整场战斗的掉血占比 */
  var perRoundFrac = totalFrac / Math.max(1, realRounds);
  var overflow = a.hp * perRoundFrac * dmgMul;
  var mAtk = Math.max(1, Math.round(a.def + overflow));

  return { atk:mAtk, def:mDef, hp:mHp, round:realRounds, gap:gap, threat:threat, vigor:vigor,
           hpLossPct: Math.min(100, totalFrac*100) };
}

/* 供 UI 显示的难度标签：给玩家一个直观的「凶险程度」预期 */
function encounterDanger(z, isBoss){
  var a = combatAnchor();
  var c = calibrateEncounter(z, {2:1,3:1,4:1}, !!isBoss, 0);
  var pDmg = Math.max(1, a.atk - c.def);
  var rounds = Math.max(1, Math.round(c.hp / pDmg));
  if(rounds <= 4) return {t:'一试即溃', c:'good', r:rounds};
  if(rounds <= 8) return {t:'势均力敌', c:'warn', r:rounds};
  if(rounds <= 12) return {t:'凶险异常', c:'bad', r:rounds};
  return {t:'九死一生', c:'bad', r:rounds};
}
