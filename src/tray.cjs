
'use strict';

// Keep all close routes (title bar, Alt+F4 and Windows session end) in one place.
function windowsController({app,Tray,Menu,nativeImage,icon,readMode,writeMode}){
 let window=null,tray=null,leaving=false,mode='tray',lastMenu='';
 const validMode=value=>['tray','minimize','quit'].includes(value);
 const alive=()=>window&&!window.isDestroyed();
 const deliver=command=>{
  if(alive()&&!window.webContents.isDestroyed())window.webContents.send('desktop-command',command);
 };
 function show(){
  if(!alive()||leaving)return;
  if(window.isMinimized())window.restore();
  if(!window.isVisible())window.show();
  window.focus();
 }
 function quit(){
  if(leaving)return;
  leaving=true;
  app.quit();
 }
 function dispose(){
  if(tray&&!tray.isDestroyed())tray.destroy();
  tray=null;lastMenu='';
 }
 function update(info={}){
  if(!tray||tray.isDestroyed()||leaving)return;
  const text=String(info?.title||'').replace(/[\r\n\t]/g,' ').slice(0,106);
  const {playing,canPlay,canSkip,live}=info||{};
  const key=JSON.stringify([text,!!playing,!!canPlay,!!canSkip,!!live]);
  if(key===lastMenu)return;
  const rows=[
   {label:'显示 Timbre',click:show},
   {type:'separator'},
   ...(text?[{label:(text.length>46?text.slice(0,45)+'…':text).replace(/&/g,'&&'),enabled:false}]:[]),
   {label:playing?'暂停':'播放',enabled:!!canPlay,click:()=>deliver('toggle')},
   ...(live?[{label:'停止现场歌单',click:()=>deliver('stopSet')}]:[
    {label:'上一首',enabled:!!canSkip,click:()=>deliver('prev')},
    {label:'下一首',enabled:!!canSkip,click:()=>deliver('next')}
   ]),
   {type:'separator'},
   {label:'设置',click:()=>{show();deliver('settings')}},
   {label:'退出 Timbre',click:quit}
  ];
  tray.setToolTip(text?'Timbre · '+text:'Timbre');
  tray.setContextMenu(Menu.buildFromTemplate(rows));
  lastMenu=key;
 }
 function ensure(){
  if(tray&&!tray.isDestroyed())return true;
  try{
   const image=nativeImage.createFromPath(icon);
   if(image.isEmpty())return false;
   tray=new Tray(image.resize({width:32,height:32,quality:'best'}));
   tray.on('click',show);
   tray.on('double-click',show);
   update();
   return true;
  }catch(e){
   console.warn('Timbre tray:',e.message);dispose();return false;
  }
 }
 function setMode(next){
  if(next===undefined)return mode;
  if(!validMode(next)||!writeMode(next))return null;
  mode=next;return mode;
 }
 function attach(win){
  window=win;
  const saved=readMode();
  mode=validMode(saved)?saved:'tray';
  ensure();
  win.on('session-end',()=>{leaving=true});
  win.on('close',event=>{
   if(leaving||mode==='quit'||win.webContents.isCrashed())return;
   event.preventDefault();
   deliver('shelve');
   if(mode==='tray'&&ensure()){
    win.hide();
   }else{
    win.minimize();
    if(mode==='tray')win.webContents.send('warning','系统托盘暂时不可用，已最小化到任务栏。');
   }
  });
  win.once('closed',()=>{window=null;dispose()});
 }
 app.on('before-quit',()=>{leaving=true});
 app.on('will-quit',dispose);
 return {attach,update,show,quit,setMode};
}
module.exports={windowsController};
