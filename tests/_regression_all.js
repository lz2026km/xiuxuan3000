/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.5 一键回归：清各 Chrome profile 的旧存档后串行跑全部测试并汇总 */
const {spawnSync}=require('child_process');
const fs=require('fs');
const ROOT=__dirname;                 /* 测试套件所在目录（tests/） */
const GAME_URL='file:///' + path.join(REPO_ROOT,'out','game.html');
function cleanProfile(dir){
  const ls=path.join(dir,'Default','Local Storage');
  try{ fs.rmSync(ls,{recursive:true,force:true}); }catch(e){}
}
const SUITES=[
  ['数据契约 _data_check_v14.js',   'node _data_check_v14.js', null],
  ['3D 舆图 _w3d_check.js',         'node _w3d_check.js', 'cdp_w3d'],
  ['接线专项 _wiring_check_v14.js', 'node _wiring_check_v14.js', 'cdp_wire'],
  ['v1.4 UI _check_v14.js',         'node _check_v14.js ' + GAME_URL, 'cdp_v14'],
  ['v1.5 UI _check_v15.js',         'node _check_v15.js', 'cdp_v15'],
  ['v1.5.2 专项 _check_v152.js',    'node _check_v152.js', 'cdp_v152'],
  ['v1.6 全量 _check_v16.js',       'node _check_v16.js', 'cdp_v16'],
  ['v1.8 专项 _check_v18.js',       'node _check_v18.js', 'cdp_v18'],
  ['v1.9 桌面宽屏 _check_v19.js',    'node _check_v19.js', 'cdp_v19'],
  ['v1.9.1 审计升级 _check_v20.js',  'node _check_v20.js', 'cdp_v20'],
  ['终检 _final_check.js',          'node _final_check.js', null],
  ['导航 _nav_check.js',            'node _nav_check.js', null],
  ['升级点 _upgrade_test_v13.js',   'node _upgrade_test_v13.js', null],
  ['引擎 v1.2 _event_test_v12.js',  'node _event_test_v12.js', null],
  ['UI v1.3 _ui_check_v13.js',      'node _ui_check_v13.js', 'cdp_v13'],
  ['精品化 _polish_check_v13.js',   'node _polish_check_v13.js', null],
  ['UI v1.2 _ui_check_v12.js',      'node _ui_check_v12.js', null],
];
let pass=0, fail=0, failed=[];
console.log('=== 修仙模拟器 · 一键回归（'+SUITES.length+' 套） ===\n');
for(const [name,cmd,prof] of SUITES){
  if(prof) cleanProfile(path.join(ROOT,prof));
  const t0=Date.now();
  const r=spawnSync('node', cmd.split(' ').slice(1), {cwd:ROOT, encoding:'utf8', timeout:240000,
    env:Object.assign({},process.env,{NODE_OPTIONS:''})});
  const dur=((Date.now()-t0)/1000).toFixed(1)+'s';
  const okc=r.status===0;
  if(okc){ pass++; console.log('  [OK]   '+name+' ('+dur+')'); }
  else{
    fail++; failed.push(name);
    console.log('  [FAIL] '+name+' ('+dur+') exit='+r.status);
    const out=(r.stdout||'')+(r.stderr||'');
    const lines=out.split('\n').filter(l=>/FAIL|Error|错误|失败/.test(l)).slice(0,6);
    lines.forEach(l=>console.log('         '+l.trim().slice(0,160)));
    /* 失败重试一次：CDP 无头浏览器偶发因上一套的 Chrome 进程未退干净而抢资源，
       单跑通常通过。重试用于区分「真回归」与「环境抖动」。 */
    console.log('         ↻ 重试一次以排除环境抖动…');
    const r2=spawnSync('node', cmd.split(' ').slice(1), {cwd:ROOT, encoding:'utf8', timeout:240000,
      env:Object.assign({},process.env,{NODE_OPTIONS:''})});
    if(r2.status===0){
      fail--; failed.pop();
      console.log('  [OK]   '+name+' (重试通过)');
    }
  }
  /* 让上一套的 Chrome 子进程彻底退出，避免下一套抢端口/抢 profile */
  try{ spawnSync('cmd',['/c','ping','-n','2','127.0.0.1'],{stdio:'ignore'}); }catch(e){}
}
console.log('\n=== 汇总：通过 '+pass+' 套 / 失败 '+fail+' 套 ===');
if(failed.length) console.log('失败清单：\n  - '+failed.join('\n  - '));
process.exit(fail?1:0);
