
const styleLabels={flow:'自然淡入',short:'快速交接',drop:'重拍切换',custom:'自定义'};
const setPairKey=(a,b)=>a.id+'>'+b.id;
const makeBook=(ids,name='我的现场')=>({id:uid(),ids:ids.filter(get),name,joins:{}});
for(const book of S.sets)slotsOf(book);
let setDraft=S.mixDraft||null,joinIndex=0,advanced=false,pickIndex=0,showNumber=0,dragSet=-1;
function draftPair(){
 return setDraft?.ids.slice(joinIndex,joinIndex+2).map(get)||[];
}
function draftChanged(group=''){
 trackSetChange(group);
 if(setRun)stopSet();
 S.mixDraft=setDraft;save();
}
function joinFor(book,a,b,i=joinIndex){
 const x=beatInfo(a)||{duration:a.dur,points:[]},y=beatInfo(b)||{duration:b.dur,points:[]};
 const j=book.joins[edgeAt(book,i)];
 return j?fitJoin(j,x.duration,y.duration):suggestJoin(x,y);
}
function suggestedForPair(a,b,style){
 const [x,y]=[beatInfo(a),beatInfo(b)],next=suggestJoin(x,y,style);
 if(style!=='drop')return next;
 // Leave room for the preceding and following transitions in an extended set.
 const before=get(setDraft.ids[joinIndex-1]),after=get(setDraft.ids[joinIndex+2]);
 const entered=before&&setDraft.joins[edgeAt(setDraft,joinIndex-1)],leaving=after&&setDraft.joins[edgeAt(setDraft,joinIndex+1)];
 const min=entered?entered.b+mixSpan(entered)/2+.06:0;
 const max=leaving?leaving.a-mixSpan(leaving)/2-.06:y.duration;
 if(next.a<min)next.a=x.points.find(t=>t>=min)??closestPulse((x.duration+min)/2,x);
 if(next.b>max)next.b=y.points.find(t=>t<=max)??closestPulse(max/2,y);
 return fitJoin(next,x.duration,y.duration);
}
function setDefault(){
 const a=current||collection[0];
 const base=s=>s.replace(/\s*[(（\[].*$/,'').trim().toLowerCase();
 const b=a&&(collection.find(t=>t!==a&&base(t.title)===base(a.title))||S.queue.map(get).find(t=>t&&t!==a)||collection.find(t=>t!==a));
 return makeBook([a?.id,b?.id].filter(Boolean));
}
function setTracks(){
 const counts=segmentCounts(setDraft.ids);
 return setDraft.ids.map((id,i)=>{
  const t=get(id),active=i===joinIndex||i===joinIndex+1;
  const z=get(setDraft.ids[i+1]),j=t&&z&&setDraft.joins[edgeAt(setDraft,i)];
  return `<div class="settrack ${active?'pairing':''}" data-set-index="${i}" draggable="true"><span>${icon('GripVertical',15)}</span><button class="songbtn" data-a="setPick" data-id="${i}" title="更换曲目">${art(t)}${t?segmentLabel(t,i,counts[i]):'重新选择曲目'}</button>${btn('setOptions','Ellipsis','调整曲序或移除','',String(i),16)}</div>
  ${i===setDraft.ids.length-1?'':`<button class="setlink ${i===joinIndex?'selected':''}" data-a="join" data-id="${i}">${icon('AudioLines',15)}${esc(styleLabels[j?.style]||'自然淡入')}<span></span>${icon('ChevronRight',14)}</button>`}`;
 }).join('');
}
function setPage(){
 if(!setDraft||!setDraft.ids.length&&setDraft!==S.mixDraft&&collection.length)setDraft=setDefault();
 slotsOf(setDraft);
 joinIndex=clip(joinIndex,0,Math.max(0,setDraft.ids.length-2));setBaseline();
 const [a,b]=draftPair();
 const saved=S.sets.find(s=>s.id===setDraft.id);
 const actions=`${setDraft.ids.length>1?btn('bounceOpen','Download','导出音频','tinted')+btn('carrySet','ArrowLeftRight','随身携带','tinted'):''}${btn('librarySet','FolderOpen','我的现场歌单','tinted')}${btn('newSet','Plus','新建现场歌单','tinted')}${textBtn('saveSet',saved?'保存修改':'保存歌单','Save','')}`;
 const list=`<div class="setlist"><div class="row spread"><strong>曲序 <small>${setDraft.ids.length}</small></strong>${btn('setPick','Plus','添加下一首','',String(setDraft.ids.length))}</div>${setTracks()}${textBtn('setPick','添加曲目','Plus','subtle',String(setDraft.ids.length))}</div>`;
 const header=`<div class="showhead row spread wrap"><div><button class="bookname" data-a="nameSet"><h1>${esc(setDraft.name)}</h1>${icon('Pencil',16)}</button><p class="hint"><span id="setLength">${setStats()}</span>　<span id="saveStatus">${saved?(JSON.stringify(saved)===JSON.stringify(setDraft)?'已保存':'修改已保留在草稿中'):'本机草稿'}</span></p></div><div class="row">${actions}</div></div>${setDraft.ids.length?mixToolbar():''}`;
 if(!collection.length)return header+empty('添加音乐后即可创建现场歌单','Music',textBtn('add','添加音乐','Plus','primary'));
 if(!a||!b)return header+`<div class="setgrid">${list}${empty('选两首歌，试听它们之间的过渡','AudioLines',textBtn('setPick','选择曲目','Plus','primary',String(!a?joinIndex:joinIndex+1)))}</div>`;
 return header+`<div class="setgrid">${list}<div class="setdesk" id="setdesk">${deskContents(a,b)}</div></div>`;
}
function pairColor(t,i){
 let rgb=t.color||(i?[128,195,221]:[252,174,116]);
 if(i){const first=draftPair()[0]?.color||accentDefault;
  if(rgb.reduce((n,x,j)=>n+Math.abs(first[j]-x),0)<112)rgb=first[0]>first[2]?[121,191,229]:[252,178,120]}
 return rgb.join(',');
}
function deskContents(a,b){
 const mx=beatInfo(a),my=beatInfo(b),ready=!!(mx&&my);
 const j=ready?joinFor(setDraft,a,b):{style:'flow'};
 const strips=[a,b].map((t,i)=>{
  const m=i?my:mx,x=i?j.b:j.a,slot=i?'B':'A';
  return `<div class="mixlane" style="--lane:${pairColor(t,i)}">
  <div class="lanehead"><b>${slot}</b><button class="songbtn" data-a="setPick" data-id="${joinIndex+i}" title="更换曲目">${art(t)}${miniTitle(t)}</button>
   <span>${i?'进入':'退出'} <code id="when${slot}">${ready?time(x,true):'–:––'}</code></span></div>
  <div class="lanePlot"><canvas id="lane${slot}" data-lane="${i}" tabindex="0" role="slider" aria-label="${i?'下一首进入':'上一首退出'}位置"></canvas><i data-track="${t.id}" hidden id="live${slot}"></i></div>
  ${advanced&&ready?`<div class="mixnudge row"><small>${m.bpm?(m.fromTag?'':'约 ')+m.bpm+' BPM':'自由节拍'}</small><span class="spacer"></span>${[-2,-1,1,2].map(v=>`<button data-a="nudgeSet" data-id="${i}" data-key="${v}">${v<0?'−':'＋'}${Math.abs(v)===1?'0.05 秒':m.bpm?'1 拍':'1 秒'}</button>`).join('')}${btn('useMark','Bookmark','选用片段或当前位置','',String(i),16)}</div>`:''}
  </div>`;
 }).join('');
 const gap=drift(mx,my);
 return `<div class="row spread deskHead"><strong>衔接 ${String(joinIndex+1).padStart(2,'0')}</strong>
 ${joinIndex>0?btn('previewPrev','ChevronLeft','试听上一处','','',15):''}${joinIndex+2<setDraft.ids.length?btn('previewNext','ChevronRight','试听下一处','','',15):''}<span class="spacer"></span>${textBtn('swapPair','互换','ArrowLeftRight','subtle')}<button class="textbtn subtle" data-a="fineSet" aria-expanded="${advanced}">${icon('SlidersHorizontal',16)}${advanced?'收起微调':'微调'}</button></div>
 <div class="mixchart">${strips}</div>
 <div id="setNotice" class="hint">${!ready?'正在分析两首歌…':gap>.055?'两首歌的节拍差异较大，保留原速。建议用自然淡入。':'试听从衔接前 5 秒开始。拖动标记可以调整切点。'}</div>
 <div class="joinTabs">${['flow','short','drop'].map((key,i)=>`<button data-a="styleSet" data-id="${key}" aria-pressed="${key===j.style}">${icon(['Waves','MoveRight','Zap'][i],16)}${styleLabels[key]}</button>`).join('')}</div>
 ${advanced&&ready?`<div class="fineMix">
 <div class="row spread"><span>重叠时长</span><input type="range" id="joinlen" step=".1" min="0" max="${Math.min(24,Math.floor(Math.min(mx.duration,my.duration)*.6*10)/10)}" value="${j.len}" aria-label="重叠时长"><code id="lenVal">${j.len.toFixed(1)} 秒</code></div>
 <div class="row wrap"><span>淡入淡出</span><div class="joinCurve">${Object.entries({smooth:'平滑',power:'等功率',linear:'线性'}).map(([k,n])=>`<button data-a="curveSet" data-id="${k}" aria-pressed="${j.curve===k}">${n}</button>`).join('')}</div></div>
 <div class="row wrap"><span>低频交接</span><button class="switch ${j.swap?'checked':''}" role="switch" aria-label="低频交接" aria-checked="${j.swap}" data-a="bassSet"></button><span class="spacer"></span><span>吸附节拍</span><button data-a="snapSet" role="switch" aria-label="吸附节拍" aria-checked="${!!S.setSnap}" class="switch ${S.setSnap?'checked':''}"></button></div></div>`:''}
 <div class="mixButtons row wrap"><button class="textbtn primary" data-a="tryJoin" id="tryJoin">${icon(setRun?.preview?'Square':'Play',17)}${setButtonText()}</button>${btn('previewLoop','Repeat1','循环试听这处衔接',previewLoop?'on':'','',17)}<small class="muted" id="joinDescription"></small><span class="spacer"></span><button class="textbtn" data-a="playSet" id="playSet">${icon('Play',16)}播放整场</button></div>`;
}
function paintLane(t,i,j,m){
 const el=by(i?'laneB':'laneA');if(!el)return;
 const [c,w,h]=canvasSize(el);if(!w)return;
 c.clearRect(0,0,w,h);
 const rgb=pairColor(t,i),x=(i?j.b:j.a)*w/m.duration,hf=j.len*w/(2*m.duration);
 const fill=`rgba(${rgb},`;
 if(advanced&&m.bpm){
  c.fillStyle=fill+'.12)';
  for(let s=m.phase;s<m.duration;s+=60/m.bpm*4)c.fillRect(w*s/m.duration,0,1,h);
 }
 if(j.len>0){c.fillStyle=fill+'.13)';c.fillRect(x-hf,0,hf*2,h)}
 for(let p=0;p<w;p+=2.3){
  let val=0,low=0;
  for(let k=Math.floor(p/w*m.peaks.length);k<Math.min(m.peaks.length,Math.ceil((p+2.3)/w*m.peaks.length));k++){
   val=Math.max(val,m.peaks[k]);low=Math.max(low,m.lows[k]);
  }
  const faded=i?p<x-hf:p>x+hf;
  const height=clip(val**.7*1.2,.025,1)*(h-10);
  c.fillStyle=faded?'#ffffff24':fill+(.65+.3*low)+')';
  c.fillRect(p,h/2-height/2,1.52,height);
 }
 c.fillStyle=`rgb(${rgb})`;c.fillRect(clip(x-1,0,w-2),0,2,h);
 c.beginPath();c.moveTo(x-6,0);c.lineTo(x+6,0);c.lineTo(x,8);c.fill();
 el.setAttribute('aria-valuemax',m.duration.toFixed(2));el.setAttribute('aria-valuenow',(i?j.b:j.a).toFixed(2));
 by(i?'whenB':'whenA').textContent=time(i?j.b:j.a,true);
}
function paintJoin(){
 if(!by('setdesk'))return;
 const [a,b]=draftPair();if(!beatInfo(a)||!beatInfo(b))return;
 const j=joinFor(setDraft,a,b);
 paintLane(a,0,j,beatInfo(a));paintLane(b,1,j,beatInfo(b));
 by('joinDescription').textContent=j.len?j.len.toFixed(1)+' 秒过渡':'瞬间切换';
 if(by('joinlen')){by('joinlen').value=j.len;fill(by('joinlen'));by('lenVal').textContent=j.len.toFixed(1)+' 秒'}
}
function prepareDesk(){
 const n=++showNumber;updateSetTools();
 if(!by('setdesk'))return;
 const [a,b]=draftPair();
 const refresh=()=>{
  if(n!==showNumber||!by('setdesk'))return;
  by('setdesk').innerHTML=deskContents(a,b);paintJoin();if(openPanel==='weave')showPanel('weave');updateSetButton();
 };
 if(beatInfo(a)&&beatInfo(b)){paintJoin();updateSetButton();return}
 Promise.all([mixDecode(a),mixDecode(b)]).then(refresh).catch(e=>{
  if(n===showNumber&&by('setNotice')){
   log('现场歌单 · '+e.message);
   by('setNotice').textContent=/^[\u4e00-\u9fff]/.test(e.message)?e.message:'无法读取音频。请检查文件或更换曲目。';
  }
 });
}
function changeJoin(params,redraw=true){
 const [a,b]=draftPair(),x=beatInfo(a),y=beatInfo(b);
 if(!x||!y)return;
 const j=fitJoin({...joinFor(setDraft,a,b),style:'custom',...params},x.duration,y.duration);
 setDraft.joins[edgeAt(setDraft,joinIndex)]=j;draftChanged(redraw?'':joinIndex+'-'+Object.keys(params).join('|'));setSummary();
 if(redraw)renderPage();
 else{
  const positions=segmentCounts(setDraft.ids);
  for(const k of [joinIndex,joinIndex+1]){
   const el=$('[data-set-index="'+k+'"] .cueTime');
   if(el)el.parentElement.outerHTML=segmentLabel(get(setDraft.ids[k]),k,positions[k]);
  }
  $$('.joinTabs button').forEach(el=>el.setAttribute('aria-pressed','false'));
  if(by('saveStatus'))by('saveStatus').textContent='修改已保留在草稿中';
  const link=$('.setlink.selected');if(link?.childNodes[1])link.childNodes[1].textContent='自定义';
  paintJoin();
 }
}

function setShelfBody(){
 return `<div class="row wrap">${textBtn('newSet','新建','Plus','primary')}${S.queue.length>1?textBtn('queueSet','从播放队列创建','ListMusic'):''}</div><h3>已保存</h3>${S.sets.map(s=>`<div class="lineitem"><button class="songbtn" data-a="openSet" data-id="${s.id}">${art(get(s.ids[0]))}<span class="tiny"><strong>${esc(s.name)}</strong><span>${s.ids.length} ${new Set(s.ids).size===s.ids.length?'首':'段'}</span></span></button>${btn('deleteSet','Trash2','删除现场歌单','',s.id)}</div>`).join('')||'<p class="hint">保存后的现场歌单会出现在这里。</p>'}`;
}
function setPickBody(){
 const batch=pickIndex===setDraft.ids.length;
 return `<div class="setPicker"><input type="search" class="entry" id="pickMixSong" placeholder="搜索歌曲或艺人" aria-label="选曲">${batch?`<div class="row spread batchrow"><span>可重复点选</span><span class="spacer"></span>${btn('pickUndo','Undo2','撤回上一次点选')}${textBtn('setClearPicked','清空','','subtle')}<button class="textbtn primary" id="addPicked" data-a="setAddPicked" disabled>添加</button></div><div id="pickOrder" class="hint"></div>`:''}</div><div id="pickResults">${pickSongs('')}</div>`;
}
function pickSongs(q){
 const items=rankSongs(q).filter(t=>pickIndex===setDraft.ids.length||setDraft.ids[pickIndex]!==t.id),batch=pickIndex===setDraft.ids.length;
 return items.slice(0,150).map(t=>`<button class="coveritem" data-a="${batch?'setTogglePick':'chooseForSet'}" data-id="${t.id}" ${batch?'aria-pressed="'+addPicks.includes(t.id)+'"':''}>${art(t)}${miniTitle(t)}<span class="dur">${timeOf(t)}</span><span class="pickGlyph">${pickGlyph(t)}</span></button>`).join('')||`<p class="hint">${q?'没有其他匹配曲目':'没有其他匹配曲目'}</p>`;
}
function saveBook(){
 if(!setDraft||setDraft.ids.length<2)return notify('先选择两首歌');
 if(setDraft.ids.some(i=>!get(i)))return notify('请先补齐缺少的曲目');
 const tracks=setDraft.ids.map(get);
 if(tracks.every(t=>beatInfo(t)?.duration||t.dur)){
  const joins=tracks.slice(1).map((t,i)=>joinFor(setDraft,tracks[i],t,i));
  try{planTimeline(tracks,joins)}catch(e){return notify(e.message)}
  setDraft.joins=Object.fromEntries(joins.map((j,i)=>[edgeAt(setDraft,i),j]));
 }
 const i=S.sets.findIndex(x=>x.id===setDraft.id);
 if(i<0)S.sets.push(structuredClone(setDraft));else S.sets[i]=structuredClone(setDraft);
 S.mixDraft=setDraft;setSnapshot={book:structuredClone(setDraft),index:joinIndex};editGroup='';saveNow();renderPage();notify('已保存 · '+setDraft.name);
}
function openBook(b){
 slotsOf(b);
 const go=()=>{stopSet();closePanel();setSnapshot=null;setDraft=structuredClone(b);joinIndex=0;advanced=false;draftChanged();if(view==='sets')renderPage(false);else navigate('sets')};
 if(S.mixDraft&&S.mixDraft.ids.length&&JSON.stringify(S.sets.find(x=>x.id===S.mixDraft.id))!==JSON.stringify(S.mixDraft)){
  promptBox('替换当前草稿？',null,'替换',go,'未保存的衔接和曲序会被替换。');
 }else go();
}
function shiftSet(from,to){
 if(!setDraft||from===to||to<0||to>=setDraft.ids.length)return;
 for(const list of [setDraft.ids,slotsOf(setDraft)])list.splice(to,0,list.splice(from,1)[0]);joinIndex=Math.min(to,setDraft.ids.length-2);
 draftChanged();renderPage();
}
function setNudge(i,v){
 const [a,b]=draftPair(),t=i?b:a,m=beatInfo(t);if(!m)return;
 const name=i?'b':'a',j=joinFor(setDraft,a,b);
 changeJoin({[name]:j[name]+Math.sign(v)*(Math.abs(v)===1?.05:m.bpm?60/m.bpm:1)},false);
}
function setAction(a,id,key,e){
 const i=+id;
 if(setMore(a,id))return true;
 switch(a){
 case 'newSet':openBook(makeBook([]));break;
 case 'compareSet':if(get(ref.a)&&get(ref.b)&&ref.a!==ref.b)openBook(makeBook([ref.a,ref.b]));break;
 case 'queueSet':openBook(makeBook(S.queue));break;
 case 'convertSet':{const p=S.lists.find(x=>x.id===filter);if(p)openBook(makeBook(p.ids,p.name));break}
 case 'librarySet':showPanel('setShelf');break;
 case 'openSet':{const b=S.sets.find(x=>x.id===id);if(b)openBook(b);break}
 case 'deleteSet':promptBox('删除现场歌单？',null,'删除',()=>{
  S.sets=S.sets.filter(s=>s.id!==id);if(setDraft?.id===id){stopSet();setDraft=S.mixDraft=null;joinIndex=0;renderPage()}
  save();showPanel('setShelf');
 },'只移除曲序和衔接，保留原始音频。');break;
 case 'saveSet':if(S.sets.some(s=>s.id===setDraft.id))saveBook();else promptBox('保存现场歌单',setDraft.name,'保存',v=>{setDraft.name=v;saveBook()});break;
 case 'nameSet':promptBox('歌单名称',setDraft.name,'完成',v=>{setDraft.name=v;draftChanged();renderPage()});break;
 case 'setPick':addPicks=[];pickIndex=i;showPanel('pickSet');by('pickMixSong').focus();break;
 case 'chooseForSet':if(setDraft&&get(id)&&setDraft.ids[pickIndex]!==id){
   slotsOf(setDraft)[pickIndex]='@'+uid();
   setDraft.ids[pickIndex]=id;joinIndex=Math.max(0,pickIndex-1);draftChanged();closePanel();renderPage();
  }break;
 case 'setOptions':menu(e,[['setPick','RefreshCw','换歌'],['repeatSegment','CopyPlus','在后面再加一段'],i>0&&['setUp','ChevronUp','上移'],i<setDraft.ids.length-1&&['setDown','ChevronDown','下移'],['setRemove','Minus','移除']],id);break;
 case 'setUp':case 'setDown':shiftSet(i,i+(a==='setUp'?-1:1));break;
 case 'swapPair':if(draftPair().every(Boolean)&&draftPair().length===2){
   const k=joinIndex;for(const ids of [setDraft.ids,slotsOf(setDraft)])[ids[k],ids[k+1]]=[ids[k+1],ids[k]];draftChanged();renderPage()
  }break;
 case 'repeatSegment':{
   slotsOf(setDraft).splice(i+1,0,'@'+uid());setDraft.ids.splice(i+1,0,setDraft.ids[i]);joinIndex=i;draftChanged();renderPage();break;
  }
 case 'setRemove':slotsOf(setDraft).splice(i,1);setDraft.ids.splice(i,1);draftChanged();renderPage();break;
 case 'join':stopSet();joinIndex=i;renderPage();if(innerWidth<980)by('setdesk')?.scrollIntoView({block:'start'});break;
 case 'fineSet':advanced=!advanced;renderPage();if(advanced)(by('joinlen')||by('tryJoin'))?.scrollIntoView({block:'nearest'});break;
 case 'curveSet':changeJoin({curve:id});break;
 case 'snapSet':S.setSnap=!S.setSnap;save();renderPage();break;
 case 'bassSet':changeJoin({swap:!joinFor(setDraft,...draftPair()).swap});break;
 case 'styleSet':{
  let [x,y]=draftPair().map(beatInfo);
  if(!x||!y){notify('正在分析，请稍候');return true}
  const preview=setRun?.preview,tour=setRun?.tour;
  changeJoin(suggestedForPair(...draftPair(),id));
  if(preview)startSet(true,false,tour);
  if(id==='drop')by('setNotice').textContent=x.points.length&&y.points.length?'已按节拍对齐。拖动标记可更换切点。':'未找到清晰的重拍。拖动标记可调整切点。';
  break;
 }
 case 'nudgeSet':setNudge(i,+key);break;
 case 'useMark':{
  let t=draftPair()[i],m=beatInfo(t),arr=[...(t===current?[['chooseMark','Play','当前播放位置',String(audio.currentTime)]]:[]),...m.points.map((p,k)=>['chooseMark','AudioLines','重拍 '+(k+1)+' · '+time(p,true),String(p)]),...(S.marks[t.id]||[]).map(p=>['chooseMark','Bookmark',p.name+' · '+time(p.t),String(p.t)])];
  if(arr.length)menu(e,arr,id);else notify('暂无可用标记');break;
 }
 case 'chooseMark':changeJoin({[i?'b':'a']:+key});break;
 case 'tryJoin':startSet(true);break;
 case 'playSet':startSet(false);break;
 case 'liveStop':stopSet();break;
 case 'liveRestart':if(setRun)startSet(setRun.preview,true);break;
 case 'livePause':setPause(!setRun?.paused);break;
 default:return false;
 }
 return true;
}
D.addEventListener('input',e=>{
 if(e.target.id==='pickMixSong')by('pickResults').innerHTML=pickSongs(e.target.value);
 if(e.target.id==='joinlen')changeJoin({len:+e.target.value},false);
});
D.addEventListener('dragstart',e=>{
 const el=e.target.closest('[data-set-index]');if(!el)return;
 dragSet=+el.dataset.setIndex;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragSet));
});
D.addEventListener('drop',e=>{
 const el=e.target.closest('[data-set-index]');
 if(el&&dragSet!==-1)shiftSet(dragSet,+el.dataset.setIndex);dragSet=-1;
});
D.addEventListener('dragend',()=>dragSet=-1);
function setPointer(e){
 const el=e.target,i=+el.dataset.lane,m=beatInfo(draftPair()[i]);if(!m)return;
 const r=el.getBoundingClientRect(),s=clip((e.clientX-r.left)/r.width,0,1)*m.duration;
 changeJoin({[i?'b':'a']:S.setSnap?closestPulse(s,m):s},false);
}
D.addEventListener('pointerdown',e=>{if(e.target.dataset.lane!=null){e.target.setPointerCapture(e.pointerId);setPointer(e)}});
D.addEventListener('pointermove',e=>{if(e.target.dataset.lane!=null&&e.target.hasPointerCapture(e.pointerId))setPointer(e)});
window.addEventListener('resize',()=>{if(view==='sets'&&!movingMini&&!mini)requestAnimationFrame(paintJoin)});
