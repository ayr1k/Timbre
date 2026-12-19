
const navGroups=[[['now','Disc3','正在播放'],['studio','AudioLines','监听台'],['sets','ListMusic','现场歌单'],['clips','Bookmark','片段收藏']],[['songs','Music2','歌曲'],['albums','GalleryVerticalEnd','专辑'],['artists','UsersRound','音乐人'],['fav','Heart','我喜欢的'],['recent','History','最近播放']]];
const viewNames=Object.fromEntries(navGroups.flat().map(([v,i,n])=>[v,n]));
const empty=(msg,ic='ListMusic',action='')=>`<div class="empty">${icon(ic,32)}<p>${esc(msg)}</p>${action}</div>`;
const favored=(t,small=false)=>btn('favorite','Heart',S.fav.includes(t?.id)?'取消喜欢':'喜欢',S.fav.includes(t?.id)?'on heart':'',t?.id,small?16:20);
const bars=()=>`<span class="bars"><i></i><i></i><i></i><i></i></span>`;
const clickArtist=names=>names.map(n=>`<button data-a="artist" data-id="${esc(attr(n))}" class="link">${esc(n)}</button>`).join('<span class="sep">, </span>');
const miniTitle=t=>`<div class="tiny"><strong>${esc(t.title)}</strong><span>${esc(label(t))}</span></div>`;
const toggleBtn=(key,text)=>`<button aria-label="${esc(text)}" role="switch" aria-checked="${!!S[key]}" data-a="toggle" data-id="${key}" class="switch ${S[key]?'checked':''}"></button>`;
function fill(el){let p=(Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))*100;el.style.setProperty('--p',p+'%')}
function range(a,val,min,max,step=1,cls='',title=''){
 return `<input aria-label="${esc(title||a)}" class="${cls}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-range="${a}" title="${esc(title)}">`;
}
function navButton(k,i,n,id=''){
 let active=view===k&&(!id||filter===id)||k==='albums'&&view==='album'||k==='artists'&&view==='artist';
 return `<button class="navbtn ${active?'active':''}" data-a="go" data-id="${k}" data-key="${id}" title="${esc(n)}">${icon(i,18)}<span>${esc(n)}</span>${k==='now'&&current?bars():''}</button>`;
}
function renderNav(){
 if(phone)return mobileNav();
 let prev=by('navscroll')?.scrollTop||0,scanning=by('scan')?.textContent||'';
 by('nav').innerHTML=`<button class="search ${view==='search'?'chosen':''}" data-a="openFind">${icon('Search',17)}<span>搜索音乐</span><kbd>Ctrl K</kbd></button>
 <div id="navscroll"><button class="navbtn smallfind" data-a="openFind" title="搜索">${icon('Search',17)}</button>${navGroups[0].map(row=>navButton(...row)).join('')}
 <div class="sub">音乐库</div>${navGroups[1].map(row=>navButton(...row)).join('')}
 <div class="sub">播放列表 ${btn('newList','Plus','新建播放列表','','',17)}</div>
 <button class="navbtn iconNew" data-a="newList" title="新建播放列表" aria-label="新建播放列表">${icon('ListPlus',18)}</button>
 ${S.lists.length?S.lists.map(p=>navButton('list','ListMusic',p.name,p.id)).join(''):`<button class="navbtn faint" data-a="newList">${icon('ListPlus',18)}<span>新建歌单</span></button>`}</div>
 <div class="navbottom"><span id="scan">${esc(scanning)}</span><button class="navbtn" data-a="import" title="添加音乐" aria-label="添加音乐">${icon('FolderPlus',18)}<span>添加音乐</span></button>
 <button class="navbtn" data-a="settings" title="设置" aria-label="设置">${icon('Settings2',18)}<span>设置</span></button></div>`;
 if(by('nav').querySelector('kbd'))by('nav').querySelector('kbd').textContent=/mac/i.test(navigator.platform)?'⌘ K':'Ctrl K';
 by('navscroll').scrollTop=prev;
}
function header(){
 if(phone)return mobileHeader();
 let title=viewNames[view]||({list:'播放列表',album:'专辑',artist:'音乐人',queue:'播放队列',search:'搜索',focus:'专注聆听',visual:'频谱视图'})[view]||'Timbre';
 let focus=['focus','visual'].includes(view);
 by('top').innerHTML=`<div class="row navkeys">${focus?btn('back','ChevronDown','退出专注视图'):btn('back','ChevronLeft','后退',trail.length?'':'dim')+btn('forward','ChevronRight','前进',future.length?'':'dim')}<b>${title}</b></div>
 <div class="row tools">${btn('gear','Headphones',gearBy(S.gear)?.name||'耳机管理',gearBy(S.gear)?'on':'')}${btn('sleep','Timer','定时停止',sleepUntil||sleepAfter?'on':'')}${btn('compare','Columns2','版本对照 · V')}${btn(focus?'back':'focus',focus?'Minimize2':'Maximize2',focus?'退出专注视图':'专注聆听 · F')}${N?btn('mini','PictureInPicture2','迷你模式 · Ctrl M'):btn('full','Fullscreen','全屏')}
 ${N?`<div class="win">${btn('min','Minus','最小化','','',16)}${btn('max','Square','最大化 / 还原','','',13)}${btn('close','X','关闭窗口','quit','',17)}</div>`:''}</div>`;
 updateCloseLabel();
}
function dock(){
 if(phone)return mobileDock();
 let t=current,repeatText=['顺序播放','列表循环','单曲循环'][S.repeat];
 by('dock').innerHTML=`<div id="seekrow"><span class="elapsed">0:00</span><div id="timeline"><canvas tabindex="0" role="slider" aria-label="播放进度" aria-valuemin="0" aria-valuemax="100" id="wave"></canvas><div id="tooltip"></div></div><span class="total">–:––</span></div>
 <div class="bottom">
 <div class="dockleft">${t?`<button class="songbtn" data-a="go" data-id="now" title="${esc(t.title)}">${art(t)}${miniTitle(t)}</button>${favored(t,true)}`:`<button data-a="add" class="songbtn">${icon('FolderOpen')}打开音乐文件</button>`}</div>
 <div class="controls">${btn('shuffle','Shuffle','随机播放',S.shuffle?'on':'')}${btn('prev','SkipBack','上一首 · Ctrl ←','skip','',20)}${btn('play','Play','播放 / 暂停 · 空格','major','',24)}${btn('next','SkipForward','下一首 · Ctrl →','skip','',20)}${btn('repeat',S.repeat===2?'Repeat1':'Repeat',repeatText,S.repeat?'on':'')}</div>
 <div class="dockright">${btn('loop','Repeat2','片段循环','abbtn')}${btn('eq','SlidersVertical','均衡器与输出',S.eqOn||S.mode!=='stereo'?'on':'')}${btn('queue','ListMusic','播放队列',view==='queue'?'on':'')}<span class="divider"></span>${btn('mute','Volume2','静音 · M')}${range('volume',S.volume*100,0,100,1,'vol','音量')}</div>
 </div>`;
 if(mini||movingMini)drawMicro();
 updateStatus();updateVolume();updateLoop();syncTime();drawWave();
}
function welcome(){
 return `<div class="welcome"><div class="sleeve"><div class="vinyl"></div><div class="jacket"><div class="jtitle">Timbre<span>01</span></div><svg viewBox="0 0 300 200">${Array.from({length:34},(_,i)=>`<path d="M -5 ${90+4*i} C 72 ${90+4*i}, 93 ${i*8-105}, 159 ${i*5+85} S 243 ${90-i*3}, 310 ${50+i*4}" fill="none" stroke="#ffe0c2" stroke-width="1.3"/>`).join('')}</svg></div></div>
 <h1>把音乐放进来</h1><p>拖入本地歌曲或文件夹，创建你的音乐库。</p>
 <div class="row">${textBtn('folder','添加文件夹','FolderPlus','primary')}${textBtn('add','选择歌曲','Plus')}</div>
 <small>FLAC　 WAV　 MP3　 M4A　 OGG　 OPUS</small></div>`;
}
function queueRow(t,index){
 if(!t)return "";
 let active=t.id===nowId();
 return `<div class="qrow ${active?'current':''}" data-song="${t.id}" data-move="queue" draggable="true">${active?bars():`<span class="trackno">${String(index+1).padStart(2,'0')}</span>`}
 <button class="songbtn" data-a="queuePlay" data-id="${t.id}" title="${esc(t.title)}">${art(t)}${miniTitle(t)}</button>
 <span class="dur">${timeOf(t)}</span>${btn('more','Ellipsis','更多操作','more',t.id)}</div>`;
}
function credits(t,full=false){
 return `<div class="credits">${Object.entries(t.credits).filter(([k,v])=>v.length).map(([k,v])=>`<div><label>${roles[k]}</label><span>${k==='publisher'?esc(v.join(' · ')):clickArtist(v)}</span></div>`).join('')||'<p class="hint">文件没有写入音乐人署名</p>'}</div>
 <div class="row">${textBtn('edit','编辑本地显示','Pencil','subtle',t.id)}${!full?textBtn('info','查看原始标签','FileAudio','subtle',t.id):''}</div>`;
}
function marksList(t){
 let list=S.marks[t.id]||[];
 return list.map(m=>`<div class="marker"><button data-a="recall" data-id="${t.id}" data-key="${m.id}"><code>${time(m.t,true)}${m.end?' – '+time(m.end,true):''}</code><strong>${esc(m.name)}</strong></button>${btn('renameMark','Pencil','修改名称','',m.id,15)}${btn('deleteMark','X','移除片段','',m.id,16)}</div>`).join('');
}
function lyricContent(t){
 activeLine=-1;
 return wordsView(t);
}
function details(t){
 if(tab==='queue')return `<div class="qscroll">${S.queue.slice(0,Math.max(moreCount,S.queue.indexOf(t.id)+20)).map((id,i)=>queueRow(get(id),i)).join('')}${S.queue.length>Math.max(moreCount,S.queue.indexOf(t.id)+20)?textBtn('moreRows','显示更多'):''}</div>`;
 if(tab==='credits')return `<div class="qscroll">${credits(t)}</div>`;
 if(tab==='marks')return `<div class="qscroll"><div class="marktop">${textBtn('mark','收藏当前位置','BookmarkPlus','subtle')}<span id="loopInfo"></span></div>${marksList(t)}</div>`;
 return lyricContent(t);
}
function nowPage(){
 let t=current;
 if(!t)return welcome();
 return `<div class="nowgrid"><div class="sleevewrap">
 <div class="jacket-actions"><button class="artbtn" data-a="${t.art?'expand':'cover'}" data-id="${t.id}" title="${t.art?'查看完整封面':'设置封面'}">${art(t,'hero')}${t.art?icon('Expand',20,'enlarge'):''}</button>${btn('cover','ImagePlus','设置封面','art-action'+(needsArt(t)?' needs-art':''),t.id,18)}</div>
 </div><div class="liner">
 <div class="overline"><button class="codec" data-a="info" data-id="${t.id}" title="音频信息与标签">${icon('AudioWaveform',16)}<span>${esc(t.m.format)}</span></button><span class="spec">${esc([t.m.bits?t.m.bits+' bit':'',t.m.sr?fmtHz(t.m.sr):'',t.m.channels===2?'Stereo':t.m.channels?t.m.channels+' ch':''].filter(Boolean).join('　·　'))}</span></div>
 <div class="songhead"><h1 title="${esc(t.title)}" class="${t.title.length>18?'long':''}">${esc(t.title)}</h1></div>
 <div class="artists">${clickArtist(t.artist)||'未知艺人'}</div>
 <div class="albumline"><button class="link" data-a="album" data-id="${t.id}">${esc(t.album||'未知专辑')}</button>${t.year?'  ·  '+esc(t.year):''}</div>
 <div class="tabs">${Object.entries({queue:'播放队列',lyrics:'歌词',credits:'署名',marks:'片段'}).map(([id,n])=>`<button class="${tab===id?'sel':''}" data-a="tab" data-id="${id}">${n}${id==='queue'?`<small>${S.queue.length}</small>`:''}</button>`).join('')}<div class="spacer"></div>${btn(tab==='queue'?'queueMenu':'more','Ellipsis','更多操作','',t.id)}</div>
 <div class="detail" id="detail">${details(t)}</div>
 </div></div>`;
}
function focusPage(){
 let t=current;if(!t)return welcome();
 return `<div class="focusview"><button class="artbtn" data-a="expand">${art(t,'hero')}</button><h1>${esc(t.title)}</h1><p>${esc(label(t))}</p><button id="focusWords" data-a="wordFocus" title="查看歌词" ${!lines.length?'hidden':''}></button></div>`;
}
function tableRow(t,i){
 let active=nowId()===t.id,dragId=view==='list'?'list':view==='queue'?'queue':'';
 return `<div class="tbl track ${active?'current':''}" data-song="${t.id}" ${dragId?`draggable="true" data-move="${dragId}"`:''}><div class="trackno">${active?bars():i+1}</div><button data-a="row" data-id="${t.id}" title="${esc(t.title+' · '+label(t))}" class="songbtn">${art(t)}${miniTitle(t)}</button>
 <button class="colAlbum link" data-a="album" data-id="${t.id}">${esc(t.album||'—')}</button>
 <span class="format">${esc(t.m.format)}${t.m.bits?' '+t.m.bits:''}</span>${favored(t,true)}<span class="dur">${timeOf(t)}</span>${btn('more','Ellipsis','更多操作','more',t.id)}</div>`;
}
function section(title,subtitle,actions='',prefix=''){
 return `<div class="section">${prefix}<div class="sectiontitle"><h1>${esc(title)}</h1><p class="muted">${esc(subtitle)}</p></div><div class="row">${actions}</div></div>`;
}
function tablePage(){
 let songs=listSongs(),p=S.lists.find(p=>p.id===filter);
 let title=({artist:filter,album:songs[0]?.album||'未命名专辑',queue:'播放队列',list:p?.name,search:keyword?'“'+keyword+'”':'搜索音乐'})[view]||viewNames[view];
 let sec=songs.reduce((n,t)=>n+(t.dur||0),0);
 let subtitle=[view==='album'?songs[0]?.credits.albumArtist.join(', ')||songs[0]?.artist[0]:'',songs.length+' 首',sec?Math.floor(sec/60)+' 分 '+Math.floor(sec%60)+' 秒':''].filter(Boolean).join('  ·  ');
 let act=`${songs.length?textBtn('playGroup','全部播放','Play','primary')+btn('randomGroup','Shuffle','随机播放','tinted'):''}${view==='songs'?btn('import','Plus','添加歌曲','tinted'):''}${view==='list'||view==='queue'||view==='recent'?btn('listMenu','Ellipsis','管理','tinted'):''}`;
 let sort=['songs','artist','search'].includes(view);
 if(view==='list'&&songs.length>1)act+=btn('convertSet','AudioLines','转为现场歌单','tinted');
 let top=view==='artist'?personHeader(filter,songs,act):section(title,subtitle,act,view==='album'&&songs.length?art(songs[0],'albpic'):'');
 if(!songs.length)return top+empty(view==='search'?'没有找到匹配的音乐':view==='list'?'在歌曲的更多菜单里添加到此歌单':'这里还没有歌曲','Music',view==='songs'?textBtn('add','选择音频文件','Plus'):'');
 return top+`<div class="toolrow">${sort?`<label>排序</label>${choiceButton('sort')}${btn('reverse',S.reverse?'ArrowDownWideNarrow':'ArrowUpNarrowWide','切换排序','','',16)}`:view==='list'||view==='queue'?'<span class="hint">拖动曲目可调整顺序</span>':''}<div class="spacer"></div>${textBtn('carryList','随身携带','ArrowLeftRight','subtle')}${textBtn('export','导出歌单','Download','subtle')}</div>
 <div class="tbl tablehead"><span>#</span><span>标题 / 艺人</span><span class="colAlbum">专辑</span><span class="format">格式</span><span></span>${icon('Clock3',14)}<span></span></div>
 ${songs.slice(0,moreCount).map(tableRow).join('')}${songs.length>moreCount?textBtn('moreRows','再显示 120 首','ChevronDown','moreRows'):''}`;
}
function gridPage(){
 let albums=view==='albums',map=new Map();
 for(let t of collection)for(let a of albums?[albumKey(t)]:names(t)){if(!map.has(a))map.set(a,[]);map.get(a).push(t)}
 let sorted=[...map].sort((a,b)=>sortBy(a[0],b[0]));
 let top=section(viewNames[view],`${map.size} ${albums?'张专辑':'位音乐人'}`,albums?'':artistControls());
 if(!map.size)return top+empty('暂无可显示的音乐','Disc3');
 return top+`<div class="tiles ${albums?'':'people'}">${sorted.slice(0,moreCount).map(([name,arr])=>{
  let t=arr[0],title=albums?t.album||'未命名专辑':name;
  return `<div class="tile"><button class="tilebtn" data-a="${albums?'album':'artist'}" data-id="${albums?t.id:attr(name)}">${albums?art(t):artistAvatar(name,t)}<strong>${esc(title)}</strong><span>${albums?esc(t.credits.albumArtist.join(', ')||label(t))+' · ':''}${arr.length} 首</span></button>${btn('playTile','Play','播放','tileplay',attr(name),17)}</div>`;
 }).join('')}</div>${map.size>moreCount?textBtn('moreRows','显示更多','ChevronDown','moreRows'):''}`;
}
function clipsPage(){
 let arr=collection.filter(t=>S.marks[t.id]?.length);
 return section('片段收藏',phone?'在播放页的「片段收藏」里标记位置或保留循环。':'在播放时按 B 标记位置，也可以保存一段 A–B 循环')+(arr.length?arr.map(t=>`<div class="clipgroup" data-song="${t.id}"><button class="songbtn" data-a="queuePlay" data-id="${t.id}">${art(t)}${miniTitle(t)}</button>${marksList(t)}</div>`).join(''):empty('听到喜欢的部分，按 B 留在这里','Bookmark'));
}
