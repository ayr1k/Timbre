
'use strict';
// Synthetic samples only. No audio files, browser profile, or internet access required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/artwork.js'),'utf8');
const {featureMap,compareArt,coverTerms,rankCovers,needsArt,artMessage}=Function('S','clip',source+`\nreturn {featureMap,compareArt,coverTerms,rankCovers,needsArt,artMessage}`)({},(n,lo,hi)=>Math.min(hi,Math.max(lo,n)));
function art(size,delta=0,inverted=false,flat=false){
 const pixels=new Uint8ClampedArray(24*24*4);
 for(let i=0;i<24*24;i++){
  let gray=flat?42:((i*37)%119+38);
  if(inverted)gray=255-gray;
  pixels.fill(gray+delta,4*i,4*i+3);pixels[i*4+3]=255;
 }
 return {pixels,...featureMap(pixels,24),w:size,h:size,title:'North',artists:['Signal']};
}
const base=art(112),right=art(1200,3),wrong=art(1200,0,true);
const t={album:'North',credits:{albumArtist:['Signal']},artist:['Guest'],picture:base,local:base,m:{tags:[]}};
assert.equal(coverTerms(t).artist,'Signal');
assert.equal(coverTerms({...t,title:'Private song file',album:''}).album,'');
assert.equal(needsArt(t),true);
assert.equal(needsArt({...t,protectedArt:true}),false);
assert.equal(rankCovers(t,[wrong,right]).best.image,right);
assert.equal(rankCovers(t,[wrong]).best,undefined);
assert.ok(artMessage(t,{images:[wrong]},rankCovers(t,[wrong])).includes('已保留原图'));
assert.ok(!rankCovers(t,[{...right,title:'North (Remixes)'}]).best);
assert.ok(!rankCovers(t,[{...art(1300),title:'North (Deluxe)'},art(1200,8)]).best);
assert.ok(!rankCovers(t,[art(180)]).best);
assert.ok(!rankCovers({...t,local:null},[right]).best);
assert.equal(rankCovers({...t,local:null},[{...right,direct:true}]).best.image.direct,true);
assert.equal(compareArt(base,art(1200,0,false,true)),null);
console.log('PASS cover quality, visual matching, edition safeguards, missing originals and manual overrides');
