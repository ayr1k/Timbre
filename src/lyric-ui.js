
const wordsCache=new Map(),wordTasks=new Set(),wordDrafts=new Map();
let wordLoop=false,wordWake,wordEpoch=0,wordPaused=0,wordPreview=null,wordTarget='',wordAutoMessage='';
function decodeWords(bytes){
 if(bytes[0]===0xff&&bytes[1]===0xfe)return decode(bytes,1);
 if(bytes[0]===0xfe&&bytes[1]===0xff)return decode(bytes,2);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
 catch{return new TextDecoder('gb18030').decode(bytes)}
}
const plainWords=text=>String(text||'').replace(/^\[(?:ar|ti|al|by|re|ve|length|offset|id):[^\]]*\]\s*$/gim,'').trim();
async function readWords(t,aux){
 const info=await storeDB('extra',t.id).catch(()=>null);
 const source=N?await N.aux(t.id,'lyric'):aux?.get(fileStem(t.name)+'.lrc');
 const side=source?decodeWords(source instanceof Blob?new Uint8Array(await source.arrayBuffer()):source):'';
 const embedded=t.m.fields?.lyrics?.find(s=>s.trim())||'';
 let found=N?.lyricRead?await N.lyricRead(t.id,info?.number||0):null;
 if(!found&&info?.number)found=await N?.lyricRead?.(t.id,0);
 const file=found?decodeWords(found.bytes):'';
 const chosen=info?.manual&&found&&info.number===found.number;
 t.external=info?.lyrics||(chosen?file:'')||side||(embedded?'':file);
 t.lyrics=t.external||embedded;
 t.wordFile=t.external===file&&file?found.name:'';
 t.wordOrigin=info?.lyrics?'本地导入':t.wordFile?'Lyrics / '+found.name:side?'同名歌词':embedded?'内嵌歌词':'';
 if(t===current){lines=parseLyrics(t.lyrics);activeLine=-1}
 const seen=await storeDB('extra','seen:'+t.id).catch(()=>null);
 const draft=await storeDB('extra','align:'+t.id).catch(()=>null);
 if(draft?.rev===t.rev&&!wordDrafts.has(t.id))wordDrafts.set(t.id,draft);
 if(seen?.rev===t.rev&&seen.until>Date.now()&&!t.lyrics&&!wordsCache.has(t.id))wordsCache.set(t.id,seen);
}
function refreshWords(t){
 if(get(t.id)!==t)return;
 if(t===current){
  lines=parseLyrics(t.lyrics);activeLine=-1;
  if(view==='now'&&tab==='lyrics'&&by('detail')){by('detail').innerHTML=wordsView(t);syncTime()}
  if(by('focusWords')){by('focusWords').hidden=!lines.length;delete by('focusWords').dataset.line;syncTime()}
 }
 if(openPanel==='words'&&selected===t.id&&D.activeElement?.id!=='wordQuery')showPanel('words',t.id);
 if(openPanel==='wordshelf')showPanel('wordshelf');
}
function wordsDownload(t,raw){
 if(phone)return download(t.title+'.lrc',new Blob([raw],{type:'text/plain'}));
 const link=D.createElement('a'),u=URL.createObjectURL(new Blob([raw],{type:'text/plain;charset=utf-8'}));
 link.href=u;link.download=t.name.replace(/\.[^.]+$/,'')+'.lrc';link.click();setTimeout(()=>URL.revokeObjectURL(u),15000);
}
async function mountWords(t,words,origin,auto=false){
 if(!words?.trim()||get(t.id)!==t||auto&&(t.lyrics||alignment?.id===t.id))return false;
 const raw=lrcFile(t,words,origin);
 if(N?.lyricWrite){
  const out=await N.lyricWrite(t.id,raw,auto);
  if(out.exists){await readWords(t);refreshWords(t);return false}
  if(get(t.id)!==t)return false;
  t.wordFile=out.name;t.wordOrigin='Lyrics / '+out.name;
  await cacheIt('extra',t.id,{number:out.number,manual:!auto});
 }else{
  await cacheIt('extra',t.id,{lyrics:raw});
  t.wordOrigin='本地导入';wordsDownload(t,raw);
 }
 t.external=t.lyrics=raw;wordPreview=null;wordsCache.delete(t.id);
 refreshWords(t);
 if(!auto)notify(t.wordFile?'歌词已挂载，已保存至 Lyrics':'歌词已挂载并导出');
 return true;
}
function wordStatus(t){
 if(t.lyrics)return parseLyrics(t.lyrics).length?'逐行歌词':'文字歌词';
 const s=wordsCache.get(t.id);
 if(s?.busy)return '正在查找…';
 if(s?.issue)return s.issue;
 if(s?.review)return '待确认版本';
 if(s?.none)return '未找到合适的歌词';
 if(Date.now()<wordPaused&&S.wordsOnline)return wordAutoMessage;
 return N?.lyricSearch&&S.wordsOnline?'等待匹配':'暂无歌词';
}
async function queryWords(t,auto=false,query=t.title){
 if(wordTasks.has(t.id))return;
 if(!t.artist[0]||!query.trim()){
  wordsCache.set(t.id,{issue:'请先补全歌名和艺人',until:Date.now()+3600000});refreshWords(t);return;
 }
 const token=wordEpoch,prior=wordsCache.get(t.id);
 wordTasks.add(t.id);wordsCache.set(t.id,{busy:true,query});refreshWords(t);
 try{
  let result=await N.lyricSearch(t.id,query,t.artist[0],!auto);
  if(token!==wordEpoch&&auto||get(t.id)!==t||auto&&t.lyrics){wordsCache.delete(t.id);return}
  if(result.retry){
   wordPaused=Date.now()+result.retry;wordAutoMessage=result.status?'服务繁忙，稍后重试':'暂时无法联网，稍后重试';
   wordsCache.set(t.id,{issue:wordAutoMessage,until:wordPaused,query,rows:prior?.rows});
   log('歌词服务 · '+(result.status||'离线'));return;
  }
  const rows=rankLyrics(t,result.rows||[]).slice(0,10),best=lyricWinner(rows);
  const entry={rows,review:!!rows.length,none:!rows.length,query,rev:t.rev,until:Date.now()+86400000};
  wordsCache.set(t.id,entry);
  if(best&&auto&&!t.lyrics&&alignment?.id!==t.id){
   await mountWords(t,best.timed?best.synced:best.plain,'LRCLIB '+best.key,true);
  }else if(auto){
   const {rows:_,...small}=entry;
   await cacheIt('extra','seen:'+t.id,small);
  }
  if(wordsCache.size>50)for(const item of [...wordsCache.values()].slice(0,-45))delete item.rows;
 }catch(e){
  log('歌词 · '+e.message);wordsCache.set(t.id,{issue:e.message.includes('Lyrics')?'无法写入 Lyrics，请检查权限':'匹配失败，请重试',until:Date.now()+300000,query,rows:wordsCache.get(t.id)?.rows});
 }finally{wordTasks.delete(t.id);refreshWords(t)}
}
function scheduleWords(ms=850){
 if(!N?.lyricSearch||!S.wordsOnline||wordLoop)return;
 clearTimeout(wordWake);wordWake=setTimeout(runWordQueue,ms);
}
async function runWordQueue(){
 if(wordLoop||!S.wordsOnline||!N?.lyricSearch)return;
 wordLoop=true;
 try{
  while(S.wordsOnline){
   if(wordPaused>Date.now())break;
   const t=[current,...collection].find(x=>x&&!x.lyrics&&!wordTasks.has(x.id)&&alignment?.id!==x.id&&(wordsCache.get(x.id)?.until||0)<=Date.now());
   if(!t)break;
   await queryWords(t,true);
   await wait(1250);
  }
 }catch(e){log('歌词队列 · '+e.message)}
 finally{
  wordLoop=false;
  if(S.wordsOnline){
   const next=collection.filter(x=>!x.lyrics).reduce((t,x)=>Math.min(t,wordsCache.get(x.id)?.until||Date.now()+30000),Infinity);
   if(Number.isFinite(next))scheduleWords(Math.max(1200,Math.max(next,wordPaused)-Date.now()+100));
  }
 }
}

function wordsView(t){
 const top=`<div class="row wordtools"><small title="${esc(t.wordOrigin||'')}">${esc(wordStatus(t))}</small><span class="spacer"></span>${textBtn('wordOpen','歌词匹配','Captions','subtle',t.id)}</div>`;
 if(!t.lyrics)return `<div class="wordempty">${icon('Captions',34)}<strong>${esc(wordStatus(t))}</strong><div class="row wrap">${textBtn('wordOpen','歌词匹配','Search','primary',t.id)}${textBtn('wordAlign',wordDrafts.has(t.id)?'继续对齐':'导入文字并对齐','ListMusic','subtle',t.id)}</div></div>`;
 return top+`<div id="lyrics">${lines.length?lines.map((l,i)=>`<button class="line" data-a="line" id="l${i}" data-id="${l.t}">${esc(l.s)}</button>`).join(''):`<div class="plain">${esc(plainWords(t.lyrics))}</div>`}</div>`;
}
const wordHead=t=>`<div class="songbtn infohead">${art(t)}${miniTitle(t)}</div>`;
function wordsPanel(t){
 if(!t)return empty('选择一首歌曲','Music');
 const state=wordsCache.get(t.id)||{},rows=state.rows||[];
 const c=wordPreview?.id===t.id&&rows[wordPreview.index];
 const result=c?`<div class="row spread">${textBtn('wordBack','全部候选','ChevronLeft','subtle',t.id)}${textBtn('wordUse','使用这版','Check','primary',t.id)}</div><h3>${esc(c.title)}</h3><p class="hint">${esc(c.artist)} · ${esc(c.album)} · ${time(c.duration)}</p><pre class="wordpreview">${esc(c.timed?c.synced:c.plain)}</pre>`:
 rows.map((x,i)=>`<button data-a="wordReview" class="wordrow" data-key="${i}" data-id="${t.id}"><div class="tiny"><strong>${esc(x.title)}　${time(x.duration)}</strong><span>${esc(x.artist)} · ${esc(x.album)}</span></div><small>${x.timed?'逐行':'文字'}</small>${icon('ChevronRight',15)}</button>`).join('');
 return wordHead(t)+`<div class="row spread wordsource"><span>${esc(t.wordOrigin||wordStatus(t))}</span>${t.wordFile&&!phone?btn('wordFolder','FolderOpen','打开歌词文件夹','',t.id):''}</div>
 <div class="row wrap wordsLocal">${textBtn('wordAlign',wordDrafts.has(t.id)?'继续对齐':'导入文字并对齐','ListMusic','primary',t.id)}${textBtn('wordLocal','载入 LRC','FolderOpen','subtle',t.id)}${t.lyrics?btn('wordExport','Download','导出歌词','',t.id):''}</div>
 ${N?.lyricSearch?`<h3>在线匹配</h3><div class="row wordsearch"><input type="text" aria-label="搜索歌名" id="wordQuery" value="${esc(state.query||t.title)}" class="entry" maxlength="180"><button class="textbtn" id="searchWords" data-a="wordSearch" data-id="${t.id}" ${state.busy?'disabled':''}>${state.busy?'查找中':'搜索'}</button></div><p class="hint">${esc(state.issue||(state.none?'没有找到合适的版本。试试精简歌名。':rows.length?'选择候选查看歌词，确认后再挂载。':'使用歌名和首位艺人在 LRCLIB 查找。'))}</p>${result}<div class="wordOptions">${wordSwitch()}${textBtn('wordShelf','管理曲库歌词','Library','subtle')}</div>`:'<p class="hint">单文件版支持本地对齐与 LRC 导出。</p>'}`;
}
function wordSwitch(){
 return `<div class="lineitem"><div><strong>自动匹配缺失歌词</strong><p>仅向 LRCLIB 发送歌名与首位艺人。确定版本后保存到歌曲所在目录的 Lyrics 文件夹。</p></div><button role="switch" aria-checked="${!!S.wordsOnline}" aria-label="自动匹配缺失歌词" class="switch ${S.wordsOnline?'checked':''}" data-a="wordAuto"></button></div>`;
}
function wordsShelf(){
 const missing=collection.filter(t=>!t.lyrics);
 const list=a=>a.map(t=>`<button class="wordrow" data-a="wordOpen" data-id="${t.id}">${art(t)}${miniTitle(t)}<small>${esc(wordStatus(t))}</small></button>`).join('');
 return `${N?.lyricSearch?wordSwitch():''}<div class="row spread"><h3>待补充 · ${missing.length}</h3>${S.wordsOnline&&N?.lyricSearch?textBtn('wordRetry','重新匹配','RotateCw','subtle'):''}</div>
 ${list(missing.slice(0,150))||'<p class="hint">曲库中的歌曲都有歌词了。</p>'}
 <h3>已挂载 · ${collection.length-missing.length}</h3>${list(collection.filter(t=>t.lyrics).slice(0,100))}`;
}
async function wordAction(a,id,t,key){
 switch(a){
 case 'wordFocus':tab=S.tab='lyrics';save();navigate('now');break;
 case 'wordOpen':{
  wordPreview=null;showPanel('words',t.id);
  const state=wordsCache.get(t.id);
  if(S.wordsOnline&&state?.review&&!state.rows)await queryWords(t,false,state.query||t.title);
  break;
 }
 case 'wordShelf':showPanel('wordshelf');break;
 case 'wordFolder':await N.lyricFolder(t.id);break;
 case 'wordExport':wordsDownload(t,t.lyrics);break;
 case 'wordAuto':S.wordsOnline=!S.wordsOnline;wordEpoch++;saveNow();clearTimeout(wordWake);scheduleWords(0);showPanel(openPanel,selected);break;
 case 'wordRetry':for(const x of collection)if(!x.lyrics&&!wordTasks.has(x.id))wordsCache.delete(x.id);scheduleWords(0);showPanel('wordshelf');break;
 case 'wordSearch':{
  const field=by('wordQuery');if(!field)break;
  wordPreview=null;field.blur();await queryWords(t,false,field.value);break;
 }
 case 'wordReview':wordPreview={id,index:+key};showPanel('words',id);break;
 case 'wordBack':wordPreview=null;showPanel('words',id);break;
 case 'wordUse':{
  const c=wordsCache.get(id)?.rows?.[wordPreview?.index];if(!c)break;
  await mountWords(t,c.timed?c.synced:c.plain,'LRCLIB '+c.key);revealWords(t);break;
 }
 case 'wordLocal':wordTarget=t.id;by('wordInput').click();break;
 case 'wordAlign':await openAlignment(t);break;
 default:await alignmentAction(a,key);
 }
}
function revealWords(t){
 closePanel();
 if(t===current){tab=S.tab='lyrics';save();navigate('now')}
}
by('wordInput').addEventListener('change',async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(f.size>512000)throw Error('文件过大，请选择小于 500 KB 的歌词');
  const text=decodeWords(new Uint8Array(await f.arrayBuffer())),t=get(wordTarget);
  if(!t||!text.trim())throw Error('未读取到歌词');
  if(by('wordText')){by('wordText').value=lyricRows(text).join('\n');importCount();persistAlignment();return}
  if(!parseLyrics(text).length)return openAlignment(t,text);
  await mountWords(t,text,'本地导入');revealWords(t);
 }catch(err){if(by('syncHint'))by('syncHint').textContent=err.message;else notify(err.message)}
});

let alignment=null,wordTimer,wordPersist;
const room=by('syncroom');
function persistAlignment(){
 const d=alignment;if(!d)return;
 if(by('wordText'))d.raw=by('wordText').value;
 if(d.raw||d.rows.length){
  const snap={id:d.id,rows:d.rows,times:d.times,raw:d.raw,stage:d.stage,rev:d.rev};
  wordDrafts.set(d.id,snap);cacheIt('extra','align:'+d.id,snap);
 }
}
function closeAlignment(saved=false){
 if(!alignment)return;
 if(!saved)persistAlignment();
 if(alignment.stage==='tap'&&current?.id===alignment.id)pause();
 clearInterval(wordTimer);clearTimeout(wordPersist);alignment=null;
 room.close();room.replaceChildren();scheduleWords();
}
room.addEventListener('cancel',e=>{e.preventDefault();closeAlignment()});
async function openAlignment(t,source=''){
 if(!t||alignment)return;
 stopSnippet();closePanel();
 const old=wordDrafts.get(t.id)||await storeDB('extra','align:'+t.id).catch(()=>null);
 if(alignment||get(t.id)!==t)return;
 const data=!source&&old?.rev===t.rev?old:null;
 alignment={id:t.id,rows:[],times:[],raw:lyricRows(source||t.lyrics).join('\n'),stage:'text',...data,rev:t.rev,duration:t.dur||Infinity};
 if(alignment.stage==='tap'){
  stopSet();pause();if(t!==current)select(t.id,false);
  loop={a:null,b:null};jump(Math.max(0,(alignment.times.at(-1)||0)-1.5));
 }
 room.showModal();drawAlignment();wordTimer=setInterval(updateWordClock,80);
}
function importCount(){
 const count=lyricRows(by('wordText').value).length;
 by('syncHint').textContent=count>2000?'最多支持 2,000 行':count+' 行';
 by('wordBegin').disabled=!count||count>2000;
}
function drawAlignment(){
 const d=alignment,t=get(d.id),intro=d.stage==='text';
 room.innerHTML=`<div class="row spread syncHead"><h2 id="syncTitle">${intro?'导入文字歌词':'逐行对齐'}</h2>${btn('wordClose','X','关闭并保留草稿')}</div>
 <div class="songbtn syncSong">${art(t)}${miniTitle(t)}<small>${timeOf(t)}</small></div>`+
 (intro?`<div class="row spread syncLabel"><p class="hint">每行一句，空行会自动跳过。</p>${textBtn('wordLocal','导入 TXT','FolderOpen','subtle',d.id)}</div>
 <textarea id="wordText" maxlength="100000" aria-label="歌词文本" placeholder="在这里粘贴歌词">${esc(d.raw)}</textarea>
 <div class="row syncFoot"><span id="syncHint"></span><span class="spacer"></span><button class="textbtn primary" id="wordBegin" data-a="wordBegin">开始对齐 ${icon('ChevronRight',16)}</button></div>`:
 `<div class="syncTransport row">${btn('wordPlay','Play','播放 / 暂停 · Enter','major','',18)}${btn('wordRewind','RotateCcw','后退 3 秒','','',17)}
 <code id="syncNow"></code><input type="range" min="0" max="1000" step="1" id="syncSeek" aria-label="试听位置">${btn('wordEdit','Pencil','编辑原文')}</div>
 <div id="syncRows"></div>
 <div class="row syncNote"><span id="syncHint" role="status"></span><span class="spacer"></span><code id="syncCount"></code></div>
 <div class="row syncFoot">${btn('wordUndo','Undo2','撤回上一次标记 · Backspace')}${btn('wordStartOver','ListRestart','从头重打')}<button class="textbtn primary" id="tapWord" data-a="wordTap">标记当前行　<kbd>空格</kbd></button><span class="spacer"></span>${btn('wordDownload','Download','另存为 LRC')}<button class="textbtn" id="finishWord" data-a="wordSave">保存并挂载</button></div>`);
 if(intro){by('wordText').addEventListener('input',()=>{importCount();clearTimeout(wordPersist);wordPersist=setTimeout(persistAlignment,480)});importCount();by('wordText').focus();return}
 by('syncSeek').addEventListener('input',e=>{jump(+e.target.value/1000*duration());fill(e.target)});
 by('syncRows').innerHTML=d.rows.map((s,i)=>`<div class="stamp" id="stamp${i}"><button class="stampTime" data-a="wordListen" data-key="${i}" aria-label="回听第 ${i+1} 行"></button><span>${esc(s)}</span><div><button data-a="wordEarlier" data-key="${i}" title="提前 0.1 秒">−</button><button data-a="wordLater" data-key="${i}" title="推迟 0.1 秒">＋</button></div></div>`).join('');
 syncStamps();updateWordClock();
}
function syncStamps(touched){
 const d=alignment,n=d.times.length,done=n===d.rows.length;
 const ids=touched==null?d.rows.map((_,i)=>i):[touched-1,touched,touched+1];
 for(const i of ids){
  const node=by('stamp'+i);if(!node)continue;
  node.classList.toggle('incoming',i===n);node.classList.toggle('marked',i<n);
  const btn=node.firstElementChild;btn.textContent=i<n?stampLRC(d.times[i]):String(i+1).padStart(2,'0');btn.disabled=i>=n;
 }
 by('tapWord').disabled=done;by('finishWord').disabled=!done;by('finishWord').classList.toggle('primary',done);
 by('tapWord').classList.toggle('primary',!done);
 $('#syncroom [data-a=wordUndo]').disabled=!n;
 $('#syncroom [data-a=wordDownload]').disabled=!done;
 by('syncCount').textContent=n+' / '+d.rows.length;
 by('syncHint').textContent=done?'点击时间回听，用 − / ＋ 微调 0.1 秒。':phone?'听到第一个字时，点下方按钮标记。':'听到高亮行的第一个字时按空格。按 Enter 暂停或继续。';
 const row=by('stamp'+(done?n-1:n));
 if(row&&(touched==null||Math.abs(touched-n)<=1))row.scrollIntoView({block:'center',behavior:motionAllowed()?'smooth':'instant'});
}
function updateWordClock(){
 if(!alignment||alignment.stage!=='tap'||!by('syncNow'))return;
 const d=alignment,v=audio.currentTime||0;
 d.duration=duration()||d.duration;
 by('syncNow').textContent=stampLRC(v);
 const seek=by('syncSeek');seek.value=duration()?v/duration()*1000:0;fill(seek);
 const control=$('#syncroom [data-a=wordPlay]');
 if(control.dataset.playing!==String(!audio.paused)){
  control.dataset.playing=String(!audio.paused);control.innerHTML=icon(audio.paused?'Play':'Pause',18,'solid');
 }
 if(d.times.length===d.rows.length&&!audio.paused){
  const i=d.times.findLastIndex(x=>x<=v);
  if(i!==d.review){
   $('.stamp.heard')?.classList.remove('heard');d.review=i;
   const el=by('stamp'+i);el?.classList.add('heard');el?.scrollIntoView({block:'center',behavior:motionAllowed()?'smooth':'instant'});
  }
 }
}
function syncKeys(e){
 if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.key==='Escape'||!alignment||alignment.stage==='text')return;
 const a={' ':'wordTap',Enter:'wordPlay',Backspace:'wordUndo'}[e.key];
 if(a){e.preventDefault();if(!e.repeat)alignmentAction(a).catch(warn)}
}
async function alignmentAction(a,key){
 const d=alignment;if(!d||d.saving)return;
 const t=get(d.id),n=d.times.length;
 if(!t||a==='wordClose')return closeAlignment();
 if(a==='wordBegin'){
  const text=by('wordText').value,rows=lyricRows(text);if(!rows.length||rows.length>2000)return;
  let keep=0;while(keep<n&&d.rows[keep]===rows[keep])keep++;
  d.raw=text;d.rows=rows;d.times.length=keep;d.stage='tap';
  stopSet();pause();if(current!==t)select(t.id);
  loop={a:null,b:null};jump(Math.max(0,(d.times.at(-1)||0)-1.5));drawAlignment();persistAlignment();play();return;
 }
 if(d.stage!=='tap'||current!==t)return;
 switch(a){
 case 'wordEdit':pause();d.stage='text';drawAlignment();break;
 case 'wordPlay':toggle();break;
 case 'wordRewind':jump(Math.max(0,audio.currentTime-3));break;
 case 'wordTap':
  if(n>=d.rows.length)return;
  if(audio.paused){play();by('syncHint').textContent=phone?'再点一次，记录当前行。':'播放已继续，下一次空格会标记当前行。';break}
  if(!markWord(d,audio.currentTime)){by('syncHint').textContent='请等待播放位置超过上一行，或按退格键撤回。';break}
  if(d.times.length===d.rows.length)pause();
  syncStamps(n);persistAlignment();break;
 case 'wordUndo':
  if(n){const at=d.times.pop();d.review=null;$('.stamp.heard')?.classList.remove('heard');jump(Math.max(0,at-2));syncStamps(n-1);persistAlignment()}break;
 case 'wordStartOver':
  if(!n)return;
  if(!d.resetUntil||d.resetUntil<Date.now()){d.resetUntil=Date.now()+4000;by('syncHint').textContent='再次点击从头重打，清除全部时间标记。';break}
  d.resetUntil=0;d.times=[];d.review=null;jump(0);drawAlignment();persistAlignment();break;
 case 'wordListen':if(+key<n){jump(Math.max(0,d.times[+key]-.6));play()}break;
 case 'wordEarlier':case 'wordLater':
  if(shiftWord(d,+key,a==='wordEarlier'?-.1:.1)){syncStamps(+key);persistAlignment()}
  else by('syncHint').textContent='时间不能越过相邻行或歌曲边界。';break;
 case 'wordDownload':wordsDownload(t,lrcFile(t,alignText(d),'手动对齐'));break;
 case 'wordSave':
  if(n!==d.rows.length||!n)return;
  d.saving=true;pause();by('finishWord').disabled=true;
  try{
   if(!await mountWords(t,alignText(d),'手动对齐'))throw Error('未能挂载，请重新扫描歌曲');
   wordDrafts.delete(t.id);await cacheIt('extra','align:'+t.id,null);
   if(alignment===d){closeAlignment(true);revealWords(t)}
  }catch(e){if(alignment===d){by('finishWord').disabled=false;by('syncHint').textContent='无法写入 Lyrics。草稿已保留，可点下载另存 LRC。'}log('歌词 · '+e.message)}
  finally{d.saving=false}
 }
}
