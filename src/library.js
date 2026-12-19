
async function importOne(row,aux=new Map()){
 let {id,name,size,lastModified}=row;
 const old=get(id),rev=(phone?'8-':'5-')+size+'-'+lastModified;
 if(old&&old.rev===rev&&!aux.size){
  if(N?.lyricRead)await readWords(old,aux);
  return old;
 }
 let saved=await storeDB('songs',id).catch(()=>null);
 const f=row.file||remoteFile(row);
 let m=saved?.rev===rev?saved.m:await analyzeTags(f);
 let t={...row,m,external:'',rev,dur:m.dur,art:'',url:row.url||URL.createObjectURL(f)};
 applyInfo(t);await readWords(t,aux);
 const inspection=await readTrackArt(t,saved?.rev===rev?saved:null,aux);
 if(old){if(old.art)URL.revokeObjectURL(old.art);if(old.file&&old!==current)URL.revokeObjectURL(old.url)}
 lib.set(id,t);
 if(!m.warning&&(saved?.rev!==rev||aux.size))await cacheIt('songs',id,{rev,m,...inspection});
 return t;
}
function sortSongs(arr,key=S.sort,reverse=S.reverse){
 const value=t=>({title:t.title,artist:label(t),album:t.album,date:t.lastModified,duration:t.dur,count:S.counts[t.id]||0,format:t.m.format})[key];
 return [...arr].sort((a,b)=>{
  let x=value(a),y=value(b);
  return ((typeof x==='number'?x-y:sortBy(x,y))||(key==='album'?(a.disc-b.disc||a.track-b.track):0)||sortBy(a.title,b.title))*(reverse?-1:1);
 });
}
const valid=ids=>[...new Set(ids)].filter(id=>lib.has(id));
function indexLibrary(){
 collection=sortSongs([...lib.values()]);
 S.queue=valid(S.queue);
 if(!S.queue.length)S.queue=collection.map(t=>t.id);
}
function dispose(id,forget=false){
 let t=get(id);if(!t)return;
 if(phone&&t.converted)URL.revokeObjectURL(t.converted);if(t.file)URL.revokeObjectURL(t.url);if(t.art)URL.revokeObjectURL(t.art);
 lib.delete(id);S.queue=S.queue.filter(x=>x!==id);randomPool=randomPool.filter(x=>x!==id);switches=switches.filter(x=>x!==id);
 if(typeof setRun!=='undefined'&&setRun)stopSet();
 if(typeof snippet!=='undefined'&&snippet?.id===id)stopSnippet();
 if(typeof setBuffers!=='undefined'){setBuffers.delete(mixKey(t));setData.delete(mixKey(t))}
 if(forget){
  if(N)N.forget(id).catch(warn);
  storeDB('extra',artKey(t),null,'delete').catch(()=>{});
  storeDB('extra','review@'+t.id,null,'delete').catch(()=>{});
  for(let k of ['files','wave','songs','extra'])storeDB(k,id,null,'delete').catch(()=>{});
  S.fav=S.fav.filter(i=>i!==id);S.recent=S.recent.filter(i=>i!==id);
  for(let p of S.lists)p.ids=p.ids.filter(i=>i!==id);
  delete S.counts[id];delete S.marks[id];delete S.tweaks[id];
 }
}
function ensureCurrent(auto=false){
 let id=nowId();
 if(!lib.has(id)){
  let next=valid([S.now,...S.queue])[0];
  if(next){
   if(!S.queue.includes(next))S.queue.unshift(next);
   select(next,auto,(S.remember&&next===S.now)?S.pos:0);
  }else{
   loaded++;current=null;requested=false;audio.pause();audio.removeAttribute('src');audio.load();wave=null;theme();S.now='';S.pos=0;
  }
 }else if(current!==get(id))select(id,!audio.paused,audio.currentTime);
}
async function addBatch(data,init=false,replace=false){
 if(!data)return;
 let {items,errors=[],lyricFiles=[],playlists=[],aux=new Map(),playId}=data;
 if(data.roots)roots=data.roots;
 let firstCount=lib.size,hadAll=!lib.size||S.queue.length===lib.size;
 busy=items.length;
 let ids=new Set(),count=0;
 for(let item of items){
  ids.add(item.id);
  if(count%5===0){
   by('scan').textContent=`正在读取 ${count+1} / ${items.length}`;
   if(typeof guide!=='undefined'&&guide?.saving)$('#guide [data-a=guideNext]').textContent=by('scan').textContent;
  }
  try{
   let t=await importOne(item,aux);
   if(!N&&!init)await cacheIt('files',item.id,item);
  }catch(e){errors.push(item.name);log('读取失败 '+item.name+' · '+e.message)}
  count++;
  if(count%30===0)await wait(0);
 }
 if(replace&&N)for(let id of [...lib.keys()])if(!ids.has(id))dispose(id);
 busy=0;by('scan').textContent='';
 if(hadAll&&!init)S.queue=S.queue.concat(sortSongs([...lib.values()]).map(t=>t.id));
 indexLibrary();
 await findLocalArt();
 for(let p of playlists){
  let keys=p.ids||p.names.map(n=>collection.find(t=>t.name===n)?.id);
  if(valid(keys).length)S.lists.push({id:uid(),name:p.name,ids:valid(keys)});
  else notify('没有在曲库中找到歌单引用的文件');
 }
 for(let lrc of lyricFiles){
  let t=collection.find(t=>fileStem(t.name)===fileStem(lrc.name))||(!items.length&&lyricFiles.length===1?current:null);
  if(t){t.external=t.lyrics=lrc.text;await cacheIt('extra',t.id,{lyrics:t.external});if(t===current)lines=parseLyrics(t.lyrics)}
 }
 if(!data.noPlay&&!playId&&!init&&!replace&&items.length===1&&!playlists.length)playId=items[0].id;
 if(playId&&get(playId)){if(!S.queue.includes(playId))S.queue.unshift(playId);select(playId,true)}
 else ensureCurrent();
 if(errors.length){log(errors.join(' · '));notify(`${errors.length} 项未能读取，详情见诊断`)}
 else if(!init&&items.length)notify(replace?`已刷新 · ${lib.size} 首`:`添加了 ${Math.max(0,lib.size-firstCount)} 首歌曲`);
 else if(!init&&lyricFiles.length)notify('已读取歌词文件');
 log(`曲库 ${lib.size} 首`);save();render();scheduleCovers();if(typeof scheduleWords==='function')scheduleWords();if(typeof loadProfiles==='function')loadProfiles().catch(warn);
}
function enqueue(promise,init=false,replace=false){
 importing=importing.then(()=>promise).then(result=>addBatch(result,init,replace)).catch(e=>{by('scan').textContent='';busy=0;warn(e)});
 return importing;
}
async function webBatch(files){
 let items=[],playlists=[],lyricFiles=[],aux=new Map();
 for(let file of files){
  let name=file.name;
  if(extensions.test(name)){
   let key=[file.webkitRelativePath||name,file.size,file.lastModified].join('~');
   let sum=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
   let id=[...new Uint8Array(sum)].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('');
   items.push({id,file,name,size:file.size,path:file.webkitRelativePath||file.name,lastModified:file.lastModified});
  }else if(/\.m3u8?$/i.test(name)&&file.size<2e6){
   playlists.push({name:name.replace(/\.m3u8?$/i,''),names:(await file.text()).split(/\r?\n/).filter(s=>s&&!s.startsWith('#')).map(s=>s.split(/[/\\]/).pop())});
  }else if(/\.lrc$/i.test(name)&&file.size<1e6)lyricFiles.push({name,text:await file.text()});
  else if(/\.(jpe?g|png|webp)$/i.test(name)&&file.size<1.6e7)aux.set((file.webkitRelativePath||name).toLowerCase(),file);
 }
 return {items,playlists,lyricFiles,aux};
}
async function webDrop(entries){
 let files=[];
 async function read(e){
  if(e.isFile)files.push(await new Promise((ok,fail)=>e.file(ok,fail)));
  else if(e.isDirectory){
   let dir=e.createReader();
   for(;;){let rows=await new Promise((ok,fail)=>dir.readEntries(ok,fail));if(!rows.length)break;for(let item of rows)await read(item)}
  }
 }
 for(let e of entries)await read(e);
 return webBatch(files);
}
function choose(folder=false){if(N)enqueue(N.choose(folder));else by(folder?'folder':'picker').click()}
function exportList(ids,name){
 if(!ids.length)return notify('这里还没有歌曲');
 if(N)N.export(ids,name).then(ok=>{if(ok)notify('歌单已导出')}).catch(warn);
 else download(name+'.m3u8',new Blob(['#EXTM3U\n'+ids.map(i=>get(i)?.path).filter(Boolean).join('\n')],{type:'audio/x-mpegurl'}));
}
function addToQueue(id,next=false){
 if(!get(id)||id===nowId())return;
 S.queue=S.queue.filter(i=>i!==id);
 S.queue.splice(next?S.queue.indexOf(nowId())+1:S.queue.length,0,id);
 randomPool=randomPool.filter(i=>i!==id);if(next)randomPool.unshift(id);
 save();notify(next?'已设为下一首':'已加入队列');render();
}
function move(ids,source,target,after=false){
 if(!source||!target||source===target||!ids.includes(source)||!ids.includes(target))return;
 ids.splice(ids.indexOf(source),1);ids.splice(ids.indexOf(target)+(after?1:0),0,source);save();render();
}
function listSongs(){
 switch(view){
  case 'search':return rankSongs(keyword);
  case 'album':return sortSongs(collection.filter(t=>albumKey(t)===filter),'album',false);
  case 'artist':return artistTracks(filter).filter(t=>!roleFilter||localRole(t,filter).includes(roleFilter));
  case 'recent':return valid(S.recent).map(get);
  case 'fav':return valid(S.fav).map(get);
  case 'list':return valid(S.lists.find(p=>p.id===filter)?.ids||[]).map(get);
  case 'queue':return S.queue.map(get);
  default:return collection;
 }
}
