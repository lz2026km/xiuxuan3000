/* ================================================================
   修仙模拟器 · v1.8 视觉层（2K 适配 / 华丽化 / 3D 强化）
   ------------------------------------------------------------
   本文件由 build.js 以「样式片段」形式注入 head.html 的 style 结束标记之前，
   避免主样式文件继续膨胀到难以维护。
   ⚠ 注意：本文件会被原样嵌入 HTML 的 style 块内，
     因此注释中绝不可出现 style 结束标记的字面量（否则浏览器会提前截断样式表）。

   三个改造面：
     A. 2K 适配   —— 尺寸令牌化 + 1920/2560/3200 三级断点 + 三档界面密度
     B. 华丽化     —— 暗金纹章 / 玻璃拟态 / 渐变光晕 / 云纹分隔 / 粒子背景
     C. 3D 强化   —— 光照层 / 投影 / 景深 / 相机轨道 / 鼠标视差 / 板块厚度
   ================================================================ */

/* ================================================================
   A1 · v1.8 尺寸令牌（覆盖 v1.1 令牌）
   ------------------------------------------------------------
   做法：把「随视口缩放」的比例因子收敛成一枚 CSS 变量 --k，
   所有需要放大的尺寸都用 calc(基准值 * var(--k)) 表达。
   --k 由各断点重定义，JS 也可写 html.dense-xxx 强制覆盖。
   ================================================================ */
:root{
  --k:1;                       /* 全局缩放因子（屏幕宽度） */
  --fm:1;                      /* 字号倍率（适老大字号，head.html 定义 html.big-font） */
  --gap:calc(8px * var(--k));  /* 通用间距 */
  --pad-app:calc(10px * var(--k));
  --fs-base:17px;             /* 正文字号基准（用户视力偏好：正文 ≥17px） */
  --fs-body:calc(var(--fs-base) * var(--k) * var(--fm));
  --fs-sub:calc(15px * var(--k) * var(--fm));   /* 次级说明 */
  --fs-cap:calc(13.5px * var(--k) * var(--fm)); /* 标题旁的小字 */
  --fs-h1:calc(21px * var(--k) * var(--fm));
  --fs-h2:calc(19px * var(--k) * var(--fm));
  --fs-card:calc(17.5px * var(--k) * var(--fm));
  --fs-title:calc(44px * var(--k) * var(--fm));
  --r-app:calc(14px * var(--k));
  --sheet-w:calc(580px * var(--k));
  --app-w:calc(580px * var(--k));
  --btn-min:44px;
  --btn-min-h:calc(44px * var(--k));
}

/* ================================================================
   B1 · 华丽化基元：暗金纹章 / 玻璃拟态 / 云纹分隔 / 稀有度底纹
   ================================================================ */

/* ---- 暗金纹章：面板四角錾刻的云雷纹 ---- */
.sigil{
  position:absolute;pointer-events:none;opacity:.30;
  width:calc(26px * var(--k));height:calc(26px * var(--k));
  color:var(--gold-dim);
  filter:drop-shadow(0 0 3px rgba(201,162,39,.45));
}
.sigil.tl{top:6px;left:6px;}
.sigil.tr{top:6px;right:6px;transform:scaleX(-1);}
.sigil.bl{bottom:6px;left:6px;transform:scaleY(-1);}
.sigil.br{bottom:6px;right:6px;transform:scale(-1,-1);}

/* ---- 玻璃拟态容器 ---- */
.glass{
  background:linear-gradient(155deg,rgba(255,255,255,.10),rgba(255,255,255,.02) 46%,rgba(0,0,0,.10)),
             linear-gradient(180deg,rgba(30,58,92,.72),rgba(14,26,44,.80));
  backdrop-filter:blur(calc(7px * var(--k))) saturate(1.18);
  -webkit-backdrop-filter:blur(calc(7px * var(--k))) saturate(1.18);
  border:1px solid rgba(255,233,168,.22);
  box-shadow:
    0 10px 34px rgba(0,0,0,.46),
    inset 0 1px 0 rgba(255,255,255,.16),
    inset 0 -1px 0 rgba(0,0,0,.28);
}
/* v1.8：弹层本体用玻璃拟态（配合 #sheet 原有的暗色底，形成层次） */
#sheet.glass{
  background:
    linear-gradient(155deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 48%,rgba(0,0,0,.10)),
    linear-gradient(180deg,rgba(18,38,66,.90),rgba(8,17,30,.94));
  backdrop-filter:blur(calc(9px * var(--k))) saturate(1.22);
  -webkit-backdrop-filter:blur(calc(9px * var(--k))) saturate(1.22);
  border-color:rgba(255,233,168,.20);
}

/* ---- 云纹分隔线（SVG 描边，替代朴素虚线） ---- */
.cloud-rule{
  position:relative;height:calc(16px * var(--k));margin:calc(12px * var(--k)) 0;
  display:flex;align-items:center;justify-content:center;
}
.cloud-rule::before{
  content:'';position:absolute;left:0;right:0;top:50%;height:1px;
  background:linear-gradient(90deg,transparent,rgba(201,162,39,.42),rgba(0,191,255,.34),rgba(201,162,39,.42),transparent);
}
.cloud-rule svg{
  position:relative;z-index:1;width:calc(96px * var(--k));height:calc(16px * var(--k));
  color:var(--gold-dim);opacity:.85;
}
.cloud-rule svg path{fill:none;stroke:currentColor;stroke-width:1.3;stroke-linecap:round;}

/* ---- 稀有度底纹（装备 / 卡片 / 物品的品阶氛围） ---- */
.rar-1{--rr:#b0b7c3;--rr-a:rgba(176,183,195,.16);}
.rar-2{--rr:#69db7c;--rr-a:rgba(105,219,124,.18);}
.rar-3{--rr:#4dabf7;--rr-a:rgba(77,171,247,.20);}
.rar-4{--rr:#b197fc;--rr-a:rgba(177,151,252,.22);}
.rar-5{--rr:#ffd43b;--rr-a:rgba(255,212,59,.26);}
.rar-bg{
  background:
    radial-gradient(120% 90% at 50% 0%,var(--rr-a,transparent),transparent 68%),
    linear-gradient(180deg,rgba(255,255,255,.07),rgba(0,0,0,.16));
  border-color:color-mix(in srgb,var(--rr,#8aa4c8) 48%,transparent);
}
.rar-glow{box-shadow:0 0 calc(16px * var(--k)) color-mix(in srgb,var(--rr,#8aa4c8) 42%,transparent);}

/* ---- 卡片悬浮投影（鼠标设备才有 hover 位移） ---- */
@media (hover:hover) and (pointer:fine){
  .card.hoverable{
    transition:transform var(--dur-2) var(--ease-out),box-shadow var(--dur-2) var(--ease),border-color var(--dur-2) var(--ease);
  }
  .card.hoverable:hover{
    transform:translateY(-2px);
    border-color:var(--line-strong);
    box-shadow:0 12px 30px rgba(0,0,0,.48),0 0 20px rgba(0,191,255,.16);
  }
  .list-item.hoverable{
    transition:transform var(--dur-2) var(--ease-out),box-shadow var(--dur-2) var(--ease),border-color var(--dur-2) var(--ease);
  }
  .list-item.hoverable:hover{
    transform:translateX(2px);
    border-color:rgba(255,233,168,.42);
    box-shadow:0 8px 24px rgba(0,0,0,.44),0 0 14px rgba(255,233,168,.12);
  }
}

/* ---- 全局粒子层（星尘 + 灵光），置于最底层不拦截点击 ---- */
#dustLayer{
  position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;
  opacity:.55;
}
#dustLayer i{
  position:absolute;display:block;border-radius:50%;
  background:radial-gradient(circle,rgba(255,255,255,.85),rgba(126,231,255,.32) 42%,transparent 72%);
  box-shadow:0 0 6px rgba(126,231,255,.5);
  animation:dustFloat linear infinite;
}
@keyframes dustFloat{
  0%{transform:translate3d(0,0,0) scale(.6);opacity:0;}
  12%{opacity:.9;}
  88%{opacity:.7;}
  100%{transform:translate3d(28px,-120px,0) scale(1.15);opacity:0;}
}
@media (prefers-reduced-motion: reduce){
  #dustLayer{display:none;}
}

/* ---- 页面底：远山云海剪影（入道页与主界面共用的氛围底层） ---- */
#ridgeLayer{
  position:fixed;left:0;right:0;bottom:0;height:38vh;z-index:0;pointer-events:none;
  opacity:.40;overflow:hidden;
}
#ridgeLayer svg{width:100%;height:100%;display:block;overflow:hidden;}
#ridgeLayer .rg-far{fill:#0b1a2c;}
#ridgeLayer .rg-mid{fill:#0e2136;}
#ridgeLayer .rg-near{fill:#0a1727;}
#ridgeLayer .rg-mist{
  fill:url(#rgMist);
  opacity:.55;
}
#app{position:relative;z-index:1;}

/* ================================================================
   A2 · 2K 适配：三级断点
   ------------------------------------------------------------
   1920 起：整体放大 1.15 倍，字号同步上移，弹层限宽放宽。
   2560 起：放大 1.32 倍，应用列加宽到 1180px，底座改宽网格，
            弹层内容改双栏（宽屏下不再是一根细长条）。
   3200 起：放大 1.5 倍，应用列 1500px，三栏布局。
   ================================================================ */
@media (min-width:1600px){
  :root{ --k:1.06; }
  #app{max-width:calc(640px * var(--k));}
  #sheet{max-width:var(--sheet-w);}
}

@media (min-width:1920px){
  :root{
    --k:1.16;
    --fs-base:17.5px;
    --sheet-w:760px;
    --app-w:760px;
  }
  #app{max-width:var(--app-w);padding:calc(12px * var(--k)) calc(14px * var(--k)) calc(12px * var(--k) + env(safe-area-inset-bottom));gap:calc(10px * var(--k));}
  #hud{padding:calc(14px * var(--k)) calc(16px * var(--k)) calc(15px * var(--k));border-radius:var(--r-app);}
  .avatar{width:calc(52px * var(--k));height:calc(52px * var(--k));flex:0 0 calc(52px * var(--k));font-size:calc(28px * var(--k) * var(--fm));}
  .who .name{font-size:calc(21px * var(--k) * var(--fm));}
  .who .sub{font-size:calc(15px * var(--k) * var(--fm));}
  .realm-box{padding:calc(7px * var(--k)) calc(14px * var(--k)) calc(9px * var(--k));}
  .realm-box .r1{font-size:calc(21px * var(--k) * var(--fm));}
  .realm-box .r2{font-size:calc(13.5px * var(--k) * var(--fm));}
  .ver-tag{font-size:calc(14px * var(--k) * var(--fm));}
  .hchip{font-size:calc(14.5px * var(--k) * var(--fm));padding:calc(4px * var(--k)) calc(12px * var(--k)) calc(4px * var(--k)) calc(9px * var(--k));}
  .hchip .hc-ico{width:calc(17px * var(--k));height:calc(17px * var(--k));}
  .row{font-size:calc(16px * var(--k) * var(--fm));}
  .stat .s-lab,.stat .s-val{font-size:calc(15px * var(--k) * var(--fm));}
  .stat-grid{gap:calc(6px * var(--k)) calc(18px * var(--k));}
  .bar{height:calc(12px * var(--k));}
  .stat .bar{height:calc(8px * var(--k));}
  .res-item{font-size:calc(15.5px * var(--k) * var(--fm));padding:calc(3px * var(--k)) calc(11px * var(--k)) calc(3px * var(--k)) calc(8px * var(--k));}
  .res-item .ri{width:calc(17px * var(--k));height:calc(17px * var(--k));}
  #hint{font-size:calc(15px * var(--k) * var(--fm));}
  .btn{font-size:calc(19px * var(--k) * var(--fm));padding:calc(12px * var(--k)) calc(7px * var(--k));}
  .btn small{font-size:calc(14.5px * var(--k) * var(--fm));}
  .btn.ico{gap:calc(3px * var(--k));padding:calc(9px * var(--k)) calc(4px * var(--k));}
  .btn.ico .ico{width:calc(29px * var(--k));height:calc(29px * var(--k));}
  .btn.ico .lb{font-size:calc(19px * var(--k) * var(--fm));}
  .grid4{gap:calc(8px * var(--k));}
  .grid3{gap:calc(8px * var(--k));}
  #cultBtn{width:calc(76px * var(--k));height:calc(76px * var(--k));border-radius:calc(22px * var(--k));}
  #cultBtn .ico{width:calc(31px * var(--k));height:calc(31px * var(--k));}
  #cultBtn .lb{font-size:calc(15px * var(--k) * var(--fm));}
  .fab-slot{min-height:calc(78px * var(--k));}
  .msg{font-size:calc(18.5px * var(--k) * var(--fm));padding:calc(10px * var(--k)) calc(14px * var(--k));}
  .msg.quest{font-size:calc(17.5px * var(--k) * var(--fm));}
  #log{padding:calc(12px * var(--k)) calc(12px * var(--k)) calc(14px * var(--k));gap:calc(9px * var(--k));}
  .sheet-head{padding:calc(14px * var(--k)) calc(18px * var(--k));}
  .sheet-head h2{font-size:var(--fs-h1);letter-spacing:calc(3px * var(--k));}
  .sheet-ico{width:calc(32px * var(--k));height:calc(32px * var(--k));}
  .sheet-ico svg{width:calc(20px * var(--k));height:calc(20px * var(--k));}
  .sheet-head .x{width:calc(42px * var(--k));height:calc(42px * var(--k));font-size:calc(21px * var(--k) * var(--fm));}
  .sheet-body{padding:calc(16px * var(--k)) calc(18px * var(--k)) calc(24px * var(--k) + env(safe-area-inset-bottom));}
  .sec-title{font-size:var(--fs-h2);margin:calc(20px * var(--k)) 0 calc(10px * var(--k));}
  .card{padding:calc(13px * var(--k)) calc(15px * var(--k));margin-bottom:calc(12px * var(--k));border-radius:calc(12px * var(--k));}
  .card .t{font-size:var(--fs-card);}
  .card .d,.card .m{font-size:calc(16px * var(--k) * var(--fm));}
  .mini{font-size:calc(17px * var(--k) * var(--fm));min-height:var(--btn-min-h);padding:calc(10px * var(--k)) calc(7px * var(--k));}
  .q-text{font-size:calc(18px * var(--k) * var(--fm));line-height:2.0;}
  .q-chip,.tag{font-size:calc(14.5px * var(--k) * var(--fm));}
  .q-count{font-size:calc(15px * var(--k) * var(--fm));}
  .list-item .li-t{font-size:calc(17.5px * var(--k) * var(--fm));}
  .list-item .li-d{font-size:calc(15.5px * var(--k) * var(--fm));}
  .list-item .li-ico{font-size:calc(26px * var(--k) * var(--fm));width:calc(32px * var(--k));}
  .note{font-size:calc(16px * var(--k) * var(--fm));padding:calc(11px * var(--k)) calc(13px * var(--k));}
  .tab{font-size:calc(16.5px * var(--k) * var(--fm));padding:calc(9px * var(--k)) calc(15px * var(--k));}
  .counter .cl{font-size:calc(14.5px * var(--k) * var(--fm));}
  .counter .cv{font-size:calc(21px * var(--k) * var(--fm));}
  .wt-intro{font-size:calc(18px * var(--k) * var(--fm));}
  .box{max-width:calc(520px * var(--k));padding:calc(28px * var(--k)) calc(24px * var(--k));}
  .box h1{font-size:var(--fs-title);letter-spacing:calc(8px * var(--k));}
  .box p{font-size:calc(17px * var(--k) * var(--fm));}
  #nameInput{font-size:calc(21px * var(--k) * var(--fm));}
  .root-big{font-size:calc(23px * var(--k) * var(--fm));}
  .kv{font-size:calc(17.5px * var(--k) * var(--fm));}
  .choice-box{max-width:calc(620px * var(--k));padding:calc(26px * var(--k)) calc(23px * var(--k));}
  .choice-box .ch-name{font-size:calc(29px * var(--k) * var(--fm));}
  .choice-box .ch-body{font-size:calc(17px * var(--k) * var(--fm));}
  .ch-opt .ch-opt-t{font-size:calc(18px * var(--k) * var(--fm));}
  .ch-opt .ch-opt-r{font-size:calc(14.5px * var(--k) * var(--fm));}
  /* 3D 舆图在大屏上更大更震撼 */
  .w3d-stage{height:clamp(460px,58vh,760px);}
  .w3d-plate{width:calc(300px * var(--k));height:calc(236px * var(--k));}
}

@media (min-width:2560px){
  :root{
    --k:1.34;
    --fs-base:18px;
    --sheet-w:1180px;
    --app-w:1180px;
  }
  #app{max-width:var(--app-w);padding:calc(16px * var(--k)) calc(18px * var(--k)) calc(16px * var(--k) + env(safe-area-inset-bottom));gap:calc(12px * var(--k));}
  #hud{border-radius:calc(18px * var(--k));}
  .hud-top{gap:calc(10px * var(--k)) calc(14px * var(--k));}
  .stat-grid{grid-template-columns:repeat(4,1fr);gap:calc(7px * var(--k)) calc(26px * var(--k));}
  .dual{gap:calc(6px * var(--k)) calc(22px * var(--k));}
  .res{gap:calc(8px * var(--k));}
  .res-item{font-size:calc(16px * var(--k) * var(--fm));}
  /* 底座：8 个主功能改 8 列并加宽（宽屏下不再挤成小方块） */
  .grid4{grid-template-columns:repeat(8,1fr);gap:calc(10px * var(--k));}
  .grid3{grid-template-columns:repeat(5,1fr);gap:calc(10px * var(--k));}
  .btn.ico{padding:calc(13px * var(--k)) calc(6px * var(--k));}
  .btn.ico .ico{width:calc(34px * var(--k));height:calc(34px * var(--k));}
  .btn.ico .lb{font-size:calc(20px * var(--k) * var(--fm));letter-spacing:calc(2px * var(--k));}
  #cultBtn{width:calc(88px * var(--k));height:calc(88px * var(--k));}
  .fab-slot{min-height:calc(90px * var(--k));}
  /* 弹层大屏双栏：内容分两列排布，避免超宽一行到底 */
  #sheetBody{display:block;}
  .sheet-cols{display:grid;grid-template-columns:1fr 1fr;gap:calc(16px * var(--k)) calc(26px * var(--k));align-items:start;}
  .sheet-cols > *{min-width:0;}
  .sheet-cols .sec-title{grid-column:1 / -1;}
  /* 大屏下日志区更宽松 */
  #log{gap:calc(11px * var(--k));}
  .msg{font-size:calc(19px * var(--k) * var(--fm));}
  .w3d-stage{height:clamp(560px,62vh,900px);}
  .w3d-plate{width:calc(340px * var(--k));height:calc(266px * var(--k));}
  .w3d-plate .rb-creed{font-size:calc(13.5px * var(--k) * var(--fm));}
  .w3d-plate .sect-node span{font-size:calc(15px * var(--k) * var(--fm));}
  .w3d-toolbar{font-size:calc(17px * var(--k) * var(--fm));}
  .w3d-legend{font-size:calc(15.5px * var(--k) * var(--fm));padding:calc(6px * var(--k)) calc(13px * var(--k));}
  /* 结算页统计改 3 列 */
  .end-grid{grid-template-columns:repeat(3,1fr);}
  .kv-grid{grid-template-columns:repeat(2,1fr);}
  .zone-grid{grid-template-columns:repeat(auto-fill,minmax(calc(200px * var(--k)),1fr));}
  .mon-grid{grid-template-columns:repeat(auto-fill,minmax(calc(180px * var(--k)),1fr));}
  .card-grid{grid-template-columns:repeat(auto-fill,minmax(calc(130px * var(--k)),1fr));}
  .ev-grid{grid-template-columns:repeat(auto-fill,minmax(calc(260px * var(--k)),1fr));}
}

@media (min-width:3200px){
  :root{
    --k:1.52;
    --fs-base:19px;
    --sheet-w:1500px;
    --app-w:1500px;
  }
  #app{gap:calc(14px * var(--k));}
  .sheet-cols{grid-template-columns:repeat(3,1fr);gap:calc(20px * var(--k)) calc(30px * var(--k));}
  .w3d-stage{height:clamp(680px,66vh,1080px);}
  .w3d-plate{width:calc(380px * var(--k));height:calc(298px * var(--k));}
  .stat-grid{gap:calc(8px * var(--k)) calc(30px * var(--k));}
  .btn.ico .ico{width:calc(38px * var(--k));height:calc(38px * var(--k));}
  .btn.ico .lb{font-size:calc(21px * var(--k) * var(--fm));}
}

/* ================================================================
   A3 · 界面密度三档（用户可在设置里强制切换，覆盖断点自动判断）
   ------------------------------------------------------------
   紧凑 = 小屏/手动；标准 = 常规；影院 = 大屏铺开。
   通过 html.dense-* 覆盖 --k 与若干尺寸。

   ⚠ v1.9.1 审计修复 #13：桌面宽屏下的密度档会留下巨大的布局空洞。
     实测（2534px 视口）：
       auto    --k=1.16  → #app 宽 2534px（日志 1684px）  ✔
       compact --k=0.94  → #app 宽 2534px（日志 1698px）  ✔
       wide    --k=1.18  → #app 宽 1392px（日志  542px）  ✘ 右侧空 1142px
       cinema  --k=1.38  → #app 宽 2070px（日志 1207px）  ✘ 右侧空  464px
     根因：#app{max-width:calc(1180px * var(--k))} 是**窄屏时代**的
     「居中窄栏」写法。v1.9 起 #app 是全宽三栏网格，
     这条 max-width 直接把整个应用压成窄柱，右侧留下大片空白 ——
     恰好是 v1.9 要消灭的现象。
     修法：桌面端（≥1280px）下密度档**不再限制 #app 宽度**，
     只调 --k（字号/间距缩放）与列数；#app 宽度交给 grid 铺满。
     ⚠ --k 绝不能写在 @media (min-width:1280px) 里 ——
       css_desktop.js 的同优先级规则注入在后，会把 css_v18 的
       1600/1920/2560/3200 阶梯覆盖回 1.06（实测 6 视口全是 1.06）。
     ================================================================ */
html.dense-compact{ --k:0.94; }
html.dense-compact .msg{font-size:calc(16.5px * var(--k) * var(--fm));}
html.dense-compact .btn{font-size:calc(16.5px * var(--k) * var(--fm));}
html.dense-compact .q-text{font-size:calc(16.5px * var(--k) * var(--fm));}

html.dense-wide{ --k:1.18; }
html.dense-wide #sheet{max-width:calc(1180px * var(--k));}

html.dense-cinema{ --k:1.38; }
html.dense-cinema #sheet{max-width:calc(1500px * var(--k));}
html.dense-cinema .sheet-cols{grid-template-columns:repeat(3,1fr);}
html.dense-cinema .stat-grid{grid-template-columns:repeat(4,1fr);}

/* ---- v1.9.1 审计修复 #13：桌面端密度档不再收窄 #app ----
   桌面端 #app 是 grid 铺满，限宽只会制造空洞。
   这里把 #app 的 max-width 显式置为 none，
   且必须放在 @media (min-width:1280px) 内 —— 窄屏仍保留
   580px 居中窄栏（那是刻意的手机竖屏布局）。 */
@media (min-width:1280px){
  html.dense-wide #app,
  html.dense-cinema #app,
  html.dense-compact #app{
    max-width:none;
    width:100%;
  }
  /* 密度档在桌面端通过「内容密度」体现：
     紧凑 = 收紧间距；宽屏 = 放宽间距；影院 = 放宽间距 + 更多列 */
  html.dense-compact #app{
    column-gap:calc(10px * var(--k));
    row-gap:calc(9px * var(--k));
  }
  html.dense-wide #app{
    column-gap:calc(20px * var(--k));
    row-gap:calc(16px * var(--k));
  }
  html.dense-cinema #app{
    column-gap:calc(26px * var(--k));
    row-gap:calc(20px * var(--k));
  }
  html.dense-cinema .desk-cols{grid-template-columns:repeat(4,minmax(0,1fr));}
}

/* ================================================================
   C1 · 3D 舆图强化：光照 / 投影 / 景深 / 相机轨道
   ================================================================ */
.w3d-stage{
  perspective:1400px;
  perspective-origin:50% 42%;
  isolation:isolate;
}
/* 舞台顶光：从上方来的主光源 */
.w3d-stage::before{
  content:'';position:absolute;inset:0;pointer-events:none;z-index:1;
  background:
    radial-gradient(ellipse 70% 46% at 50% 6%,rgba(255,240,200,.16),transparent 66%),
    radial-gradient(ellipse 44% 34% at 14% 20%,rgba(126,231,255,.13),transparent 70%),
    radial-gradient(ellipse 44% 34% at 86% 26%,rgba(177,151,252,.12),transparent 70%);
  mix-blend-mode:screen;
}
/* 舞台底部雾霭：制造景深与地平线 */
.w3d-stage .w3d-fog{
  position:absolute;left:-10%;right:-10%;bottom:-6%;height:46%;z-index:2;pointer-events:none;
  background:linear-gradient(180deg,transparent,rgba(9,20,34,.42) 42%,rgba(6,12,22,.78));
  border-radius:50% 50% 0 0;
  filter:blur(calc(3px * var(--k)));
}
/* 场景投影层：把整块五域的影子投在「地面」上 */
.w3d-scene::after{
  content:'';position:absolute;left:0;top:0;width:1px;height:1px;
  transform:translate3d(0,0,0);
  box-shadow:
    0 0 0 1px rgba(0,0,0,0),
    0 calc(16px * var(--k)) calc(34px * var(--k)) rgba(0,0,0,.55);
  pointer-events:none;
}
.w3d-scene{
  /* 相机轨道：默认视角自带轻微俯角，配合拖拽形成环绕感 */
  --camZ:1;
}
.w3d-plate{
  /* 板块厚度与边缘光 */
  --edge:0;
  filter:drop-shadow(0 calc(10px * var(--k)) calc(20px * var(--k)) rgba(0,0,0,.42));
}
/* 板块顶面高光：模拟光源从左上打来 */
.w3d-face{
  background:
    linear-gradient(145deg,rgba(255,255,255,.14),rgba(255,255,255,0) 42%),
    radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--rc) 26%,transparent),transparent 72%),
    linear-gradient(180deg,rgba(38,62,94,.96),rgba(19,34,55,.96));
  box-shadow:
    0 0 calc(40px * var(--k)) color-mix(in srgb,var(--rc) 34%,transparent),
    inset 0 calc(2px * var(--k)) 0 rgba(255,255,255,.20),
    inset 0 0 calc(34px * var(--k)) rgba(0,0,0,.44);
  border-width:calc(2px * var(--k));
}
/* 板块底面加厚：16px → 随缩放加厚，形成「浮岛」观感 */
.w3d-under{
  background:linear-gradient(180deg,rgba(14,26,44,.96),rgba(5,10,18,.98));
  border-width:calc(2px * var(--k));
  border-color:color-mix(in srgb,var(--rc) 55%,transparent);
  transform:translateZ(calc(-22px * var(--k)));
  box-shadow:0 calc(10px * var(--k)) calc(24px * var(--k)) rgba(0,0,0,.55);
}
/* 板块四侧壁：用两个伪元素模拟厚度侧面 */
.w3d-plate .w3d-float::before{
  content:'';position:absolute;inset:0;border-radius:18px;pointer-events:none;
  background:linear-gradient(180deg,transparent 58%,rgba(4,9,17,.92) 100%);
  transform:translateZ(calc(-1px * var(--k)));
  z-index:-1;
}
/* 门派节点立体化：圆点变成立柱 + 底座光环 */
.w3d-plate .sect-node i{
  width:calc(13px * var(--k));height:calc(13px * var(--k));
  border-radius:50%;
  background:radial-gradient(circle at 34% 30%,#ffffff,var(--gold) 44%,rgba(201,162,39,.28) 100%);
  box-shadow:
    0 0 calc(9px * var(--k)) rgba(255,217,110,.85),
    0 calc(3px * var(--k)) calc(5px * var(--k)) rgba(0,0,0,.6),
    inset 0 0 calc(4px * var(--k)) rgba(255,255,255,.6);
  transform:translateZ(calc(8px * var(--k)));
  animation:nodePulse 2.6s var(--ease-in-out) infinite;
}
@keyframes nodePulse{
  0%,100%{box-shadow:0 0 calc(8px * var(--k)) rgba(255,217,110,.7),0 calc(3px * var(--k)) calc(5px * var(--k)) rgba(0,0,0,.6),inset 0 0 calc(4px * var(--k)) rgba(255,255,255,.6);}
  50%{box-shadow:0 0 calc(18px * var(--k)) rgba(255,217,110,.95),0 calc(3px * var(--k)) calc(5px * var(--k)) rgba(0,0,0,.6),inset 0 0 calc(4px * var(--k)) rgba(255,255,255,.6);}
}
.w3d-plate .sect-node.seen i{
  background:radial-gradient(circle at 34% 30%,#ffffff,var(--cyan-soft) 44%,rgba(0,191,255,.30) 100%);
  box-shadow:0 0 calc(10px * var(--k)) rgba(126,231,255,.8),0 calc(3px * var(--k)) calc(5px * var(--k)) rgba(0,0,0,.6);
}
/* 门派标签：立牌带底座投影，像真的插在地面上 */
.w3d-plate .sect-node span{
  font-size:calc(13.5px * var(--k) * var(--fm));
  color:#f2fbff;
  text-shadow:
    0 1px 3px rgba(0,0,0,.95),
    0 0 calc(10px * var(--k)) rgba(0,191,255,.55);
  transform:translateZ(calc(30px * var(--k))) rotateX(calc(-1*var(--rx,58deg))) rotateY(calc(-1*var(--ry,0deg)));
  transform-origin:50% 100%;
}
/* 舞台内浮尘（第二层视差） */
.w3d-stage .w3d-mote{
  position:absolute;border-radius:50%;pointer-events:none;z-index:3;
  background:radial-gradient(circle,rgba(255,255,255,.9),rgba(126,231,255,.35) 45%,transparent 72%);
  animation:moteDrift linear infinite;
}
@keyframes moteDrift{
  0%{transform:translate3d(0,0,0);opacity:0;}
  15%{opacity:.85;}
  85%{opacity:.6;}
  100%{transform:translate3d(18px,-90px,0);opacity:0;}
}

/* ================================================================
   C2 · 3D 面板特效：突破天雷 / 飞升虹光 / 心魔漩涡
   ================================================================ */
#breakFx{overflow:hidden;}
body.break-flash #breakFx{
  background:
    radial-gradient(circle at 50% 30%,rgba(255,255,255,.55),transparent 16%),
    radial-gradient(circle at 50% 58%,rgba(255,233,168,.50),rgba(255,217,110,.12) 34%,transparent 62%);
  animation:breakRipple 1.2s ease-out forwards;
}
@keyframes breakRipple{
  0%{opacity:0;transform:scale(.86);}
  14%{opacity:1;transform:scale(1);}
  100%{opacity:0;transform:scale(1.28);}
}
/* 天雷：突破时随机落下的电弧 */
#breakFx .thunder{
  position:absolute;top:-8%;width:calc(3px * var(--k));height:60%;
  background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(126,231,255,.55),transparent);
  filter:drop-shadow(0 0 calc(10px * var(--k)) rgba(126,231,255,.9));
  opacity:0;
  animation:thunderStrike .5s ease-out;
}
@keyframes thunderStrike{
  0%{opacity:0;transform:translateX(0) scaleY(.6);}
  12%{opacity:1;transform:translateX(calc(var(--tx,0px))) scaleY(1);}
  100%{opacity:0;transform:translateX(calc(var(--tx,0px))) scaleY(1.1);}
}
/* 飞升虹光 */
body.ascend-fx::after{
  content:'';position:fixed;inset:0;z-index:69;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(126,231,255,.22) 38%,transparent 72%);
  animation:ascendBeam 2.4s var(--ease-out) forwards;
}
@keyframes ascendBeam{
  0%{opacity:0;transform:translateY(40%);}
  18%{opacity:.95;}
  100%{opacity:0;transform:translateY(-60%);}
}
/* 心魔漩涡 */
body.demon-haze::after{
  background:
    radial-gradient(ellipse at 50% 50%,transparent 48%,rgba(10,4,16,.58) 100%),
    conic-gradient(from 0deg at 50% 50%,rgba(90,60,180,.18),rgba(20,8,40,.05) 40%,rgba(120,80,220,.16) 72%,rgba(20,8,40,.05));
  animation:hazeDrift 9s ease-in-out infinite alternate;
}

/* ================================================================
   B2 · 华丽化：面板纹章 / 标题装饰 / 徽章化
   ================================================================ */
/* HUD 徽章化：境界盒变「玉牌」，加暗金边框与云雷角 */
.realm-box{
  border-color:rgba(255,233,168,.40);
  background:
    linear-gradient(160deg,rgba(255,233,168,.20),rgba(0,191,255,.08) 70%,rgba(0,191,255,.04));
  box-shadow:
    inset 0 0 calc(18px * var(--k)) rgba(255,217,110,.16),
    inset 0 1px 0 rgba(255,255,255,.20),
    0 0 calc(14px * var(--k)) rgba(0,191,255,.16);
  border-radius:calc(10px * var(--k));
}
.realm-box::after{
  content:'';position:absolute;inset:calc(3px * var(--k));border-radius:calc(7px * var(--k));
  border:1px solid rgba(255,233,168,.20);pointer-events:none;
}
.realm-box .r1{
  color:#fff3d0;
  text-shadow:0 0 calc(14px * var(--k)) rgba(255,217,110,.55);
  letter-spacing:calc(1px * var(--k));
}
/* 版本徽章 */
.ver-tag{
  background:linear-gradient(135deg,rgba(255,233,168,.16),rgba(0,191,255,.10));
  border-color:rgba(255,233,168,.32);
  color:var(--gold);
  box-shadow:0 0 calc(10px * var(--k)) rgba(255,217,110,.16);
}
/* 资源胶囊：稀有度感知 */
.res-item{
  background:linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02));
  border-color:rgba(255,255,255,.10);
  transition:transform var(--dur-2) var(--ease),box-shadow var(--dur-2) var(--ease),border-color var(--dur-2) var(--ease);
}
.res-item:hover{
  transform:translateY(-1px);
  border-color:rgba(255,233,168,.40);
  box-shadow:0 0 calc(14px * var(--k)) rgba(255,233,168,.18);
}
/* 面板标题：加云纹前缀 */
.sec-title{
  letter-spacing:calc(2px * var(--k));
  color:#a8f0ff;
}
.sec-title::before{
  content:'';width:calc(4px * var(--k));height:calc(1.05em);border-radius:2px;flex:0 0 auto;
  background:linear-gradient(180deg,var(--gold),var(--cyan));
  box-shadow:0 0 calc(8px * var(--k)) rgba(255,217,110,.55);
}
/* 按钮：暗金描边 + 内发光 */
.btn{
  border-color:rgba(255,233,168,.22);
  background:
    linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,0) 46%),
    linear-gradient(180deg,rgba(0,191,255,.22),rgba(0,191,255,.08));
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.16),
    inset 0 0 calc(16px * var(--k)) rgba(0,191,255,.08),
    0 calc(4px * var(--k)) calc(14px * var(--k)) rgba(0,0,0,.34);
}
.btn:hover{
  border-color:rgba(255,233,168,.55);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.24),
    inset 0 0 calc(18px * var(--k)) rgba(0,191,255,.14),
    0 calc(9px * var(--k)) calc(24px * var(--k)) rgba(0,0,0,.44),
    0 0 calc(20px * var(--k)) rgba(255,217,110,.22);
}
/* 主按钮：暗金流光 */
.btn.hero{
  background:
    linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 46%),
    linear-gradient(100deg,rgba(0,191,255,.42),rgba(126,231,255,.24) 54%,rgba(255,217,110,.30));
  border-color:rgba(255,233,168,.70);
  text-shadow:0 0 calc(16px * var(--k)) rgba(255,233,168,.50);
  letter-spacing:calc(2px * var(--k));
}
/* 弹层面板：玻璃拟态 */
#sheet{
  background:
    linear-gradient(180deg,rgba(46,76,112,.94),rgba(23,39,64,.96) 46%,rgba(13,23,38,.98));
  backdrop-filter:blur(calc(10px * var(--k))) saturate(1.15);
  -webkit-backdrop-filter:blur(calc(10px * var(--k))) saturate(1.15);
  border-color:rgba(255,233,168,.24);
  box-shadow:
    0 calc(-16px * var(--k)) calc(56px * var(--k)) rgba(0,0,0,.68),
    inset 0 1px 0 rgba(255,255,255,.14),
    inset 0 0 calc(60px * var(--k)) rgba(0,191,255,.05);
}
/* 弹层标题：云纹分隔 */
.sheet-head h2{
  color:#c8f4ff;
  text-shadow:0 0 calc(18px * var(--k)) rgba(0,191,255,.45);
}
/* 卡片：稀有度氛围 + 悬浮 */
.card{
  background:
    linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.012)),
    var(--panel);
  border-color:rgba(255,255,255,.10);
}
/* 结算盒：暗金边框 + 云纹 */
.box{
  background:
    radial-gradient(calc(520px * var(--k)) calc(170px * var(--k)) at 50% -8%,rgba(255,233,168,.16),transparent 70%),
    linear-gradient(165deg,#2b4869,#0e1b2d);
  border-color:rgba(255,233,168,.34);
  box-shadow:
    var(--shadow-lg),
    inset 0 1px 0 rgba(255,255,255,.14),
    0 0 calc(48px * var(--k)) rgba(255,217,110,.12);
}
.box::after{
  content:'';position:absolute;left:8%;right:8%;bottom:calc(10px * var(--k));height:1px;
  background:linear-gradient(90deg,transparent,rgba(255,233,168,.42),transparent);
}
/* 入道页标题：书法感 + 金光 */
#startOverlay .box h1{
  font-family:"Songti SC","STSong","SimSun","Noto Serif SC",serif;
  font-size:var(--fs-title);
  letter-spacing:calc(10px * var(--k));
  color:#fff6dc;
  text-shadow:
    0 0 calc(20px * var(--k)) rgba(255,217,110,.70),
    0 0 calc(56px * var(--k)) rgba(255,217,110,.36),
    0 calc(3px * var(--k)) calc(6px * var(--k)) rgba(0,0,0,.55);
}
/* 灵珠：更强烈的体积光 */
.orb-core{
  box-shadow:
    0 0 calc(26px * var(--k)) rgba(255,217,110,.85),
    inset calc(-4px * var(--k)) calc(-5px * var(--k)) calc(12px * var(--k)) rgba(90,60,0,.55),
    inset calc(3px * var(--k)) calc(3px * var(--k)) calc(8px * var(--k)) rgba(255,255,255,.60);
}
/* 抉择弹窗：紫金 */
.choice-box{
  border-color:rgba(177,151,252,.55);
  box-shadow:
    var(--shadow-lg),
    0 0 calc(48px * var(--k)) rgba(151,117,250,.28),
    inset 0 1px 0 rgba(255,255,255,.14);
}
/* 消息气泡：更通透的玻璃感 */
.msg{
  background:var(--mbg);
  backdrop-filter:blur(calc(4px * var(--k)));
  -webkit-backdrop-filter:blur(calc(4px * var(--k)));
  border-color:rgba(255,255,255,.10);
}
/* 巨大事件：加辉光边 */
.msg.lore{
  box-shadow:
    0 0 calc(26px * var(--k)) rgba(255,217,110,.28),
    inset 0 0 calc(26px * var(--k)) rgba(255,233,168,.10);
}

/* ================================================================
   B3 · 大屏内容分栏工具类
   ================================================================ */
.sheet-cols{display:block;}
.sheet-cols .col-title{
  font-size:var(--fs-h2);color:#a8f0ff;margin:0 0 calc(10px * var(--k));
  padding-bottom:calc(6px * var(--k));
  border-bottom:1px dashed rgba(0,191,255,.26);
  display:flex;align-items:center;gap:calc(8px * var(--k));
}
.sheet-cols .col-title::before{
  content:'';width:calc(4px * var(--k));height:calc(1.05em);border-radius:2px;
  background:linear-gradient(180deg,var(--gold),var(--cyan));
}
@media (min-width:2560px){
  .sheet-cols{display:grid;grid-template-columns:1fr 1fr;gap:calc(16px * var(--k)) calc(26px * var(--k));align-items:start;}
}

/* ================================================================
   B4 · v1.8 新增内容组件样式
   ================================================================ */
/* 套装徽记 */
.set-badge{
  display:inline-flex;align-items:center;gap:calc(5px * var(--k));
  font-size:calc(13.5px * var(--k) * var(--fm));line-height:1.6;
  padding:calc(1px * var(--k)) calc(9px * var(--k));
  border-radius:999px;white-space:nowrap;
  background:linear-gradient(135deg,rgba(255,217,110,.20),rgba(255,233,168,.07));
  border:1px solid rgba(255,217,110,.45);color:var(--gold);
}
.set-badge.on{
  background:linear-gradient(135deg,rgba(255,217,110,.34),rgba(255,233,168,.14));
  box-shadow:0 0 calc(12px * var(--k)) rgba(255,217,110,.35);
}
.set-badge .sb-n{font-weight:700;}
/* 套装进度点 */
.set-pips{display:inline-flex;gap:calc(3px * var(--k));vertical-align:middle;}
.set-pips i{
  width:calc(7px * var(--k));height:calc(7px * var(--k));border-radius:50%;
  background:rgba(255,255,255,.14);border:1px solid rgba(255,233,168,.35);
}
.set-pips i.on{background:var(--gold);box-shadow:0 0 calc(6px * var(--k)) rgba(255,217,110,.8);}
/* 法宝技能槽 */
.trap-slot{
  display:flex;align-items:center;gap:calc(9px * var(--k));
  padding:calc(9px * var(--k)) calc(11px * var(--k));
  border-radius:var(--r-md);
  background:linear-gradient(135deg,rgba(177,151,252,.16),rgba(0,191,255,.08));
  border:1px solid rgba(177,151,252,.34);
  margin-top:calc(8px * var(--k));
}
.trap-slot .ts-ico{
  width:calc(30px * var(--k));height:calc(30px * var(--k));flex:0 0 auto;
  display:flex;align-items:center;justify-content:center;border-radius:50%;
  background:rgba(0,0,0,.30);border:1px solid rgba(177,151,252,.45);color:#d0bfff;
  font-size:calc(16px * var(--k) * var(--fm));
}
.trap-slot .ts-n{font-size:calc(16px * var(--k) * var(--fm));font-weight:600;color:#e3d9ff;line-height:1.5;}
.trap-slot .ts-d{font-size:calc(13.5px * var(--k) * var(--fm));color:var(--muted);line-height:1.6;}
/* 秘境分层（层数徽标） */
.floor-badge{
  display:inline-block;min-width:calc(52px * var(--k));text-align:center;
  font-size:calc(13px * var(--k) * var(--fm));line-height:1.6;padding:calc(1px * var(--k)) calc(8px * var(--k));
  border-radius:999px;
  background:linear-gradient(135deg,rgba(0,191,255,.20),rgba(0,191,255,.06));
  border:1px solid rgba(0,191,255,.40);color:var(--cyan-soft);
}
.floor-badge.deep{
  background:linear-gradient(135deg,rgba(177,151,252,.24),rgba(177,151,252,.08));
  border-color:rgba(177,151,252,.50);color:#d0bfff;
}
/* 任务日志时间轴 */
.log-timeline{position:relative;padding-left:calc(26px * var(--k));}
.log-timeline::before{
  content:'';position:absolute;left:calc(9px * var(--k));top:calc(6px * var(--k));bottom:calc(6px * var(--k));
  width:2px;border-radius:2px;
  background:linear-gradient(180deg,var(--gold-dim),var(--cyan-dim),transparent);
  opacity:.55;
}
.log-item{
  position:relative;margin-bottom:calc(10px * var(--k));
  padding:calc(9px * var(--k)) calc(12px * var(--k));
  border-radius:var(--r-md);
  background:var(--panel);border:1px solid var(--line-soft);
}
.log-item::before{
  content:'';position:absolute;left:calc(-21px * var(--k));top:calc(14px * var(--k));
  width:calc(10px * var(--k));height:calc(10px * var(--k));border-radius:50%;
  background:var(--gold);box-shadow:0 0 calc(9px * var(--k)) rgba(255,217,110,.85);
}
.log-item.fail::before{background:var(--danger-dim);box-shadow:0 0 calc(9px * var(--k)) rgba(224,49,49,.75);}
.log-item.abandon::before{background:var(--dim);box-shadow:none;}
.log-item .li-time{font-size:calc(13px * var(--k) * var(--fm));color:var(--dim);line-height:1.6;}
.log-item .li-name{font-size:calc(16.5px * var(--k) * var(--fm));font-weight:600;color:var(--gold);line-height:1.5;margin-top:calc(1px * var(--k));}
.log-item .li-desc{font-size:calc(14.5px * var(--k) * var(--fm));color:var(--muted);line-height:1.7;margin-top:calc(3px * var(--k));}
/* 书信 / 函件 */
.letter{
  position:relative;
  padding:calc(13px * var(--k)) calc(15px * var(--k));
  border-radius:var(--r-md);margin-bottom:calc(10px * var(--k));
  background:
    linear-gradient(180deg,rgba(76,62,38,.42),rgba(40,33,22,.36)),
    repeating-linear-gradient(0deg,rgba(255,233,168,.035) 0 1px,transparent 1px calc(6px * var(--k)));
  border:1px solid rgba(201,162,39,.28);
  border-left:calc(3px * var(--k)) solid var(--gold);
  font-family:"Songti SC","STSong","SimSun","Noto Serif SC",serif;
  color:#efe3c8;
}
.letter .lt-head{display:flex;justify-content:space-between;align-items:baseline;gap:calc(10px * var(--k));flex-wrap:wrap;}
.letter .lt-from{font-size:calc(16.5px * var(--k) * var(--fm));color:var(--gold);font-weight:600;}
.letter .lt-time{font-size:calc(13px * var(--k) * var(--fm));color:var(--dim);font-family:inherit;}
.letter .lt-body{font-size:calc(16px * var(--k) * var(--fm));line-height:2.05;margin-top:calc(7px * var(--k));}
.letter.unread{border-left-color:var(--cyan);box-shadow:0 0 calc(14px * var(--k)) rgba(0,191,255,.16);}
/* 轮回 / 转世面板 */
.reinc-row{
  display:flex;align-items:center;gap:calc(11px * var(--k));
  padding:calc(10px * var(--k)) calc(13px * var(--k));
  border-radius:var(--r-md);margin-bottom:calc(8px * var(--k));
  background:linear-gradient(135deg,rgba(151,117,252,.14),rgba(0,191,255,.06));
  border:1px solid rgba(177,151,252,.32);
}
.reinc-row .rr-l{font-size:calc(16px * var(--k) * var(--fm));font-weight:600;color:#d6c8ff;flex:1 1 auto;min-width:0;}
.reinc-row .rr-v{font-size:calc(16px * var(--k) * var(--fm));color:var(--gold);font-weight:700;white-space:nowrap;}
/* 悬赏榜 */
.bounty-item{
  display:flex;align-items:center;gap:calc(11px * var(--k));
  padding:calc(10px * var(--k)) calc(13px * var(--k));
  border-radius:var(--r-md);margin-bottom:calc(8px * var(--k));
  background:linear-gradient(135deg,rgba(255,169,77,.13),rgba(28,52,80,.62));
  border:1px solid rgba(255,169,77,.34);
}
.bounty-item .bi-ico{
  width:calc(34px * var(--k));height:calc(34px * var(--k));flex:0 0 auto;
  display:flex;align-items:center;justify-content:center;border-radius:50%;
  background:rgba(0,0,0,.28);border:1px solid rgba(255,169,77,.45);color:var(--warn);
  font-size:calc(18px * var(--k) * var(--fm));
}
.bounty-item .bi-main{flex:1 1 auto;min-width:0;}
.bounty-item .bi-n{font-size:calc(16.5px * var(--k) * var(--fm));font-weight:600;color:var(--gold);line-height:1.5;}
.bounty-item .bi-d{font-size:calc(13.5px * var(--k) * var(--fm));color:var(--muted);line-height:1.6;}
.bounty-item .bi-r{font-size:calc(14px * var(--k) * var(--fm));color:var(--warn);white-space:nowrap;font-weight:600;}
/* 环境音开关行 */
.env-row{
  display:flex;align-items:center;gap:calc(10px * var(--k));
  padding:calc(8px * var(--k)) 0;
  border-bottom:1px dashed rgba(157,192,218,.16);
}
.env-row .er-n{flex:1 1 auto;font-size:calc(16px * var(--k) * var(--fm));color:var(--text);}
.env-row .er-d{font-size:calc(13.5px * var(--k) * var(--fm));color:var(--dim);}

/* 轮回结局标记 */
.end-emblem{
  font-size:calc(56px * var(--k) * var(--fm));line-height:1.2;text-align:center;
  filter:drop-shadow(0 0 calc(20px * var(--k)) rgba(255,217,110,.6));
  animation:emblemFloat 3.2s var(--ease-in-out) infinite;
}
@keyframes emblemFloat{
  0%,100%{transform:translateY(0) scale(1);}
  50%{transform:translateY(calc(-7px * var(--k))) scale(1.04);}
}

/* ================================================================
   B5 · v1.8 导航行（法宝/套装/悬赏/信匣/日志/轮回）
   ================================================================ */
.grid-v18{grid-template-columns:repeat(6,1fr);}
@media (min-width:1920px){
  .grid-v18{grid-template-columns:repeat(6,1fr);gap:calc(8px * var(--k));}
}
@media (max-width:519px){
  .grid-v18{grid-template-columns:repeat(3,1fr);}
}
@media (max-width:339px){
  .grid-v18{grid-template-columns:repeat(2,1fr);}
}
/* 大屏上导航行不必单独占位：并入 grid3 之后视觉更整 */
@media (min-width:2560px){
  .grid-v18 .btn.ico{padding:calc(11px * var(--k)) calc(5px * var(--k));}
}

/* ================================================================
   C3 · 3D 面板：卡片微立体 + 按钮立体
   ================================================================ */
@media (hover:hover) and (pointer:fine){
  .btn.ico{
    transform-style:preserve-3d;
    transition:transform var(--dur-2) var(--ease-out),box-shadow var(--dur-2) var(--ease);
  }
  .btn.ico:hover{
    transform:translateY(-2px) perspective(400px) rotateX(5deg);
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.24),
      0 calc(10px * var(--k)) calc(24px * var(--k)) rgba(0,0,0,.44),
      0 0 calc(18px * var(--k)) rgba(255,217,110,.20);
  }
  .btn.ico .ico{
    transform:translateZ(calc(6px * var(--k)));
  }
}
/* 秘境分层徽标在历练面板内的可读性 */
.zone-floor-hint{
  font-size:calc(13.5px * var(--k) * var(--fm));color:var(--cyan-soft);
  display:inline-flex;align-items:center;gap:calc(6px * var(--k));
}

/* 任务放弃按钮：与其它按钮同高 */
.q-card-actions .mini.warn{min-width:calc(74px * var(--k));}

/* 结局页按钮组 */
.acts[style*="column"]{gap:calc(10px * var(--k));}
.acts[style*="column"] .btn{width:100%;}

/* ---- v1.8 · 套装档位打勾标记 ---- */
.wt-t-row .got{
  display:inline-block;margin-right:3px;padding:0 4px;border-radius:4px;
  background:linear-gradient(180deg,rgba(105,219,124,.30),rgba(105,219,124,.12));
  color:#b8f5c4;font-size:calc(12px * var(--k) * var(--fm));line-height:1.4;vertical-align:1px;
  box-shadow:0 0 6px rgba(105,219,124,.28);
}

/* ================================================================
   v1.9.1 审计修复 #6：全局键盘焦点可见指示
   ------------------------------------------------------------
   修复前全站只有 1 条 :focus 规则（#nameInput:focus），
   且它还是唯一的 outline:none —— 所有按钮（.btn / .mini / .tab /
   .fc-btn）在键盘聚焦时 outlineStyle 实测为 none，
   视力障碍用户完全不知道焦点在哪。
   这里补一条全局兜底：focus-visible 只在键盘操作时出现，
   不影响鼠标点击的观感。
   ================================================================ */
:where(button,[role="tab"],input,textarea,select,a):focus-visible{
  outline:calc(2px * var(--k)) solid var(--cyan-soft);
  outline-offset:calc(2px * var(--k));
  border-radius:calc(4px * var(--k));
}
/* 段控（<button role="tab">）聚焦时给更明确的底色 */
.tab:focus-visible{
  background:var(--cyan-a20);
  color:var(--cyan-soft);
}
/* 移除浏览器默认 outline 的场景（仅对已自定义焦点环的元素） */
#nameInput:focus-visible{
  outline:calc(2px * var(--k)) solid var(--cyan-soft);
  outline-offset:calc(1px * var(--k));
}

/* ================================================================
   v1.9.1 审计修复 #7：2K 屏字号割裂 —— 补齐漏网的 49 类元素
   ------------------------------------------------------------
   审计实测（2560px，--k=1.34）：全站 246 处 font-size:Npx 是裸像素值，
   css_v18 只接管了 33 个类，其余 49 类在 2K 屏上仍是固定像素 ——
   同一个面板里出现字号割裂（.card .d 21.44px 随缩放，
   .wt-card-d 17px 锁死，前者比后者大 26%，层级完全颠倒）。

   根因：这些类都写在 head.html 的裸 px 声明里，没有走 --k。
   这里按「同一个选择器、同一优先级、注入在后」的规则补齐，
   让它们与已覆盖的 33 类行为一致。
   同时把行高补到 ≥1.8（正文类 ≥2.0），修掉审计缺陷 #10 的行高不足。
   ================================================================ */

/* ---- 3D 舆图 / 探索板块 ---- */
.rb-foot{font-size:calc(13px * var(--k) * var(--fm));line-height:1.9;}
.w3d-region{font-size:calc(13px * var(--k) * var(--fm));line-height:1.9;}
.rb-count{font-size:calc(13px * var(--k) * var(--fm));line-height:1.9;}
.rb-glyph{font-size:calc(22px * var(--k) * var(--fm));line-height:1.8;}

/* ---- 面板基础 ---- */
.btn small{font-size:calc(14.5px * var(--k) * var(--fm));line-height:1.9;}
.row2{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.empty{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.rs-d,.rs-c{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.fc-stat{font-size:calc(14px * var(--k) * var(--fm));line-height:1.9;}
.fc-btn{font-size:calc(15px * var(--k) * var(--fm));line-height:1.9;}
.fc-name{font-size:calc(17px * var(--k) * var(--fm));line-height:1.9;}

/* ---- 大世界任务卡 ---- */
.wt-q-kind{font-size:calc(14px * var(--k) * var(--fm));line-height:2.0;}
.wt-card-tag{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.wt-card-f{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.wt-page{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.wt-card-d{font-size:calc(17px * var(--k) * var(--fm));line-height:2.0;}
.wt-card-name{font-size:calc(20px * var(--k) * var(--fm));line-height:1.9;}
.wt-q-grid{font-size:calc(16px * var(--k) * var(--fm));line-height:2.0;}
.wt-t-row{font-size:calc(16px * var(--k) * var(--fm));line-height:1.95;}
.wt-npc-line{font-size:calc(17px * var(--k) * var(--fm));line-height:2.0;}

/* ---- 名册 / NPC / 面板杂项 ---- */
.mc-n{font-size:calc(16px * var(--k) * var(--fm));line-height:1.9;}
.mc-s,.mc-sk{font-size:calc(15px * var(--k) * var(--fm));line-height:2.0;}
.fnd-label{font-size:calc(16px * var(--k) * var(--fm));line-height:1.9;}
.fnd-tip{font-size:calc(16px * var(--k) * var(--fm));line-height:1.9;}
.fnd-note{font-size:calc(16px * var(--k) * var(--fm));line-height:1.9;}
.fnd-value{font-size:calc(25px * var(--k) * var(--fm));line-height:1.8;}

/* ---- 表格 ---- */
td,th{font-size:calc(17px * var(--k) * var(--fm));line-height:2.0;}

/* ---- v1.9.1：其余行高不足 2.0 的正文类 ---- */
.card .t{line-height:1.9;}
.bi-n{line-height:1.9;}
.li-name,.ts-n{line-height:1.9;}
.bi-d,.li-time,.ts-d,.set-pips,.sb-n{line-height:1.9;}
.counter .cl{line-height:1.9;}
.counter .cv{line-height:1.9;}
.tag{line-height:1.9;}
.w3d-hint{line-height:1.9;}
textarea.save-io{line-height:1.9;}
