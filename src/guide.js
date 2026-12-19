let guide=null;
const setupSteps=['音乐库','外观','耳机','自动匹配','播放'];
const guideOptions=['layout','tone','accent','hue','tint','remember','wave','loose','reduceMotion','home','startTab','coverOnline','wordsOnline','artistOnline'];
function beginGuide(first=false,path=''){
 if(guide||movingMini||mini||by('dialog').open||room.open)return;
 if(setRun||fitting){notify('请先结束试听或现场播放');return}
 const p=Object.fromEntries(guideOptions.map(k=>[k,S[k]]));
 const panel=openPanel==='settings';
 closePanel();stopSnippet();
 guide={first,panel,p,path,paths:path?[path]:[],step:0,name:'',files:[],saving:false};
 const host=by('guide');host.hidden=false;host.inert=false;
 B.classList.add('guiding');by('root').inert=true;
 host.innerHTML=`<header class="setupBar"><div class="wordmark">${$('.wordmark').innerHTML}</div>
 <div class="row"><button data-a="guideSkip" class="setupSkip">${first?'稍后设置':'取消'}</button>
 ${N&&!phone?`<div class="win">${btn('min','Minus','最小化','','',15)}${btn('max','Square','最大化 / 还原','','',13)}${btn('close','X',windowsShell?closeChoices.find(x=>x[0]===closeBehavior)[1]:'关闭窗口','quit','',17)}</div>`:''}</div></header>
 <div class="setupArt" aria-hidden="true">${albumObject()}<div class="mockSpace">${samplePlayer()}</div></div>
 <div id="guidePage"></div>
 <footer class="setupFoot"><nav aria-label="引导步骤">${setupSteps.map((t,i)=>`<button data-a="guidePage" data-id="${i}" aria-label="第 ${i+1} 步，${t}"><i></i>${t}</button>`).join('')}</nav>
 <div class="setupMoves">${textBtn('guidePrev','上一步','ArrowLeft','subtle')}<button class="textbtn primary" data-a="guideNext"></button></div></footer>`;
 drawGuide();
 if(!first&&motionAllowed())moveIn(host,[{opacity:.5},{opacity:1}],230);
}
function albumObject(){
 // Artwork stays local. Generate the etched ridgelines once per session.
 return `<div class="albumObject"><div class="record"><div><i></i></div></div><div class="printed">${recordPrint()}</div></div>`;
}
let printCache='';
function recordPrint(){
 if(printCache)return printCache;
 let seed=1987;
 const noise=()=>((seed=seed*16807%2147483647)/2147483647);
 const ridge=(points,rough)=>{
  const a=[...points];
  for(let k=0;k<7;k++){
   for(let i=a.length-1;i>0;i--)a.splice(i,0,(a[i]+a[i-1])/2+(noise()-.5)*rough);
   rough*=.59;
  }
  return 'M0 540L'+a.map((y,i)=>(i*540/(a.length-1)).toFixed(1)+' '+y.toFixed(1)).join('L')+'L540 540Z';
 };
 const layers=[
 [[246,234,251,267,248,262,208,242,211,201,176,215,224,214,176,197,165],'#cf8069',18],
 [[211,217,241,214,240,258,265,278,238,253,224,209,239,239,218,217,204],'#ae5d53',23],
 [[191,208,229,237,257,254,271,278,292,309,302,286,256,230,200,196,209],'#853f43',21],
 [[285,276,280,286,288,313,308,321,316,345,302,289,274,257,269,221,210],'#523046',30],
 [[278,250,263,289,310,314,343,338,351,372,356,348,330,325,304,304,273],'#332539',20],
 [[318,338,319,352,370,362,399,409,391,366,368,355,304,301,296,267,254],'#1c1a2d',31],
 [[318,323,344,365,358,387,402,436,430,414,418,382,386,378,361,323,291],'#0e1220',26]
 ];
 const dots=Array.from({length:95},()=>`<circle cx="${Math.floor(noise()*540)}" cy="${Math.floor(noise()*110)}" r="${(noise()*1.05).toFixed(1)}" opacity="${noise().toFixed(2)}" fill="white"/>`).join('');
 const mist=Array.from({length:40},()=>`<path d="M${Math.floor(noise()*540)} ${Math.floor(124+noise()*134)}h${Math.floor(noise()*145)}" stroke="#ffe0be" stroke-width="${(noise()*2).toFixed(1)}" opacity=".28"/>`).join('');
 printCache=`<svg viewBox="0 0 540 540" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="dawn120" x2=".24" y2="1"><stop stop-color="#1a2547"/><stop offset=".27" stop-color="#7e687d"/><stop offset=".62" stop-color="#fa9870"/><stop offset="1" stop-color="#ffebac"/></linearGradient>
 <radialGradient id="flare120"><stop stop-color="#ffb37a" stop-opacity=".86"/><stop offset="1" stop-color="#ffad7c" stop-opacity="0"/></radialGradient>
 <linearGradient id="sun120" x2="0" y2="1"><stop stop-color="#fffce4"/><stop offset="1" stop-color="#ffcf8e"/></linearGradient></defs>
 <rect width="540" height="340" fill="url(#dawn120)"/>${dots}<circle cx="231" cy="222" r="210" fill="url(#flare120)"/>
 <circle cx="231" cy="222" r="92" fill="url(#sun120)"/>${mist}
 ${layers.map(([p,c,r])=>`<path fill="${c}" d="${ridge(p,r)}"/>`).join('')}
 <g stroke="#fff5e7" stroke-linecap="round" fill="none" transform="translate(43 449) scale(1.3) skewX(-13)" stroke-width="4"><path d="M4 15v7M11 9v18M18 4v28M25 9v18M32 15v7"/></g>
 <g fill="#f5ece3" font-family="Manrope,sans-serif"><text x="108" y="482" font-weight="700" letter-spacing="2" font-size="13">TIMBRE</text><text x="500" y="481" font-size="11" text-anchor="end" letter-spacing="3">STEREO</text></g>
 <path d="M89 458v28" stroke="#fff6" stroke-width="1"/></svg>`;
 return printCache;
}
function samplePlayer(){
 return `<div class="mock"><div class="mockNav">${$('.wordmark svg').outerHTML}${Array.from({length:6},()=>'<i></i>').join('')}</div>
 <div class="mockMain"><div class="mockCover"><div></div></div><div class="mockInfo"><b>Timbre</b><i></i><i></i><em></em><em></em><em></em></div></div>
 <div class="mockBar">${Array.from({length:92},(_,i)=>`<i style="height:${12+Math.abs(Math.sin(i*.21)*Math.cos(i*.052)*44+Math.sin(i*5)*28)}%"></i>`).join('')}</div></div>`;
}
function guideTracks(g){
 const rows=g.paths.map((s,i)=>`<div class="pickPath">${icon('Folder',20)}<span title="${esc(s)}">${esc(s)}</span>${btn('guideRemove','X','不扫描此目录','',i,16)}</div>`).join('');
 const current=roots.map(p=>`<div class="pickPath">${icon('FolderCheck',20)}<span title="${esc(p)}">${esc(p)}</span><small>已添加</small></div>`).join('');
 const optional=!N&&g.files.length?`<div class="pickPath">${icon('Files',18)}<span>已选择 ${g.files.length} 个文件</span>${btn('guideClear','X','清空选择')}</div>`:'';
 return `<div class="pathBox">${current+rows+optional||'<div class="emptyPath">还没有选择文件夹</div>'}</div>
 <div class="row wrap pathButtons">${textBtn('guideFolder','添加文件夹','FolderPlus','tinted')}${N?'':textBtn('guideFiles','选择文件','FilePlus2','subtle')}${g.path&&!g.paths.includes(g.path)?textBtn('guideDefault','使用系统音乐目录','','subtle'):''}</div>`;
}
function guideContent(g){
 const p=g.p,step=g.step;
 if(step===0)return ['把音乐加入曲库',N?'选择存放音乐的文件夹。Timbre 会扫描子文件夹，原文件保留在原处。':'选择音乐文件或文件夹。浏览器会尝试在本机保存副本。',guideTracks(g)];
 if(step===1)return ['选择播放器外观','切换布局或颜色，预览会随之更新。',(phone?'<div class="miniLook" aria-hidden="true"><div>'+recordPrint()+'</div><span><b>Timbre</b><i></i><i></i></span>'+icon('SkipBack',16)+icon('Play',22,'solid')+icon('SkipForward',16)+'</div>':'')+styleFields(p)];
 if(step===2)return ['设置耳机',g.tuned?'试听结果已保留，完成引导后会启用这份档案。':'给耳机起个名字，使用当前音色，或通过四段试听单独调整。',
  `<label class="setupName">耳机名称<input class="entry" id="guideName" value="${esc(g.name)}" placeholder="品牌、型号或昵称" maxlength="60" autocomplete="off"></label>
  <button class="listenGuide" data-a="guideFit">${icon('Headphones',23)}<span><strong>${g.tuned?'重新试听':'试听调音'}</strong><small>声像、低频、人声与高频</small></span>${icon('ChevronRight',18)}</button>
  <p class="hint" id="gearHint">${g.tuned?'完成后会使用新的调音。':'留空沿用「'+esc(gearBy(S.gear)?.name||'通用')+'」。'}</p>`];
 if(step===3)return ['自动补齐资料',N?'本地资料优先。按需开启联网查找，匹配不确定时由你选择。':'离线版只读取本地文件。导入后可在曲目菜单中设置封面、载入歌词或手动对齐。',
  (N?prefSwitch(p,'coverOnline','专辑封面','用专辑名、艺人和发行 ID 查询 MusicBrainz 与 Cover Art Archive。')+prefSwitch(p,'artistOnline','艺人照片与资料','用艺人名和 ID 查询 Deezer、MusicBrainz、Wikidata 与维基百科。')+prefSwitch(p,'wordsOnline','缺失歌词','用歌名和首位艺人查询 LRCLIB，保存到同目录下的 Lyrics 文件夹。'):'')+
  prefSwitch(p,'loose','扩展艺人分隔符','也按逗号、& 和带空格的 x 拆分。乐队名可能受影响。')];
 return ['播放偏好','这些选项都可以在设置里更改。',prefSelect(p,'home','启动时打开')+prefSelect(p,'startTab','播放页默认显示')+prefSwitch(p,'remember','记住播放进度')+prefSwitch(p,'wave','波形进度条')+prefSwitch(p,'reduceMotion','减少动态效果')];
}
function previewGuide(){
 const g=guide,p=g.p,h=by('guide');
 paintBase(h,p);h.dataset.step=g.step;
 h.classList.toggle('noMotion',p.reduceMotion||reduced.matches);
 B.style.setProperty('--stage-ink',fallbackColor(p).join(','));
 B.style.setProperty('--stage-bg',inks[p.tone][5]);
 h.style.setProperty('--rgb',fallbackColor(p).join(','));
 h.style.setProperty('--accent','rgb(var(--rgb))');
}
function drawGuide(dir=1){
 const g=guide,[title,intro,contents]=guideContent(g),area=by('guidePage');
 const number=String(g.step+1).padStart(2,'0');
 area.innerHTML=`<div class="stepView"><div class="stepNo">${number} <span>/ 05</span></div>
 <h1 tabindex="-1">${title}</h1><p class="stepIntro">${intro}</p><div class="stepBody">${contents}</div></div>`;
 area.scrollTop=0;previewGuide();
 $$('#guide nav button').forEach((el,i)=>{el.classList.toggle('done',i<g.step);el.setAttribute('aria-current',g.step===i?'step':'false')});
 $('#guide [data-a=guidePrev]').style.visibility=g.step?'visible':'hidden';
 $('#guide [data-a=guideNext]').innerHTML=(g.step===4?(g.first?'开始使用':'保存设置'):'下一步')+icon(g.step===4?'Check':'ArrowRight',16);
 if(!g.p.reduceMotion)moveIn(area.firstChild,[{opacity:.3,transform:`translateX(${dir*12}px)`},{opacity:1,transform:'none'}],215);
 area.querySelector('h1').focus({preventScroll:true});
}
function stageWebFiles(files){
 if(!files.length)return;
 guide.files.push(...files);drawGuide();
}
function guideTuned(p,prior){
 guide.tuned=p;guide.name=p.name;
 closePanel();drawGuide();
 if(ctx?.setSinkId&&prior.device!==(ctx.sinkId||''))ctx.setSinkId(prior.device||'').catch(warn);
}
async function guideAction(a,id){
 if(a==='guideStart'){beginGuide();return}
 const g=guide;if(!g||g.saving||fitting)return;
 const old=g.step;
 switch(a){
 case 'guidePage':g.step=+id;break;
 case 'guideNext':if(g.step===4)return finishGuide(false);g.step++;break;
 case 'guidePrev':g.step=Math.max(0,g.step-1);break;
 case 'guideSkip':return finishGuide(true);
 case 'guideRemove':g.paths.splice(+id,1);break;
 case 'guideClear':g.files=[];break;
 case 'guideDefault':g.paths.unshift(g.path);break;
 case 'guideFolder':
  if(!N){by('folder').click();return}
  for(const p of await N.setupFolders('choose'))if(!g.paths.includes(p)&&!roots.includes(p))g.paths.push(p);
  if(guide!==g)return;break;
 case 'guideFiles':by('picker').click();return;
 case 'guideFit':
  gearAction('fitStart');
  if(!fitting)return;
  fitting.name=g.name;
  if(g.tuned){fitting.values=g.tuned.values.slice();fitting.note=g.tuned.note}
  showPanel('fit');by('fitname').focus();return;
 }
 drawGuide(g.step<old?-1:1);
}
D.addEventListener('input',e=>{
 if(e.target.id!=='guideName'||!guide)return;
 guide.name=e.target.value;
 by('gearHint').textContent=guide.name.trim()?`完成后将保存「${guide.name.trim()}」。`:'留空沿用当前耳机设置。';
});
async function finishGuide(skip){
 const g=guide;if(!g||g.saving)return;
 g.saving=true;
 const host=by('guide'),next=$('#guide [data-a=guideNext]');
 const prefs=g.p;
 try{
  if(!skip||g.first){
   by('guidePage').inert=true;$('.setupFoot').inert=true;$('.setupSkip').disabled=true;
   next.textContent='准备曲库…';
   const paths=skip?(g.path&&g.paths.includes(g.path)?[g.path]:[]):g.paths;
   let batch;
   if(N&&(paths.length||g.first))batch=await N.setupFolders('add',paths);
   if(!N&&!skip&&g.files.length)batch=await webBatch(g.files);
   const prev={...S};
   if(!skip){
    Object.assign(S,prefs);
    if(!S.coverOnline)S.coverBackup=false;
    if(prev.wordsOnline!==S.wordsOnline){wordEpoch++;clearTimeout(wordWake)}
    if(S.loose!==prev.loose){lib.forEach(applyInfo);indexLibrary()}
    if(S.startTab!=='last')tab=S.tab=S.startTab;
    if(g.name.trim()){
     const profile=g.tuned||{id:uid(),sound:soundState(),...bindOutput()};
     profile.name=g.name.trim();S.gears.unshift(profile);await useGear(profile);
    }
   }
   S.guidePending=false;saveNow();applyPersonal();applyMotion();theme();
   if(batch)await enqueue(batch,true);
   else if(!skip){
    if(prev.coverOnline!==S.coverOnline)scheduleCovers();
    if(prev.artistOnline!==S.artistOnline)scheduleArtists();
    if(prev.wordsOnline!==S.wordsOnline)scheduleWords(0);
   }
   if(g.first&&!requested)view=S.home;
   render();
  }
  guide=null;by('root').inert=false;B.classList.remove('guiding');
  const end=()=>{if(!guide){host.hidden=true;host.replaceChildren();host.inert=false}};
  host.inert=true;
  moveIn(host,[{opacity:1},{opacity:0}],190,end);
  if(g.panel&&skip)showPanel('settings');
  if(!skip&&!g.first)notify('设置已保存');
  }catch(err){host.inert=false;by('guidePage').inert=false;$('.setupFoot').inert=false;$('.setupSkip').disabled=false;g.saving=false;drawGuide();throw err}
}
