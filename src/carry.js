// .timbre v1: magic, little-endian JSON length, manifest, binary blocks.
// File identities hash an ordered list of per-chunk SHA-256 digests. A receiver
// can skip individual audio payloads and still apply new lyrics and transitions.
const CARRY_CHUNK=512*1024,CARRY_MAGIC='TIMBRE01',carryText=new TextEncoder();
let carrying=null;
const carryCheck=c=>{if(c!==carrying||c.cancelled)throw Error('已取消传输')};
const carryName=()=>({list:S.lists.find(p=>p.id===filter)?.name,album:listSongs()[0]?.album,artist:filter})[view]||viewNames[view]||'随身音乐';
const carrySize=m=>m.files.reduce((sum,f)=>sum+f.size,0);
const carryHex=arr=>Array.from(new Uint8Array(arr),b=>b.toString(16).padStart(2,'0')).join('');
const carryDigest=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data));
const asBase64=buffer=>{let out='';for(let i=0;i<buffer.length;i+=24576)out+=btoa(String.fromCharCode(...buffer.subarray(i,i+24576)));return out};
const fromBase64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function fileId(size,read){
 const hashes=new Uint8Array(Math.ceil(size/CARRY_CHUNK)*32);
 for(let offset=0;offset<size;offset+=CARRY_CHUNK){
  const bytes=await read(offset,Math.min(CARRY_CHUNK,size-offset));
  if(bytes.length!==Math.min(CARRY_CHUNK,size-offset))throw Error('文件不完整，请重新传输');
  hashes.set(await carryDigest(bytes),offset/CARRY_CHUNK*32);
 }
 return carryHex(await carryDigest(hashes));
}
function carryPaint(c,state){
 if(!c||c!==carrying)return;
 if(state)c.stage=state;
 if(openPanel==='carry'||!openPanel&&['confirm','ready','result'].includes(state))showPanel('carry');
}
function carryProgress(c,message,fraction){
 c.message=message;c.progress=fraction;
 if(by('carryState'))by('carryState').textContent=message;
 if(by('carryProgress'))by('carryProgress').value=fraction||0;
}
function carryNew(ids=[],name='',book=null){
 return {stage:ids.length?'choose':'home',ids,name,book,small:false,files:[],got:[],blobs:new Map(),message:'',progress:0,cache:{}};
}
async function compactMusic(t,c){
 const buf=await mixDecode(t,44100),mp3=mp3Stream(44100,192),parts=[];
 const l=buf.getChannelData(0),r=buf.numberOfChannels>1?buf.getChannelData(1):l;
 for(let i=0;i<l.length;i+=80640){
  carryCheck(c);parts.push(mp3.encode(l.subarray(i,i+80640),r.subarray(i,i+80640)));await wait(0);
 }
 parts.push(mp3.flush());return new Blob(parts,{type:'audio/mpeg'});
}
function artistData(p){
 const value={};
 for(const k of ['name','note','bio','kind','area','since','until','mbid','dz','wd','wiki','language','description']){
  if(typeof p[k]==='string'||typeof p[k]==='number')value[k]=String(p[k]).slice(0,k==='bio'||k==='note'?12000:400);
 }
 value.manual=!!p.manual;value.updated=Date.now();return value;
}
async function buildCarry(c){
 const ids=valid(c.ids);if(!ids.length||c.ids.some(id=>!get(id)))throw Error('有曲目不在曲库中');
 const m={version:1,name:c.name,files:[],tracks:[],people:[],order:c.ids.map(i=>ids.indexOf(i)),set:!!c.book,joins:[],position:ids.includes(nowId())?{track:ids.indexOf(nowId()),at:audio.currentTime}:null};
 const unique=new Map();
 async function add(source,kind,format){
  const read=async(at,len)=>new Uint8Array(await source.slice(at,at+len).arrayBuffer());
  const key=await fileId(source.size,async(...args)=>{carryCheck(c);return read(...args)});
  if(unique.has(key))return unique.get(key);
  const i=m.files.length;unique.set(key,i);m.files.push({key,kind,format,size:source.size});c.files.push(read);return i;
 }
 const artists=new Set();
 for(const [i,id] of ids.entries()){
  carryCheck(c);let t=get(id);
  carryProgress(c,'正在准备　'+(i+1)+' / '+ids.length+'　'+t.title,i/ids.length);
  const compress=c.small&&(!t.dur||t.size>t.dur*24000);
  const f=compress?await compactMusic(t,c):t.file||remoteFile(t);
  const index=await add(f,'audio',compress?'mp3':t.name.split('.').pop().toLowerCase());
  const picture=coverFile(t),cover=picture?await add(picture,'image','image'):-1;
  const credits=Object.fromEntries(Object.keys(roles).map(k=>[k,(t.credits[k]||[]).join('; ')]));
  m.tracks.push({file:index,title:t.title,album:t.album,credits,lyrics:t.lyrics||'',cover,liked:S.fav.includes(id),marks:S.marks[id]||[]});
  if(!compress)await cacheIt('extra','fingerprint@'+m.files[index].key,{id,rev:t.rev});
  for(const artist of names(t)){
   const p=profileOf(artist);if(!p||artists.has(artistKey(artist)))continue;
   artists.add(artistKey(artist));m.people.push({artist,profile:artistData(p),photo:p.blob?await add(p.blob,'image','image'):-1});
  }
 }
 if(c.book)for(let i=0;i<c.ids.length-1;i++)m.joins.push(joinFor(c.book,get(c.ids[i]),get(c.ids[i+1]),i));
 verifyCarry(m);c.manifest=m;return m;
}
function verifyCarry(m){
 const fail=()=>{throw Error('随身包格式有误或版本不受支持')};
 if(m?.version!==1||typeof m.name!=='string'||!Array.isArray(m.tracks)||!Array.isArray(m.files)||!Array.isArray(m.order)||!Array.isArray(m.people)||!Array.isArray(m.joins)||!m.tracks.length||m.order.length>20000||m.files.length>30000||carryText.encode(JSON.stringify(m)).length>5000000)fail();
 for(const f of m.files){
  if(!f||!Number.isSafeInteger(f.size)||f.size<1||f.size>4294967295||!/^[0-9a-f]{64}$/.test(f.key))fail();
  if(f.kind==='image'?f.size>24000000:f.kind!=='audio'||typeof f.format!=='string'||!extensions.test('.'+f.format)||!/^[a-z0-9]{2,6}$/i.test(f.format))fail();
 }
 const ref=(i,kind)=>Number.isInteger(i)&&m.files[i]?.kind===kind;
 for(const t of m.tracks)if(!t||!ref(t.file,'audio')||t.cover!==-1&&!ref(t.cover,'image')||typeof t.title!=='string'||typeof t.album!=='string'||typeof t.lyrics!=='string'||!Array.isArray(t.marks))fail();
 for(const p of m.people)if(!p||typeof p.artist!=='string'||!p.profile||p.photo!==-1&&!ref(p.photo,'image'))fail();
 if(!m.order.length||m.order.some(i=>!Number.isInteger(i)||i<0||i>=m.tracks.length))fail();
 if(m.position&&(!Number.isInteger(m.position.track)||!m.tracks[m.position.track]||!Number.isFinite(m.position.at)||m.position.at<0))fail();
 if(m.set&&(m.order.length<2||m.joins.length!==m.order.length-1||m.joins.some(j=>!j||![j.a,j.b,j.len].every(Number.isFinite))))fail();
 return m;
}
function packHead(m){
 const json=carryText.encode(JSON.stringify(m)),result=new Uint8Array(json.length+12);
 result.set(carryText.encode(CARRY_MAGIC));new DataView(result.buffer).setUint32(8,json.length,true);result.set(json,12);return result;
}
async function packCarry(c){
 const writer=await fileWriter(c.name,'timbre');
 if(!writer){carryPaint(c,'choose');return}
 try{
  const m=await buildCarry(c);await writer.push(packHead(m));let total=0;
  for(const [i,f] of m.files.entries())for(let pos=0;pos<f.size;pos+=CARRY_CHUNK){
   carryCheck(c);const chunk=await c.files[i](pos,Math.min(CARRY_CHUNK,f.size-pos));await writer.push(chunk);
   total+=chunk.length;carryProgress(c,'写入随身包　'+fmtBytes(total),total/carrySize(m));
  }
  await writer.finish();carryDone(c,'随身包已保存');
 }catch(e){await writer.cancel();throw e}
}
async function localCarryFile(file){
 const c=carrying=carryNew();
 const head=await file.slice(0,12).arrayBuffer();
 if(head.byteLength!==12||new TextDecoder().decode(head.slice(0,8))!==CARRY_MAGIC)throw Error('请选择 Timbre 随身包');
 const len=new DataView(head).getUint32(8,true);if(len>5000000)throw Error('无效的包头');
 const m=verifyCarry(JSON.parse(await file.slice(12,12+len).text()));
 let start=12+len;
 for(const f of m.files){const offset=start;start+=f.size;c.files.push(async(pos,n)=>new Uint8Array(await file.slice(offset+pos,offset+pos+n).arrayBuffer()))}
 if(start!==file.size)throw Error('文件不完整，请重新传输');
 await offerCarry(c,m);
}
async function offerCarry(c,m){
 c.manifest=verifyCarry(m);c.needed=[];c.total=0;c.written=0;
 for(const [i,f] of m.files.entries()){
  const row=await storeDB('extra','fingerprint@'+f.key);
  if(f.kind==='audio'&&row?.id&&row.rev&&get(row.id)?.rev===row.rev){c.got[i]=row.id;continue}
  if(f.kind==='image'&&row?.blob instanceof Blob){c.blobs.set(i,row.blob);continue}
  c.needed.push(i);c.total+=f.size;
 }
 carryCheck(c);carryPaint(c,'confirm');
}
async function takeBlock(c,i,at,bytes){
 carryCheck(c);
 const f=c.manifest.files[i];
 if(!f||c.needed[c.index]!==i||c.at!==at||bytes.length!==Math.min(CARRY_CHUNK,f.size-at))throw Error('传输中断，请重试');
 if(!at){
  c.hashes=new Uint8Array(Math.ceil(f.size/CARRY_CHUNK)*32);c.photo=[];
  if(f.kind==='audio'){c.writer=await fileWriter(f.key,f.format,true);if(!c.writer)throw Error('无法创建文件')}
 }
 c.hashes.set(await carryDigest(bytes),at/CARRY_CHUNK*32);
 if(c.writer)await c.writer.push(bytes);else c.photo.push(bytes);
 c.written+=bytes.length;c.at+=bytes.length;
 carryProgress(c,'已接收　'+fmtBytes(c.written)+' / '+fmtBytes(c.total),c.written/c.total);
 if(c.at<f.size)return;
 if(carryHex(await carryDigest(c.hashes))!==f.key)throw Error('文件校验失败，请重新发送');
 const k='fingerprint@'+f.key;
 if(c.writer){
  const row=await c.writer.finish();c.writer=null;
  let item=row;
  if(!N){item=(await webBatch([row])).items[0];await storeDB('files',item.id,item,'put')}
  const t=await importOne(item);
  c.got[i]=t.id;await storeDB('extra',k,{id:t.id,rev:t.rev},'put');
 }else{
  const blob=imageBlob(new Uint8Array(await new Blob(c.photo).arrayBuffer()));
  c.blobs.set(i,blob);await cacheIt('extra',k,{blob});
 }
 c.at=0;c.index++;
}
async function mountCarry(c){
 carryCheck(c);
 const m=c.manifest;
 for(const row of m.tracks){
  const id=c.got[row.file],t=get(id);if(!t)throw Error('载入歌曲失败');
  const fields={title:row.title.slice(0,500),album:row.album.slice(0,500)};
  for(const k of Object.keys(roles))if(typeof row.credits?.[k]==='string')fields[k]=row.credits[k].slice(0,3000);
  S.tweaks[id]={...fields,...S.tweaks[id]};applyInfo(t);
  if(row.liked&&!S.fav.includes(id))S.fav.push(id);
  if(row.marks.length&&!S.marks[id]?.length)S.marks[id]=row.marks.filter(x=>Number.isFinite(x?.t)).map(x=>({id:uid(),name:String(x.name||'片段').slice(0,110),t:clip(x.t,0,t.dur),end:Number.isFinite(x.end)?clip(x.end,x.t,t.dur):null}));
  if(row.lyrics&&!t.external){
   t.external=t.lyrics=row.lyrics.slice(0,500000);await cacheIt('extra',id,{lyrics:t.external});
   if(current===t)lines=parseLyrics(t.lyrics);
  }
  if(row.cover!==-1&&!t.protectedArt){
   try{const image=await readArt(c.blobs.get(row.cover),'随身音乐');
    t.record={manual:true,image};t.protectedArt=true;setPicture(t,image);await cacheIt('extra',artKey(t),t.record);
   }catch{log('随身音乐 · 封面无法读取')}
  }
 }
 for(const p of m.people){
  if(profileOf(p.artist)?.manual)continue;
  const rec=artistData(p.profile);
  if(p.photo!==-1)try{rec.blob=await portraitBlob(c.blobs.get(p.photo))}catch{}
  await saveArtist(p.artist,rec);
 }
 const ids=m.order.map(i=>c.got[m.tracks[i].file]);
 const title=m.name.slice(0,110);
 if(m.set){
  const book=makeBook(ids,title);
  m.joins.forEach((j,i)=>book.joins[edgeAt(book,i)]=fitJoin(j,get(ids[i]).dur||36000,get(ids[i+1]).dur||36000));
  const prior=S.sets.find(p=>p.name===title&&JSON.stringify(p.ids)===JSON.stringify(ids)&&m.joins.every((_,i)=>JSON.stringify(p.joins[edgeAt(p,i)])===JSON.stringify(book.joins[edgeAt(book,i)])));
  c.bookId=prior?.id||book.id;if(!prior)S.sets.unshift(book);
 }else if(ids.length>1){
  const prev=S.lists.find(p=>p.name===title&&JSON.stringify(p.ids)===JSON.stringify(valid(ids)));
  if(prev)c.listId=prev.id;else{c.listId=uid();S.lists.unshift({id:c.listId,name:title,ids:valid(ids)})}
 }
 indexLibrary();ensureCurrent();saveNow();render();theme();
 c.resultIds=ids;carryDone(c,'已加入曲库');
}
function carryDone(c,msg){
 c.message=msg;c.files=[];c.blobs.clear();carryPaint(c,'result');if(openPanel!=='carry')notify(msg);
 if(c.host)setTimeout(()=>{if(c===carrying)N.linkJob('stop').catch(()=>{})},1800);
}
function carryStop(c){
 if(!c)return;
 c.cancelled=true;c.writer?.cancel().catch(()=>{});
 if(c.host)N.linkJob('stop').catch(()=>{});
}
function carryFail(c,e){
 if(c!==carrying||c.cancelled)return;
 carryStop(c);c.message=e.message||'连接中断，请重试';c.files=[];carryPaint(c,'error');notify(c.message);
}
async function getBlock(c,i,at){
 const f=c.manifest.files[i];if(!f||!Number.isInteger(at)||at<0||at%CARRY_CHUNK||at>=f.size)throw Error('请求无效');
 return c.files[i](at,Math.min(CARRY_CHUNK,f.size-at));
}
async function carryHost(c,ip){
 c.host=true;carryPaint(c,'working');
 if(c.ids.length&&!c.manifest)await buildCarry(c);
 carryCheck(c);c.link=await N.linkJob('start',{ip});if(c!==carrying||c.cancelled){if(!carrying?.host)await N.linkJob('stop');return}carryPaint(c,'qr');
}
async function hostMessage(c,req){
 carryCheck(c);
 if(req.op==='get'&&c.ids.length&&c.stage==='qr')return {manifest:c.manifest};
 if(req.op==='put'&&!c.ids.length&&c.stage==='qr'){await offerCarry(c,req.manifest);return {wait:true}}
 if(req.op==='status'&&!c.ids.length)return c.accepted?{needed:c.needed}:{wait:true};
 if(req.op==='chunk'&&c.ids.length){
  const bytes=await getBlock(c,req.i,req.at);c.sent=(c.sent||0)+bytes.length;
  if(c.stage==='qr')carryPaint(c,'working');
  carryProgress(c,'已发送　'+fmtBytes(c.sent),c.sent/carrySize(c.manifest));return {bytes:asBase64(bytes)};
 }
 if(req.op==='data'&&c.accepted&&!c.ids.length){
  await takeBlock(c,req.i,req.at,fromBase64(req.bytes));return {ok:true};
 }
 if(req.op==='finish'){
  if(c.ids.length)carryDone(c,'发送完成');
  else if(c.accepted&&c.index===c.needed.length)await mountCarry(c);
  else throw Error('文件尚未传完');
  return {ok:true};
 }
 throw Error('收发方向不一致，请重新选择');
}
async function linkMessage({expired,token,req}){
 const c=carrying;if(!c?.host||c.cancelled)return;
 if(expired){if(c.stage!=='result')carryFail(c,Error('二维码已过期，请重新连接'));return}
 try{const response=await hostMessage(c,req);await N.linkJob('reply',{token,response})}
 catch(e){await N.linkJob('reply',{token,response:{error:e.message}});carryFail(c,e)}
}
async function exchange(c,request){
 carryCheck(c);
 const response=await N.linkJob('exchange',{request});
 if(response.error)throw Error(response.error);
 return response;
}
async function scanCarry(c,picture=false){
 carryPaint(c,'working');
 if(!await N.linkJob(picture?'scanPicture':'scan')){carryPaint(c,c.ids.length?'choose':'home');return}
 carryCheck(c);
 c.online=true;
 carryProgress(c,'正在连接电脑…',0);
 if(!c.ids.length){const result=await exchange(c,{op:'get'});return offerCarry(c,result.manifest)}
 const m=await buildCarry(c);carryCheck(c);
 await exchange(c,{op:'put',manifest:m});carryProgress(c,'等待电脑确认…',0);
 let data;
 do{await wait(900);data=await exchange(c,{op:'status'})}while(data.wait);
 let total=0;const need=data.needed.reduce((v,i)=>v+m.files[i].size,0);
 for(const i of data.needed)for(let at=0;at<m.files[i].size;at+=CARRY_CHUNK){
  const chunk=await getBlock(c,i,at);await exchange(c,{op:'data',i,at,bytes:asBase64(chunk)});
  total+=chunk.length;carryProgress(c,'已发送　'+fmtBytes(total),total/need);
 }
 await exchange(c,{op:'finish'});carryDone(c,'发送完成');
}
async function acceptCarry(c){
 c.index=0;c.at=0;c.accepted=true;carryProgress(c,'正在接收…',0);carryPaint(c,'working');
 if(c.host)return;
 for(const i of c.needed){
  const size=c.manifest.files[i].size;
  for(let at=0;at<size;at+=CARRY_CHUNK){
   const chunk=c.online?fromBase64((await exchange(c,{op:'chunk',i,at})).bytes):await getBlock(c,i,at);
   await takeBlock(c,i,at,chunk);
  }
 }
 await mountCarry(c);
 if(c.online)await exchange(c,{op:'finish'}).catch(()=>{});
}
function carryPanel(){
 const c=carrying,m=c.manifest;
 const cancel=textBtn('carryCancel','取消','','subtle');
 const home=`<div class="releaseLead">${icon('ArrowLeftRight',30)}<strong>Timbre Carry</strong><small>在手机与电脑之间传递音乐</small></div>
 ${N?prefsLink('carryReceive',phone?'ScanLine':'QrCode',phone?'扫码接收':'从手机接收','局域网'):''}${phone?prefsLink('carryPicture','Image','识别二维码图片','接收'):''}${prefsLink('carryImport','FolderOpen','打开随身包','.timbre')}
 ${current?prefsLink('carryCurrent','Send','发送当前曲目',current.title):''}${collection.length?prefsLink('carryAll','Library','携带全部曲库',collection.length+' 首'):''}
 ${phone?mobileStorage():''}
 <p class="hint">也可以从曲目、专辑、播放列表和现场歌单中选择「随身携带」。</p>`;
 if(c.stage==='home')return home;
 const title=`<div class="releaseLead">${icon(m?.set||c.book?'AudioLines':'Disc3',30)}<strong>${esc(m?.name||c.name||'接收音乐')}</strong><small>${m?m.tracks.length+' 首　·　'+(c.total===0?'仅更新资料':fmtBytes(c.total??carrySize(m))):c.ids.length?valid(c.ids).length+' 首　·　约 '+fmtBytes(valid(c.ids).reduce((n,id)=>{const t=get(id);return n+((c.small&&t.dur)?Math.min(t.size,t.dur*24000):t.size)},0)):'Timbre Carry'}</small></div>`;
 if(c.stage==='choose')return title+chips('carryQuality',[[0,'原始文件'],[1,'MP3 · 192 kbps']],Number(c.small))+`<p class="hint">${c.small?'较小的原文件会直接保留。':''}同时携带封面、歌词、署名、艺人资料与进度。${c.book?'保留各段切点和转场。':''}</p>${N?prefsLink('carrySend',phone?'ScanLine':'QrCode',phone?'扫码发送':'发送到手机','局域网'):''}${phone?prefsLink('carryPicture','Image','识别二维码图片','发送'):''}${prefsLink('carrySave','Package','保存为随身包','.timbre')}`;
 if(c.stage==='qr'){
  const qr=qrcode(0,'M');qr.addData(c.link.code);qr.make();
  return title+`<div class="carryQR">${qr.createSvgTag(4,16)}</div><p class="hint">${c.ids.length?'手机打开「随身音乐」，点「扫码接收」。':'手机选好音乐后，点「随身携带」里的「扫码发送」。'}两台设备需在同一局域网，闲置 5 分钟后自动断开。</p><div class="row spread">${textBtn('carryAddress',c.link.ip,'Wifi')}${cancel}</div>`;
 }
 if(c.stage==='confirm')return title+`<p class="hint">${m.set?'收到一份可编辑的现场歌单。':''}已跳过 ${m.tracks.filter(t=>c.got[t.file]).length} 首重复音频。保留本机手动修正。</p>${phone&&c.needed.some(i=>m.files[i].kind==='audio')?'<p class="hint">新接收的歌曲存放在 Timbre 内，可在「设置 → 音乐来源」另存到手机文件夹。</p>':''}${m.tracks.slice(0,6).map(t=>`<div class="carryRow">${esc(t.title)}</div>`).join('')}<div class="row spread">${cancel}${textBtn('carryAccept','确认接收','Download','primary')}</div>`;
 if(c.stage==='working')return title+`<progress id="carryProgress" value="${c.progress}" max="1"></progress><p class="hint" id="carryState">${esc(c.message||'正在准备…')}</p>${cancel}`;
 return title+`<p>${esc(c.message)}</p>${phone&&c.resultIds?.some(id=>get(id)?.received)?'<p class="hint">存放在 Timbre 的应用内存储。可在「曲目信息」另存单曲，或在「设置 → 音乐来源」另存全部。</p>':''}<div class="row wrap">${textBtn('carryCancel','完成','Check')}${c.resultIds?textBtn('carryVisit',c.bookId?'查看现场歌单':'查看歌曲','ListMusic'):''}${c.resultIds&&m.position?textBtn('carryResume','继续播放','Play','primary'):''}</div>`;
}
function carryAction(a,id,key,e,t){
 if(!a.startsWith('carry'))return false;
 const old=carrying;
 if(['carryHome','carryOne','carryList','carrySet','carryAll','carryCurrent'].includes(a)){
  if(old&&['qr','confirm','working'].includes(old.stage)){showPanel('carry');return true}
  carryStop(old);
  if(a==='carryList')carrying=carryNew(listSongs().map(t=>t.id),carryName());
  else if(a==='carrySet')carrying=carryNew([...setDraft.ids],setDraft.name,structuredClone(setDraft));
  else if(a==='carryAll')carrying=carryNew(collection.map(t=>t.id),'我的曲库');
  else if(a==='carryHome')carrying=carryNew();
  else if(t)carrying=carryNew([t.id],t.title);
  if(carrying)showPanel('carry');return true;
 }
 const c=carrying;if(!c)return true;
 const start=job=>{
  if(c.stage==='working')return;
  carryPaint(c,'working');
  job().catch(e=>carryFail(c,e));
 };
 switch(a){
 case 'carryQuality':c.small=!!+id;carryPaint(c);break;
 case 'carrySave':start(()=>packCarry(c));break;
 case 'carryPicture':if(phone)start(()=>scanCarry(c,true));break;
 case 'carryReceive':case 'carrySend':start(()=>phone?scanCarry(c):carryHost(c));break;
 case 'carryAddress':menu(e,c.link.hosts.map(v=>['carryIP','Wifi',v.name+' · '+v.ip,v.ip]));break;
 case 'carryIP':start(()=>carryHost(c,key));break;
 case 'carryImport':by('carryFile').click();break;
 case 'carryAccept':start(()=>acceptCarry(c));break;
 case 'carryCancel':carryStop(c);carrying=null;if(settingsTrail)panelBack();else closePanel();break;
 case 'carryVisit':closePanel();if(c.bookId){navigate('sets');showPanel('setShelf')}else if(c.listId)navigate('list',c.listId);else showPanel('info',c.resultIds[0]);break;
 case 'carryResume':{closePanel();const {track,at}=c.manifest.position;const song=c.got[c.manifest.tracks[track]?.file];if(get(song)){S.queue=valid(c.resultIds);select(song,true,Number.isFinite(at)?clip(at,0,get(song).dur):0);navigate('now')}break}
 }
 return true;
}
by('carryFile').onchange=e=>{
 const f=e.target.files[0];e.target.value='';if(f)localCarryFile(f).catch(err=>carryFail(carrying,err));
};
function releaseStart(){
 navigator.mediaDevices?.addEventListener?.('devicechange',routeLater);
 N?.onLink?.(linkMessage);
 if(phone)mobileStart();
 routeLater();
}
function releaseAction(a,id,key,el,e,t){
 return printAction(a,id)||headphoneAction(a,id,key,e)||carryAction(a,id,key,e,t)||phone&&mobileAction(a,id,key,e);
}
