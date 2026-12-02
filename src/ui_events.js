/* ================================================================
   修仙模拟器 · UI 层：年度事件年鉴面板
   ------------------------------------------------------------
   事件年鉴展示玩家修行岁月里发生过的事件：
     · 「岁月」：普通事件（每年）
     · 「大事」：重大事件（每 5 年）
     · 「仙变」：轰动仙界的事件（每 10 年）
   与「即将发生」列出尚未触发的各层级事件，供玩家预期。
   ================================================================ */

/* 年鉴段控（与 tabsHtml 的 [key,label] 数组结构保持一致）
   v1.2 新增三页：印记（永久特质）/ 天象 / 因缘（事件链） */
var EV_TABS = [
  ['all',  '全部'],
  ['t1',   '岁月'],
  ['t2',   '大事'],
  ['t3',   '仙变'],
  ['trait','印记'],
  ['wx',   '天象'],
  ['chain','因缘'],
  ['life',  '生涯'],
  ['next', '未历']
];

function evTierLabel(t){
  return t===3 ? '仙变' : (t===2 ? '大事' : '岁月');
}

/* 已发生的事件年鉴（倒序：最近的在前） */
function eventLogSheetHtml(tab){
  tab = tab || 'all';
  var h = tabsHtml(EV_TABS, tab);
  var log = (S && S.evLog) ? S.evLog : [];

  /* v1.2：印记 / 天象 / 因缘 三页走独立渲染器 */
  if(tab==='trait') return h + traitSheetHtml();
  if(tab==='wx')    return h + weatherSheetHtml();
  if(tab==='chain') return h + chainSheetHtml();
  if(tab==='life')  return h + (typeof lifeSheetHtml==='function' ? lifeSheetHtml() : '');

  if(tab==='next'){
    /* 尚未发生：按层级列出全部事件库，标注境界门槛与所属年份节点
       （v1.5 加分页，每页 60 条——1117 张卡一次性铺满 DOM 的最后隐患） */
    var EV_TOTAL=(typeof EVENTS!=='undefined'?EVENTS.length:0);
    h += '<div class="note">事件库共 '+EV_TOTAL+' 种。'
       + '每满一年必有「岁月」之事，每五年必有一桩「大事」，每十年则逢「仙变」。'
       + '部分事件需你亲自抉择，部分会在身上留下印记，部分牵出跨年的因缘。</div>';
    var groups=[[1,'岁月'],[2,'大事'],[3,'仙变']];
    var PAGE=60, all=[];
    for(var gi=0; gi<groups.length; gi++){
      var tier=groups[gi][0];
      if(typeof EVENTS!=='undefined'){
        for(var i=0;i<EVENTS.length;i++){
          if(String(EVENTS[i][1])===String(tier)) all.push({ev:EVENTS[i], tier:tier, label:groups[gi][1]});
        }
      }
    }
    var nPages=Math.max(1,Math.ceil(all.length/PAGE));
    var nPage=clamp(Math.floor(SHEET.nextpage||1),1,nPages);
    SHEET.nextpage=nPage;
    h+='<div class="wt-pager">'
      +'<button class="mini ghost" data-act="ev-page" data-p="1" data-w="next"'+(nPage<=1?' disabled':'')+'>首页</button>'
      +'<button class="mini ghost" data-act="ev-page" data-p="'+(nPage-1)+'" data-w="next"'+(nPage<=1?' disabled':'')+'>上一页</button>'
      +'<span class="wt-page">'+nPage+' / '+nPages+' · 共 '+all.length+' 种</span>'
      +'<button class="mini ghost" data-act="ev-page" data-p="'+(nPage+1)+'" data-w="next"'+(nPage>=nPages?' disabled':'')+'>下一页</button>'
      +'<button class="mini ghost" data-act="ev-page" data-p="'+nPages+'" data-w="next"'+(nPage>=nPages?' disabled':'')+'>末页</button>'
      +'</div>';
    h += '<div class="ev-grid">';
    for(var k=(nPage-1)*PAGE;k<Math.min(nPage*PAGE,all.length);k++){
      var ev=all[k].ev, etier=all[k].tier;
      var unlocked = S.realm >= parseInt(ev[2],10);
      var seen = S.evSeen && S.evSeen[ev[0]];
      var cycle = etier===1 ? '每年' : (etier===2 ? '每五年' : '每十年');
      h += '<div class="ev-cell'+(unlocked?'':' locked')+'">'
         + '<div class="mc-n">'+esc(ev[0])+(seen?' <span class="mc-s">已历</span>':'')+'</div>'
         + '<div class="mc-s">'+all[k].label+' · '+cycle+' · '+esc(unlocked?'可遇':'需 '+realmName(parseInt(ev[2],10))+'期')+'</div>'
         + '<div class="ev-body">'+esc(ev[9])+'</div>'
         + '</div>';
    }
    h += '</div>';
    h+='<div class="wt-pager">'
      +'<button class="mini ghost" data-act="ev-page" data-p="1" data-w="next"'+(nPage<=1?' disabled':'')+'>首页</button>'
      +'<button class="mini ghost" data-act="ev-page" data-p="'+(nPage-1)+'" data-w="next"'+(nPage<=1?' disabled':'')+'>上一页</button>'
      +'<span class="wt-page">'+nPage+' / '+nPages+'</span>'
      +'<button class="mini ghost" data-act="ev-page" data-p="'+(nPage+1)+'" data-w="next"'+(nPage>=nPages?' disabled':'')+'>下一页</button>'
      +'<button class="mini ghost" data-act="ev-page" data-p="'+nPages+'" data-w="next"'+(nPage>=nPages?' disabled':'')+'>末页</button>'
      +'</div>';
    return h;
  }

  /* 已发生：按年份倒序（v1.4 加分页，每页 60 条，防止千条事件一次性铺满 DOM） */
  var shown = [];
  for(var i=0;i<log.length;i++){
    var e=log[i];
    if(tab==='t1' && String(e.t)!=='1') continue;
    if(tab==='t2' && String(e.t)!=='2') continue;
    if(tab==='t3' && String(e.t)!=='3') continue;
    shown.push(e);
  }
  if(!shown.length){
    h += '<div class="empty">尚无此类经历。岁月尚浅，且候佳音。</div>';
    return h;
  }
  var PAGE = 60;
  var pages = Math.max(1, Math.ceil(shown.length/PAGE));
  var page = clamp(Math.floor(SHEET.evpage||1), 1, pages);
  SHEET.evpage = page;
  h += '<div class="note">已历事件 '+shown.length+' 桩，最早于第 '+shown[shown.length-1].y+' 年。'
     + (pages>1 ? '第 '+page+' / '+pages+' 页。' : '')+'</div>';
  if(pages>1){
    h += '<div class="wt-pager">'
       + '<button class="mini ghost" data-act="ev-page" data-p="1"'+(page<=1?' disabled':'')+'>首页</button>'
       + '<button class="mini ghost" data-act="ev-page" data-p="'+(page-1)+'"'+(page<=1?' disabled':'')+'>上一页</button>'
       + '<span class="wt-page">'+page+' / '+pages+'</span>'
       + '<button class="mini ghost" data-act="ev-page" data-p="'+(page+1)+'"'+(page>=pages?' disabled':'')+'>下一页</button>'
       + '<button class="mini ghost" data-act="ev-page" data-p="'+pages+'"'+(page>=pages?' disabled':'')+'>末页</button>'
       + '</div>';
  }
  h += '<div class="ev-log">';
  var start = shown.length - page*PAGE;
  var end = Math.max(0, shown.length - (page-1)*PAGE);
  for(var j=Math.max(0,start); j<end; j++){
    var ev2=shown[j];
    var cls = String(ev2.t)==='3' ? 'ev3' : (String(ev2.t)==='2' ? 'ev2' : 'ev1');
    h += '<div class="ev-item '+cls+'">'
       + '<div class="ev-head"><span class="ev-y">第 '+ev2.y+' 年</span>'
       + '<span class="ev-tier">'+evTierLabel(parseInt(ev2.t,10))+'</span>'
       + '<span class="ev-name">'+esc(ev2.n)+'</span></div>'
       + (ev2.e?('<div class="ev-eff">'+esc(ev2.e)+'</div>'):'')
       + '</div>';
  }
  h += '</div>';
  if(pages>1){
    h += '<div class="wt-pager">'
       + '<button class="mini ghost" data-act="ev-page" data-p="1"'+(page<=1?' disabled':'')+'>首页</button>'
       + '<button class="mini ghost" data-act="ev-page" data-p="'+(page-1)+'"'+(page<=1?' disabled':'')+'>上一页</button>'
       + '<span class="wt-page">'+page+' / '+pages+'</span>'
       + '<button class="mini ghost" data-act="ev-page" data-p="'+(page+1)+'"'+(page>=pages?' disabled':'')+'>下一页</button>'
       + '<button class="mini ghost" data-act="ev-page" data-p="'+pages+'"'+(page>=pages?' disabled':'')+'>末页</button>'
       + '</div>';
  }
  return h;
}

/* 下一个事件节点的倒计时文案（HUD 用） */
function nextEventHint(){
  var info = nextEventInfo();
  if(!S || S.dead || S.win) return '岁月已终';
  var d10 = info.next10 - info.year;
  var d5 = info.next5 - info.year;
  var d1 = info.next1 - info.year;
  if(d10 <= 1) return '仙界将有大变';
  if(d5 <= 1) return '大事将至';
  if(d1 <= 1) return '岁月将启新章';
  return '岁月流转中';
}
