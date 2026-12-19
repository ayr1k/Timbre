
const fs=require('fs'),crypto=require('crypto');
(async()=>{
 let v=process.argv[2],name=`electron-v${v}-win32-x64.zip`,base=`https://github.com/electron/electron/releases/download/v${v}/`;
 let sums=await (await fetch(base+'SHASUMS256.txt')).text(),expected=sums.split('\n').find(s=>s.trim().endsWith('*'+name))?.split(' ')[0];
 if(!expected)throw Error('No checksums for '+v);
 let result=await fetch(base+name);if(!result.ok)throw Error(result.statusText);
 let bytes=Buffer.from(await result.arrayBuffer());
 if(crypto.createHash('sha256').update(bytes).digest('hex')!==expected)throw Error('Checksum failed');
 fs.writeFileSync('build/'+v+'.zip',bytes);console.log('Verified',name,bytes.length)
})()

