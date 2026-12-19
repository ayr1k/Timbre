/* Each appearance has its own identity. Unique legacy rows retain the original
   song id so old A>B keys still work without rewriting saved playlists. */
function segmentSlots(ids,prior=[]){
 const used=new Set();
 return ids.map((id,i)=>{
  let token=prior[i]||id;
  if(used.has(token))token='@'+uid();
  used.add(token);return token;
 });
}
function slotsOf(book){
 if(!book.slots||book.slots.length!==book.ids.length)book.slots=segmentSlots(book.ids,book.slots);
 return book.slots;
}
function edgeAt(book,i){
 const slots=slotsOf(book);
 return slots[i]+'>'+slots[i+1];
}
function copySetFromBackup(old,map){
 const ids=[],keys=[],joins={};
 const prior=segmentSlots(old.ids,Array.isArray(old.slots)?old.slots:[]);
 old.ids.forEach((key,i)=>{
  const mapped=map.get(key);
  if(mapped&&get(mapped)){ids.push(mapped);keys.push(prior[i])}
 });
 const slots=segmentSlots(ids);
 for(let i=0;i+1<ids.length;i++){
  const j=old.joins?.[keys[i]+'>'+keys[i+1]];
  if(!j||![j.a,j.b,j.len].every(Number.isFinite))continue;
  joins[slots[i]+'>'+slots[i+1]]=fitJoin(j,get(ids[i]).dur||36000,get(ids[i+1]).dur||36000);
 }
 return {name:String(old.name||'现场歌单').slice(0,110),id:uid(),ids,slots,joins};
}
function alternatePlan(a,b,count,seconds,previous,next){
 const start=previous?previous.b+mixSpan(previous)/2:0;
 const stop=next?next.a-mixSpan(next)/2:b.duration;
 const short=Math.min(a.duration-start,stop)/count;
 if(!Number.isInteger(count)||count<2||count>8||short<.2)throw Error('可用片段太短，请减少轮数或调整相邻切点。');
 const len=Math.min(seconds,Math.floor(short*3)/10),h=Math.max(.008,len)/2;
 const ranges=(m,lo,hi)=>{
  const points=Array.from({length:count+1},(_,n)=>{
   if(!n||n===count)return n?hi:lo;
   const t=lo+(hi-lo)*n/count,snap=m.bpm?closestPulse(t,m):t;
   return Math.abs(snap-t)<short*.08?snap:t;
  });
  return points.slice(1).map((to,i)=>({from:points[i],to}));
 };
 const aa=ranges(a,start,a.duration),bb=ranges(b,0,stop);
 const parts=aa.flatMap((x,i)=>[x,bb[i]]);
 const joins=parts.slice(1).map((part,i)=>({
  a:parts[i].to-h,b:part.from+h,len,curve:'smooth',swap:len>1,style:'custom'
 }));
 return {parts,joins,len};
}
function weaveBook(book,index,plan){
 const result=structuredClone(book),slots=slotsOf(result);
 const mid=plan.parts.slice(1,-1).map((_,n)=>book.ids[index+1-n%2]);
 result.ids.splice(index+1,0,...mid);
 slots.splice(index+1,0,...mid.map(()=>'@'+uid()));
 delete result.joins[edgeAt(book,index)];
 plan.joins.forEach((j,k)=>result.joins[edgeAt(result,index+k)]=j);
 return result;
}
function segmentLabel(t,i,times){
 if(times.total===1)return miniTitle(t);
 const duration=beatInfo(t)?.duration||t.dur||0;
 const prior=i>0&&get(setDraft.ids[i-1]),after=get(setDraft.ids[i+1]);
 const enter=prior&&joinFor(setDraft,prior,t,i-1),leave=after&&joinFor(setDraft,t,after,i);
 const start=enter?Math.max(0,enter.b-mixSpan(enter)/2):0,end=leave?leave.a+mixSpan(leave)/2:duration;
 return `<div class="tiny"><strong>${esc(t.title)}</strong><span class="cueTime" title="${esc(label(t))}">第 ${times.n} 段　${time(start)} – ${time(end)}</span></div>`;
}
function segmentCounts(ids){
 const counts=new Map(),num=new Map();
 for(const id of ids)counts.set(id,1+(counts.get(id)||0));
 return ids.map(id=>{num.set(id,1+(num.get(id)||0));return {total:counts.get(id),n:num.get(id)}});
}
let weaveCount=2,weaveSpan=2.5;
function selectedWeave(){
 const [a,b]=draftPair(),i=joinIndex;
 if(!a||!b||!beatInfo(a)||!beatInfo(b))throw Error('请等两首歌的波形载入后再试。');
 const prev=get(setDraft.ids[i-1]),next=get(setDraft.ids[i+2]);
 return alternatePlan(beatInfo(a),beatInfo(b),weaveCount,weaveSpan,prev&&joinFor(setDraft,prev,a,i-1),next&&joinFor(setDraft,b,next,i+1));
}
function weaveBody(){
 const [a,b]=draftPair();
 const picker=(title,key,options,v)=>`<h3>${title}</h3><div class="switchline">${options.map(([id,title])=>`<button data-a="${key}" data-id="${id}" aria-pressed="${id===v}">${title}</button>`).join('')}</div>`;
 let preview='';
 try{
  const p=selectedWeave();
  preview=`<ol class="weaveList">${p.parts.map(({from,to},i)=>`<li><b>${i%2?'B':'A'}${1+Math.floor(i/2)}</b><span>${esc((i%2?b:a).title)}</span><small>${time(from)} – ${time(to)}</small></li>`).join('')}</ol>
  <p class="hint">每次交接${p.len?'重叠 '+p.len.toFixed(1)+' 秒':'直接切换'}。原来的衔接将被替换，可以撤销。</p>
  ${textBtn('weaveApply','加入 '+p.parts.length+' 段','Check','primary')}`;
 }catch(e){preview=`<p class="hint">${esc(e.message)}</p>`}
 return `<p class="hint">两首歌轮流播放。每次切回来，接着上次的位置继续。</p>`+
 picker('交替轮数','weaveCount',[[2,'2 轮'],[3,'3 轮'],[4,'4 轮'],[6,'6 轮']],weaveCount)+
 picker('过渡','weaveSpan',[[0,'直切'],[.8,'短淡入'],[2.5,'自然淡入']],weaveSpan)+preview;
}
function applyWeave(){
 try{
  const draft=weaveBook(setDraft,joinIndex,selectedWeave()),tracks=draft.ids.map(get);
  if(tracks.some(x=>!x))throw Error('请先补齐缺少的曲目。');
  planTimeline(tracks,tracks.slice(1).map((t,i)=>joinFor(draft,tracks[i],t,i)));
  setDraft=draft;draftChanged();closePanel();renderPage();
  notify(`已排好 ${weaveCount} 轮，可以连听衔接`);
 }catch(e){notify(e.message)}
}
