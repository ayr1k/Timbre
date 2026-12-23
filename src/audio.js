
const frequencies=[31,62,125,250,500,1000,2000,4000,8000,16000];
const builtins=[['平直',0,0,0,0,0,0,0,0,0,0],['低频延伸',3.5,2.8,1.3,0,-.8,-.6,0,0,.5,0],['人声轮廓',-2,-1.5,-1,-.5,.8,1.6,2,1,-.7,-1],['夜听',1.8,1,.2,0,0,.5,0,-.8,-1.5,-2],['高频柔化',0,0,0,0,0,0,-.5,-1.5,-3,-2.5]];
const channels={stereo:'立体声',mono:'单声道',side:'侧声道 S',left:'只听左声道',right:'只听右声道',swap:'交换左右'};
const sourceModes={stereo:[1,0,0,1],mono:[.5,.5,.5,.5],side:[.5,-.5,.5,-.5],left:[1,0,1,0],right:[0,1,0,1],swap:[0,1,1,0]};
let mobileLoading=null,mobileReader=null;
let inFlight='',waveWork=Promise.resolve(),startAt=0,playAttempt=0,failCount=0,trackStart=0,tracked=false;
function createContext(){
 if(ctx)return;
 ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'playback'});
 let source=ctx.createMediaElementSource(audio),input=ctx.createGain(),split=ctx.createChannelSplitter(2),merger=ctx.createChannelMerger(2),matrix=[],eq=[],pre=ctx.createGain(),volume=ctx.createGain();
 input.channelCountMode='explicit';input.channelCount=2;source.connect(input);input.connect(split);
 for(let i=0;i<4;i++){let g=ctx.createGain();matrix.push(g);split.connect(g,i%2);g.connect(merger,0,i>>1)}
 let last=merger.connect(pre);
 for(let [i,f] of frequencies.entries()){
  let filter=ctx.createBiquadFilter();filter.type=i===0?'lowshelf':i===9?'highshelf':'peaking';
  filter.frequency.value=Math.min(f,ctx.sampleRate*.45);filter.Q.value=1.32;eq.push(filter);last=last.connect(filter);
 }
 let analyzer=ctx.createAnalyser(),sp=ctx.createChannelSplitter(2),L=ctx.createAnalyser(),R=ctx.createAnalyser();
 L.fftSize=R.fftSize=2048;last.connect(sp);sp.connect(L,0);sp.connect(R,1);
 last.connect(analyzer);last.connect(volume);volume.connect(ctx.destination);
 graph={source,input,split,matrix,eq,pre,volume,analyzer,L,R,left:new Float32Array(2048),right:new Float32Array(2048),headroom:0};
 log(`音频引擎 ${ctx.sampleRate} Hz · 输出延迟 ${Math.round((ctx.outputLatency||0)*1000)} ms`);applySound(true);outputReady=restoreOutput().then(routeLater);
}
function trackGain(){
 if(setRun||snippet||fitting?.step>=0)return 0;
 let delta=S.loud&&Number.isFinite(current?.gain)?clip(current.gain,-18,6):0;
 if(ref.matched&&[ref.a,ref.b].includes(nowId())){
  let a=get(ref.a)?.rms,b=get(ref.b)?.rms;
  if(Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(current?.rms))delta=clip(Math.min(a,b)-current.rms,-18,0);
 }
 return delta;
}
function applySound(immediate=false){
 audio.playbackRate=S.speed;audio.preservesPitch=!S.pitch;
 if(!graph){audio.volume=S.volume;return}
 audio.volume=1;
 const ramp=(param,value)=>{if(immediate)param.value=value;else param.setTargetAtTime(value,ctx.currentTime,.014)};
 let {matrix,eq,pre,volume,analyzer}=graph;
 const fit=fitting&&fitting.step>=0?fittedSound(fitting):null;
 const sound=fit?(fitting.raw?fitDefault():fit):S;
 const p=sound.balance/100;
 matrix.forEach((g,i)=>ramp(g.gain,sourceModes[fit?'stereo':S.mode][i]*(i<2?1-Math.max(0,p):1+Math.min(0,p))));
 eq.forEach((f,i)=>ramp(f.gain,sound.eqOn?sound.eq[i]:0));
 let headroom=fit?-4.5:S.eqOn?S.pre-(S.limit?Math.max(0,...S.eq):0):0;
 graph.headroom=headroom+trackGain();
 ramp(pre.gain,amp(graph.headroom));ramp(volume.gain,S.volume**1.65);
 analyzer.smoothingTimeConstant=S.smooth;
 if(analyzer.fftSize!==S.fft){analyzer.fftSize=S.fft;graph.freq=new Float32Array(analyzer.frequencyBinCount)}
 if(!graph.freq)graph.freq=new Float32Array(analyzer.frequencyBinCount);
 analyzer.minDecibels=-100;analyzer.maxDecibels=0;
 if(by('preStatus'))by('preStatus').textContent=fmtDb(graph.headroom);
}
async function devices(){
 if(!navigator.mediaDevices?.enumerateDevices||!ctx?.setSinkId)return;
 try{
  let list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.deviceId&&d.deviceId!=='default');
  outputs=[['','系统默认输出'],...list.map((d,i)=>[d.deviceId,d.label||'音频设备 '+(i+1)])];
  if(ctx.sinkId&&!outputs.some(([id])=>id===ctx.sinkId))outputs.push([ctx.sinkId,'当前输出设备']);
  syncChoice('device');
 }catch(e){log(String(e))}
}
function setVolume(v){
 S.volume=clip(v,0,1);if(S.volume)S.lastVol=S.volume;
 applySound();updateVolume();save();
}
function updateVolume(){
 if(by('volumeVal'))by('volumeVal').textContent=Math.round(S.volume*100)+'%';
 for(let x of $$('.vol')){x.value=Math.round(S.volume*100);x.title='音量 '+x.value+'%';fill(x)}
 for(let x of $$('[data-a="mute"]'))x.innerHTML=icon(!S.volume?'VolumeX':S.volume<.45?'Volume1':'Volume2',19);
}
function setRate(v){
 S.speed=clip(Math.round(v*100)/100,.5,2);applySound();save();
 if(by('rate'))by('rate').textContent=S.speed.toFixed(2)+'×';
}
function jump(t){
 stopSnippet();if(setRun)stopSet();
 if(!current||!isFinite(t))return;
 t=clip(t,0,duration()||0);
 if(loop.b!==null&&(t<loop.a||t>=loop.b))loop={a:null,b:null};
 if(audio.readyState)audio.currentTime=t;else startAt=t;
 S.pos=t;save();syncTime();drawWave();updateLoop();
}
function markLoop(which){
 let t=audio.currentTime;
 if(which==='a'){loop={a:t,b:null};notify('起点 A  ·  '+time(t,true))}
 else if(which==='b'){
  if(loop.a===null||t<=loop.a+.12)return notify('请先标记 A，再选更晚的 B 点');
  loop.b=t;audio.currentTime=loop.a;notify('循环 '+time(loop.b-loop.a,true));
 }else{loop={a:null,b:null};notify('片段循环已关闭')}
 updateLoop();drawWave();
}
function updateLoop(){
 let b=$('[data-a="loop"]');
 if(b){b.classList.toggle('on',loop.a!==null);b.innerHTML=loop.a===null?icon('Repeat2',19):loop.b===null?'A ·':'A B';b.title=loop.a===null?'设定循环起点 [':loop.b===null?'设定循环终点 ]':'关闭片段循环'}
 if(by('loopInfo'))by('loopInfo').textContent=loop.a===null?'按 [ 设起点，] 设终点':`A ${time(loop.a,true)}   /   B ${loop.b===null?'…':time(loop.b,true)}`;
}
function newMark(title){
 let t=loop.b!==null?loop.a:audio.currentTime;
 let arr=S.marks[nowId()]??=[];
 arr.push({id:uid(),t,end:loop.b,name:title?.trim()||'片段 '+(arr.length+1)});
 arr.sort((a,b)=>a.t-b.t);save();notify('已收藏 · '+time(t,true));render();drawWave();
}
async function play(){
 if(setRun)return setPause(false);
 if(fitting)return gearAction('fitToggle');stopSnippet();
 if(!current)return choose();
 if(phone&&(mobileCycle.finishing||audio.ended||audio.error||loadMode==='failed'))return select(nowId(),true,0);
 if(audio.error&&loadMode==='failed')return select(nowId(),true,0);
 if(audio.ended)jump(0);
 requested=true;
 if(phone){
  mobileCycle.starting=audio.paused;
  reportMobile();
 }
 let token=++playAttempt;
 try{
  createContext();if(ctx.state!=='running')await ctx.resume();await outputReady;if(mobileLoading)await mobileLoading;
  if(token!==playAttempt||!requested||loadMode==='converting'||loadMode==='failed')return;
  await audio.play();
 }catch(e){
  if(token!==playAttempt)return;
  if(phone){
   if(audio.error||e.name==='NotSupportedError')return mobilePlaybackError('播放请求 · '+(audio.error?.code||e.name));
   mobileCycle.starting=false;requested=false;updateStatus();
   if(e.name!=='AbortError')warn(e);
  }else if(e.name!=='AbortError'&&e.name!=='NotSupportedError'){requested=false;warn(e)}
 }
}
function pause(){if(setRun){setPause(true);return}stopSnippet();if(fitting){hushFit();if(by('fitToggle'))by('fitToggle').innerHTML=icon('Play',20,'solid')}requested=false;playAttempt++;if(phone)mobileCycle.starting=false;audio.pause();updateStatus()}
function toggle(){if(setRun)return setPause(!setRun.paused);if(fitting)return gearAction('fitToggle');if(snippet)return stopSnippet();if(!current)return choose();if(!audio.paused||requested)pause();else play()}
function mix(ids){let a=ids.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function advance(direction,automatic=false,skipFailed=false){
 if(setRun&&automatic)return;
 if(setRun)stopSet();
 if(!current||!S.queue.length)return;
 if(automatic&&sleepAfter){sleepAfter=false;pause();jump(0);notify('已在曲末停止');return}
 if(automatic&&S.repeat===2){
  // A finished Android decoder may reject seeking. Reload the same local
  // blob to reset its decoder without fetching another copy of the file.
  if(phone)select(nowId(),true);
  else{jump(0);play()}
  return;
 }
 let id=nowId(),arr=skipFailed?S.queue.filter(i=>i===id||!mobileFaults.has(i)):S.queue,index=arr.indexOf(id),dest;
 if(direction<0&&audio.currentTime>3&&!S.shuffle){jump(0);return}
 if(S.shuffle&&arr.length>1){
  if(direction<0){dest=switches.pop();if(dest)randomPool.unshift(id);else{jump(0);return}}
  else{
   randomPool=randomPool.filter(i=>arr.includes(i)&&i!==id);
   if(!randomPool.length){
    if(automatic&&S.repeat===0&&switches.length>=S.queue.length-1){pause();switches=[];return}
    randomPool=mix(arr.filter(i=>i!==id));
   }
   dest=randomPool.shift();
  }
 }else{
  if(automatic&&index===arr.length-1&&S.repeat===0){pause();S.pos=0;save();return}
  dest=arr[(index+direction+arr.length)%arr.length];
 }
 if(!dest||!get(dest))return;
 if(direction>0)switches=[...switches.slice(-199),id];
 select(dest,true,0,skipFailed);
}
function playGroup(ids,id,shuffle=false){
 let queue=valid(ids);if(!queue.length)return;
 S.queue=queue;randomPool=[];switches=[];
 if(shuffle){S.shuffle=true;id=mix(queue)[0]}
 select(id||queue[0],true);
}
function select(id,auto=false,pos=0,skipFailed=false){
 if(by('syncroom')?.open&&alignment?.id!==id)closeAlignment();
 if(fitting)closePanel();stopSnippet();if(setRun)stopSet();
 let t=get(id);if(!t)return;
 const previous=view==='now'||view==='focus'?$('#page .artbtn .hero'):null;
 let token=++loaded;playAttempt++;requested=auto;audio.pause();
 if(phone){
  const previousTrack=current;
  beginMobileTrack(skipFailed);
  mobileReader?.abort();mobileReader=null;mobileLoading=null;
  if(previousTrack?.converted&&(previousTrack!==t||loadMode==='failed')){
   audio.removeAttribute('src');audio.load();
   URL.revokeObjectURL(previousTrack.converted);delete previousTrack.converted;
  }
 }
 loadMode=t.converted?'PCM':'direct';tracked=false;trackStart=0;
 current=t;S.now=id;S.pos=startAt=Math.max(0,pos||0);if(!S.queue.includes(id))S.queue.push(id);
 loop={a:null,b:null};wave=null;lines=parseLyrics(t.lyrics);activeLine=-1;
 const attach=url=>{audio.src=url;audio.load();audio.playbackRate=S.speed};
 if(phone){
  if(!t.converted){
   loadMode='loading';
   mobileReader=new AbortController();
   mobileLoading=localMediaURL(t,mobileReader.signal).then(url=>{
    if(token!==loaded){URL.revokeObjectURL(url);return}
    loadMode='local';t.converted=url;attach(url);
    loadWave(t,token);
   }).catch(e=>{if(token===loaded){log(e.message);mobilePlaybackError('读取失败')}})
    .finally(()=>{if(token===loaded){mobileLoading=null;mobileReader=null}});
  }else{mobileCycle.reused=true;loadMode='local';attach(t.converted)}
 }else attach(t.converted||t.url);
 D.title=t.title+'  ·  '+label(t)+'  —  Timbre';
 refreshSessionArt();
 theme();applySound();save();render();changeSong(previous);log('载入 '+t.name+' · '+fullInfo(t));
 if(!mobileLoading)loadWave(t,token);if(auto)play();
}
function updateStatus(){
 reportPlayback();
 let on=phone&&requested&&mobileCycle.starting||!audio.paused&&!audio.ended&&(!phone||!audio.error);
 B.classList.toggle('playing',on);
 for(let el of $$('[data-a="play"]')){
  el.innerHTML=icon(on?'Pause':'Play',el.classList.contains('major')?24:el.classList.contains('microPlay')?16:18,'solid');el.title=on?'暂停 · 空格':'播放 · 空格';el.setAttribute('aria-label',el.title);
 }
 if(by('status'))by('status').textContent=phone&&requested&&mobileCycle.starting?'正在载入':loadMode==='converting'?'正在解码':loadMode==='failed'?'无法播放':on?'正在播放':audio.currentTime>0?'已暂停':'就绪';
 if('mediaSession' in navigator&&!setRun)navigator.mediaSession.playbackState=on?'playing':'paused';
}
function loopTick(){
 if(loop.b!==null&&!audio.paused&&audio.currentTime>=loop.b)audio.currentTime=loop.a;
}
function setSleep(mins){
 clearTimeout(deadline);sleepAfter=mins===-1;sleepUntil=mins>0?Date.now()+mins*60000:0;
 if(sleepUntil)deadline=setTimeout(()=>{sleepUntil=0;pause();notify('定时停止');render()},mins*60000);
 notify(sleepAfter?'本曲结束后停止':mins?`${mins} 分钟后停止`:'定时已关闭');render();
}
function hookAudio(){
 audio.addEventListener('loadedmetadata',()=>{
  if(!current)return;
  if(isFinite(audio.duration)&&audio.duration>0)current.dur=audio.duration;
  if(startAt>0)audio.currentTime=Math.min(startAt,Math.max(0,duration()-.15));
  startAt=0;syncTime();drawWave();
 });
 audio.addEventListener('play',()=>{updateStatus();wasTime=performance.now()});
 audio.addEventListener('playing',()=>{
  if(!current)return;
  if(phone){
   if(!requested||audio.paused||audio.error||loadMode!=='local')return;
   mobileCycle.played=true;mobileCycle.starting=false;
  }
  failCount=0;updateStatus();log('播放 '+current.title+' · '+loadMode);
  if(!tracked){S.recent=[nowId(),...S.recent.filter(i=>i!==nowId())].slice(0,300);save()}
 });
 if(phone)audio.addEventListener('seeking',()=>{mobileCycle.position=0});
 audio.addEventListener('pause',()=>{
  if(phone){
   if(!audio.paused)return;
   if(audio.ended&&requested&&!audio.error){finishTrack();return}
   if(!mobileCycle.starting&&!audio.error){
    // Some hosts queue pause immediately before the terminal event.
    // Give that event a turn; explicit pause() already cleared requested.
    if(mobileAtEnd()){
     const cycle=mobileCycle;
     setTimeout(()=>{
      if(cycle!==mobileCycle||!requested||!audio.paused||audio.error)return;
      if(audio.ended)finishTrack();else{requested=false;updateStatus()}
     },250);
     return;
    }
    requested=false;
   }
  }
  updateStatus();if(current&&audio.readyState&&!audio.ended&&!startAt){S.pos=audio.currentTime;save()}
 });
 audio.addEventListener('ended',()=>{if(!phone||audio.ended)finishTrack()});
 audio.addEventListener('timeupdate',()=>{
  if(!current)return;
  if(phone&&mobileCycle.played&&!audio.seeking&&!audio.error&&audio.currentTime>0)mobileCycle.position=audio.currentTime;
  loopTick();syncTime();drawWave();
  if(!audio.paused){
   let n=performance.now();trackStart+=Math.min(1000,n-wasTime);wasTime=n;
   if(!tracked&&trackStart>=Math.min(10000,duration()*500)){
    tracked=true;S.counts[nowId()]=(S.counts[nowId()]||0)+1;save();
   }
  }
 });
 audio.addEventListener('error',async()=>{
  let t=current,token=loaded;if(!t||!audio.error)return;
  log('解码 '+audio.error.message);
  if(phone){
   if(loadMode==='local')mobilePlaybackError('解码器 · '+audio.error.code);
   return;
  }
  if(N&&!phone&&loadMode==='direct'&&!t.converted){
   loadMode='converting';updateStatus();
   try{
    let url=await N.convert(t.id);
    if(token!==loaded)return;
    t.converted=url;
    loadMode='PCM';audio.src=url;audio.load();applySound();updateStatus();loadWave(t,token);if(requested)play();return;
   }catch(e){if(token!==loaded)return;log(e.message)}
  }
  let skip=requested;requested=false;loadMode='failed';updateStatus();
  notify('无法解码 '+t.name+' · 请检查文件或 FFmpeg',4000);
  if(skip&&S.repeat!==2&&++failCount<S.queue.length)setTimeout(()=>{if(token===loaded&&loadMode==='failed')advance(1,true)},1600);
 });
 if('mediaSession' in navigator)for(let [k,fn] of Object.entries({play,pause,previoustrack:()=>advance(-1),nexttrack:()=>advance(1),seekbackward:e=>jump(audio.currentTime-(e.seekOffset||5)),seekforward:e=>jump(audio.currentTime+(e.seekOffset||5)),seekto:e=>jump(e.seekTime),stop:()=>{pause();jump(0)}}))try{navigator.mediaSession.setActionHandler(k,e=>{
  if(setRun||fitting||snippet){
   if(k==='stop'){if(setRun)stopSet();else if(snippet)stopSnippet();else pause();return}
   if(k!=='play'&&k!=='pause')return;
   if(fitting&&k==='play'&&fitting.source)return;
  }
  return fn(e);
 })}catch{}
 setInterval(()=>{if(current&&!audio.paused){S.pos=audio.currentTime;save()}},4000);
 setInterval(loopTick,30);
}
function compareSwitch(){
 if(!get(ref.a)||!get(ref.b))return showPanel('compare');
 const a=ref.a===nowId(),next=a?ref.b:ref.a,delta=audio.currentTime-(a?ref.startA:ref.startB);
 let target=clip((a?ref.startB:ref.startA)+delta,0,Math.max(0,(get(next).dur||36000)-.15));
 if(![ref.a,ref.b].includes(nowId()))target=ref.startA;
 select(next,!audio.paused||requested,target);
}
