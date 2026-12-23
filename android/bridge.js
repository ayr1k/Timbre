(()=>{
 const pending=new Map();let seq=0;
 const call=(op,...args)=>new Promise((resolve,reject)=>{
  const n=++seq;pending.set(n,{resolve,reject});
  try{TimbreHost.call(n,op,JSON.stringify(args))}catch(e){pending.delete(n);reject(e)}
 });
 window.timbreReply=([id,value,error])=>{const p=pending.get(id);pending.delete(id);if(p)error?p.reject(Error(error)):p.resolve(value)};
 const decode=s=>s?Uint8Array.from(atob(s),c=>c.charCodeAt(0)):null;
 const json=async url=>JSON.parse(await call('lookup','json',url));
 const picture=async url=>decode(await call('lookup','image',url));
 const api=async (name,q,limit)=> (await json('https://api.deezer.com/'+name+'?'+q+'&limit='+limit)).data||[];
 const enc=encodeURIComponent;
 let musicRequest=Promise.resolve();
 const brain=query=>{
  const result=musicRequest.then(()=>json('https://musicbrainz.org/ws/2/'+query));
  musicRequest=result.catch(()=>{}).then(()=>new Promise(ok=>setTimeout(ok,1150)));return result;
 };
 async function lookupCover({releaseId,artist,album,provider}){
  let found=[],picks=[];
  try{
   if(provider==='deezer'){
    for(const a of await api('search/album','q='+enc(artist+' '+album),4))if(a.cover_xl)picks.push({id:String(a.id),source:'Deezer',artist:a.artist.name,artists:[a.artist.name],title:a.title,url:a.cover_xl});
   }else{
    const cover='https://coverartarchive.org/';
    if(/^[0-9a-f-]{36}$/i.test(releaseId))picks.push({direct:true,source:'Cover Art Archive',title:album,artist,artists:[artist],url:cover+'release/'+releaseId+'/front-1200'});
    if(artist&&album){
     const result=await brain('release-group/?fmt=json&limit=4&query='+enc('releasegroup:"'+album+'" AND artist:"'+artist+'"'));
     for(const a of result['release-groups']||[]){
      const names=(a['artist-credit']||[]).map(p=>p.name);picks.push({id:a.id,title:a.title,artist:names.join(' / '),artists:names,source:'Cover Art Archive',url:cover+'release-group/'+a.id+'/front-1200'});
     }
    }
   }
  }catch{if(!picks.length)return {found,error:'暂时无法查询封面',retryAt:Date.now()+120000}}
  for(const p of picks)try{found.push({...p,data:await picture(p.url)});if(p.direct)break}catch{}
  return {found};
 }
 async function lookupArtist({name,mbid}){
  const candidates=[],warnings=[];
  if(mbid)try{
   const a=await brain('artist/'+enc(mbid)+'?fmt=json&inc=aliases');
   if(a.id===mbid)candidates.push({mbid,name:a.name,kind:a.type,area:a.area?.name,description:a.disambiguation,since:a['life-span']?.begin,aliases:a.aliases?.map(x=>x.name)});
  }catch{warnings.push('MusicBrainz 暂时不可用')}
  try{
   for(const a of await api('search/artist','q='+enc(name),3)){
    const p={dz:String(a.id),name:a.name,discs:[],works:[]};
    try{const top=await api('artist/'+a.id+'/top','index=0',40);
     p.discs=top.map(t=>t.album?.title).filter(Boolean);p.works=top.map(t=>({title:t.title,album:t.album?.title,others:(t.contributors||[]).map(c=>c.name)}));
    }catch{}
    if(a.picture_big)try{p.photo=await picture(a.picture_big)}catch{}
    candidates.push(p);
   }
  }catch{warnings.push('Deezer 暂时不可用')}
  return {candidates,warnings,ambiguous:candidates.filter(x=>x.name?.toLowerCase()===name.toLowerCase()).length>1,error:!candidates.length?warnings[0]:''};
 }
 async function searchLyrics(id,title,artist){
  try{
   const hits=await json('https://lrclib.net/api/search?track_name='+enc(title)+(artist?'&artist_name='+enc(artist):''));
   return {rows:hits.slice(0,24).map(r=>({key:String(r.id),title:r.trackName,artist:r.artistName,album:r.albumName,duration:r.duration,instrumental:r.instrumental,synced:r.syncedLyrics||'',plain:r.plainLyrics||''}))};
  }catch{return {retry:60000,status:0}}
 }
 const job=(op,data)=>call('fileJob',op,op==='push'?{...data,bytes:asBase64(data.bytes)}:data);
 async function download(name,b){
  const format=name.split('.').pop(),token=await job('start',{name:safeFile(name.slice(0,-1-format.length)),format});
  if(!token)return false;
  try{
   for(let i=0;i<b.size;i+=524288)await job('push',{token,bytes:new Uint8Array(await b.slice(i,i+524288).arrayBuffer())});
   await job('finish',{token});return true;
  }catch(e){await job('cancel',{token}).catch(()=>{});throw e}
 }
 window.native={
  platform:'android',boot:first=>call('boot',first),choose:folder=>call('choose',folder),
  setupFolders:(op,paths)=>op==='choose'?call('folder'):call('acceptFolders',paths),
  disconnect:p=>call('disconnect',p),forget:id=>call('forget',id),aux:async(...a)=>decode(await call('aux',...a)),
  lyricRead:async(...a)=>{const row=await call('lyricRead',...a);return row?{...row,bytes:decode(row.bytes)}:null},
  lyricWrite:(...a)=>call('lyricWrite',...a),lyricSearch:searchLyrics,coverLookup:lookupCover,artistLookup:lookupArtist,
  artistOpen:(...a)=>call('source',...a),files:f=>window.timbreFiles=f,warning:()=>{},
  saveMusic:tracks=>call('saveMusic',{tracks}),cancelCopy:()=>call('cancelCopy'),
  route:()=>call('route'),nowPlaying:obj=>call('now',obj),ready:()=>call('ready'),
  linkJob:(op,o)=>call(op,o),fileJob:job,download,convert:async()=>{throw Error('此设备不支持该音频编码')},
  export:(ids,name)=>download(name+'.m3u8',new Blob(['#EXTM3U\n'+ids.map(i=>get(i).name).join('\n')]))
 };
})();
