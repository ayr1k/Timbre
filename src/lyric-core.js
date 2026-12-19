
const lyricNorm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
const lyricBase=s=>lyricNorm(String(s||'').replace(/[\[(（]?\b(?:feat\.?|ft\.?|featuring)\s+[^)\]）]*[)\]）]?/ig,'').replace(/\s*[-–]?\s*[(（\[]?\b(?:single|explicit)[)）\]]?$/i,''));
const lyricEdition=s=>{const v=String(s||'').toLowerCase().match(/\b(remix|vip|live|acoustic|edit|instrumental|karaoke|cover|reprise|demo|extended|sped up|slowed|remaster(?:ed)?)\b|现场版|伴奏|翻唱|加速版|降调版/g);return v?.sort().join('|')||''};
function rankLyrics(t,rows){
 const name=lyricBase(t.title),album=lyricBase(t.album),who=(t.artist||[]).map(lyricNorm).filter(Boolean),edition=lyricEdition(t.title);
 return rows.filter(c=>!c.instrumental&&(c.synced||c.plain)).map(c=>{
  const artists=c.artist.split(/\s+(?:feat\.?|ft\.?|x|&|\/)\s+|[,;、，]/i).map(lyricNorm);
  const lead=!!who[0]&&(artists.includes(who[0])||lyricNorm(c.artist)===who[0]);
  const exact=!!name&&name===lyricBase(c.title),same=lyricEdition(c.title)===edition;
  const disc=!!album&&album===lyricBase(c.album);
  const diff=t.dur>0&&c.duration>0?Math.abs(t.dur-c.duration):Infinity;
  const parsed=parseLyrics(c.synced||''),timed=parsed.length>1&&parsed.at(-1).t<=(c.duration||t.dur||Infinity)+3;
  const score=Number(exact)*35+Number(lead)*27+Number(disc)*10+Number(same)*7+(diff<=1.1?18:diff<=2.2?15:diff<=5?6:0)+Number(timed)*3;
  const eligible=exact&&same&&lead&&diff<=2.2&&(disc||diff<=1.15)&&(!c.synced||timed)&&(c.plain||timed);
  return {...c,score,eligible:!!eligible,timed,diff,disc};
 }).sort((a,b)=>b.score-a.score||a.diff-b.diff||Number(b.timed)-Number(a.timed));
}
function lyricWinner(rows){
 const viable=rows.filter(c=>c.eligible);
 const top=viable.find(c=>c.timed&&c.score>=viable[0]?.score-4)||viable[0];
 if(!top)return null;
 const normalized=c=>lyricNorm(c.plain||c.synced.replace(/\[[^\]]+\]/g,''));
 if(viable.some(c=>c!==top&&c.score>=top.score-2&&normalized(c)!==normalized(top)&&c.disc===top.disc))return null;
 return top;
}
function stampLRC(value){
 const ticks=Math.round(Math.max(0,value)*100);
 return [Math.floor(ticks/6000),Math.floor(ticks/100)%60,ticks%100].map(x=>String(x).padStart(2,'0')).join(':').replace(/:(\d\d)$/,'.$1');
}
function lyricRows(text){
 return String(text||'').replace(/^\ufeff/,'').split(/\r\n?|\n/).map(s=>s.replace(/^\s*(?:\[(?:ti|ar|al|by|id|offset|re|ve|length):[^\]]*\]|\[\d+:\d+(?:[.:]\d+)?\])+ */ig,'').trim()).filter(Boolean);
}
function lrcFile(t,words,provider){
 const safe=s=>String(s||'').replace(/[\r\n\[\]]/g,' ').trim();
 const header=[['ti',t.title],['ar',t.artist.join(' / ')],['al',t.album],['by',provider],['re','Timbre']].filter(x=>x[1]).map(([k,v])=>'['+k+':'+safe(v)+']').join('\n');
 return header+'\n'+words.trim()+'\n';
}
function alignText(d){
 if(!d.rows.length||d.rows.length!==d.times.length||d.times.some((v,i)=>!Number.isFinite(v)||v<0||i>0&&Math.round(v*100)<=Math.round(d.times[i-1]*100)))throw Error('请按顺序标记每一行');
 return d.rows.map((s,i)=>'['+stampLRC(d.times[i])+']'+s).join('\n');
}
function markWord(d,clock){
 const t=Math.round(clock*100)/100;
 if(!Number.isFinite(t)||t<0||d.times.length>=d.rows.length||d.times.length&&t<=d.times.at(-1))return false;
 d.times.push(t);return true;
}
function shiftWord(d,i,seconds){
 const t=Math.round((d.times[i]+seconds)*100)/100;
 if(!Number.isFinite(t)||t<0||t<=(d.times[i-1]??-1)||t>=(d.times[i+1]??Infinity)||t>d.duration)return false;
 d.times[i]=t;return true;
}
