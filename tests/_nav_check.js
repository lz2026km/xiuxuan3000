/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* ================================================================
   v5 nav check: icon nav / floating cultivate / version tag / zh-Hant cleanup
   (Chinese literals escaped as \uXXXX to avoid GBK CLI decoding issues)
   ================================================================ */
const fs = require('fs');
/* path 已在文件头声明 */
const target = process.argv[2] || path.join(REPO_ROOT, 'out', 'game.html');
const t = fs.readFileSync(target, 'utf8');

let pass = 0, fail = 0;
const bad = [];
function ok(c, m){ if(c) pass++; else { fail++; bad.push(m); } }

/* ---- A. nav buttons are iconized ---- */
const navStart = t.indexOf('<nav id="actions">');
const navEnd = t.indexOf('</nav>', navStart);
const nav = navStart >= 0 ? t.slice(navStart, navEnd) : '';

/* 导航按钮清单（显式比对，避免再加功能时写死数字误报）：
   v1.9 起「大世界」被拆出 #breakRow 独立成常驻入口（桌面端左轨「核心」区），
   因此它排在「突破」之前 —— 顺序变化是有意的结构升级。
   突破 1 + 大世界 1 + 主功能 8（历练/坊市/炼丹/功法/宗门/机缘/背包/图鉴）
   + 次级 4（洞府/存档/年鉴/道基）
   + v1.8 新增 6（法宝/套装/悬赏/信匣/日志/轮回）= 20 */
const EXPECTED_NAV = ['open:world','break','open:zones','open:market','open:alchemy','open:arts',
                      'open:sect','open:draw','open:bag','open:dex',
                      'open:cave','save','open:evlog','open:foundation',
                      'open-treasure','open-sets','open-bounty','open-letters','open-tasklog','open-reinc'];
const btnBlocks = [];
{
  const re = /<button\b[\s\S]*?<\/button>/g;
  let m;
  while((m = re.exec(nav)) !== null) btnBlocks.push(m[0]);
}
const navKeys = btnBlocks.map(b => {
  const a = /data-act="([^"]+)"/.exec(b);
  const sh = /data-sheet="([^"]+)"/.exec(b);
  return a ? (sh ? a[1] + ':' + sh[1] : a[1]) : '(no-act)';
});
ok(navKeys.length === EXPECTED_NAV.length,
   'nav button count should be ' + EXPECTED_NAV.length + ' (' + EXPECTED_NAV.join(', ') + '), got ' + navKeys.length);
ok(navKeys.join(',') === EXPECTED_NAV.join(','),
   'nav button set mismatch\n     expected: ' + EXPECTED_NAV.join(', ') +
   '\n     actual:   ' + navKeys.join(', '));

const noSvg = btnBlocks.filter(b => b.indexOf('<svg') < 0);
ok(noSvg.length === 0, 'nav buttons without inline SVG: ' + noSvg.length);

const noPath = btnBlocks.filter(b => b.indexOf('<path') < 0);
ok(noPath.length === 0, 'nav SVGs without <path>: ' + noPath.length);

const badViewBox = btnBlocks.filter(b => !/viewBox="0 0 24 24"/.test(b));
ok(badViewBox.length === 0, 'nav SVG viewBox not uniform 24x24: ' + badViewBox.length);

const badColor = btnBlocks.filter(b => b.indexOf('currentColor') < 0);
ok(badColor.length === 0, 'nav SVG not using currentColor: ' + badColor.length);

/* icon on top, label below */
const badOrder = btnBlocks.filter(b => {
  const si = b.indexOf('<svg'), li = b.indexOf('class="lb"');
  return si < 0 || li < 0 || si > li;
});
ok(badOrder.length === 0, 'nav buttons not laid out icon-above-label: ' + badOrder.length);

/* ---- B. zero remote dependency ---- */
ok(!/<image/i.test(t), 'found <image> element (must be inline SVG only)');
ok(!/https?:\/\//i.test(t.replace(/www\.w3\.org/g, '')), 'found http(s) remote reference');
ok(!/<script[^>]+src\s*=/i.test(t), 'found external <script src>');
ok(!/@import/i.test(t), 'found CSS @import');
ok(!/url\(\s*["']?https?:/i.test(t), 'found remote url() in CSS');

/* ---- C. cultivate is a standalone floating button ---- */
const togCount = (t.match(/data-act="toggle-cultivate"/g) || []).length;
ok(togCount === 1, 'toggle-cultivate should appear exactly once, got ' + togCount);
ok(!/toggle-cultivate/.test(nav), 'cultivate button still inside nav grid');
ok(/id="cultBtn"/.test(t), 'missing floating cultivate button #cultBtn');
ok(/#cultBtn\{[^}]*position:\s*fixed/.test(t), '#cultBtn is not position:fixed');
ok(/id="cultBtn"[\s\S]{0,400}?<svg/.test(t), 'floating cultivate button has no inline SVG');
ok(/right:\s*\d+px/.test(t) || /right:\s*calc/.test(t), 'floating button missing right constraint');
/* JS must not blow away the SVG via innerHTML */
ok(!/cultBtn['"]\)\.innerHTML/.test(t), '#cultBtn still overwritten via innerHTML (would erase SVG)');

/* ---- D. version tag single source of truth ---- */
ok(/var GAME_VERSION\s*=\s*'v1\.[0-9]+(\.[0-9]+)?'/.test(t), 'missing GAME_VERSION constant');
const verMatch = /var GAME_VERSION\s*=\s*'(v[0-9]+\.[0-9]+(?:\.[0-9]+)?)'/.exec(t);
ok(verMatch !== null, 'GAME_VERSION 常量格式异常');
ok(/id="verTag"/.test(t), 'missing top-bar version tag #verTag');
ok(/id="startVer"/.test(t), 'missing start-screen version tag #startVer');
const verRefs = (t.match(/GAME_VERSION/g) || []).length;
ok(verRefs >= 4, 'too few GAME_VERSION references, got ' + verRefs);
const hard = (t.match(/v1\.0/g) || []).length;
ok(hard <= 3, 'too many hardcoded v1.0 literals, got ' + hard);

/* ---- E. traditional Chinese cleanup ----
   The set is derived from _t2s_map.js by keeping only k !== v (real shape changes),
   so same-shape characters are excluded and cannot cause false positives. */
const TRAD = JSON.parse(fs.readFileSync(path.join(__dirname, 'logs_trad_set.json'), 'utf8'));const found = {};
TRAD.forEach(c => { const n = t.split(c).length - 1; if (n) found[c] = n; });
ok(Object.keys(found).length === 0, 'traditional Chinese残留: ' + JSON.stringify(found));

/* ---- F. single-file contract intact ---- */
ok((t.match(/<script/g) || []).length === 1, 'script tag count != 1');
ok((t.match(/<style/g) || []).length === 1, 'style tag count != 1');
ok(t.trim().endsWith('</html>'), 'file does not end with </html>');
ok(/id="breakBtn"/.test(t), 'break button missing');
ok(/id="breakRow"/.test(t), 'break row container missing');

console.log('--- v5 nav independent acceptance ---');
console.log('PASS ' + pass + ' / FAIL ' + fail);
bad.forEach(b => console.log('  [FAIL] ' + b));
console.log('file: ' + path.resolve(target));
console.log('bytes: ' + Buffer.byteLength(t) + ' / lines: ' + t.split(/\r?\n/).length);
process.exit(fail === 0 ? 0 : 1);
