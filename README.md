# 修仙模拟器 · Xiuxuan3000

> 一款纯前端单文件的中文文字修仙模拟器。零远程依赖、零构建运行时、零账号体系，
> 双击 `out/game.html` 即玩。为 **Windows 桌面 2K 宽屏** 深度优化。

---

## 一、这是什么

一款以「宗门弟子视角」为核心的中文文字放置/决策类模拟游戏。玩家从炼气期一路修行至飞升，
经历事件抉择、宗门任务、秘境历练、法宝炼制、结丹渡劫，直至坐化 / 入魔 / 飞升等结局。

**技术形态**：

| 维度 | 说明 |
|---|---|
| 形态 | 纯前端单文件 HTML（`out/game.html`，约 1.7 MB / 1.5 万行） |
| 运行时依赖 | **零**。无 npm 包、无 CDN、无远程字体、无外链图片 |
| 音频 | 全部由 Web Audio `OscillatorNode` **现场合成**，仓库内无任何音源文件 |
| 图标 | 全部为**内联 SVG**，无 `<img>`、无外链 `<script src>`、无 `@import`、无远程 `url()` |
| 存档 | `localStorage`，支持多存档位 |
| 适配 | Windows 桌面 2K 宽屏（2560×1440 起），放弃手机竖屏窄栏 |

---

## 二、快速开始

### 直接玩（无需任何环境）

打开 `out/game.html` 即可。若希望获得完整体验（音效、存档持久化），建议用本地 HTTP 服务：

```bash
npx serve .
# 或
python -m http.server 8080
```

然后访问 `http://localhost:8080/out/game.html`。

### 从源码构建

```bash
git clone git@github.com:lz2026km/xiuxuan3000.git
cd xiuxuan3000
node build.js          # 产物写入 out/game.html
```

> Windows + Git Bash 下若报 `Cannot find module .../node-language-shim.cjs`，
> 请前置 `NODE_OPTIONS= node build.js`（环境变量中的中文路径会被误解码）。

### 跑测试

```bash
cd tests
node _regression_all.js
```

一键串行执行 **17 套**回归套件（数据契约 / 3D 舆图 / 接线 / 各版本 UI / 引擎 / 终检 / 导航 …），
逐套清理 Chrome profile 旧存档，失败自动重试一次以区分「真回归」与「环境抖动」。

> 需要本机安装 **Google Chrome**（测试通过 CDP 驱动无头浏览器），且 `tests/` 下的脚本
> 已做**仓库根自适应**——克隆到任意路径都能直接运行，无需改配置。

---

## 三、目录结构

```
xiuxuan3000/
├── build.js                 构建脚本：按 ORDER 数组拼接 src/ → out/game.html
├── out/
│   └── game.html            ★ 交付产物（单文件，零远程依赖）
├── src/                     源码（按职责拆分，构建时顺序拼接）
│   ├── head.html            HTML 骨架 + 全局样式（<style> 段）
│   ├── data_*.js            数据层：境界/道具/功法/宗门/五域/门派/任务/事件/NPC/机缘
│   ├── engine*.js           引擎层：状态派生/战斗/事件系统/平衡标定/存档/结局
│   ├── ui*.js               UI 层：HUD/弹层/面板/年鉴/桌面多栏化/大世界舆图
│   ├── css_v18.js           v1.8 样式（适老大字号 --fm、双缩放因子 --k）
│   └── css_desktop.js       v1.9 桌面宽屏布局层（三栏 grid，display:contents 摊平）
├── tests/                   17 套回归测试（CDP 无头 Chrome 驱动）
├── docs/                    设计文档：世界设定契约 / 事件规范 / 竞品分析 / 路线图报告
└── .gitignore
```

**构建注入顺序**（`build.js` 的 `ORDER` 数组，顺序不可随意调整）：

```
data_*  →  engine*  →  ui_events  →  ui_v12  →  ui  →  ui_v18  →  ui_desktop  →  audio  →  ui_world
```

---

## 四、两套关键设计

### 1. 双缩放因子：屏幕尺寸 × 适老字号

| 变量 | 作用 | 取值 |
|---|---|---|
| `--k` | 随**屏幕宽度**整体放大 | 1600→1.06 / 1920→1.16 / 2560→1.34 / 3200→1.52 |
| `--fm` | 随**用户选择**放大字号（适老模式） | 默认 1；`html.big-font` → 1.18 |

所有需要放大的尺寸一律写成 `calc(基准值 * var(--k) * var(--fm))`；
**间距（padding / margin / gap）只跟随 `--k`**，避免大字号模式撑破布局。

> ⚠️ **铁律**：新增尺寸时不得写死 `px`，否则 2K 下会与整体脱节。
> ⚠️ 桌面层（`css_desktop.js`）**不得**在自己的 `@media (min-width:1280px)` 里重写 `--k`，
> 否则会覆盖 `css_v18.js` 的 1920/2560/3200 断点。

### 2. `display:contents` 摊平 HUD

v1.9 起 `#hud{display:contents}`，使 `.hud-top` / `.dual` / `.stat-grid` / `#demonRow` /
`.res` / `#hint` / `#deskGuide` 各自成为 `#app` 的 grid item。

**DOM 层级与所有 id 完全不变，JS 零改动** —— 这是 v1.9 能从窄栏大改成三栏宽屏的关键手法。

```
grid-template-columns: var(--rail-w) minmax(0,1fr) var(--side-w);
grid-template-areas:
  "hud  hud   hud"
  "nav  log   dual"
  "nav  log   stats"
  "nav  log   demon"
  "nav  log   res"
  "nav  log   hint"
  "nav  log   guide";
```

---

## 五、当前版本

**v1.9 / v1.9.1** —— Windows 桌面 2K 宽屏版 + 全方位审计升级。

- v1.9：三栏宽屏布局重构、弹层多栏化（2/3/4 列）、大世界舆图常驻入口
- v1.9.1：适老大字号体系闭环（`--fm` 全量补齐 111 处）、密度档布局空洞修复、
  `renderLog` 指纹序列对齐增量渲染、`renderHUD` 签名比对增量

---

## 六、贡献指南

1. 改动 `src/` 下源码，**不要**直接改 `out/game.html`（它是构建产物）
2. 改完必须 `node build.js` 重新构建
3. 必须跑 `cd tests && node _regression_all.js`，17 套全绿才可提交
4. 涉及尺寸的改动一律走 `--k` / `--fm`，不得写死 `px`
5. 新增功能**必须接入分发路径**——写完函数先 grep 确认有调用点，
   并在 `refreshSheet()` 中同步新增分支，否则玩家根本看不到

---

## 七、许可

本项目代码版权归作者所有。
