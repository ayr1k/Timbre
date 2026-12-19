
const windowsShell=N?.platform==='win32'&&!!N.closeMode;
const closeChoices=[['tray','收至系统托盘'],['minimize','最小化到任务栏'],['quit','退出应用']];
const modeHint={
 tray:'关闭后继续播放。单击托盘图标恢复，右键菜单可退出。',
 minimize:'窗口保留在任务栏，播放不受影响。',
 quit:'关闭窗口时停止播放并退出 Timbre。'
};
let closeBehavior='tray',lastDesktopState='';
function updateCloseLabel(){
 const btn=$('.win [data-a="close"]');
 if(btn&&windowsShell){
  btn.title=closeChoices.find(([k])=>k===closeBehavior)?.[1]||'关闭窗口';
  btn.setAttribute('aria-label',btn.title);
 }
 if(by('closeBehavior')){
  syncChoice('closeBehavior');
  by('closeHint').textContent=modeHint[closeBehavior];
 }
}
async function changeCloseMode(value){
 const trigger=by('closeBehavior');
 if(trigger)trigger.disabled=true;
 try{
  const mode=await N.closeMode(value);
  if(!modeHint[mode])throw Error('Unknown close mode');
  closeBehavior=mode;updateCloseLabel();
 }catch(e){log('关闭窗口 · '+e.message);notify('未能保存关闭方式，请稍后重试。')}
 finally{if(trigger)trigger.disabled=false}
}
function reportPlayback(){
 if(phone){reportMobile();return}
 if(!windowsShell)return;
 const live=!!setRun,normal=!fitting&&!snippet&&!live;
 const title=live?setRun.announced||setRun.name:snippet?get(snippet.id)?.title:fitting?'耳机适配':current?current.title+' · '+label(current):'';
 const state={title,live,playing:live?!setRun.paused&&!setRun.loading:normal&&!audio.paused,canPlay:live?!setRun.loading:normal&&!!current,canSkip:normal&&!!current&&S.queue.length>1};
 const key=JSON.stringify(state);if(lastDesktopState===key)return;
 lastDesktopState=key;N.nowPlaying(state).catch(()=>{lastDesktopState=''});
}
function storePosition(){
 if(alignment)persistAlignment();
 if(current&&audio.readyState&&!startAt)S.pos=audio.ended?0:audio.currentTime;
 saveNow();
}
function attachDesktop(){
 if(!windowsShell)return;
 changeCloseMode();
 N.onDesktop(async cmd=>{
  switch(cmd){
   case 'shelve':
    hideMenu();closeChoice();
    if(fitting||room.open)pause();
    stopSnippet();storePosition();break;
   case 'toggle':if(!guide&&!snippet&&!fitting)toggle();break;
   case 'prev':case 'next':if(!guide&&!fitting&&!snippet&&!setRun)advance(cmd==='next'?1:-1);break;
   case 'stopSet':stopSet();break;
   case 'settings':
    if(guide||by('dialog').open||room.open||fitting)break;
    if(mini||movingMini)await requestMini(false);
    showPanel('settings');break;
  }
 });
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const motionAllowed=()=>!S.reduceMotion&&!reduced.matches&&!D.hidden;
const effects=new Set();
function applyMotion(){
 B.classList.toggle('quiet-motion',!!S.reduceMotion);
 if(!motionAllowed())for(const effect of effects)settle(effect);
}
reduced.addEventListener?.('change',applyMotion);
function moveIn(element,frames,ms=175,onFinish){
 if(!element||!motionAllowed()||!element.animate){onFinish?.();return}
 const effect=element.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.78,.24,1)'});
 effects.add(effect);
 effect.onfinish=()=>{effects.delete(effect);onFinish?.()};
 effect.oncancel=()=>effects.delete(effect);
 return effect;
}
let pageMotion,sheetMotion,dimMotion;
function settle(effect){if(effect?.playState==='running')effect.finish()}
function settleAnchors(){settle(sheetMotion);settle(pageMotion)}
function changePage(){
 pageMotion?.cancel();
 pageMotion=moveIn(by('page'),[{opacity:.58,transform:'translateY(5px)'},{opacity:1,transform:'none'}],185);
}
function sheetFrame(el){
 const s=getComputedStyle(el);
 return {opacity:Number(s.opacity),transform:s.transform};
}
function showSheet(old,type){
 const panel=by('panel'),shade=by('shade');
 const opening=!old||panel.inert;
 const partial=panel.inert&&!panel.hidden;
 const dim=partial?sheetFrame(shade).opacity:0,from=partial?sheetFrame(panel):null;
 sheetMotion?.cancel();dimMotion?.cancel();
 panel.inert=shade.inert=false;
 shade.hidden=panel.hidden=false;
 if(opening){
  dimMotion=moveIn(shade,[{opacity:dim},{opacity:1}],155);
  sheetMotion=moveIn(panel,[from||{opacity:.36,transform:phone?'translateY(38px)':'translateX(32px)'}, {opacity:1,transform:'none'}],205);
 }else if(old!==type){
  sheetMotion=moveIn($('.panelcontent'),[{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],155);
 }else if(type==='fit'){
  sheetMotion=moveIn($('.fitcopy'),[{opacity:.46,transform:'translateX(7px)'},{opacity:1,transform:'none'}],155);
 }
}
function hideSheet(){
 const panel=by('panel'),shade=by('shade');
 if(panel.hidden||panel.inert)return;
 const dim=sheetFrame(shade).opacity,from=sheetFrame(panel);
 const remove=()=>{
  if(openPanel)return;
  panel.hidden=shade.hidden=true;panel.inert=shade.inert=false;panel.replaceChildren();
 };
 sheetMotion?.cancel();dimMotion?.cancel();
 panel.inert=shade.inert=true;
 // The inert CSS owns the last frame, even when the shorter fade has finished.
 dimMotion=moveIn(shade,[{opacity:dim},{opacity:0}],115);
 sheetMotion=moveIn(panel,[from,{opacity:0,transform:phone?'translateY(30px)':'translateX(24px)'}],125,remove);
}
function changeSong(before){
 if(!before||!motionAllowed())return;
 const after=$('#page .artbtn .hero');
 if(after&&before.src!==after.src){
  const ghost=before.cloneNode(true);
  ghost.classList.add('prev-cover');ghost.setAttribute('aria-hidden','true');
  after.after(ghost);
  const fade=moveIn(ghost,[{opacity:1},{opacity:0}],320,()=>ghost.remove());
  if(fade)fade.addEventListener('cancel',()=>ghost.remove());
 }
 moveIn($('.liner .songhead')||$('.focusview h1'),[{opacity:.4,transform:'translateY(5px)'},{opacity:1,transform:'none'}],195);
}
D.addEventListener('visibilitychange',()=>{
 if(D.hidden){applyMotion();return}
 drawWave();syncTime();if(view==='sets')paintJoin();
});
