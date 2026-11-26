(function(global){
 'use strict';
 function create(records){
  const contexts=new WeakMap(),patches=new WeakSet(),seen=new WeakSet();
  const object=value=>value!==null&&typeof value==='object';
  const ownArgs=row=>object(row?.descriptionArgs)&&!Array.isArray(row.descriptionArgs)?row.descriptionArgs:{};
  const hasLevel=row=>object(row)&&Object.prototype.hasOwnProperty.call(row,'maxLevel');
  function index(value,inheritedArgs={},inheritedLevel,patch=false){
   if(!object(value)||seen.has(value))return;
   seen.add(value);
   // Ordinary descriptions own their argument scope. Only patches inherit it.
   const independent=Object.prototype.hasOwnProperty.call(value,'descriptionTemplate')&&!patch;
   const args={...(independent?{}:inheritedArgs),...ownArgs(value)};
   const maxLevel=hasLevel(value)?value.maxLevel:independent?undefined:inheritedLevel;
   contexts.set(value,{args,maxLevel});
   if(patch)patches.add(value);
   for(const [key,child]of Object.entries(value))if(key!=='descriptionArgs')index(child,args,maxLevel,key==='patch');
  }
  index(records);
  function args(row,parent){
   if(!object(row))return {};
   if(parent!==undefined&&parent!==null)return {...args(parent),...ownArgs(row)};
   return patches.has(row)?contexts.get(row).args:ownArgs(row);
  }
  function maxLevel(row,parent){
   if(!object(row))return undefined;
   if(hasLevel(row))return row.maxLevel;
   if(parent!==undefined&&parent!==null)return maxLevel(parent);
   return patches.has(row)?contexts.get(row).maxLevel:undefined;
  }
  return {args,maxLevel};
 }
 if(typeof module==='object'&&module.exports)module.exports={create};
 else global.MorimensReferenceContext=create(global.MORIMENS_SOURCE_RECORDS||{});
})(typeof window!=='undefined'?window:globalThis);
