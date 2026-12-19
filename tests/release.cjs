'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const {transferService}=require('../src/transfer.cjs');
const read=name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
const songs=new Map(),db=new Map(),S={gears:[]};
const context=vm.createContext({
 S,TextEncoder,TextDecoder,Blob,File,AbortController,crypto:webcrypto,structuredClone,performance,
 D:{addEventListener(){}},console,setTimeout,clearTimeout,by:()=>({}),openPanel:'',showPanel:()=>{},get:id=>songs.get(id),
 storeDB:async(t,k)=>db.get(k)
});
function run(source){return vm.runInContext(source,context)}
for(const file of ['vendor/lamejs.iife.js','vendor/qrcode.js','src/tags.js','src/bounce.js','src/headphones.js','src/gear.js','src/carry.js']){
 vm.runInContext(read(file),context,{filename:file});
}
(async()=>{
 for(const rate of [44100,48000,96000])for(const bits of [16,24,32]){
  const bytes=run(`wavHeader(${rate},${rate},${bits})`),h=Buffer.from(bytes);
  assert.equal(h.toString('ascii',0,4),'RIFF');assert.equal(h.readUInt16LE(20),bits===32?3:1);
  assert.equal(h.readUInt16LE(22),2);assert.equal(h.readUInt32LE(24),rate);
  assert.equal(h.readUInt16LE(34),bits);assert.equal(h.readUInt32LE(40),rate*bits/4);
 }
 assert.throws(()=>run('wavHeader(600000000,96000,32)'),/4 GB/);
 const pcm=Buffer.from(run('stereoPCM([-1,1],[1.1,-1.1],24)'));
 assert.deepEqual([0,3,6,9].map(i=>pcm.readIntLE(i,3)),[-8388608,8388607,8388607,-8388608]);
 for(const rate of [44100,48000])for(const kbps of [128,192,320]){
  const enc=run(`mp3Stream(${rate},${kbps})`);
  const samples=Float32Array.from({length:rate/5},(_,i)=>.1*Math.sin(i*Math.PI/60));
  const bytes=Buffer.concat([Buffer.from(enc.encode(samples,samples)),Buffer.from(enc.flush())]);
  assert.equal(bytes.readUInt16BE(0)&0xffe0,0xffe0);assert.equal(bytes[2]>>4,({128:9,192:11,320:14})[kbps]);
 }
 console.log('PASS WAV formats, PCM interleaving and saturation, file size limit, MP3 bitrate and sync headers');
 const input=Buffer.alloc(524311,27);
 const key=await context.fileId(input.length,async(a,n)=>input.subarray(a,a+n));
 const manifest={version:1,name:'Suite',order:[0,1,0],people:[],set:true,joins:[{a:7,b:2,len:2},{a:8,b:1,len:1}],
  tracks:['One','Two'].map(title=>({title,album:'',lyrics:'',file:0,marks:[],cover:-1})),files:[{key,kind:'audio',format:'wav',size:input.length}]};
 const header=Buffer.from(context.packHead(manifest));
 assert.equal(header.toString('ascii',0,8),'TIMBRE01');assert.equal(header.readUInt32LE(8),header.length-12);
 assert.deepEqual(JSON.parse(header.subarray(12)),manifest);
 for(const edit of [{position:{track:2,at:1}},{order:[-1,0]},{files:[{...manifest.files[0],format:'../wav'}]},{joins:[]}]){
  assert.throws(()=>context.verifyCarry({...manifest,...edit}),/随身包/);
 }
 const file=new Blob([header,input]);
 await assert.rejects(context.localCarryFile(file.slice(0,file.size-1)),/不完整/);
 await context.localCarryFile(file);
 assert.equal(run('carrying.stage'),'confirm');assert.equal(run('carrying.needed.length'),1);
 db.set('fingerprint@'+key,{id:'one',rev:'v1'});songs.set('one',{rev:'v1'});
 await context.localCarryFile(file);assert.equal(run('carrying.total'),0);
 songs.get('one').rev='v2';await context.localCarryFile(file);assert.equal(run('carrying.total'),input.length);
 const qr=run("qrcode(0,'M')");qr.addData('timbre:1:192.168.0.1:12345:'+'a'.repeat(43));qr.make();
 assert.match(qr.createSvgTag(4,16),/<svg/);
 console.log('PASS transfer manifest, repeated cues, invalid input, truncation, incremental updates and QR generation');
 const sound=run('fitDefault()');sound.balance=-7;sound.eq[9]=2;sound.pre=-2;
 const tuned=context.fittedSound({part:1,original:sound,before:[-7,0,0,0],values:[-7,3,0,0]});
 assert.equal(tuned.pre,-2);assert.equal(tuned.balance,-7);assert.equal(tuned.eq[9],2);assert.equal(tuned.eq[0],3);assert.equal(sound.eq[0],0);
 S.gears.push({id:'phone',name:'Studio',sound,activePlan:'a',plans:[{id:'a',name:'A',sound},{id:'b',name:'B',sound:tuned}]});
 assert.equal(context.auditionList().length,2);assert.ok(run("sameRoute({route:'usb'},'usb')"));
 console.log('PASS partial recalibration, shared output binding and independent listening profiles');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'timbre-write-')),dest=path.join(dir,'test.wav');
 const service=transferService({dialog:{showSaveDialog:async()=>({filePath:dest})},window:()=>null,catalog:new Map()});
 try{
  fs.writeFileSync(dest,'original');
  const token=await service.fileJob('start',{name:'test',format:'wav'});
  await service.fileJob('push',{token,bytes:Buffer.alloc(40)});await service.fileJob('cancel',{token});
  assert.equal(fs.readFileSync(dest,'utf8'),'original');assert.deepEqual(fs.readdirSync(dir),['test.wav']);
  await assert.rejects(service.fileJob('start',{name:'test',format:'exe'}),/无法保存/);
 }finally{service.cleanup();fs.rmSync(dir,{recursive:true,force:true})}
 console.log('PASS cancel keeps the previous file, removes partial output and refuses unexpected formats');
})().catch(e=>{console.error(e);process.exitCode=1});
