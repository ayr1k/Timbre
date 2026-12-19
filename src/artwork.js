
// Artwork is a separate presentation layer. Never write a change back to audio or cached tags.
const artMin=()=>Number(S.coverMin)||480;
const side=a=>a?Math.min(a.w,a.h):0;
const artSize=a=>a?`${a.w} × ${a.h}`:'无封面';
const artKey=t=>'cover@'+t.id;
const artNorm=s=>String(s||'').normalize('NFKC').trim().toLocaleLowerCase().replace(/[\s.,'’"“”·:：-]+/g,'');
const releaseArtist=t=>t.credits.albumArtist[0]||t.artist[0]||'';
const family=t=>t.album&&releaseArtist(t)?[artNorm(t.album),artNorm(releaseArtist(t)),t.year].join('|'):'';
const familyTracks=t=>family(t)?collection.filter(x=>family(x)===family(t)):[t];
const coverFile=t=>t.picture?.blob;
const lookupAlbum=t=>(t.album||'').replace(/\s*\[(explicit|clean)\]\s*$/i,'').trim();
const musicId=t=>t.m.tags.find(([k])=>/^(?:TXXX:)?MUSICBRAINZ[_ ]?ALBUM[_ ]?ID$/i.test(k))?.[1]||'';
const coverRev=t=>[t.rev,t.album,releaseArtist(t),artMin(),!!S.coverBackup,musicId(t)].join('|');
function imageBlob(data){
 if(data instanceof Blob)return data;
 let type=data[0]===255?'image/jpeg':data[0]===137?'image/png':data[0]===71?'image/gif':'image/webp';
 return new Blob([data],{type});
}
function sampleImage(bitmap,n){
 const c=D.createElement('canvas');c.width=c.height=n;
 const p=c.getContext('2d',{willReadFrequently:true});
 p.imageSmoothingQuality='high';p.fillStyle='#202124';p.fillRect(0,0,n,n);p.drawImage(bitmap,0,0,n,n);
 return p.getImageData(0,0,n,n).data;
}
function featureMap(bytes,n){
 const luma=new Float32Array(n*n);
 let total=0,sq=0,edge=0;
 for(let i=0;i<luma.length;i++){
  const v=bytes[i*4]*.299+bytes[i*4+1]*.587+bytes[i*4+2]*.114;
  luma[i]=v;total+=v;sq+=v*v;
 }
 for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
  const i=y*n+x;edge+=(4*luma[i]-luma[i-1]-luma[i+1]-luma[i-n]-luma[i+n])**2;
 }
 return {mean:total/luma.length,sd:Math.sqrt(Math.max(0,sq/luma.length-(total/luma.length)**2)),edge:Math.sqrt(edge)/(n-2)};
}
async function readArt(input,source){
 const blob=imageBlob(input);
 if(!blob.size||blob.size>24*1024*1024)throw Error('请选择 24 MB 以内的图片');
 const head=new Uint8Array(await blob.slice(0,16).arrayBuffer());
 if(!((head[0]===255&&head[1]===216)||(head[0]===137&&head[1]===80)||ascii(head,0,3)==='GIF'||ascii(head,8,4)==='WEBP'))throw Error('支持 JPG、PNG、WebP 或 GIF 图片');
 const bitmap=await createImageBitmap(blob);
 try{
  const {width:w,height:h}=bitmap;
  if(!w||!h||w*h>48e6)throw Error('图片过大，请使用 4800 万像素以内的图片');
  const pixels=sampleImage(bitmap,24),stats=featureMap(pixels,24),detail=featureMap(sampleImage(bitmap,128),128);
  return {blob,w,h,pixels,...stats,soft:detail.sd>14&&detail.edge<2.3,source,color:await artInfo(blob)};
 }finally{bitmap.close()}
}
// A visual score, not a probability. Uniform artwork has too little structure for an auto-match.
function compareArt(a,b){
 if(!a?.pixels||!b?.pixels||a.sd<5||b.sd<5)return null;
 let cov=0,delta=0,edgeA=0,edgeB=0,edgeAB=0;
 const l=(p,i)=>p[i]*.299+p[i+1]*.587+p[i+2]*.114;
 for(let i=0;i<a.pixels.length;i+=4){
  let x=l(a.pixels,i),y=l(b.pixels,i);
  cov+=(x-a.mean)*(y-b.mean);
  for(let j=0;j<3;j++)delta+=(a.pixels[i+j]-b.pixels[i+j])**2;
  for(let d of [4,96])if((d===4&&i%96)||(d===96&&i>=96)){
   let u=x-l(a.pixels,i-d),v=y-l(b.pixels,i-d);
   edgeA+=u*u;edgeB+=v*v;edgeAB+=u*v;
  }
 }
 const structure=clip(cov/(576*a.sd*b.sd),0,1),gradient=clip(edgeAB/Math.max(1,Math.sqrt(edgeA*edgeB)),0,1);
 const colors=clip(1-Math.sqrt(delta/1728)/100,0,1);
 return Math.round(100*(.44*structure+.26*gradient+.30*colors));
}
function concern(a){
 if(!a)return '缺少封面';
 if(side(a)<artMin())return '分辨率偏低';
 if(a.soft)return '可能模糊';
 if(Math.max(a.w,a.h)>1.32*side(a))return '比例偏长';
 return '';
}
const needsArt=t=>!t.protectedArt&&!!concern(t.picture);
function setPicture(t,art){
 if(t.picture===art)return;
 const old=t.art;t.picture=art;t.art=art?URL.createObjectURL(art.blob):'';t.color=art?.color||null;
 if(old)setTimeout(()=>URL.revokeObjectURL(old),1800);
}
async function readTrackArt(t,cached,aux){
 let info=cached?.embedded||null,broken=!!cached?.broken;
 if(!info&&t.m.cover&&!broken)try{
  const {blob,...rest}=await readArt(t.m.cover,'文件内嵌');info=rest;
 }catch{broken=true}
 t.embedded=info?{...info,blob:t.m.cover}:null;t.broken=broken;
 const record=await storeDB('extra',artKey(t)).catch(()=>null);
 t.record=record?.manual||record?.pin||record?.rev===t.rev?record:null;
 t.protectedArt=!!(t.record?.manual||t.record?.pin);
 t.local=t.embedded;
 if(!N){
  const dir=(t.path||'').replace(/[^\\/]*$/,'').toLowerCase(),stem=dir+fileStem(t.name);
  t.webArt=cached?.webArt;
  if(aux.size)for(const key of [stem,dir+'cover',dir+'folder',dir+'front']){
   let file=['.jpg','.jpeg','.png','.webp'].map(ext=>aux.get(key+ext)).find(Boolean);
   if(file){try{t.webArt=await readArt(file,key===stem?'同名图片':'文件夹图片');break}catch{}}
  }
 }
 setPicture(t,t.record?.image||t.local);
 return {embedded:info,broken,webArt:t.webArt};
}
function qualifies(base,art){
 if(!art||side(art)<artMin()||art.soft||Math.max(art.w,art.h)>side(art)*1.16)return false;
 if(!base)return true;
 return side(art)>side(base)&&compareArt(base,art)>=90;
}
async function findLocalArt(){
 const folders=new Map(),albums=new Map(),directory=t=>(t.path||'').replace(/[^\\/]*$/,'');
 for(const t of collection){
  const folder=directory(t),key=family(t);
  if(!folders.has(folder))folders.set(folder,new Set());
  folders.get(folder).add(key||t.id);
  const a=t.embedded;
  if(key&&a&&!concern(a)&&side(a)>side(albums.get(key)))albums.set(key,a);
 }
 const cache=new Map();
 async function disk(t,mode){
  const k=mode==='folder'?directory(t):t.id;
  if(cache.has(k))return cache.get(k);
  let image=null;
  try{let data=await N.aux(t.id,mode);if(data)image=await readArt(data,mode==='folder'?'文件夹图片':'同名图片')}catch{}
  cache.set(k,image);return image;
 }
 for(const t of collection){
  let base=t.embedded,best=base;
  t.related=null;
  if(concern(base)&&!t.protectedArt){
   let near=albums.get(family(t));
   let options=[near?{...near,source:'同专辑曲目'}:null];
   if(N)options.push(await disk(t,'named'));
   else if(t.webArt?.source==='同名图片')options.push(t.webArt);
   if(folders.get(directory(t)).size===1)options.push(N?await disk(t,'folder'):t.webArt);
   for(let img of options){
    if(!img||side(img)<=side(best))continue;
    if(!base||qualifies(base,img))best=img;
    else if(!t.related||side(img)>side(t.related))t.related=img;
   }
  }
  t.local=best;
  setPicture(t,t.record?.pin?base:t.record?.image||best);
 }
 if(current)theme();
}

function refreshSessionArt(){
 const t=current;if(!t||setRun||!('mediaSession'in navigator))return;
 try{navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:label(t),album:t.album,artwork:t.art?[{src:t.art,type:coverFile(t).type}]:[]})}catch{}
}
function updateArtViews(){
 theme();refreshSessionArt();
 if(choice||!by('menu').hidden){clearTimeout(refreshArtTimer);refreshArtTimer=setTimeout(updateArtViews,800);return}
 if(view!=='studio'&&view!=='visual')renderPage();
 dock();
}
let refreshArtTimer;
function storeArtRows(rows){
 if(!dbHandle)return Promise.reject(Error('本地存储不可用，无法保存封面'));
 return new Promise((resolve,reject)=>{
  const tx=dbHandle.transaction('extra','readwrite'),table=tx.objectStore('extra');
  tx.oncomplete=resolve;tx.onabort=()=>reject(Error('没有保存封面，请检查剩余空间'));
  try{for(let [t,record] of rows){record?table.put(record,artKey(t)):table.delete(artKey(t));table.delete('review@'+t.id)}}
  catch(e){tx.abort();reject(e)}
 });
}
let writes=Promise.resolve();
function applyArt(tracks,image,kind,score){
 const run=async()=>{
  const rows=tracks.filter(t=>get(t.id)===t&&(kind!=='auto'||(needsArt(t)&&!t.protectedArt&&S.coverOnline))).map(t=>[t,kind==='reset'?null:kind==='original'?{pin:true,rev:t.rev}:{manual:kind==='manual',rev:t.rev,image,score}]);
  if(!rows.length)return false;
  await storeArtRows(rows);
  for(const [t,record] of rows){
   t.record=record;t.protectedArt=!!(record?.manual||record?.pin);t.review='';t.artStatus='';t.lastLookup=null;
   setPicture(t,record?.pin?t.embedded:record?.image||t.local);
  }
  if(kind==='reset')await findLocalArt();
  updateArtViews();return true;
 };
 const job=writes.then(run);writes=job.catch(()=>{});return job;
}
function coverTerms(t){
 return {album:lookupAlbum(t),artist:releaseArtist(t),releaseId:musicId(t)};
}
function rankCovers(t,images){
 const original=t.local;
 const picks=images.map(image=>{
  const score=compareArt(original,image);
  const exact=!!image.direct||!!(t.album&&artNorm(image.title)===artNorm(lookupAlbum(t))&&image.artists?.some(s=>artNorm(s)===artNorm(releaseArtist(t))));
  return {image,score,exact,better:qualifies(original,image)};
 }).sort((a,b)=>(b.score??-1)-(a.score??-1)||+b.exact-+a.exact||side(b.image)-side(a.image));
 let best=picks.find(x=>x.exact&&x.better&&(original?x.score>=90:x.image.direct));
 if(best&&original&&picks.some(x=>x!==best&&x.score>best.score))best=null;
 return {picks,best};
}
const coverCache=new Map();
const lookupKey=terms=>JSON.stringify(terms);
const backupTerms=terms=>({album:terms.album,artist:terms.artist,releaseId:'',provider:'deezer'});
const retryTime=at=>new Date(at).toLocaleTimeString('zh-CN',{hour12:false});
function trimArtCache(){
 let bytes=0;
 for(const [k,item] of [...coverCache.entries()].reverse()){
  bytes+=item.size||0;
  if(bytes>48*1024*1024||Date.now()-item.at>15*60000||coverCache.size>48&&k===coverCache.keys().next().value)coverCache.delete(k);
 }
}
async function fetchArt(terms){
 if(!N?.coverLookup)return {images:[],error:'联网搜索仅在桌面版可用'};
 const key=lookupKey(terms),cached=coverCache.get(key);
 const recent=cached&&Date.now()-cached.at<15*60000;
 if(recent&&(!cached.retryAt||cached.retryAt>Date.now()))return cached.job;
 const job=(async()=>{
  const result=await N.coverLookup(terms);
  if(!result.deferred&&(result.error||result.partial)){
   log(['封面',result.service||'查询',result.status?'HTTP '+result.status:result.error||result.reason,result.retryAt?'下次可查 '+retryTime(result.retryAt):''].filter(Boolean).join(' · '));
  }
  let images=[];
  for(const {data,...meta} of result.found){
   try{
    const image={...meta,...await readArt(data,meta.source||'Cover Art Archive')};
    if(!images.some(a=>compareArt(a,image)===100&&side(a)===side(image)))images.push(image);
   }catch{log('跳过无法显示的候选图片')}
  }
  return {images,error:result.error,partial:result.partial||result.found.length>0&&!images.length,reason:result.reason,retryAt:result.retryAt,service:result.service,status:result.status,deferred:result.deferred};
 })().catch(()=>({images:[],error:'未能取得候选封面，请稍后重试'})).then(data=>{
  if(!recent||!cached.partial||!(data.error||data.partial))return data;
  const images=[...data.images];
  for(const image of cached.partial){
   if(images.length>=4)break;
   if(!images.some(a=>a.id===image.id&&a.source===image.source||compareArt(a,image)===100&&side(a)===side(image)))images.push(image);
  }
  return {...data,images,partial:true,reason:data.reason||data.error,error:undefined};
 });
 const item={at:Date.now(),job};coverCache.set(key,item);
 const data=await job;
 if(coverCache.get(key)===item){
  if((data.error||data.partial)&&!data.images.length)coverCache.delete(key);
  else{
   if(data.partial){item.partial=data.images;item.retryAt=data.retryAt||Date.now()+3000}
   item.size=data.images.reduce((n,image)=>n+image.blob.size,0);trimArtCache()
  }
 }
 return data;
}
async function requestAlbum(terms,canUseBackup){
 const primary=await fetchArt(terms);
 if(primary.images.length||!terms.album||!terms.artist||terms.provider==='deezer'||!canUseBackup())return {...primary,terms};
 const secondaryTerms=backupTerms(terms),secondary=await fetchArt(secondaryTerms);
 if(secondary.images.length||(!primary.retryAt&&!secondary.error))return {...secondary,terms:secondaryTerms};
 const first=primary.retryAt&&(!secondary.retryAt||primary.retryAt<=secondary.retryAt);
 return first?{...primary,terms}:{...secondary,terms:secondaryTerms};
}
function artMessage(t,result,rank){
 if(result.error)return result.error+'。可换来源或选择本地图片。';
 if(!result.images.length)return '未找到可用封面。可以修改专辑或艺人名重试，或选择本地图片。';
 if(!t.local&&!rank.best)return '缺少原图，无法比对。请从候选中选择，或添加本地图片。';
 if(result.partial)return '部分图片下载失败，已保留原图。可自行选择候选或本地图片。';
 if(!rank.best){
  if(rank.picks[0]?.score>=90&&!rank.picks[0].exact)return '最相似的图片来自其他发行版本。已保留原图，请手动确认。';
  if(rank.picks.some(p=>p.score>=90&&p.exact))return '找到了相似图片，但清晰度没有明显提升。已保留原图，可手动选择。';
  if(rank.picks.every(p=>p.score===null))return '原图细节不足，无法可靠比对。已保留原图，请手动选择。';
  return '没有高匹配的高清封面，已保留原图。请自行选择候选图或添加本地图片。';
 }
 return rank.best.score!=null?`最佳匹配 ${rank.best.score} 分，选择图片可预览。`:'匹配到文件中的 MusicBrainz 发行 ID。';
}

let scanArt=0,coverTimer,coverProgress='',reviewTimer,coverActive=false;
function updateShelf(){
 if(openPanel!=='covers'||choice||!by('menu').hidden)return;
 clearTimeout(reviewTimer);reviewTimer=setTimeout(()=>{if(openPanel==='covers'&&!choice)showPanel('covers')},100);
}
function scheduleCovers(force=false){
 clearTimeout(coverTimer);
 const token=++scanArt,active=()=>S.coverOnline&&token===scanArt;
 coverProgress='';coverActive=false;
 for(const t of collection)if(t.artStatus==='待重试'){t.review='';t.artStatus=''}
 if(!N||!S.coverOnline)return;
 coverActive=true;
 const queue=[];
 let changed=0,pending=0,failed=0,done=0,total=0,consecutive=0,lastIssue='';
 const validRow=row=>get(row.t.id)===row.t&&row.t.record===row.record&&needsArt(row.t)&&row.rev===coverRev(row.t);
 const refresh=()=>{if(active())updateShelf()};
 const later=(fn,ms)=>{coverTimer=setTimeout(()=>fn().catch(e=>{
  if(!active())return;
  coverActive=false;warn(e);coverProgress='检查未完成，可重新查找';refresh();
 }),Math.max(0,Math.min(2147483000,ms)))};
 async function prepare(){
  const grouped=new Map();
  for(const t of collection){
   if(!active())return;
   if(!needsArt(t))continue;
   const rev=coverRev(t),record=t.record;
   const last=force?null:await storeDB('extra','review@'+t.id).catch(()=>null);
   if(!active())return;
   if(!validRow({t,rev,record}))continue;
   if(last?.complete&&last.rev===rev&&Date.now()<last.expires){
    t.review=last.message;t.artStatus='待确认';t.lastLookup=last.terms;continue;
   }
   const terms=coverTerms(t);
   if(!terms.releaseId&&(!terms.album||!terms.artist)){
    t.review='缺少专辑或艺人，请补充搜索条件或添加本地图片。';t.artStatus='待确认';pending++;continue;
   }
   const k=lookupKey(terms);
   if(!grouped.has(k))grouped.set(k,{terms,rows:[],tries:0,at:0});
   grouped.get(k).rows.push({t,rev,record});
  }
  queue.push(...grouped.values());total=queue.length;
  await step();
 }
 async function step(){
  while(active()&&queue.length){
   // Give unseen albums the next available request slot after a provider cooldown.
   const now=Date.now();
   let i=queue.findIndex(job=>!job.tries&&job.at<=now);
   if(i<0)i=queue.findIndex(job=>job.at<=now);
   if(i<0){
    const first=queue.reduce((a,b)=>a.at<=b.at?a:b);
    coverProgress=`${first.reason} · ${retryTime(first.at)} 自动重试 · 剩 ${queue.length} 张专辑`;
    refresh();later(step,first.at-Date.now()+100);return;
   }
   const [job]=queue.splice(i,1);
   job.rows=job.rows.filter(validRow);
   if(!job.rows.length){done++;continue}
   coverProgress=`正在${job.tries?'重试':'查找'} ${done+1} / ${total} 张专辑 · 已更新 ${changed} 首`;refresh();
   const result=await requestAlbum(job.terms,()=>active()&&S.coverBackup&&job.rows.some(validRow));
   if(!active())return;
   if(result.terms?.provider==='deezer'&&result.images.length)log('封面 · 主来源未返回图片，已取得 Deezer 候选');
   if(result.retryAt&&!result.deferred)consecutive++;
   else if(!result.error&&!result.partial)consecutive=0;
   if(result.retryAt&&job.tries<3&&consecutive<6){
    if(!result.deferred)job.tries++;
    job.at=Math.max(Date.now()+500,result.retryAt);
    job.reason=result.error||result.reason||'下载未完成';
    for(const row of job.rows)if(validRow(row)){
     row.t.review=`${job.reason}，将在 ${retryTime(job.at)} 自动重试。`;row.t.artStatus='待重试';
    }
    queue.push(job);continue;
   }
   done++;
   for(const row of job.rows){
    if(!active())return;
    if(!validRow(row))continue;
    const {t,rev}=row;
    const rank=rankCovers(t,result.images),hit=rank.best;
    if(hit&&!result.partial&&!result.error&&!t.local?.soft){
     if(await applyArt([t],hit.image,'auto',hit.score)){changed++;log('自动改善封面 · '+t.title+' · '+(hit.score??'发行 ID'))}
    }else{
     t.review=t.local?.soft&&hit&&!result.partial?'原图可能模糊，已找到候选，请确认。':artMessage(t,result,rank);
     t.lastLookup=result.terms;
     if(result.error||result.partial){
      failed++;lastIssue=result.error||result.reason||'图片下载不完整';t.artStatus='未完成';
      await storeDB('extra','review@'+t.id,null,'delete').catch(()=>{});
     }else{
      pending++;t.artStatus='待确认';
      await cacheIt('extra','review@'+t.id,{rev,expires:Date.now()+86400000,message:t.review,complete:true,terms:result.terms});
     }
    }
    if(active()&&typeof refreshOpenArt==='function')refreshOpenArt(t,result,rank);
   }
   refresh();
  }
  if(!active())return;
  coverActive=false;
  coverProgress=`已更新 ${changed} 首　·　${failed?failed+' 首未完成':collection.filter(needsArt).length+' 首待确认'}`;
  if(failed)notify(`${lastIssue}，${failed} 首未完成。可在封面管理换来源或重新查找。`,4500);
  else if(changed||pending)notify(`${changed?'已更新 '+changed+' 首封面':''}${changed&&pending?'，':''}${pending?pending+' 首未能可靠匹配，请在设置 → 封面管理中选择图片':''}`,4800);
  refresh();
 }
 later(prepare,force?50:1100);
}

function stopCoverScan(){
 clearTimeout(coverTimer);scanArt++;coverActive=false;
 for(const t of collection)if(t.artStatus==='待重试'){t.review='';t.artStatus=''}
 coverProgress='已停止本次查找';updateShelf();
}
