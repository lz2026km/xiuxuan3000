/* ================================================================
   修仙模拟器 · UI 层 v1.2：抉择弹窗 / 永久特质 / 天象 / 事件链
   ------------------------------------------------------------
   v1.2 新增四类机制的界面呈现：
     · 抉择事件 —— 全屏模态弹窗，2-3 个选项，风险收益明示
     · 永久特质 —— HUD 芯片 + 年鉴「印记」页
     · 天象     —— HUD 芯片 + 年鉴「天象」页
     · 事件链   —— HUD 芯片 + 年鉴「因缘」页（链进度）

   与引擎层的通信只走两个通道：
     · queueChoice / currentChoice / commitChoice（抉择）
     · traitList / currentWeather / chainState（只读）
   ================================================================ */

/* ---------------- 抉择弹窗 ---------------- */
/* 是否正在展示抉择弹窗（避免与普通 sheet 弹层打架） */
var CHOICE_OPEN = false;

/* 抉择模态框的 DOM 容器（懒建，避免每次重建整个页面） */
function choiceOverlay(){
  var el = document.getElementById('choiceOverlay');
  if(el) return el;
  el = document.createElement('div');
  el.id = 'choiceOverlay';
  el.className = 'overlay choice-overlay';
  /* v1.9.1 审计修复 #2：遮罩可点 = 暂不抉择（此前遮罩完全无响应） */
  el.setAttribute('data-act','choice-dismiss');
  el.innerHTML =
      '<div class="box choice-box" role="dialog" aria-modal="true" aria-labelledby="choiceName">'
    +   '<button class="ch-close" data-act="choice-dismiss" type="button" aria-label="暂不抉择" title="暂不抉择（Esc）">✕</button>'
    +   '<div class="ch-tier" id="choiceTier">岁月</div>'
    +   '<h2 id="choiceName" class="ch-name">事件</h2>'
    +   '<div class="ch-body" id="choiceBody"></div>'
    +   '<div class="ch-opts" id="choiceOpts"></div>'
    +   '<div class="ch-foot" id="choiceFoot"></div>'
    + '</div>';
  document.body.appendChild(el);
  return el;
}

/* v1.9.1 审计修复 #3：弹层打开后焦点既不进入也不归还。
   记录「打开弹窗前焦点在哪个元素」，关闭时归还 —— 否则键盘用户的焦点
   会永久丢失在 body 上，Tab 导航从此断裂。 */
var choicePrevFocus = null;
function captureFocus(){
  try{ choicePrevFocus = document.activeElement; }catch(e){ choicePrevFocus = null; }
}
function restoreFocus(){
  try{
    if(choicePrevFocus && choicePrevFocus.focus && document.body.contains(choicePrevFocus)){
      choicePrevFocus.focus();
    }
  }catch(e){}
  choicePrevFocus = null;
}
/* 抉择弹窗：渲染当前待决事件。
   由 UI 主循环每帧调用（若队列非空且弹窗未开）。

   v1.9.1 审计修复 #1：**不得每帧重建选项 DOM**。
   旧实现无条件 `$('#choiceOpts').innerHTML = h`，而主循环 200ms 调用一次，
   导致键盘用户的焦点在 0.2 秒内被偷回 <body>、读屏播报被打断、
   鼠标点击可能落在已被替换的按钮上（点空）。
   现在改为「选项集合签名比对」—— 只有选项真的变了才重建。 */
function renderChoice(){
  if(!S || gameOver()) return;
  var q = (typeof currentChoice === 'function') ? currentChoice() : null;
  if(!q){
    if(CHOICE_OPEN){
      CHOICE_OPEN = false;
      var ov = document.getElementById('choiceOverlay');
      if(ov) ov.classList.remove('show');
      restoreFocus();
    }
    return;
  }
  /* v1.9.1：玩家选择「暂不抉择」后的静默期 —— 避免关掉的瞬间被立刻重新弹出 */
  if(S.__choiceSnoozeUntil && Date.now() < S.__choiceSnoozeUntil) return;
  S.__choiceSnoozeUntil = 0;
  var ev = q.ev;
  var opts = (typeof eventOptions === 'function') ? eventOptions(ev) : null;
  if(!opts || opts.length < 2){
    /* 理论上不会发生（入队时已校验）；真发生了也不能卡住玩家 —— 直接结算第一个选项 */
    if(typeof commitChoice === 'function') commitChoice(0);
    return;
  }
  var el = choiceOverlay();
  if(!CHOICE_OPEN){
    CHOICE_OPEN = true;
    captureFocus();
    el.classList.add('show');
    /* 焦点进入弹窗：落在第一个选项上，键盘用户可直接 Tab/方向键操作 */
    setTimeout(function(){
      var first = document.querySelector('#choiceOpts .ch-opt');
      if(first && first.focus) first.focus();
    }, 30);
  }
  var tier = parseInt(q.tier,10) || 1;
  var tierTxt = tier===3 ? '轰动仙界' : (tier===2 ? '重大变故' : '岁月琐事');
  var tierCls = tier===3 ? 'ch-tier t3' : (tier===2 ? 'ch-tier t2' : 'ch-tier t1');
  $('#choiceTier').className = tierCls;
  $('#choiceTier').textContent = '第 '+q.year+' 年 · '+tierTxt;
  $('#choiceName').textContent = String(ev[0]);
  $('#choiceBody').textContent = String(ev[9] || '');

  /* 选项列表：仅在选项集合真正变化时重建 DOM */
  var sig = String(ev[0]);
  for(var s=0;s<opts.length;s++) sig += '§'+String(opts[s].t||'')+'|'+String(opts[s].r||'');
  var box = $('#choiceOpts');
  if(box.getAttribute('data-sig') !== sig){
    var h = '';
    for(var i=0;i<opts.length;i++){
      h += '<button class="ch-opt" type="button" data-act="choice-pick" data-i="'+i+'">'
         +   '<span class="ch-opt-t">'+esc(opts[i].t || '（未名之选）')+'</span>'
         +   '<span class="ch-opt-r">'+esc(opts[i].r || '')+'</span>'
         + '</button>';
    }
    box.innerHTML = h;
    box.setAttribute('data-sig', sig);
    /* 事件切换时把焦点重新落到首个选项（否则焦点会滞留在已销毁的节点上） */
    if(CHOICE_OPEN){
      setTimeout(function(){
        var f2 = document.querySelector('#choiceOpts .ch-opt');
        if(f2 && f2.focus && document.activeElement && document.activeElement.tagName==='BODY') f2.focus();
      }, 30);
    }
  }

  /* 页脚：提示还有几个待决 */
  var qn = (typeof choiceQueue === 'function') ? choiceQueue().length : 1;
  $('#choiceFoot').textContent = qn > 1 ? ('尚有 '+(qn-1)+' 事待决') : '此事需你亲自定夺';
}

/* 玩家点击某个选项 */
function pickChoice(idx){
  if(!CHOICE_OPEN) return;
  CHOICE_OPEN = false;
  var ov = document.getElementById('choiceOverlay');
  if(ov) ov.classList.remove('show');
  var res = (typeof commitChoice === 'function') ? commitChoice(idx) : null;
  if(res && res.opt){
    toast('你选择了「'+String(res.opt.t||'—')+'」', 'good');
  }
  if(typeof renderHUD === 'function') renderHUD();
  /* 队列里可能还有下一个 —— 立刻弹出来 */
  setTimeout(renderChoice, 60);
}

/* v1.9.1 审计修复 #2：抉择弹窗的「暂不抉择」出口。
   抉择事件是强制阻断型交互（暂停岁月流逝、屏蔽一切其它操作），
   但玩家有权「先想清楚再决定」。ESC / 关闭按钮 / 遮罩点击都走这里：
     · 不结算事件本体效果，只把事件**推回队列头**，下次主循环还会再弹
     · 给出明确提示，告诉玩家「此事暂搁，稍后再决」
   注意：绝不能简单地把事件丢弃 —— 那会让事件本体效果（修为/寿元/心魔）永久丢失。 */
function dismissChoice(){
  if(!CHOICE_OPEN) return;
  CHOICE_OPEN = false;
  var ov = document.getElementById('choiceOverlay');
  if(ov) ov.classList.remove('show');
  restoreFocus();
  var q = (typeof currentChoice === 'function') ? currentChoice() : null;
  if(q){
    toast('此事暂搁，稍后再决。','sys');
    /* 保持队列不变 —— renderChoice 下一帧会重新弹出同一个事件。
       这里主动调一次，确保关掉的瞬间不会被主循环立刻重新弹出，
       给玩家一个喘息与离开的窗口（3 秒后再提醒）。 */
    S.__choiceSnooze = (S.__choiceSnooze||0);
    var until = Date.now() + 4000;
    S.__choiceSnoozeUntil = until;
    setTimeout(function(){ if(typeof renderChoice==='function') renderChoice(); }, 4200);
  }
}

/* ---------------- HUD 芯片：天象 / 特质 / 事件链 ---------------- */
/* 天象图标：按天象 id 给不同的装饰性图形 */
function weatherIcon(id){
  var paths = [
    /* 灵气潮汐 */ '<path d="M4 9c2.4-2.2 4.8-2.2 7.2 0s4.8 2.2 7.2 0"/><path d="M4 14c2.4-2.2 4.8-2.2 7.2 0s4.8 2.2 7.2 0"/>',
    /* 风调雨顺 */ '<path d="M5.4 10.2h9.2a2.8 2.8 0 100-5.6 4 4 0 00-7.6 1.2"/><path d="M6.6 13.6h11a2.8 2.8 0 110 5.6"/><path d="M8 17.4h4"/>',
    /* 血月当空 */ '<circle cx="12" cy="12" r="4.6"/><path d="M12 3.2v2.4M12 18.4v2.4M3.2 12h2.4M18.4 12h2.4"/>',
    /* 流星雨 */ '<path d="M5 6l5.4 5.4"/><path d="M12.8 4.2l3 3"/><path d="M16.6 10.6l2.4 2.4"/><circle cx="12.4" cy="12.4" r="1.6"/>',
    /* 灵气枯竭 */ '<path d="M6.4 19.4h11.2"/><path d="M8.4 19.4c0-4.6 1.6-7.4 3.6-9.6 2 2.2 3.6 5 3.6 9.6"/><path d="M12 6.4V3.6"/>',
    /* 妖兽横行 */ '<path d="M6 9.4L4.2 5.6l4 1.6M18 9.4l1.8-3.8-4 1.6"/><circle cx="12" cy="13" r="5.4"/><path d="M9.6 12.4h.01M14.4 12.4h.01"/>',
    /* 瑞雪丰年 */ '<path d="M12 3.4v17.2M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2"/><path d="M9.4 5.4L12 7l2.6-1.6M9.4 18.6L12 17l2.6 1.6"/>',
    /* 平平无奇 */ '<circle cx="12" cy="12" r="7.4"/><path d="M12 7.4v4.8l3.2 1.9"/>'
  ];
  return '<svg class="hc-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
       + (paths[id] || paths[7]) + '</svg>';
}

/* 把 HUD 的「年度 / 下一事件」芯片区扩展为 4 枚：
   年份 / 下一事件 / 天象 / 特质数 */
function syncV12Hud(){
  if(!S) return;
  /* 天象芯片 */
  var wEl = $('#hWeather');
  if(wEl){
    var w = (typeof currentWeather === 'function') ? currentWeather() : null;
    var wt = $('#hWeatherTxt');
    if(w){
      wEl.style.display = '';
      wEl.title = w.name + ' —— ' + w.desc;
      wEl.className = 'hchip hchip-wx';
      if(wt) wt.textContent = w.name;
      var ico = wEl.querySelector('.hc-ico');
      if(ico) ico.outerHTML = weatherIcon(w.id);
    } else {
      wEl.style.display = 'none';
    }
  }
  /* 特质芯片 */
  var tEl = $('#hTrait');
  if(tEl){
    var list = (typeof traitList === 'function') ? traitList() : [];
    if(list.length){
      tEl.style.display = '';
      tEl.title = '已刻 ' + list.length + ' 道永久印记：' + list.join('、');
      var tt = $('#hTraitTxt');
      if(tt) tt.textContent = '印记 '+list.length;
    } else {
      tEl.style.display = 'none';
    }
  }
  /* 事件链芯片 */
  var cEl = $('#hChain');
  if(cEl){
    var chains = S.chains || {};
    var active = 0, k;
    for(k in chains){ if(chains[k] && chains[k].stage > 0) active++; }
    if(active > 0){
      cEl.style.display = '';
      var ct = $('#hChainTxt');
      if(ct) ct.textContent = '因缘 '+active;
    } else {
      cEl.style.display = 'none';
    }
  }
}

/* ---------------- 年鉴：v1.2 扩展分页 ---------------- */
var EV12_TABS = [
  ['all',  '全部'],
  ['t1',   '岁月'],
  ['t2',   '大事'],
  ['t3',   '仙变'],
  ['trait','印记'],
  ['wx',   '天象'],
  ['chain','因缘'],
  ['next', '未历']
];

/* 特质页：展示已持有的永久印记 */
function traitSheetHtml(){
  var h = '<div class="note">事件会在你身上留下不可磨灭的印记。正面印记增益修行，负面印记终身为累 —— 一旦刻下，再无回头。</div>';
  var list = (typeof traitList === 'function') ? traitList() : [];
  if(!list.length){
    h += '<div class="empty">你身上尚无印记。修行日久，岁月自会留下痕迹。</div>';
    return h;
  }
  var pos = [], neg = [];
  for(var i=0;i<list.length;i++){
    var d = (typeof traitDef === 'function') ? traitDef(list[i]) : null;
    if(!d) continue;
    if(d[1] > 0) pos.push(d); else neg.push(d);
  }
  if(pos.length){
    h += '<div class="sec-title">福缘印记（'+pos.length+'）</div><div class="trait-grid">';
    for(var p=0;p<pos.length;p++){
      h += '<div class="trait-cell pos"><div class="tc-n">'+esc(pos[p][0])+'</div>'
         + '<div class="tc-d">'+esc(pos[p][2])+'</div></div>';
    }
    h += '</div>';
  }
  if(neg.length){
    h += '<div class="sec-title">业障印记（'+neg.length+'）</div><div class="trait-grid">';
    for(var q=0;q<neg.length;q++){
      h += '<div class="trait-cell neg"><div class="tc-n">'+esc(neg[q][0])+'</div>'
         + '<div class="tc-d">'+esc(neg[q][2])+'</div></div>';
    }
    h += '</div>';
  }
  return h;
}

/* 天象页：展示当年天象与其影响 */
function weatherSheetHtml(){
  var h = '<div class="note">每年岁首，天地自有气象。它影响你一整年的修行所得与凶险轻重，却无人能改。</div>';
  var w = (typeof currentWeather === 'function') ? currentWeather() : null;
  if(!w){
    h += '<div class="empty">天象未定。你尚未真正踏入修行岁月。</div>';
    return h;
  }
  var we = (typeof weatherEffects === 'function') ? weatherEffects() : {};
  h += '<div class="wx-now">'
     + '<div class="wx-ico">'+weatherIcon(w.id)+'</div>'
     + '<div class="wx-main"><div class="wx-n">'+esc(w.name)+'</div>'
     + '<div class="wx-d">'+esc(w.desc)+'</div></div>'
     + '</div>';
  var rows = [];
  if(we.expMul && we.expMul !== 1){
    rows.push(['修为获取', (we.expMul>1?'×':'×')+we.expMul.toFixed(2), we.expMul>1]);
  }
  if(we.stoneMul && we.stoneMul !== 1){
    rows.push(['灵石获取', '×'+we.stoneMul.toFixed(2), we.stoneMul>1]);
  }
  if(we.herbMul && we.herbMul !== 1){
    rows.push(['药材获取', '×'+we.herbMul.toFixed(2), we.herbMul>1]);
  }
  if(we.demonRateAdd){
    rows.push(['心魔增速', (we.demonRateAdd>0?'+':'')+we.demonRateAdd+'%', we.demonRateAdd<0]);
  }
  if(we.eventRateMul && we.eventRateMul !== 1){
    rows.push(['事件频仍', '×'+we.eventRateMul.toFixed(2), we.eventRateMul>1]);
  }
  if(rows.length){
    h += '<div class="sec-title">本年度影响</div><div class="wx-list">';
    for(var i=0;i<rows.length;i++){
      h += '<div class="wx-row"><span class="wx-l">'+esc(rows[i][0])+'</span>'
         + '<span class="wx-v'+(rows[i][2]?' up':' down')+'">'+esc(rows[i][1])+'</span></div>';
    }
    h += '</div>';
  } else {
    h += '<div class="note">本年度天象平平，无甚增减。</div>';
  }
  return h;
}

/* 因缘页：事件链进度 */
function chainSheetHtml(){
  var h = '<div class="note">有些事一旦开头，便要走到尽头。抉择只改变所得，不改其终 —— 缘起既落，因缘自会推进。</div>';
  var chains = S.chains || {};
  var ids = [], k;
  for(k in chains){ if(chains[k] && chains[k].stage > 0) ids.push(k); }
  if(!ids.length){
    h += '<div class="empty">尚无因缘缠身。岁月尚浅，无缘无故。</div>';
    return h;
  }
  for(var i=0;i<ids.length;i++){
    var id = ids[i];
    var meta = (typeof EVENT_CHAINS!=='undefined') ? EVENT_CHAINS[id] : null;
    var st = chains[id];
    var total = meta ? meta[1] : 3;
    var cur = Math.min(st.stage, total);
    h += '<div class="chain-cell">'
       + '<div class="ch2-head"><span class="ch2-n">'+esc(meta?meta[0]:id)+'</span>'
       + '<span class="ch2-p">第 '+cur+' / '+total+' 阶段</span></div>';
    /* 进度条 */
    h += '<div class="ch2-bar"><i style="width:'+Math.round(cur/total*100)+'%"></i></div>';
    /* 阶段说明 */
    if(meta && meta[2]){
      for(var s=0;s<meta[2].length;s++){
        var done = (s+1) <= cur;
        h += '<div class="ch2-step'+(done?' done':'')+'">'+(done?'✔ ':'· ')+esc(meta[2][s])+'</div>';
      }
    }
    h += '</div>';
  }
  return h;
}
