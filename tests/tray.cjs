
'use strict';
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {windowsController}=require('../src/tray.cjs');
function start(saved,options={}){
 const messages=[],app=new EventEmitter(),win=new EventEmitter();
 let minimized=false,visible=true,tray,quits=0,focus=0,destroyed=false;
 class Tray extends EventEmitter{
  constructor(){super();tray=this}
  setContextMenu(items){this.items=items}
  setToolTip(title){this.title=title}
  isDestroyed(){return !!this.dead}
  destroy(){this.dead=true}
 }
 Object.assign(win,{
  isMinimized:()=>minimized,isVisible:()=>visible,isDestroyed:()=>destroyed,
  minimize(){minimized=true},restore(){minimized=false},hide(){visible=false},show(){visible=true},focus(){focus++},
  webContents:{isCrashed:()=>!!options.crashed,isDestroyed:()=>destroyed,send:(...m)=>messages.push(m)}
 });
 const close=()=>{
  let blocked=false;
  win.emit('close',{preventDefault(){blocked=true}});
  if(!blocked){destroyed=true;win.emit('closed')}
  return blocked;
 };
 app.quit=()=>{quits++;app.emit('before-quit');if(!close())app.emit('will-quit')};
 const controller=windowsController({
  app,Tray,Menu:{buildFromTemplate:list=>list},icon:'icon.png',
  nativeImage:{createFromPath:()=>({isEmpty:()=>!!options.noIcon,resize:()=>({})})},
  readMode:()=>saved,writeMode:value=>{if(options.readOnly)return false;saved=value;return true}
 });
 controller.attach(win);
 return {app,win,controller,messages,close,tray,get:()=>({saved,quits,focus}),select:name=>tray.items.find(entry=>entry.label===name).click()};
}
let t=start();
assert.equal(t.controller.setMode(),'tray');
assert.ok(t.close());assert.ok(!t.win.isVisible());assert.ok(!t.win.isDestroyed());
t.tray.emit('click');assert.ok(t.win.isVisible());assert.equal(t.get().focus,1);
t.controller.update({title:'R&B',playing:true,canPlay:true,canSkip:true});
assert.ok(t.tray.items.some(row=>row.label==='R&&B'));
t.select('暂停');t.select('上一首');t.select('下一首');t.select('设置');
assert.deepEqual(t.messages.map(m=>m[1]),['shelve','toggle','prev','next','settings']);
t.controller.update({title:'Live',live:true});t.select('停止现场歌单');
assert.ok(!t.tray.items.some(row=>row.label==='下一首'));
assert.equal(t.messages.at(-1)[1],'stopSet');
t.close();t.select('退出 Timbre');t.controller.quit();
assert.equal(t.get().quits,1);assert.ok(t.win.isDestroyed());assert.ok(t.tray.dead);
t=start('invalid');
assert.equal(t.controller.setMode(),'tray');
assert.equal(t.controller.setMode('bad'),null);
assert.equal(t.controller.setMode('minimize'),'minimize');
assert.equal(t.get().saved,'minimize');assert.ok(t.close());assert.ok(t.win.isMinimized());
t.controller.show();assert.ok(!t.win.isMinimized());
t=start(t.get().saved);assert.equal(t.controller.setMode(),'minimize');
assert.equal(t.controller.setMode('quit'),'quit');assert.ok(!t.close());assert.ok(t.tray.dead);
t=start('tray',{readOnly:true});assert.equal(t.controller.setMode('quit'),null);assert.equal(t.controller.setMode(),'tray');
t=start('tray',{noIcon:true});assert.ok(t.close());assert.ok(t.win.isMinimized());assert.equal(t.messages.at(-1)[0],'warning');
t=start('tray',{crashed:true});assert.ok(!t.close());
t=start('tray');t.win.emit('session-end');assert.ok(!t.close());
t=start();t.app.quit();assert.ok(t.win.isDestroyed());assert.ok(t.tray.dead);
console.log('PASS Windows close preferences, tray actions, relaunch, fallback, shutdown and cleanup');
