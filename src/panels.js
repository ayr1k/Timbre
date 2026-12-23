
const shapes={spectrum:'频谱',fall:'频谱瀑布',scope:'示波器',phase:'相位图'};
const controls=(items)=>items.map(([key,label,hint])=>`<div class="lineitem"><div><strong>${esc(label)}</strong>${hint?`<p>${esc(hint)}</p>`:''}</div>${toggleBtn(key,label)}</div>`).join('');
const detailsList=(obj)=>`<div class="kv">${Object.entries(obj).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>`<div><label>${esc(k)}</label><span>${esc(v)}</span></div>`).join('')}</div>`;
function metricText(){
 let t=current;
 return detailsList({'文件采样率':fmtHz(t?.m.sr),'引擎输出':fmtHz(ctx?.sampleRate),'源位深':t?.m.bits?t.m.bits+' bit':null,'分析峰值':Number.isFinite(t?.peak)?fmtDb(t.peak)+'FS':null,'整曲 RMS':Number.isFinite(t?.rms)?fmtDb(t.rms)+'FS':null,'播放速度':S.speed.toFixed(2)+'×'});
}
function studio(){
 if(!current)return welcome();
 if(!ctx)createContext();
 let full=view==='visual';
 return `<div class="studio ${full?'visual':''}"><div class="scopetop"><div class="row">
 ${Object.entries(shapes).map(([k,n])=>`<button data-a="scope" data-id="${k}" class="viewbtn ${k===S.shape?'sel':''}">${n}</button>`).join('')}</div><div class="row">${btn('diag','Activity','播放诊断')}${btn('eq','SlidersVertical','调音与输出')}${btn(full?'back':'visual',full?'Minimize':'Maximize','放大视图')}</div></div>
 <div class="screen"><canvas id="scope"></canvas></div>
 <div id="meters"><div>${['L','R'].map(k=>`<div class="meter"><code>${k}</code><div class="trackbar"><i id="bar${k}"></i></div><code id="db${k}">−∞</code></div>`).join('')}</div><div class="stereo"><small>相关度</small><code id="corr">—</code></div></div>
 ${full?'':`<div class="monitor"><div><div class="subhead">监听</div><div class="row">${choiceButton('mode')}${textBtn('eq','均衡器','SlidersVertical','subtle')}${textBtn('compare','版本对照','Columns2','subtle')}</div>
 <div class="row loopkeys">${textBtn('pointA','设 A')}${textBtn('pointB','设 B')}${btn('clearLoop','X','取消循环')}${btn('mark','BookmarkPlus','收藏片段')}<span id="loopInfo"></span></div></div><div><div class="subhead">信号信息</div><div id="stats">${metricText()}</div></div></div>`}</div>`;
}
function eqBody(){
 return `<div class="row spread">${textBtn('gear','耳机管理','Headphones','subtle')}<span class="hint">${esc(gearBy(S.gear)?.name||'通用设置')}</span></div><div class="lineitem"><strong>十段均衡器</strong>${toggleBtn('eqOn','启用均衡器')}</div>
 <div class="row presets">${choiceButton('preset')}${btn('savePreset','Save','保存当前设置为预设')}${btn('resetEq','RotateCcw','归零')}</div>
 <div class="eq">${frequencies.map((f,i)=>`<div class="band"><code id="band${i}">${S.eq[i]}</code>${range('eq'+i,S.eq[i],-12,12,.5,'eqslider',f+' Hz')}<label>${f>=1000?f/1000+'k':f}</label></div>`).join('')}</div>
 ${sliding('pre','前级增益',S.pre,-18,10,.5,fmtDb(S.pre))}
 ${gearBy(S.gear)?`<div class="row wrap">${textBtn('newPlan','存为听感方案','Save','',S.gear)}${textBtn('gearPlans','听感方案','Headphones','subtle',S.gear)}</div>`:''}
 ${controls([['limit','自动预留余量','按均衡器的最大提升降低前级。'],['loud','ReplayGain','使用文件中已有的曲目增益。']])}
 <h3>声道与输出</h3><div class="row spread"><span>声道模式</span>${choiceButton('channel')}</div>
 ${sliding('balance','左右平衡',S.balance,-100,100,1,S.balance||'居中')}
 ${phone?sliding('volume','播放器音量',Math.round(S.volume*100),0,100,1,Math.round(S.volume*100)+'%'):''}
 <div class="lineitem"><strong>输出设备</strong>${phone?esc(routeLabel||'跟随系统'):ctx?.setSinkId?choiceButton('device'):'系统默认输出'}</div>
 <div class="hint">引擎 ${fmtHz(ctx?.sampleRate)}　 /　实际前级 <span id="preStatus">${fmtDb(graph?.headroom||0)}</span></div>
 <h3>播放速度</h3>${sliding('speed','速度',S.speed,.5,2,.05,S.speed.toFixed(2)+'×')}${controls([['pitch','音高随速率变化']])}
 ${textBtn('resetSound','还原播放设置','RotateCcw','subtle')}`;
}
function sliding(key,n,v,min,max,step,display){
 return `<div class="slide"><div class="row spread"><span>${n}</span><code id="${key==='speed'?'rate':key+'Val'}">${esc(display)}</code></div>${range(key,v,min,max,step,'',n)}</div>`;
}
function infoBody(t){
 let m=t.m;
 return `<div class="songbtn infohead">${art(t)}${miniTitle(t)}</div>${phone?mobileLocation(t):''}${credits(t,true)}
 <h3>音源</h3>${detailsList({'曲名':t.title,'专辑':t.album,'音轨':t.track||null,'碟号':t.disc||null,'日期':m.fields.year[0],'风格':t.genre,'BPM':t.bpm,'编码':m.codec||m.format,'容器':m.format,'采样率':fmtHz(m.sr),'位深':m.bits?m.bits+' bit':'','声道':m.channels||null,'时长':time(t.dur,true),'平均码率':t.dur?Math.round(t.size*8/t.dur/1000)+' kbps':null,'文件大小':fmtBytes(t.size),'封面':t.picture?artSize(t.picture)+' · '+fmtBytes(coverFile(t))+' · '+t.picture.source:'无','位置':phone?null:t.path,'播放次数':S.counts[t.id]||0})}
 <div class="row wrap">${N&&!phone?textBtn('show','在文件夹中显示','Folder','subtle',t.id):''}${textBtn('cover','设置封面','ImagePlus','subtle',t.id)}${t.picture?textBtn('saveCover','保存封面','ImageDown','subtle',t.id):''}</div>
 <h3>原始标签</h3><div class="kv raw">${m.tags.map(([k,v])=>`<div><label>${esc(k)}</label><span>${esc(v)}</span></div>`).join('')||'无'}</div>`;
}
function diagBody(){
 return `<h3>播放路径</h3>${detailsList({'输入':fullInfo(current),'解码':!phone&&(loadMode==='PCM'||current?.converted)?'FFmpeg → PCM 24 bit':'系统媒体解码器','引擎':fmtHz(ctx?.sampleRate),'采样率转换':ctx&&current?.m.sr?ctx.sampleRate===current.m.sr?'源与引擎采样率相同':'源与引擎采样率不同':'未知','引擎状态':ctx?.state||'等待播放','声道':channels[S.mode],'均衡器':S.eqOn?'开启':'旁路','前级':fmtDb(graph?.headroom||0),'音量':Math.round(S.volume*100)+'%','报告输出延迟':ctx?.outputLatency?Math.round(1000*ctx.outputLatency)+' ms':'未知','缓冲位置':audio.buffered.length?time(audio.buffered.end(audio.buffered.length-1),true):'—','曲库':lib.size+' 首'})}
 <h3>分析设置</h3><div class="lineitem"><strong>FFT 窗长</strong>${choiceButton('fft')}</div>
 ${sliding('smooth','频谱平滑',S.smooth,0,.95,.05,S.smooth)}
 <p class="hint">实时电平取自均衡器之后、音量之前。整曲峰值与 RMS 来自 24 kHz 分析副本，仅供对照。系统混音器仍可重采样。</p>
 <h3>本次会话</h3><pre id="log">${esc(diag.join('\n'))}</pre>${textBtn('saveLog','导出本地日志','Download','subtle')}`;
}
function editBody(t){
 return `<p class="hint">只改变本机显示，不会修改音频。每位音乐人单独一行。清空某一栏可恢复文件原值。</p><form id="editForm">
 ${Object.entries({title:'曲名',album:'专辑',...roles}).map(([k,n])=>`<label class="field">${n}<textarea name="${k}" maxlength="1500" rows="${k==='artist'?3:1}" placeholder="${esc(t.credits[k]?.join(' / ')||t[k]||'未填写')}">${esc(S.tweaks[t.id]?.[k]??(k==='artist'?t.artist.join('\n'):(t.credits[k]||[]).join('\n')))}</textarea></label>`).join('')}
 <div class="row">${textBtn('saveEdit','保存显示','Check','primary',t.id)}${textBtn('resetEdit','全部还原','RotateCcw','',t.id)}</div></form>`;
}
function matchInfo(){
 let a=get(ref.a)?.rms,b=get(ref.b)?.rms;
 return a&&b?`A ${a.toFixed(1)}　 B ${b.toFixed(1)} dBFS · RMS`:'分别载入两个版本后，按整曲 RMS 降低较响一首的音量。';
}
function compareBody(){
 if(!current)return empty('请先选择歌曲');
 if(!get(ref.a)||!get(ref.b)){
  ref.a=nowId();ref.b=collection.find(t=>t!==current&&t.title.split('(')[0].trim()===current.title.split('(')[0].trim())?.id||collection.find(t=>t!==current)?.id||'';
 }
 return `<p class="hint">分别标记两首歌的起点，按 <kbd>V</kbd> 在相同的相对位置切换。</p>
 ${['a','b'].map((k,i)=>{
  let t=get(ref[k]),key=k.toUpperCase();
  return `<div class="version ${current===t?'chosen':''}"><div class="vmeta"><b>${key}</b><span>${t?esc(fullInfo(t)):'未选择'}</span>${current===t?bars():''}</div>
  ${choiceButton('track'+key)} 
  <div class="row">${textBtn('audition',current===t&&!audio.paused?'暂停':'试听','Play','subtle',k)}${textBtn('setRef','标为起点','Flag','subtle',k)}<code>${time(ref['start'+key],true)}</code></div></div>`;
 }).join('')}
 <div class="lineitem"><span>匹配两首歌的音量</span><button class="switch ${ref.matched?'checked':''}" role="switch" aria-checked="${ref.matched}" data-a="match" aria-label="匹配两首歌的均方根电平"></button></div>
 <div id="refstatus" class="hint">${matchInfo()}</div>
 <div class="row">${textBtn('swap','切换版本 · V','ArrowLeftRight','primary')}${textBtn('resetRef','从起点试听','RotateCcw','subtle')}</div>
 ${get(ref.a)&&get(ref.b)&&ref.a!==ref.b?'<div class="row" style="margin-top:12px">'+textBtn('compareSet','用这两首歌创建现场歌单','AudioLines','subtle')+'</div>':''}`;
}
function showPanel(type,id){
 if(guide&&type!=='fit')return;
 if(type!=='fit')cancelFit();
 if(type!=='auditionGear')endBlind();
 artistRelease();
 releaseVisit();closeChoice();hideMenu();let old=openPanel,pos=by('panel').scrollTop;
 rememberSection(old,type,pos);
 openPanel=type;selected=id||nowId();let t=get(selected)||current;
 if(['eq','diag','gear','fit'].includes(type)&&!ctx)createContext();
 let titles={bounce:'导出音频',carry:'随身音乐',phones:'听感方案',auditionGear:'对比试听',appearance:'外观与布局',playPrefs:'播放偏好',dataPrefs:'备份与恢复',weave:'交替编排',words:'歌词匹配',wordshelf:'歌词管理',person:'艺人档案',artistSettings:'艺人资料匹配',gear:'耳机管理',fit:'耳机适配',setShelf:'现场歌单',pickSet:'选择曲目',covers:'封面管理',cover:'设置封面',info:'曲目信息',diag:'播放诊断',settings:'设置',eq:'调音与输出',edit:'本地显示修正',compare:'版本对照',keys:'键盘快捷键',license:'开源许可'};
 let content=()=>{
  if(type==='bounce')return bouncePanel();
  if(type==='carry')return carryPanel();
  if(type==='phones')return plansPanel();
  if(type==='auditionGear')return listenPanel();
  if(type==='weave')return weaveBody();
  if(type==='words')return wordsPanel(t);
  if(type==='wordshelf')return wordsShelf();
  if(type==='person')return artistDetailBody(decodeURIComponent(id));
  if(type==='artistSettings')return artistSummary();
  if(type==='gear')return profileBody();
  if(type==='fit')return fitBody();
  if(type==='pickSet')return setPickBody();
  if(type==='setShelf')return setShelfBody();
  if(type==='covers')return artworkShelf();
  if(type==='cover')return artPanel(t);
  if(type==='info')return infoBody(t);
  if(type==='eq')return eqBody();
  if(type==='settings')return settingsBody();
  if(type==='appearance')return appearanceBody();
  if(type==='playPrefs')return playPrefs();
  if(type==='dataPrefs')return backupPrefs();
  if(type==='diag')return diagBody();
  if(type==='compare')return compareBody();
  if(type==='edit')return editBody(t);
  if(type==='license')return `<pre>${esc(NOTICES)}</pre>`;
  return detailsList({'Shift + Enter':'试听搜索结果','空格':'播放 / 暂停','←  /  →':'后退 / 前进 5 秒','Shift + ←  /  →':'微调 0.5 秒','Ctrl + ←  /  →':'上一首 / 下一首','↑  /  ↓':'音量','M':'静音','B':'收藏当前位置或循环段','[　/　]':'设定 A / B 点','\\':'清除 A–B 循环','V':'切换对照版本','F':'专注聆听','L':'喜欢 / 取消喜欢','Q':'播放队列','E':'均衡器','Ctrl + K':'搜索音乐','Ctrl + O':'打开音乐文件','Ctrl + M':N?'迷你模式':'','?':'查看快捷键','Esc':'关闭浮层或退出当前视图'});
 };
 const heading=settingsTrail?`<button type="button" class="panelBack" data-a="panelBack" title="返回设置" aria-label="${titles[type]}，返回设置">${icon('ChevronLeft')}<span>${titles[type]}</span></button>`:titles[type];
 by('panel').innerHTML=`<div class="paneltop"><h2>${heading}</h2>${btn('dismiss','X','关闭')}</div><div class="panelcontent">${content()}</div>`;
 showSheet(old,type);by('panel').scrollTop=old===type?pos:type==='settings'&&old?prefsScroll:0;
 if(guide){by('guide').inert=true;B.classList.add('guide-fit')}
 $$('#panel input[type="range"]').forEach(fill);
 if(!phone&&['eq','gear','fit'].includes(type))devices();if(type==='fit')by('panel').scrollTop=0;
 if(type==='cover')startArtPanel(t);
}
function closePanel(){endBlind();cancelFit();artistRelease();releaseVisit();closeChoice();hideMenu();openPanel='';settingsTrail=false;hideSheet();if(guide){by('guide').inert=false;B.classList.remove('guide-fit')}}
function renderPage(keep=true){
 if(choice&&by('page').contains(choice.el))closeChoice();
 const cursor=view==='search'&&by('find')===D.activeElement?[by('find').selectionStart,by('find').selectionEnd]:null;
 let y=by('page').scrollTop,q=$('.qscroll')?.scrollTop||0;
 B.classList.toggle('focus',['focus','visual'].includes(view));B.classList.toggle('mini',mini);
 let page=by('page');page.className='v-'+view;
 page.innerHTML=phone&&['now','mobileLibrary','mobileLists','mobileTools'].includes(view)?mobilePage():view==='sets'?setPage():view==='search'?findPage():view==='now'?nowPage():['studio','visual'].includes(view)?studio():view==='focus'?focusPage():view==='clips'?clipsPage():['artists','albums'].includes(view)?gridPage():tablePage();
 if(phone)mobileFinish();
 page.scrollTop=keep?y:0;
 if(view==='sets')prepareDesk();
 if(cursor&&by('find')){by('find').focus({preventScroll:true});by('find').setSelectionRange(...cursor)}
 if($('.qscroll'))$('.qscroll').scrollTop=keep?q:0;
 updateLoop();syncTime();
}
function render(keep=true){
 renderNav();header();renderPage(keep);dock();
 if(openPanel==='compare')showPanel('compare');
 if(openPanel==='diag')showPanel('diag');
}
const trailEntry=()=>[view,filter,view==='search'?keyword:'',findType,by('page').scrollTop];
function navigate(v,f='',push=true){
 if(push&&(v!==view||f!==filter)){trail.push(trailEntry());if(trail.length>60)trail.shift();future=[]}
 if(v!=='search'){keyword='';stopSnippet()}
 if(v!=='artist'||filter!==f)roleFilter='';
 if(view==='sets'&&v!=='sets'){if(setRun?.preview)stopSet();if(arranging){arranging.cancelled=true;arranging=null}}
 const moving=view!==v||filter!==f;
 view=v;filter=f;moreCount=120;hideMenu();closePanel();render(false);if(moving&&!focusFlight)changePage();
}
function back(forward=false){
 let a=forward?future:trail,b=forward?trail:future;
 if(a.length){
  b.push(trailEntry());let [v,f,q,tab,y]=a.pop();
  if(v==='search'){keyword=q||'';findType=tab||'all'}
  navigate(v,f,false);if(y)by('page').scrollTop=y;
 }
 else if(view!=='now')navigate('now','',false);
}
