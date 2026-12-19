// The phone has its own navigation stack, full player and gesture model. The
// library, tag parser, mixer and preferences are the same as on the desktop.
let mobileScreen='sleeve',mobileLast='mobileLibrary',photoReport='',phoneHidden=false,mediaStamp=0;
const phoneRoots=['mobileLibrary','mobileLists','sets','mobileTools'];
if(phone){
 Object.assign(viewNames,{mobileLibrary:'音乐库',mobileLists:'播放列表',mobileTools:'听音室'});
 Object.assign(frames,{classic:['经典','大封面，控制在下方'],vinyl:['唱片','封套与黑胶唱片'],compact:['精简','小封面与滚动歌词']});

 if(freshPrefs)S.home='mobileLibrary';
 if(S.layout==='compact')mobileScreen='lyrics';
 if(S.startTab!=='last')mobileScreen=S.startTab;
 else if(['sleeve','queue','lyrics','credits','marks'].includes(S.phoneDetail))mobileScreen=S.phoneDetail;
}
function mobileNav(){
 const host=by('nav'),scan=by('scan')?.textContent||'';
 const links=[['mobileLibrary','Library','音乐库'],['mobileLists','ListMusic','歌单'],['sets','AudioLines','现场'],['mobileTools','Headphones','听音室']];
 if(phoneRoots.includes(view))mobileLast=view;
 const active=view==='list'?'mobileLists':view==='studio'||view==='clips'?'mobileTools':view==='now'||view==='focus'?mobileLast:view==='sets'?'sets':phoneRoots.includes(view)?view:'mobileLibrary';
 B.dataset.mobile=view;
 host.innerHTML=`<span id="scan">${esc(scan)}</span>${links.map(([v,i,n])=>`<button data-a="phoneTab" data-id="${v}" aria-current="${v===active?'page':'false'}">${icon(i,22)}<span>${n}</span></button>`).join('')}`;
}
function mobileHeader(){
 const player=view==='now'||view==='focus',root=phoneRoots.includes(view);
 const title=player?(view==='focus'?'专注聆听':'正在播放'):viewNames[view]||({list:'歌单',queue:'播放队列',search:'搜索',album:'专辑',artist:'音乐人',visual:'监听台'})[view]||'Timbre';
 by('top').innerHTML=`<div class="row">${player?btn('phoneDown','ChevronDown','收起播放页'):root?$('.wordmark svg').outerHTML:btn('back','ChevronLeft','返回')}<strong>${esc(title)}</strong></div>
 <div class="row">${player?btn('gear','Headphones','耳机管理',S.gear?'on':'')+btn('more','Ellipsis','曲目操作','',nowId()):view==='mobileLists'?btn('newList','Plus','新建歌单'):view==='sets'?btn('librarySet','FolderOpen','我的现场歌单')+btn('newSet','Plus','新建现场歌单'):view==='search'?'':btn('openFind','Search','搜索')+btn('settings','Settings2','设置')}</div>`;
}
function mobileDock(){
 const t=current,full=['now','focus'].includes(view)&&!!t;
 B.classList.toggle('fullPhone',full);
 const host=by('dock');
 const transport=`<div class="controls">${btn('shuffle','Shuffle','随机播放',S.shuffle?'on':'','',21)}${btn('prev','SkipBack','上一首','skip','',25)}${btn('play','Play','播放','major','',27)}${btn('next','SkipForward','下一首','skip','',25)}${btn('repeat',S.repeat===2?'Repeat1':'Repeat',['顺序播放','列表循环','单曲循环'][S.repeat],S.repeat?'on':'','',22)}</div>`;
 const small=`<div class="phoneStrip">${t?`<button class="songbtn" data-a="phoneUp">${art(t)}${miniTitle(t)}</button>${btn('play','Play','播放')}${btn('next','SkipForward','下一首')}${btn('queue','ListMusic','播放队列')}`:`<button class="songbtn" data-a="folder">${icon('FolderPlus')}添加音乐文件夹</button>${btn('carryHome','ArrowLeftRight','随身音乐')}`}</div>`;
 host.innerHTML=full?`<div id="seekrow"><span class="elapsed">0:00</span><div id="timeline"><canvas tabindex="0" role="slider" aria-label="播放进度" aria-valuemin="0" aria-valuemax="100" id="wave"></canvas><div id="tooltip"></div></div><span class="total">–:––</span></div>
 ${transport}
 <div class="phoneActions">${btn('phoneLyrics','Captions','歌词',mobileScreen==='lyrics'?'on':'')+btn('eq','SlidersHorizontal','调音',S.eqOn?'on':'')+btn('phoneOptions','CircleEllipsis','更多播放选项')+btn('queue','ListMusic','播放队列')}</div>`:small;
 updateStatus();updateVolume();updateLoop();syncTime();drawWave();
}
function phoneAlbum(t,i){
 return `<button class="recentCover" data-a="album" data-id="${t.id}">${art(t)}<strong>${esc(t.album||t.title)}</strong><small>${esc(label(t))}</small></button>`;
}
function phoneIntro(){
 return `<div class="phoneIntro">${albumObject()}<h1>从第一张专辑开始</h1><p>选择音乐文件夹，或从电脑接收歌单。</p><div class="row">${textBtn('folder','添加文件夹','FolderPlus','primary')}${textBtn('add','选歌','Plus')}</div>${textBtn('carryHome','随身音乐','ArrowLeftRight','subtle')}</div>`;
}
function mobilePage(){
 let t=current;
 if(view==='mobileTools')return `<div class="phoneTools">${t?`<button class="phoneMonitor" data-a="go" data-id="studio">${art(t)}<span>${icon('Activity',26)}<b>监听台</b><small>${esc(fullInfo(t))}</small></span></button>`:''}
 <h3>播放</h3>${prefsLink('gear','Headphones','耳机管理',gearBy(S.gear)?.name||'通用')+prefsLink('eq','SlidersHorizontal','调音与输出')+prefsLink('sleep','Timer','定时停止')+prefsLink('compare','Columns2','版本对照')+prefsLink('phoneClips','Bookmark','片段收藏')}
 <h3>曲库</h3>${prefsLink('carryHome','ArrowLeftRight','随身音乐','Timbre Carry')+prefsLink('wordShelf','Captions','歌词管理')+prefsLink('covers','Images','封面管理')+prefsLink('settings','Settings2','设置')}</div>`;
 if(view==='mobileLists'){
  return `<div class="phoneLibrary">${navButton('fav','Heart','我喜欢的')+navButton('recent','History','最近播放')+navButton('queue','ListMusic','播放队列')}</div>
  <div class="row spread"><h3>我的歌单</h3>${btn('carryHome','ArrowLeftRight','随身音乐')}</div>
  ${S.lists.map(p=>`<button class="plist songbtn" data-a="go" data-id="list" data-key="${esc(p.id)}">${art(get(p.ids[0]))}<span class="tiny"><strong>${esc(p.name)}</strong><span>${p.ids.length} 首</span></span>${icon('ChevronRight',16)}</button>`).join('')||textBtn('newList','创建第一张歌单','Plus','primary')}`;
 }
 if(!collection.length||view==='now'&&!t)return phoneIntro();
 if(view==='mobileLibrary'){
  const recent=valid([nowId(),...S.recent,...collection.map(t=>t.id)]).map(get);
  const seen=new Set(),covers=recent.filter(t=>{let k=albumKey(t);if(seen.has(k))return false;seen.add(k);return true}).slice(0,12);
  return `<div class="phoneLibrary">${navButton('songs','Music2','歌曲')+navButton('albums','GalleryVerticalEnd','专辑')+navButton('artists','UsersRound','音乐人')}</div>
  <div class="row spread"><h3>专辑</h3>${textBtn('import','添加音乐','Plus','subtle')}</div>
  <div class="recentRail">${covers.map(phoneAlbum).join('')}</div>
  <div class="row spread"><h3>最近添加</h3>${textBtn('go','全部歌曲','ChevronRight','subtle','songs')}</div>
  ${sortSongs(collection,'date',true).slice(0,14).map((v,i)=>`<div class="phoneSong"><button class="songbtn" data-a="recentSong" data-id="${v.id}">${art(v)}${miniTitle(v)}</button>${btn('more','Ellipsis','更多','',v.id)}</div>`).join('')}`;
 }
 const detail=mobileScreen!=='sleeve';
 if(detail)tab=mobileScreen;
 const hero=`<div class="phoneRecord"><button class="artbtn" data-a="${t.art?'expand':'cover'}" data-id="${t.id}" aria-label="查看封面">${art(t,'hero')}</button></div>`;
 const head=`<div class="phoneMeta"><div><h1>${esc(t.title)}</h1><div class="artists">${clickArtist(t.artist)||'未知艺人'}</div></div>${favored(t)}</div>`;
 return `<div class="phonePlayer ${detail?'withDetail':''}">${detail?`<button data-a="phoneSleeve" class="songbtn playingReturn">${art(t)}${miniTitle(t)}${icon('ChevronDown',19)}</button><div class="detail" id="detail">${details(t)}</div>`:`${hero}<button class="formatLine" data-a="info" data-id="${t.id}">${icon('AudioWaveform',15)} ${esc(fullInfo(t))}</button>${head}`}</div>`;
}
function mobileFinish(){
 for(const el of $$('#page [draggable]'))el.draggable=false;
 const heading=$('#page .sectiontitle h1');
 if(heading&&heading.textContent===$('#top strong')?.textContent)heading.hidden=true;
 if(['list','queue'].includes(view)&&$('.toolrow .hint'))$('.toolrow .hint').textContent='在曲目菜单里调整顺序';
 if(view==='sets'){
  const grid=$('.setgrid');
  if(grid&&by('setdesk')){
   grid.insertAdjacentHTML('beforebegin',chips('phoneDesk',[[0,'曲序'],[1,'衔接 '+(joinIndex+1)]],B.classList.contains('editPair')?1:0));
   grid.classList.add('phoneDesk');
   $('.setlist > .row strong')?.insertAdjacentHTML('afterend','<span class="spacer"></span><button class="textbtn" id="phonePlaySet" data-a="playSet">'+icon('Play',16)+'播放整场</button>');
   updateSetButton();
  }
 }
}
function toPhoneDetail(v){
 S.phoneDetail=v;save();
 if(view!=='now'){mobileScreen=v;navigate('now');return}
 mobileScreen=v;renderPage(false);mobileDock();
 if(motionAllowed())moveIn($('.phonePlayer'),[{opacity:.4,transform:'translateY(8px)'},{opacity:1,transform:'none'}],200);
}
function phoneDown(){
 if(view==='focus')return switchFocus(false);
 if(view==='now'&&mobileScreen!=='sleeve'){toPhoneDetail('sleeve');return}
 if(trail.length)back();else navigate(mobileLast,'',false);
}
function mobileAction(a,id,key,e){
 switch(a){
 case 'phoneTab':if(a&&view===id)by('page').scrollTo({top:0,behavior:motionAllowed()?'smooth':'instant'});else{trail=[];future=[];navigate(id,'',false)}break;
 case 'phoneUp':navigate('now');break;
 case 'phoneDown':phoneDown();break;
 case 'recentSong':playGroup(sortSongs(collection,'date',true).map(t=>t.id),id);break;
 case 'phoneClips':navigate('clips');break;
 case 'phoneLyrics':toPhoneDetail(mobileScreen==='lyrics'?'sleeve':'lyrics');break;
 case 'phoneSleeve':toPhoneDetail('sleeve');break;
 case 'phoneCredits':toPhoneDetail('credits');break;
 case 'phoneMarks':toPhoneDetail('marks');break;
 case 'phoneDesk':B.classList.toggle('editPair',id==='1');renderPage(false);break;
 case 'join':B.classList.add('editPair');return false;
 case 'phoneShift':{
  let arr=view==='list'?S.lists.find(p=>p.id===filter)?.ids:S.queue;
  if(arr){const dst=arr[arr.indexOf(id)+Number(key)];if(dst)move(arr,id,dst,+key>0)}break;
 }
 case 'phoneOptions':menu(e,[['phoneCredits','UsersRound','创作人员'],['phoneMarks','Bookmark','片段收藏'],['loop','Repeat2',loop.a===null?'设定循环起点':loop.b===null?'设定循环终点':'关闭片段循环'],['compare','Columns2','版本对照'],['sleep','Timer','定时停止'],['focus','Maximize2','专注聆听'],['carryOne','ArrowLeftRight','随身携带']],nowId());break;
 default:return false;
 }
 return true;
}
function reportMobile(){
 if(!phone)return;
 const live=!!setRun,t=live?setRun.liveTrack:current;
 const playing=live?!setRun.paused&&!setRun.loading:!audio.paused&&!audio.ended;
 const row={title:live?setRun.announced||setRun.name:t?.title||'Timbre',artist:live?setRun.name:t?label(t):'',key:t?.art||t?.id||'',duration:Math.floor((live?setRun.length||0:duration())*1000),position:Math.floor((live?Math.max(0,ctx.currentTime-setRun.zero):audio.currentTime||0)*1000),playing,live,speed:live?1:S.speed};
 const stamp=++mediaStamp;
 if(playing&&row.key!==photoReport&&t?.art){
  const img=new Image();img.onload=()=>{
   if(stamp!==mediaStamp)return;
   const c=D.createElement('canvas');c.width=c.height=300;c.getContext('2d').drawImage(img,0,0,300,300);
   row.art=c.toDataURL('image/jpeg',.85).split(',')[1];photoReport=row.key;N.nowPlaying(row).catch(warn);
  };img.src=t.art;
 }
 N.nowPlaying(row).catch(warn);
}
async function localMediaURL(t,signal){
 // A Blob URL gives Android a fully seekable local stream across document providers.
 const response=await fetch(t.url,{signal});
 if(!response.ok)throw Error('读取音频失败');
 let data=await response.blob();
 if(/\.flac$/i.test(t.name)){
  // Retain original timing and seek offsets while hiding artwork from the media decoder.
  const blocks=[];let p=4,from=0;
  if(await data.slice(0,4).text()==='fLaC')for(let i=0;i<1024&&p+4<data.size;i++){
   const b=new Uint8Array(await data.slice(p,p+4).arrayBuffer());
   if((b[0]&127)===6){blocks.push(data.slice(from,p),new Uint8Array([(b[0]&128)|1]));from=p+1}
   p+=4+num(b,1,3);if(b[0]&128)break;
  }
  if(blocks.length)data=new Blob([...blocks,data.slice(from)],{type:'audio/flac'});
 }
 return URL.createObjectURL(data);
}
function mobileStart(){
 window.timbreBack=()=>{
  if(!by('menu').hidden)hideMenu();
  else if(choice)closeChoice();
  else if(by('dialog').open)by('dialog').close();
  else if(room.open)closeAlignment();
  else if(openPanel)panelBack();
  else if(guide){if(guide.step>0)guideAction('guidePrev');else return false}
  else if(view==='now'||view==='focus')phoneDown();
  else if(view==='sets'&&B.classList.contains('editPair')){B.classList.remove('editPair');renderPage(false)}
  else if(trail.length)back();
  else if(view!=='mobileLibrary')navigate('mobileLibrary','',false);
  else return false;
  return true;
 };
 window.timbreEvent=cmd=>{
  if(cmd==='background'){phoneHidden=true;storePosition();if(fitting||gearCompare||alignment){pause();stopPair()}return}
  if(cmd==='foreground'){phoneHidden=false;syncTime();drawWave();return}
  if(cmd==='openError')return notify('未能打开这首歌');
  if(cmd==='route')return routeLater();
  if(cmd==='pause'||cmd==='focusError')return pause();
  if(guide||fitting||gearCompare)return;
  if(cmd==='play'){if(setRun)setPause(false);else play()}
  if(!setRun&&cmd.startsWith('seek:'))jump(+cmd.slice(5)/1000);
  if(!setRun&&['next','prev'].includes(cmd))advance(cmd==='next'?1:-1);
 };
 N.ready().catch(warn);audio.addEventListener('seeked',reportMobile);audio.addEventListener('ratechange',reportMobile);
 let finger;
 D.addEventListener('touchstart',e=>{
  const el=e.target.closest('.phoneRecord,.phoneStrip');
  finger=el&&e.touches.length===1?{el,x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
 },{passive:true});
 D.addEventListener('touchend',e=>{
  if(!finger)return;
  const dx=e.changedTouches[0].clientX-finger.x,dy=e.changedTouches[0].clientY-finger.y;
  const strip=finger.el.classList.contains('phoneStrip');finger=null;
  if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.6){e.preventDefault();advance(dx<0?1:-1)}
  else if(Math.abs(dy)>82&&Math.abs(dy)>Math.abs(dx)*1.8){e.preventDefault();if(strip&&dy<0)navigate('now');else if(!strip){if(dy<0)toPhoneDetail('lyrics');else phoneDown()}}
 },{passive:false});
}
