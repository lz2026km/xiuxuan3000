/* ================================================================
   修仙模拟器 · v1.8 UI 层
   ------------------------------------------------------------
   承接 v1.8 的「补充未实施内容」界面：
     1. 套装面板（装备页新增「套装」页签）
     2. 法宝面板（独立分类 · 祭出/收纳 · 技能说明）
     3. 秘境分层（历练面板新增「深探一层」）
     4. 轮回面板（转世点数 · 永久天赋）
     5. 任务日志页（完成/失败/放弃 时间轴）
     6. 书信页（NPC 来信）
     7. 悬赏榜
     8. 音景面板（背景乐 / 环境音 / 界面密度）
     9. 结局页改版（8 种结局 + 纹章 + 转世按钮）
    10. 粒子层 / 远山层 / 3D 舆图浮尘（运行时注入）
   ================================================================ */

/* ---------------- 粒子层 & 远山层运行时注入 ---------------- */
function v18Ambient(){
  var dl=document.getElementById('dustLayer');
  if(dl && !dl.dataset.seeded){
    dl.dataset.seeded='1';
    var n=34, i;
    for(i=0;i<n;i++){
      var s=document.createElement('i');
      var sz=2+Math.random()*4;
      s.style.width=sz+'px'; s.style.height=sz+'px';
      s.style.left=(Math.random()*100)+'%';
      s.style.top=(20+Math.random()*80)+'%';
      s.style.animationDuration=(9+Math.random()*16)+'s';
      s.style.animationDelay=(-Math.random()*18)+'s';
      s.style.opacity=(0.25+Math.random()*0.6).toFixed(2);
      dl.appendChild(s);
    }
  }
}

/* ---------------- 3D 舞台浮尘 ---------------- */
function v18StageMotes(){
  var st=document.getElementById('w3dStage');
  if(!st || st.dataset.motes) return;
  st.dataset.motes='1';
  /* 雾霭层 */
  if(!st.querySelector('.w3d-fog')){
    var fog=document.createElement('div');
    fog.className='w3d-fog';
    st.appendChild(fog);
  }
  /* 浮尘 */
  var i;
  for(i=0;i<14;i++){
    var m=document.createElement('div');
    m.className='w3d-mote';
    var sz=2+Math.random()*4;
    m.style.width=sz+'px'; m.style.height=sz+'px';
    m.style.left=(6+Math.random()*88)+'%';
    m.style.top=(30+Math.random()*62)+'%';
    m.style.animationDuration=(7+Math.random()*12)+'s';
    m.style.animationDelay=(-Math.random()*14)+'s';
    st.appendChild(m);
  }
}

/* ================================================================
   1 · 套装面板
   ================================================================ */
function setBadgeHtml(setId, tier){
  var st=null, i;
  for(i=0;i<EQ_SETS.length;i++) if(EQ_SETS[i].id===setId) st=EQ_SETS[i];
  if(!st) return '';
  var pips='';
  var need = tier>=3 ? (st.tier3?st.tier3.length:3) : (st.tier2?st.tier2.length:1);
  var maxT = tier>=3 ? 3 : (st.tier2 ? 2 : 1);
  for(i=0;i<maxT;i++) pips+='<i class="'+(i<tier?'on':'')+'"></i>';
  return '<span class="set-badge'+(tier>=3?' on':'')+'" title="'+esc(st.desc)+' · '+esc(st.line)+'">'
    + '<span class="sb-n">'+esc(st.name)+'</span>'
    + '<span class="set-pips">'+pips+'</span>'
    + '<span>'+(tier>=3?'全套':(tier===2?'二档':'一档'))+'</span></span>';
}
function setSheetHtml(){
  var h='<div class="note">套装由同源灵器构成，穿戴集齐<b>二档组合</b>或<b>全套</b>时激活对应增益。当前已激活 <b>'+eqSetState().length+'</b> 套。</div>';
  var worn=wornEq(), baseNames={}, i, j;
  /* 与 eqSetState 保持一致：键=基底索引，值=装备名 */
  for(i=0;i<worn.length;i++){ if(worn[i]) baseNames[worn[i].base]=ITEMS[worn[i].base][0]; }
  function has(name){ return baseNames[ITEM_INDEX[name]]===name; }
  var cards=[];
  for(i=0;i<EQ_SETS.length;i++){
    var st=EQ_SETS[i];
    /* 计算该套装当前档位 */
    var tier=0, got=[];
    for(j=0;j<st.items.length;j++) if(has(st.items[j])){ tier=Math.max(tier,1); got.push(st.items[j]); }
    if(st.tier2 && st.tier2.length){
      var g2=0, k2=[];
      for(j=0;j<st.tier2.length;j++) if(has(st.tier2[j])){ g2++; k2.push(st.tier2[j]); }
      if(g2>=st.tier2.length && tier<2){ tier=2; }
    }
    if(st.tier3 && st.tier3.length){
      var g3=0;
      for(j=0;j<st.tier3.length;j++) if(has(st.tier3[j])) g3++;
      if(g3>=st.tier3.length) tier=3;
    }
    var bonusTxt='未激活';
    if(tier>=3 && st.b3){
      bonusTxt=Object.keys(st.b3).map(function(k){ return bonusKeyName(k)+' +'+st.b3[k]; }).join('　');
    } else if(tier===2 && st.b2){
      bonusTxt=Object.keys(st.b2).map(function(k){ return bonusKeyName(k)+' +'+st.b2[k]; }).join('　');
    } else if(tier===1){
      bonusTxt='集齐二档组合 / 全套可激活额外增益';
    }
    /* 各档需求件（带已集齐打勾） */
    function markRow(list){
      var out='', k;
      for(k=0;k<list.length;k++) out+=(has(list[k])?'<s class="got">✓</s>':'')+esc(list[k])+(k<list.length-1?'、':'');
      return out;
    }
    var req='';
    req+='<div class="wt-t-row"><b>一档</b>'+markRow(st.items)+'</div>';
    if(st.tier2 && st.tier2.length) req+='<div class="wt-t-row"><b>二档</b>'+markRow(st.tier2)+'</div>';
    if(st.tier3 && st.tier3.length) req+='<div class="wt-t-row"><b>全套</b>'+markRow(st.tier3)+'</div>';
    var cls='card hoverable'+(tier>=3?' rar-bg rar-4 rar-glow':'');
    cards.push('<div class="'+cls+'" style="'+(tier>0?'':'opacity:.55')+'">'
      + '<div class="t"><span>'+esc(st.name)+'</span>'+setBadgeHtml(st.id,tier)+'</div>'
      + '<div class="d">'+esc(st.desc)+'　<i style="color:var(--gold);font-style:normal">'+esc(st.line)+'</i></div>'
      + '<div class="m" style="color:var(--gold)">当前增益：'+esc(bonusTxt)+'</div>'
      + '<div class="d" style="font-size:14px;margin-top:6px">'+req+'</div>'
      + '</div>');
  }
  h += splitIntoCols(cards, 2);
  return h;
}
function bonusKeyName(k){
  return ({atk:'攻击',def:'防御',hp:'气血',mind:'神魂',speed:'身法',drain:'吸灵',demon:'心魔抗性'})[k]||k;
}

/* ================================================================
   2 · 法宝面板
   ================================================================ */
function treasureSheetHtml(){
  var h='<div class="note">法宝独立于装备之外，自带一个主动技能。<b>祭出</b>后于历练中自动发动（每年一次），技能灵光需一年方能回复。</div>';
  var own=treasuresOwned();
  h += '<div class="counter-grid">'
    + '<div class="counter"><div class="cl">🔮 已得法宝</div><div class="cv">'+own.length+'</div></div>'
    + '<div class="counter"><div class="cl">⚡ 已祭出</div><div class="cv">'+(S.treasureEquipped?'1':'0')+'</div></div>'
    + '<div class="counter"><div class="cl">🕐 灵光回复</div><div class="cv">'+(treasureCdLeft()||'—')+'</div></div></div>';
  h += '<div class="sec-title">🔮 法宝谱</div>';
  var cards=[], i;
  for(i=0;i<TREASURES.length;i++){
    var td=TREASURES[i], o=treasureOwned(td.id);
    var cls='card hoverable'+(o?' rar-bg rar-4 rar-glow':'');
    var style=o?'':' style="opacity:.55"';
    var eff=[];
    for(var k in td.effect){
      var v=td.effect[k];
      if(k==='demon') eff.push('心魔 '+(v>0?'+':'')+v);
      else if(k==='expPct') eff.push('修为 +'+v+'%');
      else if(k==='atkPct') eff.push('攻击 +'+v+'%');
      else if(k==='hpPct') eff.push('气血 +'+v+'%');
      else if(k==='trib') eff.push('渡劫成功率 +15%');
      else if(k==='guard') eff.push('护体灵光 +1');
      else if(k==='expAll') eff.push('修为填满');
    }
    cards.push('<div class="'+cls+'"'+style+'>'
      + '<div class="t"><span>'+td.icon+' '+esc(td.name)+'</span>'
      + '<span class="tag" style="color:'+(o?'#b197fc':'#7b9ab4')+'">'+(o?'已拥有':'未寻得')+'</span></div>'
      + '<div class="d">'+esc(td.desc)+'</div>'
      + '<div class="trap-slot"><span class="ts-ico">'+td.icon+'</span><div>'
      + '<div class="ts-n">'+esc(td.skill)+'（冷却 '+td.cd+' 年）</div>'
      + '<div class="ts-d">'+esc(eff.join('　'))+'</div></div></div>'
      + '<div class="acts">');
    if(o){
      cards.push('<button class="mini'+(S.treasureEquipped===td.id?'':' ghost')+'" data-act="treasure-equip" data-id="'+td.id+'">'
        + (S.treasureEquipped===td.id?'收 起':'祭 出')+'</button>'
        + '<button class="mini ghost" data-act="treasure-fire" data-id="'+td.id+'"'
        + ((S.treasureEquipped!==td.id||treasureCdLeft()>0)?' disabled':'')+'>立 刻 发 动</button>');
    } else {
      cards.push('<button class="mini ghost" disabled title="需于秘境首领处寻得">未 寻 得</button>');
    }
    cards.push('</div></div>');
  }
  /* 2K 大屏分两列 */
  h += splitIntoCols(cards, 2);
  return h;
}
/* 把卡片数组按份数分栏（2K 大屏生效），返回 .sheet-cols HTML */
function splitIntoCols(cards, cols){
  if(!window.matchMedia || !window.matchMedia('(min-width:2560px)').matches) return cards.join('');
  var per=Math.ceil(cards.length/cols), out='<div class="sheet-cols">', i;
  for(i=0;i<cols;i++){
    var from=i*per, to=Math.min(cards.length,from+per);
    if(from>=to) break;
    out += '<div>'+cards.slice(from,to).join('')+'</div>';
  }
  out += '</div>';
  return out;
}

/* ================================================================
   3 · 轮回面板
   ================================================================ */
function reincSheetHtml(){
  var seen=S.seenEndings||{};
  var h='<div class="note">身殒或飞升之后，可<b>转世重修</b>。转世会清空本世绝大多数进度，但保留称号、成就、里程碑与已见结局，并获得<b>转世点数</b>。转世点数可换取永久天赋，贯穿每一世。</div>';
  h += '<div class="counter-grid">'
    + '<div class="counter"><div class="cl">🔄 世次</div><div class="cv">'+(safe(S.reincCount,0)+1)+'</div></div>'
    + '<div class="counter"><div class="cl">✨ 转世点数</div><div class="cv">'+safe(S.reincPoints,0)+'</div></div>'
    + '<div class="counter"><div class="cl">🎯 已见结局</div><div class="cv">'+Object.keys(seen).length+' / '+ENDINGS.length+'</div></div></div>';
  h += '<div class="sec-title">🎁 永久天赋</div>';
  var ts=reincarnateTalents();
  for(var i=0;i<ts.length;i++){
    var t=ts[i], own=reincOwn(t.id);
    h += '<div class="reinc-row"><div class="rr-l">'+esc(t.name)
      + '<div style="font-size:13.5px;color:var(--muted);font-weight:400;line-height:1.6">'+esc(t.desc)+'</div></div>'
      + '<div class="rr-v">'+t.cost+' 点</div>'
      + '<button class="mini'+(own?'':' buy')+'" data-act="reinc-buy" data-id="'+t.id+'"'+(own||safe(S.reincPoints,0)<t.cost?' disabled':'')+'>'
      + (own?'已 刻 入':'兑 换')+'</button></div>';
  }
  h += '<div class="sec-title">📜 已见结局</div>';
  for(var j=0;j<ENDINGS.length;j++){
    var e=ENDINGS[j], got=seen[e.key];
    h += '<div class="log-item'+(got?'':' locked')+'"'+(got?'':' style="opacity:.5"')+'>'
      + '<div class="li-time">'+e.tier+' · '+(got?'已见证':'未见证')+'</div>'
      + '<div class="li-name">'+(got?e.emblem+' '+esc(e.title):'? ? ?')+'</div>'
      + '<div class="li-desc">'+esc(got?e.desc:'此结局尚未开启。')+'</div></div>';
  }
  return h;
}

/* ================================================================
   4 · 任务日志
   ================================================================ */
function taskLogSheetHtml(){
  var logs=S.taskLog||[];
  var h='<div class="note">任务日志记录你每一桩委托的结局：<b>完成</b>、<b>失期</b>与<b>放弃</b>。放弃正在追踪的任务需在任务页操作。</div>';
  h += '<div class="sec-title">📜 任务日志（'+logs.length+'）</div>';
  if(!logs.length){ h+='<div class="empty">尚无记录。去大世界接一桩委托吧。</div>'; return h; }
  h += '<div class="log-timeline">';
  for(var i=0;i<Math.min(logs.length,80);i++){
    var l=logs[i];
    var cls='log-item'+(l.result==='fail'?' fail':(l.result==='abandon'?' abandon':''));
    var badge=l.result==='fail'?'失期':(l.result==='abandon'?'放弃':'完成');
    var bcolor=l.result==='fail'?'#ffa8a8':(l.result==='abandon'?'#9dc0da':'#ffe9a8');
    h += '<div class="'+cls+'"><div class="li-time">第 '+l.year+' 年 · <span style="color:'+bcolor+'">'+badge+'</span></div>'
      + '<div class="li-name">'+esc(l.name)+'</div>'
      + '<div class="li-desc">'+esc(l.desc)+'</div></div>';
  }
  h += '</div>';
  return h;
}

/* ================================================================
   5 · 书信
   ================================================================ */
function letterSheetHtml(){
  var ls=S.letters||[];
  var unread=0, i;
  for(i=0;i<ls.length;i++) if(!ls[i].read) unread++;
  var h='<div class="note">五域之中，总有人想对你说些什么。信件每年至多两封，读后即得随信之物。</div>';
  h += '<div class="counter-grid"><div class="counter"><div class="cl">✉️ 来信</div><div class="cv">'+ls.length+'</div></div>'
    + '<div class="counter"><div class="cl">🔔 未读</div><div class="cv">'+unread+'</div></div>'
    + '<div class="counter"><div class="cl">📅 今年</div><div class="cv">'+safe(S.letterCount,0)+' / 2</div></div></div>';
  h += '<div class="sec-title">✉️ 信匣</div>';
  if(!ls.length){ h+='<div class="empty">信匣空空。或许该去多走几处山门。</div>'; return h; }
  for(i=0;i<ls.length;i++){
    var l=ls[i];
    var rw=l.reward?Object.keys(l.reward).map(function(k){
      if(k==='stone') return '灵石 '+l.reward.stone;
      if(k==='herb') return '药材 '+l.reward.herb;
      if(k==='item') return (l.reward.item||'')+' ×'+(l.reward.n||1);
      return k;
    }).join('　'):'';
    h += '<div class="letter'+(l.read?'':' unread')+'">'
      + '<div class="lt-head"><span class="lt-from">'+esc(l.from)+' · '+esc(l.title)+'</span>'
      + '<span class="lt-time">第 '+l.year+' 年</span></div>'
      + '<div class="lt-body">'+esc(l.body)+'</div>'
      + (rw? '<div class="lt-body" style="font-size:14px;color:var(--gold);margin-top:6px">随信之物：'+esc(rw)+'</div>':'')
      + '<div class="acts" style="margin-top:9px">'
      + (l.read? '<button class="mini ghost" disabled>已 读</button>'
                : '<button class="mini buy" data-act="letter-read" data-i="'+i+'">拆 开</button>')
      + '</div></div>';
  }
  return h;
}

/* ================================================================
   6 · 悬赏榜
   ================================================================ */
function bountySheetHtml(){
  var bs=bountyRoll();
  var h='<div class="note">悬赏榜每年换一批。接下悬赏需先垫付三成酬金作为押金，往指定秘境斩妖达标后一并归还并另付酬劳。</div>';
  h += '<div class="sec-title">🏆 悬赏榜（'+S.year+' 年）</div>';
  if(!bs.length){ h+='<div class="empty">榜上空空，悬赏方尚未张贴。</div>'; return h; }
  for(var i=0;i<bs.length;i++){
    var b=bs[i];
    var prog = (typeof bountyProgress==='function') ? bountyProgress(b) : 0;
    var need = b.needKills||1;
    var btn;
    if(b.done){ btn='<button class="mini" data-act="bounty-claim" data-i="'+i+'" disabled>已 结</button>'; }
    else if(b.taken){
      var ok = prog>=need;
      btn='<button class="mini'+(ok?' buy':'')+'" data-act="bounty-claim" data-i="'+i+'">'
         + (ok?'结 算':'待 办')+'</button>';
    } else {
      btn='<button class="mini buy" data-act="bounty-claim" data-i="'+i+'">接 下</button>';
    }
    var progHtml = b.taken && !b.done
      ? '<div class="bi-d" style="color:var(--cyan)">进度 '+prog+'/'+need+' · 往 '+esc(zoneName(b.zone))+' 斩妖</div>'
      : '<div class="bi-d">'+esc(b.d)+'</div>';
    h += '<div class="bounty-item"><div class="bi-ico">🏆</div><div class="bi-main">'
      + '<div class="bi-n">'+esc(b.n)+'</div>'
      + progHtml + '</div>'
      + '<div style="text-align:right"><div class="bi-r">💎'+fmt(b.stone)+'</div>'
      + '<div class="bi-r" style="color:var(--violet);font-size:13px">贡献 '+b.contrib+'</div></div>'
      + btn + '</div>';
  }
  return h;
}

/* ================================================================
   7 · 音景面板（背景乐 / 环境音 / 界面密度 / 大字号）
   ================================================================ */
function soundSheetHtmlV18(){
  var h=soundSheetHtml();
  h += '<div class="sec-title">🎵 音景</div>';
  h += '<div class="env-row"><div class="er-n">🎼 背景乐<div class="er-d">五音宫调 · 古琴式循环合成</div></div>'
     + '<button class="mini'+(musicPrefOn()?' buy':' ghost')+'" data-act="toggle-music">'+(musicPrefOn()?'已 开':'已 关')+'</button></div>';
  h += '<div class="env-row"><div class="er-n">🌌 环境音<div class="er-d">低频垫音 · 模拟洞府静谧</div></div>'
     + '<button class="mini'+(ambPrefOn()?' buy':' ghost')+'" data-act="toggle-amb">'+(ambPrefOn()?'已 开':'已 关')+'</button></div>';
  h += '<div class="sec-title">🖥️ 显示</div>';
  var dens=S.density||'auto';
  h += '<div class="env-row"><div class="er-n">📐 界面密度<div class="er-d">紧凑 / 标准 / 影院 — 影院模式在 2K 屏上铺开三栏</div></div>'
     + '<div style="display:flex;gap:5px">'
     + '<button class="mini'+(dens==='auto'?'':' ghost')+'" data-act="set-density" data-d="auto">自动</button>'
     + '<button class="mini'+(dens==='compact'?'':' ghost')+'" data-act="set-density" data-d="compact">紧凑</button>'
     + '<button class="mini'+(dens==='wide'?'':' ghost')+'" data-act="set-density" data-d="wide">宽屏</button>'
     + '<button class="mini'+(dens==='cinema'?'':' ghost')+'" data-act="set-density" data-d="cinema">影院</button>'
     + '</div></div>';
  h += '<div class="env-row"><div class="er-n">🔠 字号<div class="er-d">全局放大一档，方便远观</div></div>'
     + '<button class="mini'+(S.bigFont?'':' ghost')+'" data-act="toggle-font">'+(S.bigFont?'已 放 大':'标 准')+'</button></div>';
  return h;
}

/* ================================================================
   8 · 结局页改版（8 种结局 + 纹章 + 转世）
   ================================================================ */
function showEndV18(win){
  var key = (typeof resolveEnding==='function') ? resolveEnding() : (win?'ascend':'perish');
  var e = endingByKey(key) || ENDINGS[0];
  S.endingKey=key;
  if(!S.seenEndings) S.seenEndings={};
  S.seenEndings[key]=true;
  var h='';
  h += '<div class="end-emblem">'+e.emblem+'</div>';
  h += '<h1>'+esc(e.title)+'</h1>';
  h += '<p style="color:var(--gold)">'+esc(S.name)+'　·　'+esc(e.desc)+'</p>';
  h += '<div class="divider"></div>';
  h += '<div class="kv"><span>终局</span><span>'+esc(e.tier)+' · '+esc(e.key)+'</span></div>';
  h += '<div class="kv"><span>止步境界</span><span>'+esc(stageName())+'</span></div>';
  h += '<div class="kv"><span>寿元</span><span>'+fmt(S.life)+' 年</span></div>';
  h += '<div class="kv"><span>斩妖</span><span>'+fmt(S.stats.kills)+' 头</span></div>';
  h += '<div class="kv"><span>历经天劫</span><span>'+S.stats.trib+' 次</span></div>';
  h += '<div class="kv"><span>历练</span><span>'+S.stats.expRuns+' 次</span></div>';
  h += '<div class="kv"><span>机缘卡</span><span>'+S.stats.cards+' 张</span></div>';
  h += '<div class="kv"><span>宗门位面</span><span>'+esc(sectRank().n)+'</span></div>';
  h += '<div class="kv"><span>累计灵石</span><span>'+fmt(S.stats.stones)+'</span></div>';
  h += '<div class="kv"><span>世次</span><span>第 '+(safe(S.reincCount,0)+1)+' 世</span></div>';
  /* 教学建议 */
  var advice = endingAdvice(key);
  if(advice) h += '<p class="note">💡 '+esc(advice)+'</p>';
  /* 已见结局收集进度 */
  var seen=Object.keys(S.seenEndings||{}).length;
  h += '<p style="font-size:14px;color:var(--muted)">已见证结局 '+seen+' / '+ENDINGS.length+' 种</p>';
  h += '<div class="acts" style="margin-top:14px;flex-direction:column">';
  h += '<button class="btn hero" data-act="reincarnate">🔄 转 世 重 修</button>';
  h += '<button class="btn ghost" data-act="restart">重 开 一 生</button>';
  h += '</div>';
  var eb=document.getElementById('endBox');
  if(eb) eb.innerHTML=h;
  var eo=document.getElementById('endOverlay');
  if(eo) eo.classList.add('show');
  /* 飞升特效：虹光 */
  if(key==='ascend'||key==='ascend_immortal'||key==='ascend_demon'){
    document.body.classList.add('ascend-fx');
    setTimeout(function(){ document.body.classList.remove('ascend-fx'); },2500);
  }
}
function endingAdvice(key){
  if(key==='ascend') return '你已登仙籍。若想看看别样的收场，可转世重修——每一世都有不同的终局。';
  if(key==='ascend_demon') return '魔道飞升，仙界亦收此道。心魔越高，这条路越近——下一世不妨以静心丹与破妄丹多备几分。';
  if(key==='ascend_immortal') return '千劫之后仍不飞升、不坐化——这是无极真仙。下一世可尝试更深的秘境与更多的天劫。';
  if(key==='sit') return '寿元终有时。下一世尽早服续命丹、少接折寿之事，或去宗门兑换延寿之物。';
  if(key==='demon') return '心魔反噬。下一世常备静心丹与破妄丹，心魔过半就停手修行，莫再冲关。';
  if(key==='seclusion') return '你入了那处秘境便再无音讯。下一世多备秘境令与遁光符，留一条退路。';
  if(key==='reincarnate') return '前尘尽散，宿慧未消。转世点数可在轮回面板换成永久天赋。';
  return '力有不逮。下一世先去炼丹房炼几炉丹药武装自己，历练时善用「撤 离」保命。';
}

/* ================================================================
   9 · 秘境分层按钮（注入历练面板）
   ================================================================ */
function zoneFloorBar(zid){
  var z=zoneById(zid); if(!z) return '';
  var f=zoneFloor(zid);
  var h='<div class="sec-title">🕳️ 秘境深探</div>';
  h += '<div class="card"><div class="t"><span>'+esc(z.name)+'</span>'
     + '<span class="floor-badge'+(f>=3?' deep':'')+'">第 '+f+' 层</span></div>'
     + '<div class="d">每深探一层，收益提升 <b style="color:var(--gold)">'+Math.round(floorMul(zid)*100)+'%</b>（每层 +42%），危险亦随之递增。当前层数上限 '+ZONE_FLOORS+' 层。</div>';
  if(f>=ZONE_FLOORS){
    h += '<div class="acts"><button class="mini ghost" disabled>已 探 至 最 底</button></div>';
  } else {
    var cost=floorCost(zid);
    h += '<div class="acts"><button class="mini buy" data-act="zone-descend" data-z="'+zid+'"'+(S.stone<cost?' disabled':'')+' title="支付 '+cost+' 灵石深入一层">深 探 一 层（'+cost+' 灵石）</button></div>';
  }
  h += '</div>';
  return h;
}

/* ================================================================
   10 · 任务放弃按钮（注入任务卡）
   ================================================================ */
function taskAbandonBtn(qid, qname){
  var tracked=(S.worldTracked||[]).indexOf(qid)>=0;
  if(!tracked) return '';
  return '<button class="mini warn" data-act="task-abandon" data-q="'+esc(qid)+'" data-n="'+esc(qname)+'" title="放弃此委托，将记入任务日志">放 弃</button>';
}

/* ================================================================
   11 · 大屏双栏工具：把长列表按数量均分到两列
   ================================================================ */
function twoCols(a, b){
  if(!window.matchMedia) return a+b;
  if(!window.matchMedia('(min-width:2560px)').matches) return a+b;
  return '<div class="sheet-cols"><div>'+a+'</div><div>'+b+'</div></div>';
}
