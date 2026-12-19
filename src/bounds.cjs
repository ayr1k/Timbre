
'use strict';
// Interpolate in display-independent coordinates. The renderer keeps a fixed layout
// behind the transition so intermediate WM_SIZE events never reflow the player.
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
function inside(rect,area){
 const {width:w,height:h,x,y}=area;
 const width=Math.min(w,rect.width),height=Math.min(h,rect.height);
 return {x:Math.max(x,Math.min(rect.x,x+w-width)),y:Math.max(y,Math.min(rect.y,y+h-height)),width,height};
}
function frame(a,b,u){
 const k=u*u*(3-2*u);
 return Object.fromEntries(['x','y','width','height'].map(key=>[key,Math.round(a[key]+(b[key]-a[key])*k)]));
}
function windowModes(screen){
 let original=null,compact=null,serial=Promise.resolve();
 const initial={width:442,height:118};
 // Windows sends an intermediate resize for the normal rectangle. Apply the
 // next bounds inside that notification, before the frame can be painted.
 function duringResize(win,resize,apply){
  let applied=false;
  const handler=()=>{applied=true;apply()};
  win.once('resize',handler);
  try{resize()}finally{win.removeListener('resize',handler)}
  if(!applied)apply();
 }
 async function stateChange(win,event,action){
  const done=new Promise(resolve=>win.once(event,resolve));
  action();await Promise.race([done,wait(600)]);
 }
 async function move(win,small,animate){
  if(!win||win.isDestroyed()||!!original===small)return !!original;
  const area=screen.getDisplayMatching(win.getBounds()).workArea;
  const full=win.isFullScreen(),max=win.isMaximized();
  if(small){
   const expanded=process.platform==='win32'&&max&&!full&&animate?inside(win.getBounds(),area):null;
   original={rect:win.getNormalBounds(),max,full,expanded};
   if(full)await stateChange(win,'leave-full-screen',()=>win.setFullScreen(false));
   try{
    if(win.isMaximized())await stateChange(win,'unmaximize',()=>{
     if(!expanded)return win.unmaximize();
     win.setMinimumSize(expanded.width,expanded.height);
     duringResize(win,()=>win.unmaximize(),()=>win.setBounds(expanded));
    });
   }finally{if(!win.isDestroyed())win.setMinimumSize(354,106)}
  }else{
   compact=win.getBounds();
   win.setMaximumSize(0,0);win.setAlwaysOnTop(false);
  }
  const from=win.getBounds();
  const saved=small?compact:(animate&&original.expanded)||original.rect;
  const dest=inside(saved||{x:area.x+area.width-initial.width-24,y:area.y+area.height-initial.height-28,...initial},
   saved?screen.getDisplayMatching(saved).workArea:area);
  const start=performance.now(),duration=animate&&!win.isMinimized()?265:0;
  let elapsed=0;
  while(elapsed<duration&&!win.isDestroyed()&&!win.isMinimized()){
   win.setBounds(frame(from,dest,elapsed/duration));
   await wait(8);elapsed=performance.now()-start;
  }
  if(win.isDestroyed())return false;
  win.setBounds(dest);
  if(small){
   win.setMaximumSize(660,168);win.setAlwaysOnTop(true,'pop-up-menu');
  }else{
   win.setMinimumSize(820,590);
   if(original.max)await stateChange(win,'maximize',()=>{
    if(!animate||!original.expanded)return win.maximize();
    const restore=inside(original.rect,screen.getDisplayMatching(original.rect).workArea);
    duringResize(win,()=>win.setBounds(restore),()=>win.maximize());
   });
   if(original.full)await stateChange(win,'enter-full-screen',()=>win.setFullScreen(true));
   original=null;
  }
  return small;
 }
 return {
  small:()=>!!original,
  miniSize(){const {width,height}=compact||initial;return {width,height}},
  set(win,small,animate){
   const task=serial.then(()=>move(win,typeof small==='boolean'?small:!original,animate));
   serial=task.catch(()=>{});
   return task;
  },reset(){original=compact=null}
 };
}
module.exports={windowModes,frame,inside};
