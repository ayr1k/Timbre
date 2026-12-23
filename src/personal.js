const frames={
 classic:['经典','封面在左，曲目详情在右'],
 vinyl:['唱片','左侧显示曲目，右侧展示唱片'],
 compact:['精简','图标导航，播放器更紧凑']
};
const inks={
 graphite:['石墨','#101113','#1b1d21','#141518','#111215','#1b1c20'],
 blue:['夜蓝','#0e131c','#1c293b','#101620','#0e141f','#182333'],
 espresso:['栗棕','#191311','#30241f','#1c1715','#171311','#261e1c'],
 spruce:['松绿','#0e1716','#1d2d2a','#101c1a','#0f1716','#182624'],
 plum:['暮紫','#15121b','#2a2434','#19151f','#141119','#231e2b'],
 carbon:['纯黑','#030304','#111214','#08080a','#050506','#141416']
};
const pigments={
 apricot:['杏橙',accentDefault],gold:['麦金',[235,199,123]],mint:['薄荷',[124,216,181]],sea:['冰蓝',[126,203,229]],
 iris:['鸢尾',[165,171,255]],mauve:['雾紫',[201,160,249]],rose:['蔷薇',[251,155,181]],silver:['银白',[217,221,226]],custom:['自选',[126,203,229]]
};
const personalChoices={
 layout:frames,tone:inks,accent:pigments,
 spacing:{cozy:'紧凑',regular:'标准',airy:'宽松'},artRadius:{square:'直角',soft:'小圆角',round:'大圆角'},
 lyricsSize:{small:'小',normal:'标准',large:'大',xl:'特大'},home:typeof phone!=='undefined'&&phone?{mobileLibrary:'音乐库',now:'播放页',songs:'歌曲',albums:'专辑',sets:'现场'}:{now:'正在播放',songs:'歌曲',albums:'专辑',sets:'现场歌单'},
 startTab:{last:'上次',queue:'队列',lyrics:'歌词',credits:'署名',marks:'片段'}
};
const appearanceKeys=['hue','layout','tone','accent','spacing','artRadius','lyricsSize','haze','tint'];
function personalPrefs(p){
 const out={};
 for(const [k,opts] of Object.entries(personalChoices))if(typeof p[k]==='string'&&Object.hasOwn(opts,p[k]))out[k]=p[k];
 if(Number.isFinite(p.hue))out.hue=clip(p.hue,0,359);
 if(Number.isFinite(p.haze))out.haze=clip(p.haze,0,55);
 for(const k of ['reduceMotion','tint','wave','remember','loose','setSnap'])if(typeof p[k]==='boolean')out[k]=p[k];
 return out;
}
function fallbackColor(p){return p.accent==='custom'?accentFromHue(p.hue):(pigments[p.accent]||pigments.apricot)[1]}
function playColor(){return S.tint&&current?.color||fallbackColor(S)}
function paintBase(el,p){
 const [,side,top,base,dock,surface]=inks[p.tone];
 for(const [k,v] of Object.entries({side,top,base,dockbg:dock,surface,ink:fallbackColor(p).join(',')}))el.style.setProperty('--'+k,v);
 el.dataset.layout=p.layout;
}
function applyPersonal(){
 paintBase(B,S);B.dataset.tone=S.tone;B.dataset.spacing=S.spacing;
 B.style.setProperty('--radius',{soft:11,square:2,round:26}[S.artRadius]+'px');
 B.style.setProperty('--verse',{small:15,normal:17,large:20,xl:24}[S.lyricsSize]+'px');
 B.style.setProperty('--haze',S.haze/100);
}
for(const [k,v] of Object.entries(personalChoices))if(!Object.hasOwn(v,S[k]))S[k]=defaults[k];
S.hue=Number.isFinite(S.hue)?clip(S.hue,0,359):204;
S.haze=Number.isFinite(S.haze)?clip(S.haze,0,55):24;
if(S.startTab!=='last')tab=S.startTab;
let settingsTrail=false,prefsScroll=0;
function rememberSection(old,type,pos){
 if(type==='settings'){
  if(!old)prefsScroll=0;
  settingsTrail=false;
 }else if(old==='settings'){
  prefsScroll=pos;settingsTrail=true;
 }else if(!old)settingsTrail=false;
}
function panelBack(){
 if(settingsTrail)showPanel('settings');else closePanel();
}
function prefsLink(a,ic,title,value=''){
 return `<button class="prefsLink" data-a="${a}">${icon(ic,18)}<span>${esc(title)}</span><small>${esc(value)}</small>${icon('ChevronRight',15)}</button>`;
}
function settingsBody(){
 const needs=collection.filter(needsArt).length;
 const waiting=collection.filter(t=>!t.lyrics).length;
 const items=[
  ['gear','Headphones','耳机管理',gearBy(S.gear)?.name||'通用'],
  ['carryHome','ArrowLeftRight','随身音乐','Timbre Carry'],
  ...(N?[['artistSettings','ScanFace','艺人资料匹配',S.artistOnline?'自动匹配':'手动']]:[]),
  ['covers','Images','封面管理',needs?needs+' 首待检查':S.coverOnline?'自动匹配':N?'手动':'本地'],
  ['wordShelf','Captions','歌词管理',waiting?waiting+' 首待补充':N?.lyricSearch&&S.wordsOnline?'自动匹配':'本地']
 ];
 return `<div class="prefsHome">
 <section class="prefsBlock">
 ${prefsLink('appearance','Palette','外观与布局',frames[S.layout][0]+' · '+inks[S.tone][0])}
 ${prefsLink('playPrefs','SlidersHorizontal','播放偏好',personalChoices.home[S.home])}
 ${prefsLink('guideStart','AudioLines','初始设置','重新打开引导')}
 </section>
 <h3>设备与资料</h3><section id="management" class="prefsBlock">${items.map(a=>prefsLink(...a)).join('')}</section>
 <h3>音乐来源</h3>
 ${phone?mobileStorage():''}
 ${N?roots.map(p=>`<div class="lineitem rootdir"><span title="${esc(p)}">${esc(p)}</span>${btn('disconnect','CircleMinus','停止扫描该文件夹','',attr(p),16)}</div>`).join('')||(phone&&collection.length?'':'<p class="hint">还没有添加音乐文件夹。</p>'):'<p class="hint">导入的歌曲副本保存在当前浏览器。清除浏览数据会一并移除这些副本。</p>'}
 <div class="row wrap">${textBtn('folder','添加文件夹','FolderPlus','subtle')}${N?textBtn('rescan','重新扫描','RefreshCw','subtle'):textBtn('add','添加文件','Plus','subtle')}</div>
 <h3>常规</h3>
 ${windowsShell?`<div class="lineitem behavior"><strong>关闭窗口时</strong>${choiceButton('closeBehavior')}</div><p class="hint" id="closeHint">${modeHint[closeBehavior]}</p>`:''}
 ${controls([['reduceMotion','减少动态效果']])}
 <div class="lineitem"><span>定时停止</span>${textBtn('sleep',sleepUntil?Math.max(1,Math.ceil((sleepUntil-Date.now())/60000))+' 分钟':sleepAfter?'曲末':'关闭','Timer','subtle')}</div>
 <h3>工具与数据</h3><section class="prefsBlock">
 ${prefsLink('eq','SlidersVertical','调音与输出')}${prefsLink('diag','Activity','播放诊断')}${phone?'':prefsLink('keys','Keyboard','快捷键')}${prefsLink('dataPrefs','Archive','备份与恢复')}
 </section>
 <p class="about">Timbre　${phone?'1.3.1':'1.3.0'}　/　${N?esc(N.platform):'Offline'}<br>字体 Manrope　·　图标 Lucide　·　${textBtn('license','开源许可','','inline')}</p>
 ${windowsShell?'<div class="appExit">'+textBtn('quit','退出 Timbre','LogOut','subtle')+'</div>':''}</div>`;
}
function backupPrefs(){
 return `<p class="hint">保留歌单、现场歌单、耳机档案、喜欢、片段、本地显示修正、外观与播放偏好。恢复时按曲目 ID 或文件名和大小匹配。</p>
 <p class="hint">不含音频、外置图片、歌词文件和输出设备标识。联网匹配沿用本机设置。</p>
 <div class="row">${textBtn('backup','导出备份','Download','primary')}${textBtn('restore','恢复备份','Upload','subtle')}</div>`;
}
function prefSelect(p,k,title){
 return `<div class="prefSelect"><h3>${title}</h3><div class="switchline" role="group" aria-label="${title}">${Object.entries(personalChoices[k]).map(([id,n])=>`<button data-a="prefSelect" data-key="${k}" data-id="${id}" aria-pressed="${p[k]===id}">${n}</button>`).join('')}</div></div>`;
}
function prefSwitch(p,key,label,note=''){
 return `<div class="lineitem prefFlag"><div><strong>${label}</strong>${note?`<p>${note}</p>`:''}</div>
 <button aria-label="${label}" role="switch" aria-checked="${!!p[key]}" data-a="prefFlag" data-id="${key}" class="switch ${p[key]?'checked':''}"></button></div>`;
}
function playPrefs(){
 return `<div class="preferences">${prefSelect(S,'home','启动时打开')}${prefSelect(S,'startTab','播放页默认显示')}
 <h3>播放</h3>${controls([['remember','记住播放进度','重新打开时保持暂停。'],['wave','波形进度条'],['setSnap','现场歌单吸附节拍','拖动切点时对齐到最近一拍。']])}
 <h3>曲库</h3>${controls([['loose','扩展艺人分隔符','额外拆分逗号、& 和带空格的 x。乐队名可能受影响。']])}</div>`;
}
function layoutMini(k){
 return `<span aria-hidden="true" class="layoutMini sample-${k}"><i></i><b></b><em></em><small></small></span>`;
}
function colorPicks(p,k,items,label){
 return `<div class="swatches ${k}" role="group" aria-label="${label}">${Object.entries(items).map(([id,item])=>`<button data-a="prefSelect" data-key="${k}" data-id="${id}" title="${item[0]}" aria-label="${item[0]}" aria-pressed="${p[k]===id}" style="--sw:${k==='tone'?item[2]:'rgb('+item[1]+')'}">${icon(id==='custom'?'Pipette':'Check',15)}</button>`).join('')}</div>`;
}
function styleFields(p){
 return `<div class="layouts">${Object.entries(frames).map(([k,[name,help]])=>`<button data-a="prefSelect" data-key="layout" data-id="${k}" aria-pressed="${p.layout===k}" title="${help}">${layoutMini(k)}<span>${name}</span></button>`).join('')}</div>
 <div class="colorRow"><label>底色 <small id="toneName">${inks[p.tone][0]}</small></label>${colorPicks(p,'tone',inks,'底色')}</div>
 <div class="colorRow"><label>主色 <small id="accentName">${pigments[p.accent][0]}</small></label>${colorPicks(p,'accent',pigments,'主色')}</div>
 <div class="hueLine" id="customHue" ${p.accent==='custom'?'':'hidden'}>${range('customHue',p.hue,0,359,1,'','自选主色色相')}<i></i></div>
 ${prefSwitch(p,'tint','跟随封面取色','播放时用封面颜色点亮控件，保留所选底色。')}`;
}
function appearanceBody(){
 return `<div class="preferences visualPrefs">${styleFields(S)}
 <div class="slide"><div class="row spread"><span>封面背景浓度</span><code id="hazeAmount">${S.haze}%</code></div>${range('haze',S.haze,0,55,1,'','封面背景浓度')}</div>
 ${prefSelect(S,'spacing','列表行距')}${prefSelect(S,'artRadius','封面边角')}${prefSelect(S,'lyricsSize','歌词字号')}
 <div id="myLooks">${myLooks()}</div>
 <div class="row resetLook">${textBtn('resetLook','恢复默认外观','RotateCcw','subtle')}</div></div>`;
}
function paintPlayer(){
 applyPersonal();theme();drawWave();syncTime();if(view==='sets')requestAnimationFrame(paintJoin);
}
function personalAction(a,id,key,el,e){
 if(a.startsWith('guide')){guideAction(a,id).catch(warn);return true}
 if(['panelBack','appearance','playPrefs','dataPrefs'].includes(a)){a==='panelBack'?panelBack():showPanel(a);return true}
 if(['saveLook','useLook','deleteLook'].includes(a)){manageLook(a,id);return true}
 if(a==='resetLook'){
  for(const k of appearanceKeys)S[k]=defaults[k];
  saveNow();paintPlayer();showPanel('appearance');return true;
 }
 if(a!=='prefSelect'&&a!=='prefFlag')return false;
 const p=guide?.p||S;
 if(a==='prefSelect'){
  if(!Object.hasOwn(personalChoices,key)||!Object.hasOwn(personalChoices[key],id))return true;
  p[key]=id;
  if(key==='accent')by('customHue').hidden=id!=='custom';
  for(const node of el.parentElement.querySelectorAll('[data-a="prefSelect"]'))node.setAttribute('aria-pressed',String(node===el));
  const tag=by(key+'Name');if(tag)tag.textContent=personalChoices[key][id][0];
 }else{
  p[id]=!p[id];el.classList.toggle('checked',p[id]);el.setAttribute('aria-checked',String(p[id]));
 }
 if(guide){previewGuide();return true}
 if(key==='startTab'&&id!=='last'){
  tab=S.tab=id;if(phone)mobileScreen=id;if(view==='now')renderPage();
 }
 paintPlayer();refreshLooks();save();return true;
}
D.addEventListener('input',e=>{
 if(e.target.dataset.range==='customHue'){
  const p=guide?.p||S;p.hue=+e.target.value;
  if(guide)previewGuide();else{paintPlayer();refreshLooks();save()}
  return;
 }
 if(e.target.dataset.range!=='haze')return;
 S.haze=+e.target.value;by('hazeAmount').textContent=S.haze+'%';applyPersonal();refreshLooks();save();
});
// Keep enough lightness for small labels and enough contrast for dark button text.
function accentFromHue(h){
 const x=((h%360)+360)%360/60;
 const rgb=[1,1-Math.abs(x%2-1),0], [r,g,b]=rgb;
 return [[r,g,b],[g,r,b],[b,r,g],[b,g,r],[g,b,r],[r,b,g]][Math.floor(x)].map(v=>Math.round(132+v*113));
}
function styleSnapshot(p){
 const opts=personalPrefs(p);
 return Object.fromEntries(appearanceKeys.map(k=>[k,opts[k]??defaults[k]]));
}
function cleanLooks(rows){
 if(!Array.isArray(rows))return [];
 return rows.filter(x=>x&&typeof x.name==='string'&&x.name.trim()&&x.values&&typeof x.values==='object').map(x=>({name:x.name.trim().slice(0,70),values:styleSnapshot(x.values)}));
}
S.looks=cleanLooks(S.looks);
function myLooks(){
 const snap=JSON.stringify(styleSnapshot(S));
 return `<div class="row spread looksHead"><h3>我的外观</h3>${textBtn('saveLook','保存当前方案','Plus','subtle')}</div>`+
 S.looks.map(({values:v,name},i)=>`<div class="myLook row"><button class="useLook" data-a="useLook" data-id="${i}" aria-pressed="${JSON.stringify(v)===snap}"><i style="--surface:${inks[v.tone][2]};--dot:rgb(${fallbackColor(v)})"></i><span class="tiny"><strong>${esc(name)}</strong><span>${frames[v.layout][0]} · ${inks[v.tone][0]} · ${pigments[v.accent][0]}</span></span>${icon('Check',16)}</button>${btn('deleteLook','Trash2','删除方案','',i,15)}</div>`).join('');
}
function refreshLooks(){
 const box=by('myLooks');if(!box)return;
 const snap=JSON.stringify(styleSnapshot(S));
 box.querySelectorAll('.useLook').forEach((el,i)=>el.setAttribute('aria-pressed',String(JSON.stringify(S.looks[i].values)===snap)));
}
function manageLook(a,id){
 const row=S.looks[Number(id)];
 if(a==='saveLook')promptBox('保存外观方案',frames[S.layout][0]+' · '+inks[S.tone][0],'保存',name=>{
  S.looks.unshift({name:name.slice(0,70),values:styleSnapshot(S)});saveNow();by('myLooks').innerHTML=myLooks();notify('已保存外观方案');
 });
 if(!row)return;
 if(a==='useLook'){Object.assign(S,styleSnapshot(row.values));paintPlayer();saveNow();showPanel('appearance')}
 if(a==='deleteLook')promptBox('删除外观方案？',null,'删除',()=>{
  S.looks=S.looks.filter(x=>x!==row);saveNow();by('myLooks').innerHTML=myLooks();
 },'删除「'+row.name+'」，保留正在使用的外观。');
}
