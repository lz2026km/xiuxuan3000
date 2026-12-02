/* ================================================================
   修仙模拟器 · v1.9 桌面宽屏布局层（Windows 2K 专用）
   ------------------------------------------------------------
   由 build.js 以「样式片段」形式注入，放在 css_v18.js 之后（优先级更高）。
   ⚠ 注释中绝不可出现 style 结束标记的字面量（否则浏览器会提前截断样式表）。

   背景
   ----
   v1.8 之前的布局是「手机竖屏窄栏」：#app 限宽 580px、单列纵向堆叠。
   在 2560×1440 的 Windows 屏上，这条窄栏居中后两侧各空出约 1000px，
   完全不像桌面应用。

   本层改造（仅当视口 ≥ 1280px 时启用，手机竖屏规则保持不变）
   --------------------------------------------------------
   桌面端三栏：
     ┌──────────────────────────────────────────────┐
     │  顶部状态条（头像 / 境界 / 年份 / 资源）        │  ← 横向铺满
     ├──────────┬────────────────────┬──────────────┤
     │ 左导航轨 │  中间岁月日志流      │ 右侧状态栏    │
     │ 20 按钮  │  （主角叙事区）      │ 数值 / 资源   │
     └──────────┴────────────────────┴──────────────┘

   实现手法
   --------
   · #app 改为 CSS Grid，定义 grid-template-areas
   · #hud 改用 display:contents —— 其子元素被"摊平"成 grid item，
     于是 .hud-top / .dual / .stat-grid / .demonRow / .res 可以分别
     落到不同网格区域，而 **所有 id 与 DOM 层级完全不变**，
     renderHUD() 等 JS 逻辑零改动。
   · #log 占中栏，自动占满剩余高度
   · #actions 占左轨，按钮改双列紧凑排布
   · 悬浮闭关按钮改贴左轨底部（#fabSlot 仍在左轨内）
   ================================================================ */

/* ================================================================
   D0 · 桌面端网格骨架
   ================================================================ */
@media (min-width:1280px){
  :root{
    /* ⚠ 绝不在这里写 --k！
       css_v18.js 的阶梯是 1600→1.06 / 1920→1.16 / 2560→1.34 / 3200→1.52，
       而本块是 min-width:1280px —— 同为 (0,1,0) 优先级，
       由于 css_desktop 注入在后，会把 1920/2560 的 --k **覆盖回 1.06**
       （实测 6 个视口全是 1.06）。
       正确做法：--k 一律交给 css_v18 管，本层只补 1280~1599 这一段。 */
    --rail-w:clamp(300px, 19vw, 400px);   /* 左导航轨 */
    --side-w:clamp(280px, 17vw, 380px);   /* 右侧状态栏 */
    --fs-body:calc(var(--fs-base) * var(--k) * var(--fm));
    --app-w:100%;
    --sheet-w:min(92vw, 2200px);
  }

  html,body{height:100%;}

  #app{
    display:grid;
    grid-template-columns:var(--rail-w) minmax(0,1fr) var(--side-w);
    grid-template-rows:auto minmax(0,1fr);
    grid-template-areas:
      "hud  hud   hud"
      "nav  log   side";
    column-gap:calc(14px * var(--k));
    row-gap:calc(12px * var(--k));
    max-width:none;            /* 关键：取消 580px 窄栏限制 */
    width:100%;
    margin:0;
    height:100vh; height:100dvh;
    padding:calc(12px * var(--k)) calc(16px * var(--k));
    overflow:hidden;           /* 三栏各自内部滚动，页面本身不滚 */
  }

  /* ---- HUD 摊平：子元素各自落到指定网格区 ----
     #hud 用 display:contents，于是它的 6 个子元素
     （.hud-top / .dual / .stat-grid / #demonRow / .res / #hint）
     全部成为 #app 的 grid item，可分别落到不同区域。
     这样 **DOM 层级与所有 id 完全不变**，renderHUD() 等 JS 零改动。 */
  #hud{
    grid-area:hud;
    display:contents;          /* ← 关键：让子元素成为 grid item */
  }
  /* 顶栏（.hud-top）横跨三列 */
  #hud .hud-top{ grid-area:hud; }

  /* ---- 顶栏：横向铺满，做成一条宽状态条 ---- */
  #hud .hud-top,
  .hud-top{
    display:flex;flex-wrap:nowrap;align-items:center;
    gap:calc(16px * var(--k));
    padding:calc(10px * var(--k)) calc(18px * var(--k));
    background:
      radial-gradient(680px 180px at 6% -30%, rgba(0,191,255,.20), transparent 72%),
      radial-gradient(520px 160px at 96% -20%, rgba(255,233,168,.14), transparent 72%),
      linear-gradient(158deg,rgba(42,70,102,.92),rgba(16,28,46,.95));
    border:1px solid var(--line);border-radius:var(--r-lg);
    box-shadow:var(--shadow-md), var(--shadow-inset);
    position:relative;overflow:hidden;
  }
  /* 顶栏也带纹章与云纹 */
  .hud-top::before{
    content:'';position:absolute;inset:0 0 auto 0;height:2px;
    background:linear-gradient(90deg,transparent,var(--cyan) 28%,var(--gold-soft) 62%,transparent);
    opacity:.75;
  }
  .hud-top::after{
    content:'';position:absolute;left:6%;right:6%;bottom:0;height:1px;
    background:linear-gradient(90deg,transparent,var(--cyan-a35),transparent);
    opacity:.6;pointer-events:none;
  }
  .hud-top .avatar{
    width:calc(54px * var(--k));height:calc(54px * var(--k));flex:0 0 calc(54px * var(--k));
    font-size:calc(28px * var(--k) * var(--fm));
  }
  /* .who 必须有确定宽度，否则 flex 压缩会把它压成 0 宽 */
  .hud-top .who{flex:0 0 auto;min-width:calc(150px * var(--k));max-width:calc(280px * var(--k));}
  .hud-top .who .name{font-size:calc(21px * var(--k) * var(--fm));}
  .hud-top .who .sub{font-size:calc(15px * var(--k) * var(--fm));}
  /* 顶栏里的芯片组：靠右但不撑满。
     ⚠ 窄屏时 .hud-chips 是 flex:0 0 100%（独占第二行）。
       桌面端顶栏要压成一条，必须改成 flex:0 1 auto，
       否则它独占整行、把顶栏撑成两行（实测高达 351px）。 */
  .hud-top .hud-chips{
    margin-left:auto;flex:0 1 auto;justify-content:flex-end;
    flex-wrap:wrap;max-width:72%;
  }

  /* ---- 中栏：岁月日志流（跨第 2 行到最后一行） ---- */
  #log{
    grid-area:log;
    grid-row:2 / -1;
    min-height:0;
    padding:calc(14px * var(--k)) calc(16px * var(--k));
    gap:calc(10px * var(--k));
    background:linear-gradient(180deg,rgba(14,28,46,.58),rgba(8,16,28,.70));
    border-radius:var(--r-lg);
  }
  /* 日志条目在宽屏下不再挤在左侧 95%，改为通栏排布。
     ⚠ 行高必须 ≥ 2.0（用户的适老可读性下限），
       桌面端字大、屏幕远，行高低于 2.0 会明显影响阅读。 */
  #log .msg{max-width:100%;font-size:calc(17.5px * var(--k) * var(--fm));line-height:2.05;
    padding:calc(11px * var(--k)) calc(16px * var(--k));}

  /* ---- 左栏：导航轨（跨第 2 行到最后一行） ----
     用 position:sticky 把闭关槽吸在左轨底部：
     导航按钮多时 #actions 整体滚动，但闭关槽始终贴在视口底边。
     ⚠ 不额外包一层容器 —— nav 内直接子元素的顺序被
       _nav_check.js 用正则断言，加包裹层会破坏断言。 */
  #actions{
    grid-area:nav;
    grid-row:2 / -1;
    flex-direction:column;
    gap:calc(10px * var(--k));
    min-height:0;
    overflow-y:auto;
    overflow-x:hidden;
    padding-right:calc(4px * var(--k));
    scrollbar-width:thin;
  }
  #actions::-webkit-scrollbar{width:6px;}
  #actions::-webkit-scrollbar-thumb{background:rgba(0,191,255,.28);border-radius:3px;}
  /* 闭关槽：吸底 */
  #actions .fab-slot{
    position:sticky;
    bottom:0;
    margin-top:auto;
    min-height:calc(62px * var(--k));
    display:flex;align-items:center;justify-content:flex-end;
    padding-right:calc(2px * var(--k));
    /* 吸底时需要不透明底色，否则下方按钮会透出来 */
    background:linear-gradient(180deg,rgba(10,18,32,0),rgba(10,18,32,.92) 40%);
  }

  /* 导航按钮改双列（桌面端不用窄屏那套 4~8 列） */
  #actions .grid4,#actions .grid3,#actions .grid-v18{
    grid-template-columns:repeat(2,minmax(0,1fr));
    gap:calc(8px * var(--k));
  }
  #actions .btn{
    padding:calc(9px * var(--k)) calc(6px * var(--k));
    font-size:calc(16.5px * var(--k) * var(--fm));
  }
  #actions .btn .ico{width:calc(21px * var(--k));height:calc(21px * var(--k));}
  #actions .btn .lb{font-size:calc(15px * var(--k) * var(--fm));letter-spacing:.5px;}

  /* ---- 右栏：状态栏 ----
     右栏有 6 块（dual / stat-grid / demonRow / res / hint / deskGuide），
     都来自 #hud 的摊平。给 #app 增设 6 个行轨道，每块占一格，
     用 grid-area 精确定位 —— 不用 margin 硬偏移，缩放时不会错位。
     最后一行 hint 给 1fr，让「仙途指引」块自然吃掉剩余空间。 */
  #app{
    grid-template-rows:auto auto auto auto auto auto minmax(0,1fr);
    grid-template-areas:
      "hud  hud   hud"
      "nav  log   dual"
      "nav  log   stats"
      "nav  log   demon"
      "nav  log   res"
      "nav  log   hint"
      "nav  log   guide";
  }
  #hud .dual{ grid-area:dual; }
  #hud .stat-grid{ grid-area:stats; }
  #hud #demonRow{ grid-area:demon; }
  #hud .res{ grid-area:res; }
  #hud #hint{ grid-area:hint; }
  #hud #deskGuide{ grid-area:guide; align-self:stretch; }

  /* 右栏各块统一：竖向卡片化 */
  #hud .dual,
  #hud .stat-grid,
  #hud #demonRow,
  #hud .res{
    align-self:start;
    margin-top:0;
    background:linear-gradient(180deg,rgba(20,38,60,.62),rgba(10,20,34,.74));
    border:1px solid var(--line-soft);
    border-radius:var(--r-lg);
    padding:calc(12px * var(--k));
    box-shadow:var(--shadow-inset);
  }
  #hud .dual{
    display:grid;grid-template-columns:1fr;gap:calc(9px * var(--k));
  }
  #hud .stat-grid{
    grid-template-columns:1fr 1fr;gap:calc(9px * var(--k));
  }
  #hud #demonRow{
    background:linear-gradient(180deg,rgba(46,28,66,.55),rgba(18,12,30,.68));
    border-color:rgba(177,151,252,.22);
  }
  #hud .res{
    flex-wrap:wrap;
    gap:calc(8px * var(--k));
    background:linear-gradient(180deg,rgba(46,38,18,.50),rgba(20,16,8,.64));
    border-color:rgba(255,212,59,.20);
  }
  #hud #hint{
    align-self:end;
    font-size:calc(14.5px * var(--k) * var(--fm));
  }

  /* ---- 右栏「仙途指引」面板 ----
     桌面端右栏纵向有富余空间，这块面板把空白变成有用的信息：
     当前境界 / 突破成功率 / 距下境所需 / 下一步建议 / 快捷键。 */
  #deskGuide{
    display:flex;flex-direction:column;
    min-height:0;overflow:hidden;
    background:linear-gradient(170deg,rgba(28,48,74,.60),rgba(12,22,38,.74));
    border:1px solid var(--line-soft);
    border-radius:var(--r-lg);
    padding:calc(13px * var(--k)) calc(14px * var(--k));
    box-shadow:var(--shadow-inset);
    position:relative;overflow-y:auto;
  }
  #deskGuide::before{
    content:'';position:absolute;inset:0 0 auto 0;height:2px;
    background:linear-gradient(90deg,transparent,var(--gold-soft) 45%,var(--cyan) 70%,transparent);
    opacity:.6;
  }
  #deskGuide .dg-head{
    flex:0 0 auto;
    display:flex;align-items:center;gap:calc(8px * var(--k));
    margin-bottom:calc(9px * var(--k));
  }
  #deskGuide .dg-t{
    font-size:calc(13px * var(--k) * var(--fm));
    font-weight:700;
    letter-spacing:calc(3px * var(--k));
    color:rgba(255,233,168,.78);
    text-shadow:0 0 calc(10px * var(--k)) rgba(255,212,59,.26);
    white-space:nowrap;
  }
  #deskGuide .dg-head::after{
    content:'';flex:1 1 auto;height:1px;
    background:linear-gradient(90deg,rgba(255,212,59,.30),rgba(0,191,255,.14),transparent);
  }
  #deskGuide .dg-body{
    flex:1 1 auto;min-height:0;
    display:flex;flex-direction:column;gap:calc(7px * var(--k));
  }
  #deskGuide .dg-row{
    display:flex;align-items:baseline;justify-content:space-between;gap:calc(10px * var(--k));
  }
  #deskGuide .dg-k{
    font-size:calc(13.5px * var(--k) * var(--fm));
    color:var(--muted);white-space:nowrap;
  }
  #deskGuide .dg-v{
    font-size:calc(15px * var(--k) * var(--fm));
    font-weight:600;color:#cfefff;
    text-align:right;word-break:break-all;
  }
  #deskGuide .dg-sep{
    height:1px;margin:calc(3px * var(--k)) 0;
    background:linear-gradient(90deg,rgba(0,191,255,.22),transparent);
  }
  #deskGuide .dg-next{
    font-size:calc(14.5px * var(--k) * var(--fm));
    line-height:1.85;
    color:#ffe9a8;
    padding:calc(8px * var(--k)) calc(10px * var(--k));
    background:linear-gradient(160deg,rgba(96,74,26,.32),rgba(40,30,10,.24));
    border-left:3px solid var(--gold-a45);
    border-radius:0 var(--r-sm) var(--r-sm) 0;
  }
  #deskGuide .dg-keys{
    margin-top:auto;padding-top:calc(8px * var(--k));
    display:flex;flex-wrap:wrap;gap:calc(5px * var(--k)) calc(9px * var(--k));
    font-size:calc(12.5px * var(--k) * var(--fm));
    color:var(--muted);
  }
  #deskGuide .dg-keys span{display:inline-flex;align-items:center;gap:calc(4px * var(--k));}
  #deskGuide kbd{
    font-family:inherit;font-size:calc(11.5px * var(--k) * var(--fm));
    padding:calc(1px * var(--k)) calc(6px * var(--k));
    border:1px solid var(--line);
    border-radius:calc(4px * var(--k));
    background:rgba(0,191,255,.08);
    color:var(--cyan-soft);
  }

  /* 悬浮闭关按钮：桌面端不再贴屏幕右下，改贴左轨底部 */
  .fab-slot{min-height:calc(58px * var(--k));}
}

/* ================================================================
   D5 · 左导航轨分区标题 + 核心区（常驻地图入口）
   ------------------------------------------------------------
   窄屏（<1280px）底座是横向一排按钮，没有分区概念 —— 必须隐藏，
   否则会在手机端多出 4 行空标题，挤掉本就紧张的按钮空间。
   ⚠ .rail-core 里的「大世界」按钮在窄屏下也隐藏：
     旧结构把它放在 #breakRow 内（只在修为满时出现），
     窄屏保持旧行为不变；桌面端则拆出来做成常驻入口。 */
.rail-sec{display:none;}
.rail-core{display:none;}
/* 窄屏不显示桌面专属的「仙途指引」面板（手机端没这个空间） */
#deskGuide{display:none;}

@media (min-width:1280px){
  #deskGuide{display:flex;}
  .rail-core{
    display:block;
    margin:0 0 calc(2px * var(--k));
  }
  .rail-core .btn{
    width:100%;
    padding:calc(12px * var(--k)) calc(6px * var(--k));
  }
  .rail-core .btn .ico{width:calc(26px * var(--k));height:calc(26px * var(--k));}
  .rail-core .btn .lb{font-size:calc(16.5px * var(--k) * var(--fm));letter-spacing:1px;}

  .rail-sec{
    display:flex;align-items:center;gap:calc(8px * var(--k));
    margin:calc(2px * var(--k)) 0 calc(-2px * var(--k));
    padding:0 calc(2px * var(--k));
    user-select:none;
  }
  .rail-sec-t{
    font-size:calc(12px * var(--k) * var(--fm));
    font-weight:700;
    letter-spacing:calc(3px * var(--k));
    color:rgba(255,233,168,.62);
    text-shadow:0 0 calc(10px * var(--k)) rgba(255,212,59,.28);
    white-space:nowrap;
  }
  /* 标题右侧拉一条渐隐细线，视觉上把该组按钮「框」起来 */
  .rail-sec::after{
    content:'';flex:1 1 auto;height:1px;
    background:linear-gradient(90deg,rgba(255,212,59,.34),rgba(0,191,255,.16),transparent);
  }
  /* 每一节标题上方留白，区分区块 */
  #actions > .rail-sec:not(:first-child){margin-top:calc(10px * var(--k));}
  /* 突破条在桌面端独占一行（原本与大世界并排） */
  #actions #breakRow{margin:0 0 calc(2px * var(--k));}
  #actions #breakRow .break-grid{grid-template-columns:1fr;}
}

/* ================================================================
   D6 · 弹层多栏网格（配合 ui_desktop.js 的 deskColumns）
   ------------------------------------------------------------
   .desk-cols 由 JS 在渲染后生成，把连续的同类卡片收进网格。
   用 grid 而非 CSS columns：columns 会把卡片按高度切分、
   顺序会变成「先填满第一列」，而 grid 保持「先横后纵」，
   阅读顺序与数据顺序一致（坊市列表按稀有度排序，必须保序）。
   ================================================================ */
@media (min-width:1280px){
  .desk-cols{
    display:grid;
    grid-template-columns:repeat(2,minmax(0,1fr));
    gap:calc(10px * var(--k)) calc(16px * var(--k));
    align-items:start;
    margin:0 0 calc(6px * var(--k));
  }
  .desk-cols > *{min-width:0;}
}
@media (min-width:1920px){
  .desk-cols{grid-template-columns:repeat(3,minmax(0,1fr));}
}
@media (min-width:2560px){
  .desk-cols{grid-template-columns:repeat(3,minmax(0,1fr));gap:calc(12px * var(--k)) calc(20px * var(--k));}
}
@media (min-width:3440px){
  .desk-cols{grid-template-columns:repeat(4,minmax(0,1fr));}
}

/* ================================================================
   D1 · 超宽屏（2560 / 3440 / 3840）：进一步铺开
   ================================================================ */
@media (min-width:2560px){
  :root{
    /* --k 继承 css_v18 的 1.34，这里只调栏宽比例 */
    --rail-w:clamp(340px, 17vw, 460px);
    --side-w:clamp(320px, 15vw, 420px);
  }
  #app{
    column-gap:calc(18px * var(--k));
    row-gap:calc(14px * var(--k));
    padding:calc(16px * var(--k)) calc(24px * var(--k));
  }
  #actions .grid4,#actions .grid3,#actions .grid-v18{
    grid-template-columns:repeat(2,minmax(0,1fr));
    gap:calc(9px * var(--k));
  }
}
@media (min-width:3440px){
  :root{
    /* --k 继承 css_v18 的 1.52 */
    --rail-w:clamp(380px, 16vw, 520px);
    --side-w:clamp(360px, 14vw, 480px);
  }
  #app{column-gap:calc(22px * var(--k));}
}

/* ================================================================
   D2 · 中等桌面（1280~1919）：仍是三栏，只是左右栏更窄
   ------------------------------------------------------------
   曾考虑在此降级为两栏（右栏折入中栏底部），实测会导致
   日志区被右栏块挤压、滚动体验变差，故保持三栏。 */
@media (min-width:1280px) and (max-width:1599px){
  /* css_v18 的 --k 阶梯从 1600px 起（1600→1.06），
     1280~1599 这一段 css_v18 没有定义，会退回 :root 默认的 1，
     桌面端偏小。补上 1.02，介于手机端与 1600 档之间。 */
  :root{ --k:1.02; }
}

@media (min-width:1280px) and (max-width:1919px){
  :root{
    /* --k 在 1280~1599 区间取 1.06（1600 起由 css_v18 接管） */
    --rail-w:clamp(240px,21vw,320px);
    --side-w:clamp(220px,18vw,290px);
  }
  #app{
    column-gap:calc(11px * var(--k));
    row-gap:calc(10px * var(--k));
  }
  #hud .stat-grid{grid-template-columns:1fr;}
  #hud .res{gap:calc(6px * var(--k));}
}

/* ================================================================
   D3 · 弹层：桌面端改为居中大窗，不再是底部抽屉
   ================================================================ */
@media (min-width:1280px){
  #sheet{
    position:absolute;
    top:50%;left:50%;right:auto;bottom:auto;
    transform:translate(-50%,-50%);
    width:min(92vw, 2200px);
    max-width:min(92vw, 2200px);
    max-height:min(88vh, 88dvh);
    border-radius:var(--r-xl);
    border-bottom:1px solid var(--line);
    animation:sheetZoom .26s var(--ease-out);
  }
  @keyframes sheetZoom{
    from{opacity:0;transform:translate(-50%,-46%) scale(.97);}
    to  {opacity:1;transform:translate(-50%,-50%) scale(1);}
  }
  .sheet-head{padding:calc(13px * var(--k)) calc(20px * var(--k));}
  .sheet-body{padding:calc(14px * var(--k)) calc(20px * var(--k));}

  /* 宽弹层内部自动分栏：卡片列表用 CSS columns 竖排，横向更省空间 */
  .sheet-cols{display:grid;grid-template-columns:1fr 1fr;gap:calc(18px * var(--k)) calc(28px * var(--k));align-items:start;}
}

/* ================================================================
   D4 · 宽屏下的卡片容器自适应
   ------------------------------------------------------------
   ⚠ 旧版这里写的是 .item-grid —— 但 src 里**根本没有这个类**，
     是一条死规则（写了但没有任何元素命中）。
     现在改用真实的 .card-grid（丹房/图鉴用 auto-fill 自适应），
     并把 .desk-cols（JS 生成）作为主要多栏手段。
   ================================================================ */
@media (min-width:1920px){
  .card-grid{
    grid-template-columns:repeat(auto-fill,minmax(calc(150px * var(--k)),1fr));
    gap:calc(10px * var(--k));
  }
}
