
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {version}=require('../package.json');
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Expected a numeric release version');
const tree='Timbre-'+version,root=path.resolve('build',tree);
const exe='Timbre-'+version+'-Setup-x64.exe';
fs.mkdirSync('dist',{recursive:true});
// Enumerate just the distribution files, so uninstall leaves all other files alone.
const files=['Timbre.exe','Quickstart.md','chrome_100_percent.pak','chrome_200_percent.pak','d3dcompiler_47.dll',
 'dxcompiler.dll','electron_wer.dll','ffmpeg.dll','icudtl.dat','LICENSE','LICENSES.chromium.html','resources.pak',
 'snapshot_blob.bin','v8_context_snapshot.bin','version','vk_swiftshader_icd.json','vk_swiftshader.dll','vulkan-1.dll'];
const groups={'':files,locales:fs.readdirSync(path.join(root,'locales')).sort(),resources:['app.asar']};
if(!groups.locales.includes('zh-CN.pak')||groups.locales.some(f=>!/^[a-zA-Z0-9-]+\.pak$/.test(f)))throw Error('Check Electron locales');
let size=0;
const unpack=[],remove=[];
for(const [folder,names] of Object.entries(groups)){
 const suffix=folder?'\\'+folder:'';
 unpack.push(`SetOutPath "$Stage${suffix}"`);
 for(const name of names){
  const file=path.join(root,folder,name),st=fs.lstatSync(file);
  if(!st.isFile()||st.size===0)throw Error(file);
  size+=st.size;
  unpack.push(`File "${tree}${suffix}\\${name}"`);
  remove.push(`Delete "$Owned${suffix}\\${name}"`);
 }
 if(folder)remove.push(`RMDir "$Owned${suffix}"`);
}
// A 24-bit wizard bitmap, the same slanted five strokes as the application icon.
function wizardBitmap(){
 const w=164,h=314,pitch=(w*3+3)&~3,b=Buffer.alloc(54+h*pitch);
 b.write('BM');b.writeUInt32LE(b.length,2);b.writeUInt32LE(54,10);b.writeUInt32LE(40,14);
 b.writeUInt32LE(w,18);b.writeUInt32LE(h,22);b.writeUInt16LE(1,26);b.writeUInt16LE(24,28);
 b.writeUInt32LE(pitch*h,34);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const n=54+(h-y-1)*pitch+3*x;
  const d=Math.exp(-((x-28)**2+(y-70)**2)/14500),t=y/h;
  const bg=[16+28*d,17+15*d,21+10*d],accent=[255-10*t,210-108*t,157-80*t];
  let ink=0;
  for(let i=-2;i<=2;i++){
   const dy=y-120,dx=x-w/2-20*i+.225*dy;
   const limit=[38,23,9][Math.abs(i)];
   ink=Math.max(ink,Math.min(1,6.6-Math.hypot(dx,Math.max(0,Math.abs(dy)-limit))));
  }
  for(let c=0;c<3;c++)b[n+2-c]=Math.round(bg[c]*(1-ink)+ink*accent[c]);
 }
 fs.writeFileSync('build/Timbre-wizard.bmp',b);
}
wizardBitmap();
const subst={VERSION:version,OUTPUT:exe,INSTALL:unpack.join('\n'),REMOVE:remove.join('\n'),SIZE:Math.ceil(size/1024)};
const template=fs.readFileSync('dev/install.nsi','utf8');
fs.writeFileSync('build/Timbre.nsi','\ufeff'+template.replace(/@@(\w+)@@/g,(_,key)=>subst[key]));
console.log('Prepared',exe,Math.ceil(size/1024**2)+' MiB uncompressed');
if(!process.argv.includes('--prepare')){
 const proc=spawnSync(process.env.MAKENSIS||'makensis.exe',['/INPUTCHARSET','UTF8','/V2','build/Timbre.nsi'],{stdio:'inherit'});
 if(proc.error)throw proc.error;
 if(proc.status!==0)throw Error('Failed to compile installer');
 console.log(path.resolve('dist',exe));
}
