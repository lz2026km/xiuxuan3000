/* ===== 仓库根自适应（由 _mk_tests_portable.js 注入） ===== */
/* path 已在文件头声明 */
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..');
/* ======================================================= */
/* v1.4 数据契约深度验收：字段、篇幅、分布、引用、重名 */
const fs=require('fs'), vm=require('vm');
const SRC=path.join(REPO_ROOT, 'src') + '/';
function load(files, tail){
  const ctx={console,Math,Date,JSON,isFinite,Number,String,Object,Array,parseInt,parseFloat};
  vm.createContext(ctx);
  let src='';
  for(const f of files) src+='\n'+fs.readFileSync(SRC+f,'utf8');
  return vm.runInContext(src+'\n;'+tail,ctx);
}
const D=load(['data_world.js','data_world_quests.js','data_npcs_a.js','data_npcs_b.js'],
  '({R:WORLD_REGIONS,S:WORLD_SECTS,Q:WORLD_QUESTS,N:WORLD_NPCS_A.concat(WORLD_NPCS_B)})');

let pass=0,fail=0;const bad=[];
function ok(c,m){ if(c)pass++; else {fail++;bad.push(m);} }
function len(s){ return Array.from(String(s||'').replace(/\s/g,'')).length; }
const REGIONS=['east','central','west','north','south'];
const SECT_TABLE={
 east01:['青云剑宗','剑修'],east02:['听雨楼','音律'],east03:['万木谷','丹道'],east04:['雷火观','雷火'],
 east05:['沧澜水府','水系'],east06:['白石书院','儒修'],east07:['云隐山庄','阵法'],east08:['赤霞洞天','炼器'],
 east09:['青竹庵','静心'],east10:['望海台','观星'],
 central01:['太虚道宫','道统'],central02:['天机阁','推演'],central03:['皇极书院','国运'],central04:['元始宗','元始道法'],
 central05:['紫微垣','星象'],central06:['万象门','幻术'],central07:['无尘观','清净'],central08:['乾坤堂','炼器'],
 central09:['御龙府','驯兽'],central10:['归元寺','佛门'],
 west01:['昆仑瑶池','仙门'],west02:['大雷音寺','佛门'],west03:['流沙剑派','剑修'],west04:['金乌圣殿','火道'],
 west05:['白骨禅院','苦修'],west06:['天山雪宫','冰道'],west07:['西域商会','商道'],west08:['万法佛窟','佛法'],
 west09:['赤魔窟','魔修'],west10:['玉门关守府','军阵'],
 north01:['玄冰宫','冰道'],north02:['万魔渊','魔道'],north03:['幽冥殿','鬼道'],north04:['极夜谷','隐匿'],
 north05:['寒山剑派','剑修'],north06:['尸陀林','尸修'],north07:['北冥渔隐','水域'],north08:['玄兽山庄','驯兽'],
 north09:['冥河渡','轮回'],north10:['苍狼旗','战阵'],
 south01:['南疆巫门','巫术'],south02:['万妖谷','妖族'],south03:['归墟水师','水师'],south04:['碧落竹海','身法'],
 south05:['赤蛊洞','蛊术'],south06:['凤凰岭','羽族'],south07:['沉香观','香道'],south08:['珊瑚宫','海族'],
 south09:['百越遗迹','古迹'],south10:['天南商会','贸易']
};

ok(D.R.length===5,'五域数量 '+D.R.length);
ok(D.S.length===50,'门派数量 '+D.S.length);
ok(D.Q.length===160,'世界任务数量 '+D.Q.length);
ok(D.N.length===500,'NPC 数量 '+D.N.length);

/* 五域篇幅 */
const rMin={bg:120,system:100,inherit:100,rel:100,conflict:120,story:180};
D.R.forEach((r,i)=>{
  ok(REGIONS.indexOf(r.id)>=0,'域 id 非法 '+i+' '+r.id);
  for(const k in rMin) if(len(r[k])<rMin[k]){ fail++; bad.push('域 '+r.name+' 的 '+k+' 仅 '+len(r[k])+' 字（≥'+rMin[k]+'）'); }
});

/* 门派 ID / 名称 / 标签 / 篇幅 / tier 分布 */
const sMin={bg:80,system:90,inherit:80,rel:70,conflict:90,story:140};
const tierCount={};
D.S.forEach(s=>{
  const t=SECT_TABLE[s.id];
  ok(!!t,'门派 id 不在契约表 '+s.id);
  if(t){
    ok(s.name===t[0],'门派名不符 '+s.id+' 期望 '+t[0]+' 实际 '+s.name);
    ok(s.tag===t[1],'门派标签不符 '+s.id+' 期望 '+t[1]+' 实际 '+s.tag);
    ok(REGIONS.indexOf(s.region)>=0 && s.id.indexOf(s.region)===0,'门派域不符 '+s.id+' / '+s.region);
  }
  for(const k in sMin) if(len(s[k])<sMin[k]){ fail++;bad.push('门派 '+s.name+' 的 '+k+' 仅 '+len(s[k])+' 字（≥'+sMin[k]+'）'); }
  tierCount[s.region]=tierCount[s.region]||{};
  tierCount[s.region][s.tier]=(tierCount[s.region][s.tier]||0)+1;
});
REGIONS.forEach(r=>{
  const c=tierCount[r]||{};
  ok(c[1]===4&&c[2]===4&&c[3]===2,'域 '+r+' tier 分布应为 4/4/2，实际 '+(c[1]||0)+'/'+(c[2]||0)+'/'+(c[3]||0));
});

/* 门派关系必须点名同域与他域门派 */
const nameSet={};D.S.forEach(s=>nameSet[s.name]=s.region);
D.S.forEach(s=>{
  let same=0,other=0;
  D.S.forEach(o=>{
    if(o.id===s.id) return;
    if(s.rel.indexOf(o.name)>=0){ if(o.region===s.region) same++; else other++; }
  });
  if(same<1||other<1){ fail++;bad.push('门派 '+s.name+' 关系未点足同域/他域门派（'+same+'/'+other+'）'); }
  else pass++;
});

/* 任务篇幅与分配 */
const qMin={intro:60,trigger:20,goal:30,reward:25,brief:12};
const qCount={main:0,side:0},qRegion={};
D.Q.forEach(q=>{
  const tag=q[0]+' '+q[4];
  if(!Array.isArray(q)||q.length!==12){fail++;bad.push('任务字段数错误 '+tag);return;}
  qCount[q[1]]=(qCount[q[1]]||0)+1;
  qRegion[q[2]]=(qRegion[q[2]]||0)+1;
  const vals={intro:q[5],trigger:q[6],goal:q[7],reward:q[8],brief:q[11]};
  for(const k in qMin) if(len(vals[k])<qMin[k]){fail++;bad.push('任务 '+tag+' 的 '+k+' 仅 '+len(vals[k])+' 字（≥'+qMin[k]+'）');}
  if(q[3]){ const s=D.S.filter(x=>x.id===q[3])[0]; if(!s||s.region!==q[2]){fail++;bad.push('任务 '+tag+' 的门派与域不符');} }
});
ok(qCount.main===60,'主线 '+qCount.main);
ok(qCount.side===100,'支线 '+qCount.side);
/* 各域 30 条基础线 + 天下主线串线（east+1 / central+2 / west+1 / north+3 / south+3） */
const qExpect={east:31,central:32,west:31,north:33,south:33};
REGIONS.forEach(r=>ok(qRegion[r]===qExpect[r],'域 '+r+' 任务数 '+qRegion[r]+'（期望 '+qExpect[r]+'）'));

/* NPC 篇幅、分布、关联 */
const nMin={trait:8,bg:45,link:30};
const nRegion={},nFaction={},nNames={};
D.N.forEach(n=>{
  const tag=n[0]+' '+n[1];
  if(!Array.isArray(n)||n.length!==8){fail++;bad.push('NPC 字段数错误 '+tag);return;}
  nRegion[n[4]]=(nRegion[n[4]]||0)+1;
  nFaction[n[3]]=(nFaction[n[3]]||0)+1;
  if(nNames[n[1]]){fail++;bad.push('NPC 姓名重复 '+n[1]);}
  nNames[n[1]]=1;
  const vals={trait:n[5],bg:n[6],link:n[7]};
  for(const k in nMin) if(len(vals[k])<nMin[k]){fail++;bad.push('NPC '+tag+' 的 '+k+' 仅 '+len(vals[k])+' 字（≥'+nMin[k]+'）');}
});
REGIONS.forEach(r=>ok(nRegion[r]===100,'域 '+r+' NPC 数 '+nRegion[r]));
D.S.forEach(s=>ok((nFaction[s.name]||0)>=3,'门派 '+s.name+' 的 NPC 仅 '+(nFaction[s.name]||0)+' 人'));

/* 全局重名 */
const allNames={};
D.S.forEach(s=>allNames[s.name]=1);
D.Q.forEach(q=>allNames[q[4]]=1);
let dup=0;
D.N.forEach(n=>{ if(allNames[n[1]])dup++; });
ok(dup===0,'NPC 与门派/任务重名 '+dup+' 个');

console.log('\n=== v1.4 数据契约深度验收 ===');
console.log('通过 '+pass+' 项，失败 '+fail+' 项');
if(bad.length){
  console.log('\n问题清单（前 40 条）：');
  bad.slice(0,40).forEach(x=>console.log('  - '+x));
  if(bad.length>40) console.log('  ...另有 '+(bad.length-40)+' 条');
}
process.exit(fail?1:0);
