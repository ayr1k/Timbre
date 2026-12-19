
// Work on analysis features at 100 Hz. Playback uses the original decoded channels.
function measureBeats(buf,tagTempo){
 const rate=buf.sampleRate,L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;
 const n=Math.ceil(buf.duration*100),power=new Float32Array(n),bass=new Float32Array(n),attack=new Float32Array(n);
 const hop=Math.max(1,Math.floor(rate/12000)),coef=1-Math.exp(-2*Math.PI*155*hop/rate);
 let low=0,peak=0,activity=0;
 for(let i=0;i<n;i++){
  let p=0,b=0,count=0;
  for(let j=Math.floor(i*rate/100),end=Math.min(L.length,Math.floor((i+1)*rate/100));j<end;j+=hop){
   const x=(L[j]+R[j])*.5;low+=coef*(x-low);b+=low*low;p+=(L[j]*L[j]+R[j]*R[j])*.5;count++;
  }
  power[i]=Math.sqrt(p/Math.max(count,1));bass[i]=Math.sqrt(b/Math.max(count,1));peak=Math.max(peak,power[i]);
  if(i>=3)attack[i]=Math.max(0,power[i]-power[i-3])+.75*Math.max(0,bass[i]-bass[i-3]);
  activity+=attack[i]**2;
 }
 let start=0,end=n-1,threshold=Math.max(.001,peak*.025);
 while(start<end&&power[start]<threshold)start++;
 while(end>start&&power[end]<threshold)end--;
 if(end-start<100){start=0;end=n-1}
 const scores=[],tag=parseFloat(tagTempo);
 if(n>=650&&activity>.00003){
  for(let bpm=72;bpm<=179;bpm++){
   let score=0;
   for(let d=1;d<=4;d++){
    let lag=Math.round(6000*d/bpm),prod=0;
    for(let i=lag;i<n;i++)prod+=attack[i]*attack[i-lag];
    score+=prod/activity*[0,1,.94,.5,.87][d];
   }
   scores.push([bpm,score]);
  }
 }
 const avg=scores.reduce((s,p)=>s+p[1],0)/Math.max(scores.length,1);
 scores.sort((a,b)=>b[1]-a[1]);
 const fromTag=tag>=45&&tag<=230,strong=scores.length&&scores[0][1]>Math.max(avg*1.21,.13);
 const bpm=fromTag?tag:strong?scores[0][0]:0;
 const grid=bpm?6000/bpm:50;
 let phase=0,strength=0;
 for(let k=0;k<grid;k++){
  let v=0;for(let j=k;j<n;j+=grid)v+=attack[Math.floor(j)];
  if(v>strength){strength=v;phase=k}
 }
 // A sustained change in energy and bass is more useful than a single loud sample.
 let sums=new Float64Array(n+1),candidates=[];
 for(let i=0;i<n;i++)sums[i+1]=sums[i]+power[i]+bass[i]*1.25;
 let w=Math.max(32,Math.min(270,Math.floor(n*.05)));
 for(let i=Math.floor(n*.14);i<n*.73&&i+w<n;i+=2){
  if(i<w)continue;
  const after=(sums[i+w]-sums[i])/w,before=(sums[i]-sums[i-w])/w;
  const weight=(after-before*.86+.33*attack[i]+.12*bass[i])*(i<n*.49?1.18:1);
  if(peak>.001&&(after>peak*.22||strong&&after>peak*.06&&after>before*1.5))candidates.push([i,weight]);
 }
 candidates.sort((a,b)=>b[1]-a[1]);
 // Peak flux follows the start of a hit. Locate the leading edge of the beat first.
 if(bpm)phase=(phase-2+grid)%grid;
 const points=[];
 for(const [i] of candidates){
  if(points.some(p=>Math.abs(p*100-i)<Math.max(400,n*.08)))continue;
  let f=i;
  for(let j=Math.max(0,i-13);j<Math.min(n,i+16);j++)if(attack[j]>attack[f])f=j;
  if(bpm&&strong){
   const width=Math.min(w,Math.round(2*grid)),k=Math.round((i-phase)/grid);
   let best=-Infinity;
   for(let p=k-2;p<=k+2;p++){
    const c=Math.round(phase+p*grid);
    if(c<width||c+width>=n)continue;
    let hit=0;for(let x=c-2;x<=c+7;x++)hit=Math.max(hit,attack[x]);
    const jump=(sums[c+width]-2*sums[c]+sums[c-width])/width;
    const score=jump+.48*hit-.065*peak*Math.abs(c-i)/grid;
    if(score>best){best=score;f=c}
   }
  }else f=Math.max(0,f-2);
  points.push(f/100);if(points.length===3)break;
 }
 const bins=1100,peaks=new Float32Array(bins),lows=new Float32Array(bins);
 for(let i=0;i<n;i++){
  const j=Math.floor(i*bins/n);peaks[j]=Math.max(peaks[j],power[i]/(peak||1));lows[j]=Math.max(lows[j],bass[i]/(peak||1));
 }
 return {duration:buf.duration,bpm,fromTag,phase:phase/100,points,peaks,lows,start:start/100,end:(end+1)/100};
}
const setData=new Map(),setBuffers=new Map(),setPending=new Map();
let decodeLine=Promise.resolve();
const mixKey=t=>t.id+'@'+t.rev;
function beatInfo(t){return t&&setData.get(mixKey(t))}
function mixDecode(t,rate=0){
 if(!t)return Promise.reject(Error('找不到曲目，请重新选择'));
 if(t.size>230e6||t.dur>1200)return Promise.reject(Error('试听和混音支持 20 分钟、230 MB 以内的单曲'));
 const key=mixKey(t)+(rate&&rate!==ctx?.sampleRate?'#'+rate:'');
 if(setBuffers.has(key)){
  const b=setBuffers.get(key);setBuffers.delete(key);setBuffers.set(key,b);return Promise.resolve(b);
 }
 if(setPending.has(key))return setPending.get(key);
 const job=decodeLine.then(async()=>{
  createContext();
  async function decode(url){
   const req=await fetch(url);if(!req.ok)throw Error('无法读取音频文件');
   const decoder=rate&&rate!==ctx.sampleRate?new OfflineAudioContext(2,1,rate):ctx;return decoder.decodeAudioData(await req.arrayBuffer());
  }
  let buf;
  try{buf=await decode(t.converted||t.url)}
  catch(e){if(!N||t.converted)throw e;t.converted=await N.convert(t.id);buf=await decode(t.converted)}
  if(!buf.duration||buf.duration<.45||buf.duration>1200)throw Error('请换一首时长在 0.5 秒到 20 分钟之间的曲目');
  if(!beatInfo(t))setData.set(mixKey(t),measureBeats(buf,t.bpm));
  setBuffers.set(key,buf);
  while(setBuffers.size>2)setBuffers.delete(setBuffers.keys().next().value);
  return buf;
 }).finally(()=>setPending.delete(key));
 setPending.set(key,job);decodeLine=job.catch(()=>{});return job;
}
function closestPulse(s,m){
 if(!m?.bpm)return s;
 const step=60/m.bpm;
 return m.phase+Math.round((s-m.phase)/step)*step;
}
function drift(a,b){
 if(!a?.bpm||!b?.bpm)return null;
 const r=a.bpm/b.bpm;
 return Math.min(...[.5,1,2].map(x=>Math.abs(r/x-1)));
}
function fitJoin(j,da,db){
 const length=clip(Number(j.len)||0,0,Math.min(24,da*.6,db*.6)),h=Math.max(.004,length/2);
 return {a:clip(+j.a||0,h,da-h),b:clip(+j.b||0,h,db-h),len:length,curve:['linear','smooth','power'].includes(j.curve)?j.curve:'smooth',swap:!!j.swap,style:['flow','short','drop','custom'].includes(j.style)?j.style:'custom'};
}
function suggestJoin(a,b,style='flow'){
 const len=Math.min(style==='drop'?0:style==='short'?2:8,a.duration*.35,b.duration*.35),h=len/2;
 let x=(a.end||a.duration)-h,y=(b.start||0)+h;
 if(style==='drop'){x=a.points[0]??a.duration*.3;y=b.points[0]??b.duration*.3}
 else if(drift(a,b)!=null&&drift(a,b)<.04){x=closestPulse(x,a);y=closestPulse(y,b)}
 return fitJoin({a:x,b:y,len,curve:style==='short'?'linear':'smooth',swap:style==='flow',style},a.duration,b.duration);
}
// Both anchors address the same AudioContext time. Short cuts use an 8 ms de-click envelope.
function setTrim(joins){return joins.some(j=>j.curve==='power'&&j.len>0)?.65:.78}
function mixSpan(j){return Math.max(.008,j.len)}
function joinTrack(context,buffer,target,when,from,to,enter,leave,attenuation=1){
 const source=context.createBufferSource(),gain=context.createGain(),shelf=context.createBiquadFilter();
 source.buffer=buffer;shelf.type='lowshelf';shelf.frequency.value=135;shelf.gain.value=0;
 source.connect(shelf).connect(gain).connect(target);
 const length=to-from;
 const fade=(j,incoming,time,width)=>{
  const points=80;
  for(let i=0;i<=points;i++){
   const v=i/points,x=incoming?v:1-v;
   const y=j.curve==='power'?Math.sin(x*Math.PI/2):j.curve==='smooth'?x*x*(3-2*x):x;
   const stamp=Math.max(0,time+width*v);
   gain.gain.linearRampToValueAtTime(attenuation*y,stamp);
   if(j.swap&&j.len>.15)shelf.gain.linearRampToValueAtTime(-19*clip((.64-x)/.28,0,1),stamp);
  }
 };
 if(enter)fade(enter,true,when,mixSpan(enter));
 else{gain.gain.setValueAtTime(0,Math.max(0,when));gain.gain.linearRampToValueAtTime(attenuation,Math.max(0,when+.008))}
 if(leave)fade(leave,false,when+length-mixSpan(leave),mixSpan(leave));
 else{gain.gain.setValueAtTime(attenuation,Math.max(0,when+length-.012));gain.gain.linearRampToValueAtTime(0,when+length)}
 const skip=Math.max(0,-when);
 if(skip<length)source.start(Math.max(0,when),from+skip,length-skip);
 return {source,gain,shelf,when,end:when+length,from,to};
}

let setRun=null,setEpoch=0;
function planTimeline(tracks,joins,preview=false){
 const parts=[];let start=0;
 for(let i=0;i<tracks.length;i++){
  const t=tracks[i],dur=beatInfo(t)?.duration||t.dur;
  const incoming=joins[i-1],outgoing=joins[i];
  let from=incoming?incoming.b-mixSpan(incoming)/2:0;
  let to=outgoing?outgoing.a+mixSpan(outgoing)/2:dur;
  if(preview&&!i)from=Math.max(0,to-mixSpan(outgoing)-5);
  if(preview&&i===1)to=Math.min(dur,from+mixSpan(incoming)+6);
  if(!Number.isFinite(to)||from<-.001||to>dur+.001||to-from<.02||to-from+.0001<(incoming?mixSpan(incoming):0)+(outgoing?mixSpan(outgoing):0)){
   throw Error('《'+t.title+'》的转场重叠了。请提前进入或推迟退出。');
  }
  const end=start+to-from;
  parts.push({t,from:Math.max(0,from),to,start,end,incoming,outgoing});
  start=end-(outgoing?mixSpan(outgoing):0);
 }
 return parts;
}
function stopSet(){
 const r=setRun;setRun=null;setEpoch++;
 if(!r)return;
 clearInterval(r.timer);
 for(const item of r.nodes){try{item.source.stop();item.source.disconnect();item.shelf.disconnect();item.gain.disconnect()}catch{}}
 if(r.master)r.master.disconnect();
 if(r.paused&&ctx)ctx.resume().catch(()=>{});
 by('setbar').hidden=true;if(mini||movingMini)drawMicro();
 for(const k of ['liveA','liveB'])if(by(k))by(k).hidden=true;
 applySound();updateStatus();refreshSessionArt();updateSetButton();
}
function setFailure(e,r){
 if(setRun!==r)return;
 stopSet();log('现场歌单 · '+e.message);notify(/^[《\u4e00-\u9fff]/.test(e.message)?e.message:'未能载入音频，请检查文件或更换曲目。',4400);
}
function setButtonText(){
 return setRun?.preview?(setRun.loading?'取消准备':'停止试听'):'试听衔接';
}
function updateSetButton(){
 if(typeof updateSetTools==='function')updateSetTools();
 let preview=by('tryJoin'),full=by('playSet');
 if(preview)preview.innerHTML=icon(setRun?.preview?'Square':'Play',17)+setButtonText();
 for(const button of [full,by('phonePlaySet')])if(button)button.innerHTML=icon(setRun&&!setRun.preview?'Square':'Play',16)+(setRun&&!setRun.preview?'停止播放':'播放整场');
}
async function setPause(value){
 const r=setRun;if(!r)return;
 if(r.loading){if(value)stopSet();return}
 r.paused=value;
 try{if(value)await ctx.suspend();else await ctx.resume()}catch(e){setFailure(e,r);return}
 if(setRun===r)showSetBar(r);
}
function showSetBar(r){
 const bar=by('setbar');bar.hidden=false;
 bar.innerHTML=`<div class="show-info"><button class="songbtn" data-a="go" data-id="sets" id="liveSong"></button></div>
 <div class="show-controls row">${btn('liveRestart','RotateCcw','从头播放')}${btn('livePause',r.paused?'Play':'Pause',r.paused?'继续':'暂停','major','',21)}${btn('liveStop','Square','停止')}</div>
 <div class="row livevol">${btn('mute','Volume2','静音')}${range('volume',S.volume*100,0,100,1,'vol','音量')}</div>
 <div class="liveclock"><code id="liveTime">0:00</code><div><i id="liveLine"></i></div><code id="liveEnd"></code></div>`;
 by('liveEnd').textContent=r.loading?'…':time(r.length);
 r.announced='';if(mini||movingMini)drawMicro();updateVolume();tickSet();updateSetButton();reportPlayback();
 if('mediaSession'in navigator)navigator.mediaSession.playbackState=r.paused?'paused':'playing';
}
function tickSet(){
 const r=setRun;if(!r)return;
 if(r.loading){by('liveSong').textContent='正在读取音频…';return}
 const t=Math.max(0,ctx.currentTime-r.zero);
 if(t>=r.length+.04){endOfSet(r);return}
 const active=r.parts.filter(p=>p.start<=t&&p.end>t);
 if(!active.length)active.push(r.parts[0]);
 const p=active.at(-1),track=p.t,title=active.map(x=>x.t.title).join('  →  ');
 if(r.announced!==title||r.lastIndex!==p.index){
  r.lastIndex=p.index;
  r.announced=title;r.liveTrack=track;if(mini||movingMini)drawMicro();reportPlayback();
  by('liveSong').innerHTML=`${art(track)}<span class="tiny"><strong>${esc(title)}</strong><span>${esc(r.tour?'衔接 '+(joinIndex+1)+' / '+(setDraft.ids.length-1):r.preview?'转场试听':r.name)}　·　${esc(label(track))}</span></span>`;
  if('mediaSession'in navigator)try{navigator.mediaSession.metadata=new MediaMetadata({title,artist:label(track),album:r.name})}catch{}
 }
 if(mini&&$('.microTime')){$('.microTime').textContent=time(t);$('.microLive i').style.width=clip(t/r.length*100,0,100)+'%'}
 by('liveTime').textContent=time(t);by('liveLine').style.width=clip(t/r.length*100,0,100)+'%';
 for(const id of ['A','B']){
  const el=by('live'+id),row=active.find(p=>p.index===joinIndex+(id==='B'?1:0)&&p.t.id===el?.dataset.track);
  if(el){el.hidden=!row;if(row)el.style.left=100*(row.from+t-row.start)/(beatInfo(row.t)?.duration||row.t.dur)+'%'}
 }
 if(!r.pumping&&r.nodes.size<4&&r.next<r.parts.length&&r.parts[r.next].start<t+32)pumpSet(r).catch(e=>setFailure(e,r));
}
async function pumpSet(r){
 if(r.pumping||r.next>=r.parts.length)return;
 r.pumping=true;
 try{
  const part=r.parts[r.next],buf=await mixDecode(part.t);
  if(setRun!==r)return;
  if(r.zero+part.start<ctx.currentTime-.03)throw Error('下一首未能及时载入，请重试');
  const node=joinTrack(ctx,buf,r.master,r.zero+part.start,part.from,part.to,part.incoming,part.outgoing,r.gain);
  r.nodes.add(node);
  node.source.onended=()=>{r.nodes.delete(node);node.source.disconnect();node.gain.disconnect();node.shelf.disconnect()};
  r.next++;
 }finally{r.pumping=false}
}
async function startSet(preview=false,restart=false,tour=false){
 if(setRun&&setRun.preview===preview&&!restart){stopSet();return}
 if(!setDraft||setDraft.ids.length<2)return notify('选择两首歌后即可试听');
 stopSet();cancelFit();pause();createContext();
 const seq=++setEpoch,book=structuredClone(setDraft),index=joinIndex;
 const r=setRun={preview,tour,name:book.name,loading:true,paused:false,nodes:new Set(),next:0};
 showSetBar(r);
 try{
  await ctx.resume();await outputReady;
  if(seq!==setEpoch)return;
  const tracks=(preview?book.ids.slice(index,index+2):book.ids).map(get);
  if(tracks.some(t=>!t))throw Error('曲目已移出曲库，请重新选择');
  for(const t of tracks.slice(2))if(!t.dur&&!beatInfo(t)){await mixDecode(t);if(seq!==setEpoch)return}
  const [first,second]=await Promise.all(tracks.slice(0,2).map(t=>mixDecode(t)));
  if(seq!==setEpoch)return;
  const joins=tracks.slice(1).map((b,i)=>joinFor(book,tracks[i],b,i+(preview?index:0)));
  r.gain=setTrim(joins);
  r.parts=planTimeline(tracks,joins,preview);r.parts.forEach((p,i)=>p.index=i+(preview?index:0));r.length=r.parts.at(-1).end;
  r.master=ctx.createGain();r.master.connect(graph.input);applySound();
  r.zero=ctx.currentTime+.12;
  for(let i=0;i<2;i++){
   const p=r.parts[i],node=joinTrack(ctx,i?second:first,r.master,r.zero+p.start,p.from,p.to,p.incoming,p.outgoing,r.gain);
   r.nodes.add(node);r.next++;node.source.onended=()=>{r.nodes.delete(node);node.source.disconnect();node.gain.disconnect();node.shelf.disconnect()};
  }
  r.loading=false;r.timer=setInterval(tickSet,55);
  showSetBar(r);log('现场歌单 · '+(preview?'试听':'连续播放')+' · '+tracks.length+' 首');
 }catch(e){setFailure(e,r)}
}
