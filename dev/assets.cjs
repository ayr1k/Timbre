
const sharp=require('sharp'),fs=require('fs');
const svg=Buffer.from(`<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="a" x1="0" x2="0.74" y1="0" y2="1"><stop stop-color="#343237"/><stop offset="1" stop-color="#101115"/></linearGradient><linearGradient id="b" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#ffd6a2"/><stop offset=".53" stop-color="#ff9769"/><stop offset="1" stop-color="#f76d53"/></linearGradient></defs>
<rect x="46" y="46" width="932" height="932" rx="232" fill="url(#a)" stroke="#424046" stroke-width="6"/>
<path d="M220 446v132M366 337v350M512 219v586M658 337v350M804 446v132" transform="translate(115 0) skewX(-12.7)" fill="none" stroke="url(#b)" stroke-width="95" stroke-linecap="round"/></svg>`);
(async()=>{
 await sharp(svg).resize(512,512).png().toFile('src/icon.png');
 const sizes=[16,24,32,48,64,128,256],imgs=await Promise.all(sizes.map(size=>sharp(svg).resize(size,size).png().toBuffer()));
 const head=Buffer.alloc(6+16*sizes.length);head.writeUInt16LE(1,2);head.writeUInt16LE(sizes.length,4);let offset=head.length;
 imgs.forEach((pic,i)=>{let p=6+16*i;head[p]=head[p+1]=sizes[i]%256;head.writeUInt16LE(1,p+4);head.writeUInt16LE(32,p+6);head.writeUInt32LE(pic.length,p+8);head.writeUInt32LE(offset,p+12);offset+=pic.length});
 fs.writeFileSync('src/timbre.ico',Buffer.concat([head,...imgs]));
})()
