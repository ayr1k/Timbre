
const {ipcRenderer:ipc,contextBridge,webUtils}=require('electron');
const api={};
for(const channel of ['fileJob','linkJob','boot','setupFolders','choose','aux','coverLookup','artistLookup','artistOpen','lyricRead','lyricWrite','lyricSearch','lyricFolder','convert','forget','show','action','export','disconnect'])api[channel]=(...args)=>ipc.invoke(channel,...args);
api.drop=files=>ipc.invoke('drop',files.map(file=>webUtils.getPathForFile(file)).filter(Boolean));
api.files=callback=>ipc.on('files',(_,data)=>callback(data));
api.warning=callback=>ipc.on('warning',(_,data)=>callback(data));
api.onLink=callback=>ipc.on('link-message',(_,msg)=>callback(msg));
api.platform=process.platform;
if(process.platform==='win32'){
 api.closeMode=value=>ipc.invoke('close-mode',value);
 api.nowPlaying=info=>ipc.invoke('now-playing',info);
 api.onDesktop=callback=>{ipc.on('desktop-command',(_,cmd)=>callback(cmd))};
}
contextBridge.exposeInMainWorld('native',api);
