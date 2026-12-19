
let coverVisit=null,cropper=null,pickFor='',shelfLimit=50;
function releaseVisit(){
 if(coverVisit)clearTimeout(coverVisit.timer);
 if(coverVisit)for(const url of coverVisit.urls)URL.revokeObjectURL(url);
 coverVisit=null;
}
function artworkShelf(){
 const pending=collection.filter(needsArt),missing=pending.filter(t=>!t.picture).length;
 const changed=collection.filter(t=>t.record?.image||t.picture&&t.picture!==t.embedded);
 const list=(arr,issue)=>arr.slice(0,shelfLimit).map(t=>`<button data-a="cover" data-id="${esc(t.id)}" class="coveritem">${art(t)}<span class="tiny"><strong>${esc(t.title)}</strong><span>${esc(label(t))}</span></span><span class="artstate">${esc(issue?(t.artStatus||concern(t.picture)):t.record?.manual?'自选':t.record?.image?'已匹配':t.picture.source)}</span>${icon('ChevronRight',15)}</button>`).join('');
 return `<div class="artsummary"><div><strong>${missing}</strong>缺少封面</div><div><strong>${pending.length-missing}</strong>建议检查</div><div><strong>${changed.length}</strong>已更新</div></div>
 <div class="lineitem"><span>封面最短边</span>${choiceButton('artmin')}</div>
 <p class="hint">先检查文件夹和同专辑封面，同时检查图片尺寸、清晰度和比例。自选图片与锁定的原图会一直保留。</p>
 ${N?`<div class="lineitem"><strong>联网自动查找</strong><button role="switch" aria-label="联网自动查找" aria-checked="${!!S.coverOnline}" class="switch ${S.coverOnline?'checked':''}" data-a="autoArt"></button></div>
 <p class="hint">按专辑名与首位艺人查询 MusicBrainz，从 Cover Art Archive 获取图片。只有发行信息一致、相似度至少 90 分且更清晰时自动替换。缺图时仅凭精确的发行 ID 自动补齐。</p>
 ${S.coverOnline?`<div class="lineitem"><strong>备用来源 · Deezer</strong><button role="switch" aria-label="备用来源 Deezer" aria-checked="${!!S.coverBackup}" class="switch ${S.coverBackup?'checked':''}" data-a="backupArt"></button></div>
 <p class="hint">主服务繁忙或没有图片时，用专辑名和主要艺人查询 Deezer。匹配标准相同。</p>
 <div class="artprogress" role="status"><span>${esc(coverProgress||(coverActive?'正在准备查找…':'等待检查'))}</span>${coverActive?textBtn('stopArt','停止本次','Square','subtle'):textBtn('rescanArt','重新查找','RefreshCw','subtle')}</div>`:''}`:'<p class="hint">单文件版全程离线。可以自选图片，联网查找请使用桌面版。</p>'}
 ${pending.length?`<h3>待处理　${pending.length}</h3>${list(pending,true)}`:'<p class="hint">没有需要处理的封面。</p>'}
 ${changed.length?`<h3>已更新　${changed.length}</h3>${list(changed,false)}`:''}
 ${Math.max(pending.length,changed.length)>shelfLimit?textBtn('artMore','显示更多','ChevronDown','subtle'):''}`;
}
function artPanel(t){
 if(!t)return empty('当前没有可编辑的曲目');
 const terms=coverTerms(t);
 coverVisit={id:t.id,urls:[],results:[],seq:0};
 const source=t.record?.pin?'已锁定原图':t.record?.manual?'手动选择':t.picture?.source||'暂无图片';
 const reason=concern(t.picture);
 const issue=t.broken&&!t.picture?'内嵌图片无法读取':reason;
 return `<div class="arthead"><button class="viewart" data-a="${t.art?'expand':'pickArt'}" data-id="${t.id}" title="${t.art?'查看完整封面':'选择本地图片'}">${art(t)}</button><div><strong>${esc(t.title)}</strong><p>${esc(label(t))}</p><small>${t.picture?esc(artSize(t.picture))+' px　·　'+esc(source):t.record?.pin?'保留无封面状态':''}</small>
 ${issue&&!t.protectedArt?`<div class="artalert">${esc(issue)}</div>`:''}${t.record?.score!=null?`<div class="artalert">图像匹配 ${t.record.score} 分</div>`:''}</div></div>
 <div class="row wrap">${textBtn('pickArt','选择本地图片','ImagePlus','',t.id)}
 ${t.picture?btn('saveCover','Download','保存当前封面','',t.id):''}
 ${t.record?.pin?textBtn('artReset','恢复自动','RotateCcw','subtle',t.id):(t.record||t.picture!==t.embedded)?textBtn('artOrigin','恢复原图','RotateCcw','subtle',t.id):''}</div>
 <p class="hint">也可以拖入 JPG、PNG 或 WebP。可裁切后用于本曲或整张专辑。只保存在本机，不改原文件。</p>
 ${N?`<h3>联网查找</h3><div class="lookup"><label>专辑<input id="art-album" autocomplete="off" maxlength="140" value="${esc(terms.album)}" placeholder="专辑名称"></label><label>艺人<input id="art-artist" autocomplete="off" maxlength="140" value="${esc(terms.artist)}" placeholder="主要艺人"></label></div>
 <div class="row wrap">${textBtn('lookupArt','搜索封面','Search','primary',t.id)}${textBtn('lookupBackup','用 Deezer 搜索','Search','subtle',t.id)}</div>
 <p class="hint">默认用 MusicBrainz 和 Cover Art Archive 查找，仅发送以上文字和可用的发行 ID。单次使用 Deezer 仅发送以上文字。选中并保存后生效。</p>`:''}
 <div id="art-feedback" role="status" class="art-feedback">${esc(t.review||'')}</div>
 <div id="art-results" class="art-results"></div>
 <div class="row artfooter">${textBtn('covers','管理全部封面','Images','subtle')}</div>`;
}
function displayPicks(t,picks,message){
 const v=coverVisit;
 if(!v||v.id!==t.id||!by('art-results'))return;
 for(const url of v.urls)URL.revokeObjectURL(url);
 v.urls=[];v.results=picks;
 by('art-feedback').textContent=message||'';
 by('art-results').innerHTML=picks.map(({image:a,score,exact,better},i)=>{
  const url=URL.createObjectURL(a.blob);v.urls.push(url);
  const title=a.title||a.source;
  let mark=score==null?'待确认':`${score} 分`;
  let hint=a.title&&!exact?'发行信息不同':side(a)<=side(t.local)?'尺寸未提升':a.source;
  return `<button type="button" class="artpick" data-a="previewArt" data-id="${t.id}" data-key="${i}" title="${esc([title,a.artist,a.year,hint].filter(Boolean).join(' · '))}"><img class="cover" src="${url}" alt="${esc(title)}"><span class="artbadge ${score>=90&&better&&exact?'good':''}">${mark}</span><strong>${esc(title)}</strong><span>${esc([a.artist,a.year].filter(Boolean).join(' · '))}</span><small title="${esc(hint)}">${esc(artSize(a))}　${esc(a.source==='Deezer'?'Deezer':hint)}</small></button>`;
 }).join('');
}
function localChoices(t){
 const list=[];
 if(t.related)list.push({image:t.related,score:compareArt(t.local,t.related),exact:false});
 if(t.embedded&&t.picture!==t.embedded)list.push({image:t.embedded,score:null,exact:false});
 return list;
}
function startArtPanel(t){
 if(!t)return;
 const v=coverVisit,job=coverCache.get(lookupKey(t.lastLookup||coverTerms(t)));
 displayPicks(t,localChoices(t),t.review);
 if(job&&Date.now()-job.at<900000&&t.review)job.job.then(result=>{
  if(coverVisit!==v||v.seq||!result.images.length)return;
  displayPicks(t,[...rankCovers(t,result.images).picks,...localChoices(t)],t.review);
 }).catch(warn);
 if(!N)return;
 for(const id of ['art-artist','art-album'])by(id).oninput=()=>{
  v.seq++;clearTimeout(v.timer);
  for(const b of $$('#panel [data-a="lookupArt"], #panel [data-a="lookupBackup"]'))b.disabled=false;
  displayPicks(t,localChoices(t),'');
 };
}
function refreshOpenArt(t,result,rank){
 if(coverVisit?.id!==t.id||coverVisit.seq||by('dialog').open)return;
 if(t.record?.image&&!needsArt(t)){showPanel('cover',t.id);return}
 displayPicks(t,[...rank.picks,...localChoices(t)],t.review);
}
async function searchArtwork(t,backup=false){
 const v=coverVisit;
 if(!t||v?.id!==t.id)return;
 clearTimeout(v.timer);
 const seq=++v.seq;
 const initial=coverTerms(t),terms={album:by('art-album').value.trim(),artist:by('art-artist').value.trim()};
 terms.releaseId=!backup&&initial.album===terms.album&&initial.artist===terms.artist?initial.releaseId:'';
 if(!terms.releaseId&&(!terms.album||!terms.artist)){by('art-feedback').textContent='请填写专辑和艺人名称。';return}
 const trigger=$('[data-a="lookupArt"]'),other=$('[data-a="lookupBackup"]');
 const currentSearch=()=>coverVisit===v&&v.seq===seq&&get(t.id)===t;
 async function attempt(n){
  if(!currentSearch())return;
  trigger.disabled=!backup;other.disabled=backup;
  by('art-feedback').textContent=n?'正在重新查找封面…':'正在查找封面并比对原图…';
  const result=await fetchArt(backup?backupTerms(terms):terms);
  if(!currentSearch())return;
  trigger.disabled=other.disabled=false;
  const rank=rankCovers(t,result.images);
  let message=artMessage(t,result,rank);
  if(result.retryAt&&n<2){
   const ms=Math.max(500,result.retryAt-Date.now()+100);
   message=result.images.length?message+' 将在 '+retryTime(result.retryAt)+' 重试其余图片。':(result.error||result.reason||'下载未完成')+'，将在 '+retryTime(result.retryAt)+' 自动重试。也可换来源或选择本地图片。';
   v.timer=setTimeout(()=>attempt(n+1).catch(warn),Math.min(ms,2147483000));
  }
  displayPicks(t,[...rank.picks,...localChoices(t)],message);
 }
 await attempt(0);
}

function paintCrop(){
 const c=cropper,el=by('crop-image');if(!c||!el)return;
 let box=side(c.image)/c.zoom;
 c.x=clip(c.x,box/2,c.image.w-box/2);c.y=clip(c.y,box/2,c.image.h-box/2);c.box=box;
 const p=el.getContext('2d');p.clearRect(0,0,el.width,el.height);p.imageSmoothingQuality='high';
 p.drawImage(c.bitmap,c.x-box/2,c.y-box/2,box,box,0,0,el.width,el.height);
 by('crop-dim').textContent=Math.min(2000,Math.round(box))+' px';
}
async function cropArt(t,image,score){
 if(!image||!t||get(t.id)!==t)return;
 const dlg=by('dialog');if(dlg.open)return;
 const bitmap=await createImageBitmap(image.blob);
 if(dlg.open||get(t.id)!==t){bitmap.close();return}
 const count=familyTracks(t).length;
 cropper={t,image,score,bitmap,x:image.w/2,y:image.h/2,zoom:1};
 dlg.className='crop-dialog';
 dlg.innerHTML=`<div class="crophead"><h2>设置封面</h2>${btn('cancel','X','取消')}</div><p class="hint">${esc(t.title)}　·　${esc(artSize(image))}</p>
 <canvas width="620" height="620" id="crop-image" tabindex="0" aria-label="拖动或按方向键调整裁切区域"></canvas>
 <div class="cropzoom">${icon('ZoomIn',17)}<input type="range" id="crop-zoom" min="1" max="4" step=".01" value="1" aria-label="封面缩放"><code id="crop-dim"></code>${btn('cropCenter','RotateCcw','重新居中')}</div>
 <div class="crop-actions">${count>1?textBtn('applyAlbumArt','整张专辑 · '+count+' 首','Disc3','subtle',t.id):''}${textBtn('applyTrackArt','用于本曲','Check','primary',t.id)}</div>`;
 dlg.showModal();paintCrop();
 const el=by('crop-image'),zoom=by('crop-zoom');
 zoom.oninput=()=>{cropper.zoom=+zoom.value;fill(zoom);paintCrop()};fill(zoom);
 let drag=null;
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx:cropper.x,cy:cropper.y}};
 el.onpointermove=e=>{if(!drag)return;const unit=cropper.box/el.clientWidth;cropper.x=drag.cx-(e.clientX-drag.x)*unit;cropper.y=drag.cy-(e.clientY-drag.y)*unit;paintCrop()};
 el.onlostpointercapture=()=>drag=null;
 el.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();const step=cropper.box*.025;cropper.x+=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0;cropper.y+=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;paintCrop()};
}
async function saveCrop(album){
 const c=cropper;if(!c||c.saving)return;
 const t=c.t;let image=c.image;
 if(get(t.id)!==t)return;
 c.saving=true;
 try{
  if(c.zoom!==1||image.w!==image.h||image.w>2000){
   const canvas=D.createElement('canvas');canvas.width=canvas.height=Math.max(1,Math.min(2000,Math.round(c.box)));
   const p=canvas.getContext('2d');p.imageSmoothingQuality='high';p.fillStyle='#18191b';p.fillRect(0,0,canvas.width,canvas.height);
   p.drawImage(c.bitmap,c.x-c.box/2,c.y-c.box/2,c.box,c.box,0,0,canvas.width,canvas.height);
   const data=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95));
   if(!data)throw Error('图片处理失败');
   image=await readArt(data,image.source);
  }
  if(cropper!==c||!by('dialog').open)return;
  const tracks=album?familyTracks(t):[t];
  if(!await applyArt(tracks,image,'manual',c.score))return;
  if(cropper===c){by('dialog').close();showPanel('cover',t.id)}
  notify(`已为 ${tracks.length} 首歌更新封面`);
 }finally{c.saving=false}
}
by('dialog').addEventListener('close',()=>{if(cropper){cropper.bitmap.close();cropper=null}});
async function chooseLocalArt(t,file){
 if(!file||!t)return;
 const v=coverVisit;
 try{
  const a=await readArt(file,'本地图片');if(v!==coverVisit)return;
  await cropArt(t,a);
 }catch(e){warn(Error(e.name==='InvalidStateError'?'无法解码这张图片，请换一张重试':e.message))}
}
by('local-art').addEventListener('change',e=>{
 let file=e.target.files[0];e.target.value='';chooseLocalArt(get(pickFor),file);
});
function handleArtAction(a,t,key){
 switch(a){
 case 'covers':shelfLimit=50;showPanel('covers');break;
 case 'artMore':shelfLimit+=50;showPanel('covers');break;
 case 'cover':if(t)showPanel('cover',t.id);break;
 case 'pickArt':if(t){pickFor=t.id;by('local-art').click()}break;
 case 'previewArt':{
  const pick=coverVisit?.results[+key];if(pick)cropArt(t,pick.image,pick.score).catch(warn);break;
 }
 case 'lookupArt':case 'lookupBackup':searchArtwork(t,a==='lookupBackup').catch(warn);break;
 case 'cropCenter':if(cropper){cropper.x=cropper.image.w/2;cropper.y=cropper.image.h/2;by('crop-zoom').value=1;by('crop-zoom').oninput()}break;
 case 'applyAlbumArt':case 'applyTrackArt':saveCrop(a==='applyAlbumArt').catch(warn);break;
 case 'artOrigin':case 'artReset':
  applyArt([t],null,a==='artOrigin'?'original':'reset').then(()=>{showPanel('cover',t.id);notify(a==='artOrigin'?'已恢复并锁定文件原图':'已恢复自动匹配');scheduleCovers()}).catch(warn);break;
 case 'stopArt':stopCoverScan();break;
 case 'rescanArt':scheduleCovers(true);updateShelf();break;
 case 'backupArt':
  if(S.coverBackup){S.coverBackup=false;saveNow();scheduleCovers();showPanel('covers');break}
  promptBox('启用 Deezer 作为备用来源？',null,'启用',()=>{
   S.coverBackup=true;saveNow();scheduleCovers(true);showPanel('covers');
  },'仅在主服务暂时不可用或没有图片时，把待处理的专辑名和主要艺人发送到 Deezer。音频、原图、发行 ID 和路径不会发给它。');break;
 case 'autoArt':
  if(S.coverOnline){S.coverOnline=false;S.coverBackup=false;saveNow();scheduleCovers();showPanel('covers');notify('自动查找已关闭');break}
  promptBox('为低清和缺图曲目联网查找？',null,'开启',()=>{
   S.coverOnline=true;saveNow();scheduleCovers(true);showPanel('covers');
  },'仅将待处理曲目的专辑名、主要艺人和可用的发行 ID 发送至 MusicBrainz 和封面档案服务。音频、原图和文件路径留在本机。匹配不足的图片会等待你确认。');break;
 default:return false;
 }
 return true;
}
D.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&['art-album','art-artist'].includes(e.target.id)&&!by('dialog').open){
  e.preventDefault();$('[data-a="lookupArt"]')?.click();
 }
});
