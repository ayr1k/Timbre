
function newAction(a,id,key,e,t){
 if(['personQuery','pickPerson','pickRole','artistDetails','artistSettings','artistMore','artistSource','artistNote','artistPhoto','artistClear','artistAuto','artistReload'].includes(a)){
  artistAction(a,id).catch(warn);return true;
 }
 return gearAction(a,id,e)||setAction(a,id,key,e)||searchAction(a,id,t);
}
function restoreExtras(p,map){
 const out={};
 if(Array.isArray(p.sets)){
  const remap=old=>copySetFromBackup(old,map);
  const saved=p.sets.filter(x=>Array.isArray(x?.ids));
  out.sets=saved.map(remap);
  out.mixDraft=Array.isArray(p.mixDraft?.ids)?remap(p.mixDraft):null;
  const i=saved.findIndex(x=>x.id===p.mixDraft?.id);if(i>=0&&out.mixDraft)out.mixDraft.id=out.sets[i].id;
 }
 if(Array.isArray(p.gears)){
  const check=x=>x?.sound&&Array.isArray(x.sound.eq)&&x.sound.eq.length===10&&x.sound.eq.every(n=>Number.isFinite(n)&&Math.abs(n)<=12)&&Number.isFinite(x.sound.pre)&&Number.isFinite(x.sound.balance);
  out.gears=p.gears.filter(check).map(x=>({id:uid(),name:String(x.name||'耳机').slice(0,110),note:String(x.note||'').slice(0,110),device:'',output:'系统默认输出',
   sound:{eq:x.sound.eq,pre:clip(x.sound.pre,-18,10),balance:clip(x.sound.balance,-100,100),eqOn:!!x.sound.eqOn,limit:!!x.sound.limit},
   plans:Array.isArray(x.plans)?x.plans.filter(check).map(v=>({id:uid(),name:String(v.name||'听感方案').slice(0,110),sound:{eq:v.sound.eq,pre:clip(v.sound.pre,-18,10),balance:clip(v.sound.balance,-100,100),eqOn:!!v.sound.eqOn,limit:!!v.sound.limit}})):[],
   values:Array.isArray(x.values)&&x.values.length===4&&x.values.every(Number.isFinite)?x.values.map((v,i)=>clip(v,i?-4:-50,i?4:50)):undefined}));
  out.gear='';out.commonProfile=null;
 }
 return out;
}
D.addEventListener('compositionend',e=>{
 if(e.target.id==='find')e.target.dispatchEvent(new Event('input',{bubbles:true}));
});
