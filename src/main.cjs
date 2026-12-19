
'use strict';
const {app,BrowserWindow,ipcMain,dialog,protocol,Menu,shell,screen,session,Tray,nativeImage}=require('electron');
const fs=require('node:fs'), fsp=fs.promises, path=require('node:path'), os=require('node:os');
const {Readable}=require('node:stream'),{createHash}=require('node:crypto'),{spawn}=require('node:child_process');
const ext=/\.(flac|mp3|aifc?|aiff|mp4|aac|opus|oga|ogg|m4[ab]|wav|wave|weba|webm|mp2|alac|wma|ape|wv|mka|ac3|dts|dsf|m4r)$/i;
app.setName('Timbre');
app.setAppUserModelId('studio.timbre.player');
const testing=!app.isPackaged&&process.env.TIMBRE_TEST==='1';
if(testing){const qa=process.env.TIMBRE_QA_PATH||path.resolve('build/qa-profile');app.setPath('userData',qa);app.setPath('sessionData',qa)}
const state=path.join(app.getPath('userData'),'sources.json');
const catalog=new Map(), cache=new Map(),processing=new Map(),jobs=new Set();
const mime={flac:'audio/flac',m4a:'audio/mp4',mp4:'audio/mp4',m4b:'audio/mp4',m4r:'audio/mp4',opus:'audio/ogg',ogg:'audio/ogg',oga:'audio/ogg',wav:'audio/wav',wave:'audio/wav',mp3:'audio/mpeg',aac:'audio/aac',webm:'audio/webm',weba:'audio/webm'};
protocol.registerSchemesAsPrivileged([{scheme:'timbre',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
const modes=require('./bounds.cjs').windowModes(screen);
let win,store={roots:[app.getPath('music')],single:[],hide:[]},tmp,started=false;
const desktop=process.platform==='win32'?require('./tray.cjs').windowsController({
 app,Tray,Menu,nativeImage,icon:path.join(__dirname,'icon.png'),readMode:()=>store.closeMode,
 writeMode:mode=>{
  const old=store.closeMode;
  store.closeMode=mode;
  if(save())return true;
  store.closeMode=old;return false;
 }
}):null;
const norm=p=>process.platform==='win32'?p.toLowerCase():p;
const hash=p=>createHash('sha256').update(norm(p)).digest('hex').slice(0,32);
function save(){
 const file=state+'.new';
 try{fs.writeFileSync(file,JSON.stringify(store),'utf8');fs.renameSync(file,state);return true}
 catch(err){win?.webContents.send('warning','未能保存本机设置 · '+err.message);return false}
}
async function walk(p,list,errors){
 try{
  const st=await fsp.lstat(p);
  if(st.isSymbolicLink())return;
  if(st.isDirectory()){
   const rows=await fsp.readdir(p,{withFileTypes:true});
   for(let row of rows)if(!row.name.startsWith('.')&&!row.isSymbolicLink()&&(row.isDirectory()||ext.test(row.name)||/\.(lrc|m3u8?)$/i.test(row.name)))await walk(path.join(p,row.name),list,errors);
  }else if(st.isFile()&&(ext.test(p)||/\.(lrc|m3u8?)$/i.test(p))) list.set(p,st);
 }catch{errors.push(p)}
}
async function scan(input,explicit=false,savePaths=true){
 const list=new Map(),errors=[],playlists=[],lyricFiles=[],items=[];
 if(explicit&&savePaths)for(const file of input){
  try{const st=await fsp.stat(file),key=st.isDirectory()?'roots':'single';
   if((st.isDirectory()||ext.test(file))&&!store[key].includes(file))store[key].push(file)
  }catch{}
 }
 for(let file of input)await walk(file,list,errors);
 for(let file of [...list.keys()])if(/\.m3u8?$/i.test(file)&&list.get(file).size<2e6&&explicit&&input.includes(file)){
  let lines=(await fsp.readFile(file,'utf8')).split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#')&&!s.includes('://')&&!s.startsWith('\\\\')&&!s.startsWith('//')&&ext.test(s)).map(s=>path.resolve(path.dirname(file),s)).filter(s=>!s.startsWith('\\\\'));
  for(let x of lines)if(!list.has(x))await walk(x,list,errors);
  for(let x of lines)if(list.has(x)&&!store.single.includes(x))store.single.push(x);
  playlists.push({name:path.parse(file).name,ids:lines.map(hash)});
 }
 const omitted=new Set(store.hide);
 for(const [p,st] of list){
  if(/\.lrc$/i.test(p)&&st.size<1e6&&explicit&&input.includes(p))lyricFiles.push({name:path.basename(p),text:await fsp.readFile(p,'utf8')});
  if(!ext.test(p))continue;
  const id=hash(p);
  if(!explicit&&omitted.has(id))continue;
  if(explicit)omitted.delete(id);
  let item={id,path:p,name:path.basename(p),size:st.size,lastModified:Math.round(st.mtimeMs),url:'timbre://media/'+id};
  items.push(item);catalog.set(id,item);
 }
 if(explicit){store.hide=[...omitted];save()}
 return {items,playlists,lyricFiles,errors:errors.slice(0,10),roots:store.roots};
}
async function aux(id,mode){
 const item=catalog.get(id);if(!item)return null;
 let {dir,name}=path.parse(item.path);
 const names=mode==='named'?[name]:['cover','folder','front','Cover','Folder','Front'];
 let choices=mode==='lyric'?[name+'.lrc',name+'.LRC']:names.flatMap(n=>['.jpg','.png','.jpeg','.webp'].map(ext=>n+ext));
 for(let f of choices)try{
  const p=path.join(dir,f),s=await fsp.lstat(p);
  if(s.isFile()&&s.size<=(mode==='lyric'?1e6:24*1024*1024))return await fsp.readFile(p);
 }catch{}
 return null;
}
async function serve(req){
 const u=new URL(req.url),id=u.pathname.slice(1);
 const row=u.host==='pcm'?cache.get(id):u.host==='media'?catalog.get(id):null;
 if(!row)return new Response('missing',{status:404});
 const {path:file,size}=row;
 const headers={'Content-Type':mime[path.extname(file).slice(1).toLowerCase()]||'application/octet-stream','Accept-Ranges':'bytes','Access-Control-Allow-Origin':'*','Cache-Control':'no-store'};
 let start=0,end=size-1;
 const range=req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
 if(range){
  if(range[1]){start=+range[1];if(range[2])end=Math.min(end,+range[2])}
  else if(range[2])start=Math.max(0,size-Number(range[2]));
  if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  headers['Content-Range']=`bytes ${start}-${end}/${size}`;
 }
 headers['Content-Length']=String(end-start+1);
 const body=req.method==='HEAD'||size===0?null:Readable.toWeb(fs.createReadStream(file,{start,end}));
 return new Response(body,{status:range?206:200,headers});
}
function convert(id){
 const input=catalog.get(id);if(!input)throw Error('音源不可用');
 const key=hash(id+'-'+input.lastModified+'-'+input.size);
 if(cache.has(key))return 'timbre://pcm/'+key;
 if(processing.has(key))return processing.get(key);
 const task=new Promise((resolve,reject)=>{
  let out=path.join(tmp,key+'.wav');
  const bin=process.platform==='win32'?'ffmpeg.exe':'ffmpeg';
  const paths=(process.env.PATH||'').split(path.delimiter).map(p=>p.replace(/^"|"$/g,'')).filter(p=>path.isAbsolute(p)&&!p.startsWith('\\\\'));
  if(process.platform!=='win32')paths.push('/opt/homebrew/bin','/usr/local/bin','/usr/bin');
  const ff=[path.join(process.resourcesPath,'tools'),...paths].map(p=>path.join(p,bin)).find(p=>fs.existsSync(p));
  if(!ff)return reject(Error('当前解码器不支持此格式，请安装 FFmpeg 后重试'));
  let child=spawn(ff,['-v','error','-nostdin','-y','-protocol_whitelist','file','-i',input.path,'-map','0:a:0','-vn','-ac','2','-c:a','pcm_s24le','-fs','1500M',out],{windowsHide:true,stdio:'ignore'});
  jobs.add(child);let timeout=setTimeout(()=>child.kill(),120000);
  child.once('error',()=>reject(Error('当前解码器不支持此格式，请安装 FFmpeg 后重试')));
  child.once('close',code=>{
   clearTimeout(timeout);jobs.delete(child);
   if(code!==0||!fs.existsSync(out))return reject(Error('文件损坏或解码失败'));
   let size=fs.statSync(out).size;if(size>=1499e6)return reject(Error('展开的音频超过 1.5 GB'));
   cache.set(key,{path:out,size});resolve('timbre://pcm/'+key);
  });
 }).finally(()=>processing.delete(key));
 processing.set(key,task);return task;
}
function normalBounds(){
 let {width,height}=screen.getPrimaryDisplay().workAreaSize;
 return {width:Math.max(840,Math.min(width-72,1350)),height:Math.max(620,Math.min(height-64,868))};
}
function create(){
 win=new BrowserWindow({...normalBounds(),show:false,minWidth:820,minHeight:590,backgroundColor:'#141619',title:'Timbre',frame:false,icon:path.join(__dirname,'icon.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.on('will-attach-webview',e=>e.preventDefault());
 desktop?.attach(win);
 win.on('closed',()=>{win=null;modes.reset();started=false});
 win.once('ready-to-show',()=>{if(!testing)win.show()});
 if(testing)win.webContents.setAudioMuted(true);
 win.loadFile(path.join(__dirname,'index.html'));
}
const args=argv=>argv.filter(x=>path.isAbsolute(x)&&ext.test(x));
let pending=args(process.argv.slice(1));
function sendFiles(list){
 if(!win||!started){pending.push(...list);return}
 if(list.length)scan(list,true).then(r=>{r.playId=r.items[0]?.id;win?.webContents.send('files',r)}).catch(e=>win?.webContents.send('warning',e.message));
 if(desktop)desktop.show();else{if(win.isMinimized())win.restore();win.show();win.focus()}
}
app.on('open-file',(e,file)=>{e.preventDefault();sendFiles([file])});
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',(_e,argv)=>sendFiles(args(argv)));
 app.whenReady().then(()=>{
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),'timbre-audio-'));
  if(process.platform!=='darwin')Menu.setApplicationMenu(null);
  else Menu.setApplicationMenu(Menu.buildFromTemplate([{role:'appMenu'},{role:'editMenu'},{role:'viewMenu'},{role:'windowMenu'}]));
  session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  protocol.handle('timbre',serve);
  try{let data=JSON.parse(fs.readFileSync(state,'utf8'));if(['roots','single','hide'].every(k=>Array.isArray(data[k])))store=data}catch{}
  const on=(event,callback)=>ipcMain.handle(event,(e,...params)=>{if(e.sender!==win?.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Unexpected caller');return callback(...params)});
  const transfers=require('./transfer.cjs').transferService({app,window:()=>win,dialog,scan,catalog,mediaExt:ext});
  on('fileJob',transfers.fileJob);on('linkJob',transfers.linkJob);
  app.on('before-quit',transfers.cleanup);
  const musicDir=app.getPath('music'),approvedFolders=new Set([musicDir]);
  const existingProfile=fs.existsSync(state);
  on('setupFolders',async (op,paths)=>{
   if(op==='choose'){
    const result=await dialog.showOpenDialog(win,{title:'选择音乐文件夹',defaultPath:musicDir,properties:['openDirectory','multiSelections']});
    const dirs=result.canceled?[]:result.filePaths;
    dirs.forEach(p=>approvedFolders.add(p));return dirs;
   }
   if(op!=='add'||!Array.isArray(paths)||!paths.every(p=>approvedFolders.has(p)))throw Error('请重新选择音乐文件夹');
   const old=store.roots,added=[...new Set(paths)].filter(x=>!old.includes(x));
   store.roots=old.concat(added);
   if(!save()){store.roots=old;throw Error('无法保存音乐来源')}
   approvedFolders.clear();approvedFolders.add(musicDir);
   return scan(added);
  });
  on('boot',async(first=false)=>{
   if(first&&!existingProfile&&!started&&!pending.length){
    started=true;store.roots=[];
    return {firstLaunch:true,libraryPath:musicDir,items:[],roots:[]};
   }
   started=true;let r=await scan([...store.roots,...store.single]);
   if(pending.length){let more=await scan(pending.splice(0),true);r.items.push(...more.items);r.playId=more.items[0]?.id}
   return r;
  });
  on('choose',async folder=>{
   let ret=await dialog.showOpenDialog(win,{title:folder?'添加音乐文件夹':'添加音乐',defaultPath:app.getPath('music'),properties:folder?['openDirectory','multiSelections']:['openFile','multiSelections'],filters:folder?[]:[{name:'音乐 / 歌单 / 歌词',extensions:'flac mp3 aif aiff aifc mp4 aac opus oga ogg m4a m4b wav wave weba webm mp2 alac wma ape wv mka ac3 dts dsf m4r m3u m3u8 lrc'.split(' ')}]});
   if(!ret.canceled)return scan(ret.filePaths,true);
  });
  on('drop',paths=>scan(paths.filter(p=>typeof p==='string'&&path.isAbsolute(p)),true));
  const lyrics=require('./lyric-files.cjs').lyricFiles(catalog,app.getVersion());
  on('lyricRead',lyrics.read);on('lyricWrite',lyrics.save);on('lyricSearch',lyrics.search);
  on('lyricFolder',async id=>{
   const t=catalog.get(id);if(!t||!await lyrics.read(id,0))return;
   await shell.openPath(path.join(path.dirname(t.path),'Lyrics'));
  });
  on('aux',aux);on('convert',convert);
  on('artistLookup',q=>require('./artist-search.cjs').queryArtist(q));
  on('artistOpen',(type,id)=>{const url=require('./artist-search.cjs').artistLink(type,String(id));if(url)return shell.openExternal(url)});
  on('coverLookup',query=>require('./cover-search.cjs').lookupCover(query));
  on('forget',id=>{if(catalog.has(id)){store.hide=[...new Set([...store.hide,id])];store.single=store.single.filter(x=>hash(x)!==id);save()}});
  on('disconnect',p=>{store.roots=store.roots.filter(r=>r!==p);save();return scan([...store.roots,...store.single])});
  on('show',id=>{if(catalog.has(id))shell.showItemInFolder(catalog.get(id).path)});
  if(desktop){
   on('close-mode',value=>desktop.setMode(value));
   on('now-playing',info=>desktop.update(info));
  }
  on('action',(what,small,animate)=>{
   if(what==='quit')return desktop?desktop.quit():app.quit();
   if(what==='close')win.close();
   if(what==='min')win.minimize();
   if(what==='max'&&!modes.small())win.isMaximized()?win.unmaximize():win.maximize();
   if(what==='full')win.setFullScreen(!win.isFullScreen());
   if(what==='miniSize')return modes.miniSize();
   if(what==='mini')return modes.set(win,small,animate===true);
  });
  on('export',async(ids,name)=>{
   let p=await dialog.showSaveDialog(win,{title:'导出播放列表',defaultPath:String(name).replace(/[<>:"/\\|?*]/g,'_')+'.m3u8',filters:[{name:'M3U8',extensions:['m3u8']}]});
   if(p.canceled||!p.filePath.toLowerCase().endsWith('.m3u8'))return false;
   await fsp.writeFile(p.filePath,'#EXTM3U\n'+ids.map(i=>catalog.get(i)?.path).filter(Boolean).join('\n')+'\n','utf8');return true;
  });
  create();
  app.on('activate',()=>{if(!win)create()});
 });
 app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
 app.on('before-quit',()=>{for(let job of jobs)job.kill()});
 app.on('will-quit',()=>{if(tmp&&path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('timbre-audio-')){try{fs.rmSync(tmp,{force:true,recursive:true})}catch{}}});
}
