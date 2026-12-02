/* ================================================================
   修仙模拟器 · v1.9 桌面宽屏 UI 层
   ------------------------------------------------------------
   承接 v1.9 的「Windows 2K 宽屏专用布局」需求：
     1. 弹层面板多栏化 —— 把单列长卡片流拆成 2~3 栏网格，
        消除 11 屏的超长滚动。
     2. 左导航轨分区标题（DOM 已就位，样式在 css_desktop.js）。
     3. 桌面端右栏信息密度增强。

   为什么用「渲染后 DOM 后处理」而不是改各面板函数？
   --------------------------------------------------
   面板有 17 个（坊市/储物袋/图鉴/藏经阁/历练/丹房/宗门/年鉴/套装/法宝/
   信匣/日志/悬赏/洞府/道基/音景/指南），每个的卡片标记还不一样
   （.card / .q-card / .fnd-card / .bounty-item / .row2 / .mini-card …）。
   若逐个改面板函数，20+ 处改动、极易漏；
   而弹层 JS 全部用 querySelectorAll / closest 查找，
   **不依赖 #sheetBody 的直接子元素层级**，所以在渲染完成后
   统一做一次「把连续同类卡片收进网格容器」是安全且零遗漏的。

   实现
   ----
   deskColumns(body)：
     · 扫描 body 的直接子节点
     · 连续出现 ≥ 3 个、且 class 命中白名单的兄弟节点 → 收进一个 .desk-cols 容器
     · 白名单按「卡片型」标记：card / q-card / fnd-card / bounty-item /
       mini-card / wt-card / mon-cell / trait-cell / set-card / letter-card …
     · 容器用 CSS Grid，列数由 --k 与面板宽度决定（CSS 里用 auto-fill 处理）
     · 非卡片节点（note / tabs / counter-grid / sec-title / empty / hr）
       保持原位，并作为「分栏断点」—— 遇到它们就断开当前卡片串

   ⚠ 本函数只在桌面端（≥1280px）生效；窄屏完全不改 DOM，
     避免影响手机竖屏路径。
   ================================================================ */

/* 卡片型容器白名单：命中即视为「可并栏的同类兄弟」 */
var DESK_COL_CLASSES = [
  'card', 'q-card', 'fnd-card', 'bounty-item', 'mini-card',
  'set-card', 'letter-card', 'trait-cell', 'mon-cell', 'wt-card',
  'env-row', 'reinc-row', 'wx-row', 'chain-cell', 'card-grid-item'
];

/* 非卡片节点：作为分栏断点（遇到就断开当前卡片串） */
var DESK_COL_BREAK = [
  'note', 'tabs', 'counter-grid', 'sec-title', 'empty', 'divider',
  'row2', 'acts', 'fnd-head', 'fnd-note', 'q-count', 'bar', 'bar-exp',
  'bar-hp', 'bar-mp', 'log-timeline', 'end-emblem', 'zebra', 'hr',
  'ch2-bar', 'q-detail', 'wx-now', 'splitIntoCols-host'
];

/* 判定：某个元素是否属于「可并栏卡片」 */
function deskIsCard(el){
  if(!el || el.nodeType !== 1) return false;
  var cn = (el.className || '').toString();
  if(!cn) return false;
  for(var i=0;i<DESK_COL_CLASSES.length;i++){
    if((' ' + cn + ' ').indexOf(' ' + DESK_COL_CLASSES[i] + ' ') >= 0) return true;
  }
  return false;
}

/* 判定：某个元素是否是「分栏断点」 */
function deskIsBreak(el){
  if(!el || el.nodeType !== 1) return false;
  var cn = (el.className || '').toString();
  if(!cn) return false;
  for(var i=0;i<DESK_COL_BREAK.length;i++){
    if((' ' + cn + ' ').indexOf(' ' + DESK_COL_BREAK[i] + ' ') >= 0) return true;
  }
  return false;
}

/* ================================================================
   deskColumns(body)：把面板内的连续卡片串收进多栏网格
   ------------------------------------------------------------
   ⚠ 不要在 body 上打「已处理」标记：
     openSheet 每次会重写 #sheetBody.innerHTML，
     而 dataset 是 body 自身的属性，innerHTML **不会**清除它 ——
     于是只有第一个面板生效，后续全部被跳过。
     正确做法是「每次 openSheet 都重新扫一遍」，
     而 openSheet 本身就会重建 DOM，天然幂等。
   ================================================================ */
function deskColumns(body){
  if(!body) return;
  /* 非桌面端：不动 DOM，手机竖屏路径保持原样 */
  if(typeof window==='undefined' || !window.matchMedia) return;
  if(!window.matchMedia('(min-width:1280px)').matches) return;

  var kids = [];
  for(var i=0;i<body.children.length;i++) kids.push(body.children[i]);
  if(kids.length < 3) return;

  var out = [];
  var run = [];   /* 当前连续卡片串 */

  function flush(){
    if(run.length >= 3){
      /* 只有这一串 class 完全一致才并栏：
         混排会把「装备卡」和「任务卡」塞进同一格，语义就乱了。 */
      var first = (run[0].className||'').toString();
      var same = true;
      for(var j=1;j<run.length;j++){
        if((run[j].className||'').toString() !== first){ same = false; break; }
      }
      if(same){
        var box = document.createElement('div');
        box.className = 'desk-cols';
        for(var k=0;k<run.length;k++) box.appendChild(run[k]);
        out.push(box);
        run = [];
        return;
      }
    }
    for(var m=0;m<run.length;m++) out.push(run[m]);
    run = [];
  }

  for(var n=0;n<kids.length;n++){
    var el = kids[n];
    if(deskIsCard(el)) run.push(el);
    else { flush(); out.push(el); }
  }
  flush();

  /* 一栏都没并上 → 完全不动 DOM */
  var boxes = 0;
  for(var p=0;p<out.length;p++){
    if(out[p] && (out[p].className||'') === 'desk-cols') boxes++;
  }
  if(boxes === 0) return;

  var frag = document.createDocumentFragment();
  for(var q=0;q<out.length;q++) frag.appendChild(out[q]);
  body.innerHTML = '';
  body.appendChild(frag);
}

/* ================================================================
   桌面端右栏增强：把提示条做得更像「仙家批注」
   ================================================================ */
function deskEnhanceSide(){
  if(typeof window==='undefined' || !window.matchMedia) return;
  if(!window.matchMedia('(min-width:1280px)').matches) return;
  var hint = document.getElementById('hint');
  if(hint && !hint.dataset.deskDone){
    hint.dataset.deskDone = '1';
    hint.setAttribute('data-role', 'desk-hint');
  }
}

/* ================================================================
   deskGuide()：渲染右栏「仙途指引」面板
   ------------------------------------------------------------
   由 renderHUD() 调用（高频），所以只做文本写入，不建 DOM。
   窄屏下 #deskGuide 被 CSS 隐藏，但函数仍会跑（写入不显示的节点，
   开销极小，且省掉一个分支判断）。
   ================================================================ */
function deskGuide(){
  var rRealm = document.getElementById('dgRealm');
  if(!rRealm) return;
  if(!S) return;

  var need = 0, exp = 0, rate = '—', nextTxt = '静观其变。';
  try {
    need = stageNeed(); exp = Math.max(0, safe(S.exp, 0));
  } catch(e){ /* 引擎未就绪 */ }
  try { rate = pct(successRate()); } catch(e){}

  rRealm.textContent = stageName() + ' · 第 ' + stageIndex() + ' 阶';

  var rRate = document.getElementById('dgRate');
  if(rRate) rRate.textContent = rate;

  var rNeed = document.getElementById('dgNeed');
  if(rNeed){
    var left = Math.max(0, need - exp);
    rNeed.textContent = left > 0 ? (fmt(left) + ' 修为') : '已圆满，可突破';
  }

  /* 下一步建议：按当前状态给一句人话指引 */
  try {
    if(gameOver()) nextTxt = '此世已终，可入轮回。';
    else if(exp >= need) nextTxt = '修为已满 —— 点左栏「突破」渡此关。';
    else if(S.cultivating) nextTxt = '闭关中，静候岁月流逝。';
    else if(S.life <= safe(S.lifeMax,1)*0.25) nextTxt = '寿元将尽，宜速破境或转世。';
    else if(S.demon >= 50) nextTxt = '心魔渐盛，须以静心之法化解。';
    else if(!S.sect || sectRank().n === '杂役') nextTxt = '尚未入宗门 —— 去宗门面板寻一条门路。';
    else if(S.herb + S.mat < 3) nextTxt = '材料告急，可去坊市采买或秘境拾取。';
    else nextTxt = '稳步修行，静待天时。';
  } catch(e){}

  var rNext = document.getElementById('dgNext');
  if(rNext) rNext.textContent = nextTxt;

  /* v1.9.1 审计修复 #8：快捷键提示改为数据驱动 ——
     原先 head.html 里硬编码「5宗门 / 6抽卡」，与实际实现
     （5=储物袋、6=藏经阁、7=宗门、8=抽卡）全部错位。
     现在由 KEY_ROWS 渲染，只在内容变化时写 DOM（避免每次 renderHUD 都重排）。 */
  var rKeys = document.getElementById('dgKeys');
  if(rKeys && typeof deskKeysHtml==='function'){
    var kh = deskKeysHtml();
    if(rKeys.getAttribute('data-sig') !== kh){
      rKeys.innerHTML = kh;
      rKeys.setAttribute('data-sig', kh);
    }
  }
}
