'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),os=require('node:os');
const http=require('node:http'),crypto=require('node:crypto');
const isLAN=ip=>/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip);
const seal=(key,plain)=>{
 const nonce=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,nonce);
 return Buffer.concat([nonce,c.update(plain),c.final(),c.getAuthTag()]);
};
function unseal(key,b){
 if(b.length<28)throw Error('invalid packet');
 const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));
 d.setAuthTag(b.subarray(-16));return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]);
}
function transferService({app,window,dialog,scan,catalog,mediaExt}){
 const files=new Map(),pending=new Map();
 let server,timer,peer='',secret,serial=0;
 function disconnect(){
  clearTimeout(timer);
  if(server){server.close();server.closeAllConnections();server=null}
  peer='';secret=null;serial=0;
  for(const row of pending.values()){clearTimeout(row.timer);row.fail(Error('连接已关闭'))}pending.clear();
 }
 function arm(){
  clearTimeout(timer);timer=setTimeout(()=>{disconnect();window()?.webContents.send('link-message',{expired:true})},300000);
 }
 function ask(req){
  return new Promise((resolve,reject)=>{
   const token=crypto.randomUUID();
   const timer=setTimeout(()=>{pending.delete(token);reject(Error('请求超时'))},55000);
   pending.set(token,{timer,resolve,fail:reject});
   window()?.webContents.send('link-message',{token,req});
  });
 }
 async function linkJob(op,data={}){
  if(op==='reply'){
   const entry=pending.get(data.token);
   if(entry){clearTimeout(entry.timer);entry.resolve(data.response);pending.delete(data.token)}return;
  }
  if(op==='stop'){disconnect();return}
  if(op!=='start')throw Error('未知操作');
  disconnect();
  const hosts=Object.entries(os.networkInterfaces()).flatMap(([name,rows])=>rows.filter(x=>!x.internal&&x.family==='IPv4'&&isLAN(x.address)).map(x=>({name,ip:x.address})));
  hosts.sort((a,b)=>Number(/virtual|vethernet|vmware|wsl|tunnel/i.test(a.name))-Number(/virtual|vethernet|vmware|wsl|tunnel/i.test(b.name)));
  if(!hosts.length)throw Error('请连接到局域网，或选择离线随身包。');
  const ip=hosts.find(x=>x.ip===data.ip)?.ip||hosts[0].ip;
  const key=secret=crypto.randomBytes(32);
  const srv=server=http.createServer({requestTimeout:60000,maxHeaderSize:4096},async(req,res)=>{
   try{
    if(secret!==key||req.method!=='POST'||req.url!=='/carry'||!isLAN(req.socket.remoteAddress)||!req.headers['content-length'])throw Error();
    const blobs=[];let total=0;
    for await(const chunk of req){total+=chunk.length;if(total>6500000)throw Error();blobs.push(chunk)}
    const {client,seq,request}=JSON.parse(unseal(key,Buffer.concat(blobs)).toString('utf8'));
    if(secret!==key||typeof client!=='string'||!client||client.length>80||peer&&peer!==client||seq!==serial+1||pending.size)throw Error();
    peer=client;serial=seq;arm();
    const response=await ask(request);
    const packet=seal(key,Buffer.from(JSON.stringify({seq,response})));
    res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':packet.length,'Cache-Control':'no-store'});res.end(packet);
   }catch{if(!res.headersSent)res.writeHead(403);res.end()}
  });
  srv.maxConnections=4;srv.setTimeout(65000);
  await new Promise((ok,fail)=>{srv.once('error',fail);srv.listen(0,ip,ok)});
  arm();
  return {code:`timbre:1:${ip}:${srv.address().port}:${key.toString('base64url')}`,ip,hosts};
 }
 async function abort(row){
  try{await row.handle.close()}catch{}
  await fsp.unlink(row.tmp).catch(()=>{});
 }
 async function fileJob(op,{token,name,format,bytes}={}){
  if(op==='start'||op==='receive'){
   if(files.size>=4)throw Error('请等待当前文件写入完成');
   const internal=op==='receive',id=crypto.randomUUID();
   if(!/^[a-z0-9]{2,6}$/i.test(format)||!(internal?mediaExt.test('.'+format):['wav','mp3','timbre'].includes(format)))throw Error('无法保存这种文件');
   const base=String(name||'Timbre').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,110);
   let dest;
   if(internal){
    const dir=path.join(app.getPath('userData'),'Carry');
    await fsp.mkdir(dir,{recursive:true});dest=path.join(dir,id+'.'+format);
   }else{
    const file=await dialog.showSaveDialog(window(),{title:format==='timbre'?'保存随身包':'导出音频',defaultPath:base+'.'+format,filters:[{name:format.toUpperCase(),extensions:[format]}]});
    if(file.canceled)return null;
    dest=file.filePath;
    if(!dest.toLowerCase().endsWith('.'+format))throw Error('请保留文件扩展名');
    for(const t of catalog.values())if(t.path.toLowerCase()===dest.toLowerCase())throw Error('请选择新文件，不能覆盖曲库中的原曲。');
   }
   const tmp=dest+'.'+id+'.part',handle=await fsp.open(tmp,'wx');
   files.set(id,{handle,tmp,dest,internal});return id;
  }
  const row=files.get(token);if(!row)throw Error('文件已关闭');
  if(op==='push'){
   if(!(bytes instanceof Uint8Array)||bytes.length>524288)throw Error('写入块无效');
   await row.handle.writeFile(bytes);return;
  }
  files.delete(token);
  if(op!=='finish')return abort(row);
  try{
   await row.handle.sync();await row.handle.close();await fsp.rename(row.tmp,row.dest);
   if(row.internal)return (await scan([row.dest],true)).items[0];
   return true;
  }catch(e){await abort(row);throw e}
 }
 function cleanup(){
  disconnect();for(const row of files.values()){try{fs.unlinkSync(row.tmp)}catch{}}files.clear();
 }
 return {fileJob,linkJob,cleanup};
}
module.exports={transferService,seal,unseal};
