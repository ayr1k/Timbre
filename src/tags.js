
const extensions=/\.(flac|mp3|aifc?|aiff|mp4|aac|opus|oga|ogg|m4[ab]|wav|wave|weba|webm|mp2|alac|wma|ape|wv|mka|ac3|dts|dsf|m4r)$/i;
const clip=(n,min,max)=>Math.min(max,Math.max(min,n));
const time=(x,ms=false)=>{
 if(!isFinite(x)||x<0)return '–:––';
 const hundredths=Math.round(x*100);
 let s=ms?Math.floor(hundredths/100):Math.floor(x),z=a=>String(a).padStart(2,'0');
 return (s>=3600?Math.floor(s/3600)+':'+z(Math.floor(s/60)%60):Math.floor(s/60))+':'+z(s%60)+(ms?'.'+z(hundredths%100):'');
};
const uniq=arr=>[...new Map(arr.filter(Boolean).map(x=>[x.toLocaleLowerCase(),x])).values()];
const people=(arr,loose=false)=>uniq(arr.flatMap(x=>x.replace(/\b(?:AC\/DC|M\/O\/O\/N|M\/A\/R\/R\/S|K\/DA|DJ\/Rupture|S\/A\/R\/R)\b/gi,v=>v.replaceAll('/','\uE000')).split(/\s*(?:\0|;|；|、|\\\\|\/|\s+(?:feat\.?|ft\.?|featuring)\s+)\s*/iu)).flatMap(x=>loose?x.split(/\s*(?:,|，|&|＆|\s+[x×]\s+)\s*/iu):x).map(x=>x.replaceAll('\uE000','/').trim()).filter(Boolean));
const roles={artist:'表演者',albumArtist:'专辑艺人',composer:'作曲',lyricist:'作词',writer:'词曲',producer:'制作人',arranger:'编曲',remixer:'混音改编',mixer:'混音',master:'母带',conductor:'指挥',performer:'演奏',engineer:'录音工程',publisher:'厂牌'};
const aliases={
 title:'TIT2 TT2 TITLE INAM ©NAM WM/TITLE',artist:'TPE1 TP1 ARTIST AUTHOR IART ©ART WM/ARTIST',artists:'ARTISTS ARTISTSSORTORIGINALS',
 album:'TALB TAL ALBUM IPRD ©ALB WM/ALBUMTITLE',albumArtist:'TPE2 TP2 ALBUMARTIST ALBUMARTISTS BAND AART WM/ALBUMARTIST',composer:'TCOM TCM COMPOSER COMPOSERS MUSIC IMUS ©WRT WM/COMPOSER 作曲',
 genre:'TCON TCO GENRE IGNR ©GEN WM/GENRE',year:'TYER TDRC TYE DATE YEAR ICRD ©DAY WM/YEAR',track:'TRCK TRK TRACK TRACKNUMBER TRKN ITRK WM/TRACKNUMBER',disc:'TPOS TPA DISC DISK DISCNUMBER',
 lyricist:'TEXT TXT LYRICIST LYRICISTS LYRICSWRITER 作词 WM/WRITER',writer:'WRITER SONGWRITER SONGWRITERS WRITTENBY',producer:'PRODUCER PRODUCERS PRODUCEDBY 制作人 WM/PRODUCER',arranger:'ARRANGER ARRANGEMENT 编曲',remixer:'TPE4 REMIXEDBY REMIXER',mixer:'MIX MIXER MIXEDBY MIXENGINEER MIXINGENGINEER MIXING',master:'MASTEREDBY MASTERING MASTERINGENGINEER',conductor:'TPE3 CONDUCTOR',engineer:'ENGINEER RECORDINGENGINEER',performer:'PERFORMER MUSICIANCREDITS VOCALS VOCAL',publisher:'TPUB LABEL PUBLISHER ORGANIZATION ©PUB',lyrics:'USLT ULT LYRICS UNSYNCEDLYRICS SYNCEDLYRICS ©LYR WM/LYRICS',bpm:'TBPM BPM TMPO TEMPO',copyright:'TCOP COPYRIGHT CPRT ©CPY',isrc:'TSRC ISRC',gain:'REPLAYGAINTRACKGAIN'
};
const lookup=new Map(Object.entries(aliases).flatMap(([f,v])=>v.split(' ').map(k=>[k,f])));
function addTag(m,k,value){
 if(value==null)return;
 k=String(k).trim().slice(0,140);
 let normalized=k.toUpperCase().replace(/^(TXXX|----:COM.APPLE.ITUNES):/,'').replace(/[\s_-]/g,'');
 let key=lookup.get(normalized);
 let vs=String(value).split('\0').map(v=>v.replace(/^\uFEFF/,'').trim()).filter(Boolean);
 for(let v of vs.slice(0,200)){
  if(m.tags.length<650)m.tags.push([k,v.slice(0,key==='lyrics'?150000:3000)]);
  if(key&&m.fields[key]?.length<256)m.fields[key].push(v.slice(0,key==='lyrics'?150000:1000));
 }
}
function baseMeta(file){
 return {tags:[],fields:Object.fromEntries(Object.keys(aliases).map(k=>[k,[]])),format:file.name.split('.').pop().toUpperCase(),codec:'',sr:0,bits:0,channels:0,dur:0,cover:null,front:false};
}
function describe(m,file,loose=false){
 const f=m.fields,one=k=>f[k]?.[0]||'',credits={};
 for(let k of Object.keys(roles))credits[k]=people(k==='artist'&&f.artists.length?f.artists:f[k],loose);
 let name=file.name.replace(extensions,''),guess=name.indexOf(' - '),fallback=(!one('title')&&guess>0);
 let artist=credits.artist.length?credits.artist:credits.albumArtist.length?credits.albumArtist:fallback?people([name.slice(0,guess)],loose):[];
 return {title:one('title')||(fallback?name.slice(guess+3):name),artist,credits,album:one('album')||'',year:one('year').slice(0,4),genre:one('genre'),track:parseInt(one('track'))||0,disc:parseInt(one('disc'))||0,bpm:one('bpm'),lyrics:one('lyrics'),gain:parseFloat(one('gain'))};
}
const bytes=async(f,p=0,n=65536)=>new Uint8Array(await f.slice(p,Math.min(f.size,p+n)).arrayBuffer());
const ascii=(b,p=0,n=b.length-p)=>String.fromCharCode(...b.subarray(p,p+Math.min(n,12000)));
const num=(b,p,n=4,le=false)=>{let v=0;for(let i=0;i<n;i++)v=v*256+(b[p+(le?n-i-1:i)]||0);return v};
const syncN=(b,p)=>((b[p]&127)<<21)|((b[p+1]&127)<<14)|((b[p+2]&127)<<7)|(b[p+3]&127);
function decode(b,e=3){
 if(!b.length)return '';
 let enc=['windows-1252','utf-16le','utf-16be','utf-8'][e]||'utf-8';
 if(e===1&&b[0]===254&&b[1]===255)enc='utf-16be';
 if(e===0&&b.some(v=>v>127)){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{}
 }
 return new TextDecoder(enc).decode(b).replace(/\uFEFF/g,'');
}
function terminator(b,start,e){
 let step=e===1||e===2?2:1;
 for(let p=start;p<b.length;p+=step)if(!b[p]&&(step===1||!b[p+1]))return p+step;
 return b.length;
}
function picture(m,b,type=0,mime=''){
 if(!b.length||b.length>24*1024*1024||m.front||(m.cover&&type!==3))return;
 let header=ascii(b,0,12);
 mime=b[0]===255&&b[1]===216?'image/jpeg':header.slice(1,4)==='PNG'?'image/png':header.startsWith('GIF')?'image/gif':header.slice(8)==='WEBP'?'image/webp':'';
 if(mime){m.cover=new Blob([b],{type:mime});m.front=type===3}
}
function picBlock(m,b){
 let type=num(b,0),p=8+num(b,4);
 p+=4+num(b,p)+16;
 picture(m,b.subarray(p+4,p+4+num(b,p)),type);
}
function vorbis(m,b,p){
 p+=4+num(b,p,4,true);let n=num(b,p,4,true);p+=4;
 for(let i=0;i<Math.min(n,4096)&&p+4<=b.length;i++){
  let size=num(b,p,4,true);p+=4;
  if(p+size>b.length)break;
  let data=b.subarray(p,p+size);p+=size;
  let eq=data.indexOf(61);
  if(eq<0||eq>200)continue;
  let k=decode(data.subarray(0,eq)),v=data.subarray(eq+1);
  if(/^(metadata_block_picture|coverart)$/i.test(k)){
   if(!m.front){try{let raw=Uint8Array.from(atob(decode(v)),c=>c.charCodeAt(0));k.toLowerCase()==='coverart'?picture(m,raw):picBlock(m,raw)}catch{}}
  }else addTag(m,k,decode(v.subarray(0,240000)));
 }
}
function deUnsync(b){return b.filter((v,i)=>v!==0||b[i-1]!==255)}
function id3(m,b){
 let v=b[3],flags=b[5],p=10,end=Math.min(b.length,10+syncN(b,6));
 if(v<2||v>4)return;
 if(flags&128&&v<4){b=deUnsync(b);end=Math.min(end,b.length)}
 if(flags&64&&v>=3)p+=v===4?syncN(b,p):4+num(b,p);
 for(let count=0;count<3000&&p+6<=end;count++){
  let k=ascii(b,p,v===2?3:4);
  if(!/^[A-Z0-9]{3,4}$/.test(k))break;
  let n=v===4?syncN(b,p+4):v===2?num(b,p+3,3):num(b,p+4),fl=v===2?0:b[p+9];
  p+=v===2?6:10;
  if(p+n>end)break;
  let d=b.subarray(p,p+n);p+=n;
  if(!n||(v===3&&fl&192)||(v===4&&fl&12))continue;
  if(v===4&&(flags&128||fl&2))d=deUnsync(d);
  if(v===4&&fl&1)d=d.subarray(4);
  let e=d[0],values=()=>decode(d.subarray(1),e);
  if(k==='APIC'||k==='PIC'){
   let a=k==='PIC'?4:terminator(d,1,0),start=terminator(d,a+1,e);picture(m,d.subarray(start),d[a]);
  }else if(k==='USLT'||k==='ULT')addTag(m,k,decode(d.subarray(terminator(d,4,e)),e));
  else if(k==='TXXX'||k==='TXX'){
   let [field,...rest]=values().split('\0');if(field)addTag(m,'TXXX:'+field,rest.join('\0'));
  }else if(['IPLS','TIPL','TMCL'].includes(k)){
   let pairs=values().split('\0');
   for(let i=0;i+1<pairs.length;i+=2){
    addTag(m,pairs[i],pairs[i+1]);
    if(k==='TMCL')addTag(m,'PERFORMER',pairs[i+1]+` (${pairs[i]})`);
   }
  }else if(k[0]==='T'){
   let value=values();

   addTag(m,k,value);
  }
 }
}
function readFlac(m,b,offset){
 m.codec='FLAC';
 for(let p=offset+4;p+4<=b.length;){
  let type=b[p]&127,last=b[p]&128,size=num(b,p+1,3);p+=4;
  if(p+size>b.length)break;
  if(type===0&&size>=34){
   m.sr=num(b,p+10,3)>>>4;m.channels=((b[p+12]>>1)&7)+1;m.bits=((num(b,p+12,2)>>4)&31)+1;
   if(m.sr)m.dur=((b[p+13]&15)*4294967296+num(b,p+14))/m.sr;
  }else if(type===4)vorbis(m,b.subarray(p,p+size),0);
  else if(type===6)picBlock(m,b.subarray(p,p+size));
  p+=size;if(last)break;
 }
}
function readOgg(m,b){
 let pos=0,packets=0,parts=[],size=0;
 while(pos+27<b.length&&packets<2&&ascii(b,pos,4)==='OggS'){
  let count=b[pos+26],p=pos+27+count;
  for(let i=0;i<count&&packets<2;i++){
   let n=b[pos+27+i];if(p+n>b.length)return;
   parts.push(b.subarray(p,p+n));p+=n;size+=n;
   if(n<255){
    let data=new Uint8Array(size),a=0;for(let piece of parts){data.set(piece,a);a+=piece.length}
    parts=[];size=0;packets++;
    let sig=ascii(data,0,8);
    if(sig==='OpusHead'){m.codec='Opus';m.sr=48000;m.channels=data[9]}
    if(sig==='OpusTags')vorbis(m,data,8);
    if(sig.slice(1,7)==='vorbis'){
     if(data[0]===1){m.codec='Vorbis';m.sr=num(data,12,4,true);m.channels=data[11]}
     if(data[0]===3)vorbis(m,data,7);
    }
   }
  }
  pos=p;
 }
}

function* boxes(b,start=0,end=b.length){
 for(let p=start;p+8<=end;){
  let n=num(b,p),k=ascii(b,p+4,4),h=n===1?16:8;
  if(n===1)n=num(b,p+8,8);else if(n===0)n=end-p;
  if(n<h||p+n>end)break;
  yield [k,p+h,p+n];p+=n;
 }
}
function movie(m,b,start=0,end=b.length,depth=0){
 if(depth>9)return;
 for(let [k,p,q] of boxes(b,start,end)){
  if(['moov','udta','meta','trak','mdia','minf','stbl'].includes(k))movie(m,b,p+(k==='meta'?4:0),q,depth+1);
  if(k==='mvhd'){
   let v=b[p]===1,pos=p+(v?20:12),sr=num(b,pos);
   if(sr)m.dur=num(b,pos+4,v?8:4)/sr;
  }
  if(k==='stsd'){
   let codec=ascii(b,p+12,4);
   if(['mp4a','alac','fLaC','Opus','ac-3'].includes(codec)){
    m.codec=codec==='mp4a'?'AAC':codec.toUpperCase();m.sr=num(b,p+40,2);m.channels=num(b,p+32,2);
   }
  }
  if(k==='ilst')for(let [key,a,z] of boxes(b,p,q)){
   let field=key,data=[];
   for(let [what,left,right] of boxes(b,a,z)){
    if(what==='name')field=decode(b.subarray(left+4,right));
    if(what==='data')data.push([num(b,left),b.subarray(left+8,right)]);
   }
   for(let [type,item] of data){
    if(key==='covr')picture(m,item,3);
    else if(key==='trkn'||key==='disk')addTag(m,key,num(item,2,2));
    else if(type===21||type===22)addTag(m,key,num(item,0,item.length));
    else if(type===1||type===2||key==='----')addTag(m,field,decode(item,type===2?2:3));
   }
  }
 }
}
async function readMp4(m,file){
 for(let p=0,i=0;i<2000&&p+8<file.size;i++){
  let b=await bytes(file,p,16),n=num(b,0),k=ascii(b,4,4);
  if(n===1)n=num(b,8,8);
  if(n<8||p+n>file.size)break;
  if(k==='moov'){if(n<=40*1024*1024)movie(m,await bytes(file,p,n));break}
  p+=n;
 }
}
async function readRiff(m,file,le){
 for(let p=12,i=0;i<4096&&p+8<=file.size;i++){
  let h=await bytes(file,p,8),k=ascii(h,0,4),n=num(h,4,4,le);p+=8;
  if(k==='data'&&m.sr&&m.bits&&m.channels)m.dur=n/(m.sr*m.channels*Math.ceil(m.bits/8));
  if(n<32*1024*1024&&['fmt ','LIST','ID3 ','id3 ','COMM','NAME','AUTH'].includes(k)){
   let b=await bytes(file,p,n);
   if(k==='fmt '){
    m.codec=({1:'PCM',3:'IEEE Float',65534:'WAVE Extensible'})[num(b,0,2,true)]||'WAVE';m.channels=num(b,2,2,true);m.sr=num(b,4,4,true);m.bits=num(b,14,2,true);
   }else if(k==='COMM'){
    m.codec='AIFF';m.channels=num(b,0,2);m.bits=num(b,6,2);m.sr=Math.round(num(b,10,8)*2**(num(b,8,2)-16383-63));m.dur=num(b,2)/m.sr;
   }else if(k.toLowerCase()==='id3 ')id3(m,b);
   else if(k==='NAME'||k==='AUTH')addTag(m,k==='NAME'?'TITLE':'ARTIST',decode(b));
   else if(k==='LIST'&&ascii(b,0,4)==='INFO'){
    for(let j=4;j+8<=b.length;){
     let size=num(b,j+4,4,true);addTag(m,ascii(b,j,4),decode(b.subarray(j+8,j+8+size),0));j+=8+size+(size%2);
    }
   }
  }
  p+=n+(n%2);
 }
}
async function tags(file){
 let m=baseMeta(file);
 try{
  let h=await bytes(file,0,65536),p=0;
  if(ascii(h,0,3)==='ID3'){
   p=10+syncN(h,6);
   if(p<=32*1024*1024)id3(m,p<=h.length?h:await bytes(file,0,p));
   h=await bytes(file,p,65536);
  }
  let sig=ascii(h,0,4);
  if(sig==='fLaC'){
   let n=4;
   for(let i=0;i<1024;i++){
    let a=n+4<h.length?h.subarray(n,n+4):await bytes(file,p+n,4);
    if(!a.length)break;n+=num(a,1,3)+4;
    if(a[0]&128||n>32*1024*1024)break;
   }
   readFlac(m,n<h.length?h:await bytes(file,p,Math.min(n,32*1024*1024)),0);
  }else if(ascii(h,4,4)==='ftyp')await readMp4(m,file);
  else if(sig==='OggS'){readOgg(m,h);if(!m.tags.length)readOgg(m,await bytes(file,0,16*1024*1024))}
  else if(sig==='RIFF'||sig==='FORM')await readRiff(m,file,sig==='RIFF');
  else if(m.format==='MP3'){
   m.codec='MPEG Layer III';
   for(let i=0;i<h.length-4;i++)if(h[i]===255&&(h[i+1]&230)===226){
    let v=h[i+1]>>3&3,sr=[44100,48000,32000][h[i+2]>>2&3];
    if(!sr||v===1)continue;
    m.sr=sr/(v===3?1:v===2?2:4);m.channels=h[i+3]>>6===3?1:2;break;
   }
   if(!m.fields.title.length&&!m.fields.artist.length&&file.size>=128){
    let tail=await bytes(file,file.size-128,128);
    if(ascii(tail,0,3)==='TAG')for(let [k,i,n] of [['TITLE',3,30],['ARTIST',33,30],['ALBUM',63,30],['DATE',93,4]])addTag(m,k,decode(tail.subarray(i,i+n),0));
   }
  }
 }catch(err){m.warning=String(err)}
 if(!Number.isFinite(m.dur)||m.dur<0||m.dur>1e7)m.dur=0;
 return m;
}
function parseLyrics(src){
 let out=[],off=Number(src.match(/\[offset:\s*([-+]?\d+)\]/i)?.[1]||0)/1000;
 for(let line of src.split(/\r?\n/)){
  let matches=[...line.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
  let s=line.replace(/\[\d+:\d+(?:[.:]\d+)?\]/g,'').replace(/<\d+:\d+[^>]*>/g,'').trim();
  for(let a of matches)if(s)out.push({t:Math.max(0,60*Number(a[1])+Number(a[2].replace(':','.'))-off),s});
 }
 return out.sort((a,b)=>a.t-b.t);
}
