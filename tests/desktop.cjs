'use strict';
const {app,dialog}=require('electron'),fs=require('node:fs'),path=require('node:path');
// Optional packaged smoke test with generated tracks, isolated state and muted output.
const dir=fs.mkdtempSync(path.join(app.getPath('temp'),'timbre-qa-'));
function track(file,rate,seconds,hz,title,artist){
 const text=(id,s)=>{
  const p=Buffer.from(s+'\0'),b=Buffer.alloc(8+p.length+(p.length%2));
  b.write(id);b.writeUInt32LE(p.length,4);p.copy(b,8);return b;
 };
 const meta=Buffer.concat([Buffer.from('INFO'),text('INAM',title),text('IART',artist)]);
 const n=seconds*rate,deck=Buffer.alloc(52+meta.length+4*n);
 deck.write('RIFF');deck.writeUInt32LE(deck.length-8,4);deck.write('WAVEfmt ',8);
 deck.writeUInt32LE(16,16);deck.writeUInt16LE(1,20);deck.writeUInt16LE(2,22);
 deck.writeUInt32LE(rate,24);deck.writeUInt32LE(rate*4,28);deck.writeUInt16LE(4,32);deck.writeUInt16LE(16,34);
 deck.write('LIST',36);deck.writeUInt32LE(meta.length,40);meta.copy(deck,44);const i=44+meta.length;
 deck.write('data',i);deck.writeUInt32LE(4*n,i+4);
 for(let k=0;k<n;k++){
  let v=Math.round(3300*Math.sin(k*Math.PI*2*hz/rate));deck.writeInt16LE(v,i+8+k*4);deck.writeInt16LE(v,i+10+k*4);
 }
 fs.writeFileSync(path.join(dir,file),deck);
}
track('A.wav',44100,12,440,'Lower','One/Two/Three');
track('B.wav',48000,10,880,'Upper','Three/Four');
const profile=fs.mkdtempSync(path.join(dir,'run-'));
app.setPath('userData',profile);app.setPath('sessionData',profile);
const file=path.join(dir,'check.txt'),log=(...v)=>fs.appendFileSync(file,v.join(' ')+'\n');
fs.writeFileSync(file,'');
console.log('Test log',file);
const single=['A.wav','B.wav'].map(s=>path.join(dir,s));
fs.writeFileSync(path.join(profile,'sources.json'),JSON.stringify({roots:[],single,hide:[]}));
dialog.showSaveDialog=async(w,o)=>({canceled:false,filePath:path.join(dir,o.defaultPath)});
const delay=n=>new Promise(r=>setTimeout(r,n));
app.on('browser-window-created',(_,win)=>{
 const w=win.webContents;
 w.setAudioMuted(true);w.setBackgroundThrottling(false);
 win.show=()=>win.showInactive();
 w.on('console-message',(_,msg)=>{if(msg.message?.startsWith('QA ')||msg.level==='error'||msg.level==='warning')log(msg.level,msg.message?.slice(0,370))});
 w.on('render-process-gone',(_,d)=>log('FAIL renderer gone',d.reason,d.exitCode));
 w.once('did-finish-load',async()=>{
  const run=s=>w.executeJavaScript(s,true);
  try{
   win.setSize(1420,920);win.showInactive();
   log('ready',app.getVersion(),'sandbox',w.getLastWebPreferences().sandbox);
   for(let i=0;i<150&&!await run('!!document.body.dataset.ready');i++)await delay(75);
   const checks=async function(){
    const report=[],out=(...args)=>report.push('QA '+args.join(' ')),test=(v,t)=>out(v?'PASS':'FAIL',t);
    const attempt=async(name,task)=>{try{await task()}catch(e){out('FAIL',name,e.stack?.slice(0,260))}};
    out('init',lib.size,!!guide,typeof lamejs,typeof qrcode,typeof phone);
    if(lib.size!==2)throw Error('Expected two synthetic tracks');
    if(guide)guide=null;
    const [a,b]=[...lib.values()].sort((a,b)=>a.name.localeCompare(b.name));
    out(a.title,a.dur,a.artist.join('/'),b.title,b.dur);
    select(a.id,false);createContext();await ctx.resume();await wait(300);
    await routeChanged(true);out('devices',(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='audiooutput').map(x=>!!x.label+':'+!!x.deviceId).join(','),!!routeKey);
    const ids=[a.id,b.id,a.id],book=makeBook(ids,'Bench');
    slotsOf(book);
    for(let i=0;i<2;i++)book.joins[edgeAt(book,i)]={a:i?7:9,b:i?2:1.25,len:2,curve:i?'smooth':'power',swap:!i,style:'custom'};
    setDraft=book;navigate('sets');
    out('set',printLength(book),book.ids.length);
    await attempt('print',async()=>{
     for(const format of ['wav','mp3']){
      Object.assign(printPrefs,{format,bits:24,rate:48000,kbps:192});bounceJob=null;
      await printShow();test(bounceJob?.done,'printed '+format+' '+String(bounceJob?.status||diag[0]));closePanel();
     }
    });
    await attempt('gear',async()=>{
     let sound=soundState();sound.eqOn=true;sound.eq[1]=4;
     const g={id:uid(),name:'Studio',sound,plans:[{id:uid(),name:'Flat',sound:fitDefault()},{id:uid(),name:'Bass',sound:structuredClone(sound)}],...bindOutput()};
     S.gears=[g];S.gear='';await routeChanged(true);if(g.route)test(S.gear===g.id,'auto profile');else out('SKIP unidentifiable output');await useGear(g);headphoneAction('gearPlans',g.id);headphoneAction('loadPlan','0');await wait(160);
     test(S.eq[1]===0&&g.activePlan===g.plans[0].id,'loadPlan');
     test(auditionList().length===2,'no duplicate active profile');headphoneAction('gearAB');headphoneAction('pairBlind');await playPair(0);await playPair(1);await wait(200);
     test(gearCompare?.nodes.length===2&&gearCompare.gates[1].gain.value>.9,'two sources and switch');
     headphoneAction('pairBlind');test(gearCompare?.reveal,'reveal');closePanel();test(gearCompare===null,'cleanup');
    });
    await attempt('pack',async()=>{
     a.lyrics='[00:01.10]Test line';S.fav.push(a.id);
     const c=carrying=carryNew(ids,book.name,book);
     await packCarry(c);const m=c.manifest;const clone=carrying=carryNew(ids,book.name,book);await buildCarry(clone);
     test(m.order.join(',')==='0,1,0'&&m.files.length===2,'deduplication');
     for(const f of m.files)await storeDB('extra','fingerprint@'+f.key,null,'delete');
     const receive=carrying=carryNew();receive.files=clone.files;await offerCarry(receive,m);
     test(receive.needed.length===2,'need both');await acceptCarry(receive);
     const t=get(receive.got[0]),r=S.sets[0];
     test(t?.lyrics===a.lyrics&&S.fav.includes(t.id)&&t.artist.length===3,'import metadata '+t?.artist.join('/'));
     test(r.ids[0]===r.ids[2]&&r.ids[0]!==a.id&&printLength(r)===printLength(book),'set restored '+printLength(r));
     const again=carrying=carryNew();await offerCarry(again,m);
     test(again.needed.length===0,'incremental import');closePanel();
     const tiny=carrying=carryNew([a.id],'Small');tiny.small=true;const mm=await buildCarry(tiny);
     test(mm.files[0].size<a.size&&mm.files[0].format==='mp3','compact');
    });

    out('END',diag.slice(0,4).join(' | '));return report.join('\n');
   };
   log(await run('('+checks.toString()+')()'));
   const check=(v,t)=>log(v?'PASS':'FAIL',t);
   if(process.env.TIMBRE_TEST_LAN==='1'){
   try{
    const {seal,unseal}=require('./src/transfer.cjs');
    const crypto=require('node:crypto');
    const link=async send=>{
      const code=await run("(async()=>{const c=carrying=carryNew("+(send?"setDraft.ids,'Bench',setDraft":"")+");showPanel('carry');await carryHost(c);if(!document.querySelector('.carryQR svg'))throw Error('QR unavailable');return c.link.code})()");
      const [,,ip,port,s]=code.split(':'),key=Buffer.from(s,'base64url');let seq=0;
      const client=crypto.randomUUID();
      return async request=>{
       const response=await fetch('http://'+ip+':'+port+'/carry',{method:'POST',body:seal(key,Buffer.from(JSON.stringify({client,request,seq:++seq})))});
       if(!response.ok)throw Error('LAN '+response.status);
       const got=JSON.parse(unseal(key,Buffer.from(await response.arrayBuffer())));
       if(got.seq!==seq||got.response.error)throw Error(got.response.error||'seq');return got.response;
      };
    };
    const receive=await link(true),m=(await receive({op:'get'})).manifest;
    const blocks=[];
    for(const [i,f] of m.files.entries())for(let at=0;at<f.size;at+=524288){const data=await receive({op:'chunk',i,at});blocks.push({op:'data',i,at,bytes:data.bytes})}
    await receive({op:'finish'});log('PASS LAN send',blocks.length,'blocks',m.tracks.length,'tracks');
    await run("(async()=>{carryStop(carrying);for(const f of carrying.manifest.files)await storeDB('extra','fingerprint@'+f.key,null,'delete');closePanel()})()");
    const send=await link(false);await send({op:'put',manifest:m});check((await send({op:'status'})).wait,'LAN awaits confirmation');
    await run('acceptCarry(carrying)');const reply=await send({op:'status'});
    for(const chunk of blocks)if(reply.needed.includes(chunk.i))await send(chunk);
    await send({op:'finish'});check(await run("carrying.stage==='result'&&carrying.resultIds.length===3"),'LAN receive');
   }catch(e){log('FAIL LAN',e.message.slice(0,240))}
   }
   const wave=fs.readFileSync(path.join(dir,'Bench.wav'));
   check(wave.readUInt32LE(24)===48000&&wave.readUInt16LE(34)===24&&wave.length===44+24.75*48000*6,'export duration and PCM format');
   log('finished');
  }catch(e){log('ERROR',e.stack?.slice(0,400))}finally{app.exit(/FAIL|ERROR|renderer gone/.test(fs.readFileSync(file,'utf8'))?1:0)}
 });
});
setTimeout(()=>{log('timeout');app.exit(1)},100000).unref();
require('./src/main.cjs')
