// Store the physical route separately from the selected sink. The system default
// follows the OS; explicitly selected external outputs can share several profiles.
let routeLabel='',routeKey='',routeStamp=0,waitingRoute=[],gearCompare=null,gearPage='',recheckRoute;
S.followOutput??=true;
function bindOutput(){
 const binding=gearBinding();
 return {...binding,route:routeKey||binding.device||'',routeLabel:routeLabel||binding.output};
}
const sameRoute=(g,k)=>!!k&&(g.route||g.device)===k;
async function routeChanged(force=false){
 const epoch=++routeStamp;
 let id=ctx?.sinkId||'',label='';
 if(phone){const info=await N.route();id=info.id;label=info.label}
 else if(navigator.mediaDevices?.enumerateDevices){
  const all=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='audiooutput');
  const main=all.find(x=>x.deviceId==='default');
  const active=all.find(x=>x.deviceId===id&&id);
  if(id&&!active&&all.length>1&&ctx?.setSinkId)try{await ctx.setSinkId('');id=''}catch{}
  const physical=active||all.find(x=>x.groupId&&x.groupId===main?.groupId&&!['default','communications'].includes(x.deviceId));
  id=physical?.deviceId||id;
  label=physical?.label||main?.label||'';
  if(!id&&label)id='system:'+label;
 }
 if(epoch!==routeStamp)return;
 const changed=id!==routeKey;
 routeKey=id;routeLabel=label;waitingRoute=[];
 if(!S.followOutput||!id||fitting||gearCompare||guide||(!changed&&!force))return;
 const matches=S.gears.filter(g=>sameRoute(g,id));
 if(matches.length===1&&matches[0].id!==S.gear){
  await useGear(matches[0],true);notify('已应用「'+matches[0].name+'」');
 }else if(matches.length>1&&changed){
  waitingRoute=matches;
  by('routeNotice')?.remove();
  const note=D.createElement('div');note.id='routeNotice';note.innerHTML=icon('Headphones')+`<span>${esc(label||'当前输出')} · 选择耳机</span>${textBtn('routePick','选择')+btn('routeNo','X','稍后再选')}`;
  B.append(note);setTimeout(()=>note.remove(),12000);
 }
}
function routeLater(){
 clearTimeout(recheckRoute);recheckRoute=setTimeout(()=>{devices();routeChanged().catch(e=>log(e.message))},430);
}
function gearTools(g){
 return `${phone?'':`<p class="hint routeName">${esc(routeLabel||g?.routeLabel||'可手动切换耳机。连接设备后，在档案菜单中关联当前输出。')}</p>`}
 <div class="lineitem"><div><strong>跟随输出设备</strong><p>多副耳机共用一个输出时，连接后手动选择。</p></div><button role="switch" aria-checked="${S.followOutput}" class="switch ${S.followOutput?'checked':''}" data-a="autoGear" aria-label="跟随输出设备"></button></div>
 <div class="row wrap" style="margin:12px 0">${g?textBtn('gearPlans','听感方案','SlidersHorizontal','',g.id):''}${g&&routeKey&&!sameRoute(g,routeKey)?textBtn('bindGear','关联当前输出','Link','',g.id):''}${auditionList().length>1?textBtn('gearAB','对比试听','AudioLines'):''}</div>`;
}
function plansPanel(){
 const g=gearBy(gearPage);if(!g)return '';
 return `<button class="link" data-a="gear">${icon('ChevronLeft',16)}耳机管理</button><h3>${esc(g.name)}</h3>
 ${gearCurve(g.sound)}
 <div class="row wrap">${textBtn('newPlan','保存当前调音','Plus','primary',g.id)}${textBtn('editPlan','调整当前调音','SlidersHorizontal','',g.id)}</div>
 <p class="hint">调好均衡器后，选择「存为听感方案」。每副耳机可保存多套方案。</p>
 ${(g.plans||[]).map((p,i)=>`<div class="lineitem"><button class="songbtn" data-a="loadPlan" data-id="${i}">${icon(g.activePlan===p.id?'Check':'AudioLines',16)}<span class="tiny"><strong>${esc(p.name)}</strong><span>前级 ${fmtDb(p.sound.pre)}</span></span></button>${btn('dropPlan','Trash2','删除方案','',String(i))}</div>`).join('')}
 <h3>局部校准</h3><div class="radioRow">${fitSteps.map(([name],i)=>`<button data-a="fitPart" data-id="${i}">${name}</button>`).join('')}</div>
 <p class="hint">只调整所选频段，保留其他手动设置。</p>`;
}
function fittedSound(f){
 const next=curveFit(f.values);
 if(f.part==null)return next;
 const orig=structuredClone(f.original),before=curveFit(f.before);
 if(!f.part)orig.balance=next.balance;
 else{
  orig.eq=orig.eq.map((v,i)=>clip(v+next.eq[i]-before.eq[i],-12,12));
  orig.eqOn=true;
 }
 return orig;
}
function auditionList(){
 return S.gears.flatMap(g=>{
  const plans=g.plans||[],active=plans.find(p=>p.id===g.activePlan);
  return [{name:g.name+(active?' · '+active.name:''),sound:g.sound},...plans.filter(p=>p!==active).map(p=>({name:g.name+' · '+p.name,sound:p.sound}))];
 });
}
function stopPair(pair=gearCompare){
 if(!pair)return;
 pair.epoch++;for(const node of pair.nodes){try{node.stop();node.disconnect()}catch{}}
 pair.nodes=[];pair.gates=[];
}
function endBlind(){stopPair();gearCompare=null}
function listenPanel(){
 const p=gearCompare;if(!p)return '';
 const rows=auditionList();
 return `<button class="link" data-a="gear">${icon('ChevronLeft',16)}耳机管理</button><h3>${p.own?esc(current.title):'综合试听'}</h3>
 <p class="hint">循环播放同一段 8 秒音乐。两版按片段均方根电平配平，沿用当前输出，切换时不会更改档案。</p>
 ${p.blind&&!p.reveal?'<p class="hint">顺序已打乱，选出更喜欢的一版再揭晓。</p>':p.order.map((n,i)=>`<button class="prefsLink" data-a="pairChoose" data-id="${i}"><b>${'AB'[i]}</b><span>${esc(rows[n].name)}</span><small></small>${icon('ChevronDown',16)}</button>`).join('')}
 <div class="pairAB">${['A','B'].map((l,i)=>`<button data-a="pairPlay" data-id="${i}" aria-pressed="${p.side===i&&!!p.nodes.length}">${icon('Headphones',21)} ${l}</button>`).join('')}</div>
 <p class="hint" id="pairState">${p.loading?'正在配平…':p.nodes.length?'正在试听 '+ 'AB'[p.side]:'选择 A 或 B 开始试听'}</p>
 <div class="row wrap">${textBtn('pairHush','停止','Square')}${current?textBtn('pairSource',p.own?'综合试听':'用当前歌曲','Music2'):''}
 ${textBtn('pairBlind',p.blind&&!p.reveal?'揭晓':'盲听','Shuffle','primary')}</div>`;
}
async function auditionBuffer(input,offset,sound){
 const sr=input.sampleRate,n=Math.floor(Math.min(8,input.duration-offset)*sr);
 const c=new OfflineAudioContext(2,n,sr),src=c.createBufferSource();src.buffer=input;
 const split=c.createChannelSplitter(2),stereo=c.createChannelMerger(2);src.connect(split);
 for(let ch=0;ch<2;ch++){
  const pan=c.createGain();pan.gain.value=1-Math.max(0,(ch?-1:1)*sound.balance/100);
  split.connect(pan,Math.min(ch,input.numberOfChannels-1));pan.connect(stereo,0,ch);
 }
 let last=stereo;
 if(sound.eqOn)frequencies.forEach((f,i)=>{
  const filter=c.createBiquadFilter();filter.type=i===0?'lowshelf':i===9?'highshelf':'peaking';
  filter.frequency.value=Math.min(f,sr*.45);filter.Q.value=1.32;filter.gain.value=sound.eq[i];last=last.connect(filter);
 });
 last.connect(c.destination);src.start(0,offset);const data=await c.startRendering();
 let sum=0,peak=0;
 for(let ch=0;ch<2;ch++){const a=data.getChannelData(ch);for(let j=0;j<a.length;j++){
  a[j]*=Math.min(1,j/(sr*.008),(n-1-j)/(sr*.008));sum+=a[j]*a[j];peak=Math.max(peak,Math.abs(a[j]));
 }}
 return {data,rms:Math.sqrt(sum/(n*2)),peak};
}
async function playPair(i){
 const p=gearCompare;if(!p)return;
 p.side=i;await ctx.resume();
 if(!p.nodes.length&&!p.loading){
  const stamp=++p.epoch;p.loading=true;showPanel('auditionGear');
  try{
   const rows=auditionList(),buf=p.own?await mixDecode(current):fitClip(ctx,4);
   const offset=p.own?clip(audio.currentTime,0,Math.max(0,buf.duration-8)):0;
   const both=await Promise.all(p.order.map(n=>auditionBuffer(buf,offset,rows[n].sound)));
   if(gearCompare!==p||p.epoch!==stamp)return;
   if(both.some(b=>b.rms<1e-5))throw Error('这段几乎没有声音，请换个位置');
   const goal=Math.min(.11,...both.map(b=>b.rms*Math.min(1,.86/b.peak)));
   const now=ctx.currentTime+.045;
   for(let b of both){
    const s=ctx.createBufferSource(),trim=ctx.createGain(),gate=ctx.createGain();
    s.buffer=b.data;s.loop=true;trim.gain.value=goal/b.rms;gate.gain.value=0;
    s.connect(trim).connect(gate).connect(graph.volume);s.start(now);p.nodes.push(s);p.gates.push(gate);
   }
  }finally{if(stamp===p.epoch){p.loading=false;if(p===gearCompare)showPanel('auditionGear')}}
 }
 if(gearCompare!==p)return;
 p.gates.forEach((g,j)=>g.gain.setTargetAtTime(p.side===j?1:0,ctx.currentTime,.012));showPanel('auditionGear');
}
function headphoneAction(a,id,key,e){
 const g=gearBy(id),x=gearBy(gearPage),pair=gearCompare;
 switch(a){
 case 'autoGear':S.followOutput=!S.followOutput;save();if(S.followOutput)routeChanged(true).catch(warn);showPanel('gear');break;
 case 'routeNo':case 'routePick':by('routeNotice')?.remove();if(a==='routePick')showPanel('gear');break;
 case 'bindGear':if(g&&routeKey){Object.assign(g,bindOutput());saveNow();showPanel('gear');notify('已关联当前输出')}else notify('系统未提供设备标识，请手动切换');break;
 case 'unbindGear':if(g){Object.assign(g,{route:'',device:'',routeLabel:'',output:'系统默认输出'});save();showPanel('gear')}break;
 case 'gearPlans':gearPage=id;if(g&&S.gear!==id)useGear(g).then(()=>showPanel('phones')).catch(warn);else showPanel('phones');break;
 case 'editPlan':showPanel('eq');break;
 case 'newPlan':if(g)promptBox('保存听感方案','','保存',name=>{
  if(!g.plans?.length)g.plans=[{name:'初始调音',id:uid(),sound:structuredClone(g.sound)}];
  const p={id:uid(),name,sound:soundState()};g.plans.push(p);
  if(g.id===S.gear){g.sound=structuredClone(p.sound);g.activePlan=p.id}gearPage=g.id;saveNow();showPanel('phones');
 });break;
 case 'loadPlan':{const p=x?.plans?.[+id];if(p){x.sound=structuredClone(p.sound);x.activePlan=p.id;useGear(x).then(()=>showPanel('phones')).catch(warn)}break}
 case 'dropPlan':if(x)promptBox('删除这套方案？',null,'删除',()=>{if(x.activePlan===x.plans[+id]?.id)x.activePlan='';x.plans.splice(+id,1);save();showPanel('phones')});break;
 case 'fitPart':if(x){
  pause();stopSet();createContext();cancelFit();
  const before=x.values?.slice()||[x.sound.balance,0,0,0];
  fitting={prior:gearBinding(),name:x.name,note:x.note,id:x.id,values:before.slice(),before,original:x.sound,part:+id,step:+id,epoch:0};fitStep(+id);
 }break;
 case 'gearAB':stopSet();pause();cancelFit();createContext();endBlind();gearCompare={side:0,own:false,nodes:[],gates:[],order:[0,1],epoch:0};showPanel('auditionGear');break;
 case 'pairPlay':playPair(+id).catch(warn);break;
 case 'pairChoose':menu(e,auditionList().map((v,i)=>i!==pair.order[1-id]&&['pairSet','Headphones',v.name,String(i)]),id);break;
 case 'pairSet':stopPair();pair.loading=false;pair.order[+id]=+key;showPanel('auditionGear');break;
 case 'pairHush':case 'pairSource':stopPair();pair.loading=false;if(a==='pairSource')pair.own=!pair.own;showPanel('auditionGear');break;
 case 'pairBlind':if(pair.blind&&!pair.reveal)pair.reveal=true;else{stopPair();pair.loading=false;pair.blind=true;pair.reveal=false;if(crypto.getRandomValues(new Uint8Array(1))[0]&1)pair.order.reverse()}
 showPanel('auditionGear');break;
 default:return false;
 }
 return true;
}
