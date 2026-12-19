
'use strict';
const {artistRequest}=require('./cover-search.cjs');
const clean=(v,n=110)=>String(v??'').normalize('NFKC').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const normalized=v=>clean(v).toLowerCase().replace(/[\s._,\-’'·]+/g,'');
const validId=s=>/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s);
const nameSafe=s=>s&&!/^(?:[a-z]:[\\/]|\\\\|file:|https?:\/\/)|[?#]/i.test(s);
const memo=new Map();
function url(base,params){
 const u=new URL(base);u.search=new URLSearchParams(params);return u;
}
async function queryArtist(payload){
 const q=clean(payload?.name),mbid=validId(payload?.mbid)?payload.mbid:'';
 if(!nameSafe(q))return {candidates:[],error:'请输入艺人名'};
 const k=normalized(q)+'|'+mbid;
 const previous=memo.get(k);if(previous&&Date.now()-previous.at<600000)return previous.result;
 const failures=new Set(),mb='MusicBrainz',dz='Deezer';
 async function read(uri,service){
  try{return await artistRequest(uri,service)}
  catch(e){failures.add(service+(e.status?' '+e.status:''));return null}
 }
 const exact=s=>normalized(s)===normalized(q);
 const results=await read(url('https://api.deezer.com/search/artist',{q,limit:6}),dz);
 const named=(results?.data||[]).filter(o=>o.name&&/^\d+$/.test(String(o.id)));
 let profiles=named.filter(o=>exact(o.name)).slice(0,3);
 if(!profiles.length)profiles=named.slice(0,3);
 const identity=mbid?null:await read(url('https://musicbrainz.org/ws/2/artist/',{query:'artist:"'+q.replace(/["\\]/g,'\\$&')+'"',fmt:'json',limit:5}),mb);
 const matches=(identity?.artists||[]).filter(p=>validId(p.id)&&(exact(p.name)||p.aliases?.some(x=>exact(x.name))));
 const id=mbid||matches[0]?.id;
 const details=id?await read(url('https://musicbrainz.org/ws/2/artist/'+id,{inc:'aliases+artist-rels+url-rels',fmt:'json'}),mb):null;
 const person=details||matches[0],relations=person?.relations||[];
 const refs=relations.map(r=>r.url?.resource||'');
 const deezer=refs.map(s=>s.match(/deezer\.com\/(?:[a-z]{2}\/)?artist\/(\d+)/i)?.[1]).find(Boolean);
 const wd=refs.map(s=>s.match(/wikidata\.org\/wiki\/(Q\d+)/i)?.[1]).find(Boolean);
 const linked=profiles.find(o=>String(o.id)===deezer);
 if(linked)profiles=[linked,...profiles.filter(p=>p!==linked)];
 const rows=[];
 for(const p of profiles){
  const albums=await read('https://api.deezer.com/artist/'+p.id+'/albums?limit=80',dz);
  const songs=await read('https://api.deezer.com/artist/'+p.id+'/top?limit=60',dz);
  let photo=null;
  if(p.picture_big&&!p.picture_big.includes('/00000000000000000000000000000000/'))photo=await read(p.picture_big,'Deezer 图片');
  rows.push({name:clean(p.name),dz:String(p.id),photo,discs:(albums?.data||[]).map(a=>clean(a.title,180)).filter(Boolean),
   works:(songs?.data||[]).map(x=>({title:clean(x.title,180),album:clean(x.album?.title,180),others:(x.contributors||[]).map(p=>clean(p.name))})),albumCount:Number(p.nb_album)||0});
 }
 function info(m,full){
  const members=full?relations.filter(r=>r.artist?.name&&/member of band|subgroup|is person/i.test(r.type||'')).map(r=>clean(r.artist.name)):[];
  const aliases=[...new Set((m.aliases||[]).filter(a=>a.type!=='Search hint').map(a=>clean(a.name)).filter(x=>x&&normalized(x)!==normalized(m.name)))].slice(0,10);
  return {mbid:m.id,area:clean(m['begin-area']?.name||m.area?.name||m.country),kind:clean(m.type),origin:clean(m.country),
   since:clean(m['life-span']?.begin),until:clean(m['life-span']?.end),description:clean(m.disambiguation,200),members:[...new Set(members)].slice(0,12),aliases};
 }
 if(person){
  const meta=info(person,true);
  let target=rows.find(p=>p.dz===deezer);
  if(!target&&!deezer&&!mbid&&profiles.length===1&&matches.length===1&&exact(rows[0]?.name)&&exact(person.name))target=rows[0];
  if(!target){target={name:clean(person.name),works:[],discs:[]};rows.push(target)}
  Object.assign(target,meta);
  if(wd)target.wd=wd;
  for(const m of matches.slice(1,4))rows.push({name:clean(m.name),...info(m,false),works:[],discs:[]});
 }
 // Resolve by catalogue IDs. An exact page title alone can still be a namesake.
 const primary=rows.find(x=>x.wd)||rows.find(x=>mbid&&x.mbid===mbid)||(rows.length===1&&exact(rows[0].name)?rows[0]:null);
 if(primary&&nameSafe(primary.name)){
  let english,entityId=primary.wd;
  const summary=(language,title)=>read('https://'+language+'.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(title.replace(/ /g,'_')),'Wikipedia');
  if(!entityId){
   english=await summary('en',primary.name);
   if(english?.type==='standard')entityId=english.wikibase_item;
  }
  if(/^Q\d{1,13}$/.test(entityId||'')){
   const record=(await read('https://www.wikidata.org/wiki/Special:EntityData/'+entityId+'.json','Wikidata'))?.entities?.[entityId];
   const ids=k=>(record?.claims?.[k]||[]).filter(x=>x.rank!=='deprecated').map(x=>x.mainsnak?.datavalue?.value);
   const musicIds=ids('P434'),catalogueIds=ids('P2722');
   const mbMatch=primary.mbid&&musicIds.includes(primary.mbid),dzMatch=primary.dz&&catalogueIds.includes(primary.dz);
   const conflict=primary.mbid&&musicIds.length&&!mbMatch||primary.dz&&catalogueIds.length&&!dzMatch;
   if(!conflict&&(primary.wd===entityId||mbMatch||dzMatch)){
    primary.wd=entityId;
    const zh=record?.sitelinks?.zhwiki?.title,en=record?.sitelinks?.enwiki?.title;
    const local=clean(record?.labels?.zh?.value);
    if(local&&normalized(local)!==normalized(primary.name))primary.aliases=[...new Set([local,...(primary.aliases||[])])];
    const fact=clean(record?.descriptions?.zh?.value,130);
    if(fact)primary.description=fact;
    for(const [lang,title] of [['zh',zh],['en',en||primary.name]]){
     if(!nameSafe(title)||title.length>180)continue;
     const wiki=lang==='en'&&english?.wikibase_item===entityId?english:await summary(lang,title);
     if(wiki?.wikibase_item!==entityId||wiki.type!=='standard'||!wiki.extract)continue;
     const body=clean(wiki.extract,2000);
     primary.bio=body.length>640?body.slice(0,630).replace(/[^。！？.!?]*$/,'')||body.slice(0,629)+'…':body;
     primary.wiki=clean(wiki.titles?.canonical||title,180);primary.language=lang;break;
    }
   }
  }
 }
 const result={candidates:rows,warnings:[...failures],ambiguous:named.filter(o=>exact(o.name)).length>1||matches.length>1};
 if(!rows.length&&failures.size)result.error='艺人资料服务暂时不可用，请稍后重试';
 if(rows.length&&!failures.size){memo.set(k,{at:Date.now(),result});if(memo.size>18)memo.delete(memo.keys().next().value)}
 return result;
}
function artistLink(kind,id){
 if(kind==='mb'&&validId(id))return 'https://musicbrainz.org/artist/'+id;
 if(kind==='dz'&&/^\d{1,20}$/.test(id))return 'https://www.deezer.com/artist/'+id;
 if(kind==='wd'&&/^Q\d{1,13}$/.test(id))return 'https://www.wikidata.org/wiki/'+id;
 if(['wiki','zhwiki'].includes(kind)&&nameSafe(id)&&id.length<=180&&!/^[.]+$/.test(id))return 'https://'+(kind==='zhwiki'?'zh':'en')+'.wikipedia.org/wiki/'+encodeURIComponent(id);
 if(kind==='licence')return 'https://creativecommons.org/licenses/by-sa/4.0/';
}
module.exports={queryArtist,artistLink};
