(function(global){
 'use strict';
 const KEY='morimens.dzone.v2', OLD='morimens.dzone.v05';
 const emptyDeck=i=>({id:i,name:`Deck ${String(i).padStart(2,'0')}`,stage:'',characters:Array.from({length:4},()=>({id:null,wheels:[null,null]})),key:null});
 const fresh=()=>({schemaVersion:3,catalogVersion:global.MORIMENS_CATALOG?.version||'2026-11-24-skeydb',decks:Array.from({length:5},(_,i)=>emptyDeck(i+1)),next:6,inventory:{},season:true,covenants:{presets:[]},notes:{}});
 const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const str=(x,n=10000)=>typeof x==='string'&&x.length<=n;
 const id=x=>x===null||(str(x,120)&&!['__proto__','prototype','constructor'].includes(x));
 const fail=m=>{throw new Error(m)};
 function normalizeSets(x){
  const expanded=[],usedIds=new Set(x.covenants.presets.map(p=>p.id));
  for(const p of x.covenants.presets){
   delete p.favorite;
   if(p.setId!==undefined&&(!str(p.setId,120)||!str(p.customSet??'',200)))fail('프리셋 세트 정보가 올바르지 않습니다.');
   const groups=new Map();
   p.pieceIds.forEach((key,i)=>{const part=x.covenants.pieces[key];if(!part)return;const k=JSON.stringify([part.setId,part.setId?'':part.customSet]);if(!groups.has(k))groups.set(k,Array(6).fill(null));groups.get(k)[i]=key;});
   if(!groups.size){p.setId=p.setId||'';p.customSet=p.customSet||'';expanded.push(p);continue;}
   let index=0;
   for(const [key,parts]of groups){
    const [setId,customSet]=JSON.parse(key),copy=index===0?p:{...p};
    if(index){let n=index,candidate;do{candidate=p.id.slice(0,105)+'_set_'+n++}while(usedIds.has(candidate));copy.id=candidate;usedIds.add(candidate);copy.name=(p.name+' '+(index+1)).slice(0,200);}
    copy.setId=setId;copy.customSet=customSet;copy.pieceIds=parts;expanded.push(copy);index++;
   }
  }
  x.covenants.presets=expanded;
  return x;
 }
 function validateV2(x){
  if(!plain(x)||x.schemaVersion!==2)fail('지원하지 않는 백업 형식입니다.');
  if(!Array.isArray(x.decks)||x.decks.length<1||x.decks.length>100)fail('덱 개수가 올바르지 않습니다.');
  const deckIds=new Set();
  for(const d of x.decks){
   if(!plain(d)||!Number.isSafeInteger(d.id)||d.id<1||deckIds.has(d.id)||!str(d.name,200)||!str(d.stage,500)||!id(d.key)||!Array.isArray(d.characters)||d.characters.length!==4)fail('덱 구조가 올바르지 않습니다.');
   deckIds.add(d.id);
   for(const m of d.characters)if(!plain(m)||!id(m.id)||!Array.isArray(m.wheels)||m.wheels.length!==2||!m.wheels.every(id))fail('슬롯 구조가 올바르지 않습니다.');
  }
  if(!plain(x.inventory)||Object.keys(x.inventory).length>10000)fail('보유 정보가 올바르지 않습니다.');
  for(const [k,v]of Object.entries(x.inventory))if(!id(k)||!plain(v)||typeof v.owned!=='boolean'||!Number.isInteger(v.exalt)||v.exalt<0||v.exalt>15)fail('보유 계령 값이 올바르지 않습니다.');
  if(!plain(x.covenants)||!plain(x.covenants.pieces)||!Array.isArray(x.covenants.presets)||Object.keys(x.covenants.pieces).length>10000||x.covenants.presets.length>1000)fail('비밀계약 구조가 올바르지 않습니다.');
  const checkStat=s=>plain(s)&&str(s.statId,120)&&(s.value===null||(typeof s.value==='number'&&Number.isFinite(s.value)&&s.value>=0));
  for(const [k,p] of Object.entries(x.covenants.pieces)){
   if(!id(k)||!plain(p)||p.id!==k||!Number.isInteger(p.slot)||p.slot<1||p.slot>6||!str(p.setId,120)||!['owned','planned'].includes(p.status)||!checkStat(p.mainStat)||!Array.isArray(p.subStats)||p.subStats.length>20||!p.subStats.every(checkStat)||!str(p.note))fail('파츠 정보가 올바르지 않습니다.');
   if(p.upgradeLevel!==null&&(!Number.isInteger(p.upgradeLevel)||p.upgradeLevel<0||p.upgradeLevel>999))fail('강화 단계가 올바르지 않습니다.');
   if(!checkStat(p.target)||!str(p.customSet,200))fail('목표 옵션 또는 세트 정보가 올바르지 않습니다.');
  }
  const presetIds=new Set();
  for(const p of x.covenants.presets){
   if(!plain(p)||!id(p.id)||!p.id||presetIds.has(p.id)||!str(p.name,200)||!str(p.note)||!str(p.tags,500)||!Array.isArray(p.pieceIds)||p.pieceIds.length!==6)fail('프리셋 정보가 올바르지 않습니다.');
   presetIds.add(p.id);
   p.pieceIds.forEach((k,i)=>{if(k!==null&&(!id(k)||!Object.hasOwn(x.covenants.pieces,k)||x.covenants.pieces[k].slot!==i+1))fail('프리셋의 파츠 연결이 올바르지 않습니다.');});
  }
  if(!plain(x.notes)||Object.keys(x.notes).length>10000||Object.values(x.notes).some(v=>!str(v)))fail('메모가 올바르지 않습니다.');
  x.next=Math.max(...x.decks.map(d=>d.id))+1;
  return normalizeSets(x);
 }
 function upgradeV2(original){
  const archive=JSON.parse(JSON.stringify(original)),old=validateV2(original),rules=global.MorimensCovenantRules;
  const presets=old.covenants.presets.map(p=>({id:p.id,name:p.name,setId:p.setId||'',customSet:p.customSet||'',note:p.note,createdAt:p.createdAt||'',updatedAt:p.updatedAt||'',parts:p.pieceIds.map((id,i)=>{
   const prev=old.covenants.pieces[id],part=rules.blankPart(i+1);if(!prev)return part;
   part.upgradeLevel=Number.isInteger(prev.upgradeLevel)&&prev.upgradeLevel>=0&&prev.upgradeLevel<=12?prev.upgradeLevel:null;
   part.mainStat.statId=global.MORIMENS_CATALOG?.slotPools[i]?.includes(prev.mainStat.statId)?prev.mainStat.statId:'';
   part.subStats=Array.from({length:3},(_,j)=>{const raw=prev.subStats[j],sub=rules.blankSub();if(raw&&Object.hasOwn(rules.subValues,raw.statId)){sub.statId=raw.statId;sub.rank=rules.inferRank(raw.statId,raw.value)}return sub});
   if(prev.note)part.note=prev.note;
   return part;
  })}));
  return {...old,schemaVersion:3,covenants:{presets},legacyV2:archive};
 }
 function validate(x){
  if(x?.schemaVersion===2)return validate(upgradeV2(x));
  if(!plain(x)||x.schemaVersion!==3)fail('지원하지 않는 백업 형식입니다.');
  // Validate the unchanged deck/collection portion using the earlier schema.
  const bridge={...x,schemaVersion:2,covenants:{pieces:{},presets:[]}};validateV2(bridge);x.next=bridge.next;
  if(!plain(x.covenants)||!Array.isArray(x.covenants.presets)||x.covenants.presets.length>6000)fail('프리셋 구조가 올바르지 않습니다.');
  const rules=global.MorimensCovenantRules,used=new Set(),validStat=k=>k===''||Object.hasOwn(rules.subValues,k),rank=n=>n===null||(Number.isInteger(n)&&n>=1&&n<=8);
  for(const p of x.covenants.presets){
   if(!plain(p)||!id(p.id)||!p.id||used.has(p.id)||!str(p.name,200)||!str(p.note)||!str(p.setId,120)||!str(p.customSet,200)||!Array.isArray(p.parts)||p.parts.length!==6)fail('프리셋 정보가 올바르지 않습니다.');
   used.add(p.id);
   p.parts.forEach((part,i)=>{
    if(!plain(part)||part.slot!==i+1||!(part.upgradeLevel===null||(Number.isInteger(part.upgradeLevel)&&part.upgradeLevel>=0&&part.upgradeLevel<=12))||!plain(part.mainStat)||!validStat(part.mainStat.statId)||!Array.isArray(part.subStats)||part.subStats.length!==3)fail('파츠의 단계 또는 옵션 개수가 올바르지 않습니다.');
    if(part.mainStat.statId&&!global.MORIMENS_CATALOG?.slotPools[i]?.includes(part.mainStat.statId))fail('이 파츠에서 선택할 수 없는 주 옵션입니다.');
    for(const sub of part.subStats){if(!plain(sub)||!validStat(sub.statId)||!rank(sub.rank)||(!sub.statId&&sub.rank!==null)||!plain(sub.target)||!validStat(sub.target.statId)||!rank(sub.target.rank)||(!sub.target.statId&&sub.target.rank!==null))fail('부 옵션과 목표의 단계는 1~8이어야 합니다.');}
    if(part.note!==undefined&&!str(part.note))fail('파츠 메모가 올바르지 않습니다.');
   });
  }
  return x;
 }
 function migrate(old){
  const x=fresh();
  if(!plain(old)||!Array.isArray(old.decks))return x;
  const ids=new Set();x.decks=[];
  for(const raw of old.decks.slice(0,100)){
   if(!plain(raw))continue;
   let n=Number(raw.id);if(!Number.isSafeInteger(n)||n<1||ids.has(n))n=Math.max(0,...ids)+1;
   ids.add(n);const d=emptyDeck(n);d.name=String(raw.name||d.name).slice(0,200);d.stage=String(raw.stage||'').slice(0,500);d.key=id(raw.key)?raw.key:null;
   d.characters=d.characters.map((m,i)=>{const r=raw.characters?.[i];return {id:id(r?.id)?r.id:null,wheels:[0,1].map(j=>id(r?.wheels?.[j])?r.wheels[j]:null)}});
   x.decks.push(d);
  }
  if(!x.decks.length)x.decks=fresh().decks;
  for(const [k,v]of Object.entries(plain(old.inventory)?old.inventory:{}))if(id(k)&&plain(v))x.inventory[k]={owned:!!v.owned,exalt:Math.max(0,Math.min(15,Math.trunc(Number(v.exalt)||0)))};
  return validate(x);
 }
 let data=fresh(),warning='',blocked=false;
 try{
  const raw=localStorage.getItem(KEY);
  if(raw){try{const parsed=JSON.parse(raw);data=validate(parsed);if(parsed.schemaVersion===2)localStorage.setItem(KEY,JSON.stringify(data))}catch(e){blocked=true;warning='기존 v2 저장값을 읽지 못했습니다. 원본은 보존했습니다. 백업 복원 후 저장할 수 있습니다.'}}
  else {const legacy=localStorage.getItem(OLD);if(legacy){data=migrate(JSON.parse(legacy));localStorage.setItem(KEY,JSON.stringify(data));}}
 }catch(e){warning='브라우저 저장소를 사용할 수 없습니다. 현재 작업은 전체 백업으로 보존하십시오.';}
 function save(){if(blocked)fail(warning);localStorage.setItem(KEY,JSON.stringify(data));}
 global.MorimensStore={
  key:KEY,warning,validate,migrate,fresh,
  base:()=>data,
  snapshot:()=>JSON.parse(JSON.stringify(data)),
  updateBase:b=>{Object.assign(data,b);save()},
  save,
  restore:obj=>{const next=validate(JSON.parse(JSON.stringify(obj)));localStorage.setItem(KEY,JSON.stringify(next));data=next;blocked=false;},
 };
})(typeof window!=='undefined'?window:globalThis);
