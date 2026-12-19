
const compactText=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const cleanText=s=>compactText(s).replace(/[^\p{L}\p{N}]+/gu,'');
const spellCache=new Map(),docs=new WeakMap();
function spelling(s){
 const raw=String(s||'');
 if(spellCache.has(raw))return spellCache.get(raw);
 const norm=compactText(raw),pieces=norm.match(/[\p{L}\p{N}]+/gu)||[];
 let full='',initials='';
 if(/\p{Script=Han}/u.test(raw)&&globalThis.pinyinPro){
  let a=pinyinPro.pinyin(raw,{toneType:'none',type:'array',nonZh:'consecutive'});
  full=cleanText(a.join(''));initials=cleanText(a.map(v=>/^[a-z]+$/i.test(v)?v[0]:v).join(''));
 }
 const doc={norm,parts:pieces,word:pieces.join(''),full,initials};
 if(spellCache.size>32000)spellCache.delete(spellCache.keys().next().value);
 spellCache.set(raw,doc);return doc;
}
function nearWord(a,b){
 if(a.length<4||a.length>54||Math.abs(a.length-b.length)>1)return false;
 if(a.length>b.length)return nearWord(b,a);
 let i=0;while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function scoreTerm(v,s,strict=false){
 const d=spelling(v);
 if(!s)return 0;
 if(d.word===s)return 80;
 if(d.parts.includes(s))return 66;
 if(d.word.startsWith(s))return 53;
 if(d.word.includes(s))return 44;
 if(d.full&&d.full.includes(s))return 38;
 if(d.initials&&d.initials.includes(s))return 34;
 if(!strict&&s.length>3&&d.parts.some(x=>nearWord(s,x)))return 17;
 return 0;
}
const queryFields={歌名:'title',艺人:'artist',歌手:'artist',专辑:'album',格式:'format',年份:'year',作曲:'composer',制作人:'producer',风格:'genre',歌单:'list',artist:'artist',album:'album',title:'title',format:'format',year:'year',genre:'genre',list:'list',bits:'bits',bpm:'bpm',...Object.fromEntries(Object.entries(roles).flatMap(([k,v])=>[[k.toLowerCase(),k],[v,k]]))};
function parseQuery(q){
 const tokens=[];
 for(const x of String(q).slice(0,350).matchAll(/(?:([\p{L}]+)[:：])?(?:"([^"]*)"|“([^”]*)”|(\S+))/gu)){
  const k=x[1]?.toLowerCase(),field=Object.hasOwn(queryFields,k)?queryFields[k]:'';
  const value=cleanText(x[2]||x[3]||x[4]);
  if(value)tokens.push({field,value});
 }
 return tokens.slice(0,16);
}
function songDoc(t){
 let d=docs.get(t);
 if(d&&d.credits===t.credits&&d.title[0]===t.title&&d.album[0]===t.album)return d;
 d={...t.credits,credits:t.credits,title:[t.title],artist:names(t),album:[t.album],format:[t.m.format,t.m.codec],year:[t.year],genre:[t.genre],bpm:[t.bpm],bits:[t.m.bits],extra:[t.name]};
 docs.set(t,d);return d;
}
function songScore(t,tokens){
 const d=songDoc(t);let n=0;
 for(const {field,value} of tokens){
  let best=0;
  for(const k of field?[field]:['title','artist','album','format','year','genre','extra']){
   let vals=k==='list'?S.lists.filter(l=>l.ids.includes(t.id)).map(l=>l.name):d[k]||[];
   if(k==='artist')vals=vals.concat(d.artist.flatMap(s=>profileOf(s)?.aliases||[]));
   if(k==='remixer')vals=vals.concat(d.artist.filter(n=>t.title.toLowerCase().includes(n.toLowerCase()+' remix')));
   if(k==='extra')vals=vals.concat((S.marks[t.id]||[]).map(x=>x.name));
   for(const x of vals){
    if(['year','bits','bpm'].includes(k)&&cleanText(x)!==value)continue;
    let sc=scoreTerm(x,value,['year','format','bits','bpm'].includes(k));
    if(sc>0)best=Math.max(best,sc+(k==='title'?14:k==='artist'?9:k==='album'?6:0));
   }
  }
  if(!best)return -1;
  n+=best;
 }
 return n;
}
function searchMatch(t,q){return songScore(t,parseQuery(q))>=0}
function rankSongs(q){
 const tokens=parseQuery(q);if(!tokens.length)return collection.slice();
 return collection.map(t=>[t,songScore(t,tokens)]).filter(x=>x[1]>=0).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
}
let findType='all',findIndex=-1,snippet=null;
function rememberFind(){
 const q=keyword.trim();if(!q||view!=='search')return;
 S.findHistory=[q,...S.findHistory.filter(s=>s!==q)].slice(0,12);save();
}
function findPage(){
 return `<div class="bigsearch">${icon('Search',23)}<input id="find" placeholder="歌曲、专辑、音乐人或歌单" value="${esc(keyword)}" autocomplete="off" maxlength="350" aria-label="搜索音乐和歌单">${btn('resetFind','X','清空')}</div><div id="findResults">${findResults()}</div>`;
}
function findResults(){
 findIndex=-1;
 const q=keyword.trim(),tokens=parseQuery(q);
 if(!q){
  const chips=(arr,action)=>arr.map(n=>textBtn(action,n,'','',attr(n))).join('');
  return `${S.findHistory.length?`<div class="row spread"><h3>最近搜索</h3>${textBtn('clearFind','清空','','subtle')}</div><div class="findchips">${chips(S.findHistory,'findAgain')}</div>`:''}
   <h3>按条件查找</h3><div class="findchips">${chips(['artist:','album:','format:FLAC','year:','remixer:','composer:','bits:24'],'findAgain')}</div>
   <p class="hint findtip">按空格组合条件，如 <code>artist:"Daft Punk" format:FLAC</code>。可输入拼音或首字母。</p>
   <h3>最近播放</h3>${valid(S.recent).slice(0,6).map((id,i)=>findRow(get(id),i)).join('')||'<p class="hint">还没有播放记录</p>'}`;
 }
 const songs=rankSongs(q),matches=(v,keys)=>tokens.length&&tokens.every(x=>(!x.field||keys.includes(x.field))&&v.some(k=>scoreTerm(k,x.value)));
 const people=new Map(),albums=new Map();
 for(const t of songs){
  for(const n of names(t))if(matches([n,...(profileOf(n)?.aliases||[])],['artist']))people.set(n,t);
  if(t.album&&matches([t.album,...t.artist,...t.credits.albumArtist],['album','artist'])&&tokens.some(x=>x.field!=='artist'&&scoreTerm(t.album,x.value)))albums.set(albumKey(t),t);
 }
 const lists=S.lists.filter(p=>matches([p.name],['list']));
 const all=findType==='all',cats=[['all','全部',0],['song','歌曲',songs.length],['artist','音乐人',people.size],['album','专辑',albums.size],['list','歌单',lists.length]];
 const tabs=`<div class="findtabs">${cats.map(([key,label,n])=>`<button data-a="findType" data-id="${key}" aria-pressed="${findType===key}">${label}${key==='all'?'':`<small>${n}</small>`}</button>`).join('')}</div>`;
 const card=(a,id,pic,name,desc)=>`<button class="songbtn findcard" data-hit data-a="${a}" data-id="${esc(id)}">${pic}<span class="tiny"><strong>${esc(name)}</strong><span>${esc(desc)}</span></span></button>`;
 let sections=[];
 for(const [key,title,n] of cats.slice(1)){
  if(!n||!all&&findType!==key)continue;
  const limit=all?(key==='song'?6:4):moreCount;
  let items=key==='song'?songs.slice(0,limit).map(findRow).join(''):key==='artist'?[...people].slice(0,limit).map(([name,t])=>card('artist',attr(name),artistAvatar(name,t),name,'音乐人')).join(''):key==='album'?[...albums.values()].slice(0,limit).map(t=>card('album',t.id,art(t),t.album,label(t))).join(''):lists.slice(0,limit).map(p=>card('findList',p.id,art(get(p.ids[0])),p.name,p.ids.length+' 首')).join('');
  let block=`<div class="findheading"><strong>${title}</strong>${n>limit?(all?textBtn('findType','全部 '+n+' 项','ChevronRight','subtle',key):textBtn('moreRows','更多','Plus','subtle')):''}</div><div class="${key==='song'?'':'findcards'}">${items}</div>`;
  if(key==='artist'&&people.size<3&&all)sections.unshift(block);else sections.push(block);
 }
 return tabs+(sections.join('')||empty('没有找到匹配结果','Search',textBtn('resetFind','重新搜索','Undo2','subtle')));
}
function findRow(t,i){
 return `<div class="hitrow" data-song="${t.id}"><button data-hit class="songbtn" data-a="findPlay" data-id="${t.id}">${art(t)}${miniTitle(t)}</button><span class="format">${esc(t.m.format)}</span><span class="dur">${timeOf(t)}</span>${btn('snippet',snippet?.id===t.id?'Square':'Headphones','试听 12 秒','',t.id,17)}${btn('more','Ellipsis','更多操作','',t.id)}</div>`;
}
function findRefresh(){
 if(!by('findResults'))return;
 by('findResults').innerHTML=findResults();by('page').scrollTop=0;
}
function openSearch(q=''){
 if(mini)return;
 stopSnippet();closePanel();findType='all';keyword=q;moreCount=120;
 if(view!=='search')navigate('search');else{by('find').value=q;findRefresh()}
 by('find')?.focus();
}
function stopSnippet(){
 const r=snippet;if(!r)return;snippet=null;applySound();reportPlayback();
 if(r.source){try{r.source.stop();r.source.disconnect()}catch{}}
 for(const b of $$('[data-a="snippet"]')){b.classList.remove('on');b.innerHTML=icon('Headphones',17)}
}
async function listenSnippet(t){
 const same=snippet?.id===t.id;stopSnippet();if(same)return;
 pause();stopSet();createContext();
 const r=snippet={id:t.id};applySound();reportPlayback();
 try{
  const el=$('[data-a="snippet"][data-id="'+t.id+'"]');
  if(el){el.classList.add('on');el.innerHTML=icon('Square',16)}
  await ctx.resume();await outputReady;let buf=await mixDecode(t);if(snippet!==r)return;
  const s=clip(beatInfo(t).points[0]??buf.duration*.27,0,Math.max(0,buf.duration-12)),length=Math.min(12,buf.duration-s);
  const g=ctx.createGain(),n=ctx.currentTime;
  const src=r.source=ctx.createBufferSource();src.buffer=buf;src.connect(g).connect(graph.input);
  g.gain.setValueAtTime(0,n);g.gain.linearRampToValueAtTime(.84,n+.09);g.gain.setValueAtTime(.84,n+length-.16);g.gain.linearRampToValueAtTime(0,n+length);
  src.onended=()=>{g.disconnect();if(snippet===r)stopSnippet()};src.start(n,s,length);
 }catch(e){if(snippet===r){stopSnippet();log('试听 · '+e.message);notify(/^[\u4e00-\u9fff]/.test(e.message)?e.message:'这首歌暂时无法试听，请尝试直接播放。')}}
}
function searchAction(a,id,t){
 switch(a){
 case 'openFind':openSearch(keyword);by('find')?.select();break;
 case 'findPlay':rememberFind();if(!keyword.trim())select(id,true);else playGroup(rankSongs(keyword).map(t=>t.id),id);break;
 case 'findList':rememberFind();navigate('list',id);break;
 case 'snippet':rememberFind();listenSnippet(t);break;
 case 'clearFind':S.findHistory=[];save();findRefresh();break;
 case 'findAgain':openSearch(decodeURIComponent(id));break;
 case 'resetFind':openSearch('');break;
 case 'findType':findType=id;moreCount=120;findRefresh();by('find')?.focus();break;
 default:return false;
 }
 return true;
}
function findKeys(e){
 if(!['find','pickMixSong'].includes(e.target.id)||e.isComposing)return false;
 const main=e.target.id!=='pickMixSong',options=$$(main?'#findResults [data-hit]':'#pickResults button');
 if(!main&&e.key==='Escape')return false;
 if(['ArrowUp','ArrowDown'].includes(e.key)&&options.length){
  e.preventDefault();const old=options.findIndex(b=>b.classList.contains('hot'));
  const i=(old+(e.key==='ArrowDown'?1:old<0?0:-1)+options.length)%options.length;
  for(const b of options)b.classList.remove('hot');
  options[i].classList.add('hot');options[i].scrollIntoView({block:'nearest'});return true;
 }
 if(e.key==='Enter'&&options.length){
  e.preventDefault();const hit=options.find(x=>x.classList.contains('hot'))||options[0];
  if(e.shiftKey&&main){const song=hit.dataset.a==='findPlay'?hit:options.find(b=>b.dataset.a==='findPlay');if(song){rememberFind();listenSnippet(get(song.dataset.id))}}else hit.click();
  return true;
 }
 return false;
}
