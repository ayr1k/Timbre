
async function startup(){
 B.classList.toggle('desktop',!!N);applyPersonal();applyMotion();attachDesktop();renderNav();header();dock();dailyLog();hookAudio();requestAnimationFrame(animate);
 await openDB().catch(e=>log(e.message));if(!dbHandle)log('无持久缓存');
 let fresh=false,folder='';
 if(N){
  N.files(r=>enqueue(r));N.warning(warn);
  const data=await N.boot(freshPrefs);
  fresh=!!data.firstLaunch;folder=data.libraryPath||'';
  if(fresh)S.guidePending=true;
  await enqueue(data,true);
 }else{
  const items=await storeDB('files',null,null,'getAll').catch(()=>[]);
  fresh=freshPrefs&&!items?.length;
  if(fresh)S.guidePending=true;
  await enqueue({items:items||[]},true);
 }
 if(fresh)beginGuide(true,folder);
 else if(!S.guidePending&&S.home!=='now'&&!requested&&view==='now')view=S.home;
 else if(S.guidePending)beginGuide(true);
 if(!busy)render();B.dataset.ready='true';
}
window.addEventListener('unhandledrejection',e=>warn(e.reason));
window.addEventListener('resize',()=>{if(!mini&&!movingMini)requestAnimationFrame(drawWave)});
window.addEventListener('beforeunload',storePosition);
startup().then(releaseStart).catch(e=>{log(String(e));render();warn(e)});


function hideMenu(restore=false){
 const box=by('menu');
 if(box.hidden)return;
 box.hidden=true;
 if(restore)box.trigger?.focus({preventScroll:true});
 box.trigger=null;
}
function menu(e,rows,id=''){
 settleAnchors();closeChoice();
 const box=by('menu'),trigger=e.target.closest('button');
 const anchor=box.contains(e.target)?box.trigger:trigger;
 box.trigger=anchor;
 box.innerHTML=rows.filter(Boolean).map(row=>row==='-'?'<hr>':`<button type="button" data-a="${row[0]}" data-id="${esc(id)}" data-key="${esc(row[3]||'')}">${icon(row[1],16)}<span>${esc(row[2])}</span></button>`).join('');
 const a=anchor?.getBoundingClientRect();
 const panel=anchor?.closest('#panel'),bounds=panel?floatingBounds(anchor):{top:7,left:7,right:innerWidth-7,bottom:innerHeight-7};
 box.style.maxHeight=Math.max(40,Math.min(innerHeight*.85,bounds.bottom-bounds.top))+'px';
 box.style.maxWidth=(bounds.right-bounds.left)+'px';
 box.hidden=false;box.scrollTop=0;
 let pointer=e.type==='contextmenu'||!a;
 let x=pointer?e.clientX:a.left,y=pointer?e.clientY:a.bottom+5;
 if(!pointer&&x+box.offsetWidth>bounds.right)x=a.right-box.offsetWidth;
 if(!pointer&&y+box.offsetHeight>bounds.bottom)y=a.top-5-box.offsetHeight;
 box.style.left=clip(x,bounds.left,bounds.right-box.offsetWidth)+'px';
 box.style.top=clip(y,bounds.top,bounds.bottom-box.offsetHeight)+'px';
 box.querySelector('button')?.focus({preventScroll:true});
}
function menuKey(e){
 let box=by('menu');if(box.hidden)return false;
 if(e.key==='Escape'||e.key==='Tab'){if(e.key==='Escape')e.preventDefault();hideMenu(true);return true}
 let items=Array.from(box.querySelectorAll('button')),i=items.indexOf(D.activeElement);
 if(items.length){
  let pos={Home:0,End:items.length-1,ArrowDown:(i+1)%items.length,ArrowUp:(i+items.length-1)%items.length};
  if(Object.hasOwn(pos,e.key)){e.preventDefault();let next=items[pos[e.key]];next.focus({preventScroll:true});
   if(next.offsetTop<box.scrollTop)box.scrollTop=next.offsetTop;
   else if(next.offsetTop+next.offsetHeight>box.scrollTop+box.clientHeight)box.scrollTop=next.offsetTop+next.offsetHeight-box.clientHeight}
 }
 return true;
}
function moreMenu(e,id){
 let t=get(id);if(!t)return;
 let inList=view==='list',inQueue=view==='queue'||(view==='now'&&tab==='queue');
 menu(e,[
 phone&&(inList||view==='queue')&&['phoneShift','ChevronUp','上移','-1'],phone&&(inList||view==='queue')&&['phoneShift','ChevronDown','下移','1'],['carryOne','ArrowLeftRight','随身携带'],['info','Info','曲目信息与原始标签'],['cover','ImagePlus','设置封面'],['edit','Pencil','修正本地显示'],['compare','Columns2','版本对照'],'-',
 ['favorite','Heart',S.fav.includes(id)?'取消喜欢':'喜欢'],['toList','ListPlus','添加到歌单…'],
 id!==nowId()&&['playNext','ListStart','下一首播放'],id!==nowId()&&['append','ListEnd','加入队列末尾'],
 inList&&['removeListSong','Minus','从歌单移除'],inQueue&&id!==nowId()&&['unqueue','ListX','从队列移除'],
 ['wordOpen','Captions','歌词匹配'],id===nowId()&&['lyric','Mic2','载入本地歌词'],t.art&&['expand','Maximize','查看封面'],
 '-',N&&!phone&&['show','FolderOpen','在文件夹中显示'],['forget','CircleMinus','移出音乐库']
 ],id);
}
function promptBox(title,value,action,callback,message=''){
 let dlg=by('dialog');dlg.className='';
 dlg.innerHTML=`<form method="dialog"><h2>${esc(title)}</h2>${message?`<p class="hint">${esc(message)}</p>`:''}${value!==null?`<input maxlength="110" required autocomplete="off" class="entry" value="${esc(value)}">`:''}<div class="row"><button type="button" class="textbtn" data-a="cancel">取消</button><button type="submit" class="textbtn primary">${esc(action)}</button></div></form>`;
 dlg.showModal();dlg.querySelector('input')?.select();
 dlg.querySelector('form').onsubmit=e=>{e.preventDefault();let text=dlg.querySelector('input')?.value.trim();if(value!==null&&!text)return;dlg.close();callback(text)};
}
function createList(id='',ids){
 promptBox('新建播放列表','', '创建',name=>{
  let p={name,id:uid(),ids:ids||((id&&get(id))?[id]:[])};
  S.lists.push(p);save();renderNav();notify('已创建 '+p.name);
 });
}
function toggleFav(id=nowId()){
 if(!id||!get(id))return;
 let on=S.fav.includes(id);S.fav=on?S.fav.filter(x=>x!==id):[id,...S.fav];save();render();
}
function resetSound(){
 S.preset=0;
 for(let k of ['eq','eqOn','mode','speed','balance','pre','limit','loud','pitch'])S[k]=structuredClone(defaults[k]??false);
 applySound();save();render();showPanel('eq');
}
function backup(){
 let data={version:1,tracks:[...lib.values()].map(t=>({id:t.id,name:t.name,size:t.size})),prefs:{...S,commonProfile:null,gears:S.gears.map(({device,output,route,routeLabel,...g})=>g)}};
 download('Timbre-backup.json',new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
}
async function restore(file){
 if(!file||file.size>1e7)throw Error('备份文件过大');
 let data=JSON.parse(await file.text());
 if(data.version!==1||!data.prefs||!Array.isArray(data.tracks))throw Error('不是 Timbre 备份');
 let remap=new Map();
 for(let t of data.tracks){let found=get(t.id)||collection.find(x=>x.name===t.name&&x.size===t.size);if(found)remap.set(t.id,found.id)}
 if(!remap.size&&data.tracks.length)throw Error('没有匹配的歌曲，请先导入音频');
 let p=data.prefs,ids=arr=>valid(arr.map(i=>remap.get(i)));
 let update={fav:ids(p.fav),recent:ids(p.recent),lists:p.lists.map(x=>({name:String(x.name).slice(0,110),id:uid(),ids:ids(x.ids)})),marks:{},counts:{},tweaks:{}};
 for(let [a,b] of remap){
  if(p.marks[a])update.marks[b]=p.marks[a].filter(m=>Number.isFinite(m.t)).map(m=>({name:String(m.name),t:m.t,id:uid(),end:Number.isFinite(m.end)?m.end:null}));
  if(p.counts[a])update.counts[b]=Number(p.counts[a])||0;
  if(p.tweaks[a])update.tweaks[b]=Object.fromEntries(Object.entries(p.tweaks[a]).filter(([k,v])=>(Object.hasOwn(roles,k)||['title','album'].includes(k))&&typeof v==='string'));
 }
 for(let k of ['loose','tint','wave','remember','limit','loud','eqOn','pitch','shuffle','reverse'])if(typeof p[k]==='boolean')update[k]=p[k];
 if(Array.isArray(p.eq)&&p.eq.length===10&&p.eq.every(x=>Number.isFinite(x)&&Math.abs(x)<=12))update.eq=p.eq;
 for(let [k,min,max] of [['speed',.5,2],['balance',-100,100],['pre',-18,10],['smooth',0,.95]])if(Number.isFinite(p[k]))update[k]=clip(p[k],min,max);
 if(Array.isArray(p.presets))update.presets=p.presets.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x.length===11&&x.slice(1).every(n=>Number.isFinite(n)&&Math.abs(n)<=12));
 Object.assign(update,restoreExtras(p,remap),personalPrefs(p));if(Array.isArray(p.looks))update.looks=cleanLooks(p.looks);
 promptBox('恢复曲库备份',null,'恢复',()=>{stopSet();Object.assign(S,update);setDraft=S.mixDraft||null;lib.forEach(applyInfo);indexLibrary();save();applyPersonal();applyMotion();applySound();theme();navigate('now');notify('已恢复')},`匹配到 ${remap.size} / ${data.tracks.length} 首。将覆盖现有歌单、片段、喜欢、显示修正和部分偏好。`);
}
function handleClick(e){
 let el=e.target.closest('[data-a]');if(!el)return;
 let {a,id,key}=el.dataset;
 let t=get(id)||current,p=S.lists.find(p=>p.id===filter);
 if(!by('menu').hidden&&by('menu').trigger===el){hideMenu(true);return}
 if(a!=='toList')hideMenu();
 if(releaseAction(a,id,key,el,e,t)||personalAction(a,id,key,el,e))return;
 if(a.startsWith('word')){wordAction(a,id,t,key).catch(warn);return}
 if(newAction(a,id,key,e,t))return;
 if(handleArtAction(a,t,key))return;
 switch(a){
 case 'go':navigate(id,key||'');break;
 case 'back':view==='focus'?switchFocus():back();break;
 case 'forward':back(true);break;
 case 'focus':switchFocus();break;
 case 'visual':navigate('visual');break;
 case 'mini':requestMini();break;
 case 'min':case 'max':case 'close':case 'quit':N?.action(a).catch(warn);break;
 case 'full':if(N)N.action('full');else if(D.fullscreenElement)D.exitFullscreen();else D.documentElement.requestFullscreen()?.catch(warn);break;
 case 'play':toggle();break;
 case 'prev':advance(-1);break;
 case 'next':advance(1);break;
 case 'mute':setVolume(S.volume?0:S.lastVol||.45);break;
 case 'shuffle':S.shuffle=!S.shuffle;randomPool=[];switches=[];notify(S.shuffle?'随机播放':'顺序播放');save();dock();break;
 case 'repeat':S.repeat=(S.repeat+1)%3;notify(['顺序播放','列表循环','单曲循环'][S.repeat]);save();dock();break;
 case 'loop':markLoop(loop.a===null?'a':loop.b===null?'b':'clear');break;
 case 'pointA':markLoop('a');break;
 case 'pointB':markLoop('b');break;
 case 'clearLoop':markLoop('clear');break;
 case 'mark':if(t)newMark();break;
 case 'renameMark':case 'deleteMark':{
  let arr=Object.values(S.marks).find(arr=>arr.some(m=>m.id===id)),m=arr.find(m=>m.id===id);
  if(a==='renameMark')promptBox('片段名称',m.name,'保存',n=>{m.name=n;save();render()});
  else{arr.splice(arr.indexOf(m),1);save();render();notify('片段已移除')}
  break;
 }
 case 'recall':{
  let m=S.marks[id]?.find(m=>m.id===key);if(!m)return;
  if(id!==nowId())select(id,true,m.t);else{jump(m.t);play()}
  loop=m.end?{a:m.t,b:m.end}:{a:null,b:null};updateLoop();drawWave();break;
 }
 case 'tab':if(tab!==id){S.tab=tab=id;save();renderPage(false);moveIn(by('detail'),[{opacity:.48,transform:'translateY(5px)'},{opacity:1,transform:'none'}],160)}break;
 case 'line':jump(+id);if(audio.paused)play();break;
 case 'lyric':by('lrc').click();break;
 case 'favorite':toggleFav(id||nowId());break;
 case 'album':rememberFind();if(t)navigate('album',albumKey(t));break;
 case 'artist':rememberFind();navigate('artist',decodeURIComponent(id));break;
 case 'row':playGroup(listSongs().map(t=>t.id),id);break;
 case 'queuePlay':if(id===nowId())toggle();else select(id,true);break;
 case 'playTile':{
  let val=decodeURIComponent(id);
  playGroup(sortSongs(collection.filter(t=>view==='albums'?albumKey(t)===val:names(t).includes(val)),'album',false).map(t=>t.id));break;
 }
 case 'playGroup':case 'randomGroup':playGroup(listSongs().map(t=>t.id),null,a==='randomGroup');break;
 case 'moreRows':moreCount+=120;renderPage();break;
 case 'reverse':S.reverse=!S.reverse;save();indexLibrary();renderPage();break;
 case 'more':moreMenu(e,t.id);break;
 case 'expand':{
  if(!t?.art){if(t)showPanel('cover',t.id);return}
  let dlg=by('dialog');dlg.className='zoom';dlg.innerHTML=art(t);dlg.showModal();break;
 }
 case 'cancel':by('dialog').close();break;
 case 'import':menu(e,[['add','FilePlus2','添加文件或歌单'],['folder','FolderPlus','添加文件夹'],N&&['rescan','RefreshCw','重新扫描']]);break;
 case 'folder':case 'add':choose(a==='folder');break;
 case 'rescan':if(N){closePanel();enqueue(N.boot(),false,true)}break;
 case 'disconnect':if(N)promptBox('停止扫描此文件夹？',null,'移除',()=>{closePanel();enqueue(N.disconnect(decodeURIComponent(id)),false,true)},'只从曲库中移除，原文件保持不变。');break;
 case 'forget':promptBox('从音乐库移除？',null,'移除',()=>{let was=!audio.paused;dispose(id,true);indexLibrary();ensureCurrent(was);if(view==='album'&&!listSongs().length)navigate('albums');save();render()},'从歌单和片段中移除这首歌。磁盘上的文件会保留。');break;
 case 'show':N?.show(t.id);break;
 case 'saveCover':if(coverFile(t))download((t.album||t.title).replace(/[<>:"/\\|?*]/g,'_')+'.'+(coverFile(t).type.split('/')[1]||'jpg'),coverFile(t));break;
 case 'newList':createList(id);break;
 case 'toList':menu(e,[['newList','Plus','新建播放列表'],'-',...S.lists.map(p=>['addList','ListMusic',p.name,p.id])],id);break;
 case 'addList':{
  let list=S.lists.find(x=>x.id===key);if(!list)return;
  if(!list.ids.includes(id)){list.ids.push(id);notify('已添加到 '+list.name);save();render()}else notify('这首歌已在歌单中');break;
 }
 case 'removeListSong':if(p){p.ids=p.ids.filter(i=>i!==id);save();render()}break;
 case 'listMenu':if(view==='list'){menu(e,[['carryList','ArrowLeftRight','随身携带'],['convertSet','AudioLines','转为现场歌单'],['rename','Pencil','重命名'],['export','Download','导出歌单'],['delete','Trash2','删除歌单']]);break}
 if(view==='recent'){menu(e,[['clearRecent','Trash2','清空最近播放']]);break}
 case 'queueMenu':menu(e,[['queue','ListMusic','打开完整队列'],['saveQueue','ListPlus','保存为歌单'],['clearQueue','ListX','只保留当前歌曲']]);break;
 case 'rename':if(p)promptBox('重命名歌单',p.name,'保存',name=>{p.name=name;save();render()});break;
 case 'delete':if(p)promptBox('删除歌单？',null,'删除',()=>{S.lists=S.lists.filter(x=>x!==p);save();navigate('songs')},p.name+' 中的音乐文件将保留。');break;
 case 'clearRecent':S.recent=[];save();render();break;
 case 'queue':if(view==='queue')back();else navigate('queue');break;
 case 'export':exportList(listSongs().map(t=>t.id),p?.name||viewNames[view]||'Timbre');break;
 case 'saveQueue':createList('',[...S.queue]);break;
 case 'clearQueue':S.queue=current?[nowId()]:[];save();render();break;
 case 'playNext':case 'append':addToQueue(id,a==='playNext');break;
 case 'unqueue':if(id!==nowId()){S.queue=S.queue.filter(x=>x!==id);save();render()}break;
 case 'sleep':menu(e,[['timer','Moon','曲末停止','-1'],...[15,30,45,60,90].map(n=>['timer','Timer',n+' 分钟',String(n)]),['timer','X','关闭定时','0']]);break;
 case 'timer':setSleep(+key);if(openPanel==='settings')showPanel('settings');break;
 case 'dismiss':closePanel();break;
 case 'info':case 'settings':case 'eq':case 'keys':case 'edit':case 'diag':case 'license':showPanel(a,id);break;
 case 'toggle':{
  S[id]=!S[id];el.classList.toggle('checked',S[id]);el.setAttribute('aria-checked',String(S[id]));
  if(id==='reduceMotion')applyMotion();
  if(id==='loose'){lib.forEach(applyInfo);indexLibrary();render()}
  if(id==='tint')theme();
  if(id==='wave')drawWave();
  if(['eqOn','limit','loud','pitch'].includes(id)){applySound();dock()}
  save();break;
 }
 case 'saveEdit':case 'resetEdit':{
  if(a==='resetEdit')delete S.tweaks[id];
  else S.tweaks[id]=Object.fromEntries(new FormData(by('editForm')));
  applyInfo(t);indexLibrary();save();closePanel();render();notify('已更新本地显示');break;
 }
 case 'savePreset':promptBox('保存均衡器预设','','保存',name=>{S.presets.push([name,...S.eq]);S.preset=builtins.length+S.presets.length-1;save();showPanel('eq')});break;
 case 'resetEq':S.preset=0;S.eq=Array(10).fill(0);S.pre=0;applySound();save();showPanel('eq');break;
 case 'resetSound':resetSound();break;
 case 'scope':S.shape=id;save();renderPage();break;
 case 'compare':if(id&&id!==nowId()){ref.a=nowId();ref.b=id;ref.startA=ref.startB=0}showPanel('compare');break;
 case 'audition':if(ref[id]){if(nowId()===ref[id])toggle();else select(ref[id],true,ref['start'+id.toUpperCase()]);showPanel('compare')}break;
 case 'setRef':if(nowId()===ref[id]){ref['start'+id.toUpperCase()]=audio.currentTime;showPanel('compare')}else notify('先试听该版本，再标记位置');break;
 case 'swap':if(ref.a===ref.b||!get(ref.a)||!get(ref.b))return notify('请选择两首不同的歌');compareSwitch();break;
 case 'resetRef':jump(nowId()===ref.b?ref.startB:ref.startA);play();break;
 case 'match':ref.matched=!ref.matched;applySound();showPanel('compare');break;
 case 'saveLog':download('Timbre-log.txt',new Blob([by('panel').innerText],{type:'text/plain'}));break;
 case 'backup':backup();break;
 case 'restore':by('restore').click();break;
 }
}
D.addEventListener('click',handleClick);
D.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu')&&!by('menu').trigger?.contains(e.target))hideMenu();if(e.target.id==='shade')closePanel()});
by('dialog').addEventListener('click',e=>{if(e.target.id==='dialog')by('dialog').close()});
D.addEventListener('contextmenu',e=>{
 if(windowsShell&&e.target.closest('[data-a="close"]')){
  e.preventDefault();menu(e,[['close','PanelBottomClose',closeChoices.find(([k])=>k===closeBehavior)[1]],...(closeBehavior==='quit'?[]:[['quit','LogOut','退出 Timbre']])]);return;
 }
 let item=e.target.closest('[data-song]');if(item){e.preventDefault();moreMenu(e,item.dataset.song)}
});
D.addEventListener('input',e=>{
 let el=e.target,v=Number(el.value),key=el.dataset.range;
 if(el.id==='find'){
  if(e.isComposing)return;
  stopSnippet();keyword=el.value;moreCount=120;findType='all';
  findRefresh();
  return;
 }
 if(!key)return;
 fill(el);
 if(key==='volume')return setVolume(v/100);
 if(key==='smallseek')return jump(v/1000*duration());
 if(key==='speed')return setRate(v);
 if(key.startsWith('eq')){
  let i=+key.slice(2);S.eq[i]=v;by('band'+i).textContent=v;S.eqOn=true;
  let toggle=$('[data-id="eqOn"]');toggle?.classList.add('checked');toggle?.setAttribute('aria-checked','true');S.preset=-1;syncChoice('preset');
 }else{S[key]=v;by(key+'Val').textContent=key==='pre'?fmtDb(v):key==='balance'?(v||'居中'):v}
 applySound();save();
});
D.addEventListener('change',async e=>{
 let el=e.target,v=el.value;
 if(el.id==='picker'||el.id==='folder'){if(guide){stageWebFiles([...el.files]);el.value='';return}enqueue(webBatch([...el.files]));el.value='';return}
 if(el.id==='lrc'&&current&&el.files.length){let t=current;t.lyrics=t.external=await el.files[0].text();await cacheIt('extra',t.id,{lyrics:t.external});if(current===t){lines=parseLyrics(t.lyrics);tab=S.tab='lyrics';navigate('now')}el.value='';return}
 if(el.id==='restore'){if(el.files[0])restore(el.files[0]).catch(warn);el.value='';return}
});

let seeking=false;
function seekPointer(e,seek){
 const el=by('wave');if(!el||!current)return;
 let r=el.getBoundingClientRect(),x=clip(e.clientX-r.left,0,r.width),t=x/r.width*duration();
 let tip=by('tooltip');tip.style.display='block';tip.style.left=x+'px';tip.textContent=time(t,true);
 if(seek)jump(t);
}
D.addEventListener('pointerdown',e=>{if(e.target.id==='wave'&&e.button===0){seeking=true;e.target.setPointerCapture(e.pointerId);seekPointer(e,true)}});
D.addEventListener('pointermove',e=>{if(e.target.id==='wave'||seeking)seekPointer(e,seeking);else if(by('tooltip'))by('tooltip').style.display='none'});
function endSeek(e){
 if(seeking&&e.pointerType!=='mouse'&&by('tooltip'))by('tooltip').style.display='none';
 seeking=false;
}
D.addEventListener('pointerup',endSeek);
D.addEventListener('pointercancel',endSeek);
D.addEventListener('dblclick',e=>{
 let el=e.target;
 if(el.dataset.range&&['pre','balance','speed'].includes(el.dataset.range)||el.classList.contains('eqslider')){el.value=el.dataset.range==='speed'?1:0;el.dispatchEvent(new Event('input',{bubbles:true}))}
});
let dragDepth=0;
D.addEventListener('dragstart',e=>{let row=e.target.closest('[data-move]');if(row){drag=row.dataset.song;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',drag)}});
function clearDrag(){B.classList.remove('dropping');$$('.dragover').forEach(x=>x.classList.remove('dragover'));drag='';dragDepth=0}
D.addEventListener('dragenter',e=>{e.preventDefault();if(guide)return;dragDepth++;if(!drag&&e.dataTransfer.types.includes('Files')){
 by('drop').textContent=e.dataTransfer.items.length===1&&e.dataTransfer.items[0].type.startsWith('image/')?'松开以设置封面':'松开以添加到曲库';B.classList.add('dropping')}});
D.addEventListener('dragover',e=>{e.preventDefault();let row=e.target.closest('[data-move]');if(drag){$$('.dragover').forEach(x=>x.classList.remove('dragover'));if(row)row.classList.add('dragover')}});
D.addEventListener('dragleave',()=>{if(--dragDepth<=0)B.classList.remove('dropping')});
D.addEventListener('dragend',clearDrag);
D.addEventListener('drop',e=>{
 e.preventDefault();if(guide){clearDrag();return}
 let row=e.target.closest('[data-move]');
 if(row&&drag){
  let ids=row.dataset.move==='list'?S.lists.find(x=>x.id===filter)?.ids:S.queue;
  if(ids)move(ids,drag,row.dataset.song,ids.indexOf(drag)<ids.indexOf(row.dataset.song));
 }else if(e.dataTransfer.files.length){
  let files=[...e.dataTransfer.files];
  if(files.length===1&&/\.(jpe?g|png|webp|gif)$/i.test(files[0].name)){
   const target=openPanel==='cover'?get(selected):get(e.target.closest('[data-song]')?.dataset.song)||current;
   clearDrag();
   if(target&&!by('dialog').open)chooseLocalArt(target,files[0]);else notify('请先选择曲目');
   return;
  }
  let entries=[...e.dataTransfer.items].map(i=>i.webkitGetAsEntry?.()).filter(Boolean);
  enqueue(N?N.drop(files):entries.some(e=>e.isDirectory)?webDrop(entries):webBatch(files));
 }
 clearDrag();
});
D.addEventListener('keydown',e=>{
 let k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
 if(by('syncroom').open){syncKeys(e);return}
 if(k==='enter'&&e.target.id==='wordQuery'){e.preventDefault();by('searchWords').click();return}
 if(by('dialog').open||choiceKey(e)||menuKey(e)||e.isComposing)return;
 if(guide&&!fitting){if(k==='escape'){e.preventDefault();if(!guide.first)finishGuide(true)}return}
 if(guide&&fitting&&k!=='escape'&&k!=='enter'&&k!==' ')return;
 if(!guide&&findKeys(e))return;
 if(k==='enter'&&e.target.id==='personQuery'){e.preventDefault();findArtistClick().catch(warn);return}
 if(k==='enter'&&e.target.id==='fitname'){e.preventDefault();gearAction('fitNext');return}
 if(fitting&&k!=='escape'&&!e.target.matches('input:not([type="range"])')){
  if(k===' '){e.preventDefault();if(!e.repeat)gearAction('fitToggle')}return;
 }
 if(e.target.dataset.lane!=null&&['arrowleft','arrowright'].includes(k)){e.preventDefault();setNudge(+e.target.dataset.lane,(k==='arrowright'?1:-1)*(e.shiftKey?2:1));return}
 if(k==='escape'){
  if(openPanel)panelBack();else if(mini||movingMini)requestMini(false);else if(view==='focus'||focusFlight)switchFocus(false);else if(setRun)stopSet();else if(snippet)stopSnippet();else if(['visual','search','queue'].includes(view))back();else if(e.target.blur)e.target.blur();
  return;
 }
 if(ctrl&&k==='k'){
  e.preventDefault();if(mini)return;
  openSearch(keyword);by('find')?.select();return;
 }
 if(e.target.matches('textarea,input:not([type="range"])')||e.altKey||e.isComposing)return;
 if(ctrl&&view==='sets'&&!openPanel&&!mini&&(k==='z'||k==='y')){
  e.preventDefault();historyStep(k==='y'||e.shiftKey);return;
 }
 if(ctrl&&k==='o'){e.preventDefault();choose(e.shiftKey);return}
 if(ctrl&&k==='m'&&N){e.preventDefault();if(!e.repeat)requestMini();return}
 if(ctrl&&!['arrowleft','arrowright'].includes(k))return;
 if(e.target.matches('input[type=range]')&&k.startsWith('arrow'))return;
 if(k===' '){e.preventDefault();if(!e.repeat){if(view==='sets'&&!setRun&&!openPanel)startSet(true);else toggle()}return}
 if(setRun&&['arrowright','arrowleft','[',']','b','v'].includes(k))return;
 if(k==='arrowright'||k==='arrowleft'){
  e.preventDefault();let s=k==='arrowright'?1:-1;ctrl?advance(s):jump(audio.currentTime+s*(e.shiftKey?.5:5));return;
 }
 if(k==='arrowup'||k==='arrowdown'){e.preventDefault();setVolume(S.volume+(k==='arrowup'?.025:-.025));return}
 if(e.repeat)return;
 if(k==='m')return setVolume(S.volume?0:S.lastVol||.45);
 if(k==='l')toggleFav();
 if(k==='b'&&current)newMark();
 if(k==='['&&current)markLoop('a');
 if(k===']'&&current)markLoop('b');
 if(k==='\\')markLoop('off');
 if(mini||movingMini)return;
 if(k==='f')switchFocus();
 if(k==='q')view==='queue'?back():navigate('queue');
 if(k==='e')openPanel==='eq'?closePanel():showPanel('eq');
 if(k==='?')showPanel('keys');
 if(k==='v')compareSwitch();
});
