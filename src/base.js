
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)),by=id=>document.getElementById(id);
const N=window.native, D=document, B=D.body, phone=N?.platform==='android';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field=(v,def='')=>v??def;
const attr=x=>encodeURIComponent(x).replaceAll("'",'%27');
const icon=(name,size=19,extra='')=>`<svg class="ic ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||''}</svg>`;
const btn=(a,i,title,cls='',id='',size=19)=>`<button data-a="${a}" data-id="${esc(id)}" class="btn ${cls}" title="${esc(title)}" aria-label="${esc(title)}">${icon(i,size)}</button>`;
const textBtn=(a,title,i='',cls='',id='')=>`<button class="textbtn ${cls}" data-id="${esc(id)}" data-a="${a}">${i?icon(i,16):''}${esc(title)}</button>`;
const fmtBytes=n=>n<1048576?(n/1024).toFixed(0)+' KB':(n/1048576).toFixed(1)+' MB';
const fmtHz=n=>n?`${+(n/1000).toFixed(3)} kHz`:'—';
const fmtDb=n=>isFinite(n)?(n>0?'+':'')+n.toFixed(1)+' dB':'−∞ dB';
const db=n=>20*Math.log10(Math.max(n,1e-6)),amp=n=>Math.pow(10,n/20);
const uid=()=>crypto.randomUUID(),wait=ms=>new Promise(r=>setTimeout(r,ms));
const coll=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'}),sortBy=(a,b)=>coll.compare(a,b);
const defaults={looks:[],hue:204,layout:'classic',tone:'graphite',accent:'apricot',spacing:'regular',artRadius:'soft',lyricsSize:'normal',haze:24,home:'now',startTab:'last',reduceMotion:false,sets:[],gears:[],findHistory:[],volume:.5,speed:1,shuffle:false,repeat:0,queue:[],now:'',pos:0,lists:[],fav:[],recent:[],marks:{},counts:{},tweaks:{},config:{},eq:Array(10).fill(0),pre:0,balance:0,mode:'stereo',eqOn:false,loose:false,tint:true,wave:true,sort:'title',reverse:false,presets:[],limit:true,loud:false,tab:'queue',shape:'spectrum',smooth:.72,fft:4096,keys:true,showArt:true,hold:false,lyrics:{},remember:true};
let S=structuredClone(defaults),freshPrefs=true;
try{const prefs=JSON.parse(localStorage.getItem('timbre:1')||'null');if(prefs){Object.assign(S,prefs);freshPrefs=!!prefs.guidePending}}catch{}
let lib=new Map(),collection=[],roots=[],current=null,view='now',filter='',keyword='',trail=[],future=[],tab=S.tab,openPanel='',mode='track',mini=false,drag='',scrollSave={},moreCount=120;
let ref={a:'',b:'',startA:0,startB:0,matched:false};
let audio=by('audio'),ctx,graph,loaded=0,requested=false,loadMode='',wave=null,loop={a:null,b:null},sleepUntil=0,sleepAfter=false,deadline=null,activeLine=-1,lines=[],selected='',switches=[],randomPool=[],wasTime=0,diag=[],toastRef,dbHandle,saving,importing=Promise.resolve(),busy=0;
const nowId=()=>current?.id||'',duration=()=>Number.isFinite(audio.duration)?audio.duration:current?.dur||0;
const get=id=>lib.get(id);
const label=t=>t?.artist.join(' / ')||'未知艺人';
const fullInfo=t=>[t?.m.format,t?.m.bits?t.m.bits+' bit':'',t?.m.sr?fmtHz(t.m.sr):''].filter(Boolean).join('  ·  ');
const albumKey=t=>[t.album||'未命名专辑',t.credits.albumArtist.join(' / ')].join('\x1f');
const names=t=>uniq(Object.entries(t.credits).filter(([k])=>k!=='publisher').flatMap(([,v])=>v).concat(t.artist));
const niceName=t=>t.name.replace(extensions,'');
const timeOf=t=>t.dur?time(t.dur):'–:––';
const art=(t,cls='')=>t?.art?`<img class="cover ${cls}" src="${esc(t.art)}" draggable="false" alt="${esc(t.album||t.title)}" loading="lazy">`:`<div class="cover fallback ${cls}" aria-label="无封面">${icon('AudioLines',36)}</div>`;
function notify(s,ms=2700){
 by('toast').textContent=s;by('toast').classList.add('show');clearTimeout(toastRef);toastRef=setTimeout(()=>by('toast').classList.remove('show'),ms);
}
function log(s){diag.unshift(new Date().toLocaleTimeString('en-GB')+'  '+s);diag.length=Math.min(150,diag.length);if(by('log'))by('log').textContent=diag.join('\n')}
function warn(e){let s=e?.message||String(e);log(s);notify(s,4400)}
function saveNow(){
 clearTimeout(saving);
 try{localStorage.setItem('timbre:1',JSON.stringify(S))}catch{notify('本地偏好存储已满，请导出备份')}
}
function save(){clearTimeout(saving);saving=setTimeout(saveNow,170)}
function openDB(){
 return new Promise(resolve=>{
  const r=indexedDB.open('timbre-audio',1);
  r.onupgradeneeded=()=>{for(let n of ['songs','wave','files','extra'])r.result.createObjectStore(n)};
  r.onsuccess=()=>{dbHandle=r.result;resolve()};r.onerror=()=>resolve();
 });
}
async function storeDB(table,id,val,op='get'){
 if(!dbHandle)return;
 return new Promise((resolve,reject)=>{
  const tx=dbHandle.transaction(table,op==='get'||op==='getAll'?'readonly':'readwrite'),o=tx.objectStore(table);
  const req=op==='put'?o.put(val,id):op==='getAll'?o.getAll():o[op](id);
  tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('存储不可用'));
 });
}
function cacheIt(t,id,v){return storeDB(t,id,v,'put').catch(e=>{log('缓存失败 '+e);if(t==='files')notify('浏览器存储空间不足，本次会话仍可播放')})}
function download(name,blob){
 if(phone){N.download(name,blob).catch(warn);return}
 let a=D.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function dailyLog(){log(`${phone?'Android':N?'桌面':'离线'} · ${navigator.platform} · ${navigator.userAgent.split(' ').slice(-2).join(' ')}`)}
const fileStem=s=>s.replace(/\.[^.]*$/,'').trim().toLowerCase();
const accentDefault=[251,152,111];
function theme(){
 let rgb=playColor();
 D.documentElement.style.setProperty('--rgb',rgb.join(','));
 let img=by('ambient');img.style.backgroundImage=S.tint&&current?.art?`url("${current.art}")`:'none';
}
async function artInfo(cover){
 let bmp=await createImageBitmap(cover,{resizeWidth:50,resizeHeight:50,resizeQuality:'medium'});
 let cvs=D.createElement('canvas');cvs.width=cvs.height=50;
 let c=cvs.getContext('2d',{willReadFrequently:true});c.drawImage(bmp,0,0,50,50);bmp.close();
 let data=c.getImageData(0,0,50,50).data,groups=Array.from({length:12},()=>[0,0,0,0]);
 for(let i=0;i<data.length;i+=4){
  let r=data[i],g=data[i+1],b=data[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  if(d<28||hi<70||lo>185)continue;
  let h=hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d;
  let a=groups[(Math.round(h*2)+12)%12],w=d*d*hi;
  a[0]+=w;a[1]+=r*w;a[2]+=g*w;a[3]+=b*w;
 }
 let top=groups.sort((a,b)=>b[0]-a[0])[0];if(!top[0])return accentDefault;
 let col=top.slice(1).map(n=>n/top[0]),max=Math.max(...col),min=Math.min(...col);
 let rgb=col.map(n=>Math.round(105+146*(n-min)/(max-min)));
 if(rgb[2]===251)rgb[1]=Math.max(rgb[1],173);
 return rgb;
}
function applyInfo(t){
 let values=describe(t.m,t,S.loose),custom=S.tweaks[t.id]||{};
 Object.assign(t,values);
 for(let [k,v] of Object.entries(custom))if(v?.trim()){
  if(k==='title'||k==='album')t[k]=v.trim();
  else if(roles[k]){t.credits[k]=uniq(v.split(/[;；\n]/).map(v=>v.trim()));if(k==='artist')t.artist=t.credits.artist}
 }
 t.lyrics=t.external||t.lyrics||'';
}
function remoteFile(item){
 let cacheStart=0,block=null;
 return {name:item.name,size:item.size,type:'',slice(a=0,b=item.size){
  a=clip(a,0,item.size);b=clip(b,a,item.size);
  return {async arrayBuffer(){
   if(b<=a)return new ArrayBuffer(0);
   if(block&&a>=cacheStart&&b<=cacheStart+block.byteLength)return block.slice(a-cacheStart,b-cacheStart);
   let end=Math.min(item.size,Math.max(b,a+65536));
   let r=phone?await fetch(item.url+`?slice=${a}-${end-1}`):await fetch(item.url,{headers:{Range:`bytes=${a}-${end-1}`}});
   if(!r.ok)throw Error('无法读取文件 '+item.name);
   let resp=await r.arrayBuffer();block=resp;cacheStart=!phone&&r.status===200?0:a;
   if(b>cacheStart+resp.byteLength)throw Error('音频文件长度不符');
   return resp.slice(a-cacheStart,b-cacheStart);
  }};
 }};
}
async function analyzeTags(f){
 let m=await tags(f);
 if(m.warning)log(m.warning);
 if(typeof MM!=='undefined'&&(!m.dur||!m.sr||!m.fields.artist.length||!m.cover||!['FLAC','WAV'].includes(m.format))){
  try{
   let {common:c,format:q,native:raw}=await MM.parseBlob(f,{duration:false,skipCovers:!!m.cover});
   if(q.duration&&isFinite(q.duration))m.dur=q.duration;
   m.codec=m.codec||q.codec||q.container||'';m.bits=m.bits||q.bitsPerSample||0;m.sr=m.sr||q.sampleRate||0;m.channels=m.channels||q.numberOfChannels||0;
   m.bitrate=q.bitrate||0;
   let pre=new Set(Object.keys(m.fields).filter(k=>m.fields[k].length));
   for(let a of Object.values(raw))for(let {id,value} of a){
    let key=lookup.get(id.toUpperCase().replace(/[\s_-]/g,''));
    if(key&&pre.has(key))continue;
    if(['string','number'].includes(typeof value)&&!m.tags.some(([k,v])=>k===id&&v===String(value)))addTag(m,id,value);
   }
   for(let k of Object.keys(aliases)){
    if(m.fields[k].length||k==='artists'&&m.fields.artist.length)continue;
    let val=({albumArtist:c.albumartist,track:c.track?.no,disc:c.disk?.no})[k]??c[k];
    for(let v of [val].flat())if(typeof v==='string'||typeof v==='number')m.fields[k].push(String(v));
   }
   if(!m.cover&&c.picture?.length)picture(m,c.picture[0].data,3);
   if(!m.fields.lyrics.length&&c.lyrics?.[0]?.text)m.fields.lyrics.push(c.lyrics[0].text);
  }catch(e){log(f.name+' · '+e.message)}
 }
 return m;
}
