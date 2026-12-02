/* ================================================================
   修仙模拟器 · 引擎层 2：历练 / 图鉴 / 结局 / 存档
   ================================================================ */

/* ---------------- 秘境 / 历练 ---------------- */
function zoneById(id){ for(var i=0;i<ZONES.length;i++) if(ZONES[i].id===id) return ZONES[i]; return null; }
/* v1.4 接线修复：秘境令（zoneToken）此前发出去便再无用处 ——
   现持有秘境令可提前踏入高出一阶的秘境（进入时消耗一枚）。 */
function zoneUnlocked(z){
  if(S.realm >= z.unlock) return true;
  return safe(S.zoneToken,0) > 0 && S.realm >= z.unlock-1;
}
/* 该秘境是否靠秘境令才得以进入 */
function zoneByToken(z){
  return S.realm < z.unlock && zoneUnlocked(z);
}
function monByName(nm){
  for(var i=0;i<MONSTERS.length;i++) if(MONSTERS[i][0]===nm) return MONSTERS[i];
  return null;
}
function startAdventure(zid, force){
  if(!S || gameOver()) return;
  if(S.adv){ log('尚在历练之中。','bad'); return; }
  var z=zoneById(zid); if(!z) return;
  if(!zoneUnlocked(z) && !force){ log('境界不足，'+z.name+'凶险难测，还是莫去。','bad'); return; }
  if(zoneByToken(z)){
    S.zoneToken=Math.max(0,S.zoneToken-1);
    log('你祭出一枚<b>秘境令</b>，禁制应声而开——境界不足，须凭令方得踏入 '+z.name+'。','item');
  }
  if(S.life<0.1){ die('寿元耗尽，气血枯竭，道消身殒。'); return; }

  S.cultivating=false;
  /* 历练消耗的寿元 = 时间流逝，推进年份 */
  spendTime(0.1);
  S.stats.expRuns++;
  if(checkLifeDead()) return;
  /* 年度事件可能在本次历练中触发 */
  syncYearAndEvents();
  if(gameOver()) return;
  var mobName=pick(z.mobs);
  var m=monByName(mobName);
  if(!m){ log('此地似有古怪，未见妖物踪迹。','sys'); return; }
  var isBoss = z.boss && Math.random()<0.18;
  /* v1.9.1 审计修复 #1：MONSTERS 契约是
     [名称, 秘境id, 基础攻, 基础防, 基础气血, 品阶, 属性标签, 特殊技能]
     即索引 2=攻 3=防 4=气血 5=品阶 6=标签 7=技能。
     旧代码用 m[5]（品阶 1~9）当气血，导致所有怪物 HP=1~9、一击秒杀，
     且 lv/tag/skill 全部错位一格。 */
  /* v1.9.1 审计修复 #7：深探层数必须同步放大怪物强度，
     否则 8 层深探是「零风险纯增益」。层数越高，妖物越凶。 */
  var fl = (typeof zoneFloor==='function') ? zoneFloor(z.id) : 0;
  /* v1.9.1 审计修复：引入战斗标定层，以玩家实际战力为锚点反推怪属性，
     避免顶级秘境因 z.lv=11 的叠乘而数学上不可通关。 */
  var cal = (typeof calibrateEncounter==='function')
    ? calibrateEncounter(z, m, isBoss, fl)
    : { atk:Math.round(m[2]*z.lv), def:Math.round(m[3]*z.lv), hp:Math.round(m[4]*z.lv) };
  var hp=cal.hp, atk=cal.atk, def=cal.def;
  S.adv={ zone:z, mob:{n:mobName, atk:atk, def:def, hp:hp, hpMax:hp, lv:m[5], tag:m[6], skill:m[7], boss:isBoss},
          round:0, maxRound:14, event:null, eventChecked:false, fighting:false, done:false, cardTried:false, floor:fl };
  log('你御风下山，入了 <b>'+z.name+'</b>（'+z.type+'秘境）。寿元 -0.1 年。','sys');
  log('前方一头 <b>'+mobName+'</b>'+(isBoss?'【首领】':'')+'拦住去路（气血 '+fmt(hp)+'，攻 '+fmt(atk)+'，防 '+fmt(def)+'）。','fight');
  if(isBoss) log('<b>'+mobName+'</b> 的成名之技：'+m[7]+'。','fight');
  if(fl>0) log('第 '+fl+' 层深处，妖物气势较平层更盛。','lore');
  renderHUD();
  openSheet('adv', advSheetHtml(), '历练 · '+z.name);
  clearInterval(advTimer);
  advTimer=setInterval(advTick, 900);
}
function advTick(){
  if(!S || !S.adv){ clearInterval(advTimer); advTimer=null; return; }
  var a=S.adv;
  if(a.done){ clearInterval(advTimer); advTimer=null; return; }
  /* v1.3：抉择弹窗是模态层，期间暂停历练战斗 ——
     否则玩家在读抉择时怪物仍在出手，可能在未做决定前就被打死。 */
  if(typeof currentChoice==='function' && currentChoice()) return;
  if(a.fighting){ fightRound(a); return; }
  if(a.event){
    var ev=a.event; a.event=null; a.eventChecked=true;
    if(ev.fight){
      a.fighting=true;
      log('妖气扑面而来，一场恶战避无可避！','fight');
      renderHUD(); openSheet('adv', advSheetHtml(), '历练 · '+a.zone.name);
      return;
    }
    ev.apply();
    log('奇遇已了，机缘入囊。','sys');
    renderHUD(); openSheet('adv', advSheetHtml(), '历练 · '+a.zone.name);
    return;
  }
  if(a.round===0 && !a.eventChecked && Math.random()<0.32){
    a.event=pickEvent();
    log('【奇遇】'+a.event.text,'lore');
    renderHUD(); openSheet('adv', advSheetHtml(), '历练 · '+a.zone.name);
    return;
  }
  if(a.round===0){
    a.fighting=true;
    log('你与 <b>'+a.mob.n+'</b> 战在一处！','fight');
    renderHUD(); openSheet('adv', advSheetHtml(), '历练 · '+a.zone.name);
    return;
  }
}
function fightRound(a){
  if(!S || !S.adv) return;
  a.round++;
  var ab=artBonus();
  var crit = Math.random() < (ab.crit||0);
  var pAtk=totalAtk(), pDef=totalDef();
  var dmg = Math.max(1,(pAtk-a.mob.def)*(0.9+Math.random()*0.2));
  if(crit) dmg=Math.round(dmg*1.6);
  dmg=Math.round(dmg);
  /* 噬灵珠吸血 */
  var drain = (S.worn.orb && S.worn.orb.extra && S.worn.orb.extra.drain) || 0;
  if(drain>0 && S.mp<maxMp()) S.mp=Math.min(maxMp(), S.mp+drain);
  a.mob.hp=Math.max(0,a.mob.hp-dmg);
  log('第 '+a.round+' 回合：你'+(crit?'<b>暴击</b>！':'')+'一剑挥出，'+a.mob.n+' 受到 <b>'+fmt(dmg)+'</b> 点伤害（'+fmt(a.mob.hp)+'/'+fmt(a.mob.hpMax)+'）。','fight');
  if(a.mob.hp<=0){ mobKill(a); return; }

  var edmg=Math.max(1,(a.mob.atk*difficultyMul('foe')-pDef)*(0.9+Math.random()*0.2));
  edmg=Math.round(edmg);
  /* v1.9.1 审计修复 #13：接入法宝限时增益「护体灵光」（九转丹葫）——
     每层护体抵消固定比例的每回合伤害。 */
  var tb = (typeof treasureBuff==='function') ? treasureBuff() : {guard:0};
  if(tb && tb.guard>0){
    var gRed = Math.min(0.45, tb.guard*0.15);
    var before = edmg;
    edmg = Math.max(1, Math.round(edmg*(1-gRed)));
    if(edmg<before) log('护体灵光流转，'+a.mob.n+'这记'+before+'点伤害被削去'+Math.round(gRed*100)+'%。','good');
  }
  /* v1.4 接线修复：隐匿（隐息术）收敛气息，妖兽难锁要害，历练受创减轻 */
  var stealth = ab.stealth||0;
  if(stealth>0) edmg=Math.max(1, Math.round(edmg*(1-Math.min(0.30, stealth*0.15))));
  /* v1.4 接线修复：神行丹（moveCharm）—— 每场战斗头一记重击直接避开 */
  if(edmg>0 && (S.moveCharm||0)>0 && !a.charmUsed){
    a.charmUsed=true;
    S.moveCharm--;
    log('神行丹药力发动，你身形一晃，堪堪避过'+a.mob.n+'这记'+fmt(edmg)+'点重击！','good');
  } else {
    S.hp=Math.max(0,S.hp-edmg);
    log(a.mob.n+' 凶性大发，反扑而来，你受到 <b>'+fmt(edmg)+'</b> 点伤害（气血 '+fmt(S.hp)+'/'+fmt(maxHp())+'）。'+(stealth>0?'（隐匿护身，受创减轻）':''),'fight');
  }
  if(S.hp<=0){
    if((S.fleeCharm||0)>0){
      S.fleeCharm--;
      S.hp=Math.max(1,Math.round(maxHp()*0.3));
      log('遁光符骤然亮起，你化作一道清风脱身而出！','good');
      finishAdv('险死还生，遁走保命。');
      return;
    }
    var lose=Math.floor(safe(S.stone,0)*0.1);
    S.stone=Math.max(0,S.stone-lose);
    S.hp=Math.max(1,Math.round(maxHp()*0.15));
    log('你力竭倒地，'+a.mob.n+'在耳畔咆哮……侥幸留得一命，'+(lose>0?'遗落灵石 '+fmt(lose)+'。':'狼狈而归。'),'bad');
    addDemon(10,'死里逃生，惊惧难消');
    finishAdv('重伤而归，所获无几。');
    return;
  }
  if(a.round>=a.maxRound){
    log('鏖战十余合不分胜负，你且战且退，收身脱离战圈。','fight');
    finishAdv('见好就收，此行无功亦无过。');
    return;
  }
  renderHUD(); openSheet('adv', advSheetHtml(), '历练 · '+a.zone.name);
}
function mobKill(a){
  S.stats.kills++;
  /* v1.9.1 审计修复 #4：按秘境累计击杀数 —— 悬赏完成校验依赖它 */
  if(!S.stats.zoneKills) S.stats.zoneKills={};
  if(z && z.id) S.stats.zoneKills[z.id]=(S.stats.zoneKills[z.id]||0)+1;
  var z=a.zone, ab=artBonus();
  var st=rndI(z.stone[0],z.stone[1]);
  var hb=rndI(z.herb[0],z.herb[1]);
  var mt=rndI(z.mat[0],z.mat[1]);
  var ex=rndI(z.cult[0],z.cult[1]);
  st=Math.round(st*(1+(ab.expGain||0)));
  ex=Math.round(ex*(1+(ab.expGain||0)));
  /* v1.8 秘境分层：层数越深，收益按 floorMul 放大 */
  var fscale = (typeof floorRewardScale==='function') ? floorRewardScale(z.id) : 1;
  if(fscale>1){
    st=Math.round(st*fscale); ex=Math.round(ex*fscale);
    hb=Math.round(hb*fscale); mt=Math.round(mt*fscale);
  }
  /* v1.8 套装「噬灵夺元」的吸血 */
  var sb = (typeof setBonus==='function') ? setBonus() : {drain:0};
  if(sb.drain>0 && S.mp<maxMp()) S.mp=Math.min(maxMp(), S.mp+sb.drain);
  S.stone+=st; S.stats.stones+=st;
  S.exp=Math.max(0,S.exp+ex);
  S.herb+=hb; S.mat+=mt;
  var bonus = a.mob.boss ? 3 : 1;
  log('斩 '+a.mob.n+' 于阵前！💎'+fmt(st)+' 灵石、🌿'+fmt(hb)+' 药材、⛏'+fmt(mt)+' 材料、修为 +'+fmt(ex)+'。','item');
  if(Math.random()<z.eq*bonus){
    /* 8 件装备基底（索引 42-49）随机一件 */
    var baseIdx = 42 + Math.floor(Math.random()*8);
    if(baseIdx>49) baseIdx=49;
    /* 稀有度索引 0-4（凡品→神品） */
    var rr=Math.min(4, Math.floor(Math.random()*(1+Math.floor(S.realm/2)+1)));
    if(a.mob.boss) rr=Math.min(4,rr+1);
    var eq=makeEquip(baseIdx, S.realm, rr);
    if(bagFull()) log('储物袋已满，'+esc(eq.name)+'只能遗弃在山中。','bad');
    else { S.equip.push(eq); log('意外之喜！你寻得一件 <b>'+esc(eq.name)+'</b>（'+eq.rName+'，攻 +'+fmt(eq.atk)+'，防 +'+fmt(eq.def)+'）。','good'); }
  }
  /* 秘境抽卡 */
  if(!a.cardTried && Math.random()<z.card){
    a.cardTried=true;
    var cost=60+z.tier*40;
    if(S.stone>=cost){
      S.stone-=cost; S.stats.stonesSpent=(S.stats.stonesSpent||0)+cost;
      var rr2=rollCard(clamp(z.tier*0.05,0,0.2));
      applyCard(rr2.idx);
    }
  }
  /* v1.4 接线修复：破禁符（breakSeal）—— 击杀后小概率燃符破开一处禁制，
     发现前人留下的隐藏洞府，收获远超寻常猎获。 */
  if((S.breakSeal||0)>0 && Math.random()<0.12){
    S.breakSeal--;
    var hs=rndI(z.stone[0],z.stone[1])*3, hx=rndI(z.cult[0],z.cult[1])*2;
    S.stone+=hs; S.stats.stones+=hs;
    S.exp=Math.max(0,S.exp+hx);
    log('破禁符无风自燃，石壁后竟藏着一处<b>隐藏洞府</b>！你取走前人遗藏：💎'+fmt(hs)+' 灵石、修为 +'+fmt(hx)+'。','lore');
    if(!a.cardTried && S.stone>=0){
      a.cardTried=true;
      applyCard(rollCard(0.15).idx);
    }
  }
  S.hp=Math.min(maxHp(), S.hp+maxHp()*0.40);
  /* v1.8 法宝掉落：首领有几率直接掉落法宝；普通妖兽可掉落法宝残片（攒齐兑换） */
  if(a.mob.boss && Math.random()<0.10 && typeof TREASURES!=='undefined'){
    var tIdx=rndI(0,TREASURES.length-1);
    var td=TREASURES[tIdx];
    if(!treasureOwned(td.id)){
      S.treasures=S.treasures||[];
      S.treasures.push({id:td.id, year:S.year});
      log('首领身畔忽有宝光浮现——你拾起法宝 <b>'+esc(td.name)+'</b>（'+esc(td.skill)+'）！','lore');
      if(typeof sfxPlay==='function') sfxPlay('rare');
    } else {
      S.stone+=800; S.stats.stones+=800;
      log('首领身上另有一物，你已有一件相似法宝，遂折价售出，得灵石 800。','item');
    }
  }
  finishAdv(a.mob.boss?'首领伏诛，此行大捷！':'此番历练，斩获颇丰。');
}
function advBurst(){
  if(!S || !S.adv || !S.adv.fighting) return;
  if(gameOver()) return;
  var a=S.adv;
  if(S.mp < maxMp()*0.30){ log('灵力不足，无法催动术法。','bad'); return; }
  S.mp=Math.max(0,S.mp-maxMp()*0.30);
  var dmg=Math.max(1,Math.round(totalAtk()*3*(0.9+Math.random()*0.2)));
  a.mob.hp=Math.max(0,a.mob.hp-dmg);
  log('你咬破舌尖催动灵力，一道剑芒贯穿长空，'+a.mob.n+' 受到 <b>'+fmt(dmg)+'</b> 点伤害！','good');
  if(a.mob.hp<=0){ mobKill(a); return; }
  renderHUD(); openSheet('adv', advSheetHtml(), '历练 · '+a.zone.name);
}
function finishAdv(text){
  clearInterval(advTimer); advTimer=null;
  if(S.adv) S.adv.done=true;
  log(text,'sys');
  S.adv=null;
  checkAchv();
  renderHUD(); closeSheet(); saveGame(true);
}
function advFlee(){
  if(!S || !S.adv) return;
  clearInterval(advTimer); advTimer=null;
  S.adv=null;
  log('你收势遁走，不再与这头凶物纠缠。','sys');
  renderHUD(); closeSheet();
}
function pickEvent(){
  var evs=[
    {text:'路遇迷途散修，对方见你道袍不凡，拱手分来数枚灵石。',
      apply:function(){ var g=rndI(50,160); S.stone+=g; S.stats.stones+=g; log('散修赠你 '+fmt(g)+' 灵石。','item'); }},
    {text:'崖壁半腰有一处古修刻字，你静观其意，若有所悟。',
      apply:function(){ var g=rndI(300,1200); S.exp=Math.max(0,S.exp+g); S.insight+=5; log('心有所悟，修为 +'+fmt(g)+'，悟性 +5。','good'); }},
    {text:'荒草丛中隐有一片灵药园，虽稀薄，聊胜于无。',
      apply:function(){ var g=rndI(3,9); S.herb+=g; log('采得药材 ×'+g+'。','item'); }},
    {text:'迷雾骤起，你困于幻境半晌，醒来时已白耗光阴。',
      apply:function(){ loseLife(0.5); addDemon(8,'幻境扰神'); log('幻境消磨，寿元 -0.5 年，心魔 +8。','bad'); }},
    {text:'商队遗落一只储物袋，内中散落着些零碎灵石。',
      apply:function(){ var g=rndI(150,600); S.stone+=g; S.stats.stones+=g; log('拾得灵石 '+fmt(g)+'。','item'); }},
    {text:'一具前人遗骸伏于石畔，手中紧握一枚温润符箓。',
      apply:function(){ if(addItem(ITEM_INDEX['替命符'],1)) log('得替命符 ×1。','good'); else log('储物袋已满，替命符只得匆匆掩埋。','bad'); }},
    {text:'前方忽有妖气冲天——一场恶战避无可避！', fight:true},
    {text:'洞壁裂开一道缝隙，其中透出丝丝灵气波动。',
      apply:function(){ var g=rndI(2,6); S.mat+=g; S.exp=Math.max(0,S.exp+rndI(200,900)); log('得材料 ×'+g+'，并吸纳了些许灵气。','item'); }},
    {text:'一座残破石碑倒于道旁，其上隐约有宝光流转。',
      apply:function(){ var g=rndI(1,2); S.mat+=g*2; log('碑中藏有玄铁，得材料 ×'+(g*2)+'。','item'); }},
    {text:'雷云压顶，偶得一道天雷淬体。',
      apply:function(){ S.exp=Math.max(0,S.exp+rndI(800,3000)); S.hpPct=Math.min(300,S.hpPct+2); log('天雷淬体，修为暴涨，气血上限 +2%。','good'); }},
    {text:'山涧深处有一眼灵泉，泉水入喉灵台清明。',
      apply:function(){ S.insight+=rndI(8,25); S.demon=Math.max(0,S.demon-10); log('灵泉洗心，悟性大增，心魔消退。','good'); }}
  ];
  return pick(evs);
}

/* ---------------- 结局 ---------------- */
function winGame(){
  S.win=true; S.cultivating=false; S.adv=null;
  clearInterval(advTimer); advTimer=null;
  stopAllTimers();
  log('九天之上，仙门洞开。有仙音自云端垂落，为你铺开一条光路。','lore');
  log('你一步踏出，尘缘尽断——<b>飞升仙界！</b>','good');
  checkAchv();
  if(typeof sfxPlay==='function') sfxPlay('win');
  renderHUD(); saveGame(true); showEnd(true);
}
function die(reason){
  S.dead=true; S.reason=reason; S.cultivating=false; S.adv=null;
  clearInterval(advTimer); advTimer=null;
  stopAllTimers();
  log(reason,'death');
  log('此番修行，就此终结……','death');
  if(typeof sfxPlay==='function') sfxPlay('death');
  renderHUD(); saveGame(true); showEnd(false);
}
/* v1.9.1 审计修复 #5：结局统一入口。
   此前项目里存在两套并存的结局函数 —— 引擎层 showEnd() 与 UI 层 showEndV18()，
   而只有后者会写 S.endingKey / S.seenEndings。winGame() 与 die() 调用的是前者，
   导致「8 结局收集」永远显示 0/8，doReincarnate() 又把结局记成 'unknown'，
   转世后收集功能被永久锁死。
   现在统一：showEnd() 先算出结局 key 并写入存档，再委派给 showEndV18() 渲染。 */
function showEnd(win){
  /* ① 判定并持久化结局 */
  var key = (typeof resolveEnding==='function') ? resolveEnding() : (win?'ascend':'perish');
  S.endingKey = key;
  if(!S.seenEndings || typeof S.seenEndings!=='object') S.seenEndings={};
  S.seenEndings[key]=true;
  /* ② 存档（必须在委派前写盘，确保结局不丢） */
  try{ saveGame(true); }catch(e){}
  /* ③ 委派给 v1.8 的 8 结局界面 */
  if(typeof showEndV18==='function'){ showEndV18(win); return; }
  /* ④ 兜底：极早期（UI 层尚未加载）时走旧版 HTML 拼接 */
  var h='';
  if(win){
    h+='<h1>飞 升 仙 界</h1><p>'+esc(S.name)+' 历经千劫，终成大道。</p><div class="divider"></div>'
     +'<div class="kv"><span>最终境界</span><span>渡劫飞升</span></div>'
     +'<div class="kv"><span>寿元</span><span>'+fmt(S.life)+' 年</span></div>'
     +'<div class="kv"><span>斩妖</span><span>'+fmt(S.stats.kills)+' 头</span></div>'
     +'<div class="kv"><span>历经天劫</span><span>'+S.stats.trib+' 次</span></div>'
     +'<div class="kv"><span>历练</span><span>'+S.stats.expRuns+' 次</span></div>'
     +'<div class="kv"><span>机缘卡</span><span>'+S.stats.cards+' 张</span></div>'
     +'<div class="kv"><span>宗门位面</span><span>'+sectRank().n+'</span></div>'
     +'<div class="kv"><span>累计灵石</span><span>'+fmt(S.stats.stones)+'</span></div>'
     +'<p>仙路漫漫，此去经年。愿你道心不移，终成大道。</p>';
  } else {
    /* v1.6 结局分支：坐化 / 入魔 / 身殒 三种终局文案 */
    var rs=String(S.reason||''), title='道 消 身 殒', advice='';
    if(/寿元|坐化/.test(rs)){
      title='坐 化';
      advice='寿元终有时。若再来一回：尽早服续命丹、少接折寿之事，或去宗门兑换延寿之物。';
    } else if(/心魔|魔/.test(rs)){
      title='走 火 入 魔';
      advice='心魔反噬。若再来一回：常备静心丹与破妄丹，心魔过半就停手修行，莫再冲关。';
    } else {
      advice='力有不逮。若再来一回：先去炼丹房炼几炉丹药武装自己，历练时善用「撤 离」保命。';
    }
    h+='<h1>'+title+'</h1><p style="color:#ffa8a8">'+esc(S.reason||'寿元耗尽。')+'</p>'
      +'<p class="note">💡 '+esc(advice)+'</p><div class="divider"></div>'
     +'<div class="kv"><span>止步境界</span><span>'+stageName()+'</span></div>'
     +'<div class="kv"><span>修为</span><span>'+fmt(S.exp)+'</span></div>'
     +'<div class="kv"><span>斩妖</span><span>'+fmt(S.stats.kills)+' 头</span></div>'
     +'<div class="kv"><span>历经天劫</span><span>'+S.stats.trib+' 次</span></div>'
     +'<div class="kv"><span>机缘卡</span><span>'+S.stats.cards+' 张</span></div>'
     +'<div class="kv"><span>宗门位面</span><span>'+sectRank().n+'</span></div>'
     +'<p>来者犹可追。修一分、道一分，仙途方有指望。</p>';
  }
  h+='<button class="btn hero" style="margin-top:14px" data-act="restart">重 开 一 生</button>';
  $('#endBox').innerHTML=h;
  $('#endOverlay').classList.add('show');
}

/* ---------------- 存档（v1.5 三槽位 + 导出导入 + 坏档自救） ----------------
   槽位：S.saveSlot（1-3），各自独立玉简；当前槽写入 slotKey(S.saveSlot)。
   会话内坏档自救：saveGame 前记住上一份 payload，读档失败时尝试回滚。 */
function storeSet(k,v){ try{ localStorage.setItem(k,v); return true; }catch(e){ memStore=v; return false; } }
function storeGet(k){ try{ var v=localStorage.getItem(k); if(v) return v; }catch(e){} return memStore; }
function storeDel(k){ try{ localStorage.removeItem(k); }catch(e){} memStore=null; }
function slotKey(i){ return SAVE_KEY+'_s'+clamp(Math.floor(safe(i,1)),1,3); }
var lastGoodSave=null;   /* 会话内最近一份成功写入的 payload 文本（坏档回滚用） */
function buildPayload(){
  var payload={}, k;
  for(k in S){ if(k==='adv') continue; payload[k]=S[k]; }
  /* 抉择队列瘦身：存档只记「事件名 + 年份 + 层级」，
     读档时从事件库反查重建。直接存整个事件对象会让存档体积暴涨数百 KB。 */
  if(Array.isArray(payload.choiceQueue)){
    payload.choiceQueue = payload.choiceQueue.map(function(it){
      var ev = it && it.ev;
      return { n:(ev?String(ev[0]):''), y:Math.floor(safe(it&&it.year,0)), t:Math.floor(safe(it&&it.tier,1)) };
    });
  }
  return payload;
}
function saveGame(silent){
  if(!S) return false;
  try{
    S.ts=Date.now();
    if(!S.saveSlot || !isFinite(S.saveSlot)) S.saveSlot=1;
    S.saveSlot=clamp(Math.floor(S.saveSlot),1,3);
    var raw=JSON.stringify(buildPayload());
    var prev=storeGet(slotKey(S.saveSlot));
    if(prev) lastGoodSave=prev;      /* 覆盖前记住上一份好档 */
    storeSet(slotKey(S.saveSlot), raw);
    if(!silent) log('你将一缕神识刻入玉简（'+S.saveSlot+' 号槽），修行进度已记下。','sys');
    return true;
  }catch(e){ if(!silent) log('玉简刻录失败：'+e.message,'bad'); return false; }
}
/* 槽位元数据（供存档管理面板展示），不做任何恢复 */
function slotMeta(i){
  try{
    var raw=storeGet(slotKey(i));
    if(!raw) return null;
    var o=JSON.parse(raw);
    if(!o||typeof o!=='object') return null;
    return { slot:i, ts:Math.floor(safe(o.ts,0)), name:String(o.name||'无名散修').slice(0,8),
      realm:clamp(Math.floor(safe(o.realm,0)),0,REALMS.length-1),
      stage:Math.floor(safe(o.stage,0)), year:Math.floor(safe(o.year,0)), dead:!!o.dead, win:!!o.win };
  }catch(e){ return { slot:i, bad:true }; }
}
/* 导出：与 saveGame 同源的明文 JSON（开发者友好，可自行备份） */
function exportSaveText(){
  if(!S) return '';
  S.ts=Date.now();
  return JSON.stringify(buildPayload());
}
/* 导入：严格校验后写入当前槽并读档；文本来自用户自己备份的玉简 */
function importSave(text){
  if(!S || !text) return false;
  try{
    var o=JSON.parse(String(text));
    if(!o || typeof o!=='object' || !o.name || typeof o.realm!=='number'){
      log('这份玉简残缺不全，无法辨认，导入作罢。','bad'); return false;
    }
    storeSet(slotKey(clamp(Math.floor(safe(S.saveSlot,1)),1,3)), JSON.stringify(o));
    if(loadGame()){ log('玉简归位，前尘历历在目。','good'); renderHUD(); closeSheet(); return true; }
    log('玉简虽在，却与今身道途不合，导入作罢。','bad'); return false;
  }catch(e){ log('玉简文字无法解读：'+e.message,'bad'); return false; }
}
function loadGame(){
  var slot=(S&&S.saveSlot)||1;
  var raw=storeGet(slotKey(slot));
  /* v1.5 三槽迁移：老玩家的存档在旧主键下，首次读档时迁入 1 号槽 */
  if(!raw){
    var legacy=storeGet(SAVE_KEY);
    if(legacy){ storeSet(slotKey(1), legacy); raw=legacy; }
  }
  if(!raw) return false;
  try{
    var o=JSON.parse(raw);
    if(!o||typeof o!=='object') return false;
    S=o;
    S.name=String(S.name||'无名散修').slice(0,8);
    S.rootType=String(S.rootType||'五行灵根');
    S.root=String(S.root||'金');
    S.rootQ=clamp(Math.floor(safe(S.rootQ,0)),0,ROOT_Q.length-1);
    S.realm=clamp(Math.floor(safe(S.realm,0)),0,REALMS.length-1);
    S.stage=clamp(Math.floor(safe(S.stage,0)),0,realmOf(S.realm).count-1);
    S.exp=Math.max(0,safe(S.exp,0));
    S.life=Math.max(0,safe(S.life,0));
    S.lifeMax=Math.max(S.life,safe(S.lifeMax,0));
    S.stone=Math.max(0,Math.floor(safe(S.stone,0)));
    S.herb=Math.max(0,Math.floor(safe(S.herb,0)));
    S.mat=Math.max(0,Math.floor(safe(S.mat,0)));
    /* v1.3 升级点与道基：旧档（v1.2 及之前）没有这两个字段，补初始发放 5000 点。
       只在字段确实缺失时补，不覆盖玩家已消耗后的余额。 */
    if(typeof o.upgradePoints!=='number' || !isFinite(o.upgradePoints)) S.upgradePoints=5000;
    else S.upgradePoints=clamp(Math.floor(S.upgradePoints),0,999999);
    if(!S.foundation || typeof S.foundation!=='object') S.foundation={atk:0,def:0,hp:0,mp:0};
    else {
      S.foundation.atk=clamp(Math.floor(safe(S.foundation.atk,0)),0,20);
      S.foundation.def=clamp(Math.floor(safe(S.foundation.def,0)),0,20);
      S.foundation.hp =clamp(Math.floor(safe(S.foundation.hp,0)),0,20);
      S.foundation.mp =clamp(Math.floor(safe(S.foundation.mp,0)),0,20);
    }
    /* v1.4 大世界标记：旧档缺字段时补空，不影响任何既有数值 */
    if(!S.worldSeen || typeof S.worldSeen!=='object') S.worldSeen={};
    if(!S.worldTracked || typeof S.worldTracked!=='object' || !S.worldTracked.length) S.worldTracked=[];
    if(!S.worldNpcMet || typeof S.worldNpcMet!=='object') S.worldNpcMet={};
    /* v1.5.2 音效偏好：旧档缺字段给默认值 */
    S.soundMuted=!!S.soundMuted;
    S.soundVol=clamp(safe(S.soundVol,0.6),0,1);
    /* v1.6 全量施工字段兼容 */
    S.sectRep=(S.sectRep&&typeof S.sectRep==='object')?S.sectRep:{};
    S.titles=Array.isArray(S.titles)?S.titles.filter(function(t){return typeof t==='string';}):[];
    S.difficulty=(S.difficulty==='easy'||S.difficulty==='hard')?S.difficulty:'normal';
    S.tribFail=clamp(Math.floor(safe(S.tribFail,0)),0,20);
    S.npcFavor=(S.npcFavor&&typeof S.npcFavor==='object')?S.npcFavor:{};
    S.milestones=(S.milestones&&typeof S.milestones==='object')?S.milestones:{};
    S.bigFont=!!S.bigFont;
    /* v1.5 存档槽位与新手引导：旧档无槽位则归 1 号槽，引导视为已完成 */
    if(typeof S.saveSlot!=='number' || !isFinite(S.saveSlot)) S.saveSlot=1;
    else S.saveSlot=clamp(Math.floor(S.saveSlot),1,3);
    if(typeof S.guideStep!=='number' || !isFinite(S.guideStep)) S.guideStep=99;
    else S.guideStep=clamp(Math.floor(S.guideStep),1,4);
    S.bagMax=clamp(Math.floor(safe(S.bagMax,BAG_BASE)),BAG_BASE,200);
    /* ---------------- 时间轴 / 事件系统存档兼容 ----------------
       旧存档（v1-v5）没有这些字段，必须补齐，否则引擎读 undefined 会崩。
       yearAcc：累计流逝的年（浮点）。spendTime 累加，loseLife（折寿）不计。
       注意：不能从 lifeMax-life 反推 —— 那个式子 = 时间流逝 + 折寿，
       会把折寿误算成流逝的岁月，导致年份虚高、年度事件漏发。 */
    var hadYearAcc = (typeof o.yearAcc === 'number' && isFinite(o.yearAcc));
    S.yearAcc=Math.max(0,safe(S.yearAcc,0));
    S.year=Math.max(0,Math.floor(safe(S.year,0)));
    /* 仅当确实是旧档（根本没有 yearAcc 字段）时做一次性回填。
       折寿与时间流逝无法从旧档区分，故取保守估计：只按已消耗寿元的一半估算。
       注意不设置 S.year —— 保持 S.year=0，让回填点之后的事件仍能正常补发；
       若把 S.year 直接设为回填值，那些年份的事件会被永久跳过。 */
    if(!hadYearAcc){
      var legacySpent = Math.max(0, safe(S.lifeMax,0) - safe(S.life,0));
      S.yearAcc = legacySpent * 0.5;
      S.year = 0;
    }
    if(S.year > Math.floor(S.yearAcc + 1e-9)) S.year = Math.floor(S.yearAcc + 1e-9);
    S.evSeen=S.evSeen||{};
    for(ik in S.evSeen){ if(!S.evSeen[ik]) delete S.evSeen[ik]; }
    S.evLog=Array.isArray(S.evLog)?S.evLog.filter(function(e){return e&&e.n;}).slice(-120):[];
    /* ---------------- v1.2 事件系统新字段（兼容 v1.1 旧档） ---------------- */
    /* traits：永久特质名数组，只保留词表内且不重复的 */
    S.traits = Array.isArray(S.traits) ? (function(){
      var seen={}, out=[];
      for(var ti=0; ti<S.traits.length; ti++){
        var tn = String(S.traits[ti]);
        if(typeof traitDef === 'function' && traitDef(tn) && !seen[tn]){ seen[tn]=1; out.push(tn); }
      }
      return out.slice(0,24);
    })() : [];
    /* chains：事件链状态，只保留注册过的链 ID */
    S.chains = (S.chains && typeof S.chains==='object') ? S.chains : {};
    for(ik in S.chains){
      if(!(typeof EVENT_CHAINS!=='undefined' && EVENT_CHAINS[ik])){ delete S.chains[ik]; continue; }
      var ch = S.chains[ik];
      if(!ch || typeof ch!=='object'){ S.chains[ik]={stage:0,stageYear:0,choices:{}}; continue; }
      ch.stage = Math.max(0, Math.floor(safe(ch.stage,0)));
      ch.stageYear = Math.max(0, Math.floor(safe(ch.stageYear,0)));
      ch.choices = (ch.choices && typeof ch.choices==='object') ? ch.choices : {};
    }
    /* weather：当年天象，id 越界则清空（下次年初重掷） */
    if(S.weather && typeof S.weather==='object'){
      var wid = Math.floor(safe(S.weather.id,-1));
      if(!(wid>=0 && wid<WEATHERS.length)) S.weather=null;
      else { S.weather.year=Math.floor(safe(S.weather.year,0)); S.weather.name=WEATHERS[wid][0]; S.weather.desc=WEATHERS[wid][1]; }
    } else S.weather=null;
    /* pendingChoice：待决抉择的存档兼容 —— 只保留事件名与年份，
       事件本体不入存档（重启后若事件已结算过则直接丢弃该待决项）。 */
    if(S.pendingChoice && typeof S.pendingChoice==='object'){
      var pcv = S.pendingChoice;
      if(typeof pcv.ev==='string' || typeof pcv.ev==='number'){
        /* 极简形式：只记事件名，读档后从事件库反查 */
        S.pendingChoice = { name:String(pcv.ev), year:Math.floor(safe(pcv.year,0)), tier:Math.floor(safe(pcv.tier,1)) };
      } else {
        S.pendingChoice = null;
      }
    } else S.pendingChoice=null;
    /* choiceQueue：抉择队列的存档兼容 —— 事件本体不入存档（体积大且可反查），
       只保留「事件名 + 年份 + 层级」。读档后从事件库反查并重建队列；
       反查不到（事件已被改动/移除）的条目直接丢弃，绝不留下悬空引用。 */
    S.choiceQueue = [];
    {
      var src = Array.isArray(o.choiceQueue) ? o.choiceQueue : [];
      for(var cq=0; cq<src.length && S.choiceQueue.length<6; cq++){
        var it = src[cq];
        if(!it) continue;
        var nm = '';
        if(typeof it.n === 'string') nm = it.n;
        else if(typeof it.ev === 'string') nm = it.ev;
        else if(it.ev && it.ev[0]) nm = String(it.ev[0]);
        if(!nm) continue;
        var found = null;
        if(typeof EVENTS!=='undefined'){
          for(var ei=0; ei<EVENTS.length; ei++){
            if(EVENTS[ei] && String(EVENTS[ei][0])===nm){ found = EVENTS[ei]; break; }
          }
        }
        if(found && typeof eventHasChoice==='function' && eventHasChoice(found)){
          S.choiceQueue.push({ ev:found, year:Math.floor(safe(it.y!==undefined?it.y:it.year,0)), tier:Math.floor(safe(it.t!==undefined?it.t:it.tier,1)) });
        }
      }
      /* 兼容 v1.2 早期单槽位存档：pendingChoice.name 反查后并入队列 */
      if(!S.choiceQueue.length && o.pendingChoice && typeof o.pendingChoice==='object' && o.pendingChoice.name){
        var nm2 = String(o.pendingChoice.name), f2 = null;
        if(typeof EVENTS!=='undefined'){
          for(var ej=0; ej<EVENTS.length; ej++){
            if(EVENTS[ej] && String(EVENTS[ej][0])===nm2){ f2 = EVENTS[ej]; break; }
          }
        }
        if(f2 && typeof eventHasChoice==='function' && eventHasChoice(f2)){
          S.choiceQueue.push({ ev:f2, year:Math.floor(safe(o.pendingChoice.year,0)), tier:Math.floor(safe(o.pendingChoice.tier,1)) });
        }
      }
    }
    /* pendingChoice 已被 choiceQueue 取代，清空以免双份状态不一致 */
    S.pendingChoice = null;
    /* 道具：键为道具索引（字符串数字），非法键一律清除 */
    S.items=S.items||{};
    var ik;
    for(ik in ITEMS){ S.items[ik]=Math.max(0,Math.floor(safe(S.items[ik],0))); if(S.items[ik]===0) delete S.items[ik]; }
    for(ik in S.items){
      var nix = parseInt(ik,10);
      if(isNaN(nix) || !ITEMS[nix] || String(nix)!==String(ik)) delete S.items[ik];
    }
    /* 装备 */
    S.equip=Array.isArray(S.equip)?S.equip.filter(function(e){return e&&isFinite(e.uid)&&e.atk>=0&&e.def>=0;}):[];
    S.eqSeq=Math.max(1,Math.floor(safe(S.eqSeq,1)));
    S.worn=S.worn||{};
    for(ik in S.worn){ if(!S.worn[ik]||!isFinite(S.worn[ik].uid)) S.worn[ik]=null; }
    /* 功法（须在 maxHp 之前清洗，artBonus 会遍历此数组） */
    S.arts=Array.isArray(S.arts)?S.arts.filter(function(a){return a&&ARTS[a.id];}).map(function(a){
      return {id:a.id, lv:clamp(Math.floor(safe(a.lv,1)),1,5)};
    }):[];
    S.insight=Math.max(0,safe(S.insight,0));
    /* 灵兽（同样须在 maxHp 之前清洗） */
    S.pets=Array.isArray(S.pets)?S.pets.filter(function(p){return p&&p.n;}):[];
    /* 气血 / 灵力（依赖已清洗的功法加成） */
    S.hp=clamp(safe(S.hp,maxHp()),0,maxHp());
    S.mp=clamp(safe(S.mp,maxMp()),0,maxMp());
    /* 机缘卡 */
    S.cards=S.cards||{};
    for(ik in S.cards) S.cards[ik]=Math.max(0,Math.floor(safe(S.cards[ik],0)));
    /* 宗门 */
    S.sect=S.sect||{rank:0,contrib:0,quests:{}};
    S.sect.rank=clamp(Math.floor(safe(S.sect.rank,0)),0,SECT_RANKS.length-1);
    S.sect.contrib=Math.max(0,Math.floor(safe(S.sect.contrib,0)));
    S.sect.quests=S.sect.quests||{};
    /* 洞府 / 心魔 */
    S.cave=clamp(Math.floor(safe(S.cave,-1)),-1,CAVES.length-1);
    S.demon=clamp(safe(S.demon,0),0,200);
    S.demonWar=!!S.demonWar;
    S.achv=Array.isArray(S.achv)?S.achv.filter(function(a){return isFinite(a);}):[];
    S.daily=S.daily||{last:'',streak:0};
    S.daily.streak=Math.max(0,Math.floor(safe(S.daily.streak,0)));
    /* 永久属性百分比允许负值（年度事件的惩罚项），下限 -80，与 engine3.js 结算范围一致 */
    S.atkPct=clamp(safe(S.atkPct,0),-80,300);
    S.defPct=clamp(safe(S.defPct,0),-80,300);
    S.hpPct=clamp(safe(S.hpPct,0),-80,300);
    S.tribBonus=clamp(Math.floor(safe(S.tribBonus,0)),0,3);
    S.cultBoost=clamp(safe(S.cultBoost,0),0,500);
    S.breakBonus=clamp(safe(S.breakBonus,0),0,0.5);
    S.caveToken=Math.max(0,Math.floor(safe(S.caveToken,0)));
    S.zoneToken=Math.max(0,Math.floor(safe(S.zoneToken,0)));
    S.treasureCharm=Math.max(0,Math.floor(safe(S.treasureCharm,0)));
    S.fleeCharm=Math.max(0,Math.floor(safe(S.fleeCharm,0)));
    S.ascendCharm=Math.max(0,Math.floor(safe(S.ascendCharm,0)));
    /* ---------------- v1.8 新字段兼容 ----------------
       v1.8 引入了 21 个新字段，但 loadGame() 此前完全没有为它们兜底。
       后果：v1.6/v1.7 老档读档后，
         · musicMuted/ambMuted 为 undefined → 背景乐与环境音**永久静音**
           （开关逻辑 undefined→true 翻转后再也关不掉）
         · 轮回面板 / 结局收集 / 任务日志 / 书信 / 悬赏榜 / 法宝栏 / 秘境层数全空
         · reincTalents 缺失时 reincOwn 内的 indexOf 有崩溃风险
       这里逐字段补齐，缺什么给什么，绝不覆盖玩家已有数据。 */
    S.ver=Math.floor(safe(S.ver,2));
    S.evToasts=Array.isArray(S.evToasts)?S.evToasts.filter(function(t){return typeof t==='string';}).slice(0,20):[];
    S.treasures=Array.isArray(S.treasures)?S.treasures.filter(function(t){return t&&t.id;}).slice(0,64):[];
    S.treasureEquipped=String(S.treasureEquipped||'');
    S.treasureUsedYear=Math.floor(safe(S.treasureUsedYear,-1));
    S.zoneFloor=(S.zoneFloor&&typeof S.zoneFloor==='object'&&!Array.isArray(S.zoneFloor))?S.zoneFloor:{};
    for(ik in S.zoneFloor){ S.zoneFloor[ik]=clamp(Math.floor(safe(S.zoneFloor[ik],0)),0,8); }
    S.taskLog=Array.isArray(S.taskLog)?S.taskLog.filter(function(t){return t&&t.n;}).slice(0,120):[];
    S.taskDeadlines=(S.taskDeadlines&&typeof S.taskDeadlines==='object')?S.taskDeadlines:{};
    for(ik in S.taskDeadlines){ S.taskDeadlines[ik]=Math.floor(safe(S.taskDeadlines[ik],0)); }
    S.taskNames=(S.taskNames&&typeof S.taskNames==='object')?S.taskNames:{};
    for(ik in S.taskNames){ S.taskNames[ik]=String(S.taskNames[ik]).slice(0,40); }
    S.letters=Array.isArray(S.letters)?S.letters.filter(function(l){return l&&l.t;}).slice(0,30):[];
    S.letterYear=Math.floor(safe(S.letterYear,-1));
    S.letterCount=Math.max(0,Math.floor(safe(S.letterCount,0)));
    S.bountyYear=Math.floor(safe(S.bountyYear,0));
    S.bounties=Array.isArray(S.bounties)?S.bounties.filter(function(b){return b&&b.n;}).slice(0,8):[];
    for(ik=0;ik<S.bounties.length;ik++) S.bounties[ik].done=!!S.bounties[ik].done;
    /* 音频偏好必须显式转布尔：undefined 会被 engine5 当作「未静音」，
       而开关逻辑 `S.musicMuted=!S.musicMuted` 会把 undefined 翻成 true，
       导致老档玩家「音乐永远关不掉」。 */
    S.musicMuted=!!S.musicMuted;
    S.ambMuted=!!S.ambMuted;
    S.reincCount=Math.max(0,Math.floor(safe(S.reincCount,0)));
    S.reincPoints=Math.max(0,Math.floor(safe(S.reincPoints,0)));
    S.reincTalents=Array.isArray(S.reincTalents)?S.reincTalents.filter(function(t){return typeof t==='string';}):[];
    S.seenEndings=(S.seenEndings&&typeof S.seenEndings==='object')?S.seenEndings:{};
    S.density=(['auto','compact','wide','cinema'].indexOf(S.density)>=0)?S.density:'auto';
    S.endingKey=String(S.endingKey||'');
    S.expBonus=clamp(Math.floor(safe(S.expBonus,0)),-100,500);
    S.guardStack=clamp(Math.floor(safe(S.guardStack,0)),0,99);
    /* ---------------- v1.9.1 补登记 newState 遗漏字段 ----------------
       这些字段引擎里「有写有读」，但 newState() 从未定义、loadGame 也未兜底，
       老档读档后为 undefined（当前各处有 ||0 保护，暂不崩，但属规范缺陷）。 */
    S.moveCharm=Math.max(0,Math.floor(safe(S.moveCharm,0)));
    S.breakSeal=Math.max(0,Math.floor(safe(S.breakSeal,0)));
    S.weatherLogYear=Math.floor(safe(S.weatherLogYear,-1));
    S.pedRoll=Math.floor(safe(S.pedRoll,0));
    S.lastTreasure=String(S.lastTreasure||'');
    S.pity10=Math.max(0,Math.floor(safe(S.pity10,0)));
    S.pity50=Math.max(0,Math.floor(safe(S.pity50,0)));
    S.demonWar=!!S.demonWar;
    /* v1.9.1：法宝限时增益存档兜底 */
    S.treasureBuff=(S.treasureBuff&&typeof S.treasureBuff==='object')?S.treasureBuff:{atkPct:0,expPct:0,guard:0,untilYear:0};
    S.treasureBuff.atkPct=clamp(Math.floor(safe(S.treasureBuff.atkPct,0)),-500,1000);
    S.treasureBuff.expPct=clamp(Math.floor(safe(S.treasureBuff.expPct,0)),-200,1000);
    S.treasureBuff.guard=clamp(Math.floor(safe(S.treasureBuff.guard,0)),0,20);
    S.treasureBuff.untilYear=Math.floor(safe(S.treasureBuff.untilYear,0));
    /* v1.9.1 审计修复 #4：悬赏按秘境累计击杀 —— 老档补一个空表 */
    if(!S.stats || typeof S.stats!=='object') S.stats={};
    S.stats.zoneKills=(S.stats.zoneKills&&typeof S.stats.zoneKills==='object')?S.stats.zoneKills:{};
    /* v1.9.1 审计修复 #22：累计灵石口径修正 ——
       此前「消耗」也被计入 stats.stones（累计获得），导致成就难度被系统性拉低。
       现在 stats.stones 只记净获得，消耗单独记在 stats.stonesSpent。 */
    S.stats.stones=Math.max(0,Math.floor(safe(S.stats.stones,0)));
    S.stats.stonesSpent=Math.max(0,Math.floor(safe(S.stats.stonesSpent,0)));
    S.log=Array.isArray(S.log)?S.log.slice(-50).filter(function(m){
      return m && typeof m==='object' && typeof m.t==='string';
    }).map(function(m){
      /* c 限定在已知类别内，避免脏档注入任意 class；t 截断防超长撑破布局 */
      var c = (typeof m.c==='string' && LOG_TAGS[m.c]) ? m.c : 'sys';
      return {t:String(m.t).slice(0,4000), c:c};
    }):[];
    S.stats=S.stats||{kills:0,trib:0,expRuns:0,stones:0,cards:0,arts:0,demon:0,years:0,events:0};
    /* stk 列表必须与 newState 的 stats 字段一致，否则读档后出现 undefined 字段 */
    if(!isFinite(S.stats.brews)) S.stats.brews=0;
    var stk=['kills','trib','expRuns','stones','cards','arts','demon','years','events','brews'];
    for(ik=0;ik<stk.length;ik++) S.stats[stk[ik]]=Math.max(0,Math.floor(safe(S.stats[stk[ik]],0)));
    S.cultivating=false; S.adv=null;
    S.dead=!!S.dead; S.win=!!S.win; S.reason=String(S.reason||'');
    /* v1.9.1 审计修复 #16 配套：读档后必须重建日志 DOM。
       renderLog() 改为「指纹序列对齐」的增量渲染后，
       读档（整表替换 S.log）会被自动识别并重建 ——
       但为稳妥起见仍显式清空指纹序列，强制走一次全量重建。 */
    if(typeof LOG_SIGS !== 'undefined'){ LOG_SIGS = []; }
    if(typeof renderLog === 'function'){ try{ renderLog(); }catch(e){} }
    while(bagCount()>bagMax()){
      var removed=false, pk=Object.keys(S.items);
      for(ik=0;ik<pk.length;ik++){ if(S.items[pk[ik]]>0){ S.items[pk[ik]]--; removed=true; break; } }
      if(!removed){ if(S.equip.length){ S.equip.pop(); removed=true; } }
      if(!removed) break;
    }
    return true;
  }catch(e){
    /* v1.5 坏档自救：解析或清洗失败时，先试会话内的上一份好档 */
    if(lastGoodSave){
      try{
        var o2=JSON.parse(lastGoodSave);
        var keepSlot=(S&&S.saveSlot)||1;
        lastGoodSave=null;               /* 只回滚一次，防止递归死循环 */
        S=o2; S.saveSlot=keepSlot;
        log('当前玉简受损，已自动回退到上一份完好的记录。','bad');
        return loadGame();
      }catch(e2){}
    }
    S=null; return false;
  }
}
function resetGame(){ storeDel(slotKey(1)); storeDel(slotKey(2)); storeDel(slotKey(3)); storeDel(SAVE_KEY); location.reload(); }
