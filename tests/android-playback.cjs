'use strict';
// Simulated WebView events, real Timbre playback/queue handlers. No device or
// music files required. Run with node tests/android-playback.cjs.
const fs=require('node:fs');
const source=['audio','mobile','visual'].map(file=>fs.readFileSync('src/'+file+'.js','utf8')).join('\n');
const check=(value,why)=>{if(!value)throw new Error(why)};
function boot(repeat=2,phone=true){
 const noop=()=>{},tracks=['a','b','c'].map(id=>({id,name:'carry-'+id+'.flac',title:'Track '+id,url:'local:'+id,dur:212,m:{dur:212}}));
 const S={queue:tracks.map(t=>t.id),recent:[],counts:{},repeat,speed:1,volume:.5};
 const timers=[],events={},reports=[],notices=[],revoked=[],reads=[],stored=new Map(),blocked=new Set(),waiting=new Map();
 const emit=name=>events[name]?.();
 const audio={
  src:'',currentTime:0,duration:212,paused:true,ended:false,error:null,readyState:4,seeking:false,loads:0,starts:0,
  addEventListener(name,fn){events[name]=fn},
  removeAttribute(){this.src=''},
  load(){
   this.loads++;this.ended=false;this.error=null;this.paused=true;this.currentTime=0;this.seeking=false;
   if(this.src)emit('loadedmetadata');
  },
  pause(){this.paused=true},
  async play(){
   if(this.rejectNext){
    this.rejectNext=false;this.error={code:3,message:'cannot open'};
   }
   if(this.error)throw Object.assign(new Error('decoder'),{name:'NotSupportedError'});
   this.paused=false;this.ended=false;this.starts++;emit('play');emit('playing');
  }
 };
 const env={
  audio,phone,S,viewNames:{},frames:{},freshPrefs:false,view:'songs',B:{classList:{toggle:noop}},D:{},
  navigator:{},ctx:{state:'running'},graph:null,performance:{now:()=>12345},outputReady:Promise.resolve(),
  get:id=>tracks.find(t=>t.id===id),label:()=>'',by:()=>null,$:()=>null,$$:()=>[],clip:(x,l,h)=>Math.min(h,Math.max(l,x)),
  log:noop,notify:s=>notices.push(s),warn:e=>{throw e},setInterval:noop,fetch:async()=>{throw Error("no fetch")},setTimeout:cb=>timers.push(cb),clearTimeout:noop,console:{error:noop},
  localStorage:{setItem:(k,v)=>stored.set(k,v)},URL:{revokeObjectURL:url=>revoked.push(url)},AbortController:class{abort(){}},
  stopSnippet:noop,theme:noop,refreshSessionArt:noop,save:noop,fullInfo:noop,changeSong:noop,parseLyrics:()=>[],
  N:{nowPlaying:async row=>reports.push({...row})},storeDB:async()=>null,
  read:async t=>{
   reads.push(t.id);
   if(blocked.has(t.id))throw new Error('missing');
   if(waiting.has(t.id))await waiting.get(t.id);
   return 'blob:'+t.id+':'+reads.length;
  }
 };
 const api=new Function(...Object.keys(env),`
  "use strict";
  let current=null,requested=false,loaded=0,loadMode='',setRun=null,fitting=null,snippet=null,alignment=null,
   loop={a:null,b:null},sleepAfter=false,lines=[],wave=null,activeLine=-1,wasTime=0,randomPool=[],switches=[];
  const nowId=()=>current?.id||'',duration=()=>audio.duration||current?.dur||0;
  function render(){updateStatus()}
  function reportPlayback(){if(phone)reportMobile()}
  ${source}
  syncTime=drawWave=()=>{};
  localMediaURL=read;
  hookAudio();
  return {select,advance,pause,play,jump,nowId,mode:()=>loadMode,wants:()=>requested,sleep:()=>sleepAfter=true,
   hide:()=>phoneHidden=true,region:()=>loop={a:25,b:212},deferred:()=>mobileCycle.deferWave};
 `)(...Object.values(env));
 function progress(at){audio.currentTime=at;emit('timeupdate')}
 function end(){
  progress(212);audio.ended=audio.paused=true;emit('pause');emit('ended');
 }
 function error(at=211.94,reset=false){
  progress(at);audio.error={code:3,message:'decode'};audio.paused=true;
  if(reset)audio.currentTime=0;
  emit('pause');return emit('error');
 }
 const settle=async()=>{for(let i=0;i<40;i++)await Promise.resolve()};
 const start=async(id='a')=>{api.select(id,true);await settle();check(!audio.paused,'did not start')};
 return {...api,S,emit,timers,end,progress,error,start,settle,audio,reports,notices,revoked,reads,stored,blocked,waiting};
}
async function run(){
 let passed=0;
 async function test(name,fn){await fn();console.log('PASS '+name);passed++}
 const active=p=>p.wants()&&!p.audio.paused&&p.mode()==='local';
 const uninterrupted=p=>p.reports.length>0&&p.reports.every(r=>r.playing);
 await test('FLAC 211.94/212 s error with repeat one',async()=>{
  const p=boot();p.hide();await p.start();await p.error();await p.settle();
  check(active(p)&&p.audio.currentTime===0&&p.audio.starts===2&&p.nowId()==='a','repeat');
  check(p.notices.length===0&&p.stored.size===1,'toast or diagnostic');
  check(p.reads.length===1&&p.revoked.length===0,'duplicate IO');
  check(uninterrupted(p)&&p.reports.some(r=>r.buffering),'foreground gap');
  check(p.deferred(),'background waveform');
 });
 await test('last known playhead survives decoder clock reset',async()=>{
  const p=boot(0);await p.start();await p.error(211.86,true);await p.settle();
  check(p.nowId()==='b'&&active(p)&&uninterrupted(p),'advance after reset');
 });
 await test('natural pause and ended handled once, even after a stale error event',async()=>{
  const p=boot(0);await p.start();p.end();await p.emit('error');await p.settle();
  check(p.nowId()==='b'&&active(p)&&p.audio.starts===2,'double completion');
  check(p.revoked.length===1&&uninterrupted(p),'gap');
 });
 await test('50 repeat-one transitions retain one URL and no transient pause',async()=>{
  const p=boot();p.hide();await p.start();
  for(let i=0;i<50;i++){if(i%2)p.end();else await p.error();await p.settle()}
  check(active(p)&&p.audio.starts===51&&p.reads.length===1&&uninterrupted(p),'repeat stress');
 });
 await test('repeat all wraps, sequential stops at end',async()=>{
  for(let mode of [0,1]){
   const p=boot(mode);await p.start('c');await p.error();await p.settle();
   if(mode)check(p.nowId()==='a'&&active(p)&&uninterrupted(p),'wrap');
   else check(!p.wants()&&p.audio.paused&&!p.reports.at(-1).playing&&p.nowId()==='c','end of queue');
  }
 });
 await test('explicit pause, including a delayed ended event',async()=>{
  const p=boot();await p.start();p.progress(211.99);p.pause();p.audio.ended=true;p.emit('ended');await p.settle();
  check(p.audio.starts===1&&p.audio.paused&&!p.wants()&&!p.reports.at(-1).playing,'pause lost');
 });
 await test('external pause just before EOS defers to end/error, otherwise stays paused',async()=>{
  for(const terminal of [true,false]){
   const p=boot();await p.start();p.progress(211.91);p.audio.paused=true;p.emit('pause');
   if(terminal)await p.error();
   p.timers.forEach(f=>f());await p.settle();
   check(terminal?active(p)&&uninterrupted(p):!p.wants()&&!p.reports.at(-1).playing,'early pause race');
  }
 });
 await test('sleep after track wins over repeat',async()=>{
  const p=boot();await p.start();p.sleep();await p.error();await p.settle();
  check(!p.wants()&&p.audio.starts===1&&!p.reports.at(-1).playing,'sleep ignored');
 });
 await test('A-B survives a terminal decode error',async()=>{
  const p=boot();await p.start();p.region();await p.error();await p.settle();
  check(p.nowId()==='a'&&p.audio.currentTime===25&&active(p),'A-B restart');
 });
 await test('an earlier error stops repeat one and manual retry can play',async()=>{
  const p=boot();await p.start();await p.error(90);await p.settle();
  check(!p.wants()&&p.mode()==='failed'&&p.audio.starts===1,'early error mistaken for EOS');
  check(p.notices[0].includes('Track a')&&!p.notices[0].includes('carry-'),'opaque error');
  await p.play();await p.settle();check(active(p)&&p.reads.length===2,'retry');
 });
 await test('a truncated file is not classified as completed',async()=>{
  const p=boot();await p.start();p.audio.duration=98;await p.error(97.99);await p.settle();
  check(p.mode()==='failed'&&!p.wants(),'truncated FLAC');
 });
 await test('seek to tail does not imply completion',async()=>{
  const p=boot();await p.start();p.audio.seeking=true;p.emit('seeking');await p.error(211.99);await p.settle();
  check(p.mode()==='failed'&&!p.wants(),'seek error');
 });
 await test('one retry from source if a reused URL cannot open',async()=>{
  const p=boot();await p.start();p.audio.rejectNext=true;p.end();await p.settle();
  check(active(p)&&p.reads.length===2&&p.audio.starts===2,'fresh load');
 });
 await test('queue skips a missing file without leaving foreground',async()=>{
  const p=boot(0);await p.start();p.blocked.add('b');p.end();await p.settle();
  check(active(p)&&p.nowId()==='c'&&uninterrupted(p),'failed handoff');
 });
 await test('a completely unreadable library cannot loop indefinitely',async()=>{
  const p=boot(1);for(let id of p.S.queue)p.blocked.add(id);p.select('a',true);await p.settle();
  check(p.reads.length===3&&!p.wants()&&p.mode()==='failed'&&!p.reports.at(-1).playing,'unbounded skips');
 });
 await test('pause while loading, and stale load after a manual next',async()=>{
  for(let skip of [false,true]){
   const p=boot(1);await p.start();let done;
   p.waiting.set('b',new Promise(r=>{done=r}));p.end();
   if(skip)p.advance(1);else p.pause();
   done();await p.settle();
   check(skip?p.nowId()==='c'&&active(p)&&p.audio.starts===2:p.nowId()==='b'&&!p.wants()&&p.audio.starts===1,'interrupted load');
  }
 });
 await test('desktop repeat still uses the existing direct source',async()=>{
  const p=boot(2,false);await p.start();p.end();await p.settle();
  check(p.audio.starts===2&&p.audio.loads===1&&!p.audio.paused&&p.audio.currentTime===0,'desktop regression');
 });
 console.log(passed+' playback cases passed');
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});
