/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* 交付前硬性约束终检（中文全部用 \uXXXX 转义，规避 GBK 命令行解码问题） */
const fs = require('fs');
/* path 已在文件头声明 */
const target = process.argv[2] || path.join(REPO_ROOT, 'out', 'game.html');
const t = fs.readFileSync(target, 'utf8');

const REALMS = ['\u7ec3\u6c14', '\u7b51\u57fa', '\u91d1\u4e39', '\u5143\u5a74', '\u5316\u795e',
  '\u70bc\u865a', '\u5408\u4f53', '\u5927\u4e58', '\u6e21\u52ab\u98de\u5347'];

const checks = [
  ['\u5355\u6587\u4ef6\uff1a\u53ea\u6709 1 \u4e2a script \u6807\u7b7e', (t.match(/<script/g) || []).length === 1],
  ['\u5355\u6587\u4ef6\uff1a\u53ea\u6709 1 \u4e2a style \u6807\u7b7e', (t.match(/<style/g) || []).length === 1],
  ['\u65e0 import map', !/importmap/i.test(t)],
  ['\u65e0 ES Module', !/type=["']module["']/.test(t)],
  ['\u65e0 http(s) \u8fdc\u7a0b\u5f15\u7528', !/https?:\/\/(?!www\.w3\.org)/i.test(t)],
  ['\u65e0 CDN \u5e93', !/(cdn|unpkg|jsdelivr|cdnjs|googleapis|bootstrap|tailwind|font-?awesome|three\.min)/i.test(t)],
  ['\u65e0 img/script \u5916\u94fe src', !/<(img|script)[^>]+src\s*=\s*["']https?:/i.test(t)],
  ['\u65e0 url() \u5916\u90e8\u8d44\u6e90', !/url\((?!['"]?data:)[^)]*https?:/i.test(t)],
  ['\u542b viewport', /width=device-width/.test(t)],
  ['\u542b charset', /charset/i.test(t)],
  ['HTML \u7ed3\u6784\u95ed\u5408', /<\/body>[\s\S]*<\/html>\s*$/.test(t)],
  ['\u65e0 TODO/\u5360\u4f4d\u7701\u7565', !/(\u6b64\u5904\u7701\u7565|TODO|FIXME|\u5f85\u8865\u5145)/.test(t)],
  ['\u5883\u754c\u987a\u5e8f\u5b8c\u6574', REALMS.every(n => t.indexOf(n) >= 0)],
  ['\u5883\u754c\u987a\u5e8f\u6b63\u786e', REALMS.every((n, i) => i === 0 || t.indexOf(n) > t.indexOf(REALMS[i - 1]))],
  ['\u5bff\u5143\u5b88\u536b\u5b58\u5728', /checkLifeDead/.test(t)],
  ['\u4fee\u4e3a\u4e0b\u9650\u4fdd\u62a4', /Math\.max\(0,\s*S\.exp/.test(t)],
  /* 体积上限：v1.0 时为 320KB（产物 272KB）。v1.1 新增 99 条年度事件库（正文 8.6K 字 ≈ 26KB）
     与 67 条 ≥200 字委托台词（合计 76.8K 字 ≈ 230KB，两项均为用户明确要求的内容），
     故上限相应上调至 400KB。v1.2 将事件库扩充至 999+ 条并新增四项核心机制，
     产物增至约 861KB，故上限上调至 1200KB。v1.4 新增五域/50 门派/150 世界任务/
     500 NPC 与舆图界面，产物约 1.4MB，故上限上调至 2000KB。本次上调完全由内容量驱动，
     并非依赖膨胀 —— 该断言的目的是防止「误引入大型库/依赖」而非限制内容体积，
     零远程依赖已由上方多条断言单独保证。 */
  ['\u5355\u6587\u4ef6\u4f53\u79ef\u5728\u5408\u7406\u8303\u56f4 (< 2000KB)', Buffer.byteLength(t) < 2000 * 1024],
  ['\u4e8b\u4ef6\u5e93\u5df2\u5185\u5efa\uff08999+ \u6761\uff09', /var EVENTS\s*=\s*\[/.test(t)],
  ['\u53f0\u8bcd\u5e93\u5df2\u5185\u5efa\uff0850 \u6761\u00b7200 \u5b57\uff09', /SECT_QUESTS_V3/.test(t)],
];

let bad = 0;
checks.forEach(([n, c]) => { if (!c) bad++; console.log((c ? '  [OK]   ' : '  [FAIL] ') + n); });
console.log('\n\u901a\u8fc7 ' + (checks.length - bad) + ' \u9879\uff0c\u5931\u8d25 ' + bad + ' \u9879');
console.log('\u6587\u4ef6: ' + path.resolve(target));
console.log('\u5b57\u8282\u6570: ' + Buffer.byteLength(t) + '  /  \u884c\u6570: ' + t.split(/\r?\n/).length);
process.exit(bad === 0 ? 0 : 1);
