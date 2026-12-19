
const profiles=new Map(),artistJobs=new Map(),artistLoaded=new Set();
let artistPageSize=75,artistInspector=null,artistToken=0,artistProgress='',artistPicking='',artistActive=false,roleFilter='';
const artistKey=name=>String(name||'').normalize('NFKC').toLowerCase().trim();
const profileOf=name=>profiles.get(artistKey(name));
const artistNames=()=>uniq(collection.flatMap(names));
const artistTracks=name=>collection.filter(t=>names(t).some(x=>artistKey(x)===artistKey(name)));
function sameName(a,b){return artistKey(a)===artistKey(b)}
function localRole(t,name){
 const list=Object.keys(roles).filter(k=>k!=='publisher'&&t.credits[k]?.some(n=>sameName(n,name)));
 if(t.artist.some(n=>sameName(n,name)))list.unshift(sameName(t.artist[0],name)?'lead':'guest');
 if(t.title.toLowerCase().includes(name.toLowerCase()+' remix')&&!list.includes('remixer'))list.push('bytitle');
 return list;
}
const roleNames={...roles,lead:'主艺人',guest:'共同署名',bytitle:'Remix（曲名）'};
function localArtistId(name,arr){
 const ids=new Set();
 for(const t of arr){
  if(t.artist.length!==1||!sameName(t.artist[0],name))continue;
  for(const [k,v] of t.m.tags)if(/^(?:TXXX:)?MUSICBRAINZ[ _]?ARTIST[ _]?ID$/i.test(k)&&/^[\da-f-]{36}$/i.test(v))ids.add(v.toLowerCase());
 }
 return ids.size===1?[...ids][0]:'';
}
function matchArtist(name,tracks,candidates,mbid,ambiguous){
 const exact=(a,b)=>!!cleanText(a)&&cleanText(a)===cleanText(b);
 const result=candidates.map(p=>{
  const identity=!!mbid&&mbid===p.mbid;
  const word=exact(p.name,name)||p.aliases?.some(n=>exact(n,name));
  const songMatches=new Set(),albumMatches=new Set(),collabs=new Set();
  for(const t of tracks){
   if(!t.artist.some(x=>sameName(x,name))&&!t.credits.albumArtist?.some(x=>sameName(x,name)))continue;
   if(p.discs?.some(x=>exact(x,t.album)))albumMatches.add(t.album);
   for(const w of p.works||[]){
    if(exact(w.title,t.title)){
     songMatches.add(t.title);
     if(exact(w.album,t.album))albumMatches.add(t.album);
     for(const other of w.others||[])if(!sameName(other,name)&&t.artist.some(x=>exact(x,other)))collabs.add(other);
    }
   }
  }
  const works=songMatches.size+albumMatches.size,reason=[identity?'文件中的艺人 ID':'',albumMatches.size?albumMatches.size+' 张专辑':'',songMatches.size?songMatches.size+' 首作品':'',collabs.size?'合作艺人一致':''].filter(Boolean).join(' · ');
  return {p,reason:reason||'待确认',score:identity?1000:(word?8:0)+albumMatches.size*12+songMatches.size*9+collabs.size*15,valid:identity||!mbid&&word&&(albumMatches.size>0||songMatches.size>1||collabs.size>0)&&(!ambiguous||works>=2||collabs.size>0)};
 }).sort((a,b)=>b.score-a.score);
 const best=result[0];
 return {items:result,auto:best?.valid&&(!result[1]||best.score-result[1].score>=6)?best:null};
}
function artistAvatar(name,t,profile=profileOf(name)){
 return profile?.url?`<img class="avatar photo" loading="lazy" alt="${esc(name)}" src="${esc(profile.url)}">`:`<div class="avatar" style="--person:${(t?.color||accentDefault).join(',')}">${esc(Array.from(name).slice(0,2).join('').toUpperCase())}</div>`;
}
function loadArtistRecord(k,row){
 const old=profiles.get(k);
 if(old?.url)setTimeout(()=>URL.revokeObjectURL(old.url),900);
 if(row)profiles.set(k,{...row,url:row.blob?URL.createObjectURL(row.blob):''});else profiles.delete(k);
 artistLoaded.add(k);
}
async function saveArtist(name,row){
 if(!dbHandle)throw Error('本地存储不可用');
 const k=artistKey(name);
 if(row){row={...row};delete row.url;delete row.photo;delete row.works}
 await storeDB('extra','person@'+k,row,row?'put':'delete');
 loadArtistRecord(k,row);refreshArtists();
}
async function loadProfiles(){
 const keys=artistNames().map(artistKey).filter(k=>!artistLoaded.has(k));
 for(let i=0;i<keys.length;i+=35){
  await Promise.all(keys.slice(i,i+35).map(async k=>{
   const row=await storeDB('extra','person@'+k).catch(()=>null);
   if(!artistLoaded.has(k))loadArtistRecord(k,row);
  }));
 }
 refreshArtists();scheduleArtists();
}
function refreshArtists(){
 if(view==='artists'||view==='artist')renderPage();
 if(by('artistProgress')&&artistProgress)by('artistProgress').textContent=artistProgress;
}
async function portraitBlob(blob){
 if(!blob||!blob.size||blob.size>16000000)throw Error('请选择 16 MB 以内的图片');
 const b=await createImageBitmap(blob);
 try{
  if(!b.width||!b.height||b.width*b.height>48e6)throw Error('图片过大');
  const n=Math.min(800,b.width,b.height),size=Math.min(b.width,b.height);
  const canvas=D.createElement('canvas');canvas.width=canvas.height=n;
  const c=canvas.getContext('2d');c.imageSmoothingQuality='high';
  c.drawImage(b,(b.width-size)/2,(b.height-size)*.32,size,size,0,0,n,n);
  return await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
 }finally{b.close()}
}
async function lookupPerson(name,q=name){
 const tracks=artistTracks(name),mbid=sameName(name,q)?localArtistId(name,tracks):'';
 const key=artistKey(q)+'|'+mbid;
 if(!artistJobs.has(key)){
  const job=(async()=>{
   const result=await N.artistLookup({name:q,mbid});
   for(const p of result.candidates){
    if(p.photo)try{p.blob=await portraitBlob(imageBlob(p.photo))}catch{}
    delete p.photo;
   }
   if(result.warnings?.length)log('音乐人资料 · '+result.warnings.join(' / '));
   return result;
  })().finally(()=>artistJobs.delete(key));
  artistJobs.set(key,job);
 }
 const result=await artistJobs.get(key);
 return {...matchArtist(name,tracks,result.candidates,mbid,result.ambiguous),error:result.error,warnings:result.warnings};
}
function scheduleArtists(force=false){
 const token=++artistToken;artistActive=false;
 if(!S.artistOnline||!N){artistProgress='';refreshArtists();return}
 const active=()=>S.artistOnline&&token===artistToken;
 const all=artistNames().filter(n=>{const p=profileOf(n);return !p?.manual&&(!p?.updated||force||Date.now()-p.updated>30*86400000)});
 if(!all.length){artistProgress='档案已是最新';refreshArtists();return}
 artistActive=true;
 (async()=>{
  let found=0,failed=0;
  for(let i=0;i<all.length;i++){
   if(!active())return;
   const name=all[i],prev=profileOf(name);
   if(prev?.manual)continue;
   artistProgress=`正在匹配 ${i+1} / ${all.length}`;
   if(by('artistProgress'))by('artistProgress').textContent=artistProgress;
   try{
    const result=await lookupPerson(name);
    if(!active())return;
    if(result.error)failed++;
    if(result.auto&&profileOf(name)===prev&&artistTracks(name).length){
     const p=result.auto.p;
     const prior=prev&&(prev.dz===p.dz&&p.dz||prev.mbid===p.mbid&&p.mbid)?prev:null;
     await saveArtist(name,{...prior,...p,updated:Date.now(),evidence:result.auto.reason,manual:false});found++;
     if(openPanel==='artistSettings')showPanel('artistSettings');
    }
   }catch(e){failed++;log('音乐人查询 · '+e.message)}
   await wait(600);
  }
  if(active()){
   artistActive=false;artistProgress=`本次更新 ${found} 位　·　${artistNames().filter(x=>!profileOf(x)).length} 位待确认`+(failed?'，其中 '+failed+' 位暂时无法查询':'');refreshArtists();
   notify(artistProgress);
  }
 })().catch(warn);
}
function artistControls(){
 return `<div class="row wrap">${N?textBtn('artistSettings','资料匹配','ScanFace'):''}</div>`;
}
function artistSummary(){
 const n=artistNames(),matched=n.filter(x=>profileOf(x)).length;
 return `<div class="lineitem"><strong>自动匹配艺人资料和照片</strong><button role="switch" class="switch ${S.artistOnline?'checked':''}" aria-label="自动匹配艺人资料" aria-checked="${!!S.artistOnline}" data-a="artistAuto"></button></div>
 <p class="hint">用艺人名和艺人 ID 查询 Deezer、MusicBrainz、Wikidata 和维基百科，在本机核对作品。已锁定的档案会保留。</p>
 <div class="row spread wrap"><span class="hint" id="artistProgress">${esc(artistProgress||'已保存 '+matched+' / '+n.length+' 位')}</span>${S.artistOnline?textBtn('artistReload','重新匹配','RefreshCw','subtle'):''}</div>
 <h3>待确认</h3>${n.filter(x=>!profileOf(x)).slice(0,artistPageSize).map(x=>`<button class="songbtn artistPending" data-a="artistDetails" data-id="${attr(x)}">${artistAvatar(x)}<strong>${esc(x)}</strong>${icon('ChevronRight',15)}</button>`).join('')||'<p class="hint">没有待确认的音乐人。</p>'}${n.length-matched>artistPageSize?textBtn('artistMore','显示更多','Plus','subtle'):''}`;
}
function editArtistInfo(name,p){
 const dlg=by('dialog');dlg.className='';
 dlg.innerHTML=`<form><h2>${esc(name)}</h2>
 <label class="fitfield">别名<input class="entry" id="artistAliases" maxlength="300" placeholder="用分号隔开，可用于搜索" value="${esc((p.aliases||[]).join('; '))}"></label>
 <label class="fitfield">简介<textarea id="artistBio" rows="5" maxlength="1500" placeholder="在此输入简介">${esc(p.note||'')}</textarea></label>
 <p class="hint">手动编辑后自动锁定。清空自填简介可恢复在线资料。</p>
 <div class="row"><button type="button" class="textbtn" data-a="cancel">取消</button><button class="textbtn primary" type="submit">保存</button></div></form>`;
 dlg.showModal();
 dlg.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const aliases=uniq(by('artistAliases').value.split(/[;；]/).map(v=>v.trim()).filter(Boolean)),note=by('artistBio').value.trim();
  try{await saveArtist(name,{...p,aliases,note,manual:true});dlg.close();showPanel('person',attr(name))}catch(e){warn(e)}
 };
}
function artistFacts(p){
 return [({Person:'个人',Group:'组合',Orchestra:'乐团',Choir:'合唱团'})[p.kind]||p.kind,p.area,p.description||'',p.since?(p.kind==='Group'?'成立于 ':'')+p.since+(p.until?' – '+p.until:''):''].filter(Boolean).join('　·　');
}
function artistDetailBody(name){
 const p=profileOf(name)||{},fact=artistFacts(p);
 artistInspector={name,results:[],urls:[],serial:0};
 return `<div class="personIntro">${artistAvatar(name,artistTracks(name)[0])}<div><h2>${esc(name)}</h2><p class="hint">${esc(fact||p.evidence||'本地音乐人')}</p></div></div>
 <div class="row wrap">${textBtn('artistPhoto','本地照片','ImagePlus')}${textBtn('artistNote','编辑资料','Pencil','subtle')}${profileOf(name)?textBtn('artistClear','重置档案','RotateCcw','subtle'):''}</div>
 ${p.manual?'<p class="hint">已锁定 · 跳过自动匹配</p>':''}
 ${p.note||p.bio?`<p class="personbio">${esc(p.note||p.bio)}</p>`:''}
 ${p.aliases?.length?detailsList({'别名':p.aliases.join(' · ')}):''}
 ${p.members?.length?detailsList({'成员 / 关联组合':p.members.join(' · ')}):''}
 ${p.evidence?detailsList({'匹配依据':p.evidence}):''}
 ${p.discs?.length?`<h3>部分发行作品</h3><p class="personbio">${esc(p.discs.slice(0,6).join('　/　'))}</p>`:''}
 ${N?`<div class="row wrap">${[['mb','MusicBrainz',p.mbid],['dz','Deezer',p.dz],['wd','Wikidata',p.wd],[p.language==='zh'?'zhwiki':'wiki','维基百科',p.wiki],['licence','CC BY-SA 4.0',p.wiki]].filter(x=>x[2]).map(([id,n])=>textBtn('artistSource',n,'ExternalLink','subtle',id)).join('')}</div>
 <h3>查找艺人</h3><div class="row"><input id="personQuery" maxlength="100" value="${esc(name)}" aria-label="艺人名称">${textBtn('personQuery','查找','Search','primary')}</div>
 <p class="hint">从 Deezer、MusicBrainz、Wikidata 和维基百科查找。选择结果后保存到本机。</p>
 <p id="personStatus" role="status" class="hint"></p><div id="personResults"></div>`:''}`;
}
function artistRelease(){
 if(!artistInspector)return;
 for(const url of artistInspector.urls)URL.revokeObjectURL(url);
 artistInspector=null;
}
async function findArtistClick(){
 const v=artistInspector,q=by('personQuery').value.trim();
 if(!q)return;
 const n=++v.serial;
 by('personStatus').textContent='正在查找…';
 by('personResults').replaceChildren();
 const r=await lookupPerson(v.name,q);
 if(v!==artistInspector||n!==v.serial)return;
 for(const url of v.urls)URL.revokeObjectURL(url);v.urls=[];
 v.results=r.items;
 by('personStatus').textContent=(r.error||(!r.items.length?'未找到艺人，可换一个名字。':r.auto?'找到与曲库相符的艺人。':'请核对同名艺人和发行作品。'))+(r.warnings?.length&&!r.error?' 部分来源暂时不可用。':'');
 by('personResults').innerHTML=r.items.map((x,i)=>{
  const p=x.p,pic=p.blob?URL.createObjectURL(p.blob):'';if(pic)v.urls.push(pic);
  return `<button class="personResult" data-a="pickPerson" data-id="${i}">${artistAvatar(p.name,null,{url:pic})}<span><strong>${esc(p.name)}</strong><small>${esc(artistFacts(p)||p.discs?.slice(0,2).join(' / ')||'音乐人')}</small><small>${esc(x.reason)}</small></span>${icon('Plus',17)}</button>`;
 }).join('');
}
function personHeader(name,songs,act){
 const p=profileOf(name)||{},all=artistTracks(name),rolesFound=new Map();
 for(const t of all)for(const k of localRole(t,name))rolesFound.set(k,(rolesFound.get(k)||0)+1);
 const partners=uniq(all.flatMap(t=>t.artist)).filter(x=>!sameName(name,x)).slice(0,7);
 const details=p.note||p.bio||artistFacts(p)||(p.discs?.length?'发行作品　'+p.discs.slice(0,3).join('　/　'):'');
 return `<div class="personHeader">${artistAvatar(name,all[0])}<div><p class="hint">${all.length} 首作品　·　${new Set(all.map(t=>t.album).filter(Boolean)).size} 张专辑</p><h1>${esc(name)}</h1>
 ${details?`<p class="miniBio">${esc(details)}</p>`:''}
 ${partners.length?`<div class="collab">合作　${clickArtist(partners)}</div>`:''}
 <div class="row wrap">${act}${textBtn('artistDetails','艺人档案','ContactRound','',attr(name))}</div></div></div>
 <div class="findtabs">${[['','全部'],...[...rolesFound].filter(([k])=>k!=='artist').map(([k,n])=>[k,roleNames[k]+' '+n])].map(([k,s])=>`<button data-a="pickRole" data-id="${k}" aria-pressed="${roleFilter===k}">${esc(s)}</button>`).join('')}</div>`;
}
async function artistAction(a,id){
 const v=artistInspector,name=v?.name,p=profileOf(name)||{};
 switch(a){
 case 'artistMore':artistPageSize+=75;showPanel('artistSettings');break;
 case 'artistSettings':artistPageSize=75;showPanel('artistSettings');break;
 case 'artistAuto':
  if(S.artistOnline){S.artistOnline=false;saveNow();scheduleArtists();showPanel('artistSettings');break}
  promptBox('为曲库中的音乐人匹配资料？',null,'开启',()=>{
   S.artistOnline=true;saveNow();scheduleArtists(true);showPanel('artistSettings');
  },'仅向 Deezer、MusicBrainz、Wikidata 和维基百科查询艺人名及可用的艺人 ID。歌曲、文件路径和本地照片留在本机。');break;
 case 'artistReload':if(!artistActive)scheduleArtists(true);else notify('正在匹配中');break;
 case 'artistDetails':showPanel('person',id);break;
 case 'personQuery':await findArtistClick();break;
 case 'artistSource':if(N)await N.artistOpen(id,({mb:p.mbid,dz:p.dz,wd:p.wd,wiki:p.wiki,zhwiki:p.wiki,licence:p.wiki})[id]);break;
 case 'pickPerson':{
  const r=v.results[+id];if(!r)return;
  await saveArtist(name,{...r.p,manual:true,evidence:r.reason,updated:Date.now()});
  if(v===artistInspector)showPanel('person',attr(name));break;
 }
 case 'artistNote':editArtistInfo(name,p);break;
 case 'artistPhoto':artistPicking=name;by('local-artist').click();break;
 case 'artistClear':promptBox('重置艺人档案？',null,'重置',()=>{
  saveArtist(name,null).then(()=>{showPanel('person',attr(name));scheduleArtists()}).catch(warn);
 },'移除本机保存的照片和简介，保留音乐文件中的署名。');break;
 case 'pickRole':roleFilter=id;renderPage();break;
 }
}
D.addEventListener('change',async e=>{
 if(e.target.id!=='local-artist')return;
 const file=e.target.files[0],name=artistPicking;e.target.value='';if(!file||!name)return;
 try{
  const blob=await portraitBlob(file);
  await saveArtist(name,{...profileOf(name),blob,manual:true});
  if(artistInspector?.name===name)showPanel('person',attr(name));
 }catch{notify('未能保存照片，请选择可用的图片。')}
});
