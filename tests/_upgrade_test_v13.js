/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.3 升级点系统专项测试 */
const fs=require('fs'), vm=require('vm');
const GAME=path.join(REPO_ROOT, 'out','game.html');
const html=fs.readFileSync(GAME,'utf8');
const code=html.match(/<script>\n([\s\S]*?)\n<\/script>/)[1];
const noop=function(){};
const fakeEl={style:{},classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
  querySelector:()=>null,querySelectorAll:()=>[],appendChild:noop,setAttribute:noop,
  getAttribute:()=>null,textContent:'',innerHTML:'',addEventListener:noop,
  removeEventListener:noop,focus:noop,blur:noop,
  getBoundingClientRect:()=>({width:0,height:0,left:0,top:0,right:0,bottom:0}),
  scrollTop:0,scrollHeight:0,clientHeight:0,offsetWidth:0};
const document={body:fakeEl,documentElement:fakeEl,createElement:()=>Object.assign({},fakeEl),
  getElementById:()=>null,querySelector:()=>Object.assign({},fakeEl),querySelectorAll:()=>[],
  addEventListener:noop,activeElement:null};
const storage={};
const localStorage={getItem:k=>(k in storage?storage[k]:null),setItem:(k,v)=>{storage[k]=String(v);},removeItem:k=>{delete storage[k];}};
const ctx={console,Math,Date,JSON,isFinite,isNaN,Number,String,Object,Array,parseInt,parseFloat,RegExp,Error,
  setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop,requestAnimationFrame:noop,
  document,localStorage,navigator:{userAgent:'node'},location:{href:'file:///'}};
ctx.window=ctx;ctx.globalThis=ctx;
vm.createContext(ctx);vm.runInContext(code,ctx,{filename:'game.js'});
const G=ctx;
let pass=0,fail=0;const failures=[];
function ok(n,c,d){ if(c)pass++;else{fail++;failures.push(n+(d?' -> '+d:''));} }
const root={k:'金',t:'金灵根',rate:1,trib:1};

/* 1. 初始发放 */
G.S=G.newState('测试者',root);
ok('初始发放 5000 升级点',G.S.upgradePoints===5000,'实际 '+G.S.upgradePoints);
ok('道基四脉初始为 0',JSON.stringify(G.S.foundation)==='{"atk":0,"def":0,"hp":0,"mp":0}',JSON.stringify(G.S.foundation));
ok('升级点取值函数一致',G.upgradePointsVal()===5000);

/* 2. 属性加成接入 */
const atk0=G.totalAtk(),def0=G.totalDef(),hp0=G.maxHp(),mp0=G.maxMp();
G.S.foundation.atk=2;G.S.foundation.def=3;G.S.foundation.hp=1;G.S.foundation.mp=4;
ok('剑骨每级+2攻击',G.totalAtk()===atk0+4,'实际 '+(G.totalAtk()-atk0));
ok('玄甲每级+2防御',G.totalDef()===def0+6,'实际 '+(G.totalDef()-def0));
ok('血海每级+10气血',G.maxHp()===hp0+10,'实际 '+(G.maxHp()-hp0));
ok('灵泉每级+6灵力',G.maxMp()===mp0+24,'实际 '+(G.maxMp()-mp0));

/* 3. 消耗曲线 */
G.S=G.newState('测试者',root);
ok('首级消耗 20',G.foundationCost('atk')===20,'实际 '+G.foundationCost('atk'));
G.S.foundation.atk=1;
ok('次级消耗 30',G.foundationCost('atk')===30,'实际 '+G.foundationCost('atk'));
G.S.foundation.atk=20;
ok('满级消耗为无穷',!isFinite(G.foundationCost('atk')));

/* 4. 消耗与同步 */
G.S=G.newState('测试者',root);
const beforeAtk=G.totalAtk();
ok('升级成功',G.upgradeFoundation('atk')===true);
ok('消耗 20 点',G.S.upgradePoints===4980,'实际 '+G.S.upgradePoints);
ok('等级+1',G.foundationLevel('atk')===1);
ok('攻击实际提升',G.totalAtk()===beforeAtk+2,'实际 '+(G.totalAtk()-beforeAtk));
G.S.upgradePoints=10;
ok('点数不足时拒绝',G.upgradeFoundation('def')===false);
ok('拒绝时不扣点',G.S.upgradePoints===10);
ok('拒绝时不升级',G.foundationLevel('def')===0);

/* 5. 存档持久化 */
G.S=G.newState('测试者',root);
G.upgradeFoundation('hp');G.upgradeFoundation('hp');
const spent=G.S.upgradePoints;
G.saveGame(true);
const raw=G.storeGet(G.slotKey(1));
ok('存档写入成功',!!raw);
const saved=JSON.parse(raw);
ok('升级点已入档',saved.upgradePoints===spent,'实际 '+saved.upgradePoints);
ok('道基等级已入档',saved.foundation.hp===2,'实际 '+saved.foundation.hp);
G.S=null;
ok('读档成功',G.loadGame()===true);
ok('读档后升级点恢复',G.S.upgradePoints===spent,'实际 '+G.S.upgradePoints);
ok('读档后道基恢复',G.foundationLevel('hp')===2);

/* 6. 旧档兼容 */
const old=JSON.parse(raw);delete old.upgradePoints;delete old.foundation;
G.storeSet(G.SAVE_KEY,JSON.stringify(old));G.storeSet(G.slotKey(1),JSON.stringify(old));
G.S=null;
ok('旧档读取成功',G.loadGame()===true);
ok('旧档补发 5000 点',G.S.upgradePoints===5000,'实际 '+G.S.upgradePoints);
ok('旧档补空道基',G.foundationLevel('atk')===0);

/* 7. 异常值防御 */
G.S=G.newState('测试者',root);
G.S.upgradePoints=-100;
ok('负数升级点被夹回 0',G.upgradePointsVal()===0);
G.S.upgradePoints='abc';
ok('非数值升级点被夹回 0',G.upgradePointsVal()===0);

/* 8. UI 层函数存在性 */
ok('面板渲染函数存在',typeof G.foundationSheetHtml==='function');
const htmlPanel=G.foundationSheetHtml();
ok('面板显示升级点余额',htmlPanel.indexOf('5000')>=0 || htmlPanel.indexOf(String(upgradePointsValSafe(G)))>=0);
ok('面板含四脉按钮',(htmlPanel.match(/data-act="up-foundation"/g)||[]).length===4);
function upgradePointsValSafe(gg){return gg.S.upgradePoints;}

console.log('\n====================================================');
console.log('v1.3 升级点专项测试：通过 '+pass+' 项，失败 '+fail+' 项');
if(failures.length){console.log('\n失败明细：');failures.forEach(f=>console.log('  ✗ '+f));}
console.log('====================================================');
