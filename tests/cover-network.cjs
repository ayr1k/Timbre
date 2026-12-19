
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../src/cover-search.cjs'),'utf8');
const info={album:'Test Album',artist:'Group'};
const metadata={'release-groups':[{title:'Test Album',id:'12345678-1234-1234-1234-123456789abc','artist-credit':[{name:'Group'}]}]};
const picture=new Uint8Array([255,216,1,2,255,217]);
const json=o=>new Response(JSON.stringify(o));
const error=(status,seconds)=>new Response('',{status,headers:seconds?{'Retry-After':String(seconds)}:{}});
function scenario(responses){
 let now=1730000000000;
 const calls=[],mod={exports:{}};
 class Clock extends Date{static now(){return now}}
 const fetch=async u=>{
  calls.push({url:new URL(u),at:now});
  const value=responses.shift();
  if(value instanceof Error)throw value;
  if(!value)throw Error('unexpected network request');
  return value;
 };
 Function('fetch','Date','setTimeout','module','require','Buffer','process',source)(fetch,Clock,(f,ms)=>{now+=ms;f()},mod,require,Buffer,process);
 return {lookup:mod.exports.lookupCover,calls,advance:n=>now+=n,now:()=>now};
}
async function main(){
 let s=scenario([error(503,32),json(metadata),new Response(picture)]);
 let r=await s.lookup(info);
 assert.equal(r.status,503);assert.equal(r.retryAt,s.now()+32000);
 s.advance(21000);assert.equal((await s.lookup(info)).deferred,true);assert.equal(s.calls.length,1);
 s.advance(11000);assert.equal((await s.lookup(info)).found.length,1);
 assert.equal((await s.lookup(info)).found.length,1);assert.equal(s.calls.length,3);
 console.log('PASS HTTP 503, Retry-After seconds, automatic recovery and cached successful album');
 s=scenario([error(429,new Date(1730000025000).toUTCString()),error(503),error(503)]);
 assert.equal((await s.lookup(info)).retryAt,s.now()+25000);s.advance(25000);
 assert.equal((await s.lookup(info)).retryAt,s.now()+16000);s.advance(16000);
 assert.equal((await s.lookup(info)).retryAt,s.now()+32000);
 console.log('PASS HTTP 429 with date and exponential delay on repeated failures');
 s=scenario([json(metadata),error(503),new Response(picture)]);
 r=await s.lookup(info);assert.equal(r.service,'Cover Art Archive');assert.equal(r.status,503);
 s.advance(8000);assert.equal((await s.lookup(info)).found.length,1);assert.equal(s.calls.filter(c=>c.url.hostname==='musicbrainz.org').length,1);
 console.log('PASS separate image service recovery reuses the release list');
 const url='https://cdn-images.dzcdn.net/images/cover/'+'4'.repeat(32)+'/1000x1000-000000-80-0-0.jpg';
 const item={title:info.album,artist:{name:info.artist},cover_xl:url,id:1};
 s=scenario([error(503),json({data:[item,{...item,cover_xl:'https://example.org/f.jpg'}]}),new Response(picture)]);
 await s.lookup(info);assert.equal(s.calls.length,1);
 r=await s.lookup({...info,provider:'deezer',releaseId:'12345678-1234-1234-1234-123456789abc'});
 assert.equal(r.found.length,1);assert.equal(r.found[0].source,'Deezer');
 assert.ok(!s.calls[1].url.href.includes('12345678'));
 assert.deepEqual(s.calls.map(c=>c.url.hostname),['musicbrainz.org','api.deezer.com','cdn-images.dzcdn.net']);
 console.log('PASS independent optional source, no release ID disclosure, unapproved image hosts rejected');
 s=scenario([new Error('offline'),json(metadata),new Response(null,{status:302,headers:{Location:'https://example.org/a'}})]);
 r=await s.lookup(info);assert.equal(r.status,0);assert.ok(r.retryAt>s.now());s.advance(8000);
 r=await s.lookup(info);assert.equal(r.found.length,0);assert.equal(s.calls.length,3);
 assert.ok((await s.lookup({album:'C:\\private\\file',artist:'A'})).error);
 assert.equal(s.calls.length,3);
 console.log('PASS offline retry, redirect and local path checks');
}
main().catch(e=>{console.error(e);process.exitCode=1});
