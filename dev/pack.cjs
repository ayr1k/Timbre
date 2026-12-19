
const fs=require('node:fs'),path=require('node:path');
const {createPackage}=require('@electron/asar');
const {NtExecutable,NtExecutableResource,Resource,Data}=require('resedit');
const qa=process.argv.includes('--qa'),name=qa?'Timbre QA':'Timbre',runtime='build/electron45.8.2';
const version=require('../package.json').version,parts=version.split('.').map(Number);
const target=path.resolve(qa?'build/qa-win':'build/Timbre-'+version),base=path.resolve(qa?'build/qa-app':'build/final-app');

async function pack(){
 fs.mkdirSync(base+'/src',{recursive:true});fs.mkdirSync(target+'/resources',{recursive:true});
 if(!fs.existsSync(target+'/'+name+'.exe')){
  for(let f of fs.readdirSync(runtime))if(!['electron.exe','resources'].includes(f))fs.cpSync(runtime+'/'+f,target+'/'+f,{recursive:true});
  const exe=NtExecutable.from(fs.readFileSync(runtime+'/electron.exe'),{ignoreCert:true}),res=NtExecutableResource.from(exe);
  let icon=Data.IconFile.from(fs.readFileSync('src/timbre.ico'));
  let group=Resource.IconGroupEntry.fromEntries(res.entries)[0];console.log('Application icon',group?.id,group?.lang);
  Resource.IconGroupEntry.replaceIconsForResource(res.entries,group?.id||1,group?.lang||1033,icon.icons.map(i=>i.data));
  for(let vi of Resource.VersionInfo.fromEntries(res.entries)){
   vi.setFileVersion(...parts,0,1033);vi.setProductVersion(...parts,0,1033);
   vi.setStringValues({lang:1033,codepage:1200},{FileDescription:name,InternalName:name,OriginalFilename:name+'.exe',ProductName:'Timbre',CompanyName:'Timbre',LegalCopyright:'Timbre 2026. Electron project contributors.'});vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);fs.writeFileSync(target+'/'+name+'.exe',Buffer.from(exe.generate()));
 }
 for(let n of ['icon.png','tray.cjs','bounds.cjs','lyric-files.cjs','main.cjs','transfer.cjs','cover-search.cjs','artist-search.cjs','preload.cjs','index.html'])fs.copyFileSync('src/'+n,base+'/src/'+n);
 if(qa)fs.copyFileSync('tests/desktop.cjs',base+'/qa.cjs');
 fs.writeFileSync(base+'/package.json',JSON.stringify({name:qa?'timbre-qa':'timbre',productName:name,version,main:qa?'qa.cjs':'src/main.cjs'}));
 if(!qa)fs.writeFileSync(target+'/Quickstart.md',fs.readFileSync('README.md','utf8').split('## 构建与检查')[0].trim()+'\n');
 await createPackage(base,target+'/resources/app.asar');console.log(target+'/'+name+'.exe');
}
pack().catch(e=>{console.error(e);process.exitCode=1});
