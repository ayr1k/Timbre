'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync('src/'+f+'.js','utf8');
const check=(v,msg)=>{if(!v)throw new Error(msg)};
async function checkUpgrade(){
 // A 1.3.0 install has UUID-named Carry files, URI-derived IDs and a
 // separate settings record. Reading the new path must not change the IDs.
 const ids=['00000000000000000000000000000001','00000000000000000000000000000002'];
 const old={now:ids[1],queue:[...ids].reverse(),pos:75.125,remember:true,repeat:2,
  fav:[ids[0]],marks:{[ids[1]]:[{name:'Verse',t:29}]},counts:{[ids[0]]:17},
  sets:[{name:'Set',ids:[ids[1],ids[0],ids[1]]}],lists:[{id:'p',name:'Playlist',ids:ids.slice()}],
  tweaks:{[ids[0]]:{title:'Custom name'}},gears:[{name:'In-ear',id:'g'}],gear:'g'};
 const rows=ids.map((id,i)=>{
  const name='12345678-abcd-4123-8000-00000000000'+i+'.flac';
  return {id,name,path:'/data/user/0/io.github.ayr1k.timbre/files/Carry/'+name,received:true,
   size:4096,lastModified:12345,url:'https://player.timbre.invalid/audio/'+id};
 });
 let saved,selection;
 const host={
  window:{native:{platform:'android'}},document:{body:{},getElementById:()=>null},
  structuredClone:x=>JSON.parse(JSON.stringify(x)),
  localStorage:{getItem:k=>k==='timbre:1'?JSON.stringify(old):null,setItem:(k,v)=>{check(k==='timbre:1','preferences key');saved=JSON.parse(v)}},
  clearTimeout:()=>{},describe:m=>({title:m.title,artist:['Artist'],album:'Album'}),readWords:async()=>{},readTrackArt:async()=>({}),
  cached:async(table,id)=>{check(table==='songs'&&ids.includes(id),'old cache key');return {rev:'8-4096-12345',m:{title:id,dur:212}}},
  select:(...args)=>{selection=args}
 };
 const factory=new Function(...Object.keys(host),read('base')+'\n'+read('library')+
  '\nstoreDB=cached;return {importOne,indexLibrary,ensureCurrent,saveNow,get}');
 const app=factory(...Object.values(host));
 for(const row of rows)await app.importOne(row);
 app.indexLibrary();app.ensureCurrent();app.saveNow();
 check(selection?.[0]===old.now&&selection[1]===false&&selection[2]===old.pos,'resume position');
 for(const [k,v] of Object.entries(old))check(JSON.stringify(saved[k])===JSON.stringify(v),'lost '+k);
 check(app.get(ids[0]).title==='Custom name'&&app.get(ids[1]).path===rows[1].path,'old ID binding');
 console.log('PASS simulated 1.3.0 upgrade: cached tags, Carry paths, queue, position, favorites, counts, marks, sets, playlists and headphone profile');
}
async function run(){
 await checkUpgrade();
 const id='01234567-cdef-4123-89ab-cdef01234567';
 const file=id+'.flac';
 const track={id:'aa',received:true,name:file,title:'Soundcheck',artist:['Artist A','Artist B'],size:23010000,
  path:'/data/user/0/io.github.ayr1k.timbre/files/Carry/'+file,m:{fields:{year:[]},tags:[]}};
 const other={...track,id:'bb',received:false,path:'content://downloads/document/Music%2Ftest%201.flac'};
 const second={...track,id:'cc',artist:[],title:'Track: 4 / 2'};
 const collection=[track,other,second],notices=[],actions=[];
 let result=null,cancelled=false;
 const N={saveMusic:async rows=>{actions.push(rows);return result},cancelCopy:async()=>{cancelled=true}};
 const noop=()=>'',env={phone:true,S:{counts:{}},freshPrefs:false,frames:{},viewNames:{},N,collection,
  get:id=>collection.find(t=>t.id===id),$$:()=>[],esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;'),
  notify:s=>notices.push(s),textBtn:(a,title,icon,cls,id)=>'['+a+'|'+title+'|'+id+']',fmtBytes:n=>n+' bytes',
  art:noop,miniTitle:noop,credits:noop,fmtHz:noop,time:noop};
 const extract=(file,start,end)=>{const s=read(file),a=s.indexOf(start),b=s.indexOf(end,a);check(a!==-1&&b>a,'function location');return s.slice(a,b)};
 const src=read('mobile')+'\n'+extract('panels','const detailsList=','function metricText')+
  extract('panels','function infoBody','function diagBody')+extract('bounce','const safeFile=','async function fileWriter');
 const p=new Function(...Object.keys(env),src+'\nreturn {infoBody,mobileStorage,savePhoneMusic,simulateProgress:()=>mobileCopy.active=true}')( ...Object.values(env));
 const html=p.infoBody(track);
 check(html.includes(track.path)&&html.includes('应用内存储')&&html.includes('phoneSaveMusic|另存到…|aa')&&!html.includes('在文件夹中显示'),'Carry address');
 const doc=p.infoBody(other);
 check(doc.includes(other.path)&&doc.includes('文档地址')&&!doc.includes('phoneSaveMusic'),'document URI');
 check(p.mobileStorage().includes('2 首')&&p.mobileStorage().includes('46020000 bytes'),'storage totals');
 await p.savePhoneMusic('aa');check(actions[0].length===1&&actions[0][0].name==='Soundcheck - Artist A & Artist B'&&!notices.length,'cancel folder picker');
 result={count:1,folder:'Music'};
 await p.savePhoneMusic('');
 check(actions[1].map(row=>row.id).join(',')==='aa,cc'&&actions[1][1].name==='Track_ 4 _ 2','only received files');
 check(notices.at(-1).includes('1 / 2'),'partial failure');
 result={count:2,folder:'Music'};
 await p.savePhoneMusic('');check(notices.at(-1).includes('Music'),'success folder');
 let finish;result=new Promise(resolve=>{finish=resolve});
 const pending=p.savePhoneMusic('aa');p.simulateProgress();await p.savePhoneMusic('aa');
 finish({count:0,cancelled:true});await pending;
 check(cancelled&&notices.at(-1).includes('已停止'),'cancel progress');
 check(track.name===file&&track.path.endsWith(file),'original untouched');
 console.log('PASS received and SAF paths, storage counts, single / batch copy, picker cancellation, partial failure, stop and retry');
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});
