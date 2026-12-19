
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n+'.js'),'utf8');
const {describe,people,tags,parseLyrics}=Function(read('tags')+'\nreturn {describe,people,tags,parseLyrics}')();
const u32=(n,le=false)=>{let b=Buffer.alloc(4);if(le)b.writeUInt32LE(n);else b.writeUInt32BE(n);return b};
const synch=n=>Buffer.from([n>>21&127,n>>14&127,n>>7&127,n&127]);
const pref=v=>{let b=Buffer.from(v);return Buffer.concat([u32(b.length,true),b])};
function vorbis(fields){
 let body=Buffer.concat([pref('tests'),u32(fields.length,true),...fields.map(pref)]);
 return new File([Buffer.from('fLaC'),Buffer.from([132]),u32(body.length).subarray(1),body],'example.flac');
}
function id3file(version,entries){
 let parts=entries.map(([id,text])=>{
  let payload=version===3?Buffer.concat([Buffer.from([1,255,254]),Buffer.from(text,'utf16le')]):Buffer.concat([Buffer.from([3]),Buffer.from(text)]);
  return Buffer.concat([Buffer.from(id),version===4?synch(payload.length):u32(payload.length),Buffer.alloc(2),payload]);
 });
 let data=Buffer.concat(parts);
 return new File([Buffer.from([73,68,51,version,0,0]),synch(data.length),data],'example.mp3');
}
const details=async file=>describe(await tags(file),file);
async function testQueue(){
 const setup=`
 let lib=new Map(),collection=[],roots=[],current=null,busy=0,role,renderCount=0;
 const findLocalArt=async()=>{},scheduleCovers=()=>{};
 const S={queue:[],now:'',sort:'title',lists:[],counts:{},remember:true,pos:46},N=true,by=()=>({}),get=id=>lib.get(id),nowId=()=>current?.id||'',sortBy=(a,b)=>a.localeCompare(b),label=t=>'',wait=async()=>{},render=()=>renderCount++,save=()=>{},notify=()=>{},log=()=>{};
 function select(id,autoplay,pos){current=get(id);S.now=id;role={autoplay,pos}}
 `;
 const create=Function(setup+read('library')+`
 importOne=async t=>{lib.set(t.id,t);return t};
 return {S,addBatch,role:()=>role,count:()=>renderCount};`);
 const items=Array.from({length:67},(_,i)=>({id:'i'+i,title:String(i).padStart(3,'0'),m:{}}));
 let a=create();
 await a.addBatch({items},true);
 assert.deepEqual(a.S.queue,items.map(t=>t.id));
 assert.equal(a.count(),1);
 let b=create();
 Object.assign(b.S,{now:'i64',queue:['i64','i3','i33','i60']});
 await b.addBatch({items},true);
 assert.deepEqual(b.S.queue,['i64','i3','i33','i60']);
 assert.deepEqual(b.role(),{autoplay:false,pos:46});
 assert.equal(b.S.now,'i64');
 await a.addBatch({items:[{id:'i67',title:'067',m:{}}]});
 assert.equal(a.S.queue.length,68);
 assert.equal(a.S.now,'i67');
 console.log('PASS 67-track startup, saved queue, resume and append');
}
(async()=>{
 let f=vorbis(['ARTIST=Alfa/Beta','ARTIST=Gamma','ARTIST=Gamma','ALBUMARTIST=Various','COMPOSER=甲；乙','COMPOSER=丙','LYRICIST=丁、戊','PRODUCER=AC/DC','ARRANGER=Kai','TITLE=Night']);
 let meta=await tags(f),d=describe(meta,f);
 assert.equal(meta.fields.artist.length,3);
 assert.deepEqual(d.artist,['Alfa','Beta','Gamma']);
 assert.deepEqual(d.credits.composer,['甲','乙','丙']);
 assert.deepEqual(d.credits.lyricist,['丁','戊']);
 assert.deepEqual(d.credits.producer,['AC/DC']);
 assert.deepEqual(d.credits.arranger,['Kai']);
 assert.deepEqual(d.credits.albumArtist,['Various']);
 console.log('PASS repeated Vorbis fields, multiple roles, punctuation and deduplication');
 for(let v of [3,4]){
  const d=await details(id3file(v,[['TIT2','测试'.repeat(65)],['TPE1','甲\0乙\0AC/DC'],['TPE1','丙/丁'],['TCOM','伍;陆'],['TXXX','PRODUCER\0戊\0己'],[v===4?'TIPL':'IPLS','engineer\0Ada\0mixer\0Kai']]));
  assert.equal(d.title,'测试'.repeat(65));
  assert.deepEqual(d.artist,['甲','乙','AC/DC','丙','丁']);
  assert.deepEqual(d.credits.composer,['伍','陆']);
  assert.deepEqual(d.credits.producer,['戊','己']);
  assert.deepEqual(d.credits.engineer,['Ada']);
  assert.deepEqual(d.credits.mixer,['Kai']);
  console.log('PASS ID3v2.'+v+' multiple frames, nulls and credits');
 }
 assert.deepEqual(people(['A & B','Tom, Jr.']),['A & B','Tom, Jr.']);
 assert.deepEqual(people(['A & B x C, D'],true),['A','B','C','D']);
 assert.deepEqual(people(['AC/DC/K/DA','Artist feat. Other']),['AC/DC','K/DA','Artist','Other']);
 assert.deepEqual(parseLyrics('[offset:250]\n[00:01.25][00:02.25] Test'),[{s:'Test',t:1},{s:'Test',t:2}]);
 assert.deepEqual((await details(new File([Buffer.from('fLaC')],'Empty.flac'))).artist,[]);
 console.log('PASS conservative split, optional split, LRC timing and malformed input');
 await testQueue();
 for(const file of process.argv.slice(2)){
  let f=new File([fs.readFileSync(file)],path.basename(file)),m=await tags(f),d=describe(m,f);
  assert(!m.warning&&m.cover&&m.sr>0&&d.artist.length>0);
  console.log('PASS',JSON.stringify({title:d.title,raw:m.fields.artist,artists:d.artist,credits:d.credits,format:m.format,sr:m.sr,bits:m.bits,channels:m.channels,seconds:m.dur,art:m.cover.type}));
 }
})().catch(e=>{console.error(e);process.exitCode=1});
