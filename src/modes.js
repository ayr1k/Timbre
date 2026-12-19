
let focusFlight=null,focusGoal=false,movingMini=null,miniGoal=false;
function switchFocus(goal){
 if(movingMini||mini)return;
 focusGoal=goal??!(focusFlight?focusGoal:view==='focus');
 if(focusFlight){focusFlight.skipTransition();return}
 if(focusGoal===(view==='focus'))return;
 const enter=focusGoal,root=D.documentElement,change=()=>enter?navigate('focus'):back();
 if(!motionAllowed()||!D.startViewTransition){change();return}
 for(const a of effects)settle(a);
 root.classList.add('focus-flight');root.classList.toggle('returning',!enter);
 const vt=focusFlight=D.startViewTransition(change);
 vt.ready.catch(()=>{});
 vt.finished.catch(warn).finally(()=>{
  if(vt!==focusFlight)return;
  root.classList.remove('focus-flight','returning');focusFlight=null;
  if(focusGoal!==enter)switchFocus(focusGoal);
 });
}
function drawMicro(){
 const r=setRun,t=r?.liveTrack||current;
 const info=r?`<div class="tiny"><strong>${esc(r.announced||r.name)}</strong><span>${esc(r.preview?'衔接试听':r.name)}</span></div>`:t?miniTitle(t):'<strong>Timbre</strong>';
 const controls=r?btn('liveRestart','RotateCcw','从头播放','','',15)+btn('livePause',r.paused?'Play':'Pause',r.paused?'继续':'暂停','microPlay','',16)+btn('liveStop','Square','结束播放','','',14):btn('prev','SkipBack','上一首','skip','',15)+btn('play','Play','播放','microPlay','',16)+btn('next','SkipForward','下一首','skip','',15);
 by('micro').innerHTML=`<div class="microSleeve">${art(t)}</div><div class="mctl">${info}<div class="row">${controls}<span class="${r?'microTime':'elapsed'}">${time(r?Math.max(0,(ctx?.currentTime||0)-(r.zero||0)):audio.currentTime)}</span></div></div><div class="miniTools">${btn('mini','Maximize2','返回主窗口 · Ctrl M','','',16)}${btn('close','X',modeHint[closeBehavior]?closeChoices.find(c=>c[0]===closeBehavior)[1]:'关闭窗口','','',16)}</div>`+
 (r?'<div class="microLive"><i></i></div>':'<input type="range" data-range="smallseek" min="0" max="1000" step="1" id="smallseek" aria-label="播放进度">');
}
function requestMini(want){
 if(!N)return;
 miniGoal=want??!(movingMini?miniGoal:mini);
 if(movingMini)return movingMini;
 if(miniGoal===mini)return;
 movingMini=runMini().catch(warn).finally(()=>{
  movingMini=null;
  if(!mini)by('micro').replaceChildren();
 });
 return movingMini;
}
function visibleSleeve(){
 const el=mini?$('#micro .cover'):setRun?$('#liveSong .cover'):$('#page .artbtn .hero')||$('#dock .dockleft .cover');
 const rect=el?.getBoundingClientRect();
 return rect?.width&&rect.bottom>0&&rect.top<innerHeight?el:null;
}
// Remember the full-size sleeve while the main window is hidden. The mini sleeve
// is measured in its actual flex layout, including the record and window buttons.
let fullSleeve;
function sleeveBox(el,height=innerHeight){
 if(!el)return null;
 const {x,y,width}=el.getBoundingClientRect();
 return width?{x,y,width,height,radius:parseFloat(getComputedStyle(el).borderTopLeftRadius)||0,
  record:S.layout==='vinyl'&&!!el.closest('.jacket-actions')}:null;
}
function miniBox(size){
 const micro=by('micro');
 micro.style.setProperty('--mini-w',size.width+'px');
 micro.style.setProperty('--mini-h',size.height+'px');
 micro.classList.add('measuring');
 try{return sleeveBox($('#micro .cover'),size.height)}
 finally{
  micro.classList.remove('measuring');
  micro.style.removeProperty('--mini-w');micro.style.removeProperty('--mini-h');
 }
}
function flyCover(from,small){
 const large=fullSleeve;
 if(!from||!large||!small||large.height<=small.height)return null;
 const el=D.createElement('div'),artwork=from.cloneNode(true);
 artwork.removeAttribute('id');artwork.loading='eager';
 el.className='flying-art'+(large.record?' flying-record':'');
 el.setAttribute('aria-hidden','true');el.append(artwork);
 // Native window bounds already follow an easing curve. Interpolate from the
 // live viewport height instead of running a second, unsynchronised timer.
 const range=large.height-small.height;
 el.style.setProperty('--travel',`clamp(0px,100vh - ${small.height}px,${range}px)`);
 for(const [prop,key] of [['left','x'],['top','y'],['width','width'],['height','width'],['borderRadius','radius']]){
  el.style[prop]=`calc(${small[key]}px + var(--travel) * ${(large[key]-small[key])/range})`;
 }
 B.append(el);
 let hidden,previous;
 function reveal(){if(hidden){hidden.style.visibility=previous;hidden=null}}
 function conceal(target){
  hidden=target.closest('.jacket-actions,.artbtn')||(large.record&&target.closest('.microSleeve'))||target;
  previous=hidden.style.visibility;hidden.style.visibility='hidden';
 }
 conceal(from);
 return {
  land(target){
   reveal();
   if(!target||!motionAllowed()){el.remove();return}
   const dest=target.getBoundingClientRect(),start=el.getBoundingClientRect();
   conceal(target);
   const dx=dest.x-start.x,dy=dest.y-start.y;
   // Display changes or a track change can alter the destination while hidden.
   if(Math.abs(dx)+Math.abs(dy)+Math.abs(dest.width-start.width)>1){
    const effect=moveIn(el,[{transform:'none'},{transform:`translate(${dx}px,${dy}px) scale(${dest.width/start.width})`}],165);
    effect?.effect.updateTiming({fill:'forwards'});
   }
  },
  end(){reveal();el.remove()}
 };
}
async function runMini(){
 while(miniGoal!==mini){
  const entering=miniGoal,animated=motionAllowed();
  if(focusFlight){focusFlight.skipTransition();await focusFlight.finished.catch(()=>{})}
  closePanel();closeChoice();hideMenu();stopSnippet();
  if(entering){drawMicro();updateStatus();syncTime()}
  if(D.activeElement?.closest('#root,#micro'))D.activeElement.blur();
  const size=entering&&animated?await N.action('miniSize'):null;
  for(const a of effects)settle(a);
  const root=by('root'),micro=by('micro');
  const before=entering?root:micro,after=entering?micro:root;
  const from=visibleSleeve();
  if(entering)fullSleeve=sleeveBox(from);
  const bridge=animated?flyCover(from,entering?miniBox(size):sleeveBox(from)):null;
  const fades=[];
  B.style.setProperty('--base-w',innerWidth+'px');B.style.setProperty('--base-h',innerHeight+'px');
  B.classList.add('mode-shift');
  try{
   if(animated){
    // Hold the last transparent frame until the native resize takes over.
    for(const node of setRun&&entering?[before,by('setbar')]:[before]){
     const fade=moveIn(node,[{opacity:1},{opacity:0}],125);
     if(fade){fade.effect.updateTiming({fill:'forwards'});fades.push(fade)}
    }
    await Promise.race([Promise.all(fades.map(f=>f.finished.catch(()=>{}))),wait(185)]);
   }
   B.classList.add('in-transit');
   mini=await N.action('mini',entering,animated);
   B.classList.toggle('mini',mini);
   if(mini!==entering){miniGoal=mini;return}
   // On Windows the final WM_SIZE can arrive one frame after the IPC reply.
   if(animated&&!D.hidden)await Promise.race([new Promise(resolve=>requestAnimationFrame(resolve)),wait(60)]);
   B.classList.remove('in-transit','mode-shift');
   if(!mini){syncTime();drawWave();if(view==='sets')paintJoin()}
   else if(setRun)drawMicro();
   if(animated){
    bridge?.land(visibleSleeve());
    const show=moveIn(after,[{opacity:0},{opacity:1}],165);
    if(entering)moveIn($('#micro .mctl'),[{opacity:.35,transform:'translateY(3px)'},{opacity:1,transform:'none'}],165);
    else if(setRun)moveIn(by('setbar'),[{opacity:0},{opacity:1}],165);
    await Promise.race([show?.finished.catch(()=>{}),wait(225)]);
   }
  }finally{
   for(const fade of fades)fade.cancel();
   bridge?.end();
   B.classList.remove('in-transit','mode-shift');
   B.style.removeProperty('--base-w');B.style.removeProperty('--base-h');
  }
 }
}
