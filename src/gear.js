
const fitSteps=[
 ['声像','居中定位','调到琴声听起来在正中间。','偏左','偏右','钢琴 · 单声道'],
 ['低频','鼓点与贝斯','让底鼓有力度，同时能分辨贝斯的音高。','轻盈','厚实','底鼓 / 贝斯'],
 ['中频','旋律与伴奏','调到旋律清楚，伴奏也听得见。','靠后','靠前','合成器 / 电钢琴'],
 ['高频','细节与亮度','听清镲片的尾音，别让它刺耳。','柔和','明亮','沙锤 / 镲片']
];
const voicing=[[1,.94,.73,.32,0,-.08,0,0,0,0],[0,0,-.08,-.12,.15,.57,1,.62,.03,0],[0,0,0,0,0,-.04,0,.25,.87,1]];
let fitting=null,gearEpoch=0,outputReady=Promise.resolve();
const referenceClips=new Map();
async function restoreOutput(){
 const device=gearBy(S.gear)?.device;
 if(!device||!ctx?.setSinkId||S.followOutput&&gearBy(S.gear)?.route&&gearBy(S.gear)?.device==='')return;
 try{await ctx.setSinkId(device);await devices()}
 catch(e){log('耳机输出 · '+e.message);notify('耳机档案中的输出不可用，使用系统默认输出')}
}
const soundState=()=>({eq:[...S.eq],eqOn:!!S.eqOn,pre:S.pre,balance:S.balance,limit:!!S.limit});
const fitDefault=()=>({eq:Array(10).fill(0),eqOn:true,pre:0,balance:0,limit:true});
const gearBy=id=>S.gears.find(p=>p.id===id);
function curveFit(values){
 const sound=fitDefault();sound.balance=values[0];
 sound.eq=sound.eq.map((_,i)=>Math.round(voicing.reduce((sum,weights,k)=>sum+values[k+1]*weights[i],0)*2)/2);
 return sound;
}
// Musical loops with common timing. No remote samples or sharp start/end discontinuities.
function fitClip(context,stage){
 const sr=32000,n=sr*8,buf=context.createBuffer(2,n,sr);
 let seed=81173,body=0,previous=0,top=0;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
 const sine=x=>Math.sin(2*Math.PI*x);
 const roots=[55,43.654,65.406,48.999],lead=[440,523.251,659.255,783.99,698.456,659.255,523.251,440,392,523.251,587.33,659.255,587.33,493.88,392,329.63];
 const left=buf.getChannelData(0),right=buf.getChannelData(1);
 const release=(t,d)=>Math.min(1,Math.max(0,(d-t)*30));
 for(let k=0;k<n;k++){
  let t=k/sr,p=Math.floor(t*2),u=t%.5,f=lead[p],r=roots[p>>2],q=t%2;
  const env=(1-Math.exp(-u*270))*Math.exp(-u*4)*release(u,.5);
  let keys=env*(sine(f*u)+.43*sine(f*2.002*u)+.16*sine(f*3*u)+.05*sine(f*5*u));
  const bass=(1-Math.exp(-u*115))*Math.exp(-u*1.9)*release(u,.5)*(sine(r*u)+.27*sine(r*2*u)+.13*sine(3*r*u));
  const kick=Math.exp(-u*17)*(1-Math.exp(-u*900))*sine(50*u+2.9*(1-Math.exp(-u*44)));
  const pad=(1-Math.exp(-q*13))*release(q,2)*(sine(4*r*q)+sine(6.006*r*q)+.7*sine(r*(p<4?4.76:5)*q));
  let noise=random(),h=t%.25;
  body+=.43*(noise-body);
  let metallic=noise-body+.18*sine(7601*t)*sine(1709*t);
  const hat=metallic*(1-Math.exp(-h*1600))*Math.exp(-h*(u>=.25?24:68))*(u>=.25?1:.47);
  let mono=stage===0?keys*.62:stage===1?kick*.91+bass*.61+keys*.15:stage===2?pad*.22+keys*.42+bass*.13:stage===3?hat*.74+keys*.25+kick*.33+bass*.18:keys*.32+bass*.33+pad*.11+hat*.31+kick*.55;
  const side=stage===0?0:stage===3?hat*.11*Math.sin(4.71*t):.037*pad*Math.cos(3.14*t);
  const smooth=Math.min(1,t*45,(8-t)*40);
  left[k]=(mono+side+(k>5300?left[k-5300]*.12:0))*smooth;
  right[k]=(mono-side+(k>5300?right[k-5300]*.12:0))*smooth;
  top=Math.max(top,Math.abs(left[k]),Math.abs(right[k]));
 }
 for(let i=0;i<n;i++){left[i]*=.48/top;right[i]*=.48/top}
 return buf;
}
function gearCurve(s,width=300){
 const pts=(s.eqOn?s.eq:Array(10).fill(0)).map((v,i)=>`${i*(width-6)/9+3},${25-v*1.7}`).join(' ');
 return `<svg class="gearcurve" viewBox="0 0 ${width} 50" preserveAspectRatio="none" aria-label="均衡曲线"><path stroke="#ffffff1c" d="M0 25H${width}"/><polyline fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" points="${pts}"/></svg>`;
}
function gearBinding(){return {device:ctx?.sinkId||'',output:outputs.find(x=>x[0]===ctx?.sinkId)?.[1]||'系统默认输出'}}
function profileBody(){
 const g=gearBy(S.gear);
 const changed=g&&(JSON.stringify(soundState())!==JSON.stringify(g.sound)||(g.device||'')!==(ctx?.sinkId||''));
 return `<div class="row spread"><strong>当前输出</strong>${phone?esc(routeLabel||'跟随系统'):ctx?.setSinkId?choiceButton('device'):'系统默认输出'}</div>
 ${gearTools(g)}
 <div class="row wrap">${textBtn('fitStart','引导式适配','Headphones','primary')}${textBtn('gearSaveAs','保存当前调音','Plus')}</div>
 <h3>我的耳机</h3>
 ${S.gears.map(x=>`<div class="gearcard ${g===x?'selected':''}"><div class="row"><button data-a="gearUse" data-id="${x.id}" class="songbtn">${icon('Headphones',22)}<span class="tiny"><strong>${esc(x.name)}</strong><span>${esc(x.note||x.routeLabel||x.output)}</span></span></button>${g===x?'<span class="gearlive">'+(changed?'已调整':'使用中')+'</span>':textBtn('gearUse','切换','','subtle',x.id)}${btn('gearMore','Ellipsis','管理耳机','',x.id)}</div>
 ${gearCurve(x.sound)}<div class="gearfoot"><span>${esc(x.routeLabel||x.output)}</span><span>前级 ${fmtDb(x.sound.pre)}　${fitNumber(0,x.sound.balance)}</span></div></div>`).join('')||empty('还没有耳机档案','Headphones')}
 ${g?`<div class="row wrap">${changed?textBtn('gearUse','重新应用','RotateCcw','subtle',g.id):''}${textBtn('gearUpdate','更新当前档案','Save','',g.id)}${textBtn('gearOff','恢复通用设置','Undo2','subtle')}</div>`:''}
 <p class="hint">档案保存均衡、前级、平衡与输出设备，音量保持不变。手动调音后可更新当前档案。</p>
 ${textBtn('eq','调音与输出','SlidersVertical','subtle')}`;
}
async function useGear(g,follow=false){
 if(!g)return;
 cancelFit();createContext();
 const n=++gearEpoch;await outputReady;
 if(n!==gearEpoch)return;
 if(!S.gear&&!S.commonProfile)S.commonProfile={...gearBinding(),sound:soundState()};
 if(!follow&&(ctx.sinkId||'')!==(g.device||'')){
  try{if(!ctx.setSinkId)throw Error();await ctx.setSinkId(g.device||'')}
  catch{if(n===gearEpoch)notify('已保存的输出不可用，保留当前输出');}
 }
 if(n!==gearEpoch)return;
 S.gear=g.id||'';if(!S.gear)delete S.commonProfile;Object.assign(S,structuredClone(g.sound),{preset:-1});
 if(!follow)routeLater();applySound();saveNow();header();dock();if(['gear','eq'].includes(openPanel))showPanel(openPanel);
}
function saveGear(g){
 const old=gearBy(g.id);
 if(old)Object.assign(old,g);else S.gears.unshift(g);
 useGear(old||g).then(()=>{showPanel('gear');notify('已保存 · '+g.name)}).catch(warn);
}
function fitBody(){
 const f=fitting;if(!f)return '';
 if(f.step<0)return `<div class="fitstart">${icon('Headphones',40)}<h2>为这副耳机调音</h2><p>听四段音乐，分别调整声像、低频、中频和高频。</p></div>
 <label class="fitfield">耳机名称<input maxlength="60" id="fitname" value="${esc(f.name)}" placeholder="型号或自定义名称"></label>
 <label class="fitfield">用途（选填）<input id="fitnote" maxlength="80" value="${esc(f.note)}" placeholder="通勤、监听、夜间…"></label>
 <div class="lineitem"><span>输出设备</span>${ctx?.setSinkId?choiceButton('device'):'系统默认输出'}</div>
 <p class="hint">请先调低音量。试听片段将循环播放。</p>
 <div class="row spread">${textBtn('fitCancel','取消','','subtle')}${textBtn('fitNext','开始试听','Play','primary')}</div>`;
 const i=f.step,v=f.values[i],end=i===4,s=fitSteps[i];
 return `<div class="fitdots" ${f.part!=null?'hidden':''}>${['声像','低频','中频','高频','试听'].map((n,k)=>`<button data-a="fitJump" data-id="${k}" class="${i===k?'active':k<i?'done':''}">${n}</button>`).join('')}</div>
 <div class="fitcopy"><h2>${esc(end?f.name:s[1])}</h2><p>${end?'切换对比，或用熟悉的歌曲再听一遍。':s[2]}</p></div>
 <div class="fitplayer"><button class="btn major" data-a="fitToggle" id="fitToggle" aria-label="试听或暂停">${icon(f.source?'Pause':'Play',20,'solid')}</button><div class="tiny"><strong>${esc(end?f.own?current.title:'综合试听':s[5])}</strong><span>${end&&f.own?esc(label(current)):'循环试听　·　8 秒'}</span></div>${icon('Repeat',16)}</div>
 ${!end?`<div class="fitadjust"><input type="range" id="fitval" aria-label="${s[0]}" min="${i?-4:-50}" max="${i?4:50}" step="${i?.5:1}" value="${v}"><div class="row spread"><span>${s[3]}</span><button class="link" data-a="fitCenter" title="回到中间" id="fitnumber">${fitNumber(i,v)}</button><span>${s[4]}</span></div></div>`:
 `<div class="fitcompare"><button data-a="fitRaw" aria-pressed="${f.raw}">原声</button><button data-a="fitTuned" aria-pressed="${!f.raw}">适配后</button></div>${gearCurve(curveFit(f.values))}
 ${current?textBtn('fitOwn',f.own?'换回综合试听':'用当前歌曲试听','Music2','subtle'):''}`}
 <div class="row spread fitfoot">${f.part!=null?textBtn('fitCancel','取消','','subtle'):textBtn('fitPrev','上一步','ChevronLeft','subtle')}${textBtn('fitNext',(end||f.part!=null)?(guide?'完成试听':'保存并使用'):'下一步',end?'Check':'ChevronRight','primary')}</div>
 <div class="row spread"><small class="muted">${end?'仅保存到本机':'双击滑条可复位'}</small>${textBtn('fitCancel','退出适配','','subtle')}</div>`;
}
function fitNumber(i,v){return !v?i?'0 dB':'居中':i?fmtDb(v):(v>0?'右 ':'左 ')+Math.abs(v)}
function hushFit(f=fitting){
 if(!f)return;
 ++f.epoch;
 if(f.source){
  try{f.gate.gain.setTargetAtTime(0,ctx.currentTime,.008);f.source.stop(ctx.currentTime+.045)}catch{}
  f.source=null;
 }
}
function cancelFit(commit=false){
 if(!fitting)return;
 const prior=fitting.prior;
 hushFit();fitting=null;applySound();reportPlayback();
 if(!commit&&ctx?.setSinkId&&prior&&prior.device!==(ctx.sinkId||'')){
  ctx.setSinkId(prior.device||'').then(devices).catch(()=>notify('原输出设备不可用，已保留当前输出'));
 }
}
async function listenFit(){
 const f=fitting;if(!f||f.step<0)return;
 hushFit(f);
 const token=f.epoch;
 try{
  await ctx.resume();await outputReady;
  if(fitting!==f||token!==f.epoch)return;
  const own=f.own&&f.step===4;
  if(!own&&!referenceClips.has(f.step))referenceClips.set(f.step,fitClip(ctx,f.step));
  const buffer=own?await mixDecode(current):referenceClips.get(f.step);
  if(fitting!==f||token!==f.epoch)return;
  const source=ctx.createBufferSource(),gate=ctx.createGain();
  source.buffer=buffer;source.loop=true;
  source.loopStart=own?clip(audio.currentTime,0,Math.max(0,buffer.duration-8)):0;
  source.loopEnd=Math.min(buffer.duration,source.loopStart+8);
  source.connect(gate).connect(graph.input);
  source.onended=()=>{source.disconnect();gate.disconnect()};
  gate.gain.value=0;gate.gain.setTargetAtTime(.86,ctx.currentTime,.018);
  f.source=source;f.gate=gate;applySound();
  source.start(0,source.loopStart);
  if(by('fitToggle'))by('fitToggle').innerHTML=icon('Pause',20,'solid');
 }catch(e){
  if(fitting!==f||token!==f.epoch)return;
  log('耳机适配 · '+e.message);
  if(f.own){f.own=false;showPanel('fit');listenFit();notify('当前歌曲无法试听，已切回综合试听。')}
  else notify('试听未能开始，请检查音频输出。');
 }
}
function fitStep(i){
 const f=fitting;if(!f)return;
 hushFit();f.step=i;f.raw=false;f.own=false;
 showPanel('fit');applySound();
 if(i>=0)listenFit();
}
function gearAction(a,id,e){
 let g=gearBy(id),f=fitting;
 switch(a){
 case 'gear':showPanel('gear');break;
 case 'gearUse':useGear(g).catch(warn);break;
 case 'gearMore':menu(e,[['gearPlans','SlidersHorizontal','听感方案与局部校准'],['gearUpdate','Save','用当前调音与输出更新'],g?.route?['unbindGear','Unlink','取消关联']:['bindGear','Link','关联当前输出'],['fitStart','Headphones','重新适配'],['gearRename','Pencil','重命名'],['gearNote','StickyNote','编辑用途'],['gearDelete','Trash2','删除档案']],id);break;
 case 'gearSaveAs':promptBox('保存当前调音','','保存',name=>saveGear({name,id:uid(),sound:soundState(),...bindOutput()}));break;
 case 'gearUpdate':if(g)promptBox('更新耳机档案？',null,'更新',()=>saveGear({...g,sound:soundState(),activePlan:'',...bindOutput()}),'将当前调音和输出设备保存到「'+g.name+'」。');break;
 case 'gearRename':case 'gearNote':if(g){const key=a==='gearRename'?'name':'note';promptBox(key==='name'?'耳机名称':'用途',g[key]||'','保存',value=>{g[key]=value;save();showPanel('gear')})}break;
 case 'gearOff':useGear(S.commonProfile||{sound:fitDefault()});break;
 case 'gearDelete':if(g)promptBox('删除「'+g.name+'」？',null,'删除',()=>{S.gears=S.gears.filter(x=>x!==g);if(S.gear===id){S.gear='';delete S.commonProfile}save();showPanel('gear')},'保留当前调音。');break;
 case 'fitStart':{
  stopSet();pause();createContext();cancelFit();
  fitting={prior:gearBinding(),name:g?.name||'',note:g?.note||'',id:g?.id||uid(),values:g?.values?.slice()||[0,0,0,0],step:-1,epoch:0};
  reportPlayback();showPanel('fit');by('fitname').focus();break;
 }
 case 'fitNext':
  if(!f)break;
  if(f.step===-1){f.name=by('fitname').value.trim();f.note=by('fitnote').value.trim();if(!f.name){by('fitname').focus();notify('请输入耳机名称');break}}
  if(f.step<4&&f.part==null)fitStep(f.step+1);
  else{const p={id:f.id,name:f.name,note:f.note,values:f.values,sound:fittedSound(f),activePlan:'',...(f.part==null?bindOutput():{})};const prior=f.prior;cancelFit(true);if(guide){guideTuned(p,prior);break}if(!S.gear)S.commonProfile={...prior,sound:soundState()};saveGear(p)}
  break;
 case 'fitJump':if(f)fitStep(+id);break;
 case 'fitPrev':if(f)fitStep(f.step-1);break;
 case 'fitOwn':if(f){f.own=!f.own;hushFit();showPanel('fit');listenFit()}break;
 case 'fitToggle':if(f){if(f.source){hushFit();by('fitToggle').innerHTML=icon('Play',20,'solid')}else listenFit()}break;
 case 'fitRaw':case 'fitTuned':if(f){f.raw=a==='fitRaw';applySound();$$('.fitcompare button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.a===a)))}break;
 case 'fitCenter':if(by('fitval')){by('fitval').value=0;by('fitval').dispatchEvent(new Event('input',{bubbles:true}))}break;
 case 'fitCancel':cancelFit();if(guide)closePanel();else showPanel('gear');break;
 default:return false;
 }
 return true;
}
D.addEventListener('input',e=>{
 if(e.target.id!=='fitval'||!fitting)return;
 const f=fitting,i=f.step;f.values[i]=+e.target.value;fill(e.target);
 by('fitnumber').textContent=fitNumber(i,f.values[i]);applySound();
});
D.addEventListener('dblclick',e=>{if(e.target.id==='fitval')gearAction('fitCenter')});
