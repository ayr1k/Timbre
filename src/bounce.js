// Render in short, overlapping windows. A preroll lets the low shelf settle before
// the first emitted sample. Neither the monitor EQ nor the master volume is printed.
let bounceJob=null;
const printPrefs={format:'wav',rate:48000,bits:24,kbps:320};
const busyPrint=()=>bounceJob&&!bounceJob.done;
const stopRequested=job=>{if(job.cancelled)throw Error('已取消')};
const safeFile=s=>String(s||'Timbre').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,110);
async function fileWriter(name,format,internal=false){
 const parts=[];
 const token=N?.fileJob?await N.fileJob(internal?'receive':'start',{name:safeFile(name),format}):'local';
 if(!token)return null;
 let done=false;
 return {
  async push(bytes){
   if(done)throw Error('写入已结束');
   if(!bytes.byteLength)return;
   if(N?.fileJob){for(let i=0;i<bytes.length;i+=524288)await N.fileJob('push',{token,bytes:bytes.subarray(i,i+524288)})}
   else parts.push(bytes);
  },
  async finish(){
   if(done)return;
   let result;
   if(N?.fileJob)result=await N.fileJob('finish',{token});
   else{const b=new File(parts,[safeFile(name)+'.'+format],{type:format==='mp3'?'audio/mpeg':'application/octet-stream'});
    if(internal)result=b;else download(b.name,b)}
   done=true;return result;
  },
  async cancel(){if(!done&&N?.fileJob)await N.fileJob('cancel',{token}).catch(()=>{});done=true}
 };
}
function wavHeader(count,sr,bits){
 const buf=new Uint8Array(44),d=new DataView(buf.buffer),size=count*2*(bits/8);
 if(size>0xffffffff-36)throw Error('WAV 文件超过 4 GB，请改用 MP3 或降低采样率。');
 const u=(pos,x)=>d.setUint32(pos,x,true),s=(pos,x)=>d.setUint16(pos,x,true);
 const tag=(pos,t)=>buf.set(new TextEncoder().encode(t),pos);
 tag(0,'RIFF');u(4,size+36);tag(8,'WAVEfmt ');u(16,16);s(20,bits===32?3:1);s(22,2);u(24,sr);u(28,sr*bits/4);s(32,bits/4);s(34,bits);tag(36,'data');u(40,size);
 return buf;
}
function stereoPCM(left,right,bits){
 const bytes=new Uint8Array(left.length*(bits/4)),dv=new DataView(bytes.buffer);
 let o=0;
 for(let i=0;i<left.length;i++)for(let k=0;k<2;k++){
  const f=k?right[i]:left[i];
  if(bits===32){dv.setFloat32(o,f,true);o+=4;continue}
  const scale=1<<(bits-1);
  const v=Math.min(scale-1,Math.max(-scale,Math.round(f*scale)));
  bytes[o++]=v;bytes[o++]=v>>8;if(bits===24)bytes[o++]=v>>16;
 }
 return bytes;
}
function mp3Stream(sr,kbps){
 const encoder=new lamejs.Mp3Encoder(2,sr,kbps);
 const pcm=arr=>Int16Array.from(arr,v=>Math.max(-32768,Math.min(32767,Math.round(v*32768))));
 return {encode:(l,r)=>new Uint8Array(encoder.encodeBuffer(pcm(l),pcm(r))),flush:()=>new Uint8Array(encoder.flush())};
}
function chips(action,opts,currentValue){
 return `<div class="radioRow">${opts.map(([value,title])=>`<button data-a="${action}" data-id="${esc(value)}" aria-pressed="${value===currentValue}">${esc(title)}</button>`).join('')}</div>`;
}
function printLength(book){
 try{return planTimeline(book.ids.map(get),book.ids.slice(1).map((id,i)=>joinFor(book,get(book.ids[i]),get(id),i))).at(-1)?.end||0}catch{return 0}
}
function bouncePanel(){
 const {rate,bits,kbps,format}=printPrefs,wav=format==='wav',j=bounceJob;
 if(j)return `<div class="releaseLead">${icon(j.done?'CircleCheck':'AudioLines',28)}<strong>${esc(j.book.name)}</strong><small>${esc(j.spec)}</small></div>
 <progress id="printProgress" value="${j.value}" max="1"></progress><p id="printStatus" class="hint">${esc(j.status)}</p>
 <div class="row spread">${j.done?textBtn('bounceReset','再导出一次','RotateCcw'):textBtn('bounceStop','取消导出','Square')}${textBtn('dismiss',j.done?'完成':'后台导出','','primary')}</div>`;
 if(!setDraft||setDraft.ids.length<2)return empty('添加两首曲目后即可导出');
 const duration=printLength(setDraft),size=duration*(wav?rate*bits/4:kbps*125);
 return `<div class="releaseLead">${icon('AudioLines',28)}<strong>${esc(setDraft.name)}</strong><small>${setDraft.ids.length} 段${duration?'　·　'+time(duration):''}　·　立体声</small></div>
 <h3>格式</h3>${chips('printFormat',[['wav','WAV 无损'],['mp3','MP3']],format)}
 <h3>采样率</h3>${chips('printRate',[[44100,'44.1 kHz'],[48000,'48 kHz'],...(wav?[[96000,'96 kHz']]:[])],rate)}
 <h3>${wav?'位深':'比特率'}</h3>${wav?chips('printBits',[[16,'16 bit'],[24,'24 bit'],[32,'32 位浮点']],bits):chips('printBitrate',[[128,'128 kbps'],[192,'192 kbps'],[320,'320 kbps']],kbps)}
 <p class="hint">保留曲序、切点、转场与低频交接。耳机调音和播放音量不影响成品。</p>
 <div class="row spread"><span class="muted">${size?'约 '+fmtBytes(size):'整场音频'}</span>${textBtn('bounceGo','导出音频','Download','primary')}</div>`;
}
function printUpdate(j,value,status){
 j.value=value;j.status=status;
 if(by('printProgress')){by('printProgress').value=value;by('printStatus').textContent=status}
}
async function renderBook(book,opt,j,writer){
 const {format,rate,bits,kbps}=opt,tracks=book.ids.map(get);
 if(tracks.some(t=>!t)||tracks.length<2)throw Error('歌单中有缺失的曲目，请重新选择');
 for(const [i,t] of tracks.entries()){
  stopRequested(j);printUpdate(j,0,`检查曲目　${i+1} / ${tracks.length}`);
  if(!t.dur||i<2)await mixDecode(t,rate);
 }
 const joins=tracks.slice(1).map((t,i)=>joinFor(book,tracks[i],t,i));
 const parts=planTimeline(tracks,joins),frames=Math.round(parts.at(-1).end*rate),gain=setTrim(joins);
 const mp3=format==='mp3'?mp3Stream(rate,kbps):null;
 if(!mp3)await writer.push(wavHeader(frames,rate,bits));
 const stride=rate*5;
 for(let at=0;at<frames;at+=stride){
  stopRequested(j);
  const n=Math.min(frames-at,stride),lead=Math.min(at,Math.round(.18*rate)),base=(at-lead)/rate;
  const offline=new OfflineAudioContext(2,n+lead,rate);
  for(const p of parts){
   if(p.end<=base||p.start>=(at+n)/rate)continue;
   const buf=await mixDecode(p.t,rate);stopRequested(j);
   joinTrack(offline,buf,offline.destination,p.start-base,p.from,p.to,p.incoming,p.outgoing,gain);
  }
  let output=await offline.startRendering(),left=output.getChannelData(0),right=output.getChannelData(1);
  for(let pos=lead;pos<output.length;pos+=46080){
   stopRequested(j);
   let a=left.subarray(pos,pos+46080),b=right.subarray(pos,pos+46080);
   await writer.push(mp3?mp3.encode(a,b):stereoPCM(a,b,bits));
   if(mp3)await wait(0);
  }
  const pct=(at+n)/frames;
  printUpdate(j,pct,`正在导出　${Math.floor(pct*100)}%　·　${time((at+n)/rate)} / ${time(frames/rate)}`);
  await wait(0);
 }
 if(mp3)await writer.push(mp3.flush());
 return frames;
}
async function printShow(){
 if(bounceJob||!setDraft)return;
 const opts={...printPrefs},book=structuredClone(setDraft);
 const j=bounceJob={value:0,status:'选择保存位置…',book,spec:opts.format.toUpperCase()+'　·　'+fmtHz(opts.rate)+'　·　'+(opts.format==='wav'?opts.bits+' bit':opts.kbps+' kbps')};
 showPanel('bounce');let writer;
 try{
  writer=await fileWriter(book.name,opts.format);
  if(!writer){bounceJob=null;return}
  const n=await renderBook(book,opts,j,writer);stopRequested(j);
  await writer.finish();j.done=true;
  printUpdate(j,1,'已导出　·　'+time(n/opts.rate));if(openPanel!=='bounce')notify('已导出「'+book.name+'」');
 }catch(err){await writer?.cancel();bounceJob=null;warn(err)}
 finally{if(openPanel==='bounce')showPanel('bounce')}
}
function printAction(a,id){
 switch(a){
  case 'bounceOpen':if(bounceJob?.done)bounceJob=null;break;
  case 'bounceGo':printShow().catch(warn);return true;
  case 'bounceStop':if(busyPrint()){bounceJob.cancelled=true;printUpdate(bounceJob,bounceJob.value,'正在取消…')}return true;
  case 'bounceReset':if(!busyPrint())bounceJob=null;break;
  case 'printFormat':printPrefs.format=id;if(id==='mp3')printPrefs.rate=Math.min(printPrefs.rate,48000);break;
  case 'printRate':printPrefs.rate=+id;break;
  case 'printBits':printPrefs.bits=+id;break;
  case 'printBitrate':printPrefs.kbps=+id;break;
  default:return false;
 }
 showPanel('bounce');return true;
}
