
'use strict';
// Only constructed HTTPS endpoints may leave the main process. No URLs or image data from the renderer.
const idRE=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const contact=(process.env.TIMBRE_MUSICBRAINZ_CONTACT||'https://github.com/ayr1k/Timbre').replace(/[^\x20-\x7e]/g,'').slice(0,100);
const ua=`Timbre/${require('../package.json').version} (${contact})`;
const clean=v=>String(v||'').normalize('NFKC').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,140);
const quote=v=>'"'+clean(v).replace(/["\\]/g,'\\$&')+'"';
const mb='MusicBrainz',caa='Cover Art Archive',dz='Deezer',cdn='Deezer 图片';
function allowed(u,service){
 if(u.protocol!=='https:'||u.username||u.password||u.port)return false;
 if(service===mb)return u.hostname==='musicbrainz.org';
 if(service===caa)return u.hostname==='coverartarchive.org'||u.hostname==='archive.org'||u.hostname.endsWith('.archive.org');
 if(service==='Wikidata')return u.hostname==='www.wikidata.org'&&/^\/wiki\/Special:EntityData\/Q\d{1,13}\.json$/.test(u.pathname)&&!u.search;
 if(service==='Wikipedia')return ['zh.wikipedia.org','en.wikipedia.org'].includes(u.hostname)&&u.pathname.startsWith('/api/rest_v1/page/summary/');
 if(service===dz)return u.hostname==='api.deezer.com'&&/^\/(?:search\/(?:artist|album)|artist\/\d+\/(?:albums|top))$/.test(u.pathname);
 return service===cdn&&/^(?:cdn-images|e-cdns-images|cdn-images-\d+)\.dzcdn\.net$/.test(u.hostname)&&/^\/images\/(?:cover|artist)\/[a-f\d]{32}\/[\w.-]+\.jpg$/i.test(u.pathname);
}
const clocks=new Map(),recent=new Map(),catalogue=new Map();
function problem(service,status,header){
 const retryable=!status||[408,425,429,500,502,503,504].includes(status);
 const busy=[429,503].includes(status);
 const error=busy?`${service} 暂时繁忙`:!status?`未能连接 ${service}`:`${service} 返回 HTTP ${status}`;
 const issue={error,service,status};
 if(retryable){
  const attempt=Math.min(5,(clocks.get(service)?.attempt||0)+1);
  const advertised=header&&(/^\d+$/.test(header.trim())?Date.now()+Number(header)*1000:Date.parse(header));
  const delay=(busy?8000:5000)*2**(attempt-1);
  issue.retryAt=Math.max(Date.now()+delay,Number.isFinite(advertised)?advertised:0);
  clocks.set(service,{issue,attempt});
 }
 return issue;
}
function cooling(service){
 const issue=clocks.get(service)?.issue;
 return issue?.retryAt>Date.now()?{...issue,deferred:true}:null;
}
async function request(url,service){
 let u=new URL(url);
 const img=service===caa||service===cdn;
 const cooldown=cooling(service);
 if(cooldown)throw cooldown;
 const delay=(clocks.get(service)?.next||0)-Date.now();
 if(delay>0)await wait(delay);
 clocks.set(service,{...clocks.get(service),next:Date.now()+(service===mb?1650:service===caa?1100:service===dz?900:200)});
 const signal=AbortSignal.timeout(img?10000:12000);
 for(let i=0;i<6;i++){
  if(!allowed(u,service))throw {service,error:'已跳过不受支持的封面来源'};
  let res;
  try{res=await fetch(u,{redirect:'manual',signal,credentials:'omit',headers:{'User-Agent':ua,Accept:img?'image/jpeg,image/png,image/webp':'application/json'}})}
  catch{throw problem(service,0)}
  if(res.status>=300&&res.status<400&&res.headers.get('location')){
   u=new URL(res.headers.get('location'),u);await res.body?.cancel();continue;
  }
  if(!res.ok&&res.status!==404){
   await res.body?.cancel();
   throw problem(service,res.status,res.headers.get('retry-after'));
  }
  const clearFailure=()=>clocks.set(service,{next:clocks.get(service)?.next});
  if(res.status===404){clearFailure();await res.body?.cancel();return null}
  const max=img?9*1024*1024:2*1024*1024;
  if(Number(res.headers.get('content-length'))>max){await res.body?.cancel();throw {service,error:'封面数据过大'}}
  let size=0,chunks=[];
  try{
   for await(const chunk of res.body){
    size+=chunk.length;if(size>max)throw {service,error:'封面数据过大'};
    chunks.push(chunk);
   }
  }catch(e){if(e.error)throw e;throw problem(service,0)}
  const data=Buffer.concat(chunks);
  if(!img){
   try{const value=JSON.parse(data.toString('utf8'));if(!value?.error)clearFailure();return value}catch{throw problem(service,502)}
  }
  if(!(data[0]===255&&data[1]===216||data.subarray(1,4).toString()==='PNG'||data.subarray(8,12).toString()==='WEBP'))throw {service,error:'候选图片格式无效'};
  clearFailure();return data;
 }
 throw {service,error:'封面服务重定向过多'};
}
async function search({album,artist,backup}){
 if(!album||!artist)return [];
 const key=JSON.stringify([backup,album,artist]),cached=catalogue.get(key);
 if(cached&&Date.now()-cached.at<600000)return cached.list;
 const picks=[];
 if(backup){
  const uri=new URL('https://api.deezer.com/search/album');
  uri.search=new URLSearchParams({q:`artist:${quote(artist)} album:${quote(album)}`,limit:5});
  const result=await request(uri,dz);
  if(result?.error)throw problem(dz,+result.error.code===4?429:502);
  for(const g of result?.data||[]){
   if(!g.title||!g.artist?.name||!g.cover_xl||!/^\d+$/.test(String(g.id)))continue;
   let url;try{url=new URL(g.cover_xl)}catch{continue}
   if(!allowed(url,cdn)||url.search||url.hash)continue;
   const name=clean(g.artist.name);
   picks.push({title:clean(g.title),artist:name,artists:[name],id:String(g.id),source:dz,url:url.href});
  }
 }else{
  const uri=new URL('https://musicbrainz.org/ws/2/release-group/');
  uri.search=new URLSearchParams({query:`releasegroup:${quote(album)} AND artistname:${quote(artist)}`,fmt:'json',limit:5});
  const data=await request(uri,mb);
  for(const g of data?.['release-groups']||[]){
   const artists=(g['artist-credit']||[]).map(c=>clean(c.name||c.artist?.name)).filter(Boolean);
   if(!idRE.test(g.id)||!g.title||!artists.length)continue;
   picks.push({kind:'release-group',id:g.id,title:clean(g.title),artist:artists.join(' / '),artists,year:clean(g['first-release-date']).slice(0,4),source:caa});
  }
 }
 catalogue.set(key,{at:Date.now(),list:picks});
 if(catalogue.size>60)catalogue.delete(catalogue.keys().next().value);
 return picks;
}
async function task(q){
 const key=JSON.stringify(q),cached=recent.get(key);
 if(cached&&Date.now()-cached.at<600000)return cached.value;
 const blocker=cooling(q.backup?cdn:caa);
 if(blocker)throw blocker;
 const matches=[],found=[];
 if(!q.backup&&idRE.test(q.releaseId))matches.push({kind:'release',id:q.releaseId,title:q.album,artist:q.artist,artists:[q.artist],direct:true,source:caa});
 let issue=null;
 try{matches.push(...await search(q))}
 catch(e){if(!matches.length)throw e;issue=e}
 for(const {url,...p} of matches.slice(0,5)){
  if(found.length>=4)break;
  try{
   const base=`https://coverartarchive.org/${p.kind}/${p.id}/front-`;
   let data=url?await request(url,cdn):await request(base+'1200',caa);
   if(!data&&p.direct)data=await request(base+'500',caa);
   if(data)found.push({...p,data});
  }catch(e){issue=e;if(e.retryAt)break}
 }
 if(issue){
  if(!found.length)throw issue;
  return {found,partial:true,service:issue.service,status:issue.status,retryAt:issue.retryAt,reason:issue.error};
 }
 const value={found};
 recent.set(key,{at:Date.now(),value});
 let size=0;
 for(const [k,item] of [...recent.entries()].reverse()){
  size+=item.value.found.reduce((n,x)=>n+x.data.length,0);
  if(size>25e6||Date.now()-item.at>600000)recent.delete(k);
 }
 if(recent.size>30)recent.delete(recent.keys().next().value);
 return value;
}
let chain=Promise.resolve();
function lookupCover(payload){
 const backup=payload?.provider==='deezer';
 const q={artist:clean(payload?.artist),album:clean(payload?.album),releaseId:!backup&&idRE.test(payload?.releaseId)?payload.releaseId:'',backup};
 if(!q.releaseId&&(!q.album||!q.artist))return Promise.resolve({error:'请填写专辑和艺人名称',found:[]});
 if([q.album,q.artist].some(x=>/^[a-z]:[\\/]|^\\\\|^file:|^https?:\/\//i.test(x)))return Promise.resolve({error:'请使用名称查询，不要填写路径',found:[]});
 const result=chain.then(()=>task(q)).catch(e=>({found:[],...(e.error?e:{error:'未能读取封面服务的响应'})}));
 chain=result.then(()=>{});return result;
}
function artistRequest(url,provider){
 const result=chain.then(()=>request(url,provider));
 chain=result.catch(()=>{});return result;
}
module.exports={lookupCover,artistRequest};
