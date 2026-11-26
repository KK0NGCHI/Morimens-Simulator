(function(){
 const I=window.MORIMENS_SOURCE_INDEX,R=window.MORIMENS_SOURCE_RECORDS,C=window.MORIMENS_CATALOG;
 const N=window.MORIMENS_EN_NAMES;
 const normal=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const keys={CRIT_RATE:'crit',CRIT_DMG:'critDmg',REALM_MASTERY:'mastery',DMG_AMP:'amp',ALIEMUS_REGEN:'aliemus',KEYFLARE_REGEN:'keyflare',SIGIL_YIELD:'sigil',DEATH_RESISTANCE:'resist'};
 const alias={'Heart of a Knight':"A Knight's Vow",'The Living Cage':'Living Cage','Compass to False North':'The Errant Compass'};
 const core=window.MORIMENS_CORE;
 const mapping={};
 for(const x of core){
  const name=alias[N[x.id]]||N[x.id];
  const source=(x.kind==='character'?I.awakeners:x.kind==='wheel'?I.wheels:[]).find(a=>normal(a.name)===normal(name));
  if(!source)continue;
  mapping[source.id]=x.id;
  const record=R[source.id]||source;
  C.details[x.id]={sourceId:source.id,source:record,role:source.type,skills:Object.values(R).filter(v=>v.kind==='skill'&&v.ownerAwakenerId===source.id),talents:Object.values(R).filter(v=>v.kind==='talent'&&v.ownerAwakenerId===source.id),enlightens:Object.values(R).filter(v=>v.kind==='enlighten'&&v.ownerAwakenerId===source.id)};
  x.sourceId=source.id;
 }
 const known=new Set(Object.keys(mapping));
 const added=[];
 for(const w of I.wheels.filter(x=>!known.has(x.id))){
  const rec=R[w.id],id='w_skey_'+w.id.replace('wheel-','');
  const image=window.MORIMENS_SOURCE_ICONS[w.id];
  const x={id,name:w.name,nameEn:w.name,kind:'wheel',rarity:w.rarity,mainStatType:C.stats.find(s=>s.id===keys[w.mainstatKey])?.name||'',img:image||'',sourceId:w.id,translationPending:true};
  added.push(x);N[id]=w.name;mapping[w.id]=id;C.details[id]={sourceId:w.id,source:rec,skills:[],talents:[],enlightens:[]};
 }
 window.MORIMENS_MASTER_ADDITIONS=[...(window.MORIMENS_MASTER_ADDITIONS||[]),...added];
 for(const set of C.sets){
  const rec=Object.values(R).find(v=>v.kind==='covenant'&&normal(v.name.replace(' Ritual',''))===normal(set.name.replace(' Ritual','')));
  if(!rec)continue;
  set.sourceRecord=rec;set.sourceId=rec.id;set.name=rec.name;
  set.source='https://skeydb.com'+rec.route.canonicalPath;
  set.sourceDate='2026-11-24';set.status='source-snapshot';
  set.six=rec.setEffects.find(v=>v.set===6)?.descriptionTemplate||'';
  set.img=window.MORIMENS_SOURCE_ICONS[rec.id]||'';
  // Template values are retained and resolved by the renderer; no inferred combat values.
 }
 C.sourceRevision=I.revision;C.version='2026-11-24-skeydb';C.importedWheels=added.map(x=>x.id);C.mapping=mapping;C.statKeys=keys;
})();
