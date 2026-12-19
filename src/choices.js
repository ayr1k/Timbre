
// All selectors share one anchored popup, including the two version slots.
const choicePopup=by('choice-pop'),choiceList=by('choice-list'),choiceQuery=by('choice-search');
const sortNames={title:'标题',artist:'艺人',album:'专辑',duration:'时长',date:'修改时间',count:'播放次数',format:'格式'};
const choiceLabels={closeBehavior:'关闭窗口时',artmin:'清晰度参考短边',sort:'曲库排序',preset:'均衡器预设',fft:'FFT 窗长',mode:'监听声道',channel:'声道模式',device:'输出设备',trackA:'版本 A 选曲',trackB:'版本 B 选曲'};
let choice=null,outputs=[['','系统默认输出']];
function modelFor(id){
 if(id==='trackA'||id==='trackB'){
  let slot=id==='trackA'?'a':'b';
  return {slot,value:ref[slot],track:get(ref[slot]),rows:collection};
 }
 let rows,value;
 if(id==='closeBehavior'){rows=closeChoices;value=closeBehavior}
 if(id==='artmin'){rows=[300,480,800,1200].map(n=>[String(n),n+' px']);value=String(artMin())}
 if(id==='sort'){rows=Object.entries(sortNames);value=S.sort}
 if(id==='channel'||id==='mode'){rows=Object.entries(channels);value=S.mode}
 if(id==='fft'){rows=[1024,2048,4096,8192,16384].map(n=>[String(n),String(n)]);value=String(S.fft)}
 if(id==='device'){rows=outputs;value=ctx?.sinkId||''}
 if(id==='preset'){
  let all=builtins.concat(S.presets);
  const matches=p=>p&&S.eq.every((n,i)=>p[i+1]===n);
  value=String(matches(all[S.preset])?S.preset:all.findIndex(matches));
  rows=all.map(([name],n)=>[String(n),name]);
 }
 return {rows,value,name:rows.find(r=>r[0]===value)?.[1]??(id==='preset'?'自定义':'系统默认输出')};
}
function trackChoice(t){
 if(!t)return `${icon('Music2',18)}<span class="picklabel">选择曲目</span>`;
 return `${art(t)}<span class="picktrack"><strong>${esc(t.title)}</strong><span>${esc(t.artist.join(', ')||'未知艺人')}</span></span>`;
}
const choiceText=t=>t?t.title+' · '+label(t):'选择曲目';
function choiceButton(id){
 let m=modelFor(id),value=m.slot?choiceText(m.track):m.name;
 return `<button type="button" id="${id}" class="choice${m.slot?' track-choice':''}" aria-haspopup="listbox" aria-controls="choice-list" aria-expanded="false" aria-label="${esc(choiceLabels[id]+'，'+value)}" title="${esc(value)}">${m.slot?trackChoice(m.track):`<span class="picklabel">${esc(value)}</span>`}${icon('ChevronDown',16,'pick-arrow')}</button>`;
}
function syncChoice(id){
 const el=by(id);if(!el)return;
 const m=modelFor(id);el.querySelector('.picklabel').textContent=m.name;
 el.title=m.name;el.setAttribute('aria-label',choiceLabels[id]+'，'+m.name);
 if(choice?.el===el){Object.assign(choice,m);fillChoices()}
}
function closeChoice(restore=false){
 if(!choice)return;
 const el=choice.el;choice=null;
 el.setAttribute('aria-expanded','false');
 choicePopup.hidden=true;choiceList.replaceChildren();choiceQuery.value='';
 for(const node of [choiceQuery,choiceList])node.removeAttribute('aria-activedescendant');
 if(restore&&el.isConnected)el.focus({preventScroll:true});
}
function floatingBounds(anchor){
 const section=anchor.closest('#panel,#page');
 let left=0,right=innerWidth,top=0,bottom=innerHeight;
 if(section){
  const r=section.getBoundingClientRect();
  left=Math.max(left,r.left);right=Math.min(right,r.left+section.clientWidth);
  top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom);
  if(section.id==='panel')top=Math.max(top,section.querySelector('.paneltop')?.getBoundingClientRect().bottom||0);
 }
 return {left:left+8,top:top+6,right:right-8,bottom:bottom-7};
}
function placeChoice(){
 if(!choice)return;
 const {el,slot}=choice;
 if(!el.isConnected||!el.getClientRects().length)return closeChoice();
 const r=el.getBoundingClientRect(),b=floatingBounds(el),s=choicePopup.style;
 if(r.bottom<=b.top||r.top>=b.bottom)return closeChoice();
 const width=Math.min(b.right-b.left,Math.max(r.width,slot?0:el.id==='device'?220:154));
 s.width=width+'px';s.left=clip(r.left,b.left,b.right-width)+'px';
 const below=b.bottom-r.bottom-5,above=r.top-b.top-5;
 const need=Math.min(slot?402:330,choiceList.scrollHeight+(choiceQuery.hidden?0:choiceQuery.parentElement.offsetHeight)+12);
 // Keep an open menu on its original side as search results change.
 if(!choice.side)choice.side=below>=need||below>=above?'below':'above';
 if(Math.max(below,above)<90){
  s.maxHeight=Math.max(40,b.bottom-b.top)+'px';s.top=b.top+'px';return;
 }
 if(below<90)choice.side='above';else if(above<90)choice.side='below';
 const up=choice.side==='above';
 s.maxHeight=Math.floor(Math.min(slot?402:330,up?above:below))+'px';
 s.top=(up?r.top-5-choicePopup.offsetHeight:r.bottom+5)+'px';
 choicePopup.dataset.side=choice.side;
}
function revealChoice(){
 if(!choice)return;
 const el=by('choice-row-'+choice.index);if(!el)return;
 const r=el.getBoundingClientRect(),b=choiceList.getBoundingClientRect();
 if(r.top<b.top)choiceList.scrollTop+=r.top-b.top;
 else if(r.bottom>b.bottom)choiceList.scrollTop+=r.bottom-b.bottom;
}
function activateChoice(index,scroll=true){
 if(!choice||!choice.filtered.length)return;
 const c=choice;
 c.index=clip(index,0,c.filtered.length-1);
 if(c.index>=c.shown)addChoiceRows(c.index+36);
 choiceList.querySelector('.pointed')?.classList.remove('pointed');
 const row=by('choice-row-'+c.index);
 if(!row)return;
 row.classList.add('pointed');c.focus.setAttribute('aria-activedescendant',row.id);
 if(scroll)revealChoice();
}
function addChoiceRows(until){
 const c=choice,end=Math.min(until,c.filtered.length);
 let html='';
 for(let i=c.shown;i<end;i++){
  let row=c.filtered[i],key=c.slot?row.id:row[0],name=c.slot?choiceText(row):row[1];
  const selected=key===c.value;
  const opposite=c.slot&&key===ref[c.slot==='a'?'b':'a']&&!selected;
  let tip=opposite?name+' · 选择后交换 A 和 B':name;
  const tail=selected?icon('Check',16,'pick-check'):opposite?`<span class="other-slot">${c.slot==='a'?'B':'A'}</span>`:'';
  html+=`<div role="option" class="pickrow" aria-selected="${selected}" aria-label="${esc(tip)}" data-index="${i}" id="choice-row-${i}" aria-posinset="${i+1}" aria-setsize="${c.filtered.length}" title="${esc(tip)}">${c.slot?trackChoice(row):`<span class="pickname">${esc(name)}</span>`}${tail}</div>`;
 }
 if(html)choiceList.insertAdjacentHTML('beforeend',html);c.shown=end;
}
function fillChoices(){
 const c=choice,q=choiceQuery.value.trim();
 c.filtered=q?c.rows.filter(t=>c.slot?searchMatch(t,q):t[1].toLocaleLowerCase().includes(q.toLocaleLowerCase())):c.rows;
 c.shown=0;c.index=-1;choiceList.replaceChildren();choiceList.scrollTop=0;
 c.focus.removeAttribute('aria-activedescendant');
 if(!c.filtered.length){
  choiceList.innerHTML='<div class="pickempty" role="status">没有匹配的曲目</div>';placeChoice();return;
 }
 let selected=c.filtered.findIndex(t=>(c.slot?t.id:t[0])===c.value);
 // Pin the selection for deep libraries without creating thousands of DOM nodes on open.
 if(c.slot&&selected>=60&&!q){
  c.filtered=[c.filtered[selected],...c.filtered.slice(0,selected),...c.filtered.slice(selected+1)];
  selected=0;
 }
 addChoiceRows(60);placeChoice();activateChoice(q?0:Math.max(0,selected));
}
function openChoice(el){
 if(choice?.el===el){closeChoice(true);return}
 settleAnchors();
 closeChoice();hideMenu();
 const bounds=floatingBounds(el),r=el.getBoundingClientRect();
 if(r.top<bounds.top||r.bottom>bounds.bottom)el.scrollIntoView({block:'center',behavior:'instant'});
 const m=modelFor(el.id);
 const search=!!m.slot&&m.rows.length>=8;
 choice={...m,el,index:-1,focus:search?choiceQuery:choiceList};
 choiceQuery.value='';choiceQuery.hidden=choiceQuery.parentElement.hidden=!search;
 choicePopup.classList.toggle('tracks',!!m.slot);
 choiceList.setAttribute('aria-label',choiceLabels[el.id]);choicePopup.hidden=false;
 el.setAttribute('aria-expanded','true');
 fillChoices();
 if(!choice)return;
 choice.focus.focus({preventScroll:true});
 requestAnimationFrame(()=>{if(choice?.el===el){placeChoice();revealChoice()}});
}

async function commitChoice(index){
 if(!choice)return;
 const {el,slot,filtered,value}=choice,id=el.id,row=filtered[index];
 if(!row)return;
 const v=slot?row.id:row[0];
 closeChoice(true);
 if(v===value&&id!=='preset')return;
 if(slot){
  if(!get(v))return;
  const other=slot==='a'?'b':'a';
  if(v===ref[other]){
   [ref.a,ref.b]=[ref.b,ref.a];[ref.startA,ref.startB]=[ref.startB,ref.startA];
  }else{ref[slot]=v;ref['start'+slot.toUpperCase()]=0}
  applySound();showPanel('compare');
 }else if(id==='closeBehavior'){
  await changeCloseMode(v);by(id)?.focus({preventScroll:true});return;
 }else if(id==='artmin'){
  S.coverMin=+v;save();syncChoice(id);await findLocalArt();updateArtViews();scheduleCovers();
  if(openPanel==='covers')showPanel('covers');
 }else if(id==='sort'){S.sort=v;indexLibrary();renderPage(false)}
 else if(id==='mode'||id==='channel'){S.mode=v;applySound();syncChoice('mode');syncChoice('channel');dock()}
 else if(id==='preset'){
  S.preset=+v;S.eq=builtins.concat(S.presets)[+v].slice(1);S.eqOn=true;
  applySound();showPanel('eq');dock();
 }else if(id==='fft'){S.fft=+v;applySound();syncChoice('fft')}
 else if(id==='device'){
  el.disabled=true;
  try{await outputReady;await ctx.setSinkId(v);routeLater();if(openPanel==='gear')showPanel('gear');notify('输出设备已切换')}
  catch{notify('该输出设备不可用')}
  finally{el.disabled=false;syncChoice('device');devices()}
  return;
 }
 save();by(id)?.focus({preventScroll:true});
}
function choiceKey(e){
 let k=e.key;
 if(!choice){
  if(!e.target.closest?.('.choice'))return false;
  if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault();openChoice(e.target.closest('.choice'));return true}
  return k===' '||k==='Enter';
 }
 if(e.isComposing||e.keyCode===229)return true;
 if(k==='Tab'){closeChoice(true);return true}
 const c=choice,typing=e.target===choiceQuery;
 if(k==='Escape'){e.preventDefault();closeChoice(true);return true}
 if(k==='Enter'||(k===' '&&!typing)){e.preventDefault();commitChoice(c.index);return true}
 let step=Math.max(1,Math.floor(choiceList.clientHeight/(c.slot?60:36)));
 const nav={ArrowDown:c.index+1,ArrowUp:c.index-1,PageDown:c.index+step,PageUp:c.index-step};
 if(!typing||!choiceQuery.value){nav.Home=0;nav.End=c.filtered.length-1}
 if(Object.hasOwn(nav,k)){e.preventDefault();activateChoice(nav[k]);return true}
 if(!typing&&k.length===1&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
  e.preventDefault();
  const stamp=performance.now();c.prefix=(stamp-(c.stamp||0)<650?(c.prefix||''):'')+k.toLocaleLowerCase();c.stamp=stamp;
  const i=c.filtered.findIndex(row=>(c.slot?row.title:row[1]).toLocaleLowerCase().startsWith(c.prefix));
  if(i>=0)activateChoice(i);
 }
 return true;
}
D.addEventListener('click',e=>{
 let el=e.target.closest('.choice');
 if(el&&!el.disabled){openChoice(el);return}
 const row=e.target.closest('.pickrow');
 if(row&&choice)commitChoice(+row.dataset.index);
});
D.addEventListener('pointerdown',e=>{
 if(!choice)return;
 if(choicePopup.contains(e.target)){if(e.target.closest('.pickrow')&&e.pointerType==='mouse')e.preventDefault();return}
 if(!choice.el.contains(e.target))closeChoice();
});
D.addEventListener('focusin',e=>{
 if(choice&&!choicePopup.contains(e.target)&&e.target!==choice.el)closeChoice();
});
choiceQuery.addEventListener('input',()=>{if(choice)fillChoices()});
choiceList.addEventListener('pointermove',e=>{
 const row=e.target.closest('.pickrow');
 if(choice&&row&&e.pointerType==='mouse'&&(e.movementX||e.movementY)&&choice.index!==+row.dataset.index)activateChoice(+row.dataset.index,false);
});
choiceList.addEventListener('scroll',()=>{
 if(choice&&choice.shown<choice.filtered.length&&choiceList.scrollHeight-choiceList.scrollTop-choiceList.clientHeight<240)addChoiceRows(choice.shown+60);
});
D.addEventListener('scroll',e=>{
 if(choice&&e.target!==choiceList&&e.target.contains?.(choice.el))placeChoice();
 if(!by('menu').hidden&&e.target!==by('menu')&&!by('menu').contains(e.target))hideMenu();
},true);
D.addEventListener('animationend',e=>{if(choice&&e.target===by('panel'))placeChoice()});
window.addEventListener('resize',()=>{if(choice){choice.side=null;placeChoice();revealChoice()}hideMenu()});
window.addEventListener('blur',()=>{closeChoice();hideMenu()});
