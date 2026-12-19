
let setPast=[],setFuture=[],setSnapshot=null,editGroup='',editAt=0,arranging=null,addPicks=[],previewLoop=false;
function setBaseline(){
 if(!setDraft)return;
 if(setSnapshot?.book.id!==setDraft.id){
  setPast=[];setFuture=[];editGroup='';setSnapshot={book:structuredClone(setDraft),index:joinIndex};
 }
 setSnapshot.index=joinIndex;
}
function trackSetChange(group=''){
 if(arranging){arranging.cancelled=true;arranging=null}
 if(!setSnapshot||setSnapshot.book.id!==setDraft.id){setBaseline();return}
 if(JSON.stringify(setDraft)===JSON.stringify(setSnapshot.book))return;
 if(!group||group!==editGroup||performance.now()-editAt>650)setPast.push(setSnapshot);
 if(setPast.length>36)setPast.shift();
 setSnapshot={book:structuredClone(setDraft),index:joinIndex};
 editGroup=group;editAt=performance.now();setFuture=[];
 updateSetHistory();
}
function updateSetHistory(){
 for(const [a,stack] of [['setUndo',setPast],['setRedo',setFuture]]){
  const el=$(`[data-a="${a}"]`);if(el)el.disabled=!stack.length;
 }
}
function historyStep(redo){
 const source=redo?setFuture:setPast;if(!source.length)return;
 (redo?setPast:setFuture).push(setSnapshot);
 setSnapshot=source.pop();setDraft=structuredClone(setSnapshot.book);joinIndex=setSnapshot.index;editGroup='';
 draftChanged();renderPage();
}
function edgeStrength(m,end){
 const bins=m.peaks||[],low=m.lows||[],n=bins.length;if(!n)return 0;
 const width=Math.max(1,Math.ceil(n*Math.min(6/m.duration,.16)));
 const p=Math.floor(n*(end?(m.end||m.duration):(m.start||0))/m.duration);
 let sum=0;
 for(let i=0;i<width;i++){
  const k=clip(end?p-1-i:p+i,0,n-1);
  sum+=(bins[k]||0)+.3*(low[k]||0);
 }
 return sum/width;
}
function autoBlend(x,y){
 const gap=drift(x,y),tight=gap!==null&&gap<.045;
 const out=edgeStrength(x,true),input=edgeStrength(y,false);
 const short=out>.38&&input>.38&&!tight||gap>.12&&Math.min(out,input)>.23;
 let len=short?2.4:tight?60/x.bpm*(out+input>.78?8:16):Math.min(out,input)<.18?8:5;
 len=Math.round(Math.min(len,11,Math.min(x.duration,y.duration)*.28)*10)/10;
 const h=len/2;
 let a=Math.min(x.duration,x.end||x.duration)-h,b=(y.start||0)+h;
 if(tight){a=closestPulse(a,x);b=closestPulse(b,y)}
 return fitJoin({a,b,len,curve:short?'smooth':Math.min(out,input)<.16?'power':'smooth',swap:!short,style:short?'short':'flow'},x.duration,y.duration);
}
function setStats(){
 const tracks=setDraft.ids.map(get);
 if(tracks.length<2||tracks.some(x=>!x))return tracks.length+' 首';
 try{
  const js=tracks.slice(1).map((t,i)=>joinFor(setDraft,tracks[i],t,i));
  const plan=planTimeline(tracks,js);
  return `${tracks.length} ${new Set(tracks).size<tracks.length?'段':'首'} · ${time(plan.at(-1).end)}`;
 }catch{return tracks.length+' 首 · 需调整衔接'}
}
function setSummary(){
 const el=by('setLength');if(el)el.textContent=setStats();
}
async function arrangeAll(){
 if(arranging){arranging.cancelled=true;arranging=null;renderPage();return}
 const tracks=setDraft.ids.map(get);
 if(tracks.length<2||tracks.some(t=>!t))return notify('请先补齐曲目');
 stopSet();
 const token=arranging={book:setDraft,cancelled:false};
 const inactive=()=>token.cancelled||setDraft!==token.book||view!=='sets'||arranging!==token;
 const changes=structuredClone(setDraft.joins);
 let protectedCount=0;
 try{
  for(const [i,t] of tracks.entries()){
   if(inactive())return;
   const btn=by('setArrange');if(btn)btn.textContent=`取消 · ${i+1}/${tracks.length}`;
   if(!beatInfo(t))await mixDecode(t);
   if(inactive())return;
   if(!i)continue;
   const a=tracks[i-1],k=edgeAt(setDraft,i-1);
   if(changes[k]?.style==='custom'){protectedCount++;continue}
   changes[k]=autoBlend(beatInfo(a),beatInfo(t));
  }
  if(inactive())return;
  planTimeline(tracks,tracks.slice(1).map((t,i)=>changes[edgeAt(setDraft,i)]));
  arranging=null;
  setDraft.joins=changes;draftChanged();renderPage();
  notify(protectedCount?`已保留 ${protectedCount} 处自定义衔接`:'已按曲序设置过渡，可以试听了');
 }catch(e){if(!inactive())notify(e.message)}
 finally{if(arranging===token){arranging=null;if(view==='sets')renderPage()}}
}
function mixToolbar(){
 const n=setDraft.ids.length;
 return `<div class="mixTool row">${btn('setUndo','Undo2','撤销 · Ctrl Z')}${btn('setRedo','Redo2','重做 · Ctrl Y')}
 <span class="spacer"></span>${n>=2?textBtn('weave','交替编排','Shuffle','subtle'):''}${n>=2?`<button id="setArrange" class="textbtn subtle" data-a="arrangeAll" title="按首尾响度和节拍安排全场过渡，保留自定义切点">${icon(arranging?'X':'AudioLines',16)}${arranging?'取消分析':'自动衔接'}</button>`:''}
 ${n>2?textBtn('setTour',setRun?.tour?'结束巡听':'连听衔接',setRun?.tour?'Square':'ListMusic','subtle'):''}</div>`;
}
function stepPreview(dir){
 const index=joinIndex+dir;
 if(index<0||index>setDraft.ids.length-2)return;
 const touring=!!setRun?.tour;
 stopSet();joinIndex=index;renderPage();
 $('.setlink.selected')?.scrollIntoView({block:'nearest',behavior:motionAllowed()?'smooth':'instant'});
 startSet(true,true,touring);
}
function endOfSet(r){
 const next=r.tour&&view==='sets'&&joinIndex+2<setDraft.ids.length;
 const again=!r.tour&&r.preview&&previewLoop&&view==='sets';
 if(next){stepPreview(1);return}
 if(again){startSet(true,true);return}
 stopSet();
}
function setMore(a,id){
 switch(a){
 case 'weave':weaveCount=2;weaveSpan=2.5;showPanel('weave');break;
 case 'weaveCount':weaveCount=+id;showPanel('weave');break;
 case 'weaveSpan':weaveSpan=+id;showPanel('weave');break;
 case 'weaveApply':applyWeave();break;
 case 'setUndo':historyStep(false);break;
 case 'setRedo':historyStep(true);break;
 case 'arrangeAll':arrangeAll();break;
 case 'setTour':
  if(setRun?.tour){stopSet();return true}
  stopSet();previewLoop=false;joinIndex=0;renderPage();startSet(true,true,true);break;
 case 'previewPrev':stepPreview(-1);break;
 case 'previewNext':stepPreview(1);break;
 case 'previewLoop':
  previewLoop=!previewLoop;
  if(setRun?.tour&&previewLoop){setRun.tour=false;updateSetButton()}
  updateSetTools();break;
 case 'setTogglePick':{
  addPicks.push(id);
  updatePicks();break;
 }
 case 'setAddPicked':{
  const ids=addPicks.filter(get);if(!ids.length)return true;
  joinIndex=Math.max(0,setDraft.ids.length-1);setDraft.ids.push(...ids);addPicks=[];
  draftChanged();closePanel();renderPage();$('.setlink.selected')?.scrollIntoView({block:'nearest'});break;
 }
 case 'pickUndo':addPicks.pop();updatePicks();break;
 case 'setClearPicked':addPicks=[];updatePicks();break;
 default:return false;
 }
 return true;
}
function pickGlyph(t){
 const n=addPicks.lastIndexOf(t.id);
 const count=addPicks.filter(id=>t.id===id).length;
 return n<0?icon('Plus',16):`<b>${count>1?'×'+count:n+1}</b>`;
}
function updatePicks(){
 const button=by('addPicked');if(!button)return;
 const pending=by('pickOrder');if(pending)pending.textContent=addPicks.map(k=>get(k)?.title).join(' → ');
 button.textContent=addPicks.length?'添加 '+addPicks.length+' 段':'添加';button.disabled=!addPicks.length;
 for(const el of $$('#pickResults [data-a=setTogglePick]')){
  const t=get(el.dataset.id);if(!t)continue;
  el.setAttribute('aria-pressed',addPicks.includes(t.id));el.lastElementChild.innerHTML=pickGlyph(t);
 }
}
function updateSetTools(){
 updateSetHistory();setSummary();
 const loop=$('[data-a=previewLoop]');
 if(loop){loop.setAttribute('aria-pressed',previewLoop?'true':'false');loop.classList.toggle('on',previewLoop)}
 const tour=$('[data-a=setTour]');
 if(tour)tour.innerHTML=icon(setRun?.tour?'Square':'ListMusic',16)+(setRun?.tour?'结束巡听':'连听衔接');
 const undo=by('setArrange');
 if(undo&&arranging)undo.title='取消分析，保留原有衔接';
}
