/* ================================================================
   修仙模拟器 · v1.4 大世界：五域舆图 / 门派志 / 天下任务 / 人物志
   ----------------------------------------------------------------
   本文件只负责展示与交互，数值结算沿用既有引擎，不改变核心玩法。
   数据契约见 docs/v1.4_world_contract.md
   ================================================================ */

/* ---------------- 数据取用（缺表时优雅降级） ---------------- */
function worldRegions(){ return (typeof WORLD_REGIONS!=='undefined' && WORLD_REGIONS) ? WORLD_REGIONS : []; }
function worldSects(){    return (typeof WORLD_SECTS!=='undefined' && WORLD_SECTS) ? WORLD_SECTS : []; }
function worldQuests(){   return (typeof WORLD_QUESTS!=='undefined' && WORLD_QUESTS) ? WORLD_QUESTS : []; }
function worldNpcs(){
  var out=[];
  if(typeof WORLD_NPCS!=='undefined' && WORLD_NPCS) out=out.concat(WORLD_NPCS);
  if(typeof WORLD_NPCS_A!=='undefined' && WORLD_NPCS_A) out=out.concat(WORLD_NPCS_A);
  if(typeof WORLD_NPCS_B!=='undefined' && WORLD_NPCS_B) out=out.concat(WORLD_NPCS_B);
  return out;
}
function worldRegion(id){
  var a=worldRegions();
  for(var i=0;i<a.length;i++) if(a[i].id===id) return a[i];
  return null;
}
function worldRegionName(id){ var r=worldRegion(id); return r?r.name:'未知之域'; }
function worldRegionColor(id){ var r=worldRegion(id); return r?r.color:'#8aa4c8'; }
function worldSect(id){
  var a=worldSects();
  for(var i=0;i<a.length;i++) if(a[i].id===id) return a[i];
  return null;
}
function worldSectName(id){ var s=worldSect(id); return s?s.name:'散修'; }

/* ---------------- 视图状态 ---------------- */
var WORLD_TABS = [['map','五域舆图'],['sects','门派志'],['quests','天下任务'],['npcs','人物志']];
var WORLD_FILTERS = [['all','全域'],['east','东域'],['central','中域'],['west','西域'],['north','北域'],['south','南域']];
var WORLD_QKINDS = [['all','全部'],['main','主线'],['side','支线']];
var WORLD_VIEW = {region:'all', qkind:'all', qtier:'all', npcFilter:'', page:{sects:1,quests:1,npcs:1}, detail:'', npcDetail:'',
  mode:'3d', rx:58, ry:0, zoom:1, spin:false};
var GUIDE_TIPS=[
  '第一步 · 闭关积攒修为：点右下角「闭关」（快捷键 1），修为满了就停。',
  '第二步 · 冲关：点「突 破」大按钮（或按 Enter），境界更上层楼。',
  '第三步 · 下山历练：点「历 练」（快捷键 2）赚取灵石材料，遇敌莫慌。',
];
var WORLD_PAGE_SIZE = {sects:10, quests:12, npcs:20};

/* 门派节点在域内的相对坐标（百分比），形成舆图星点感 */
var SECT_DOTS = [[14,20],[33,12],[54,19],[75,14],[88,32],[19,47],[40,41],[62,52],[82,60],[49,80]];

/* ---------------- 轻量状态（只做标记，不改数值） ---------------- */
function worldState(){
  if(!S) return null;
  if(!S.worldSeen || typeof S.worldSeen!=='object') S.worldSeen={};
  if(!S.worldTracked || typeof S.worldTracked!=='object' || !S.worldTracked.length) S.worldTracked=[];
  if(!S.worldNpcMet || typeof S.worldNpcMet!=='object') S.worldNpcMet={};
  return S;
}
function worldMarkSect(id){
  var w=worldState(); if(!w||!id) return;
  if(w.worldSeen[id]) return;
  w.worldSeen[id]=1;
  if(typeof saveGame==='function') saveGame(true);
}
/* v1.9.1 审计修复 #11：任务期限机制此前是死代码 ——
   taskFailCheck() 每年都被调用，但它读的 S.taskDeadlines / S.taskNames
   **全项目零写入点** ⇒ 「任务三态」中的「失败」态永远不可达，
   玩家看到「期限已过，就此作罢」的文案永远不会出现。
   现在接取任务时写入期限（按难度阶数折算），完成/放弃时清除。 */
function worldQuestDeadline(tier){
  /* 阶数越高，期限越宽裕：1 阶 3 年 → 4 阶 12 年 */
  var t = clamp(Math.floor(safe(tier,1)),1,4);
  return [0,3,5,8,12][t] || 3;
}
function worldQuestById(id){
  var all=worldQuests(), i;
  for(i=0;i<all.length;i++) if(all[i] && all[i][0]===id) return all[i];
  return null;
}
function worldToggleTrack(id){
  var w=worldState(); if(!w||!id) return;
  var i=w.worldTracked.indexOf(id);
  if(i<0){
    w.worldTracked.push(id);
    /* ★ 写入期限与任务名（taskFailCheck 依赖这两个字段） */
    var q = worldQuestById(id);
    if(q){
      if(!w.taskDeadlines || typeof w.taskDeadlines!=='object') w.taskDeadlines={};
      if(!w.taskNames || typeof w.taskNames!=='object') w.taskNames={};
      w.taskDeadlines[id] = safe(w.year,0) + worldQuestDeadline(q[10]);
      w.taskNames[id] = String(q[4]||id);
    }
    if(typeof toast==='function') toast('已记入行囊：待办 '+id, 'good');
  } else {
    w.worldTracked.splice(i,1);
    /* 取消追踪时一并清除期限，否则会误判「失期」 */
    if(w.taskDeadlines) delete w.taskDeadlines[id];
    if(typeof toast==='function') toast('已划去此条', '');
  }
  if(typeof saveGame==='function') saveGame(true);
}
/* 世界任务完成：记入任务日志并释放期限 */
function worldQuestComplete(id, name){
  var w=worldState(); if(!w||!id) return;
  var idx=w.worldTracked.indexOf(id);
  if(idx<0){ toast('此事尚未记入待办','bad'); return; }
  w.worldTracked.splice(idx,1);
  if(w.taskDeadlines) delete w.taskDeadlines[id];
  if(typeof taskLogPush==='function'){
    taskLogPush({name:name||id, kind:'世界', result:'done', desc:'此事已了，尘埃落定。'});
  }
  if(typeof log==='function') log('你办妥了 <b>'+esc(name||'此事')+'</b>，悬而未决的一桩心事了结。','good');
  if(typeof sfxPlay==='function') sfxPlay('quest');
  if(typeof renderHUD==='function') renderHUD();
  if(typeof refreshSheet==='function') refreshSheet();
  if(typeof saveGame==='function') saveGame(true);
}
function worldToggleNpc(id){
  var w=worldState(); if(!w||!id) return;
  if(w.worldNpcMet[id]) delete w.worldNpcMet[id];
  else { w.worldNpcMet[id]=1; if(typeof toast==='function') toast('已记下此人', 'good'); }
  if(typeof saveGame==='function') saveGame(true);
}

/* ---------------- 段控 ---------------- */
/* v1.9.1 审计修复 #5：段控由 <div> 改为 <button role="tab">，
   键盘可达并补 aria-selected 语义。 */
function worldTabs(defs, cur, act){
  var h='<div class="tabs" role="tablist">';
  for(var i=0;i<defs.length;i++){
    var on=(defs[i][0]===cur);
    h+='<button type="button" role="tab" aria-selected="'+(on?'true':'false')+'"'
      +' class="tab'+(on?' on':'')+'" data-act="'+act+'" data-t="'+defs[i][0]+'">'+defs[i][1]+'</button>';
  }
  return h+'</div>';
}
function worldPager(total, page, size, act, extra){
  var pages=Math.max(1, Math.ceil(total/size));
  page=clamp(Math.floor(page),1,pages);
  if(pages<=1) return '';
  var h='<div class="wt-pager">';
  h+='<button class="mini ghost" data-act="'+act+'" data-p="1" data-w="'+(extra||'')+'"'+(page<=1?' disabled':'')+'>首页</button>';
  h+='<button class="mini ghost" data-act="'+act+'" data-p="'+(page-1)+'" data-w="'+(extra||'')+'"'+(page<=1?' disabled':'')+'>上一页</button>';
  h+='<span class="wt-page">'+page+' / '+pages+' · 共 '+total+' 条</span>';
  h+='<button class="mini ghost" data-act="'+act+'" data-p="'+(page+1)+'" data-w="'+(extra||'')+'"'+(page>=pages?' disabled':'')+'>下一页</button>';
  h+='<button class="mini ghost" data-act="'+act+'" data-p="'+pages+'" data-w="'+(extra||'')+'"'+(page>=pages?' disabled':'')+'>末页</button>';
  return h+'</div>';
}
function worldEmpty(txt){ return '<div class="empty">'+(txt||'此间尚无记载。')+'</div>'; }

/* ---------------- 五域舆图 ----------------
   3D 为默认视角（可拖拽旋转 / 滚轮缩放 / 自动旋转），
   平面图为降级视图（低性能设备或偏好简洁时切换），两者共用节点数据。 */
function worldMapHtml(){
  if(WORLD_VIEW.mode==='3d'){
    /* 注意：此刻面板 HTML 尚未注入 DOM，事件绑定推迟到 decorateWorldHints() 之后 */
    return worldMap3dHtml();
  }
  return worldMap2dHtml();
}
/* 五域板块的 3D 摆位：十字布局，北在上、南在下、西左东右、中域居中 */
var W3D_POS={north:[-130,-226],west:[-372,10],central:[-130,10],east:[112,10],south:[-130,246]};
function worldMap3dHtml(){
  var rs=worldRegions(), ss=worldSects();
  if(!rs.length||!ss.length) return worldEmpty('五域舆图尚未展开。');
  var h='<div class="wt-intro">五域漂浮于界海之上。拖动旋转、滚轮缩放，点选山门印记直入其志。</div>';
  h+='<div class="w3d-wrap"><div class="w3d-toolbar">'
    +'<span class="w3d-hint">🖱 拖拽旋转 · 滚轮缩放 · 点击山门查看详情</span>'
    +'<button class="mini ghost" data-act="w3d-reset" title="复位视角">复位</button>'
    +'<button class="mini ghost" data-act="w3d-spin" title="开关自动旋转">自动旋转：'+(WORLD_VIEW.spin?'开':'关')+'</button>'
    +'<button class="mini ghost" data-act="w3d-mode" title="切换为平面简图">平面图</button>'
    +'</div>';
  h+='<div class="w3d-stage" id="w3dStage">'
    +'<div class="w3d-legend"><span><i class="lg-dot"></i>已历山门</span><span><i class="lg-dot off"></i>未历山门</span></div>'
    +'<div class="w3d-ctrl">'
    +'<button class="mini ghost" data-act="w3d-mode" title="切换为平面简图">2D</button>'
    +'<button class="mini ghost" data-act="w3d-reset" title="复位视角">⟲</button>'
    +'</div>'
    /* v1.6 舆图事件点：行脚商人与古迹（发光可点） */
    +'<button class="w3d-spot" data-act="world-spot" data-e="peddler" style="left:14px;top:38%" title="行脚商人走南闯北，一年换一回货">🧳 行脚商人</button>'
    +'<button class="w3d-spot" data-act="world-spot" data-e="treasure" style="right:14px;top:52%" title="古迹寻宝：每炷香可翻一次">🏺 古迹寻宝</button>';
  h+='<div class="w3d-scene" id="w3dScene">';
  for(var i=0;i<rs.length;i++){
    var r=rs[i], p=W3D_POS[r.id]||[0,0];
    var list=[];
    for(var j=0;j<ss.length;j++) if(ss[j].region===r.id) list.push(ss[j]);
    h+='<div class="w3d-plate realm-blob" data-act="world-region-info" data-r="'+r.id+'"'
      +' style="--rc:'+r.color+';transform:translate3d('+p[0]+'px,'+p[1]+'px,0)">'
      +'<div class="w3d-float">'
      +'<div class="w3d-under"></div>'
      +'<div class="w3d-face">'
      +'<div class="rb-head"><span class="rb-glyph">'+esc(r.glyph)+'</span><span class="rb-name">'+esc(r.name)+'</span></div>'
      +'<div class="rb-creed">'+esc(r.creed)+'</div>'
      +'<div class="rb-field">';
    for(var k=0;k<list.length;k++){
      var d=SECT_DOTS[k%SECT_DOTS.length], s=list[k];
      var seen=(S && S.worldSeen && S.worldSeen[s.id]);
      var tip='<div class="wt-t-name">'+esc(s.name)+'</div>'
             +'<div class="wt-t-meta">'+esc(r.name)+' · '+esc(s.tag)+' · '
             +(s.tier===3?'古老大派':(s.tier===2?'一方中坚':'新兴山门'))+'</div>'
             +'<div class="wt-t-row"><b>背景</b>'+esc(s.bg||'')+'</div>'
             +'<div class="wt-t-bg">点击查看传承、恩怨与代表故事</div>';
      h+='<button class="sect-node'+(seen?' seen':'')+'" data-act="world-sect" data-s="'+s.id+'"'
        +' style="left:'+d[0]+'%;top:'+d[1]+'%" title="'+esc(s.name)+' · '+esc(s.tag)+'"'
        +' data-tip="'+esc(tip)+'">'
        +'<i></i><span>'+esc(s.name)+'</span></button>';
    }
    h+='</div>'
      +'<div class="rb-foot"><span class="w3d-region" data-act="world-region-info" data-r="'+r.id+'" title="阅读域志">域志 ›</span>'
      +'<span class="rb-count">'+list.length+' 门</span></div>'
      +'</div></div></div>';
  }
  h+='</div></div></div>';
  return h;
}
/* 降级平面图（v1.4.0 的 2D 舆图） */
function worldMap2dHtml(){
  var rs=worldRegions(), ss=worldSects();
  if(!rs.length||!ss.length) return worldEmpty('五域舆图尚未展开。');
  var pos={north:[0,1],west:[1,0],central:[1,1],east:[1,2],south:[2,1]};
  var h='<div class="wt-intro">五域分立，山海相隔。点选域中山门印记，可阅其传承、恩怨与故事。</div>';
  h+='<div class="w3d-toolbar">'
    +'<button class="mini ghost" data-act="w3d-mode" title="切换为 3D 舆图">3D 舆图</button>'
    +'<span class="w3d-hint">当前为平面简图</span></div>';
  h+='<div class="world-map">';
  for(var i=0;i<rs.length;i++){
    var r=rs[i], p=pos[r.id]||[1,1];
    var list=[];
    for(var j=0;j<ss.length;j++) if(ss[j].region===r.id) list.push(ss[j]);
    h+='<div class="realm-blob" style="grid-row:'+(p[0]+1)+';grid-column:'+(p[1]+1)+';--rc:'+r.color+'">';
    h+='<div class="rb-head"><span class="rb-glyph">'+esc(r.glyph)+'</span><span class="rb-name">'+esc(r.name)+'</span></div>';
    h+='<div class="rb-creed">'+esc(r.creed)+'</div>';
    h+='<div class="rb-field">';
    for(var k=0;k<list.length;k++){
      var d=SECT_DOTS[k%SECT_DOTS.length], s=list[k];
      var seen=(S && S.worldSeen && S.worldSeen[s.id]);
      h+='<button class="sect-node'+(seen?' seen':'')+'" data-act="world-sect" data-s="'+s.id+'"'
        +' style="left:'+d[0]+'%;top:'+d[1]+'%" title="'+esc(s.name)+' · '+esc(s.tag)+'">'
        +'<i></i><span>'+esc(s.name)+'</span></button>';
    }
    h+='</div>';
    h+='<div class="rb-foot"><span data-act="world-region-info" data-r="'+r.id+'" title="阅读域志">域志 ›</span>'
      +'<span class="rb-count">'+list.length+' 门</span></div>';
    h+='</div>';
  }
  h+='</div>';
  h+='<div class="wt-legend"><span><i class="lg-dot"></i>已阅山门</span><span><i class="lg-dot off"></i>未历山门</span>'
    +'<span class="lg-note">点「域志」查看背景、传承与冲突</span></div>';
  h+='<div class="wt-links" style="margin-top:10px">'
    +'<button class="mini" data-act="world-spot" data-e="peddler" title="行脚商人走南闯北，一年换一回货">🧳 行脚商人</button>'
    +'<button class="mini ghost" data-act="world-spot" data-e="treasure" title="古迹寻宝：每炷香可翻一次">🏺 古迹寻宝</button></div>';
  return h;
}

/* ---------------- 3D 场景交互：拖拽旋转 / 滚轮缩放 / 自动旋转 ---------------- */
var W3D_SPIN_TIMER=null;
function w3dStopSpin(){
  if(W3D_SPIN_TIMER){ clearInterval(W3D_SPIN_TIMER); W3D_SPIN_TIMER=null; }
}
function w3dApply(){
  var sc=document.getElementById('w3dScene');
  if(!sc) return;
  sc.style.setProperty('--rx', WORLD_VIEW.rx+'deg');
  sc.style.setProperty('--ry', WORLD_VIEW.ry+'deg');
  sc.style.setProperty('--zoom', WORLD_VIEW.zoom);
}
function w3dToggleSpin(){
  var st=document.getElementById('w3dStage');
  if(!st) return;
  if(WORLD_VIEW.spin){ w3dStopSpin(); WORLD_VIEW.spin=false; }
  else{
    if(matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches){
      if(typeof toast==='function') toast('已开启系统减动效，自动旋转不可用','sys');
      return;
    }
    WORLD_VIEW.spin=true;
    w3dStopSpin();
    W3D_SPIN_TIMER=setInterval(function(){
      if(!document.getElementById('w3dScene')){ w3dStopSpin(); return; }
      WORLD_VIEW.ry=(WORLD_VIEW.ry+0.25)%360;
      w3dApply();
    },40);
  }
  refreshSheet();
}
function bindWorld3d(){
  var st=document.getElementById('w3dStage');
  if(!st || st.dataset.w3dBound) { w3dApply(); return; }
  st.dataset.w3dBound='1';
  var dragging=false, moved=false, px=0, py=0;
  function down(e){
    dragging=true; moved=false; px=e.clientX; py=e.clientY;
    st.classList.add('grabbing');
    var sc=document.getElementById('w3dScene'); if(sc) sc.classList.add('no-snap');
  }
  function move(e){
    if(!dragging) return;
    var dx=e.clientX-px, dy=e.clientY-py;
    if(Math.abs(dx)+Math.abs(dy)>5) moved=true;
    if(!moved) return;
    px=e.clientX; py=e.clientY;
    WORLD_VIEW.ry=(WORLD_VIEW.ry+dx*0.35)%360;
    WORLD_VIEW.rx=clamp(WORLD_VIEW.rx-dy*0.3, 18, 84);
    w3dApply();
    if(e.cancelable) e.preventDefault();
  }
  function up(){
    dragging=false;
    st.classList.remove('grabbing');
    var sc=document.getElementById('w3dScene'); if(sc) sc.classList.remove('no-snap');
    /* moved 标志保留到紧随其后的那记「拖拽余波 click」被拦截时清零；
       down() 会在新手势开始时重置它 */
  }
  st.addEventListener('pointerdown',function(e){ down(e); });
  st.addEventListener('pointermove',move);
  st.addEventListener('pointerup',up);
  st.addEventListener('pointercancel',up);
  st.addEventListener('pointerleave',function(){ if(dragging) up(); });
  /* 拖拽后的那一记 click 视为旋转手势的余波，不触发板块/节点跳转 */
  st.addEventListener('click',function(e){
    if(moved){ e.stopPropagation(); e.preventDefault(); moved=false; }
  },true);
  st.addEventListener('wheel',function(e){
    if(e.cancelable) e.preventDefault();
    var z=WORLD_VIEW.zoom*(e.deltaY>0?0.92:1.08);
    WORLD_VIEW.zoom=clamp(z,0.55,1.8);
    w3dApply();
  },{passive:false});
  /* 恢复上次视角（面板重开后不丢角度） */
  w3dApply();
}

/* ---------------- 域志 ---------------- */
function worldRegionInfoHtml(id){
  var r=worldRegion(id);
  if(!r) return worldEmpty('未有此域。');
  var h='<div class="wt-back"><button class="mini ghost" data-act="world-back" title="返回五域舆图">‹ 返回舆图</button></div>';
  h+='<div class="wt-hero" style="--rc:'+r.color+'"><div class="wt-hero-glyph">'+esc(r.glyph)+'</div>'
    +'<div><div class="wt-hero-title">'+esc(r.name)+'</div><div class="wt-hero-creed">'+esc(r.creed)+'</div></div></div>';
  var secs=[['背景设定','bg'],['特色体系','system'],['修炼传承','inherit'],['势力关系','rel'],['冲突合作','conflict'],['代表故事','story']];
  for(var i=0;i<secs.length;i++){
    h+='<div class="wt-block"><div class="wt-block-t">'+secs[i][0]+'</div><div class="wt-block-b">'+esc(r[secs[i][1]]||'')+'</div></div>';
  }
  var list=[], a=worldSects();
  for(var j=0;j<a.length;j++) if(a[j].region===id) list.push(a[j]);
  h+='<div class="wt-block-t">本域山门</div><div class="wt-chip-row">';
  for(var k=0;k<list.length;k++){
    h+='<span class="wt-chip" data-act="world-sect" data-s="'+list[k].id+'" title="查看'+esc(list[k].name)+'">'+esc(list[k].name)+'</span>';
  }
  h+='</div>';
  return h;
}

/* 门派在舆图上的方位描述（与 SECT_DOTS 布点一致） */
function worldSectPos(id){
  var s=worldSect(id); if(!s) return '';
  var a=worldSects(), list=[], idx=0;
  for(var i=0;i<a.length;i++){ if(a[i].region===s.region){ if(a[i].id===s.id) idx=list.length; list.push(a[i]); } }
  var d=SECT_DOTS[idx%SECT_DOTS.length];
  var ew = d[0]<33?'西':(d[0]>66?'东':'中');
  var ns = d[1]<33?'北':(d[1]>66?'南':'');
  var pos = ns+ew;
  if(pos==='中') pos='域中腹地';
  else if(!ns) pos='域之'+ew+'部';
  else pos='域之'+pos;
  return '地处'+worldRegionName(s.region)+pos;
}

/* ---------------- 门派详情 ---------------- */
function worldSectHtml(id){
  var s=worldSect(id);
  if(!s) return worldEmpty('未有此门。');
  worldMarkSect(id);
  var r=worldRegion(s.region);
  var h='<div class="wt-back"><button class="mini ghost" data-act="world-back" title="返回上一级">‹ 返回</button></div>';
  h+='<div class="wt-hero" style="--rc:'+(r?r.color:'#8aa4c8')+'"><div class="wt-hero-glyph">'+esc(s.tag.slice(0,1))+'</div>'
    +'<div><div class="wt-hero-title">'+esc(s.name)+'</div>'
    +'<div class="wt-hero-creed">'+esc(worldSectPos(id))+' · '+esc(s.tag)+' · '
    +(s.tier===3?'古老大派':(s.tier===2?'一方中坚':'新兴山门'))+'</div></div></div>';
  var secs=[['背景设定','bg'],['特色体系','system'],['修炼传承','inherit'],['势力关系','rel'],['冲突合作','conflict'],['代表故事','story']];
  for(var i=0;i<secs.length;i++){
    h+='<div class="wt-block"><div class="wt-block-t">'+secs[i][0]+'</div><div class="wt-block-b">'+esc(s[secs[i][1]]||'')+'</div></div>';
  }
  var qs=worldQuests(), ns=worldNpcs(), qn=0, nn=0;
  var myQs=[];
  for(var j=0;j<qs.length;j++) if(qs[j][3]===id){ qn++; myQs.push(qs[j]); }
  for(var m=0;m<ns.length;m++) if(ns[m][3]===s.name) nn++;
  /* v1.5：门派详情直接内嵌前三条任务，不必再跳一次 */
  if(qn>0){
    h+='<div class="wt-block-t">此门任务（前 '+Math.min(3,qn)+' 条 / 共 '+qn+' 条）</div>';
    for(var q2=0;q2<Math.min(3,myQs.length);q2++){
      h+='<div class="wt-npc-line"><span>'+esc(myQs[q2][4])+'</span>'+esc(myQs[q2][11]||myQs[q2][5])+'</div>';
    }
  }
  /* v1.6 门派声望（五档）与供奉 */
  var rep=sectRepVal(id), grade=sectRepGrade(rep);
  h+='<div class="wt-block-t">门派声望</div>'
    +'<div class="rep-line"><b>'+grade+'</b><span>'+rep+' / 100</span>'
    +'<button class="mini ghost" data-act="sect-donate" data-s="'+id+'" title="供奉 500 灵石，声望 +3">供奉 500 灵石（声望 +3）</button></div>'
    +'<div class="rep-bar"><div class="rep-fill" style="width:'+rep+'%"></div></div>';
  h+='<div class="wt-links">'
    +'<button class="mini" data-act="world-goto" data-w="quests" data-s="'+id+'" title="查看与此门相关的全部任务">全部相关任务 '+qn+'</button>'
    +'<button class="mini ghost" data-act="world-goto" data-w="npcs" data-s="'+id+'" title="查看此门人物">门中人物 '+nn+'</button></div>';
  return h;
}

/* ---------------- 门派志列表 ---------------- */
function worldSectsHtml(region, page){
  var all=worldSects(), list=[];
  for(var i=0;i<all.length;i++) if(region==='all'||all[i].region===region) list.push(all[i]);
  var size=WORLD_PAGE_SIZE.sects, pages=Math.max(1,Math.ceil(list.length/size));
  page=clamp(Math.floor(page),1,pages);
  var h=worldTabs(WORLD_FILTERS, region, 'world-region');
  if(!list.length) return h+worldEmpty();
  h+='<div class="wt-list">';
  for(var k=(page-1)*size;k<Math.min(page*size,list.length);k++){
    var s=list[k], seen=(S&&S.worldSeen&&S.worldSeen[s.id]);
    h+='<div class="wt-card"><div class="wt-card-t"><span class="wt-card-name">'+esc(s.name)+'</span>'
      +'<span class="wt-card-tag" style="color:'+worldRegionColor(s.region)+'">'+esc(worldRegionName(s.region))+' · '+esc(s.tag)+'</span></div>'
      +'<div class="wt-card-d">'+esc(s.bg||'')+'</div>'
      +'<div class="wt-card-f"><span>'+(s.tier===3?'古老大派':(s.tier===2?'一方中坚':'新兴山门'))+'</span>'
      +'<button class="mini ghost" data-act="world-sect" data-s="'+s.id+'" title="展开门派详情">'+(seen?'重阅':'阅志')+' ›</button></div></div>';
  }
  h+='</div>';
  h+=worldPager(list.length,page,size,'world-page','sects');
  return h;
}

/* ---------------- 天下任务 ---------------- */
function worldQuestCard(q){
  var id=q[0], kind=q[1], region=q[2], sect=q[3], name=q[4], intro=q[5],
      trigger=q[6], goal=q[7], reward=q[8], npc=q[9], tier=q[10], brief=q[11];
  var tracked=(S&&S.worldTracked&&S.worldTracked.indexOf(id)>=0);
  var dl = (S&&S.taskDeadlines&&S.taskDeadlines[id]) ? Math.floor(S.taskDeadlines[id]) : 0;
  var dleft = dl ? (dl - safe(S.year,0)) : 0;
  var dlHtml = tracked && dl
    ? '<span class="wt-card-tag" style="color:'+(dleft<=1?'var(--bad)':'var(--muted)')+'">期限 '+dleft+' 年</span>'
    : '';
  var h='<div class="wt-card wt-q'+(kind==='main'?' wt-q-main':'')+'">'
    +'<div class="wt-card-t"><span class="wt-q-kind '+(kind==='main'?'main':'')+'">'+(kind==='main'?'主线':'支线')+'</span>'
    +'<span class="wt-card-name">'+esc(name)+'</span>'
    +'<span class="wt-card-tag">'+esc(worldRegionName(region))+(sect?' · '+esc(worldSectName(sect)):'')+'</span>'+dlHtml+'</div>'
    +'<div class="wt-card-d">'+esc(brief||intro)+'</div>'
    +'<div class="wt-q-grid">'
    +'<div><b>剧情</b>'+esc(intro)+'</div>'
    +'<div><b>触发</b>'+esc(trigger)+'</div>'
    +'<div><b>目标</b>'+esc(goal)+'</div>'
    +'<div><b>奖励方向</b>'+esc(reward)+'</div></div>'
    +'<div class="wt-card-f"><span>难度 '+clamp(tier,1,4)+' 阶 · '+esc(npc||'无名')+'</span>'
    +'<button class="mini'+(tracked?'':' ghost')+'" data-act="world-track" data-q="'+id+'" title="'+(tracked?'取消追踪':'记入待办')+'">'+(tracked?'已记下':'记下')+'</button>'
    /* v1.9.1 审计修复 #11：世界任务补「完成 / 放弃」两个出口 ——
       此前只有「记下 / 放弃」，完成态不可达，任务期限也无从写入。 */
    +(tracked? '<button class="mini buy" data-act="task-done" data-q="'+esc(id)+'" data-n="'+esc(name)+'" title="此事已办妥，记入任务日志">了 结</button>' : '')
    /* v1.8 放弃任务：仅对已追踪的任务开放，放弃后记入任务日志 */
    +(tracked? '<button class="mini warn" data-act="task-abandon" data-q="'+esc(id)+'" data-n="'+esc(name)+'" title="放弃此委托，将记入任务日志">放 弃</button>' : '')
    +'</div></div>';
  return h;
}
var WORLD_QTIERS=[['all','全部阶'],['1','一阶'],['2','二阶'],['3','三阶'],['4','四阶']];
function worldQuestsHtml(region, kind, page, sectFilter){
  var all=worldQuests(), list=[];
  var npcFilter=WORLD_VIEW.npcFilter||'';
  for(var i=0;i<all.length;i++){
    var q=all[i];
    if(region!=='all' && q[2]!==region) continue;
    if(kind!=='all' && q[1]!==kind) continue;
    if(sectFilter && q[3]!==sectFilter) continue;
    if(npcFilter && String(q[9]||'')!==npcFilter) continue;
    if(WORLD_VIEW.qtier!=='all' && String(clamp(q[10],1,4))!==String(WORLD_VIEW.qtier)) continue;
    list.push(q);
  }
  var size=WORLD_PAGE_SIZE.quests, pages=Math.max(1,Math.ceil(list.length/size));
  page=clamp(Math.floor(page),1,pages);
  var h=worldTabs(WORLD_FILTERS, region, 'world-region');
  h+=worldTabs(WORLD_QKINDS, kind, 'world-qkind');
  h+=worldTabs(WORLD_QTIERS, WORLD_VIEW.qtier||'all', 'world-qtier');
  if(sectFilter) h+='<div class="wt-filter-tip">仅看 '+esc(worldSectName(sectFilter))+' <button class="mini ghost" data-act="world-clear-sect" title="清除门派筛选">清除</button></div>';
  else if(npcFilter) h+='<div class="wt-filter-tip">仅看与「'+esc(npcFilter)+'」相关的任务 <button class="mini ghost" data-act="world-clear-sect" title="清除人物筛选">清除</button></div>';
  h+=worldQuestTierNote();
  if(!list.length) return h+worldEmpty('此间暂无任务记载。');
  h+='<div class="wt-list">';
  for(var k=(page-1)*size;k<Math.min(page*size,list.length);k++) h+=worldQuestCard(list[k]);
  h+='</div>';
  h+=worldPager(list.length,page,size,'world-page','quests');
  return h;
}

/* ---------------- 人物志 ---------------- */
function worldNpcHtml(n){
  var id=n[0], name=n[1], role=n[2], faction=n[3], region=n[4], trait=n[5], bg=n[6], link=n[7];
  var met=(S&&S.worldNpcMet&&S.worldNpcMet[id]);
  /* v1.6 NPC 好感（五档）与论道 */
  var fav=clamp(Math.floor(safe(S&&S.npcFavor?S.npcFavor[id]:0,0)),0,100);
  var favName=fav>=80?'莫逆':(fav>=60?'知己':(fav>=35?'相知':(fav>=15?'相识':'陌路')));
  /* v1.5 任务联动：按所属门派跳转（任务的发布人与名录人物不重名，故按门派聚合） */
  var sectBtn='';
  var sid=worldSectIdByName(faction);
  if(sid){
    var qn=0, qs=worldQuests();
    for(var qi=0;qi<qs.length;qi++) if(qs[qi][3]===sid) qn++;
    if(qn>0) sectBtn='<button class="mini ghost" data-act="world-goto" data-w="quests" data-s="'+sid+'" title="查看'+esc(faction)+'的相关任务">本门任务 '+qn+'</button>';
  }
  var h='<div class="wt-card wt-npc">'
    +'<div class="wt-card-t"><span class="wt-card-name">'+esc(name)+'</span>'
    +'<span class="wt-card-tag" style="color:'+worldRegionColor(region)+'">'+esc(role)+'</span></div>'
    +'<div class="wt-npc-line"><span>所属</span>'+esc(faction)+' · '+esc(worldRegionName(region))+'</div>'
    +'<div class="wt-npc-line"><span>性情</span>'+esc(trait)+'</div>'
    +'<div class="wt-npc-line"><span>交情</span>'+favName+'（'+fav+'/100）</div>'
    +'<div class="wt-card-d">'+esc(bg)+'</div>'
    +'<div class="wt-npc-line link"><span>关联</span>'+esc(link)+'</div>'
    +'<div class="wt-card-f"><span>'+esc(id)+'</span><span class="wt-card-btns">'
    +'<button class="mini ghost" data-act="npc-chat" data-n="'+id+'" data-name="'+esc(name)+'" title="设茶论道：灵石 100，好感 +8">论道</button>'
    +sectBtn
    +'<button class="mini'+(met?'':' ghost')+'" data-act="world-npc" data-n="'+id+'" title="'+(met?'取消结识标记':'标记已结识')+'">'+(met?'已结识':'记下')+'</button>'
    +'</span></div></div>';
  return h;
}
/* 门派名 → 门派 id（散修/无门无派等返回空） */
function worldSectIdByName(name){
  var a=worldSects();
  for(var i=0;i<a.length;i++) if(a[i].name===name) return a[i].id;
  return '';
}
function worldNpcsHtml(region, page, sectFilter){
  var all=worldNpcs(), list=[];
  var sectName=sectFilter?worldSectName(sectFilter):'';
  for(var i=0;i<all.length;i++){
    var n=all[i];
    if(region!=='all' && n[4]!==region) continue;
    if(sectFilter && n[3]!==sectName) continue;
    list.push(n);
  }
  var size=WORLD_PAGE_SIZE.npcs, pages=Math.max(1,Math.ceil(list.length/size));
  page=clamp(Math.floor(page),1,pages);
  var h=worldTabs(WORLD_FILTERS, region, 'world-region');
  if(sectFilter) h+='<div class="wt-filter-tip">仅看 '+esc(sectName)+' <button class="mini ghost" data-act="world-clear-sect" title="清除门派筛选">清除</button></div>';
  if(!list.length) return h+worldEmpty('此间暂无人物记载。');
  h+='<div class="wt-list">';
  for(var k=(page-1)*size;k<Math.min(page*size,list.length);k++) h+=worldNpcHtml(list[k]);
  h+='</div>';
  h+=worldPager(list.length,page,size,'world-page','npcs');
  return h;
}

/* ---------------- 面板总入口 ---------------- */
function worldTitle(tab){
  if(tab==='sects') return '大世界 · 门派志';
  if(tab==='quests') return '大世界 · 天下任务';
  if(tab==='npcs') return '大世界 · 人物志';
  return '大世界 · 五域舆图';
}
function worldSheetHtml(tab){
  tab=tab||'map';
  if(WORLD_VIEW.detail){
    var d=WORLD_VIEW.detail;
    if(d.charAt(0)==='r') return worldRegionInfoHtml(d.slice(1));
    return worldSectHtml(d);
  }
  var h=worldTabs(WORLD_TABS, tab, 'world-tab');
  if(tab==='map') h+=worldMapHtml();
  else if(tab==='sects') h+=worldSectsHtml(WORLD_VIEW.region, WORLD_VIEW.page.sects);
  else if(tab==='quests') h+=worldQuestsHtml(WORLD_VIEW.region, WORLD_VIEW.qkind, WORLD_VIEW.page.quests, WORLD_VIEW.sect||'');
  else if(tab==='npcs') h+=worldNpcsHtml(WORLD_VIEW.region, WORLD_VIEW.page.npcs, WORLD_VIEW.sect||'');
  return h;
}

/* ================================================================
   悬浮提示引擎：所有卡片显示名称 / 用途 / 效果 / 背景说明
   ================================================================ */
var WTIP_EL=null;
function wtipEnsure(){
  if(WTIP_EL && WTIP_EL.parentNode) return WTIP_EL;
  WTIP_EL=document.createElement('div');
  WTIP_EL.id='wtipFloat';
  WTIP_EL.className='wtip-float';
  WTIP_EL.setAttribute('role','tooltip');
  document.body.appendChild(WTIP_EL);
  return WTIP_EL;
}
function wtipShow(html,x,y){
  var el=wtipEnsure();
  el.innerHTML=html;
  el.style.display='block';
  var w=el.offsetWidth||280, h=el.offsetHeight||120;
  var left=x+18, top=y+18;
  if(left+w>window.innerWidth-10) left=x-w-18;
  if(top+h>window.innerHeight-10) top=y-h-18;
  if(left<8) left=8;
  if(top<8) top=8;
  el.style.left=left+'px'; el.style.top=top+'px';
}
function wtipHide(){ if(WTIP_EL) WTIP_EL.style.display='none'; }

/* 效果对象 → 可读文本 */
function wtipEffectText(o){
  if(!o || typeof o!=='object') return '无直接增益';
  var map={expPct:'修为',atkPct:'攻击',defPct:'防御',healFull:'气血灵力全满',healPct:'气血',life:'寿元',
    trib:'渡劫',guard:'护劫',replace:'替死',cultPct:'闭关速度',break:'突破',rootUp:'灵根品阶',
    atkBase:'攻击',defBase:'防御',mind:'心魔',demon:'心魔',speed:'身法',treasure:'机缘',
    herbGain:'药材所得',stealth:'隐匿',drain:'吸灵',all:'全属性',msg:'传讯',breakSeal:'破禁',
    flee:'脱身',cave:'洞府',zone:'秘境',ascend:'飞升',mat:'炼制材料',type:'装备部位'};
  var out=[];
  for(var k in o){
    if(!Object.prototype.hasOwnProperty.call(o,k)) continue;
    var v=o[k], name=map[k]||k;
    if(typeof v==='number'){
      var pctv=(k.indexOf('Pct')>0 || k==='cultPct'||k==='expPct'||k==='healPct'||k==='atkPct'||k==='defPct');
      out.push(name+(pctv?' +'+(v*100).toFixed(1)+'%':(v>0?' +'+v:String(v))));
    } else out.push(name+'：'+v);
  }
  return out.length?out.join('、'):'无直接增益';
}
/* 道具提示 HTML */
function itemTipHtml(it){
  if(!it) return '';
  var rar=RARITY[clamp(it[3]-1,0,4)];
  var use=it[2]==='丹药'?'服用生效':(it[2]==='装备'?'装备后常驻生效':(it[2]==='材料'?'炼丹炼器之用':'一次性符箓或凭证'));
  var bg=it[2]==='丹药'?'丹房以灵草与地火炼制，成色看火候，服法看体质。'
       :(it[2]==='装备'?'取材于山川灵物，经炼器房开光后方可随身。'
       :(it[2]==='材料'?'出自灵田、妖兽或秘境，入炉前须验成色。'
       :'符箓一类的东西，讲究的是时机；用早了浪费，用晚了无用。'));
  return '<div class="wt-t-name">'+esc(it[1])+' '+esc(it[0])+'</div>'
    +'<div class="wt-t-meta" style="color:'+rar.c+'">'+rar.n+' · '+esc(it[2])+' · 市价 '+fmt(it[4])+' 灵石</div>'
    +'<div class="wt-t-row"><b>用途</b>'+use+'</div>'
    +'<div class="wt-t-row"><b>效果</b>'+esc(wtipEffectText(it[5]))+'</div>'
    +'<div class="wt-t-row"><b>说明</b>'+esc(it[6]||'')+'</div>'
    +'<div class="wt-t-bg">'+bg+'</div>';
}
/* 功法提示 HTML */
function artTipHtml(a){
  if(!a) return '';
  var lv=['','入门','小成','通玄','大成','圆满'][clamp(a[1],1,5)]||'入门';
  var keys={atk:'攻击',def:'防御',hp:'气血',mp:'灵力',cult:'修炼速度',expGain:'修为所得',
    mind:'定力',speed:'身法',crit:'会心',treasure:'机缘',herbGain:'药材所得',stealth:'隐匿',
    hpPct:'气血上限',drain:'吸灵'};
  var out=[];
  for(var k in a[3]){
    if(!Object.prototype.hasOwnProperty.call(a[3],k)) continue;
    var v=a[3][k];
    out.push((keys[k]||k)+(k==='mind'||k==='crit'?' +'+(v*100).toFixed(0)+'%':(k==='speed'||k==='crit'||k==='treasure'||k==='herbGain'?' +'+(v*100).toFixed(0)+'%':(typeof v==='number'&&v<1?' +'+(v*100).toFixed(1)+'%':' +'+v))));
  }
  return '<div class="wt-t-name">'+esc(a[0])+'</div>'
    +'<div class="wt-t-meta">'+esc(a[2])+' · '+lv+' · '+esc(a[5]===0?'练气可修':('需'+realmName(a[5])))+'</div>'
    +'<div class="wt-t-row"><b>效果</b>'+esc(out.join('、'))+'</div>'
    +'<div class="wt-t-row"><b>习得</b>'+fmt(a[4])+' 灵石</div>'
    +'<div class="wt-t-row"><b>说明</b>'+esc(a[6]||'')+'</div>'
    +'<div class="wt-t-bg">功法传自前人，练到深处各人各法；同一卷经文，两人修出两条路。</div>';
}
/* 配方提示 HTML */
function recipeTipHtml(r, forge){
  if(!r) return '';
  var nm=r[0], need=forge?('材料 '+r[2]+' · 药材 '+r[3]):('药材 '+r[1]+' · 材料 '+r[2]);
  return '<div class="wt-t-name">'+esc(nm)+'</div>'
    +'<div class="wt-t-meta">'+(forge?'炼器':'丹方')+' · 需'+esc(realmName(r[5]))+'</div>'
    +'<div class="wt-t-row"><b>耗材</b>'+esc(need)+' · '+fmt(r[4])+' 灵石</div>'
    +'<div class="wt-t-bg">'+(forge?'炉火要看颜色，材料要看成色；火候差一分，法宝便少一分灵性。':'药材讲时节，炉火讲耐心；一炉丹成不成，往往只差那一息。')+'</div>';
}

/* ---------------- 扫描面板卡片，注入提示 ---------------- */
function decorateWorldHints(){
  var body=document.getElementById('sheetBody');
  if(!body) return;
  /* 3D 舆图事件绑定：此时面板 HTML 已注入，节点可安全挂接 */
  if(document.getElementById('w3dStage') && typeof bindWorld3d==='function') bindWorld3d();
  /* v1.8：为 3D 舞台注入雾霭层与浮尘 */
  if(typeof v18StageMotes==='function') v18StageMotes();
  var cards=body.querySelectorAll('[data-i],[data-a],[data-r]');
  for(var i=0;i<cards.length;i++){
    var el=cards[i];
    if(el.getAttribute('data-tip')) continue;
    var html='';
    if(el.hasAttribute('data-i')){
      var ix=parseInt(el.getAttribute('data-i'),10);
      if(typeof ITEMS!=='undefined' && ITEMS[ix]) html=itemTipHtml(ITEMS[ix]);
    } else if(el.hasAttribute('data-a')){
      var ai=parseInt(el.getAttribute('data-a'),10);
      if(typeof ARTS!=='undefined' && ARTS[ai]) html=artTipHtml(ARTS[ai]);
    } else if(el.hasAttribute('data-r')){
      var ri=parseInt(el.getAttribute('data-r'),10);
      var forge=el.getAttribute('data-act')==='forge';
      var tbl=forge?((typeof FORGE!=='undefined')?FORGE:[]):((typeof RECIPES!=='undefined')?RECIPES:[]);
      if(tbl[ri]) html=recipeTipHtml(tbl[ri],forge);
    }
    if(html){
      var target=el.closest?el.closest('.card'):null;
      if(!target) target=el;
      target.setAttribute('data-tip',html);
      if(!target.getAttribute('title')) target.setAttribute('title','');
    }
  }
  applyButtonHints();
}

/* ---------------- 全站按钮悬浮提示 ---------------- */
var BTN_TIPS={
  'break':'突破当前境界，成功则提升修为上限',
  'toggle-cultivate':'闭关打坐，加速修为增长（快捷键 1）',
  'open:zones':'前往秘境历练，获取灵石、材料与机缘（快捷键 2）',
  'open:market':'坊市通宝阁，买卖丹药、材料与法宝（快捷键 3）',
  'open:alchemy':'丹房炼器，将药材材料炼成丹药与法宝（快捷键 4）',
  'open:arts':'藏经阁，查看、修习与提升功法（快捷键 6）',
  'open:sect':'宗门事务、职阶与门内任务（快捷键 7）',
  'open:draw':'机缘祈福抽卡，消耗机缘换取珍贵之物（快捷键 8）',
  'open:bag':'查看储物袋中的丹药、材料与装备（快捷键 5）',
  'open:dex':'万物图鉴，查阅秘境、妖兽与器物',
  'open:cave':'开辟洞府，长期温养修为',
  'open:evlog':'岁月年鉴，回顾历年的天象、印记与因缘',
  'open:foundation':'道基强化，使用升级点滋养四脉（快捷键 9）',
  'open:world':'五域大世界舆图，查阅山门、任务与天下人物（快捷键 0）',
  'w3d-mode':'在 3D 舆图与平面简图之间切换',
  'w3d-reset':'复位 3D 视角',
  'w3d-spin':'开关自动旋转',
  'open-keys':'快捷键总览与入门指南',
  'open-saves':'三槽玉简存档管理，支持导出导入',
  'save-to':'把当前进度写入此槽',
  'load-slot':'从此槽恢复进度',
  'save-export':'把当前进度生成为明文文本',
  'save-import':'把文本框中的玉简明文导入当前槽',
  'guide-skip':'跳过新手引导',
  'open-tracked':'查看追踪中的天下任务',
  'world-goto-npc':'查看此人相关的任务',
  'world-qtier':'按难度阶位筛选任务',
  'adv-burst3':'一口气连打三回合',
  'buy10':'一次购买十枚',
  'use-item5':'连续服用至多五颗',
  'set-diff':'选择修行难度',
  'sect-donate':'供奉 500 灵石，门派声望 +3',
  'sect-exchange':'以宗门贡献兑换物品',
  'npc-chat':'设茶论道，灵石 100 换好感 +8',
  'world-spot':'舆图事件点：行脚商人 / 古迹寻宝',
  'peddler-buy':'向行脚商人购买',
  'toggle-font':'切换大字号（适老）',
  'sound-vol':'音效音量',
  'save':'将当前进度记入玉简',
  'restart':'重置此世，重新入道',
  'reroll':'重新抽取灵根',
  'start-begin':'以此身入道，开始修行',
  'close-sheet':'关闭当前面板',
  'buy':'购买此物',
  'use-item':'使用此物',
  'equip':'装备此物',
  'unequip':'卸下此物',
  'equip-best':'一键换上当前最优装备',
  'craft':'按此丹方炼制',
  'forge':'按此图样炼器',
  'learn-art':'修习此功法',
  'up-art':'提升此功法层数',
  'do-quest':'领取并完成此宗门任务',
  'quest-detail':'展开或收起委托人原话',
  'quest-page':'翻页',
  'tab':'切换面板分页',
  'quest-tab':'切换任务类别',
  'sect-daily':'宗门每日签到',
  'build-cave':'开辟洞府',
  'build-cave-token':'以洞府令开辟洞府',
  'draw-1':'祈福一次',
  'draw-10':'祈福十次',
  'adv-start':'进入此秘境历练',
  'adv-burst':'全力一击，代价不菲',
  'adv-flee':'脱离历练',
  'choice-pick':'做出抉择',
  'up-foundation':'消耗升级点强化此脉',
  'world-tab':'切换大世界分页',
  'world-region':'按地域筛选',
  'world-qkind':'按主线支线筛选',
  'world-page':'翻页',
  'world-sect':'查看此门派详情',
  'world-region-info':'阅读此域域志',
  'world-back':'返回上一级',
  'world-goto':'跳转到关联内容',
  'world-track':'记下或取消追踪此任务',
  'world-npc':'标记或取消结识此人',
  'world-clear-sect':'清除门派筛选',
  'up-points':'消耗升级点滋养道基'
};
function applyButtonHints(){
  var btns=document.querySelectorAll('button[data-act]');
  for(var i=0;i<btns.length;i++){
    var b=btns[i];
    if(b.getAttribute('title')) continue;
    var act=b.getAttribute('data-act');
    var k=act;
    if(act==='open') k='open:'+(b.getAttribute('data-sheet')||'');
    var tip=BTN_TIPS[k]||BTN_TIPS[act]||'点击以执行此操作';
    b.setAttribute('title',tip);
    b.setAttribute('aria-label',tip);
  }
  /* 段控不是 button，单独补提示 */
  var tabs=document.querySelectorAll('[data-act="tab"],[data-act="quest-tab"],[data-act="world-tab"],[data-act="world-region"],[data-act="world-qkind"]');
  for(var j=0;j<tabs.length;j++){
    if(!tabs[j].getAttribute('title')) tabs[j].setAttribute('title',BTN_TIPS[tabs[j].getAttribute('data-act')]||'切换分类');
  }
}

/* ---------------- 全局悬浮事件 ---------------- */
document.addEventListener('mouseover',function(e){
  var t=e.target;
  while(t && t!==document && t!==document.body && !(t.getAttribute&&t.getAttribute('data-tip'))) t=t.parentNode;
  if(!t || t===document || t===document.body){ wtipHide(); return; }
  var html=t.getAttribute('data-tip');
  if(!html) return;
  wtipShow(html,e.clientX,e.clientY);
});
document.addEventListener('mousemove',function(e){
  if(WTIP_EL && WTIP_EL.style.display==='block'){
    var w=WTIP_EL.offsetWidth||280, h=WTIP_EL.offsetHeight||120;
    var left=e.clientX+18, top=e.clientY+18;
    if(left+w>window.innerWidth-10) left=e.clientX-w-18;
    if(top+h>window.innerHeight-10) top=e.clientY-h-18;
    WTIP_EL.style.left=Math.max(8,left)+'px';
    WTIP_EL.style.top=Math.max(8,top)+'px';
  }
});
document.addEventListener('mouseout',function(e){
  var t=e.target;
  while(t && t!==document && t!==document.body && !(t.getAttribute&&t.getAttribute('data-tip'))) t=t.parentNode;
  if(t && t!==document && t!==document.body) wtipHide();
});
if(typeof window!=='undefined' && window && typeof window.addEventListener==='function'){
  window.addEventListener('blur',function(){ wtipHide(); });
}

/* 页面加载后先给静态按钮补提示；之后所有动态生成的按钮（含抉择弹窗）也自动补齐 */
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ applyButtonHints(); });
else applyButtonHints();
if(typeof MutationObserver!=='undefined' && document.body){
  var hintTimer=null;
  var hintObserver=new MutationObserver(function(){
    if(hintTimer) clearTimeout(hintTimer);
    hintTimer=setTimeout(applyButtonHints,90);
  });
  hintObserver.observe(document.body,{childList:true,subtree:true});
}

/* ================================================================
   v1.5 HUD 芯片 / 新手引导 / 快捷键总览 / 存档管理
   ================================================================ */
var TRACK_ACT='open-tracked';
function syncTrackHud(){
  var chip=document.getElementById('hTrackChip');
  if(!chip) return;
  var n=(S && S.worldTracked && S.worldTracked.length) ? S.worldTracked.length : 0;
  chip.style.display = n>0 ? '' : 'none';
  var c=document.getElementById('hTrackCount');
  if(c) c.textContent=n;
}
function syncGuideBar(){
  var bar=document.getElementById('guideBar');
  if(!bar) return;
  if(typeof GUIDE_TIPS==='undefined') return;   /* v1.6 防御：boot 早于本文件时兜底 */
  var step=(S && typeof S.guideStep==='number') ? S.guideStep : 99;
  var tip=GUIDE_TIPS[step-1];
  if(!tip){ bar.style.display='none'; return; }
  bar.style.display='';
  bar.innerHTML='<span class="gb-step">入门引导 '+step+'/3</span><span class="gb-tip">'+tip+'</span>'
    +'<button class="mini ghost" data-act="open-guide" title="翻开入门指南">指南</button>'
    +'<button class="mini ghost gb-skip" data-act="guide-skip" title="跳过新手引导，不再显示">跳过</button>';
}
function guideAdvance(){
  if(S && typeof S.guideStep==='number' && S.guideStep<4) S.guideStep++;
}

/* 弹层焦点陷阱：Tab / Shift+Tab 在面板内循环（补 v1.3 未竟项） */
function trapSheetFocus(e){
  var wrap=document.getElementById('sheetWrap');
  if(!wrap) return;
  var foc=[].slice.call(wrap.querySelectorAll('button:not([disabled]),textarea,input,select,[tabindex="0"]'));
  if(!foc.length) return;
  var ae=document.activeElement;
  var inside=ae && wrap.contains(ae);
  if(e.shiftKey){
    if(!inside || ae===foc[0]){ e.preventDefault(); foc[foc.length-1].focus(); }
  } else {
    if(!inside || ae===foc[foc.length-1]){ e.preventDefault(); foc[0].focus(); }
  }
}

/* 快捷键总览 */
/* ================================================================
   快捷键 —— 唯一数据源
   ------------------------------------------------------------
   v1.9.1 审计修复 #8：桌面右栏「仙途指引」此前硬编码了
   「1闭关 2历练 3坊市 4丹房 5宗门 6抽卡」，
   而实际实现是 5=储物袋、6=藏经阁、7=宗门、8=抽卡 ——
   右栏常驻提示与真实行为**全部错位**，是最容易误导用户的可见错误。
   现在把快捷键收敛到 KEY_ROWS 一处维护，
   「快捷键总览」面板与桌面右栏提示都从这里渲染，永不再分叉。
   ================================================================ */
var KEY_ROWS=[
  ['1 / 空格','闭关 · 收工切换'],
  ['Enter','突破（修为已满时）'],
  ['2','秘境历练'],
  ['3','坊市'],
  ['4','丹房炼器'],
  ['5','储物袋'],
  ['6','藏经阁'],
  ['7','宗门'],
  ['8','机缘抽卡'],
  ['9','道基强化'],
  ['0','五域大世界'],
  ['1 / 2 / 3','抉择弹窗中的选项快选'],
  ['?','本页 · 快捷键总览'],
  ['Tab','弹层内焦点循环（无障碍）'],
  ['Esc','关闭当前弹层 / 暂不抉择'],
];
/* 桌面右栏常驻提示：只展示最常用的 6 个（与 KEY_ROWS 同源） */
var DESK_KEY_PICKS=['1','2','3','4','5','6'];
/* 由 KEY_ROWS 反查某键位的显示名 */
function keyLabel(k){
  for(var i=0;i<KEY_ROWS.length;i++){
    var kk=String(KEY_ROWS[i][0]);
    if(kk===k || kk.indexOf(k+' /')===0 || kk.indexOf(' / '+k)>=0) return KEY_ROWS[i][1].split(' · ')[0];
  }
  return k;
}
/* 桌面右栏快捷键提示 HTML（数据驱动，与实际实现同源） */
function deskKeysHtml(){
  var h='';
  for(var i=0;i<DESK_KEY_PICKS.length;i++){
    var k=DESK_KEY_PICKS[i];
    h+='<span><kbd>'+esc(k)+'</kbd>'+esc(keyLabel(k))+'</span>';
  }
  return h;
}
function keysSheetHtml(){
  var h='<div class="note">常用入口都在底座上，键盘只是抄近路。按 Esc 或点「关闭」随时回来。</div>';
  h+='<table class="key-table"><tr><th>按键</th><th>作用</th></tr>';
  for(var i=0;i<KEY_ROWS.length;i++) h+='<tr><td><b>'+esc(KEY_ROWS[i][0])+'</b></td><td>'+esc(KEY_ROWS[i][1])+'</td></tr>';
  h+='</table>';
  h+='<div class="acts">'
    +'<button class="mini" data-act="open-saves" title="三槽玉简 / 导出导入">存档管理 ›</button>'
    +'<button class="mini ghost" data-act="open-guide" title="入门指南：四步上手">入门指南 ›</button>'
    +'<button class="mini ghost" data-act="open-sound" title="音效试听">音效 ›</button>'
    +'<button class="mini ghost" data-act="toggle-font" title="全局字号放大一档（适老）">'+(S&&S.bigFont?'恢复字号':'大字号')+'</button>'
    +'</div>';
  return h;
}

/* 存档管理（三槽 + 导出导入） */
function saveSheetHtml(){
  var cur=(S && S.saveSlot)||1;
  var h='<div class="note">玉简共三槽，各自独立、互不覆盖；底座「存 档」按钮默认写入当前槽。导出文本可自行粘贴备份，导入恢复。</div>';
  for(var i=1;i<=3;i++){
    var m=slotMeta(i);
    var line, ok=false;
    if(!m) line='空槽 —— 尚无记录。';
    else if(m.bad) line='此槽玉简受损，无法辨认。';
    else{
      ok=true;
      line=esc(m.name)+' · '+esc(REALMS[clamp(m.realm,0,REALMS.length-1)].name)
        +(m.dead?'（已身死）':(m.win?'（已飞升）':'（修行中）'))
        +' · 第 '+m.year+' 年 · '+new Date(m.ts).toLocaleString();
    }
    h+='<div class="card"><div class="t"><span>玉简 '+i+' 号槽'+(i===cur?'（当前）':'')+'</span>'
      +'<span class="tag" style="color:'+(i===cur?'#ffd43b':'#9fb6cc')+'">'+(i===cur?'写入目标':'备用')+'</span></div>'
      +'<div class="d">'+line+'</div>'
      +'<div class="acts">'
      +'<button class="mini" data-act="save-to" data-slot="'+i+'" title="把当前进度写入此槽，并继续在此槽修行">存 入</button>'
      +'<button class="mini ghost" data-act="load-slot" data-slot="'+i+'"'
      +((ok&&i!==cur)?'':' disabled')+' title="从此槽恢复进度">读 取</button>'
      +'</div></div>';
  }
  h+='<div class="card"><div class="t"><span>玉简搬运 · 导出 / 导入</span></div>'
    +'<div class="d">导出当前进度为明文长文，自行粘贴保存；把旧文粘回下方即可原样恢复（写入当前槽）。</div>'
    +'<textarea id="saveIO" class="save-io" rows="4" placeholder="导出后此处会出现一长串玉简文字；导入时把整段粘进来"></textarea>'
    +'<div class="acts">'
    +'<button class="mini" data-act="save-export" title="把当前进度生成为明文">导 出</button>'
    +'<button class="mini ghost" data-act="save-import" title="把上方文本框内容导入当前槽">导 入</button>'
    +'</div></div>';
  return h;
}

/* v1.6 行脚商人面板 */
function peddlerSheetHtml(){
  var pr=S.pedRoll||{};
  var names=['聚气丹','回春丹','神行丹'];
  var descs=['服用立得当前境界 35% 所需修为','立即恢复全部气血与灵力','历练中可免疫一次妖兽伏击'];
  var prices=[pr.p0,pr.p1,pr.p2];
  var h='<div class="note">行脚商人挑担走五域，一年换一回货（'+S.year+' 年货单）。价格随年景浮动，童叟无欺。</div>';
  for(var i=0;i<3;i++){
    var price=prices[i];
    if(!price) continue;
    var iix=ITEM_INDEX[names[i]];
    h+='<div class="card"><div class="t"><span>'+(iix!==undefined?ITEMS[iix][1]:'')+' '+names[i]+'</span>'
      +'<span class="tag">💎 '+price+'</span></div>'
      +'<div class="d">'+descs[i]+'</div>'
      +'<div class="acts"><button class="mini buy" data-act="peddler-buy" data-p="'+i+'">购 买</button></div></div>';
  }
  return h;
}
/* v1.5 人物志任务联动 + 门派详情内嵌任务 + 任务难度筛选 */
function syncSoundHud(){
  var chip=document.getElementById('hSoundChip');
  if(!chip) return;
  var icon=document.getElementById('hSoundIcon');
  if(icon) icon.textContent=(S && S.soundMuted)?'🔇':'🔊';
  chip.title=(S && S.soundMuted)?'音效已静音，点击开启':'音效开启中，点击静音';
}
/* v1.5.2 音效试听面板（并入快捷键页尾） */
function soundSheetHtml(){
  var muted=(S&&S.soundMuted);
  var h='<div class="note">全部音效由 Web Audio 现场合成，无音源文件。右下角 🔊 芯片可随时静音。</div>';
  h+='<div class="card"><div class="t"><span>音量</span><span class="tag">'+Math.round((S&&S.soundVol!==undefined?S.soundVol:0.6)*100)+'%</span></div>'
    +'<div class="vol-row"><span>🔈</span><input type="range" min="0" max="1" step="0.05" data-act="sound-vol" value="'+(S&&S.soundVol!==undefined?S.soundVol:0.6)+'"><span>🔊</span></div></div>';
  h+='<div class="card"><div class="t"><span>音效试听</span><span class="tag">'+(muted?'已静音':'开启中')+'</span></div>'
    +'<div class="d">点击试听各类音效；静音时试听无声。</div>'
    +'<div class="acts">'
    +'<button class="mini ghost" data-act="sfx-test" data-n="click" title="轻点">轻点</button>'
    +'<button class="mini ghost" data-act="sfx-test" data-n="break" title="突破钟声">突破钟声</button>'
    +'<button class="mini ghost" data-act="sfx-test" data-n="achv" title="成就琶音">成就</button>'
    +'<button class="mini ghost" data-act="sfx-test" data-n="rare" title="神话机缘">神话机缘</button>'
    +'<button class="mini ghost" data-act="sfx-test" data-n="win" title="飞升上行">飞升</button>'
    +'<button class="mini ghost" data-act="sfx-test" data-n="death" title="道消低鸣">道消</button>'
    +'</div></div>';
  return h;
}
/* v1.5.2 生涯统计面板（年鉴「生涯」页） */
function lifeSheetHtml(){
  var st=S.stats||{};
  var row=function(k,v){ return '<div class="kv"><span>'+k+'</span><span>'+v+'</span></div>'; };
  var h='<div class="sec-title">📜 生涯总览 · 第 '+S.year+' 年 · '+esc(stageName())+'</div>';
  h+='<div class="kv-grid">';
  h+=row('斩妖','<b>'+fmt(st.kills||0)+'</b> 头');
  h+=row('历经天劫',st.trib||0);
  h+=row('历练次数',st.expRuns||0);
  h+=row('炼丹炉数',st.brews||0);
  h+=row('机缘卡抽取',st.cards||0);
  h+=row('累计灵石','💎 '+fmt(st.stones||0));
  h+=row('心魔滋生',st.demon||0);
  h+=row('历事（年鉴）',st.events||0);
  h+='</div>';
  /* 完成度 */
  var achvN=(S.achv||[]).length+'/'+ACHIEVEMENTS.length;
  var cardN=Object.keys(S.cards||{}).length+'/'+CARDS.length;
  var artN=(S.arts||[]).length+'/'+ARTS.length;
  var itemN=Object.keys(S.items||{}).length+'/'+ITEMS.length;
  var seenN=Object.keys(S.worldSeen||{}).length+'/'+WORLD_SECTS.length;
  var metN=Object.keys(S.worldNpcMet||{}).length+'/'+(WORLD_NPCS_A.length+WORLD_NPCS_B.length);
  var trackN=(S.worldTracked||[]).length;
  h+='<div class="sec-title">✦ 万事集完成度</div>';
  h+='<div class="kv-grid">';
  h+=row('成就',achvN);
  h+=row('机缘卡图鉴',cardN);
  h+=row('功法修习',artN);
  h+=row('道具图鉴',itemN);
  h+=row('五域山门到访',seenN);
  h+=row('人物结识',metN);
  h+=row('待办任务',trackN);
  h+='</div>';
  /* 当下状态 */
  h+='<div class="sec-title">☁ 当下</div>';
  h+='<div class="kv-grid">';
  h+=row('天象',S.weather?esc(S.weather.name+'：'+S.weather.desc):'寻常岁月');
  h+=row('印记',(S.traits||[]).length?esc(S.traits.join('、')):'无');
  h+=row('心魔',S.demon+' / 100'+(S.demonWar?'（心魔劫将至）':''));
  h+=row('洞府',S.cave>=0?esc(CAVES[S.cave].n):'尚无居所');
  h+=row('灵根',esc(S.rootType+' · '+rootQName()));
  h+=row('存档槽',(S.saveSlot||1)+' 号玉简');
  h+='</div>';
  h+='<div class="note">生涯数据随修行自动累积；完成度收满可去图鉴与五域各处查缺补漏。</div>';
  return h;
}
/* v1.5.2 入门指南页 */
function guideSheetHtml(){
  var h='<div class="sec-title">🌱 入门四步</div>';
  h+='<div class="wt-q-grid">'
    +'<div><b>① 闭关</b>点右下角「闭关」或按 1，修为随岁月自涨；再按一次收工。</div>'
    +'<div><b>② 突破</b>修为满时点「突 破」（Enter），冲关有成功率，渡劫前记得备丹。</div>'
    +'<div><b>③ 历练</b>按 2 选秘境下山，斩妖得灵石材料；危险时「撤 离」保命。</div>'
    +'<div><b>④ 经营</b>坊市（3）采买、丹房（4）炼丹、宗门（7）接任务、洞府置产。</div>'
    +'</div>';
  h+='<div class="sec-title">🗺 五域大世界</div>';
  h+='<div class="wt-q-grid">'
    +'<div><b>舆图</b>按 0 开 3D 舆图，拖拽旋转、点击山门查看门派志。</div>'
    +'<div><b>任务</b>天下任务 160 条，「记下」追踪后 HUD 有待办芯片。</div>'
    +'<div><b>人物</b>人物志 500 人，结识后留下印记。</div>'
    +'<div><b>年鉴</b>岁月/大事/仙变自动入年鉴，随时回看。</div>'
    +'</div>';
  h+='<div class="sec-title">❔ 常见问题</div>';
  h+='<div class="wt-q-grid">'
    +'<div><b>存档在哪</b>存档在浏览器本地，底座「存 档」即写；三槽与导出见「存档管理」。</div>'
    +'<div><b>心魔怎么办</b>服静心丹、少接凶险事；心魔满格会引来心魔劫。</div>'
    +'<div><b>卡境界了</b>换更好的功法（6）、炼丹（4）、去更高阶秘境历练。</div>'
    +'<div><b>想从头再来</b>结局页「重开一生」，或存档管理里换空槽。</div>'
    +'</div>';
  h+='<div class="acts">'
    +'<button class="mini" data-act="open-keys" title="快捷键总览">快捷键 ›</button>'
    +'<button class="mini ghost" data-act="open-saves" title="三槽玉简与导出导入">存档管理 ›</button>'
    +'</div>';
  return h;
}function worldQuestTierNote(){
  var si=stageIndex();
  var sug = si<13 ? 1 : (si<21 ? 2 : (si<29 ? 3 : 4));
  var h='<div class="note">当前境界 '+esc(stageName())+'，建议先做 '+sug+' 阶任务；四阶任务凶险，量力而行。</div>';
  return h;
}

