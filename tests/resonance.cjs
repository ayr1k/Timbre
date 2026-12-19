
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8');
const clip=(x,l,h)=>Math.min(h,Math.max(l,x)),uid=()=>crypto.randomUUID();
const song=(id,title,artist,album,dur=75)=>({id,title,artist,album,dur,credits:{artist,composer:['Clara Reed'],albumArtist:artist},m:{format:'FLAC',codec:'FLAC',bits:24,tags:[]},year:2025});
const a=song('a','北岸',['青山'],'潮汐'),b=song('b','The Coast',['Seaside'],'Nightfall'),c=song('c','Harbour',['Sea','Moon'],'Nightfall');
const songs=[a,b,c],get=id=>songs.find(t=>t.id===id);
const context=vm.createContext({Math,Number,Float32Array,Float64Array,console,clip,uid,get,valid:ids=>[...new Set(ids.filter(get))],D:{addEventListener(){}},S:{marks:{},lists:[]},collection:songs,roles:{artist:'艺人',composer:'作曲'},names:t=>[...new Set(Object.values(t.credits).flat())],pinyinPro:require('../vendor/pinyin-pro.js')});
for(const file of ['search','artists','gear','set-engine','segments','resonance'])vm.runInContext(source(file),context,{filename:file});
const {measureBeats,planTimeline,fitJoin,suggestJoin,matchArtist,rankSongs,restoreExtras,fitClip,curveFit}=context;
const buffer=(channels,n,sampleRate)=>{
 const data=Array.from({length:channels},()=>new Float32Array(n));
 return {getChannelData:i=>data[i],numberOfChannels:channels,sampleRate,duration:n/sampleRate};
};
const pulse=buffer(1,24000*30,24000),p=pulse.getChannelData(0);
assert.equal(measureBeats(pulse).bpm,0);assert.equal(measureBeats(pulse).points.length,0);
for(let i=0;i<p.length;i++){const t=i/24000,u=t%.5;p[i]=(t<12?.1:.75)*Math.exp(-u*25)*Math.sin(2*Math.PI*77*u)}
const analysis=measureBeats(pulse);
assert.equal(analysis.bpm,120);assert.ok(Math.abs(analysis.points[0]-12)<.055);assert.equal(measureBeats(pulse,138).bpm,138);
assert.ok(analysis.peaks.every(Number.isFinite));console.log('PASS tempo, silent audio, downbeat candidate and tempo tag');
const m={duration:75,points:[21],phase:0,bpm:120};
const flow=suggestJoin(m,m),cut=suggestJoin(m,m,'drop'),short=suggestJoin(m,m,'short');
assert.equal(cut.a,21);assert.equal(cut.b,21);assert.equal(flow.len,8);assert.equal(short.len,2);
const plan=planTimeline(songs,[flow,short]);
assert.equal(plan[2].end,215);assert.equal(plan[0].end-plan[1].start,8);
const preview=planTimeline([a,b],[cut],true);
assert.ok(Math.abs(preview[1].end-11.008)<.001);
assert.throws(()=>planTimeline(songs,[{...flow,b:68},{...short,a:55}]),/重叠/);
const clamped=fitJoin({len:80,a:900,b:-1,curve:'other'},40,20);
assert.equal(clamped.len,12);assert.equal(clamped.curve,'smooth');assert.equal(clamped.a,34);assert.equal(clamped.b,6);
console.log('PASS transition anchors, overlaps, cuts, preview length and conflicting joins');
for(let i=0;i<=4;i++){
 const b=fitClip({createBuffer:buffer},i);assert.equal(b.duration,8);assert.equal(b.numberOfChannels,2);
 let peak=0,sides=0;
 for(let j=0;j<8*b.sampleRate;j++){
  const l=b.getChannelData(0)[j],r=b.getChannelData(1)[j];peak=Math.max(peak,Math.abs(l),Math.abs(r));sides+=Math.abs(l-r);
 }
 assert.equal(sides===0,i===0);assert.ok(peak>.47&&peak<.49);
}
let tone=curveFit([-6,2,1,-2]);assert.equal(tone.eq[0],2);assert.equal(tone.balance,-6);assert.equal(tone.eq[9],-2);
console.log('PASS four calibration loops, mono reference, peak bounds, combined sample and EQ mapping');
assert.equal(rankSongs('ba')[0]?.id,'a');assert.equal(rankSongs('qing shan')[0]?.id,'a');
assert.equal(rankSongs('Seasdie')[0]?.id,'b');assert.equal(rankSongs('artist:Moon format:FLAC bits:24')[0]?.id,'c');
assert.equal(rankSongs('作曲：“Clara Reed” 年份:2025').length,3);assert.equal(rankSongs('title:Nightfall').length,0);
assert.equal(rankSongs('专辑:Nightfall').length,2);console.log('PASS field filters, pinyin, transposition and multiple artists');
const person={name:'Seaside',mbid:'m',discs:['Nightfall'],works:[{title:'The Coast'}]};
assert.ok(matchArtist('Seaside',[b],[person],'',false).auto);
assert.equal(matchArtist('Seaside',[b],[person,person],'',true).auto,null);
assert.equal(matchArtist('Seaside',[b],[person],'wrong',false).auto,null);
assert.equal(matchArtist('Seaside',[b],[{name:'Seaside',works:person.works}],'',false).auto,null);
assert.equal(matchArtist('Seaside',[b],[{name:'Seaside'}],'',false).auto,null);
assert.ok(matchArtist('Seaside',[],[person],'m',true).auto);
const {artistLink}=require('../src/artist-search.cjs');
assert.equal(artistLink('wd','Q42'),'https://www.wikidata.org/wiki/Q42');assert.equal(artistLink('dz','-1'),undefined);
assert.equal(artistLink('wiki','file:///a'),undefined);assert.equal(artistLink('wiki','https://example.com'),undefined);
console.log('PASS artist identity veto, weak evidence, namesakes, catalogue references and source links');
const book={id:'previous',name:'Test',ids:['x','y'],joins:{'x>y':flow}};
const settings=restoreExtras({sets:[book],mixDraft:book,gears:[{name:'A',device:'private',sound:tone},{name:'B',sound:{eq:[Infinity]}}]},new Map([['x','a'],['y','b']]));
assert.equal(settings.sets[0].joins['a>b'].len,8);assert.equal(settings.mixDraft.id,settings.sets[0].id);
assert.equal(settings.gears.length,1);assert.equal(settings.gears[0].device,'');assert.equal(settings.gear,'');
console.log('PASS transfer of joins and headphone profiles, excluding device handles');

(async()=>{
 const coverCache=new Map(),calls=[],catalogue=[{found:[{id:1,source:'archive',data:'test'}],partial:true,retryAt:Date.now()+8000},{found:[],error:'unavailable',retryAt:Date.now()+8000},{found:[{id:2,source:'archive',data:'new'}]}];
 const scope=vm.createContext({coverCache,N:{coverLookup:async q=>{calls.push(q);return catalogue.shift()}},lookupKey:q=>q.album,readArt:async()=>({blob:{size:200}}),log(){},retryTime:()=>'',side:()=>1,compareArt:()=>0});
 const art=source('artwork');vm.runInContext(art.slice(art.indexOf('function trimArtCache('),art.indexOf('async function requestAlbum(')),scope);
 const q={album:'demo'};
 assert.equal((await scope.fetchArt(q)).images.length,1);
 assert.equal((await scope.fetchArt(q)).images[0].id,1);
 assert.equal(calls.length,1);coverCache.get(q.album).retryAt=1;
 const offline=await scope.fetchArt(q);assert.equal(offline.images[0].id,1);assert.equal(offline.partial,true);
 coverCache.get(q.album).retryAt=1;
 const recovery=await scope.fetchArt(q);assert.equal(recovery.images[0].id,2);assert.ok(!recovery.partial);
 assert.equal(calls.length,3);console.log('PASS partial cover gallery remains available through cooldown and recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
