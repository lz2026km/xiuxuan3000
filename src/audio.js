/* ================================================================
   修仙模拟器 · v1.5.2 音效系统骨架（Web Audio 合成，零远程依赖）
   ------------------------------------------------------------
   无音源文件：全部音效用 OscillatorNode/GainNode 现场合成，
   单文件零依赖原则不被破坏。偏好持久化进存档：
     S.soundMuted  总静音
     S.soundVol    音量 0-1（默认 0.6）
   首次用户手势后惰性创建 AudioContext（浏览器自动播放策略）。
   ================================================================ */
var AUDIO={ctx:null, master:null};
function audioInit(){
  if(AUDIO.ctx) return;
  try{
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    AUDIO.ctx=new AC();
    AUDIO.master=AUDIO.ctx.createGain();
    AUDIO.master.gain.value=0.6;
    AUDIO.master.connect(AUDIO.ctx.destination);
  }catch(e){ AUDIO.ctx=null; }
}
function soundEnabled(){
  return S && !S.soundMuted && (S.soundVol===undefined || S.soundVol>0);
}
function soundVol(){
  return S ? clamp(safe(S.soundVol,0.6),0,1) : 0.6;
}
/* 单音：freq 起始频率、dur 秒、type 波形、gain 峰值、slide 结束频率（可选） */
function tone(freq,dur,type,gain,slide,delay){
  if(!AUDIO.ctx||!AUDIO.master) return;
  try{
    var t0=AUDIO.ctx.currentTime+(delay||0);
    var o=AUDIO.ctx.createOscillator(), g=AUDIO.ctx.createGain();
    o.type=type||'sine';
    o.frequency.setValueAtTime(freq,t0);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,slide),t0+dur);
    g.gain.setValueAtTime(0.0001,t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001,gain||0.2),t0+0.012);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g); g.connect(AUDIO.master);
    o.start(t0); o.stop(t0+dur+0.05);
  }catch(e){}
}
/* 具名音效（name → 一组 tone） */
function sfxPlay(name){
  if(!soundEnabled()) return;
  audioInit();
  if(!AUDIO.ctx) return;
  if(AUDIO.ctx.state==='suspended'){ try{ AUDIO.ctx.resume(); }catch(e){} }
  var v=soundVol();
  switch(name){
    case 'click': tone(620,0.05,'sine',0.10*v); break;
    case 'use':   tone(520,0.08,'triangle',0.10*v,700); break;
    case 'buy':   tone(760,0.07,'sine',0.12*v); tone(1010,0.09,'sine',0.10*v,0,0.07); break;
    case 'break': /* 突破钟声：双泛音长衰减 */
      tone(523,1.1,'sine',0.22*v); tone(659,1.0,'sine',0.16*v,0,0.05); tone(784,0.8,'sine',0.10*v,0,0.10); break;
    case 'fail':  tone(200,0.25,'sawtooth',0.10*v,120); break;
    case 'achv':  /* 成就琶音 */
      tone(523,0.10,'sine',0.14*v); tone(659,0.10,'sine',0.14*v,0,0.09); tone(784,0.10,'sine',0.14*v,0,0.18); tone(1047,0.22,'sine',0.16*v,0,0.27); break;
    case 'rare':  /* 神话机缘：上滑 */
      tone(440,0.30,'triangle',0.16*v,880); tone(660,0.25,'sine',0.12*v,1320,0.10); break;
    case 'death': tone(150,0.5,'sawtooth',0.14*v,70); tone(100,0.6,'sine',0.10*v,50,0.15); break;
    case 'win':   /* 飞升上行 */
      tone(392,0.14,'sine',0.14*v); tone(523,0.14,'sine',0.14*v,0,0.13); tone(659,0.14,'sine',0.14*v,0,0.26); tone(784,0.14,'sine',0.14*v,0,0.39); tone(1047,0.5,'sine',0.18*v,0,0.52); break;
    case 'quest': tone(587,0.09,'sine',0.10*v); tone(880,0.10,'sine',0.10*v,0,0.08); break;
  }
}
/* 试听（音效设置用） */
function sfxPreview(name){ sfxPlay(name); }
/* 首次手势惰性初始化 */
if(typeof document!=='undefined' && document.addEventListener){
  document.addEventListener('pointerdown',function(){ audioInit(); },{once:false});
}
