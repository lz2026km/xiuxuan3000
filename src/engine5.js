/* ================================================================
   修仙模拟器 · v1.8 引擎扩展层
   ------------------------------------------------------------
   承接 v1.8 的「补充未实施内容」：
     1. 装备套装系统（8 套 · 2/3/4 件套 · 套装加成）
     2. 法宝独立分类与技能（法宝槽 · 主动技能 · 冷却）
     3. 秘境分层（每处秘境可深探 N 层 · 层数越深奖励越高）
     4. 轮回转世（保留部分遗产 · 转世点数）
     5. 任务日志（完成 / 失败 / 放弃记录）
     6. 任务放弃与失败机制
     7. 书信系统（NPC 来信 · 门派书信）
     8. 悬赏榜（每日刷新 · 灵石与贡献奖励）
     9. 背景乐与环境音（Web Audio 合成，无音源文件）
    10. 结局扩至 8 种
   ------------------------------------------------------------
   本层不修改既有结算公式，只在其之上叠加新系统。
   ================================================================ */

/* ================================================================
   1 · 装备套装系统
   ------------------------------------------------------------
   套装按「装备基底 + 部位组合」判定。穿戴件达到门槛即激活对应档位加成。
   加成挂在 setBonus() 上，与 eqBonus() 并行叠加，不互相覆盖。

   档位约定（重要）：
     tier1 = 基础件命中数 ≥ items.length   → 一档（无加成，仅显示）
     tier2 = 二档组合集齐                   → 二档加成
     tier3 = 全套集齐                       → 三档加成
   注意 tier2 必须是 tier3 的**真子集**且更短，否则二档会被三档抢先命中。
   ================================================================ */
var EQ_SETS = [
  {id:'bamboo', name:'青竹九节',   items:['青锋木剑'],
   tier2:['青锋木剑','御风靴'], tier3:['青锋木剑','御风靴','养魂玉佩'],
   b2:{speed:12}, b3:{atk:6,def:4,speed:8}, desc:'灵竹一脉的轻灵路数', line:'身法渐入化境，攻击亦稳'},
  {id:'iron',   name:'玄铁不摧',   items:['玄铁重剑'],
   tier2:['玄铁重剑','玄武宝甲'], tier3:['玄铁重剑','玄武宝甲','星辰法袍'],
   b2:{def:10}, b3:{def:16,atk:2}, desc:'重剑与玄甲相合，坚不可摧', line:'守如磐石，其锋自显'},
  {id:'star',   name:'星罗衣冠',   items:['星辰法袍'],
   tier2:['星辰法袍','养魂玉佩'], tier3:['星辰法袍','养魂玉佩','混元道戒'],
   b2:{mind:12}, b3:{hp:14,def:6,mind:8}, desc:'星辰碎片缀成的法袍', line:'神魂稳固，气血绵长'},
  {id:'wind',   name:'御风踏云',   items:['御风靴'],
   tier2:['御风靴','青锋木剑'], tier3:['御风靴','青锋木剑','混元道戒'],
   b2:{speed:20}, b3:{speed:16,atk:4}, desc:'踏风而行，闭关更速', line:'行止如风，闭关如一日三秋'},
  {id:'soul',   name:'养魂镇魔',   items:['养魂玉佩'],
   tier2:['养魂玉佩','玄铁重剑'], tier3:['养魂玉佩','玄铁重剑','星辰法袍'],
   b2:{mind:16}, b3:{demon:8,atk:6}, desc:'温养神魂，心魔难侵', line:'魔念不起，剑意自生'},
  {id:'devour', name:'噬灵夺元',   items:['噬灵珠'],
   tier2:['噬灵珠','玄武宝甲'], tier3:['噬灵珠','玄武宝甲','玄铁重剑'],
   b2:{drain:4}, b3:{atk:12,drain:3}, desc:'吸摄对手灵力化为己用', line:'夺天地造化以养自身'},
  {id:'mixed',  name:'混元归一',   items:['混元道戒'],
   tier2:['混元道戒','玄武宝甲'], tier3:['混元道戒','玄武宝甲','星辰法袍','养魂玉佩'],
   b2:{atk:8,def:8}, b3:{atk:14,def:14,mind:10}, desc:'道家至宝，攻防并臻', line:'万法归一，举重若轻'},
  {id:'five',   name:'五行俱全',   items:['青锋木剑','玄铁重剑','星辰法袍','玄武宝甲','御风靴','养魂玉佩','噬灵珠','混元道戒'],
   tier2:['青锋木剑','玄铁重剑','星辰法袍','玄武宝甲'], tier3:['青锋木剑','玄铁重剑','星辰法袍','玄武宝甲','御风靴','养魂玉佩','噬灵珠','混元道戒'],
   b2:{atk:4,def:4,mind:4,speed:4}, b3:{atk:22,def:22,mind:14,speed:14,hp:22},
   desc:'八件同源，凑齐方见全貌', line:'五行俱全，气象已非人间之物'}
];
/* 判定玩家当前激活了哪些套装、达到哪一档
   ⚠️ 关键：baseNames 的键是「装备基底索引」（数值），值是「装备名」。
      套装配置里的 items/tier2/tier3 存的是**装备名**，
      所以查询时必须用 baseNames[baseIdx] 去比名字，不能反过来。
      （早期版本误用 baseNames[名称] 去查索引，导致套装加成从未生效。） */
function eqSetState(){
  var worn=wornEq(), res=[], i, j, k;
  var baseNames={};          /* baseIdx -> 装备名 */
  for(i=0;i<worn.length;i++){ if(worn[i]) baseNames[worn[i].base]=ITEMS[worn[i].base][0]; }
  for(i=0;i<EQ_SETS.length;i++){
    var st=EQ_SETS[i], tier=0, matched=[];
    /* 一档：基础件（items 全部命中才算一档起） */
    var got1=0;
    for(j=0;j<st.items.length;j++){
      if(baseNames[ITEM_INDEX[st.items[j]]]===st.items[j]){ got1++; matched.push(st.items[j]); }
    }
    if(got1>=st.items.length) tier=Math.max(tier,1);
    /* 二档：二档组合集齐 */
    if(st.tier2 && st.tier2.length){
      var got2=0;
      for(j=0;j<st.tier2.length;j++) if(baseNames[ITEM_INDEX[st.tier2[j]]]===st.tier2[j]) got2++;
      if(got2>=st.tier2.length && tier<2) tier=2;
    }
    /* 三档：整套集齐 */
    if(st.tier3 && st.tier3.length){
      var got3=0;
      for(j=0;j<st.tier3.length;j++) if(baseNames[ITEM_INDEX[st.tier3[j]]]===st.tier3[j]) got3++;
      if(got3>=st.tier3.length) tier=3;
    }
    if(tier>0) res.push({def:st, tier:tier, bonus: tier>=3?st.b3:(tier===2?st.b2:null), matched:matched});
  }
  return res;
}
/* 套装加成汇总（供 totalAtk/totalDef/maxHp/speedTotal/mindTotal 使用） */
function setBonus(){
  var out={atk:0,def:0,hp:0,mind:0,speed:0,drain:0,demon:0};
  var st=eqSetState(), i, j, k;
  for(i=0;i<st.length;i++){
    var b=st[i].bonus; if(!b) continue;
    for(k in b){ if(out[k]!==undefined) out[k]+=b[k]; }
  }
  return out;
}
/* 心魔自然削减（每秒）*/
function setDemonDecay(){
  var st=eqSetState(), i, d=0;
  for(i=0;i<st.length;i++) if(st[i].tier>=3 && st[i].bonus && st[i].bonus.demon) d+=st[i].bonus.demon;
  return d;
}

/* ================================================================
   2 · 法宝独立分类与技能
   ------------------------------------------------------------
   法宝 = 独立于「装备」的一类物件，自带一个主动技能。
   技能有冷却（按回合/按年计），在历练与突破节点释放。
   ================================================================ */
var TREASURES = [
  {id:'tr_pagoda', name:'镇魔宝塔', icon:'🗼', tier:3, cd:12,
   skill:'镇压', desc:'历练中镇杀强敌，胜率显著提升',
   effect:{expPct:30}, cost:1200, mat:'精金'},
  {id:'tr_mirror', name:'照影镜',   icon:'🪞', tier:3, cd:8,
   skill:'照影', desc:'照见本心，心魔自消',
   effect:{demon:-30}, cost:900, mat:'灵晶'},
  {id:'tr_gourd',  name:'九转丹葫', icon:'🍶', tier:4, cd:10,
   skill:'葫中丹', desc:'葫中丹药自生，危机时化险为夷',
   effect:{hpPct:60,guard:1}, cost:1800, mat:'星辰砂'},
  {id:'tr_sword',  name:'斩虚剑匣', icon:'🗡️', tier:4, cd:15,
   skill:'斩虚', desc:'一剑斩虚，攻伐无双',
   effect:{atkPct:60}, cost:2200, mat:'龙涎'},
  {id:'tr_bell',   name:'渡劫金铃', icon:'🔔', tier:5, cd:20,
   skill:'金铃', desc:'铃响则劫散，天劫之下犹有余地',
   effect:{trib:1}, cost:3600, mat:'神木心'},
  {id:'tr_sutra',  name:'寂灭梵音', icon:'🕉️', tier:5, cd:18,
   skill:'梵音', desc:'梵音一响，妖邪辟易',
   effect:{expAll:1,demon:-20}, cost:3200, mat:'凤凰羽'}
];
var TREASURE_INDEX={};
(function(){ for(var i=0;i<TREASURES.length;i++) TREASURE_INDEX[TREASURES[i].id]=i; })();
function treasuresOwned(){ return S && S.treasures ? S.treasures : []; }
function treasureOwned(id){
  var t=treasuresOwned(), i;
  for(i=0;i<t.length;i++) if(t[i].id===id) return t[i];
  return null;
}
function treasureEquip(id){
  if(!S || gameOver()) return;
  var o=treasureOwned(id); if(!o) return;
  if(S.treasureEquipped===id){ S.treasureEquipped=''; log('你收起 '+TREASURE_INDEX[id]+'', 'sys'); }
  else{
    S.treasureEquipped=id;
    var def=TREASURES[TREASURE_INDEX[id]];
    log('你祭出法宝 <b>'+esc(def.name)+'</b>，其威能暂时归附于身。','lore');
    if(typeof sfxPlay==='function') sfxPlay('rare');
  }
  renderHUD(); refreshSheet();
}
/* 法宝技能冷却（按「年」计）
   v1.9.1 审计修复 #6：此前硬编码 last+1，完全忽略 TREASURES[].cd 配置值，
   导致 6 件法宝的实际 CD 全部变成 1 年（渡劫金铃本应 20 年一次），
   稀缺性归零 + 存档刷分（tribBonus 叠 3 层即可把渡劫成功率顶到 99%）。 */
function treasureCdLeft(){
  if(!S || !S.treasureEquipped) return 0;
  var def = TREASURES[TREASURE_INDEX[S.treasureEquipped]];
  if(!def) return 0;
  var cd = Math.max(1, Math.floor(safe(def.cd,1)));
  var last=safe(S.treasureUsedYear,-1);
  /* ★ 从未使用过（last < 0）⇒ 冷却为 0，可立即发动 */
  if(last < 0) return 0;
  return Math.max(0, last + cd - S.year);
}
/* 触发法宝技能（返回效果对象；不在历练中则无效）
   v1.9.1 审计修复 #13：此前 expPct 写入 S.expBonus、guard 写入 S.guardStack，
   而这两个字段**全项目没有任何消费者** —— 镇魔宝塔（expPct:30）与
   九转丹葫（guard:1）发动后毫无效果，面板文案却在承诺收益。
   同时把 atkPct 从「永久写进 S.atkPct」改为**限时增益**：
   斩虚剑匣 +60% 攻击若永久叠加，10 次即可把攻击翻 8 倍；
   读档夹紧到 [-80,300] 还会造成「存档反复读写导致数值漂移」的隐性 bug。 */
function fireTreasure(){
  if(!S || gameOver()) return null;
  if(!S.treasureEquipped){ toast('尚未祭出法宝','bad'); return null; }
  if(treasureCdLeft()>0){ toast('法宝灵光未复，尚需 '+treasureCdLeft()+' 年','bad'); return null; }
  var def=TREASURES[TREASURE_INDEX[S.treasureEquipped]];
  if(!def) return null;
  S.treasureUsedYear=S.year;
  var eff=def.effect, out=[];
  /* 限时增益统一走 treasureBuff：{atkPct, expPct, guard, untilYear} */
  var tb = S.treasureBuff && typeof S.treasureBuff==='object' ? S.treasureBuff : {};
  var buffYears = Math.max(1, Math.floor(safe(def.cd,1)));   /* 增益持续到 CD 结束 */
  tb.untilYear = S.year + buffYears;
  if(eff.expPct){ tb.expPct = safe(tb.expPct,0) + eff.expPct; out.push('修为 +'+eff.expPct+'%（'+buffYears+' 年）'); }
  if(eff.atkPct){ tb.atkPct = safe(tb.atkPct,0) + eff.atkPct; out.push('攻击 +'+eff.atkPct+'%（'+buffYears+' 年）'); }
  if(eff.guard){  tb.guard  = safe(tb.guard,0)  + eff.guard;  out.push('护体灵光 +'+eff.guard+'（'+buffYears+' 年）'); }
  if(eff.hpPct){ S.hp=Math.min(maxHp(), S.hp+Math.round(maxHp()*eff.hpPct/100)); out.push('气血回复 '+eff.hpPct+'%'); }
  if(eff.demon){ S.demon=Math.max(0,S.demon+eff.demon); out.push(eff.demon<0?'心魔 -'+(-eff.demon):'心魔 +'+eff.demon); }
  if(eff.trib){ S.tribBonus=safe(S.tribBonus,0)+eff.trib; out.push('渡劫成功率 +15%'); }
  if(eff.expAll){ S.exp=stageNeed(); out.push('修为填满当前境界'); }
  S.treasureBuff = tb;
  log('法宝 <b>'+esc(def.name)+'</b> 发动「'+esc(def.skill)+'」：'+out.join('，')+'。','lore');
  if(typeof sfxPlay==='function') sfxPlay('rare');
  renderHUD(); saveGame(true);
  return eff;
}

/* 法宝限时增益读取（已过期则清空并返回零值）
   消费者：totalAtk()（atkPct）、expGainMul()（expPct）、
             战斗承伤（guard，抵消每回合伤害的固定比例）。 */
function treasureBuff(){
  var tb = (S && S.treasureBuff && typeof S.treasureBuff==='object') ? S.treasureBuff : null;
  if(!tb) return { atkPct:0, expPct:0, guard:0 };
  if(tb.untilYear!==undefined && S.year >= tb.untilYear){
    S.treasureBuff = { atkPct:0, expPct:0, guard:0, untilYear:0 };
    return { atkPct:0, expPct:0, guard:0 };
  }
  return { atkPct:safe(tb.atkPct,0), expPct:safe(tb.expPct,0), guard:safe(tb.guard,0) };
}

/* ================================================================
   3 · 秘境分层
   ------------------------------------------------------------
   每处秘境可「深探」多层。层数越深，收益越高，危险也越大。
   深度记录在 S.zoneFloor[zid]，历练按钮旁提供「深探一层」。
   ================================================================ */
var ZONE_FLOORS = 8;   /* 单处秘境最大层数 */
function zoneFloor(zid){ return clamp(Math.floor(safe((S.zoneFloor||{})[zid],0)),0,ZONE_FLOORS); }
/* 深探一层的额外消耗（灵石）与收益倍率 */
function floorCost(zid){
  var z=zoneById(zid); if(!z) return 0;
  var f=zoneFloor(zid);
  return Math.round((z.stone[1]||100) * (0.35 + f*0.22));
}
function floorMul(zid){
  var f=zoneFloor(zid);
  return 1 + f*0.42;   /* 每层 +42% 收益 */
}
function zoneDescend(zid){
  if(!S || gameOver()) return;
  var z=zoneById(zid); if(!z) return;
  /* v1.9.1 审计修复 #24：此前不校验秘境是否已解锁 ——
     未解锁的高阶秘境也能花灵石深探。修复 #7（深探影响怪物强度）后，
     这会成为「提前挑战高阶秘境」的漏洞，必须封住。 */
  if(typeof zoneUnlocked==='function' && !zoneUnlocked(z)){
    toast('此秘境尚未开启，'+esc(z.name)+'非你现下所能踏足','bad');
    return;
  }
  var f=zoneFloor(zid);
  if(f>=ZONE_FLOORS){ toast('此秘境已探至最底，无路可下','bad'); return; }
  var cost=floorCost(zid);
  if(S.stone<cost){ toast('深探需 '+cost+' 灵石，当前不足','bad'); return; }
  S.stone-=cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+cost;
  if(!S.zoneFloor) S.zoneFloor={};
  S.zoneFloor[zid]=f+1;
  log('你深入 <b>'+esc(z.name)+'</b> 第 '+(f+1)+' 层，支付 '+cost+' 灵石作为开路之资。','sys');
  log('越往深处，灵气越盛，亦有凶险相随——此层收益为平层的 '+Math.round(floorMul(zid)*100)+'%。','lore');
  if(typeof sfxPlay==='function') sfxPlay('quest');
  renderHUD(); refreshSheet(); saveGame(true);
}
/* 历练结算时按层数放大收益（在 engine2 的结算里调用） */
function floorRewardScale(zid){
  return floorMul(zid);
}

/* ================================================================
   4 · 轮回转世
   ------------------------------------------------------------
   飞升或身殒后可转世：清空大部分状态，保留「轮回遗产」，
   并获得转世点数，用于永久加成。
   ================================================================ */
var REINCARNATE_KEEP = ['reincCount','reincPoints','reincTalents','titles','achv','milestones','soundMuted','soundVol','bigFont','density','seenEndings'];
function reincarnateTalents(){
  /* 消耗转世点数可购买的永久天赋 */
  return [
    {id:'rt_spirit', name:'宿慧', cost:1, desc:'每世起始悟性 +20'},
    {id:'rt_fortune',name:'福缘', cost:2, desc:'每世起始灵石 +300'},
    {id:'rt_life',   name:'延寿', cost:2, desc:'每世起始寿元 +20 年'},
    {id:'rt_demon',  name:'澄心', cost:2, desc:'每世心魔初值 -15'},
    {id:'rt_set',    name:'器缘', cost:3, desc:'每世初始携带一件灵品装备'}
  ];
}
function reincOwn(id){
  if(!S || !S.reincTalents) return false;
  return S.reincTalents.indexOf(id)>=0;
}
function reincBuy(id){
  if(!S || gameOver()) return;
  var t=null, i;
  for(i=0;i<reincarnateTalents().length;i++) if(reincarnateTalents()[i].id===id) t=reincarnateTalents()[i];
  if(!t) return;
  if(reincOwn(id)){ toast('此天赋已在本世生效','bad'); return; }
  if(safe(S.reincPoints,0)<t.cost){ toast('转世点数不足（需 '+t.cost+' 点）','bad'); return; }
  S.reincPoints=safe(S.reincPoints,0)-t.cost;
  S.reincTalents=S.reincTalents||[];
  S.reincTalents.push(id);
  log('你以 <b>'+esc(t.name)+'</b> 刻入轮回印记——此后每一世，生来便带此禀赋。','lore');
  if(typeof sfxPlay==='function') sfxPlay('achv');
  renderHUD(); refreshSheet(); saveGame(true);
}
function reincApply(st){
  var t=S.reincTalents||[], i;
  for(i=0;i<t.length;i++){
    if(t[i]==='rt_spirit') st.insight=safe(st.insight,0)+20;
    if(t[i]==='rt_fortune') st.stone+=300;
    if(t[i]==='rt_life'){ st.life+=20; st.lifeMax+=20; }
    if(t[i]==='rt_demon') st.demon=Math.max(0,safe(st.demon,0)-15);
  }
  return st;
}
/* 转世结算：清空本世，保留遗产 */
function doReincarnate(){
  if(!S) return;
  var keep={}, i;
  for(i=0;i<REINCARNATE_KEEP.length;i++) keep[REINCARNATE_KEEP[i]]=S[REINCARNATE_KEEP[i]];
  keep.reincCount=safe(S.reincCount,0)+1;
  keep.reincPoints=safe(S.reincPoints,0)+1+Math.floor(safe(S.stats.expRuns,0)/20);
  keep.seenEndings=keep.seenEndings||{};
  var ending=String(S.endingKey||'unknown');
  keep.seenEndings[ending]=true;
  var nm=S.name;
  var fresh=newState(nm, rootDef(S.root));
  fresh = reincApply(fresh);
  for(i in keep) fresh[i]=keep[i];
  fresh.reincCount=keep.reincCount;
  fresh.reincPoints=keep.reincPoints;
  fresh.seenEndings=keep.seenEndings;
  fresh.endingKey='';
  S=fresh;
  S.dead=false; S.win=false; S.reason='';
  $('#endOverlay').classList.remove('show');
  log('轮回已启，前尘尽散。你以 <b>'+esc(nm)+'</b> 之名再入仙途，这是第 '+(keep.reincCount+1)+' 世。','lore');
  log('转世点数：'+keep.reincPoints+' 点（可在「轮回」面板中换取永久天赋）','sys');
  if(typeof sfxPlay==='function') sfxPlay('win');
  renderHUD(); saveGame(true);
}

/* ================================================================
   5 · 任务日志 / 放弃 / 失败
   ================================================================ */
function taskLogPush(entry){
  if(!S) return;
  if(!S.taskLog) S.taskLog=[];
  S.taskLog.unshift({
    name: entry.name||'', kind: entry.kind||'', year: S.year,
    result: entry.result||'done', desc: entry.desc||'', sect: entry.sect||''
  });
  if(S.taskLog.length>120) S.taskLog.length=120;
}
/* 放弃任务：记录入日志，释放追踪位 */
function abandonTask(qid, name){
  if(!S || gameOver()) return;
  var idx=-1, i;
  for(i=0;i<S.worldTracked.length;i++) if(S.worldTracked[i]===qid) idx=i;
  if(idx<0){ toast('此事尚未开始，无从放弃','bad'); return; }
  S.worldTracked.splice(idx,1);
  /* v1.9.1 审计修复 #11：放弃时一并清除期限，避免事后被误判「失期」 */
  if(S.taskDeadlines) delete S.taskDeadlines[qid];
  taskLogPush({name:name||qid, kind:'放弃', result:'abandon', desc:'你中途退身，不再过问此事。'});
  log('你放弃了 <b>'+esc(name||'此行')+'</b>，转身下山。','sys');
  if(typeof sfxPlay==='function') sfxPlay('fail');
  renderHUD(); refreshSheet(); saveGame(true);
}
/* 任务失败判定：过期未完成（按年）自动失败 */
function taskFailCheck(){
  if(!S || !S.taskDeadlines) return;
  for(var k in S.taskDeadlines){
    if(S.year>S.taskDeadlines[k]){
      var nm=S.taskNames&&S.taskNames[k]?S.taskNames[k]:k;
      taskLogPush({name:nm, kind:'失期', result:'fail', desc:'期限已过，此事就此作罢。'});
      var idx=S.worldTracked.indexOf(k);
      if(idx>=0) S.worldTracked.splice(idx,1);
      log('<b>'+esc(nm)+'</b> 期限已过，就此作罢。','bad');
      delete S.taskDeadlines[k];
    }
  }
}

/* ================================================================
   6 · 书信系统
   ------------------------------------------------------------
   NPC / 门派来信。信件在「行囊 → 书信」中查看，
   读完标记为已读；部分信件带奖励。
   ================================================================ */
var LETTER_TEMPLATES = [
  {from:'陆听岚', sect:'east01', title:'潮信已至', body:'观潮帖已送至九宗，唯南域那处迟迟不置可否。若你得闲，替我问一声苏问潮的意思。此间事了，必有重谢。', reward:{stone:300}},
  {from:'顾听澜', sect:'east02', title:'残谱三页', body:'《潮音谱》遗失的三页已寻回，听雨楼上下皆念你的好。附上音律护符一枚，望你不弃。', reward:{item:'护身玉符', n:1}},
  {from:'雷震岳', sect:'east04', title:'雷池又鸣', body:'引雷铁桩已立，池面复归平静。观中上下感念，特赠雷火符与灵石若干。执此勿谢。', reward:{stone:260}},
  {from:'苏问潮', sect:'east05', title:'海眼复流', body:'旧水道已通，海族西归。沧澜水府记你一功，随信附上避水符。', reward:{stone:220}},
  {from:'沈锄月', sect:'east03', title:'灵稻重生', body:'田底阵纹已重铺，新稻今年可望。若你日后路过万木谷，丹房永远为你留一炉。', reward:{stone:280}},
  {from:'守一散人', sect:'', title:'山门小记', body:'闻君于五域间行走，行侠不辍。此信不过略表仰慕，愿君道心不动，风雨无侵。', reward:{stone:120}},
  {from:'青鸾', sect:'north02', title:'北荒风雪', body:'北荒苦寒，然风雪深处自有奇珍。若君欲往，可持此信向守关者示之，或可少些周折。', reward:{herb:20}},
  {from:'丹霞真人', sect:'central03', title:'丹炉新成', body:'新炉开炉，先寄一炉试火之丹与君。愿君丹道日进。', reward:{item:'聚气丹', n:3}},
  {from:'无名氏', sect:'', title:'路边拾得', body:'有人于山道旁拾得一只锦囊，内藏灵石若干与一枚无名符箓。因不知寄予何人，转付于你。', reward:{stone:180,item:'破禁符', n:1}}
];
function letterDeliver(){
  if(!S) return null;
  if(!S.letters) S.letters=[];
  /* 每年最多两封 */
  var thisYear=(S.letterYear===undefined)?-1:S.letterYear;
  var n = (thisYear===S.year) ? (S.letterCount||0) : 0;
  if(n>=2) return null;
  var t=LETTER_TEMPLATES[rndI(0,LETTER_TEMPLATES.length-1)];
  var lt={from:t.from, sect:t.sect, title:t.title, body:t.body, reward:t.reward, year:S.year, read:false};
  S.letters.unshift(lt);
  if(S.letters.length>30) S.letters.length=30;
  S.letterYear=S.year; S.letterCount=n+1;
  return lt;
}
function letterRead(i){
  if(!S || !S.letters || !S.letters[i]) return;
  var lt=S.letters[i];
  if(lt.read) return;
  /* v1.9.1 审计修复 #20：背包满时道具奖励此前被**静默丢弃** ——
     玩家点了「拆 开」却什么都没拿到，UI 还显示「随信所得已收入囊中」，
     而 lt.read 已被置位，无法重读。
     现在：① 背包满时明确提示且**不置位**（允许稍后重读）；
           ② 灵石/药材照常发放（不受背包容量影响）。 */
  var bagBlocked = false;
  if(lt.reward && lt.reward.item && lt.reward.n){
    var ix=ITEM_INDEX[lt.reward.item];
    if(ix!==undefined && bagFull()) bagBlocked=true;
  }
  if(bagBlocked){
    log('储物袋已满，《'+esc(lt.reward.item)+'》暂时无处安放 —— 此信尚未拆封，稍后再来。','bad');
    if(typeof toast==='function') toast('储物袋已满，信件暂未拆封','bad');
    return;
  }
  lt.read=true;
  if(lt.reward){
    if(lt.reward.stone){ S.stone+=lt.reward.stone; S.stats.stones+=lt.reward.stone; }
    if(lt.reward.herb){ S.herb+=lt.reward.herb; }
    if(lt.reward.item && lt.reward.n){
      var ix2=ITEM_INDEX[lt.reward.item];
      if(ix2!==undefined){ addItem(ix2, lt.reward.n); }
    }
    log('你拆开「'+esc(lt.title)+'」，随信所得已收入囊中。','item');
  } else {
    log('你读完「'+esc(lt.title)+'」，心中若有所悟。','sys');
  }
  if(typeof sfxPlay==='function') sfxPlay('quest');
  renderHUD(); refreshSheet(); saveGame(true);
}

/* ================================================================
   7 · 悬赏榜
   ------------------------------------------------------------
   每日（按游戏内年）刷新若干悬赏，完成得灵石与贡献。
   ================================================================ */
/* v1.9.1 审计修复 #4：悬赏改为「两阶段」——
     接下（垫付三成押金，标记 taken）→ 办成（在该秘境累计击杀达标后结算）
   zone 字段指定需前往的秘境；needKills 为所需击杀数。
   秘境解锁境界与悬赏难度挂钩，避免低阶玩家接到高阶悬赏。 */
var BOUNTY_DEFS = [
  {n:'驱除竹海妖患', d:'清剿后山竹林妖兽群', stone:180, contrib:8,  zone:'zhulin',   needKills:6},
  {n:'护送丹材商队', d:'护送药材商队穿越妖兽山脉', stone:320, contrib:14, zone:'shanzhai', needKills:8},
  {n:'探查洞府禁制', d:'解开古修洞府外层禁制', stone:520, contrib:22, zone:'dongfu',   needKills:10},
  {n:'缉拿鬼域逃魂', d:'缉拿自幽冥鬼域逃出的厉鬼', stone:760, contrib:30, zone:'guiyu',    needKills:12},
  {n:'采集雷池雷髓', d:'于雷泽险境采得雷髓石三枚', stone:1200, contrib:44, zone:'leize',   needKills:14},
  {n:'镇压灵脉异动', d:'查清某处灵脉异动之源', stone:1500, contrib:56, zone:'huangquan', needKills:16},
  {n:'寻回失窃丹方', d:'寻回被窃的丹房秘方三张', stone:2000, contrib:70, zone:'kunlun',  needKills:18},
  {n:'斩妖于北荒', d:'入北荒深处斩一头高阶妖兽', stone:2600, contrib:88, zone:'guixu',   needKills:20}
];
function bountyRoll(){
  if(!S) return [];
  /* v1.9.1 审计修复 #4：年份判定写反导致「每次调用都重摇一批」——
     改为「同年且已有榜 ⇒ 直接返回现榜」。 */
  if(S.bountyYear === S.year && Array.isArray(S.bounties) && S.bounties.length) return S.bounties;
  S.bountyYear=S.year;
  var pool=BOUNTY_DEFS.slice(), out=[], i;
  /* 每年随机 3 条，难度随境界略升 */
  var n=3;
  for(i=0;i<n && pool.length;i++){
    var k=rndI(0,pool.length-1);
    var b=pool.splice(k,1)[0];
    var scale=1+safe(S.realm,0)*0.30;
    out.push({n:b.n, d:b.d, stone:Math.round(b.stone*scale), contrib:Math.round(b.contrib*scale),
              zone:b.zone, needKills:b.needKills,
              done:false, taken:false, progress:0});
  }
  S.bounties=out;
  return S.bounties;
}
/* 悬赏进度：取「该秘境累计击杀数」与需求的较小值 */
function bountyProgress(b){
  if(!b) return 0;
  var zk = (S.stats.zoneKills && S.stats.zoneKills[b.zone]) || 0;
  return Math.min(b.needKills||1, zk);
}
/* v1.9.1 审计修复 #4：接下悬赏（垫付押金，标记 taken） */
function bountyTake(i){
  if(!S || gameOver()) return;
  var bs=S.bounties||[], b=bs[i];
  if(!b || b.done || b.taken) return;
  var dep=Math.round(b.stone*0.35);
  if(S.stone<dep){ toast('押金不足，尚需 '+(dep-S.stone)+' 灵石','bad'); return; }
  S.stone-=dep; S.stats.stonesSpent=(S.stats.stonesSpent||0)+dep;
  S.stats.stones-=dep;
  b.taken=true;
  b.dep=dep;
  log('你从悬赏榜揭下「<b>'+esc(b.n)+'</b>」，垫付押金 '+dep+' 灵石。','quest');
  log('此案需往 <b>'+esc(zoneName(b.zone))+'</b> 斩妖 '+b.needKills+' 头，事成之后一并归还押金并另付酬劳。','sys');
  if(typeof sfxPlay==='function') sfxPlay('quest');
  renderHUD(); refreshSheet(); saveGame(true);
}
/* v1.9.1 审计修复 #4：结算悬赏（须已在对应秘境累计击杀达标） */
function bountyClaim(i){
  if(!S || gameOver()) return;
  var bs=S.bounties||[], b=bs[i];
  if(!b || b.done) return;
  if(!b.taken){
    /* 未接下则自动转「接下」流程，避免一步刷分 */
    bountyTake(i);
    return;
  }
  var prog=bountyProgress(b);
  if(prog < (b.needKills||1)){
    toast('「'+b.n+'」尚未办成（'+prog+'/'+(b.needKills||1)+'），先去'+zoneName(b.zone)+'斩妖','bad');
    return;
  }
  b.done=true;
  S.stone+=b.stone;
  S.stats.stones+=b.stone;
  S.sect.contrib=safe(S.sect.contrib,0)+b.contrib;
  log('你在悬赏榜揭下「<b>'+esc(b.n)+'</b>」——历时三载，终了此案。','quest');
  log('酬金 '+b.stone+' 灵石与宗门贡献 '+b.contrib+' 点已入账。','item');
  if(typeof sfxPlay==='function') sfxPlay('quest');
  renderHUD(); refreshSheet(); saveGame(true);
}
/* 秘境名（供悬赏文案使用） */
function zoneName(zid){
  var z=(typeof zoneById==='function') ? zoneById(zid) : null;
  return z ? z.name : '指定秘境';
}

/* ================================================================
   8 · 背景乐与环境音（Web Audio 合成，零音源文件）
   ------------------------------------------------------------
   与 v1.5.2 的音效系统共用 AudioContext，但走独立增益通道，
   可分别静音。环境音为持续低频垫音 + 缓慢滤波扫频。
   ================================================================ */
var BGM={on:false, node:null, gain:null, timer:null, step:0};
var AMB={on:false, node:null, gain:null, timer:null};
/* 五声宫调序列（五声音阶，取宫商角羽四音），古琴风格 */
var BGM_SCALE=[261.63,293.66,329.63,392.00,440.00,392.00,329.63,293.66];
function bgmStart(){
  if(!S || S.musicMuted) return;
  audioInit();
  if(!AUDIO.ctx) return;
  if(AUDIO.ctx.state==='suspended'){ try{ AUDIO.ctx.resume(); }catch(e){} }
  if(BGM.on) return;
  BGM.on=true;
  BGM.gain=AUDIO.ctx.createGain();
  BGM.gain.gain.value=0.0001;
  BGM.gain.connect(AUDIO.master);
  BGM.gain.gain.exponentialRampToValueAtTime(Math.max(0.001, soundVol()*0.22), AUDIO.ctx.currentTime+1.2);
  BGM.timer=setInterval(function(){
    if(!BGM.on||!AUDIO.ctx){ bgmStop(); return; }
    var f=BGM_SCALE[BGM.step%BGM_SCALE.length];
    BGM.step++;
    tone(f, 2.6, 'sine', 0.055*soundVol());
    tone(f*2, 1.5, 'sine', 0.016*soundVol(), 0, 0.12);
    if(BGM.step%4===0) tone(f/2, 3.4, 'triangle', 0.030*soundVol());
  }, 1500);
}
function bgmStop(){
  BGM.on=false;
  if(BGM.timer){ clearInterval(BGM.timer); BGM.timer=null; }
  if(BGM.gain&&AUDIO.ctx){
    try{
      BGM.gain.gain.exponentialRampToValueAtTime(0.0001, AUDIO.ctx.currentTime+0.5);
      var g=BGM.gain; setTimeout(function(){ try{ g.disconnect(); }catch(e){} },700);
    }catch(e){}
  }
  BGM.gain=null;
}
function ambStart(){
  if(!S || S.ambMuted) return;
  audioInit();
  if(!AUDIO.ctx) return;
  if(AUDIO.ctx.state==='suspended'){ try{ AUDIO.ctx.resume(); }catch(e){} }
  if(AMB.on) return;
  AMB.on=true;
  AMB.gain=AUDIO.ctx.createGain();
  AMB.gain.gain.value=0.0001;
  AMB.gain.connect(AUDIO.master);
  AMB.gain.gain.exponentialRampToValueAtTime(Math.max(0.001, soundVol()*0.10), AUDIO.ctx.currentTime+1.6);
  /* 低频垫音：两个略微失谐的正弦，缓慢起伏 */
  try{
    var o1=AUDIO.ctx.createOscillator(), o2=AUDIO.ctx.createOscillator();
    var f=AUDIO.ctx.createBiquadFilter();
    o1.type='sine'; o2.type='sine';
    o1.frequency.value=55; o2.frequency.value=55.6;
    f.type='lowpass'; f.frequency.value=320; f.Q.value=3;
    o1.connect(f); o2.connect(f); f.connect(AMB.gain);
    o1.start(); o2.start();
    AMB.node={o1:o1,o2:o2,f:f};
  }catch(e){}
}
function ambStop(){
  AMB.on=false;
  if(AMB.timer){ clearInterval(AMB.timer); AMB.timer=null; }
  if(AMB.node){ try{ AMB.node.o1.stop(); AMB.node.o2.stop(); }catch(e){} AMB.node=null; }
  if(AMB.gain&&AUDIO.ctx){
    try{
      AMB.gain.gain.exponentialRampToValueAtTime(0.0001, AUDIO.ctx.currentTime+0.6);
      var g=AMB.gain; setTimeout(function(){ try{ g.disconnect(); }catch(e){} },900);
    }catch(e){}
  }
  AMB.gain=null;
}
function musicToggle(){
  if(!S) return;
  S.musicMuted=!S.musicMuted;
  if(S.musicMuted) bgmStop(); else bgmStart();
  saveGame(true);
  toast(S.musicMuted?'背景乐已停':'背景乐已起','sys');
  refreshSheet();
}
function ambToggle(){
  if(!S) return;
  S.ambMuted=!S.ambMuted;
  if(S.ambMuted) ambStop(); else ambStart();
  saveGame(true);
  toast(S.ambMuted?'环境音已息':'环境音已起','sys');
  refreshSheet();
}
/* 音频偏好状态同步到 HUD */
function musicPrefOn(){ return S && !S.musicMuted; }
function ambPrefOn(){ return S && !S.ambMuted; }

/* ================================================================
   9 · 结局扩至 8 种
   ------------------------------------------------------------
   由「终止原因 + 关键状态」组合判定，取代 v1.6 的三分支。
   ================================================================ */
var ENDINGS = [
  {key:'ascend',   title:'飞 升 仙 界', emblem:'🌟', tier:'胜',
   desc:'千劫历尽，天门自开。你自万雷之中踏出，仙界有位以待。'},
  {key:'ascend_demon', title:'魔 道 飞 升', emblem:'😈', tier:'异',
   desc:'你以杀证道，屠戮中成就果位。仙界不喜此道，却也收得下你这尊魔。'},
  {key:'ascend_immortal', title:'无 极 真 仙', emblem:'☯️', tier:'绝',
   desc:'你不飞升，也不坐化。你只是继续走，走到连天劫都追不上的地方。'},
  {key:'sit',      title:'坐 化',       emblem:'🍂', tier:'终',
   desc:'寿元终有时。你在蒲团上合眼，最后一缕神识散作漫天萤火。'},
  {key:'demon',    title:'走 火 入 魔', emblem:'🩸', tier:'殁',
   desc:'心魔终于压过你。它借你的皮囊站起来，替你看向这苍茫人间。'},
  {key:'perish',   title:'道 消 身 殒', emblem:'💀', tier:'殁',
   desc:'雷海之下，你最后一缕意识也随之消散。'},
  {key:'reincarnate', title:'轮 回 转 世', emblem:'🔄', tier:'转',
   desc:'你未死，只是被天地推回起点。前尘尽散，宿慧未消——这一世，你走得更快。'},
  {key:'seclusion', title:'闭 关 不 醒', emblem:'🪷', tier:'谜',
   desc:'你入了那处连名字都没有的秘境，再没有人见过你出来。有人说你在里面飞升了，也有人说，你还在里面走。'}
];
function endingByKey(k){
  for(var i=0;i<ENDINGS.length;i++) if(ENDINGS[i].key===k) return ENDINGS[i];
  return null;
}
/* 依据当前状态判定应得的结局 */
function resolveEnding(){
  var reason=String(S.reason||'');
  if(S.win){
    if(safe(S.demon,0)>=70) return 'ascend_demon';
    if(safe(S.stats.trib,0)>=6 && safe(S.realm,0)>=REALMS.length-1) return 'ascend_immortal';
    return 'ascend';
  }
  if(/寿元|坐化/.test(reason)) return 'sit';
  if(/心魔|魔/.test(reason)) return 'demon';
  if(/闭关|秘境|不知|未归/.test(reason)) return 'seclusion';
  return 'perish';
}
