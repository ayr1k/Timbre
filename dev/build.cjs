
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {icons}=require('lucide');
const read=p=>fs.readFileSync(p,'utf8'),base=p=>fs.readFileSync(p).toString('base64');
let css=read('src/style.css').replace('@@FONT@@',base('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'));
let js=['tags','base','library','audio','visual','ui','panels','choices','artwork','covers','artists','search','set-engine','segments','sets','gear','resonance','window','modes','lyric-core','lyric-ui','set-tools','personal','guide','bounce','headphones','carry','mobile','events'].map(n=>read('src/'+n+'.js')).join('\n');
const set={};
for(let key of Object.keys(icons))if(js.includes(`'${key}'`)&&/^[A-Z]/.test(key)){
 set[key]=icons[key].map(([t,attrs])=>`<${t} ${Object.entries(attrs).map(([k,v])=>`${k}="${v}"`).join(' ')}/>`).join('');
}
let notices='Timbre\n'+read('LICENSE')+'\n\npinyin-pro 3.29.5\n'+read('vendor/pinyin-pro.LICENSE')+'\n\n';
for(let mod of ['lucide','music-metadata','@fontsource-variable/manrope','strtok3','token-types','file-type','uint8array-extras','@borewit/text-codec','@tokenizer/token','@tokenizer/inflate','ieee754','debug','ms','content-type','media-typer','is-stream']){
 let dir='node_modules/'+mod;
 if(!fs.existsSync(dir))continue;
 let name=fs.readdirSync(dir).find(n=>/^license(\.\w+)?$/i.test(n));
 if(name)notices+=mod+'\n'+read(dir+'/'+name)+'\n\n';
}
notices+='\nQR Code Generator 1.4.4\n'+read('vendor/qrcode.LICENSE')+'\nLAME · @breezystack/lamejs 1.2.7 · https://lame.sourceforge.io/ · https://github.com/breezystack/lamejs\n'+read('vendor/LGPL-3.0.LICENSE')+read('vendor/GPL-3.0.LICENSE')+'\nZXing Core 3.5.3 (Android)\n'+read('vendor/zxing.LICENSE');
let mm;
if(process.argv.includes('--prebuilt'))mm=read('build/mm.js');
else mm=require('esbuild').buildSync({entryPoints:['node_modules/music-metadata/lib/core.js'],platform:'browser',format:'iife',globalName:'MM',bundle:true,minify:true,write:false}).outputFiles[0].text;
js=`"use strict";\nconst ICONS=${JSON.stringify(set)}, NOTICES=${JSON.stringify(notices)};\n`+js;
mm+=';\n'+read('vendor/qrcode.js')+';\n'+read('vendor/lamejs.iife.js')+';\n'+read('vendor/pinyin-pro.js')+';\n';
css+='\n'+read('src/resonance.css')+'\n'+read('src/motion.css')+'\n'+read('src/edition.css')+'\n'+read('src/personal.css')+'\n'+read('src/release.css')+'\n'+read('src/mobile.css');
new vm.Script(js);
let html=read('src/shell.html').replace('@@ICON@@',base('src/icon.png')).replace('@@STYLE@@',()=>css).replace('@@META@@',()=>mm.replaceAll('</script','<\\/script')).replace('@@APP@@',()=>js.replaceAll('</script','<\\/script'));
fs.mkdirSync('dist',{recursive:true});
if(process.argv.includes('--android')){
 fs.mkdirSync('build/mobile/assets',{recursive:true});
 fs.writeFileSync('build/mobile/assets/index.html',html.replace('<body>','<body class="phone">').replace('@@UNUSED@@','').replace('media-src blob:',"media-src 'self' blob:").replace('connect-src blob:',"connect-src 'self' blob:").replace('<script>',()=>'<script>'+read('android/bridge.js')+';\n'));
}else{
 fs.writeFileSync('src/index.html',html);
 fs.writeFileSync(`dist/Timbre-${require('../package.json').version}-Offline.html`,html);
}
console.log('Timbre ·',Object.keys(set).length,'icons ·',Buffer.byteLength(html),'bytes');
