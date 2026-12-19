
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const limit=512*1024;
function lyricFiles(catalog,version){
 const pinned=new WeakMap(),locks=new Map();
 let available=0,tail=Promise.resolve(),cache=new Map();
 const input=id=>{
  const t=catalog.get(id);
  if(!t)throw Error('歌曲已移出曲库');
  return t;
 };
 async function locate(t,create=false){
  const {dir,name,base}=path.parse(t.path),folder=path.join(dir,'Lyrics');
  const real=await fs.realpath(dir);
  if(pinned.has(t)&&pinned.get(t)!==real)throw Error('音乐目录已更改，请重新扫描');
  if(!pinned.has(t))pinned.set(t,real);
  if(create)await fs.mkdir(folder).catch(err=>{if(err.code!=='EEXIST')throw err});
  const st=await fs.lstat(folder);
  if(st.isSymbolicLink()||!st.isDirectory()||path.dirname(await fs.realpath(folder))!==real)
   throw Error('Lyrics 不是普通文件夹');
  const collision=[...catalog.values()].some(row=>row.path!==t.path&&path.parse(row.path).name.toLowerCase()===name.toLowerCase()&&path.dirname(row.path)===dir);
  return {folder,stem:collision?base:name};
 }
 const nameOf=(stem,n)=>stem+(n?' ('+(n+1)+')':'')+'.lrc';
 async function read(id,n=0){
  try{
   const t=input(id),{folder,stem}=await locate(t);
   const pick=Number.isSafeInteger(n)&&n>0&&n<999?n:0;
   const file=path.join(folder,nameOf(stem,pick)),s=await fs.lstat(file);
   if(!s.isFile()||s.isSymbolicLink()||s.size>limit)return null;
   return {bytes:await fs.readFile(file),number:pick,name:path.basename(file)};
  }catch{return null}
 }
 async function write(id,text,auto){
  const t=input(id);
  if(typeof text!=='string'||!text.trim()||text.includes('\0')||Buffer.byteLength(text)>limit)throw Error('歌词内容为空或过长');
  const st=await fs.lstat(t.path);
  if(!st.isFile()||Math.round(st.mtimeMs)!==t.lastModified||st.size!==t.size)throw Error('歌曲文件已变化，请重新扫描');
  if(auto){
   for(const ext of ['.lrc','.LRC']){
    const same=path.join(path.dirname(t.path),path.parse(t.path).name+ext);
    try{await fs.lstat(same);return {exists:true}}catch(err){if(err.code!=='ENOENT')throw err}
   }
  }
  const {folder,stem}=await locate(t,true);
  for(let i=0;i<999;i++){
   const name=nameOf(stem,i),file=path.join(folder,name);
   let handle;
   try{
    handle=await fs.open(file,'wx',0o644);
    try{await handle.writeFile(text,'utf8');await handle.sync()}
    catch(err){await handle.close();handle=null;await fs.unlink(file).catch(()=>{});throw err}
    return {name,number:i};
   }catch(e){
    if(e.code!=='EEXIST')throw e;
    if(auto)return {exists:true};
   }finally{await handle?.close()}
  }
  throw Error('同名歌词版本过多');
 }
 async function save(id,text,auto){
  if(locks.has(id))throw Error('歌词正在写入，请稍后重试');
  const task=write(id,text,auto===true);locks.set(id,task);
  try{return await task}
  catch(e){
   if(e.code)throw Error(e.code==='ENOSPC'?'磁盘空间不足':'无法写入 Lyrics 文件夹，请检查文件夹权限或另存歌词');
   throw e;
  }finally{locks.delete(id)}
 }
 const clean=(s,n=180)=>typeof s==='string'?s.replace(/[\x00-\x1f]/g,' ').trim().slice(0,n):'';
 async function find(id,title,artist,refresh){
  input(id);
  const query=clean(title),who=clean(artist,120);
  if(!query||!who||[who,query].some(x=>/[/\\]{2}|[a-z]:\\/i.test(x)))return {rows:[]};
  const params=new URLSearchParams({artist_name:who,track_name:query});
  const key=params.toString(),cached=cache.get(key);
  if(!refresh&&cached?.until>Date.now())return {rows:cached.rows};
  const now=Date.now();
  if(available-now>1600)return {retry:available-now};
  await new Promise(r=>setTimeout(r,Math.max(0,available-now)));
  available=Date.now()+1200;
  try{
   const res=await fetch('https://lrclib.net/api/search?'+key,{redirect:'error',signal:AbortSignal.timeout(12500),headers:{Accept:'application/json','User-Agent':`Timbre/${version} (local desktop player)`}});
   if(res.status===429||res.status>=500){
    const h=res.headers.get('retry-after')||'';
    const retry=Math.max(60000,Math.min(3600000,((parseInt(h,10)||0)*1000)||(Date.parse(h)-Date.now())||0));
    available=Date.now()+retry;return {retry,status:res.status};
   }
   if(!res.ok)throw Error('HTTP '+res.status);
   let bytes=0,chunks=[];
   for await(const chunk of res.body){bytes+=chunk.length;if(bytes>3000000)throw Error('Oversized response');chunks.push(chunk)}
   const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!Array.isArray(data))throw Error('Invalid response');
   const words=s=>typeof s==='string'&&s.length<100000?s.replace(/\r\n?/g,'\n').replaceAll('\0','').trim():'';
   const rows=data.slice(0,24).filter(Boolean).map(x=>({key:String(Number(x.id)||0),title:clean(x.trackName),artist:clean(x.artistName),album:clean(x.albumName),duration:Number(x.duration)||0,synced:words(x.syncedLyrics),plain:words(x.plainLyrics),instrumental:!!x.instrumental}));
   cache.set(key,{until:Date.now()+3600000,rows});if(cache.size>32)cache.delete(cache.keys().next().value);
   return {rows};
  }catch{available=Date.now()+30000;return {retry:30000,status:0}}
 }
 function search(...args){
  const work=tail.then(()=>find(...args));tail=work.catch(()=>{});return work;
 }
 return {read,save,search};
}
module.exports={lyricFiles};
