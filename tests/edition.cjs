
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {lyricFiles}=require('../src/lyric-files.cjs'),{inside,frame}=require('../src/bounds.cjs');
const source=['tags','lyric-core','set-engine','set-tools'].map(n=>fs.readFileSync(path.join(__dirname,'../src/'+n+'.js'),'utf8')).join('\n');
const {parseLyrics,lyricRows,markWord,shiftWord,alignText,lrcFile,lyricWinner,rankLyrics,autoBlend}=Function(source+'\nreturn {parseLyrics,lyricRows,markWord,shiftWord,alignText,lrcFile,lyricWinner,rankLyrics,autoBlend}')();
const t={title:'Lighthouse',artist:['北岸','Anna'],album:'Shoreline',dur:180.4};
const c={title:t.title,artist:'北岸, Anna',album:t.album,duration:180,plain:'A\nB',synced:'[00:01.20]A\n[01:12.50]B'};
function match(rows,track=t){return lyricWinner(rankLyrics(track,rows))}
assert.equal(match([c]).timed,true);assert.equal(match([{...c,synced:''}]).timed,false);
for(const row of [{title:'Lighthouse (Festival Remix)'},{artist:'Other'},{duration:182.7},{duration:0},{instrumental:true},{synced:'[05:00.00]A\n[05:01.00]B'},{album:'Another',duration:182}])assert.equal(match([{...c,...row}]),null);
assert.equal(match([c,{...c,plain:'definitely different'}]),null);
assert.equal(match([c],{...t,title:'Lighthouse (Live)'}),null);
assert.equal(match([c],{...t,title:'Lighthouse (feat. Anna)'}).timed,true);
console.log('PASS title, edition, lead artist, album, duration, ambiguous results and sync preference');
const d={duration:120,rows:lyricRows('\ufeff[ti:Song]\r\n A  \r\n \r\nB\n[Outro]'),times:[]};
assert.deepEqual(d.rows,['A','B','[Outro]']);
assert.ok(markWord(d,.12));assert.ok(!markWord(d,.12));assert.ok(!markWord(d,-1));
assert.ok(markWord(d,59.999));assert.throws(()=>alignText(d));assert.ok(markWord(d,60.8));
assert.ok(!shiftWord(d,1,1));assert.ok(shiftWord(d,2,-.1));
const raw=lrcFile(t,alignText(d),'Test');
assert.deepEqual(parseLyrics(raw),[{s:'A',t:.12},{s:'B',t:60},{s:'[Outro]',t:60.7}]);
console.log('PASS text import, timestamp rounding, bounds, line edits and LRC round trip');
const r={x:-1700,y:55,width:1500,height:900},s={x:-450,y:840,width:442,height:118};
assert.deepEqual(frame(r,s,0),r);assert.deepEqual(frame(r,s,1),s);
for(let i=1;i<=100;i++){const a=frame(r,s,(i-1)/100),b=frame(r,s,i/100);assert.ok(a.x<=b.x&&a.width>=b.width&&a.height>=b.height)}
assert.deepEqual(inside(s,{x:-1920,y:0,width:1920,height:900}),{...s,y:782});
console.log('PASS monotonic native window motion and off-screen clamping');
const m=(bpm,p)=>({duration:120,bpm,phase:0,points:[],peaks:new Float32Array(400).fill(p)});
let slow=autoBlend(m(125,.1),m(125,.12)),busy=autoBlend(m(125,.8),m(86,.6));
assert.ok(slow.len>busy.len&&slow.swap&&!busy.swap&&slow.a<=120-slow.len/2&&busy.b>=busy.len/2);
console.log('PASS adaptive overlaps respect energy, beat drift and track boundaries');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'timbre-test-lyrics-'));
 const file=path.join(dir,'歌曲.FLAC'),side=path.join(dir,'歌曲.lrc'),folder=path.join(dir,'Lyrics');
 const realFetch=global.fetch;
 try{
  fs.writeFileSync(file,'untouched audio');
  const stat=fs.statSync(file),ref={path:file,lastModified:Math.round(stat.mtimeMs),size:stat.size},cat=new Map([['song',ref]]);
  const l=lyricFiles(cat,'test');
  assert.equal(await l.read('song'),null);
  fs.writeFileSync(side,'sidecar');assert.ok((await l.save('song',raw,true)).exists);
  assert.ok(!fs.existsSync(folder));fs.unlinkSync(side);
  const one=await l.save('song',raw,true);assert.equal(one.name,'歌曲.lrc');
  assert.ok((await l.save('song','no overwrite',true)).exists);
  const two=await l.save('song',raw+'second',false);assert.equal(two.name,'歌曲 (2).lrc');
  assert.equal(String((await l.read('song',0)).bytes),raw);
  assert.equal(String((await lyricFiles(cat,'test').read('song',1)).bytes),raw+'second');
  await assert.rejects(l.save('abc','text',false));await assert.rejects(l.save('song','\0',false));
  assert.equal(fs.readFileSync(file,'utf8'),'untouched audio');
  console.log('PASS same-folder Lyrics storage, non-destructive versions, no overwrite, read on restart');
  let calls=0;
  global.fetch=async url=>{calls++;const u=new URL(url);
   assert.equal(u.hostname,'lrclib.net');assert.deepEqual([...u.searchParams.keys()],['artist_name','track_name']);
   return new Response(JSON.stringify([{trackName:c.title,artistName:c.artist,duration:c.duration,syncedLyrics:c.synced}]))};
  const a=await l.search('song',t.title,t.artist[0]);assert.equal(a.rows[0].synced,c.synced);
  await l.search('song',t.title,t.artist[0]);assert.equal(calls,1);
  const l2=lyricFiles(cat,'test');
  global.fetch=async()=>new Response('Please wait',{status:429,headers:{'retry-after':'120'}});
  assert.ok((await l2.search('song','A','B')).retry>=120000);
  assert.ok((await l2.search('song','A','B')).retry>110000);
  console.log('PASS request scope, successful lookup cache and rate limit cooldown');
 }finally{
  global.fetch=realFetch;
  for(const name of ['歌曲.lrc','歌曲 (2).lrc'])fs.rmSync(path.join(folder,name),{force:true});
  if(fs.existsSync(folder))fs.rmdirSync(folder);
  for(const f of [side,file])fs.rmSync(f,{force:true});
  fs.rmdirSync(dir);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
