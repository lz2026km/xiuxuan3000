/* ================================================================
   修仙模拟器 · UI 层：HUD / 弹层 / 面板生成器 / 事件绑定 / 主循环
   ================================================================ */

/* ---------------- 弹层状态 ---------------- */
var SHEET = {key:'', title:'', tab:'', qtab:'all', qopen:-1, qpage:1, evpage:1, nextpage:1};
var START_DIFF = 'normal';   /* v1.6 入道难度选择 */

/* ---------------- HUD ---------------- */
/* v1.5 资源数字补间：数值变化时滚动过渡（420ms 缓出），静止时零开销 */
var _tweens={};
function tweenRes(id, val){
  var el=document.getElementById(id);
  if(!el) return;
  val=safe(val,0);
  var cache=el['_tw_'+id];
  if(cache===undefined) cache=val;
  el['_tw_'+id]=val;
  if(cache===val){ el.textContent=fmt(val); return; }
  if(_tweens[id]) cancelAnimationFrame(_tweens[id]);
  var from=cache, t0=null;
  function step(ts){
    if(t0===null) t0=ts;
    var p=Math.min(1,(ts-t0)/420);
    el.textContent=fmt(from+(val-from)*(1-Math.pow(1-p,3)));
    if(p<1) _tweens[id]=requestAnimationFrame(step);
    else { el.textContent=fmt(val); _tweens[id]=null; }
  }
  _tweens[id]=requestAnimationFrame(step);
}

/* ================================================================
   renderHUD()：顶部状态条刷新
   ------------------------------------------------------------
   ⚠ v1.9.1 审计修复 #17：高频 innerHTML 改为签名比对后才写。
     renderHUD() 由主循环每 200ms 调用一次（每秒 5 次）。
     原实现里 #hRoot / #hint 无条件 innerHTML=：
       · #hRoot 每次重建 3 个 <span>（含颜色属性）
       · #hint 每次重建整段提示（含 2 个附加 span）
     即使内容完全没变（绝大多数 tick 都是这样），
     也会触发子节点销毁重建 —— 白白丢掉浏览器的样式/布局缓存。
     现在为两者各维护一个「上次写入的字符串」签名，
     内容不变则完全跳过 DOM 写入。
   ================================================================ */
var HUD_SIG_ROOT = '';
var HUD_SIG_HINT = '';

function renderHUD(){
  if(!S) return;
  var R = realmOf(S.realm);
  $('#hName').textContent = S.name;
  var rdef = rootDef(S.root);
  var rootHtml = '灵根：'+esc(S.rootType)
    +' <span class="tag" style="color:'+rootColor(S.root)+'">'+esc(S.root)+'</span>'
    +' <span class="tag" style="color:#ffd43b">'+esc(rootQName())+'</span>'
    +' <span style="font-size:calc(12.5px * var(--k) * var(--fm))">修炼+'+pct(rdef.rate)+'</span>';
  if(rootHtml !== HUD_SIG_ROOT){
    $('#hRoot').innerHTML = rootHtml;
    HUD_SIG_ROOT = rootHtml;
  }
  $('#hRealm').textContent = stageName();
  $('#hStage').textContent = '第 '+stageIndex()+' / '+TOTAL_STAGES+' 阶';

  var life = Math.max(0,safe(S.life,0)), lifeMax = Math.max(life, safe(S.lifeMax,0));
  $('#hLife').textContent = fmt(life)+' / '+fmt(lifeMax)+' 年';
  $('#hLifeBar').style.width = clamp(lifeMax>0?life/lifeMax*100:0,0,100)+'%';

  var need = stageNeed(), exp = Math.max(0,safe(S.exp,0));
  $('#hExp').textContent = fmt(exp)+' / '+fmt(need);
  $('#hExpBar').style.width = clamp(need>0?exp/need*100:0,0,100)+'%';

  var hp = clamp(safe(S.hp,0),0,maxHp()), mp = clamp(safe(S.mp,0),0,maxMp());
  $('#hHpVal').textContent = fmt(hp)+'/'+fmt(maxHp());
  $('#hHpBar').style.width = clamp(maxHp()>0?hp/maxHp()*100:0,0,100)+'%';
  $('#hMpVal').textContent = fmt(mp)+'/'+fmt(maxMp());
  $('#hMpBar').style.width = clamp(maxMp()>0?mp/maxMp()*100:0,0,100)+'%';
  $('#hAtkVal').textContent = fmt(totalAtk());
  $('#hDefVal').textContent = fmt(totalDef());
  var maxAtk = R.atk + R.atkStep*R.count, maxDef = R.def + R.defStep*R.count;
  $('#hAtkBar').style.width = clamp(maxAtk>0?totalAtk()/maxAtk*100:0,0,100)+'%';
  $('#hDefBar').style.width = clamp(maxDef>0?totalDef()/maxDef*100:0,0,100)+'%';

  var dr = $('#demonRow');
  if(S.demon>0){
    dr.classList.add('show');
    $('#hDemon').textContent = S.demon+' / 100'+(S.demonWar?'（心魔劫将至）':'');
    $('#hDemonBar').style.width = clamp(S.demon,0,100)+'%';
  } else dr.classList.remove('show');

  $('#hHerb').textContent = fmt(S.herb);
  $('#hMat').textContent = fmt(S.mat);
  $('#hBag').textContent = bagCount()+'/'+bagMax();
  /* 灵石与贡献走补间滚动（v1.5），其余保持直写 */
  tweenRes('hStone', S.stone);
  tweenRes('hContrib', S.sect.contrib);
  $('#hCards').textContent = fmt(Object.keys(S.cards).length);
  /* v1.5 状态可视化：残血警示 + 心魔黑雾（renderHUD 高频调用，只做 class 切换） */
  var avEl = $('#hAvatar');
  if(avEl) avEl.classList.toggle('low-hp', hp < maxHp()*0.3 && !S.dead && !S.win);
  if(typeof document!=='undefined' && document.body){
    document.body.classList.toggle('demon-haze', S.demon>=50 && !S.dead && !S.win);
  }
  /* v1.5 追踪任务 HUD 芯片 */
  if(typeof syncTrackHud==='function') syncTrackHud();
  /* v1.5.2 音效开关芯片 */
  if(typeof syncSoundHud==='function') syncSoundHud();
  /* v1.6 称号展示（取最新一枚） */
  var tEl=document.getElementById('hTitle');
  if(tEl){
    var tt=(S.titles&&S.titles.length)?S.titles[S.titles.length-1]:'';
    if(tt){ tEl.style.display=''; tEl.textContent='🎖 '+tt; }
    else tEl.style.display='none';
  }
  /* v1.6 大字号档 */
  if(typeof document!=='undefined' && document.documentElement){
    document.documentElement.classList.toggle('big-font', !!S.bigFont);
  }
  /* v1.5 新手引导进度条 */
  if(typeof syncGuideBar==='function') syncGuideBar();
  /* v1.3：升级点显示 + 道基按钮可升级提示 */
  var upEl = $('#hUpgrade');
  if(upEl){
    var newVal = upgradePointsVal();
    if(upEl.textContent !== String(newVal)){
      upEl.textContent = newVal;
      var wrap = $('#hUpgradeWrap');
      if(wrap){ wrap.classList.remove('pulse'); void wrap.offsetWidth; wrap.classList.add('pulse'); }
    }
  }
  var fndBtn = $('#foundationBtn');
  if(fndBtn){
    var hasAny = false;
    for(var fi=0; fi<FOUNDATION_KEYS.length; fi++){
      if(foundationLevel(FOUNDATION_KEYS[fi]) < FOUNDATION_MAX && upgradePointsVal() >= foundationCost(FOUNDATION_KEYS[fi])){ hasAny=true; break; }
    }
    fndBtn.classList.toggle('has-points', hasAny);
  }

  syncYearHud();

  var hint;
  if(S.win) hint = '<b>飞升成功</b>——你已踏出此界，仙路漫漫。';
  else if(S.dead) hint = '<b>道消身殒</b>——此番修行，就此终结。';
  else if(S.adv) hint = '正在 <b>'+esc(S.adv.zone.name)+'</b> 历练中，第 '+S.adv.round+' 回合。';
  else if(exp >= need) hint = '修为已满，可尝试 <b>'+(isTribStage()?'渡劫':'突破')+'</b>（成功率 '+pct(successRate())+'）。';
  else if(S.cultivating) hint = '闭关中：每秒 +'+fmt(cultRate())+' 修为，每秒消耗寿元 0.03 年。';
  else hint = '距 <b>'+nextRealmName()+'</b> 还需 '+fmt(need-exp)+' 修为。';
  if(S.tribBonus>0) hint += ' <span style="color:#ffe9a8">渡劫加持 ×'+S.tribBonus+'（+'+pct(S.tribBonus*0.15)+'）</span>';
  if(sectRank().n!=='杂役') hint += ' <span style="color:#8ce99a">身份：'+esc(sectRank().n)+'</span>';
  if(hint !== HUD_SIG_HINT){
    $('#hint').innerHTML = hint;
    HUD_SIG_HINT = hint;
  }

  var br = $('#breakRow');
  if(!gameOver() && exp >= need){
    br.classList.add('show');
    setBreakLabel((isTribStage()?'渡 劫 · 天雷将至':'突 破') + '（成功率 ' + pct(successRate()) + '）');
  } else br.classList.remove('show');

  var dead = gameOver();
  var btns = document.querySelectorAll('#actions button');
  for(var i=0;i<btns.length;i++) btns[i].disabled = dead;

  syncCultFab(dead);

  syncSheetButtons();

  /* v1.9 桌面宽屏：右栏「仙途指引」面板 */
  if(typeof deskGuide==='function') deskGuide();

  /* v1.2：天象 / 永久特质 / 事件链 芯片 */
  if(typeof syncV12Hud === 'function') syncV12Hud();
}
/* 突破按钮：文案写在图标下方的 .lb 上，保留图标不被 innerHTML 覆盖 */
function setBreakLabel(txt){
  var b = $('#breakBtn');
  if(!b) return;
  var lb = b.querySelector('.lb');
  if(lb){ if(lb.textContent !== txt) lb.textContent = txt; }
  else b.textContent = txt;
}
/* 悬浮闭关按钮：只切文案与状态类，绝不重建 innerHTML（否则 SVG 图标会被抹掉） */
function syncCultFab(dead){
  var b = $('#cultBtn');
  if(!b) return;
  var lb = b.querySelector('.lb');
  var label = S && S.cultivating ? '止关' : '闭关';
  if(lb){ if(lb.textContent !== label) lb.textContent = label; }
  b.classList.toggle('on', !!(S && S.cultivating));
  b.setAttribute('aria-label', S && S.cultivating ? '停止闭关' : '闭关打坐');
  if(dead) b.disabled = true; else b.disabled = false;
}
/* HUD 年份 / 下个事件倒计时
   年份由已流逝的岁月推出；倒计时给出最近的三种事件节点（1年/5年/10年）。 */
function syncYearHud(){
  if(!S) return;
  var yEl = $('#hYear');
  if(yEl){
    /* 与日志口径一致：日志写「第 N 年」用的是 S.year（已满的年数），
       这里也用 S.year，避免出现「日志说第 1 年、HUD 却说第 2 年」的错位。 */
    var y = Math.floor(safe(S.year, 0));
    yEl.textContent = '第 '+(y+1)+' 年';
  }
  var eEl = $('#hEvNext');
  if(eEl){
    var info = nextEventInfo();
    var txt;
    if(S.dead || S.win) txt = '岁月已终';
    else if(info.next10 - info.year <= 1) txt = '仙界将有大变';
    else if(info.next5 - info.year <= 1) txt = '大事将至';
    else txt = '岁月流转中';
    if(eEl.textContent !== txt) eEl.textContent = txt;
  }
}
/* 悬浮按钮定位：贴着底座上沿右侧，底座高度变化（突破条出现/消失、屏幕高度）时实时校准，
   保证「永远压在底座之上、右下角」，既不遮挡底座导航按钮，也不被视口裁掉。 */
/* 悬浮按钮定位：对齐到底座末行右侧的 #fabSlot 占位槽。
   槽位在应用列内（#app 宽度上限 580px），因此悬浮按钮：
     · 永远贴着底座右上角、不跑到屏幕边角
     · 永远不遮挡底座导航按钮（槽位本身是空的）
     · 底座高度变化（突破条出现/消失、旋转屏幕）时自动跟随 */
function layoutCultFab(){
  var b = $('#cultBtn');
  var slot = $('#fabSlot');
  if(!b || !slot) return;
  if(!slot.getBoundingClientRect) return;
  var sb = slot.getBoundingClientRect();
  if(!sb || !sb.width) return;
  var size = Math.max(48, Math.min(64, Math.round(sb.height || 64)));
  b.style.width = size + 'px';
  b.style.height = size + 'px';
  /* 槽位中心 = 悬浮按钮中心；用 left/top 定位，避免 bottom 受滚动影响 */
  b.style.left = Math.round(sb.left + sb.width/2 - size/2) + 'px';
  b.style.top  = Math.round(sb.top + sb.height/2 - size/2) + 'px';
  b.style.bottom = 'auto';
}
function nextRealmName(){
  var R = realmOf(S.realm), st = clamp(Math.floor(safe(S.stage,0)),0,R.count-1);
  if(st < R.count-1) return R.name + R.names[st+1];
  return (S.realm+1 < REALMS.length) ? realmName(S.realm+1)+'初期' : '渡劫飞升';
}
/* 弹层内按钮禁用态与实际资源同步 */
function syncSheetButtons(){
  if(!SHEET.key) return;
  var body = $('#sheetBody');
  if(!body) return;
  var full = bagFull(), over = gameOver();
  var btns = body.querySelectorAll('[data-act="buy"]');
  for(var i=0;i<btns.length;i++){
    var ix = parseInt(btns[i].getAttribute('data-i'),10);
    var it = ITEMS[ix];
    if(it) btns[i].disabled = over || full || S.stone < it[4];
  }
  var cbtns = body.querySelectorAll('[data-act="craft"]');
  for(var j=0;j<cbtns.length;j++){
    var r = RECIPES[parseInt(cbtns[j].getAttribute('data-r'),10)];
    if(r) cbtns[j].disabled = over || full || S.herb<r[1] || S.mat<r[2] || S.stone<r[3];
  }
  var fbtns = body.querySelectorAll('[data-act="forge"]');
  for(var k=0;k<fbtns.length;k++){
    var g = FORGE[parseInt(fbtns[k].getAttribute('data-r'),10)];
    if(g) fbtns[k].disabled = over || full || S.herb<g[3] || S.mat<g[2] || S.stone<g[4] || S.realm<g[5];
  }
  var lbtns = body.querySelectorAll('[data-act="learn-art"]');
  for(var l=0;l<lbtns.length;l++){
    var id = parseInt(lbtns[l].getAttribute('data-a'),10);
    var def = ARTS[id];
    if(def) lbtns[l].disabled = over || artOwned(id) || S.realm<def[5] || S.stone<artCost(id);
  }
  var ubtns = body.querySelectorAll('[data-act="up-art"]');
  for(var u=0;u<ubtns.length;u++){
    var aid = parseInt(ubtns[u].getAttribute('data-a'),10);
    var own = artOwned(aid);
    var cost = own ? Math.round(ARTS[aid][4]*(1+own.lv*0.9)) : 0;
    ubtns[u].disabled = over || !own || own.lv>=5 || S.stone<cost;
  }
}

/* ---------------- Toast ---------------- */
function renderToasts(){
  var w = $('#toastWrap'); if(!w) return;
  var h = '';
  for(var i=0;i<toasts.length;i++){
    h += '<div class="toast '+esc(toasts[i].c)+'">'+esc(toasts[i].m)+'</div>';
  }
  w.innerHTML = h;
  setTimeout(function(){
    if(toasts.length>0){ toasts.shift(); renderToasts(); }
  }, 2600);
}

/* ---------------- 弹层 ---------------- */
/* v1.9.1 审计修复 #3：弹层焦点管理。
   旧实现 openSheet/closeSheet 完全不碰焦点 —— 弹层打开后焦点仍留在
   被遮住的按钮上（读屏播报的是看不见的内容），关闭后焦点更是丢失在 body，
   键盘用户必须从页面顶部重新 Tab 一遍。
   现在：打开时记录来源元素、聚焦弹层首个可交互元素；关闭时归还焦点。 */
var SHEET_PREV_FOCUS = null;
function openSheet(key, html, title, tab){
  var wasOpen = !!SHEET.key;
  if(!wasOpen){
    try{ SHEET_PREV_FOCUS = document.activeElement; }catch(e){ SHEET_PREV_FOCUS = null; }
  }
  SHEET.key = key || '';
  SHEET.title = title || '';
  SHEET.tab = tab || '';
  $('#sheetTitle').textContent = SHEET.title;
  $('#sheetBody').innerHTML = html;
  $('#sheetWrap').classList.add('show');
  $('#sheetBody').scrollTop = 0;
  /* v1.9 桌面宽屏：把面板内的连续卡片串并成多栏网格（窄屏不动 DOM） */
  if(typeof deskColumns==='function') deskColumns($('#sheetBody'));
  /* v1.4：为面板内的道具/功法/配方卡片挂上悬浮详情，并为所有按钮补功能提示 */
  if(typeof decorateWorldHints==='function') decorateWorldHints();
  /* 焦点进入弹层 */
  if(!wasOpen){
    setTimeout(function(){
      var t = document.getElementById('sheetTitle');
      var box = document.getElementById('sheetBody');
      var first = box && box.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if(first && first.focus) first.focus();
      else if(t && t.focus) t.focus();
    }, 30);
  }
}
function closeSheet(){
  $('#sheetWrap').classList.remove('show');
  SHEET.key = ''; SHEET.title = ''; SHEET.tab = '';
  SHEET.qtab = 'all'; SHEET.qopen = -1; SHEET.qpage = 1; SHEET.evpage = 1; SHEET.nextpage = 1;
  if(typeof w3dStopSpin==='function') w3dStopSpin();
  if(typeof WORLD_VIEW!=='undefined'){ WORLD_VIEW.detail=''; WORLD_VIEW.npcDetail=''; WORLD_VIEW.npcFilter=''; }
  /* v1.9.1：焦点归还给打开弹层的那个元素 */
  try{
    if(SHEET_PREV_FOCUS && SHEET_PREV_FOCUS.focus && document.body.contains(SHEET_PREV_FOCUS)){
      SHEET_PREV_FOCUS.focus();
    }
  }catch(e){}
  SHEET_PREV_FOCUS = null;
}
function refreshSheet(){
  if(!S || !SHEET.key) return;
  var k = SHEET.key, t = SHEET.tab;
  if(k==='market')      openSheet('market', marketSheetHtml(t), '坊市 · 通宝阁', t);
  else if(k==='alchemy')openSheet('alchemy', alchemySheetHtml(t), '丹房 · 炼器', t);
  else if(k==='bag')    openSheet('bag', bagSheetHtml(t), '储物袋', t);
  else if(k==='zones')  openSheet('zones', zoneSheetHtml(t), '秘境历练', t);
  else if(k==='arts')   openSheet('arts', artsSheetHtml(t), '藏经阁', t);
  else if(k==='sect')   openSheet('sect', sectSheetHtml(t), '宗门 · '+sectRank().n, t);
  else if(k==='draw')   openSheet('draw', drawSheetHtml(), '机缘 · 祈福抽卡');
  else if(k==='cave')   openSheet('cave', caveSheetHtml(), '洞府 · 开辟福地');
  else if(k==='dex')    openSheet('dex', dexSheetHtml(t), '图鉴 · 万物志', t);
  else if(k==='evlog')  openSheet('evlog', eventLogSheetHtml(t), '岁月 · 事件年鉴', t);
  else if(k==='foundation') openSheet('foundation', foundationSheetHtml(), '道基 · 升级点滋养');
  else if(k==='world') openSheet('world', worldSheetHtml(t), '大世界 · 五域舆图', t||'map');
  else if(k==='keys') openSheet('keys', keysSheetHtml(), '修行指南 · 快捷键');
  else if(k==='guide') openSheet('guide', guideSheetHtml(), '修行指南 · 入门');
  else if(k==='sound') openSheet('sound', soundSheetHtmlV18(), '闻声 · 音效与音景');
  else if(k==='saves') openSheet('saves', saveSheetHtml(), '玉简 · 存档管理');
  else if(k==='adv' && S.adv) openSheet('adv', advSheetHtml(), '历练 · '+S.adv.zone.name);
}
/* ================= v1.3 道基强化（升级点） ================= */
function foundationSheetHtml(){
  var icons = {atk:'⚔', def:'🛡', hp:'❤', mp:'✦'};
  var h = '<div class="fnd-head">'
        + '<div class="fnd-orb">✦</div>'
        + '<div class="fnd-info">'
        + '<div class="fnd-label">可用升级点</div>'
        + '<div class="fnd-value" id="fndPoints">'+fmt(upgradePointsVal())+'</div>'
        + '<div class="fnd-tip">升级点用于滋养道基四脉，与灵石互不相通。初始发放 5000 点。</div>'
        + '</div></div>';
  h += '<div class="fnd-grid">';
  for(var i=0;i<FOUNDATION_KEYS.length;i++){
    var k=FOUNDATION_KEYS[i], d=foundationDef(k);
    var lv=foundationLevel(k), cost=foundationCost(k);
    var maxed = lv>=FOUNDATION_MAX;
    var afford = !maxed && upgradePointsVal()>=cost;
    h += '<div class="fnd-card">'
       + '<div class="fc-top"><div class="fc-ico">'+icons[k]+'</div>'
       + '<div style="flex:1 1 auto;min-width:0"><div class="fc-name">'+d[0]+'</div>'
       + '<div class="fc-stat">'+d[1]+' · '+d[2]+'</div></div>'
       + '<div class="fc-lv">'+lv+'<small> / '+FOUNDATION_MAX+'</small></div></div>'
       + '<div class="fc-bar"><i style="width:'+(lv/FOUNDATION_MAX*100)+'%"></i></div>'
       + '<button class="fc-btn" data-act="up-foundation" data-k="'+k+'"'
       + (afford?'':' disabled')+'>'
       + (maxed?'已臻圆满':('滋养 · 消耗 '+fmt(cost)+' 点'))
       + '</button></div>';
  }
  h += '</div>';
  h += '<div class="fnd-note">道基加成直接计入攻击、防御、气血与灵力上限，作用于全部玩法；'
     + '每一脉消耗随等级递增（20 + 当前级×10），四脉全满需 9200 点，请斟酌取舍。'
     + '升级点随存档一同记入玉简。</div>';
  return h;
}
/* v1.9.1 审计修复 #5：段控此前是 <div>，不可聚焦、无 role、无 aria-selected ——
   「五域舆图 / 门派志 / 天下任务 / 人物志」四大入口、区域筛选、主支线筛选、
   难度阶位筛选**全部只能用鼠标点击**，等于对键盘与读屏用户完全关闭。
   现在改为真正的 <button role="tab">，并补 aria-selected 语义。 */
function tabsHtml(defs, cur){
  var h = '<div class="tabs" role="tablist">';
  for(var i=0;i<defs.length;i++){
    var on = (defs[i][0]===cur);
    h += '<button type="button" role="tab" aria-selected="'+(on?'true':'false')+'"'
       + ' class="tab'+(on?' on':'')+'" data-act="tab" data-t="'+defs[i][0]+'">'+defs[i][1]+'</button>';
  }
  return h+'</div>';
}
/* 任务类型段控：独立 act，避免与弹层主段控（data-act="tab"）冲突 */
function questTabsHtml(defs, cur){
  var h = '<div class="tabs" role="tablist">';
  for(var i=0;i<defs.length;i++){
    var on = (defs[i][0]===cur);
    h += '<button type="button" role="tab" aria-selected="'+(on?'true':'false')+'"'
       + ' class="tab'+(on?' on':'')+'" data-act="quest-tab" data-qt="'+defs[i][0]+'">'+defs[i][1]+'</button>';
  }
  return h+'</div>';
}

/* ================= 坊市 ================= */
var MARKET_TABS = [['all','全部'],['pill','丹药'],['mat','材料'],['special','符箓'],['gear','法宝']];
function itemCat(it){ return it[2]; }
function marketSheetHtml(tab){
  tab = tab || 'all';
  var h = '<div class="note">通宝阁以灵石易万物。灵石为货币单独计数、不占格位；丹药、材料、符箓、法宝各占 1 格，合计不得超过 '+bagMax()+' 格。</div>';
  h += tabsHtml(MARKET_TABS, tab);
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">💎 灵石</div><div class="cv">'+fmt(S.stone)+'</div></div>'
     + '<div class="counter"><div class="cl">🎒 占用/上限</div><div class="cv">'+bagCount()+'/'+bagMax()+'</div></div>'
     + '<div class="counter"><div class="cl">🎴 机缘</div><div class="cv">'+Object.keys(S.cards).length+'</div></div></div>';
  var list=[];
  for(var i=0;i<ITEMS.length;i++){
    var it=ITEMS[i];
    if(it[2]==='材料'){ if(tab!=='all'&&tab!=='mat') continue; }
    else if(it[2]==='丹药'){ if(tab!=='all'&&tab!=='pill') continue; }
    else if(it[2]==='特殊'){ if(tab!=='all'&&tab!=='special') continue; }
    else if(it[2]==='装备'){ if(tab!=='all'&&tab!=='gear') continue; }
    list.push(i);
  }
  if(tab==='all'){
    /* 全部：装备排前面 */
    list.sort(function(a,b){ return (ITEMS[a][2]==='装备'?0:1) - (ITEMS[b][2]==='装备'?0:1); });
  }
  if(!list.length){ h += '<div class="empty">此分类暂无商品。</div>'; return h; }
  for(var k=0;k<list.length;k++){
    var ix=list[k], d=ITEMS[ix], rar=RARITY[clamp(d[3]-1,0,4)];
    h += '<div class="card"><div class="t"><span>'+d[1]+' '+esc(d[0])+'</span>'
       + '<span class="tag" style="color:'+rar.c+'">'+rar.n+' · '+fmt(d[4])+' 灵石</span></div>'
       + '<div class="d">'+esc(d[6])+'</div>'
       + '<div class="m">持有 '+itemCount(ix)+(d[2]==='装备'?' 件':' 枚')+'　·　'+esc(d[2])+'</div>'
       + '<div class="acts"><button class="mini buy" data-act="buy" data-i="'+ix+'">购 买</button>'
       + '<button class="mini ghost" data-act="buy10" data-i="'+ix+'" title="一次买十枚（占十格位）">×10</button></div></div>';
  }
  return h;
}

/* ================= 秘境历练 ================= */
var ZONE_TABS = [['all','全部'],['x','小'],['z','中'],['d','大'],['j','禁']];
function zoneSheetHtml(tab){
  tab = tab || 'all';
  var h = '<div class="note">历练每次消耗寿元 0.1 年。约三成概率触发奇遇，其余与妖兽正面交锋。战中可消耗 30% 灵力施展术法（三倍伤害），或主动撤离。</div>';
  h += tabsHtml(ZONE_TABS, tab);
  var list=[];
  for(var i=0;i<ZONES.length;i++){
    var z=ZONES[i];
    var t = z.type==='小'?'x':(z.type==='中'?'z':(z.type==='大'?'d':'j'));
    if(tab!=='all' && t!==tab) continue;
    list.push(z);
  }
  if(!list.length){ h += '<div class="empty">该等秘境尚未现世。</div>'; return h; }
  for(var k=0;k<list.length;k++){
    var z=list[k], un=zoneUnlocked(z);
    var byTok = !un && zoneByToken(z);
    var lockTxt = un ? '已解锁' : (byTok ? '可凭秘境令踏入' : '需 '+realmName(z.unlock)+'期');
    var hcol = un ? '#8ce99a' : (byTok ? '#ffe9a8' : '#ffa8a8');
    h += '<div class="card"><div class="t"><span>🗺 '+esc(z.name)+'</span>'
       + '<span class="tag" style="color:'+hcol+'">'+z.type+'秘境 · '+lockTxt+'</span></div>'
       + '<div class="d">'+esc(z.desc)+'</div>'
       + '<div class="m">💎'+fmt(z.stone[0])+'-'+fmt(z.stone[1])+'　🌿'+z.herb[0]+'-'+z.herb[1]
       + '　⛏'+z.mat[0]+'-'+z.mat[1]+'　修为+'+fmt(z.cult[0])+'-'+fmt(z.cult[1])+'</div>'
       + '<div class="m">妖兽 '+z.mobs.length+' 种　·　装备掉率 '+Math.round(z.eq*100)+'%　·　机缘 '+Math.round(z.card*100)+'%'
       + (z.boss?'　·　<span style="color:#ffa8a8">有首领</span>':'')+'</div>'
       + '<div class="acts"><button class="mini" data-act="adv-start" data-z="'+z.id+'"'
       + (un && !S.adv && !gameOver() && S.life>0 ? '' : ' disabled')+'>前 往</button>'
       + '<span class="zone-floor-hint">🕳️ 第 '+zoneFloor(z.id)+' 层</span></div></div>';
  }
  /* v1.8 秘境深探说明 */
  h += '<div class="sec-title">🕳️ 深探</div>'
     + '<div class="note">每处秘境皆可<b>深探至多 '+ZONE_FLOORS+' 层</b>。深探需支付灵石开路，'
     + '而该处收益按层数递增（每层 +42%）。当前已深探：'
     + ZONES.map(function(z){ return esc(z.name)+' '+zoneFloor(z.id)+' 层'; }).join('　')+'。</div>';
  return h;
}
function advSheetHtml(){
  if(!S || !S.adv) return '<div class="empty">当前不在历练中。</div>';
  var a = S.adv, z = a.zone, m = a.mob;
  var h = '<div class="note">'+esc(z.name)+' · '+esc(z.desc)+'</div>';
  h += '<div class="sec-title">⚔️ 战况</div><div class="card hl">';
  h += '<div class="row2"><span>对手</span><span style="color:#ffc078"><b>'+esc(m.n)+'</b>'+(m.boss?' <span class="tag" style="color:#ffa8a8">首领</span>':'')+'</span></div>';
  h += '<div class="row2"><span>属性</span><span>'+esc(m.tag||'—')+'　品阶 '+m.lv+'</span></div>';
  if(m.skill) h += '<div class="row2"><span>成名之技</span><span>'+esc(m.skill)+'</span></div>';
  h += '<div class="row2" style="margin-top:6px"><span>对手气血</span><span>'+fmt(m.hp)+' / '+fmt(m.hpMax)+'</span></div>';
  h += '<div class="bar hp"><i style="width:'+clamp(m.hpMax>0?m.hp/m.hpMax*100:0,0,100)+'%"></i></div>';
  h += '<div class="row2" style="margin-top:8px"><span>你的气血</span><span>'+fmt(S.hp)+' / '+fmt(maxHp())+'</span></div>';
  h += '<div class="bar hp"><i style="width:'+clamp(maxHp()>0?S.hp/maxHp()*100:0,0,100)+'%"></i></div>';
  h += '<div class="row2" style="margin-top:8px"><span>你的灵力</span><span>'+fmt(S.mp)+' / '+fmt(maxMp())+'</span></div>';
  h += '<div class="bar mp"><i style="width:'+clamp(maxMp()>0?S.mp/maxMp()*100:0,0,100)+'%"></i></div>';
  h += '<div class="row2" style="margin-top:8px"><span>回合</span><span>'+a.round+' / '+a.maxRound+'</span></div>';
  h += '<div class="acts"><button class="mini" data-act="adv-burst"'+(a.fighting && S.mp>=maxMp()*0.30 && !gameOver() ? '' : ' disabled')+'>灵力爆发（-30% 灵力）</button>'
     + '<button class="mini" data-act="adv-burst3"'+(a.fighting && !gameOver() ? '' : ' disabled')+' title="一口气连打三回合，任一战况终结即停">连打三回合</button>'
     + '<button class="mini warn" data-act="adv-flee">撤 离</button></div>';
  h += '</div>';
  return h;
}

/* ================= 储物袋 ================= */
var BAG_TABS = [['all','全部'],['pill','丹药'],['gear','装备'],['mat','材料'],['special','符箓']];
function bagSheetHtml(tab){
  tab = tab || 'all';
  var h = '<div class="note">储物袋上限 '+bagMax()+' 格。灵石为货币单独计数、不占格位；丹药、材料、符箓、法宝各占 1 格。</div>';
  h += tabsHtml(BAG_TABS, tab);
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">💎 灵石</div><div class="cv">'+fmt(S.stone)+'</div></div>'
     + '<div class="counter"><div class="cl">🧪 道具</div><div class="cv">'+pillTotal()+'</div></div>'
     + '<div class="counter"><div class="cl">⚔️ 装备</div><div class="cv">'+S.equip.length+'</div></div></div>';
  h += '<div class="row2" style="margin-bottom:11px"><span>🌿 药材 / ⛏ 材料</span><span><b>'+fmt(S.herb)+'</b> / <b>'+fmt(S.mat)+'</b></span></div>';
  h += '<div class="acts" style="margin:0 0 12px"><button class="mini" data-act="equip-best"'+(gameOver()?' disabled':'')+'>一键穿戴最佳</button></div>';

  /* 已装备 */
  if(tab==='all'||tab==='gear'){
    h += '<div class="sec-title">🧿 已装备</div>';
    var worn=wornEq(), any=false;
    for(var w=0;w<worn.length;w++){
      var e=worn[w]; if(!e) continue; any=true;
      h += '<div class="card"><div class="t"><span style="color:'+e.rColor+'">'+esc(e.name)+'</span>'
         + '<span class="tag" style="color:'+e.rColor+'">'+esc(eqTypeName(e.type))+'</span></div>'
         + '<div class="d">攻 +'+fmt(e.atk)+' · 防 +'+fmt(e.def)+eqExtraText(e)+'</div>'
         + '<div class="acts"><button class="mini ghost" data-act="unequip" data-id="'+e.uid+'"'+(gameOver()?' disabled':'')+'>卸 下</button></div></div>';
    }
    if(!any) h += '<div class="empty">身无长物，未着装备。</div>';
  }

  /* 道具列表 */
  if(tab==='all'||tab==='pill'||tab==='mat'||tab==='special'){
    var showCat = tab==='all' ? null : (tab==='pill'?'丹药':(tab==='mat'?'材料':'特殊'));
    var list=[], any2=false;
    for(var i=0;i<ITEMS.length;i++){
      if(itemCount(i)<=0) continue;
      if(ITEMS[i][2]==='装备') continue;
      if(showCat && ITEMS[i][2]!==showCat) continue;
      list.push(i); any2=true;
    }
    h += '<div class="sec-title">🧪 道具（'+pillTotal()+' 枚）</div>';
    for(var k=0;k<list.length;k++){
      var ix=list[k], d=ITEMS[ix], rar=RARITY[clamp(d[3]-1,0,4)];
      var auto = d[5].guard||d[5].replace;
      h += '<div class="card"><div class="t"><span>'+d[1]+' '+esc(d[0])+' ×'+itemCount(ix)+'</span>'
         + '<span class="tag" style="color:'+rar.c+'">'+rar.n+'</span></div>'
         + '<div class="d">'+esc(d[6])+'</div>'
         + '<div class="acts">'
         + (auto ? '<button class="mini ghost" disabled>渡劫失败时自动生效</button>'
                 : '<button class="mini" data-act="use-item" data-i="'+ix+'"'+(gameOver()?' disabled':'')+'>使 用</button>'
                   + '<button class="mini ghost" data-act="use-item5" data-i="'+ix+'"'+(gameOver()?' disabled':'')+' title="连续服用至多五颗，遇不可用即停">×5</button>')
         + '</div></div>';
    }
    if(!any2) h += '<div class="empty">尚无道具，去坊市采买或自行炼丹。</div>';
  }

  /* 装备列表 */
  if(tab==='all'||tab==='gear'){
    h += '<div class="sec-title">⚔️ 法宝（'+S.equip.length+' 件）</div>';
    if(!S.equip.length) h += '<div class="empty">储物袋中尚无装备。</div>';
    for(var j=0;j<S.equip.length;j++){
      var eq2=S.equip[j];
      /* v1.5.2 装备差值对比：与当前穿戴同槽位法宝做攻防差 */
      /* 注意：变量名不可用 wornEq —— 会遮蔽全局函数 wornEq() 导致面板崩溃 */
      var wornCur=S.worn[eq2.type], cmp='';
      if(wornCur && wornCur.uid!==eq2.uid){
        var dA=eq2.atk-wornCur.atk, dD=eq2.def-wornCur.def;
        cmp='<div class="wt-t-row"><b>对比</b>较当前'+esc(eqTypeName(eq2.type))+'：攻 '
          +(dA>=0?'<span style="color:#8ce99a">+'+fmt(dA)+'</span>':'<span style="color:#ffa8a8">'+fmt(dA)+'</span>')
          +'，防 '+(dD>=0?'<span style="color:#8ce99a">+'+fmt(dD)+'</span>':'<span style="color:#ffa8a8">'+fmt(dD)+'</span>')+'</div>';
      } else if(!wornCur){
        cmp='<div class="wt-t-row"><b>对比</b>'+esc(eqTypeName(eq2.type))+'槽位当前空置，戴上即生效</div>';
      }
      var tip='<div class="wt-t-name">'+esc(eq2.name)+'</div>'
        +'<div class="wt-t-meta">'+eq2.rName+' · '+esc(eqTypeName(eq2.type))+' · 境界 '+fmt(eq2.tier+1)+' 期</div>'
        +'<div class="wt-t-row"><b>攻防</b>攻 +'+fmt(eq2.atk)+'，防 +'+fmt(eq2.def)+'</div>'
        +cmp
        +(eq2.extra&&Object.keys(eq2.extra).length?'<div class="wt-t-row"><b>特效</b>'+esc(eqExtraText(eq2).replace(/^ · /,''))+'</div>':'')
        +'<div class="wt-t-bg">点「穿 戴」换上；同槽位旧宝自动卸下回袋</div>';
      h += '<div class="card" data-tip="'+esc(tip)+'"><div class="t"><span style="color:'+eq2.rColor+'">'+esc(eq2.name)+'</span>'
         + '<span class="tag" style="color:'+eq2.rColor+'">'+eq2.rName+'</span></div>'
         + '<div class="d">'+esc(eqTypeName(eq2.type))+' · 攻 +'+fmt(eq2.atk)+' · 防 +'+fmt(eq2.def)+eqExtraText(eq2)+'</div>'
         + '<div class="acts"><button class="mini" data-act="equip" data-id="'+eq2.uid+'"'+(gameOver()?' disabled':'')+'>穿 戴</button></div></div>';
    }
  }

  /* 永久加成 */
  if(tab==='all'){
    h += '<div class="sec-title">⚙️ 永久加成</div><div class="card">'
       + '<div class="row2"><span>攻击加成</span><span>+'+fmt(S.atkPct)+'%</span></div>'
       + '<div class="row2"><span>防御加成</span><span>+'+fmt(S.defPct)+'%</span></div>'
       + '<div class="row2"><span>气血加成</span><span>+'+fmt(S.hpPct)+'%</span></div>'
       + '<div class="row2"><span>渡劫加持</span><span>×'+S.tribBonus+'（+'+pct(S.tribBonus*0.15)+'）</span></div>'
       + '<div class="row2"><span>悟性</span><span>'+fmt(S.insight)+'</span></div>'
       + '<div class="row2"><span>心魔</span><span>'+S.demon+' / 100</span></div>'
       + '<div class="row2"><span>寿元</span><span>'+fmt(S.life)+' / '+fmt(S.lifeMax)+' 年</span></div></div>';
  }
  return h;
}
function eqTypeName(t){
  return ({weapon:'兵刃',armor:'护体',boots:'靴',pendant:'佩饰',orb:'法珠',ring:'道戒'})[t]||'法宝';
}
function eqExtraText(e){
  var x = e.extra||{}, s='';
  if(x.speed) s += ' · 身法 +'+x.speed;
  if(x.mind) s += ' · 神魂 +'+x.mind;
  if(x.drain) s += ' · 吸灵 +'+x.drain;
  return s;
}

/* ================= 丹房 · 炼器 ================= */
var ALC_TABS = [['pill','丹炉'],['forge','炼器']];
function alchemySheetHtml(tab){
  tab = tab || 'pill';
  var h = '<div class="note">炼丹消耗药材、材料与灵石；炼器需材料。材料均来自秘境历练。储物袋已满时无法开炉。成功率随境界提升。</div>';
  h += tabsHtml(ALC_TABS, tab);
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">🌿 药材</div><div class="cv">'+fmt(S.herb)+'</div></div>'
     + '<div class="counter"><div class="cl">⛏ 材料</div><div class="cv">'+fmt(S.mat)+'</div></div>'
     + '<div class="counter"><div class="cl">💎 灵石</div><div class="cv">'+fmt(S.stone)+'</div></div></div>';
  if(tab==='pill'){
    h += '<div class="sec-title">🔥 丹 炉</div>';
    for(var i=0;i<RECIPES.length;i++){
      var r=RECIPES[i], d=ITEM_INDEX[r[0]]!==undefined?ITEMS[ITEM_INDEX[r[0]]]:null;
      if(!d) continue;
      var rate = 0.72 + 0.035*Math.min(4,S.realm);
      var locked = S.realm < r[4];
      h += '<div class="card"><div class="t"><span>'+d[1]+' '+esc(d[0])+'</span>'
         + '<span class="tag" style="color:'+(locked?'#ffa8a8':'#8ce99a')+'">'
         + (locked ? '需 '+REALMS[r[4]].name+'期' : '库存 '+itemCount(ITEM_INDEX[r[0]]))+'</span></div>'
         + '<div class="d">'+esc(d[6])+'</div>'
         + '<div class="m">需 🌿'+r[1]+'　⛏'+r[2]+'　💎'+r[3]+'　|　成功率 '+Math.round(rate*100)+'%</div>'
         + '<div class="acts"><button class="mini" data-act="craft" data-r="'+i+'"'
         + (locked?' disabled':'')+'>开 炉</button></div></div>';
    }
  } else {
    h += '<div class="sec-title">⚒️ 炼 器</div>';
    for(var j=0;j<FORGE.length;j++){
      var g=FORGE[j], it=ITEM_INDEX[g[0]]!==undefined?ITEMS[ITEM_INDEX[g[0]]]:null;
      if(!it) continue;
      var locked2 = S.realm < g[5];
      h += '<div class="card"><div class="t"><span>'+it[1]+' '+esc(g[0])+'</span>'
         + '<span class="tag" style="color:'+(locked2?'#ffa8a8':'#8ce99a')+'">'
         + (locked2 ? '需 '+REALMS[g[5]].name+'期' : '成功 82%')+'</span></div>'
         + '<div class="d">'+esc(it[6])+'</div>'
         + '<div class="m">品阶随当前境界（'+realmOf(S.realm).name+'期）而定，可能出现凡品至神品。</div>'
         + '<div class="m">需 ⛏'+g[2]+'　🌿'+g[3]+'　💎'+g[4]+'</div>'
         + '<div class="acts"><button class="mini" data-act="forge" data-r="'+j+'"'
         + (locked2?' disabled':'')+'>开 炉</button></div></div>';
    }
  }
  return h;
}

/* ================= 藏经阁（功法） ================= */
var ART_TABS = [['all','全部'],['炼体','炼体'],['御灵','御灵'],['剑修','剑修'],['身法','身法'],['辅助','辅助']];
function artsSheetHtml(tab){
  tab = tab || 'all';
  var h = '<div class="note">藏经阁藏典籍万千。修习功法可大幅强化战力；功法可参悟至五层，每层效果 +25%。悟性越高，参悟耗费越少。</div>';
  h += tabsHtml(ART_TABS, tab);
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">📖 已习</div><div class="cv">'+S.arts.length+' / '+ARTS.length+'</div></div>'
     + '<div class="counter"><div class="cl">🧠 悟性</div><div class="cv">'+fmt(S.insight)+'</div></div>'
     + '<div class="counter"><div class="cl">💎 灵石</div><div class="cv">'+fmt(S.stone)+'</div></div></div>';
  var list=[];
  for(var i=0;i<ARTS.length;i++){
    if(tab!=='all' && ARTS[i][2]!==tab) continue;
    list.push(i);
  }
  if(!list.length){ h += '<div class="empty">此类功法暂未收录。</div>'; return h; }
  for(var k=0;k<list.length;k++){
    var id=list[k], a=ARTS[id], own=artOwned(id);
    var locked = S.realm < a[5];
    var cost = artCost(id);
    var bonus = artBonusText(a[3]);
    h += '<div class="card'+(own?' hl':'')+'"><div class="t"><span>《'+esc(a[0])+'》'
       + (own?' <span class="tag" style="color:#ffd43b">'+own.lv+' 层</span>':'')
       + (locked?' <span class="tag" style="color:#ffa8a8">需 '+REALMS[a[5]].name+'期</span>':'')+'</span>'
       + '<span class="tag" style="color:#7ee7ff">'+esc(a[2])+' · '+['','一','二','三','四','五'][a[1]]+'阶</span></div>'
       + '<div class="d">'+esc(a[6])+'</div>'
       + '<div class="m">加成：'+bonus+'</div>';
    if(own){
      var ucost = own.lv>=5 ? 0 : Math.round(a[4]*(1+own.lv*0.9));
      h += '<div class="acts"><button class="mini" data-act="up-art" data-a="'+id+'"'
         + (own.lv>=5||S.stone<ucost||gameOver()?' disabled':'')+'>参悟至 '+(own.lv+1)+' 层（💎'+fmt(ucost)+'）</button></div>';
    } else {
      h += '<div class="acts"><button class="mini" data-act="learn-art" data-a="'+id+'"'
         + (locked||S.stone<cost||gameOver()?' disabled':'')+'>修 习（💎'+fmt(cost)+'）</button></div>';
    }
    h += '</div>';
  }
  return h;
}
function artBonusText(e){
  var out=[], k, n;
  var map={
    atk:'攻击', def:'防御', hp:'气血', mp:'灵力', cult:'修炼速度', expGain:'修为获取',
    mind:'悟性', speed:'身法', crit:'暴击', treasure:'寻宝', herbGain:'药材获取',
    drain:'吸血', all:'全属性', hpPct:'气血额外'
  };
  for(k in e){
    if(!map[k]) continue;
    n = e[k];
    if(n>=1) out.push(map[k]+' +'+n);
    else out.push(map[k]+' +'+(n*100).toFixed(0)+'%');
  }
  return out.length ? out.join(' · ') : '无';
}

/* ================= 宗门 ================= */
var SECT_TABS = [['rank','职阶'],['quest','任务'],['daily','签到'],['shop','兑换']];

/* ---- 任务列表：类型段控 + 分页 + 台词懒注入 ----
   67 条任务若全量渲染台词 DOM（67×200+字）在低端机上会卡；
   故：卡片摘要全量渲染，台词仅在展开单条时才注入 DOM。 */
var QUEST_TABS = [['all','全部'],['日常','日常'],['事功','事功'],['天命','天命']];
var QUEST_PAGE_SIZE = 12;

/* 台词正文 → 安全 HTML：分段 <p>，说话人前缀单独着色，其余全部转义
   注意：说话人前缀只允许出现在「第一段」开头。
   台词分段后，后续段落若正文中出现「某某：」的冒号（如「他说：这卷不可擅改」），
   不得被误判为说话人，故 isFirst 之外一律不套说话人正则。 */
function questTextHtml(text){
  var raw = String(text==null?'':text).replace(/\r\n?/g,'\n');
  var paras = raw.split(/\n+/);
  var out = '';
  for(var i=0;i<paras.length;i++){
    var p = paras[i].trim();
    if(!p) continue;
    var isFirst = (out === '');          /* 第一段才可能是说话人前缀 */
    var m = isFirst ? /^([^：:]{1,12})[：:]\s*([\s\S]+)$/.exec(p) : null;
    if(m) out += '<p><span class="q-speaker">'+esc(m[1])+'：</span>'+esc(m[2])+'</p>';
    else out += '<p>'+esc(p)+'</p>';
  }
  return out || '<p>'+esc(raw)+'</p>';
}

/* 筛选当前段控下的任务列表（返回归一化任务与其全局下标） */
function questFilteredList(){
  var out = [];
  var tab = SHEET.qtab || 'all';
  for(var i=0;i<SECT_QUESTS_ALL.length;i++){
    var q = SECT_QUESTS_ALL[i];
    if(tab!=='all' && q.type!==tab) continue;
    out.push({q:q, gi:i});
  }
  return out;
}

/* 任务卡片 HTML（gi = 在 SECT_QUESTS_ALL 中的全局下标） */
function questCardHtml(q, gi){
  var need = SECT_RANKS[q.rank];
  var can = S.sect.rank >= q.rank;
  var rec = S.sect.quests[String(gi)] || {count:0, day:''};
  var today = new Date().toDateString();
  if(rec.day !== today){ rec.count = 0; rec.day = today; }
  var left = Math.max(0, q.times - rec.count);
  var open = (SHEET.qopen === gi);
  var h = '<div class="card qcard'+(open?' open':'')+'" data-qi="'+gi+'">';
  h += '<div class="t"><span>'+esc(q.name)+'</span>'
     + '<span class="tag" style="color:'+(can?'#8ce99a':'#ffa8a8')+'">'+esc(need.n)+' · '+esc(q.type)+'</span></div>';
  h += '<div class="d">'+esc(q.brief)+'</div>';
  /* 委托人行 */
  h += '<div class="q-npc"><span class="q-avatar">'+esc((q.npc&&q.npc.n)?q.npc.n.charAt(0):'？')+'</span>'
     + '<span class="q-who"><b>'+esc((q.npc&&q.npc.n)?q.npc.n:'宗门')+'</b>'
     + ((q.npc&&q.npc.t)?'　<span class="q-chip dim">'+esc(q.npc.t)+'</span>':'')+'</span></div>';
  /* 奖励行 */
  h += '<div class="m">💎'+fmt(q.stone)+'　贡献 +'+q.contrib+(q.item?'　'+esc(q.item)+'×1':'')+'　今日剩余 '+left+'/'+q.times+'</div>';
  /* 详情区（展开时才注入台词 DOM） */
  h += '<div class="q-detail">';
  if(open){
    h += '<div class="q-text">'+questTextHtml(questText(q))+'</div>';
    h += '<div class="q-meta">'
       + '<span class="q-chip">类型 <b>'+esc(q.type)+'</b></span>'
       + '<span class="q-chip">需求 <b>'+esc(need.n)+'</b></span>'
       + '<span class="q-chip">每日 <b>'+q.times+'</b> 次</span>'
       + '<span class="q-chip">灵石 <b>'+fmt(q.stone)+'</b></span>'
       + '<span class="q-chip">贡献 <b>'+q.contrib+'</b></span>'
       + (q.item?'<span class="q-chip">道具 <b>'+esc(q.item)+'</b></span>':'')
       + '</div>';
  }
  h += '</div>';
  /* 操作区：详情 + 领取 */
  h += '<div class="q-card-actions">'
     + '<button class="mini ghost q-detail-btn" data-act="quest-detail" data-qi="'+gi+'">'
     + (open?'收 起':'详 情')+'</button>'
     + '<button class="mini" data-act="do-quest" data-q="'+gi+'"'
     + (!can||left<=0||gameOver()?' disabled':'')+'>领 取</button></div>';
  h += '</div>';
  return h;
}

/* 任务列表整体 HTML */
function questListHtml(){
  var list = questFilteredList();
  var total = list.length;
  var h = '<div class="note">任务分日常、事功、天命三类。点「详情」可展开委托人的原话，'
        + '接取后原话亦会记入事件日志。越高级别的任务奖励越丰，但对身份的要求也越高。</div>';
  h += questTabsHtml(QUEST_TABS, SHEET.qtab||'all');
  if(!total){ h += '<div class="empty">此分类暂无任务。</div>'; return h; }
  var pages = Math.max(1, Math.ceil(total / QUEST_PAGE_SIZE));
  var page = clamp(SHEET.qpage||1, 1, pages);
  SHEET.qpage = page;
  h += '<div class="q-count">共 <b>'+total+'</b> 条任务　第 <b>'+page+'</b>/'+pages+' 页</div>';
  var start = (page-1)*QUEST_PAGE_SIZE;
  var end = Math.min(total, start+QUEST_PAGE_SIZE);
  for(var i=start;i<end;i++){
    h += questCardHtml(list[i].q, list[i].gi);
  }
  if(pages>1){
    h += '<div class="acts" style="justify-content:center;gap:8px;margin-top:12px;">'
       + '<button class="mini ghost" data-act="quest-page" data-p="'+Math.max(1,page-1)+'"'
       + (page<=1?' disabled':'')+' style="flex:0 0 auto;min-width:96px;">上 一 页</button>'
       + '<button class="mini ghost" data-act="quest-page" data-p="'+Math.min(pages,page+1)+'"'
       + (page>=pages?' disabled':'')+' style="flex:0 0 auto;min-width:96px;">下 一 页</button></div>';
  }
  return h;
}

function sectSheetHtml(tab){
  tab = tab || 'rank';
  var h = '<div class="note">宗门以贡献论功行赏。完成宗门任务、每日签到、成就与秘境历练皆可积累贡献，贡献够了自动晋封。职位越高，俸禄与闭关加成越丰。</div>';
  h += tabsHtml(SECT_TABS, tab);
  var rk = sectRank();
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">🏛 身份</div><div class="cv" style="color:'+rk.c+'">'+esc(rk.n)+'</div></div>'
     + '<div class="counter"><div class="cl">📜 贡献</div><div class="cv">'+fmt(S.sect.contrib)+'</div></div>'
     + '<div class="counter"><div class="cl">💎 俸禄/秒</div><div class="cv">'+fmt(rk.pay)+'</div></div></div>';

  if(tab==='rank'){
    h += '<div class="sec-title">👑 职阶阶梯</div><div class="rank-track">';
    for(var i=0;i<SECT_RANKS.length;i++){
      var r=SECT_RANKS[i];
      var cls = i<S.sect.rank ? 'done' : (i===S.sect.rank?'cur':'');
      h += '<div class="rank-step '+cls+'"><span class="rs-n" style="color:'+r.c+'">'+esc(r.n)+'</span>'
         + '<span class="rs-d">'+esc(r.desc)+'</span>'
         + '<span class="rs-c">'+fmt(r.contrib)+'</span></div>';
    }
    h += '</div>';
    h += '<div class="card"><div class="row2"><span>当前俸禄</span><span>💎 '+fmt(rk.pay)+' / 秒（闭关时入账）</span></div>'
       + '<div class="row2"><span>闭关加成</span><span>+'+Math.round(rk.cult*100)+'%</span></div>'
       + '<div class="row2"><span>已解锁</span><span>'+esc(rk.unlocks.join('、'))+'</span></div>';
    var gate = nextRankGate();
    if(gate!==null){
      h += '<div class="row2"><span>距 '+esc(SECT_RANKS[S.sect.rank+1].n)+'</span><span>还需 '+fmt(gate-S.sect.contrib)+' 贡献</span></div>';
      h += '<div class="bar exp" style="margin-top:6px"><i style="width:'+clamp(S.sect.contrib/gate*100,0,100)+'%"></i></div>';
    }
    h += '</div>';
  }
  else if(tab==='quest'){
    h += '<div class="sec-title">📋 宗门任务</div>';
    h += questListHtml();
  }
  else {
    var done = S.daily.last===new Date().toDateString();
    h += '<div class="sec-title">📅 每日签到</div>';
    h += '<div class="card"><div class="t"><span>连续签到</span><span class="tag" style="color:#ffd43b">'+fmt(S.daily.streak||0)+' 日</span></div>'
       + '<div class="d">每日签到可获得灵石与宗门贡献，连签越久奖励越丰。断签则重新计数。</div>'
       + '<div class="m">今日状态：'+(done?'<b style="color:#8ce99a">已签到</b>':'<b style="color:#ffe9a8">未签到</b>')+'</div>'
       + '<div class="acts"><button class="mini" data-act="sect-daily"'+(done||gameOver()?' disabled':'')+'>签 到</button></div></div>';
    var rewards=[200,400,800,1600,3000,6000,12000];
    h += '<div class="sec-title">🎁 连签奖励</div><div class="zone-grid">';
    for(var r2=0;r2<rewards.length;r2++){
      var cur = (S.daily.streak||0)===r2;
      h += '<div class="mon-cell'+(cur?'':' locked')+'"><div class="mc-n">第 '+(r2+1)+' 日</div>'
         + '<div class="mc-s">💎 '+fmt(rewards[r2])+'</div>'
         + '<div class="mc-s">贡献 +'+((r2+1)*5*(r2+1))+'</div></div>';
    }
    h += '</div>';
  }
  /* v1.6 贡献兑换台 */
  if(tab==='shop'){
    h += '<div class="sec-title">🎁 贡献兑换台</div>';
    for(var xi=0;xi<SECT_EXCHANGES.length;xi++){
      var xe=SECT_EXCHANGES[xi];
      var can=S.sect.contrib>=xe[1];
      h += '<div class="card"><div class="t"><span>'+esc(xe[0])+'</span>'
         + '<span class="tag" style="color:'+(can?'#8ce99a':'#ffa8a8')+'">贡献 '+xe[1]+'</span></div>'
         + '<div class="d">'+esc(xe[2])+'</div>'
         + '<div class="acts"><button class="mini" data-act="sect-exchange" data-x="'+xi+'"'
         + (can?'':' disabled')+'>兑 换</button></div></div>';
    }
    h += '<div class="note">贡献来自宗门任务、每日签到、成就与秘境历练；兑换即时入袋。</div>';
  }
  return h;
}

/* ================= 机缘抽卡 ================= */
var lastDrawResults = [];
function doDraw(n){
  if(!S || gameOver()) return;
  var res = drawCards(n);
  if(!res || !res.length) return;
  lastDrawResults = res;
  var best = 0;
  for(var i=0;i<res.length;i++) if(res[i].rar>best) best=res[i].rar;
  toast('祈福完成 · 最高 ' + RARITY[best-1].n, best>=4?'good':'');
  renderHUD(); refreshSheet();
}
function drawSheetHtml(){
  var h = '<div class="note">机缘之地，可遇不可求。单抽 100 灵石，十连 1000 灵石。寻宝罗盘与灵目诀可提升高稀有度概率；10 抽必出稀有以上，50 抽必出史诗以上。</div>';
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">💎 灵石</div><div class="cv">'+fmt(S.stone)+'</div></div>'
     + '<div class="counter"><div class="cl">🎴 已集</div><div class="cv">'+Object.keys(S.cards).length+' / 99</div></div>'
     + '<div class="counter"><div class="cl">🎯 抽卡</div><div class="cv">'+fmt(S.stats.cards)+'</div></div></div>';
  h += '<div class="acts" style="margin-bottom:10px">'
     + '<button class="mini buy" data-act="draw-1"'+(S.stone<100||gameOver()?' disabled':'')+'>单 抽（💎100）</button>'
     + '<button class="mini buy" data-act="draw-10"'+(S.stone<1000||gameOver()?' disabled':'')+'>十 连（💎1000）</button></div>';
  h += '<div id="drawStage">';
  if(lastDrawResults.length){
    for(var i=0;i<lastDrawResults.length;i++){
      var c = lastDrawResults[i];
      var rar = RARITY[clamp(c.rar-1,0,4)];
      h += '<div class="draw-card r'+c.rar+'" style="animation-delay:'+(i*0.07)+'s">'
         + '<div class="dc-ico">'+c.icon+'</div>'
         + '<div class="dc-name" style="color:'+rar.c+'">'+esc(c.name)+'</div>'
         + '<div class="dc-rar" style="color:'+rar.c+'">'+rar.n+'</div>'
         + '<div class="dc-eff">'+esc(c.extra||c.desc)+'</div></div>';
    }
  } else {
    h += '<div class="empty" style="width:100%">尚未祈福。静心凝神，方能感应机缘。</div>';
  }
  h += '</div>';
  /* 机缘收藏 */
  h += '<div class="sec-title">🎴 机缘谱</div>';
  var owned = {};
  for(var k in S.cards) owned[k]=S.cards[k];
  var shown=0;
  h += '<div class="card-grid">';
  for(var c2=0;c2<CARDS.length;c2++){
    var cd=CARDS[c2], nm=cd[0];
    if(!owned[nm]) continue;
    shown++;
    var rar2=RARITY[clamp(parseInt(cd[1],10)-1,0,4)];
    h += '<div class="mini-card"><div class="mc-ico">'+cd[4]+'</div>'
       + '<div class="mc-n">'+esc(nm)+'</div>'
       + '<div class="mc-c" style="color:'+rar2.c+'">'+rar2.n+' ×'+owned[nm]+'</div></div>';
  }
  h += '</div>';
  if(!shown) h += '<div class="empty">机缘谱尚是空白。</div>';
  return h;
}

/* ================= 洞府 ================= */
function caveSheetHtml(){
  var cur = S.cave;
  var h = '<div class="note">开辟洞府可享灵脉滋养：闭关速度大增，并每日产出灵石与防御加成。洞府令可直接开启，无需灵石。</div>';
  h += '<div class="counter-grid">'
     + '<div class="counter"><div class="cl">🏯 洞府</div><div class="cv" style="font-size:16px">'+esc(cur>=0?CAVES[cur].n:'无')+'</div></div>'
     + '<div class="counter"><div class="cl">🎫 令牌</div><div class="cv">'+fmt(S.caveToken||0)+'</div></div>'
     + '<div class="counter"><div class="cl">💎 灵石</div><div class="cv">'+fmt(S.stone)+'</div></div></div>';
  h += '<div class="sec-title">🏯 洞府等级</div>';
  for(var i=0;i<CAVES.length;i++){
    var c=CAVES[i];
    var owned = i<=cur;
    var next = (i===cur+1);
    var canToken = next && (S.caveToken||0)>0;
    var canStone = next && S.stone>=c.cost;
    h += '<div class="card'+(owned?' hl':'')+'"><div class="t"><span>'+(owned?'✅ ':'')+esc(c.n)+'</span>'
       + '<span class="tag" style="color:'+(owned?'#8ce99a':'#ffd43b')+'">'
       + (owned?'已开辟':(canToken?'可用令牌':(canStone?'可开辟':'灵石不足')))+'</span></div>'
       + '<div class="d">'+esc(c.desc)+'</div>'
       + '<div class="m">闭关速度 +'+Math.round(c.exp*100)+'%　💎 '+fmt(c.stone)+'/日　防御 +'+c.def+'</div>';
    if(next){
      h += '<div class="acts">'
         + '<button class="mini" data-act="build-cave"'+((canToken||canStone)&&!gameOver()?'':' disabled')+'>开 辟（💎'+fmt(c.cost)+'）</button>'
         + (S.caveToken>0?'<button class="mini buy" data-act="build-cave-token"'+(gameOver()?' disabled':'')+'>用令牌开启</button>':'')
         + '</div>';
    }
    h += '</div>';
  }
  return h;
}

/* ================= 图鉴 ================= */
var DEX_TABS = [['zone','秘境志'],['mon','妖兽录'],['card','机缘谱'],['achv','成就']];
function dexSheetHtml(tab){
  tab = tab || 'zone';
  var h = tabsHtml(DEX_TABS, tab);
  if(tab==='zone'){
    h += '<div class="note">诸天秘境共 '+ZONES.length+' 处，由小到大分四等。禁地之秘，非大能不可窥。</div>';
    h += '<div class="zone-grid">';
    for(var i=0;i<ZONES.length;i++){
      var z=ZONES[i], un=zoneUnlocked(z), byTok=!un&&zoneByToken(z);
      h += '<div class="mon-cell'+(un?'':' locked')+'">'
         + '<div class="mc-n">🗺 '+esc(z.name)+' <span class="mc-s">'+z.type+'</span></div>'
         + '<div class="mc-s">妖兽 '+z.mobs.length+' 种 · 首领 '+(z.boss?'有':'无')+'</div>'
         + '<div class="mc-sk">修为 +'+fmt(z.cult[0])+'-'+fmt(z.cult[1])+'</div>'
         + '<div class="mc-sk">'+esc(un?'已解锁':(byTok?'可凭秘境令踏入':'需 '+realmName(z.unlock)+'期'))+'</div></div>';
    }
    h += '</div>';
  }
  else if(tab==='mon'){
    var byZone={};
    for(var m=0;m<MONSTERS.length;m++){
      var mn=MONSTERS[m][1];
      if(!byZone[mn]) byZone[mn]=[];
      byZone[mn].push(MONSTERS[m]);
    }
    h += '<div class="note">妖兽图鉴共 '+MONSTERS.length+' 种。每种妖兽都有其成名之技与属性。</div>';
    for(var zid in byZone){
      var z2=zoneById(zid);
      h += '<div class="sec-title">'+esc(z2?z2.name:zid)+'（'+byZone[zid].length+' 种）</div><div class="mon-grid">';
      for(var k=0;k<byZone[zid].length;k++){
        var mo=byZone[zid][k];
        h += '<div class="mon-cell"><div class="mc-n">'+esc(mo[0])+' <span class="mc-s">'+esc(mo[6])+'</span></div>'
           + '<div class="mc-s">攻 '+fmt(mo[2])+' · 防 '+fmt(mo[3])+' · 气血 '+fmt(mo[4])+'</div>'
           + '<div class="mc-sk">'+esc(mo[7])+'</div></div>';
      }
      h += '</div>';
    }
  }
  else if(tab==='card'){
    h += '<div class="note">机缘共 '+CARDS.length+' 种，分凡、灵、宝、仙、神五品。集齐可成大道。</div>';
    h += '<div class="card-grid">';
    for(var c=0;c<CARDS.length;c++){
      var cd=CARDS[c], n2=cd[0], got=S.cards[n2]||0;
      var rr=RARITY[clamp(parseInt(cd[1],10)-1,0,4)];
      h += '<div class="mini-card" style="'+(got?'':'opacity:.42')+'">'
         + '<div class="mc-ico">'+(got?cd[4]:'❔')+'</div>'
         + '<div class="mc-n">'+esc(got?n2:'未 遇')+'</div>'
         + '<div class="mc-c" style="color:'+rr.c+'">'+(got?rr.n+' ×'+got:rr.n)+'</div></div>';
    }
    h += '</div>';
  }
  else {
    h += '<div class="note">成就共 '+ACHIEVEMENTS.length+' 项。达成即得灵石与贡献。</div>';
    for(var a=0;a<ACHIEVEMENTS.length;a++){
      var ach=ACHIEVEMENTS[a], done=S.achv.indexOf(a)>=0;
      h += '<div class="card"><div class="t"><span>'+(done?'🏅 ':'🔒 ')+esc(ach[0])+'</span>'
         + '<span class="tag" style="color:'+(done?'#ffd43b':'#9aa5b1')+'">'+(done?'已达成':'未达成')+'</span></div>'
         + '<div class="d">'+esc(ach[1])+'</div>'
         + '<div class="m">奖励 💎'+fmt(ach[4])+(ach[5]?'　贡献 +'+ach[5]:'')+(ach[6]?'　'+esc(ach[6])+'×1':'')+'</div></div>';
    }
  }
  return h;
}

/* ================= 事件绑定 ================= */
var BLOCK_WHEN_OVER = {'close-sheet':1, 'restart':1, 'reroll':1, 'start-begin':1, 'save':1};
document.addEventListener('click', function(e){
  var el = e.target;
  while(el && el !== document && !(el.getAttribute && el.getAttribute('data-act'))) el = el.parentNode;
  if(!el || el === document) return;
  var act = el.getAttribute('data-act');
  if(!act) return;
  /* v1.9.1 审计修复 #2：抉择弹窗遮罩可点 = 暂不抉择。
     注意这段必须放在 CHOICE_OPEN 的屏蔽逻辑之前 —— 否则遮罩上的
     data-act 会被「屏蔽一切其它交互」的规则拦掉。
     事件委托是「向上找 data-act」，所以点击弹窗内部正文也会一路找到遮罩 ——
     必须显式区分「点在关闭按钮上」与「点在遮罩空白处」。 */
  if(typeof CHOICE_OPEN !== 'undefined' && CHOICE_OPEN){
    if(act==='choice-dismiss'){
      var isBackdrop = (el.id==='choiceOverlay');
      var inBox = !!(el.closest && el.closest('.choice-box'));
      if(isBackdrop && !inBox){
        if(typeof dismissChoice==='function') dismissChoice();
      }
      return;
    }
    if(act!=='choice-pick') return;
  }
  if(S && gameOver() && !BLOCK_WHEN_OVER[act]) return;

  switch(act){
    case 'reroll':
      pendingRoot = rollRoot();
      $('#rootPreview').textContent = pendingRoot.t + '（修炼 +' + pct(pendingRoot.rate) + '，渡劫 +' + pct(pendingRoot.trib) + '）';
      break;
    case 'start-begin': {
      var nm = ($('#nameInput').value||'').trim().slice(0,8) || randomName();
      var rt = pendingRoot || rollRoot();
      pendingRoot = rt;
      S = newState(nm, rt);
      S.difficulty = START_DIFF;   /* v1.6 入道难度 */
      $('#startOverlay').classList.remove('show');
      /* v1.9.1 审计修复 #17 配套：开局要清掉上一局的渲染签名，
         否则 HUD 会因为「签名相同」而跳过写入，停留在旧存档的内容上。 */
      HUD_SIG_ROOT = ''; HUD_SIG_HINT = '';
      log('你睁开双眼，云雾缭绕，此身已是 <b>'+rt.t+'</b>。','lore');
      log('师父留下四字箴言：「闭关苦修，下山历练。」','sys');
      log('当前境界：<b>'+stageName()+'</b>　寿元 80 年　💎 30 灵石','sys');
      renderHUD(); saveGame(true);
      break; }
    case 'toggle-cultivate': toggleCultivate(); if(typeof guideAdvance==='function' && S && S.guideStep===1) guideAdvance(); renderHUD(); break;
    case 'break': tryBreak(); if(typeof guideAdvance==='function' && S && S.guideStep===2) guideAdvance(); renderHUD(); break;
    case 'open': {
      var k = el.getAttribute('data-sheet');
      if(k==='market')   openSheet('market', marketSheetHtml('all'), '坊市 · 通宝阁', 'all');
      else if(k==='alchemy') openSheet('alchemy', alchemySheetHtml('pill'), '丹房 · 炼器', 'pill');
      else if(k==='bag')   openSheet('bag', bagSheetHtml('all'), '储物袋', 'all');
      else if(k==='zones') openSheet('zones', zoneSheetHtml('all'), '秘境历练', 'all');
      else if(k==='arts')  openSheet('arts', artsSheetHtml('all'), '藏经阁', 'all');
      else if(k==='sect')  { SHEET.qtab='all'; SHEET.qopen=-1; SHEET.qpage=1;
                           openSheet('sect', sectSheetHtml('rank'), '宗门 · '+sectRank().n, 'rank'); }
      else if(k==='draw')  { lastDrawResults=[]; openSheet('draw', drawSheetHtml(), '机缘 · 祈福抽卡'); }
      else if(k==='cave')  openSheet('cave', caveSheetHtml(), '洞府 · 开辟福地');
      else if(k==='dex')   openSheet('dex', dexSheetHtml('zone'), '图鉴 · 万物志', 'zone');
      else if(k==='evlog') openSheet('evlog', eventLogSheetHtml('all'), '岁月 · 事件年鉴', 'all');
      else if(k==='foundation') openSheet('foundation', foundationSheetHtml(), '道基 · 升级点滋养');
      else if(k==='world') { SHEET.tab='map'; openSheet('world', worldSheetHtml('map'), '大世界 · 五域舆图', 'map'); }
      break; }
    case 'tab': {
      var t = el.getAttribute('data-t');
      SHEET.tab = t;
      if(t!=='quest'){ SHEET.qopen = -1; }
      refreshSheet();
      break; }
    case 'close-sheet': closeSheet(); break;
    case 'buy': buyItem(parseInt(el.getAttribute('data-i'),10)); break;
    case 'use-item': useItem(parseInt(el.getAttribute('data-i'),10)); break;
    /* v1.5 批量操作：×10 购买与 ×5 连服（useItem 内部自会拒绝不可用/已空） */
    case 'buy10': buyItem(parseInt(el.getAttribute('data-i'),10), 10); break;
    case 'use-item5': {
      var bi = parseInt(el.getAttribute('data-i'),10);
      for(var u5=0; u5<5; u5++){
        var before = itemCount(bi);
        if(before<=0 || gameOver()) break;
        useItem(bi);
        if(itemCount(bi)===before) break;   /* 本次未消耗 = 条件不符，即停 */
      }
      break; }
    case 'equip': equipItem(parseInt(el.getAttribute('data-id'),10)); break;
    case 'unequip': unequipItem(parseInt(el.getAttribute('data-id'),10)); break;
    case 'equip-best': equipBest(); break;
    case 'craft': craftRecipe(parseInt(el.getAttribute('data-r'),10)); break;
    case 'forge': forgeEquip(parseInt(el.getAttribute('data-r'),10)); break;
    case 'learn-art': learnArt(parseInt(el.getAttribute('data-a'),10)); break;
    case 'up-art': upgradeArt(parseInt(el.getAttribute('data-a'),10)); break;
    case 'do-quest': doQuest(parseInt(el.getAttribute('data-q'),10)); break;
    case 'quest-tab': {
      var qt = el.getAttribute('data-qt');
      SHEET.qtab = qt || 'all';
      SHEET.qpage = 1;
      SHEET.qopen = -1;
      refreshSheet();
      break; }
    case 'quest-detail': {
      /* 就地展开/收起该条任务的台词，不关闭弹层、不跳走 */
      var qi = parseInt(el.getAttribute('data-qi'),10);
      SHEET.qopen = (SHEET.qopen === qi) ? -1 : qi;
      /* 保持滚动位置：openSheet 会重置 scrollTop，展开长台词时不应把用户弹回顶部 */
      var sb = $('#sheetBody');
      var keep = sb ? sb.scrollTop : 0;
      refreshSheet();
      var sb2 = $('#sheetBody');
      if(sb2) sb2.scrollTop = keep;
      break; }
    case 'quest-page': {
      var pg = parseInt(el.getAttribute('data-p'),10);
      if(isFinite(pg) && pg>0){ SHEET.qpage = pg; SHEET.qopen = -1; refreshSheet(); }
      break; }
    case 'sect-daily': {
      var r = sectDaily();
      if(r){ toast('签到成功 · 连续 '+r.streak+' 日', 'good'); renderHUD(); refreshSheet(); saveGame(true); }
      break; }
    case 'build-cave': buildCave(); break;
    case 'build-cave-token': buildCave(true); break;
    case 'draw-1': doDraw(1); break;
    case 'draw-10': doDraw(10); break;
    case 'adv-start': closeSheet(); if(typeof guideAdvance==='function' && S && S.guideStep===3) guideAdvance(); startAdventure(el.getAttribute('data-z')); break;
    case 'adv-burst': advBurst(); break;
    case 'adv-burst3': advBurst3(); break;
    case 'adv-flee': advFlee(); break;
    case 'save': saveGame(false); renderHUD(); toast('进度已记下', 'good'); break;
    case 'restart': resetGame(); break;
    /* v1.2：抉择事件 —— 玩家拍板 */
    case 'choice-pick': {
      if(typeof pickChoice === 'function') pickChoice(parseInt(el.getAttribute('data-i'),10));
      break; }
    /* v1.9.1 审计修复 #2：抉择弹窗的「暂不抉择」出口（关闭按钮 / 遮罩点击） */
    case 'choice-dismiss': {
      if(typeof dismissChoice === 'function') dismissChoice();
      break; }
    case 'up-foundation': {
      if(typeof upgradeFoundation === 'function') upgradeFoundation(el.getAttribute('data-k'));
      break; }
    /* v1.4：大世界五域舆图 / 门派志 / 天下任务 / 人物志 */
    case 'world-tab': {
      var wt = el.getAttribute('data-t') || 'map';
      SHEET.tab = wt; WORLD_VIEW.detail = ''; WORLD_VIEW.sect = '';
      WORLD_VIEW.page.sects = 1; WORLD_VIEW.page.quests = 1; WORLD_VIEW.page.npcs = 1;
      openSheet('world', worldSheetHtml(wt), worldTitle(wt), wt);
      break; }
    case 'world-region': {
      WORLD_VIEW.region = el.getAttribute('data-r') || 'all';
      WORLD_VIEW.detail = ''; WORLD_VIEW.sect = ''; WORLD_VIEW.npcFilter = '';
      WORLD_VIEW.qtier = 'all';
      WORLD_VIEW.page.sects = 1; WORLD_VIEW.page.quests = 1; WORLD_VIEW.page.npcs = 1;
      refreshSheet();
      break; }
    case 'world-qkind': {
      /* worldTabs 统一用 data-t 承载键值（v1.5 修复：此前误读 data-q，主线/支线筛选一直失效） */
      WORLD_VIEW.qkind = el.getAttribute('data-t') || 'all';
      WORLD_VIEW.page.quests = 1; WORLD_VIEW.detail = '';
      refreshSheet();
      break; }
    case 'world-page': {
      var wkey = el.getAttribute('data-w') || 'sects';
      if(!WORLD_VIEW.page[wkey]) WORLD_VIEW.page[wkey] = 1;
      WORLD_VIEW.page[wkey] = parseInt(el.getAttribute('data-p'),10) || 1;
      WORLD_VIEW.detail = '';
      refreshSheet();
      break; }
    case 'world-sect': {
      WORLD_VIEW.detail = el.getAttribute('data-s') || '';
      /* v1.6 拜山：首次到访该门派，声望 +5 并得一份见面礼 */
      if(WORLD_VIEW.detail && S && S.worldSeen && !S.worldSeen[WORLD_VIEW.detail]){
        S.worldSeen[WORLD_VIEW.detail]=1;
        addSectRep(WORLD_VIEW.detail, 5);
        var gift=60+Math.floor(Math.random()*90);
        S.stone+=gift; S.stats.stones+=gift;
        toast('⛰ 首次拜山 '+esc(worldSectName(WORLD_VIEW.detail))+'，获赠 '+gift+' 灵石见面礼','good');
        if(typeof sfxPlay==='function') sfxPlay('quest');
        renderHUD();
      }
      refreshSheet();
      break; }
    case 'world-region-info': {
      WORLD_VIEW.detail = 'r' + (el.getAttribute('data-r') || '');
      refreshSheet();
      break; }
    case 'world-back': {
      WORLD_VIEW.detail = '';
      refreshSheet();
      break; }
    case 'world-goto': {
      var gt = el.getAttribute('data-w') === 'npcs' ? 'npcs' : 'quests';
      WORLD_VIEW.sect = el.getAttribute('data-s') || '';
      WORLD_VIEW.detail = '';
      WORLD_VIEW.page[gt] = 1;
      SHEET.tab = gt;
      openSheet('world', worldSheetHtml(gt), worldTitle(gt), gt);
      break; }
    case 'world-track': {
      worldToggleTrack(el.getAttribute('data-q'));
      refreshSheet();
      break; }
    case 'world-npc': {
      worldToggleNpc(el.getAttribute('data-n'));
      refreshSheet();
      break; }
    case 'world-clear-sect': {
      /* 「清除」一键清空全部任务筛选（门派 / 人物 / 难度），避免残留筛选让列表看似为空 */
      WORLD_VIEW.sect = '';
      WORLD_VIEW.npcFilter = '';
      WORLD_VIEW.qtier = 'all';
      refreshSheet();
      break; }
    /* v1.5：快捷键总览与存档管理入口 */
    case 'open-keys': openSheet('keys', keysSheetHtml(), '修行指南 · 快捷键'); break;
    case 'open-saves': openSheet('saves', saveSheetHtml(), '玉简 · 存档管理'); break;
    case 'save-to': {
      var st = clamp(parseInt(el.getAttribute('data-slot'),10)||1,1,3);
      S.saveSlot = st;
      saveGame(true);
      toast('已写入 '+st+' 号玉简槽','good');
      refreshSheet();
      break; }
    case 'load-slot': {
      var lt = clamp(parseInt(el.getAttribute('data-slot'),10)||1,1,3);
      S.saveSlot = lt;
      if(loadGame()){
        /* v1.9.1 审计修复 #17 配套：读档后清签名，强制 HUD 重写一次 */
        HUD_SIG_ROOT = ''; HUD_SIG_HINT = '';
        renderHUD(); closeSheet(); saveGame(true); toast('已恢复 '+lt+' 号槽的记录','good');
      }
      else { toast('该槽读取失败','bad'); }
      break; }
    case 'save-export': {
      var io=document.getElementById('saveIO');
      if(io){ io.value=exportSaveText(); io.select(); toast('玉简明文已生成，请复制保存','good'); }
      break; }
    case 'save-import': {
      var io2=document.getElementById('saveIO');
      if(io2) importSave(io2.value);
      break; }
    /* v1.5.2 音效 */
    case 'toggle-sound': {
      S.soundMuted=!S.soundMuted;
      saveGame(true);
      if(typeof syncSoundHud==='function') syncSoundHud();
      toast(S.soundMuted?'音效已静音':'音效已开启','sys');
      if(typeof refreshSheet==='function') refreshSheet();
      break; }
    case 'sfx-test': {
      var sn=el.getAttribute('data-n');
      if(typeof sfxPlay==='function') sfxPlay(sn);
      break; }
    case 'open-sound': {
      openSheet('sound', soundSheetHtmlV18(), '闻声 · 音效与音景');
      break; }
    case 'open-guide': {
      openSheet('guide', guideSheetHtml(), '修行指南 · 入门');
      break; }
    /* v1.6 难度选择 */
    case 'set-diff': {
      var dd=el.getAttribute('data-d');
      if(dd==='easy'||dd==='normal'||dd==='hard'){
        START_DIFF=dd;
        var rows=document.querySelectorAll('#diffRow .mini');
        for(var di=0;di<rows.length;di++){
          var on=rows[di].getAttribute('data-d')===dd;
          rows[di].className='mini'+(on?' diff-on':' ghost');
        }
        if(typeof sfxPlay==='function') sfxPlay('click');
      }
      break; }
    /* v1.6 门派供奉（灵石换声望） */
    case 'sect-donate': {
      var sid2=el.getAttribute('data-s');
      if(S && !gameOver()){
        if(S.stone<500){ toast('灵石不足 500，无以为敬','bad'); }
        else{
          S.stone-=500; S.stats.stonesSpent=(S.stats.stonesSpent||0)+500;
          addSectRep(sid2,3);
          log('你向'+esc(worldSectName(sid2))+'供奉 500 灵石，香火心意，聊表寸诚。','sect');
          if(typeof sfxPlay==='function') sfxPlay('buy');
          renderHUD(); refreshSheet();
        }
      }
      break; }
    /* v1.6 宗门贡献兑换 */
    case 'sect-exchange': {
      sectExchange(parseInt(el.getAttribute('data-x'),10));
      break; }
    /* v1.6 NPC 论道（灵石换好感） */
    case 'npc-chat': {
      var nid=el.getAttribute('data-n');
      if(S && !gameOver()){
        if(S.stone<100){ toast('灵石不足 100，无以设茶','bad'); }
        else if(bagFull()){ toast('储物袋已满','bad'); }
        else{
          S.stone-=100; S.stats.stonesSpent=(S.stats.stonesSpent||0)+100;
          S.npcFavor[nid]=clamp((S.npcFavor[nid]||0)+8,0,100);
          if(typeof sfxPlay==='function') sfxPlay('quest');
          toast('与'+esc(el.getAttribute('data-name')||'此人')+'论道半日，交情渐深（好感 '+S.npcFavor[nid]+'）','good');
          renderHUD(); refreshSheet(); saveGame(true);
        }
      }
      break; }
    /* v1.6 舆图事件点：行脚商人 / 古迹寻宝 */
    case 'world-spot': {
      var sp=el.getAttribute('data-e');
      if(sp==='peddler'){
        if(!S.pedRoll || S.pedRoll.year!==S.year){
          /* 行脚商人按年份换货：物品种类固定三样，价格随年景浮动 */
          S.pedRoll={year:S.year, p0:60+(S.year%7)*8, p1:90+(S.year%5)*10, p2:120+(S.year%3)*20};
        }
        openSheet('peddler', peddlerSheetHtml(), '行脚商人 · 走南闯北');
      } else if(sp==='treasure'){
        var now=Date.now();
        if(S.lastTreasure && now-S.lastTreasure<60000){
          toast('古迹刚刚被翻过，且歇一炷香再来','bad');
        } else {
          S.lastTreasure=now;
          var gain=120+Math.floor(Math.random()*220);
          S.stone+=gain; S.stats.stones+=gain;
          var roll=Math.random();
          if(roll<0.18 && typeof rollCard==='function' && typeof applyCard==='function'){
            var rc=rollCard(0.05);
            applyCard(rc.idx);
            log('你在古迹石龛里翻出一枚旧匣，匣中藏着一桩机缘。','lore');
          } else {
            log('你在古迹断墙下寻得 '+gain+' 灵石，许是前人散落的。','item');
          }
          if(typeof sfxPlay==='function') sfxPlay('buy');
          renderHUD(); saveGame(true);
        }
      }
      break; }
    case 'peddler-buy': {
      var pi=parseInt(el.getAttribute('data-p'),10);
      var pr=(S.pedRoll||{}), price=[pr.p0,pr.p1,pr.p2][pi];
      var names=['聚气丹','回春丹','神行丹'], iname=names[pi];
      var iix=ITEM_INDEX[iname];
      if(price && iix!==undefined && S && !gameOver()){
        if(S.stone<price){ toast('灵石不足','bad'); }
        else if(bagFull()){ toast('储物袋已满','bad'); }
        else{
          S.stone-=price; S.stats.stonesSpent=(S.stats.stonesSpent||0)+price;
          addItem(iix,1);
          log('你以 '+price+' 灵石向行脚商人买得 '+ITEMS[iix][1]+iname+'。','item');
          if(typeof sfxPlay==='function') sfxPlay('buy');
          renderHUD(); refreshSheet();
        }
      }
      break; }
    /* v1.6 大字号档 */
    case 'toggle-font': {
      S.bigFont=!S.bigFont;
      saveGame(true);
      if(typeof document!=='undefined' && document.documentElement){
        document.documentElement.classList.toggle('big-font', !!S.bigFont);
      }
      toast(S.bigFont?'字号已放大':'字号已恢复','sys');
      refreshSheet();
      break; }
    /* v1.5 新手引导 */
    case 'guide-skip': {
      S.guideStep=4;
      saveGame(true);
      syncGuideBar();
      toast('引导已收起，愿仙途顺遂','sys');
      break; }
    case 'open-tracked': {
      WORLD_VIEW.detail=''; WORLD_VIEW.sect=''; WORLD_VIEW.npcFilter='';
      SHEET.tab='quests';
      openSheet('world', worldSheetHtml('quests'), worldTitle('quests'), 'quests');
      break; }
    case 'world-goto-npc': {
      WORLD_VIEW.npcFilter = el.getAttribute('data-npc') || '';
      WORLD_VIEW.sect=''; WORLD_VIEW.detail='';
      WORLD_VIEW.page.quests=1;
      SHEET.tab='quests';
      openSheet('world', worldSheetHtml('quests'), worldTitle('quests'), 'quests');
      break; }
    case 'world-qtier': {
      WORLD_VIEW.qtier = el.getAttribute('data-t') || 'all';
      WORLD_VIEW.page.quests = 1; WORLD_VIEW.detail='';
      refreshSheet();
      break; }
    /* v1.4：年鉴分页 */
    case 'ev-page': {
      var ep = parseInt(el.getAttribute('data-p'),10);
      if(isFinite(ep) && ep>0){
        if(el.getAttribute('data-w')==='next') SHEET.nextpage = ep;
        else SHEET.evpage = ep;
        refreshSheet();
      }
      break; }
    /* v1.4：3D 舆图控制 */
    case 'w3d-mode': {
      WORLD_VIEW.mode = (WORLD_VIEW.mode==='3d') ? '2d' : '3d';
      refreshSheet();
      break; }
    case 'w3d-reset': {
      WORLD_VIEW.rx = 58; WORLD_VIEW.ry = 0; WORLD_VIEW.zoom = 1;
      if(typeof w3dApply==='function') w3dApply();
      break; }
    case 'w3d-spin': {
      if(typeof w3dToggleSpin==='function') w3dToggleSpin();
      break; }
    /* ================= v1.8 新增内容 ================= */
    /* 法宝：祭出 / 收起 / 立刻发动 */
    case 'treasure-equip': {
      if(typeof treasureEquip==='function') treasureEquip(el.getAttribute('data-id'));
      break; }
    case 'treasure-fire': {
      if(typeof fireTreasure==='function') fireTreasure();
      break; }
    /* 秘境深探一层 */
    case 'zone-descend': {
      if(typeof zoneDescend==='function') zoneDescend(el.getAttribute('data-z'));
      break; }
    /* 轮回：转世重修 / 兑换天赋 */
    case 'reincarnate': {
      if(typeof doReincarnate==='function') doReincarnate();
      break; }
    case 'reinc-buy': {
      if(typeof reincBuy==='function') reincBuy(el.getAttribute('data-id'));
      break; }
    /* 任务日志 */
    case 'open-tasklog': {
      openSheet('tasklog', taskLogSheetHtml(), '任务日志 · 往事如烟');
      break; }
    /* 书信 */
    case 'open-letters': {
      openSheet('letters', letterSheetHtml(), '信匣 · 五域来鸿');
      break; }
    case 'letter-read': {
      if(typeof letterRead==='function') letterRead(parseInt(el.getAttribute('data-i'),10));
      break; }
    /* 悬赏榜 */
    case 'open-bounty': {
      openSheet('bounty', bountySheetHtml(), '悬赏榜 · 江湖缉令');
      break; }
    case 'bounty-claim': {
      if(typeof bountyClaim==='function') bountyClaim(parseInt(el.getAttribute('data-i'),10));
      break; }
    /* 轮回面板 */
    case 'open-reinc': {
      openSheet('reinc', reincSheetHtml(), '轮回 · 转世与宿慧');
      break; }
    /* 套装面板 */
    case 'open-sets': {
      openSheet('sets', setSheetHtml(), '套装 · 同源法宝');
      break; }
    /* 法宝面板 */
    case 'open-treasure': {
      openSheet('treasure', treasureSheetHtml(), '法宝 · 祭出与灵光');
      break; }
    /* 放弃任务 */
    case 'task-abandon': {
      if(typeof abandonTask==='function') abandonTask(el.getAttribute('data-q'), el.getAttribute('data-n'));
      break; }
    /* v1.9.1 审计修复 #11：世界任务「了结」 —— 补齐任务三态的完成态 */
    case 'task-done': {
      if(typeof worldQuestComplete==='function') worldQuestComplete(el.getAttribute('data-q'), el.getAttribute('data-n'));
      break; }
    /* 背景乐 / 环境音 */
    case 'toggle-music': {
      if(typeof musicToggle==='function') musicToggle();
      break; }
    case 'toggle-amb': {
      if(typeof ambToggle==='function') ambToggle();
      break; }
    /* 界面密度 */
    case 'set-density': {
      var dd2=el.getAttribute('data-d');
      if(dd2==='auto'||dd2==='compact'||dd2==='wide'||dd2==='cinema'){
        S.density=dd2;
        if(document.documentElement){
          document.documentElement.classList.remove('dense-compact','dense-wide','dense-cinema');
          if(dd2!=='auto') document.documentElement.classList.add('dense-'+dd2);
        }
        saveGame(true);
        toast('界面密度：'+({auto:'自动',compact:'紧凑',wide:'宽屏',cinema:'影院'})[dd2],'sys');
        refreshSheet();
      }
      break; }
  }
});
/* v1.6 音量滑杆：range 的 change 事件 */
document.addEventListener('change', function(e){
  var el=e.target;
  if(el && el.getAttribute && el.getAttribute('data-act')==='sound-vol'){
    S.soundVol=clamp(safe(parseFloat(el.value),0.6),0,1);
    if(AUDIO && AUDIO.master) AUDIO.master.gain.value=soundVol();
    saveGame(true);
    toast('音量 '+Math.round(S.soundVol*100)+'%','sys');
  }
});
document.addEventListener('keydown', function(e){
  if(e.target && e.target.tagName==='INPUT') return;
  var k = e.key;
  /* v1.5：抉择弹窗是模态层，数字键 1/2/3 直接对应选项快选
     v1.9.1 审计修复 #2：补 ESC 分支 —— 此前抉择弹窗**没有任何关闭路径**
     （ESC 无效、遮罩不可点、无关闭按钮），玩家一旦遇到异常文案就只能刷新页面、
     丢失全部进度。而快捷键总览面板却写着「按 Esc 随时回来」，文档与实现完全不符。 */
  if(typeof CHOICE_OPEN !== 'undefined' && CHOICE_OPEN){
    if(k==='Escape' || k==='Esc'){
      e.preventDefault();
      if(typeof dismissChoice==='function') dismissChoice();
      return;
    }
    if(k==='1'||k==='2'||k==='3'){
      e.preventDefault();
      if(typeof pickChoice === 'function') pickChoice(parseInt(k,10)-1);
    }
    return;
  }
  if(!S || gameOver()) return;
  /* 弹层打开时：Tab 走焦点陷阱（无障碍），Esc 关闭弹层
     v1.9.1 审计修复 #4：ESC 键此前对所有面板完全失效，
     而快捷键总览明确承诺了此功能。 */
  if(SHEET.key){
    if(k==='Escape' || k==='Esc'){
      e.preventDefault();
      closeSheet();
      return;
    }
    if(k==='Tab' && typeof trapSheetFocus==='function') trapSheetFocus(e);
    return;
  }
  /* v1.2：抉择弹窗打开时不响应快捷键（1/2 键恰好是选项序号，
     但与「闭关」「历练」快捷键冲突，误触会直接替玩家做决定） */
  /* v1.5：问号键弹出快捷键总览 */
  if(k==='?'){ e.preventDefault(); openSheet('keys', keysSheetHtml(), '修行指南 · 快捷键'); return; }
  if(k===' ' || k==='1'){ e.preventDefault(); toggleCultivate(); }
  else if(k==='2'){ e.preventDefault(); openSheet('zones', zoneSheetHtml('all'), '秘境历练', 'all'); }
  else if(k==='3'){ e.preventDefault(); openSheet('market', marketSheetHtml('all'), '坊市 · 通宝阁', 'all'); }
  else if(k==='4'){ e.preventDefault(); openSheet('alchemy', alchemySheetHtml('pill'), '丹房 · 炼器', 'pill'); }
  else if(k==='5'){ e.preventDefault(); openSheet('bag', bagSheetHtml('all'), '储物袋', 'all'); }
  else if(k==='6'){ e.preventDefault(); openSheet('arts', artsSheetHtml('all'), '藏经阁', 'all'); }
  else if(k==='7'){ e.preventDefault(); openSheet('sect', sectSheetHtml('rank'), '宗门 · '+sectRank().n, 'rank'); }
  else if(k==='8'){ e.preventDefault(); lastDrawResults=[]; openSheet('draw', drawSheetHtml(), '机缘 · 祈福抽卡'); }
  else if(k==='9'){ e.preventDefault(); openSheet('foundation', foundationSheetHtml(), '道基 · 升级点滋养'); }
  else if(k==='0'){ e.preventDefault(); SHEET.tab='map'; openSheet('world', worldSheetHtml('map'), worldTitle('map'), 'map'); }
  else if(k==='Enter'){
    /* 焦点在按钮上时，浏览器会再派发一次默认 click → 双重触发。
       故仅在焦点不在可点击元素上时才响应，并阻止默认行为。 */
    var ae = document.activeElement;
    if(ae && (ae.tagName==='BUTTON' || ae.tagName==='A' || ae.tagName==='INPUT')) return;
    e.preventDefault();
    tryBreak();
  }
});

/* ================= 主循环 ================= */
var lastT = Date.now();
function loop(){
  var now = Date.now();
  var dt = Math.min(1, (now-lastT)/1000);
  lastT = now;
  if(S && !S.dead && !S.win){
    /* v1.2：抉择弹窗打开时暂停岁月流逝 —— 否则玩家在权衡利弊时
       寿元仍在消耗、还会连触发后续事件，弹窗一关就发现年份翻了好几页。 */
    var choosing = (typeof currentChoice === 'function') && !!currentChoice();
    if(!choosing){
      cultivateTick(dt);
      /* 年度事件结算：闭关消耗的寿元推进年份后触发 */
      syncYearAndEvents();
    }
    /* 事件产生的提示与成就检查在 UI 层消费（引擎层不直接依赖 UI 函数） */
    drainYearToasts();
    renderHUD();
    /* v1.2：抉择事件弹窗（队列非空时弹出，等玩家拍板） */
    if(typeof renderChoice === 'function') renderChoice();
  }
  /* 悬浮闭关按钮贴底座校准：底座高度随突破条出现/消失而变，需每帧跟随 */
  layoutCultFab();
}
function startLoops(){
  clearInterval(tickTimer);
  tickTimer = setInterval(loop, 200);
  clearInterval(saveTimer);
  saveTimer = setInterval(function(){ if(S && !S.dead && !S.win) saveGame(true); }, 5000);
}
/* 停止所有周期性定时器（死亡 / 飞升 / 重开时调用）。
   tickTimer / saveTimer 定义在 UI 层，引擎层的 die / winGame 通过本函数清理，
   避免终局后定时器仍在空转（每 200ms 一次 DOM 写入）。 */
function stopAllTimers(){
  if(typeof tickTimer !== 'undefined' && tickTimer){ clearInterval(tickTimer); tickTimer = null; }
  if(typeof saveTimer !== 'undefined' && saveTimer){ clearInterval(saveTimer); saveTimer = null; }
  if(typeof advTimer !== 'undefined' && advTimer){ clearInterval(advTimer); advTimer = null; }
}
function randomName(){
  var a=['云','墨','青','玄','白','离','洛','孤','烬','霜','照','归','问','慕','沉'];
  var b=['渊','尘','玄','行','歌','舟','白','寒','岚','霄','云','生','风','卿','眠'];
  return pick(a)+pick(b);
}

/* ================= 启动 ================= */
function boot(){
  buildCardPools();
  pendingRoot = rollRoot();
  $('#rootPreview').textContent = pendingRoot.t + '（修炼 +' + pct(pendingRoot.rate) + '，渡劫 +' + pct(pendingRoot.trib) + '）';
  $('#nameInput').value = randomName();
  /* 版本号：统一由 GAME_VERSION 常量驱动 */
  var vt = $('#verTag');
  if(vt) vt.textContent = GAME_VERSION;
  var sv = $('#startVer');
  if(sv) sv.textContent = GAME_VERSION;
  /* v1.8：氛围底层（星尘粒子） */
  if(typeof v18Ambient==='function') v18Ambient();
  if(loadGame()){
    $('#startOverlay').classList.remove('show');
    /* v1.8：恢复界面密度与字号档 */
    applyDisplayPrefs();
    if(S.dead || S.win){
      log('往事历历在目——此世修行，已然落幕。','lore');
      renderHUD(); showEndV18(S.win);
    } else {
      log('你从长眠中醒来，往事历历在目——当前境界 <b>'+stageName()+'</b>。','lore');
      renderHUD();
    }
    /* v1.8：背景乐 / 环境音（需用户手势才能起 AudioContext，故延后到首次交互） */
    if(typeof armAudioAfterGesture==='function') armAudioAfterGesture();
  } else {
    $('#startOverlay').classList.add('show');
  }
  syncCultFab(false);
  layoutCultFab();
  startLoops();
}
/* v1.8：把「界面密度 / 大字号」偏好写回 DOM */
function applyDisplayPrefs(){
  if(typeof document==='undefined' || !document.documentElement) return;
  var d = (S && S.density) ? S.density : 'auto';
  document.documentElement.classList.remove('dense-compact','dense-wide','dense-cinema');
  if(d && d!=='auto') document.documentElement.classList.add('dense-'+d);
  document.documentElement.classList.toggle('big-font', !!(S && S.bigFont));
}
/* v1.8：首次用户手势后再启动背景乐 / 环境音（浏览器自动播放策略要求） */
function armAudioAfterGesture(){
  if(typeof document==='undefined') return;
  var done=false;
  function kick(){
    if(done) return; done=true;
    if(S && !S.musicMuted && typeof bgmStart==='function') bgmStart();
    if(S && !S.ambMuted && typeof ambStart==='function') ambStart();
    document.removeEventListener('pointerdown',kick,true);
    document.removeEventListener('keydown',kick,true);
  }
  document.addEventListener('pointerdown',kick,true);
  document.addEventListener('keydown',kick,true);
}
/* 视口尺寸变化（旋转 / 软键盘 / 地址栏收起）后重新校准悬浮按钮位置 */
document.addEventListener('resize', layoutCultFab);
document.addEventListener('orientationchange', layoutCultFab);
/* #app 纵向滚动时同步悬浮按钮（它是 position:fixed，需跟随槽位） */
document.addEventListener('scroll', layoutCultFab, true);
/* v1.6 修复：boot 须在全部 script（audio/ui_world 等）执行完后再跑。
   否则带档启动时 renderHUD 会调到尚未初始化的 GUIDE_TIPS/WORLD_VIEW 并中断后续脚本。 */
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ boot(); });
else setTimeout(function(){ boot(); },0);
