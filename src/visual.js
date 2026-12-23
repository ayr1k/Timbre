
function signalStats(buffer){
 let a=buffer.getChannelData(0),b=buffer.numberOfChannels>1?buffer.getChannelData(1):a;
 let n=1800,samples=a.length,peaks=new Float32Array(n),colors=new Float32Array(n);
 let total=0,peak=0;
 for(let i=0;i<n;i++){
  let s=Math.floor(samples*i/n),e=Math.floor(samples*(i+1)/n),power=0,p=0,diff=0;
  for(let j=s;j<e;j++){
   let l=a[j],r=b[j],prev=a[j-1]||0;
   p=Math.max(p,Math.abs(l),Math.abs(r));power+=(l*l+r*r)*.5;diff+=(l-prev)**2;
  }
  peak=Math.max(peak,p);total+=power;
  peaks[i]=p*.35+Math.sqrt(power/Math.max(1,e-s))*.65;
  colors[i]=clip(Math.sqrt(diff/(power+.0000001))*1.8,0,1);
 }
 return {peaks,colors,rms:db(Math.sqrt(total/samples)),peak:db(peak)};
}
async function loadWave(t,token){
 if(!t)return;
 let rev=t.rev+'-w2';
 function setWave(v){
  t.rms=v.rms;t.peak=v.peak;
  if(token===loaded){wave=v;drawWave();applySound();if(by('stats'))by('stats').innerHTML=metricText()}
  if(openPanel==='compare'&&by('refstatus'))by('refstatus').textContent=matchInfo();
 }
 let row=await storeDB('wave',t.id).catch(()=>null);
 if(row?.rev===rev){setWave(row);return}
 if(phone&&phoneHidden){
  // Avoid a second full-file decode at every screen-off transition.
  if(token===loaded)mobileCycle.deferWave=true;
  return;
 }
 if(t.size>180e6||t.dur>1200){log('长音轨使用普通进度条');return}
 waveWork=waveWork.then(async()=>{
  if(token!==loaded)return;
  let url=t.converted||t.url;
  let data=await (await fetch(url)).arrayBuffer();
  if(token!==loaded)return;
  let offline=new OfflineAudioContext(2,1,24000),buf=await offline.decodeAudioData(data);
  if(token!==loaded)return;
  let result={...signalStats(buf),rev};setWave(result);await cacheIt('wave',t.id,result);
  log(`波形 ${t.title} · 24 kHz 分析副本 · RMS ${fmtDb(result.rms)}FS`);
 }).catch(e=>log('波形不可用 · '+e.message));
}
function canvasSize(c){
 let r=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),w=r.width,h=r.height;
 if(!w||!h)return [];
 if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 let g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
 return [g,w,h];
}
function color(alpha=1){return `rgba(${playColor()},${alpha})`}
function drawWave(){
 let el=by('wave');if(!el)return;
 let [c,w,h]=canvasSize(el);if(!w)return;
 let length=duration(),r=length?clip(audio.currentTime/length,0,1):0,x=w*r;
 c.clearRect(0,0,w,h);
 if(loop.a!==null&&length){
  let left=w*loop.a/length,right=loop.b===null?x:w*loop.b/length;
  c.fillStyle=color(.14);c.fillRect(left,0,right-left,h);c.fillStyle=color();c.fillRect(left,0,1,h);if(loop.b)c.fillRect(right,0,1,h);
 }
 if(S.wave&&wave){
  let n=Math.min(1800,Math.ceil(w/3.05)),dx=w/n;
  for(let i=0;i<n;i++){
   let l=Math.floor(i*1800/n),u=Math.floor((i+1)*1800/n),p=0;
   for(let j=l;j<u;j++)p=Math.max(p,wave.peaks[j]);
   let hh=clip(p**.86*1.32,.05,1)*(h-6),t=i*dx;
   c.fillStyle=t<=x?color(.96):`rgba(213,218,228,${.31+.27*wave.colors[l]})`;
   c.beginPath();c.roundRect(t,(h-hh)/2,Math.max(1,dx-1.15),Math.max(2,hh),1.1);c.fill();
  }
 }else{
  c.fillStyle='#ffffff32';c.fillRect(0,h/2-1.5,w,3);c.fillStyle=color();c.fillRect(0,h/2-1.5,x,3);
 }
 if(length){
  for(let m of S.marks[nowId()]||[]){let l=m.t/length*w;c.fillStyle='#ffca7e';c.beginPath();c.moveTo(l-4,0);c.lineTo(l+4,0);c.lineTo(l,6);c.fill()}
  c.fillStyle='#fff';c.fillRect(Math.max(0,Math.min(x,w-2)),0,2,h);
 }
 el.setAttribute('aria-valuenow',Math.round(r*100));el.setAttribute('aria-valuetext',time(audio.currentTime));
}
function syncTime(){
 let t=audio.currentTime||0,d=duration();
 for(let e of $$('.elapsed'))e.textContent=time(t);
 for(let e of $$('.total'))e.textContent=d?time(d):'–:––';
 let seek=by('smallseek');if(seek){seek.value=d?t/d*1000:0;fill(seek)}
 if(!lines.length||!by('lyrics')&&!by('focusWords'))return;
 let n=lines.findLastIndex(l=>l.t<=t+.08);
 let cue=by('focusWords');
 if(cue&&cue.dataset.line!==String(n)){
  cue.dataset.line=n;cue.textContent=lines[n]?.s||'';
  moveIn(cue,[{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],240);
 }
 if(n!==activeLine){
  activeLine=n;let old=$('.line.active');if(old)old.classList.remove('active');
  let line=by('l'+n);if(line){line.classList.add('active');let box=by('lyrics');box.scrollTo({top:line.offsetTop-box.clientHeight*.4,behavior:motionAllowed()?'smooth':'instant'})}
 }
}
let lastFrame=0,lastMeter=0,oldView='',specBuf=null,specHead=0,slowClock=0;
function drawGrid(c,w,h,rows=4,cols=6){
 c.clearRect(0,0,w,h);c.beginPath();c.strokeStyle='#ffffff13';c.lineWidth=1;
 for(let i=1;i<cols;i++){let x=Math.round(i*w/cols)+.5;c.moveTo(x,0);c.lineTo(x,h)}
 for(let i=1;i<rows;i++){let y=Math.round(i*h/rows)+.5;c.moveTo(0,y);c.lineTo(w,y)}
 c.stroke();
}
function drawTrace(c,w,h,d,mid,gain,stroke){
 c.beginPath();c.strokeStyle=stroke;c.lineWidth=1.35;
 for(let i=0;i<d.length;i++){let x=i*w/d.length,y=mid-d[i]*gain;c.lineTo(x,y)}
 c.stroke();
}
function viewSignal(canvas,shape){
 let [c,w,h]=canvasSize(canvas);if(!w)return;
 let {left,right,freq,analyzer}=graph;
 let ny=ctx.sampleRate/2,idx=r=>Math.max(1,Math.min(freq.length-1,Math.floor((20*(Math.min(ny,20000)/20)**r)/ny*freq.length)));
 const accent=color(1),dim='#a6acb4';c.font='11px Consolas,monospace';c.lineCap='round';
 if(shape==='scope'){
  drawGrid(c,w,h,8,10);
  drawTrace(c,w,h,left,h*.25,h*.22,accent);drawTrace(c,w,h,right,h*.75,h*.22,'#8fdace');c.fillStyle=dim;c.fillText('L',10,19);c.fillText('R',10,h*.5+19);
 }else if(shape==='phase'){
  drawGrid(c,w,h,2,2);let r=Math.min(w,h)*.455;
  c.save();c.translate(w/2,h/2);
  c.strokeStyle='#ffffff30';c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.moveTo(-r*.707,-r*.707);c.lineTo(r*.707,r*.707);c.moveTo(-r*.707,r*.707);c.lineTo(r*.707,-r*.707);c.stroke();
  c.strokeStyle=color(.46);c.lineWidth=.85;c.beginPath();
  for(let i=0;i<left.length;i++)c.lineTo((right[i]-left[i])*r*.6,-(left[i]+right[i])*r*.6);
  c.stroke();c.restore();c.fillStyle=dim;c.fillText('L',w/2-r*.82,h/2-r*.71);c.fillText('R',w/2+r*.78,h/2-r*.71);c.fillText('M',w/2+7,17);
 }else if(shape==='fall'){
  let ww=Math.round(w),hh=Math.round(h);
  if(!specBuf||specBuf.width!==ww||specBuf.height!==hh){specBuf=D.createElement('canvas');specBuf.width=ww;specBuf.height=hh}
  let g=specBuf.getContext('2d');
  if(!audio.paused){
   g.drawImage(specBuf,-2,0);
   for(let j=0;j<hh;j+=2){
    let v=clip((freq[idx(1-j/hh)]+90)/79,0,1);
    g.fillStyle=`hsl(${225-205*v} 72% ${3+v*v*74}%)`;g.fillRect(ww-2,j,2,2);
   }
  }
  c.clearRect(0,0,w,h);c.drawImage(specBuf,0,0,w,h);
  c.fillStyle='#fff';for(let f of [50,200,1000,5000,15000])c.fillText(f>999?f/1000+'k':f,6,h*(1-Math.log(f/20)/Math.log(1000)));
 }else{
  drawGrid(c,w,h,5,10);c.fillStyle=dim;
  let points=[],count=Math.floor(w/2);
  for(let i=0;i<=count;i++){
   let j=idx(i/count),k=idx((i+1)/count),v=-110;
   for(let q=j;q<=k;q++)v=Math.max(freq[q],v);
   points.push([i*w/count,(h-23)*(1-clip((v+96)/96,0,1))+5]);
  }
  let gradient=c.createLinearGradient(0,0,0,h);gradient.addColorStop(0,color(.55));gradient.addColorStop(1,color(.02));
  c.beginPath();for(let [x,y] of points)c.lineTo(x,y);
  c.strokeStyle=accent;c.lineWidth=1.8;c.stroke();c.lineTo(w,h-17);c.lineTo(0,h-17);c.closePath();c.fillStyle=gradient;c.fill();
  c.fillStyle=dim;
  for(let f of [20,50,100,200,500,1000,2000,5000,10000,20000]){let x=Math.log(f/20)/Math.log(1000)*w;c.fillText(f>=1000?f/1000+'k':f,clip(x-8,2,w-24),h-3)}
  for(let d of [0,24,48,72])c.fillText(d===0?'0 dB':'−'+d,6,(h-23)*d/96+13);
 }
}
function animate(n){
 requestAnimationFrame(animate);
 if(phoneHidden||D.hidden||movingMini||n-lastFrame<30)return;lastFrame=n;
 if(n-slowClock>180){slowClock=n;if(!audio.paused){syncTime();drawWave()}}
 if(mini||!graph)return;
 let canvas=by('scope'),active=!!canvas||!!by('meters');
 if(!active)return;
 let {left,right,L,R,analyzer,freq}=graph;
 L.getFloatTimeDomainData(left);R.getFloatTimeDomainData(right);
 analyzer.getFloatFrequencyData(freq);
 if(canvas)viewSignal(canvas,S.shape);
 if(n-lastMeter>70&&by('meters')){
  lastMeter=n;let l=0,r=0,xx=0,yy=0,xy=0;
  for(let i=0;i<left.length;i++){let x=left[i],y=right[i];l=Math.max(l,Math.abs(x));r=Math.max(r,Math.abs(y));xx+=x*x;yy+=y*y;xy+=x*y}
  for(let [k,v] of [['L',l],['R',r]]){
   by('bar'+k).style.width=clip((db(v)+60)/60*100,0,100)+'%';
   by('db'+k).textContent=v<.0001?'−∞':db(v).toFixed(1);by('db'+k).classList.toggle('red',v>=1);
  }
  by('corr').textContent=xx*yy>1e-9?(xy/Math.sqrt(xx*yy)).toFixed(2):'—';
 }
}
