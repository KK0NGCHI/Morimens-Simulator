import {STAT_IDS} from '../domain/types.ts';
import type {Catalog,PlannerV4,Json} from '../domain/types.ts';
import {enforceFixedGrowth,integer,validateRecordedGrowth} from '../domain/growth.ts';
import {actorForUI} from '../domain/catalog.ts';
import {emptyDeck} from '../domain/deck-rules.ts';
import {ensure} from './errors.ts';

export const STORE_KEY='morimens.dzone.v2',OLD_KEY='morimens.dzone.v05';
export const plain=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export const text=(v:unknown,max=10000):v is string=>typeof v==='string'&&v.length<=max;
export const validId=(v:unknown):v is string=>text(v,240)&&v.length>0&&!['__proto__','prototype','constructor'].includes(v);
export function assertJson(value:unknown,depth=0):asserts value is Json {
  ensure(depth<=64,'json_depth');
  if(value===null||typeof value==='string'||typeof value==='boolean')return;
  if(typeof value==='number'){ensure(Number.isFinite(value),'nonfinite_number');return;}
  ensure(Array.isArray(value)||plain(value),'json_value');
  for(const [key,child]of Object.entries(value)){ensure(!['__proto__','constructor','prototype'].includes(key),'unsafe_key');assertJson(child,depth+1);}
}
export function fresh(catalogVersion:string,now:string):PlannerV4 {
  return {schemaVersion:4,format:'morimens.planner',formatRevision:1,catalogVersion,revision:0,commitId:'uncommitted',parentCommitId:null,updatedAt:now,decks:Array.from({length:5},(_,i)=>emptyDeck(i+1)),next:6,inventory:{},season:true,covenants:{presets:[]},bonds:{},notes:{},orphans:[],extensions:{},archiveRefs:[],migration:{from:'fresh',migratedAt:now,sourceDigest:null,recoveryId:null,warnings:[]}};
}
export function validateCanonical(input:unknown,catalog:Catalog):asserts input is PlannerV4 {
  assertJson(input);ensure(plain(input),'state_object');const x=input as unknown as PlannerV4;
  ensure(x.schemaVersion===4&&x.format==='morimens.planner'&&x.formatRevision===1,'unsupported_format');
  ensure(text(x.catalogVersion,240)&&Number.isSafeInteger(x.revision)&&x.revision>=0&&validId(x.commitId)&&(x.parentCommitId===null||validId(x.parentCommitId))&&text(x.updatedAt,100),'metadata');
  ensure(Array.isArray(x.decks)&&x.decks.length>=5&&x.decks.length<=100,'deck_count');
  const decks=new Set<number>();let maximum=0;
  for(const d of x.decks){ensure(plain(d)&&Number.isSafeInteger(d.id)&&d.id>0&&!decks.has(d.id)&&text(d.name,200)&&text(d.stage,500),'deck_shape');decks.add(d.id);maximum=Math.max(maximum,d.id);
    ensure(d.key===null||validId(d.key),'deck_key');ensure(Array.isArray(d.characters)&&d.characters.length===4,'member_count');
    for(const m of d.characters)ensure(plain(m)&&(m.id===null||validId(m.id))&&(m.covenant===undefined||m.covenant===null||validId(m.covenant))&&Array.isArray(m.wheels)&&m.wheels.length===2&&m.wheels.every(id=>id===null||validId(id)),'member_shape');
  }
  ensure(Number.isSafeInteger(x.next)&&x.next>maximum&&typeof x.season==='boolean','deck_next');
  ensure(plain(x.inventory)&&Object.keys(x.inventory).length<=10000,'inventory_shape');
  for(const [id,v]of Object.entries(x.inventory)) {
    ensure(validId(id)&&plain(v)&&typeof v.owned==='boolean'&&integer(v.exalt,0,15),'inventory_entry');
    if(catalog.items[id]?.kind==='key')ensure(v.exalt===0,'key_exalt');
    if(v.progression!==undefined){const p=v.progression;
      ensure(plain(p)&&(p.level===null||integer(p.level,1,90))&&plain(p.talents)&&plain(p.skills),'progression_shape');
      for(const [field,values]of Object.entries({talents:p.talents,skills:p.skills}))for(const [rid,level]of Object.entries(values)) {
        ensure(validId(rid)&&plain(level)&&integer(level.value,0,Number.MAX_SAFE_INTEGER)&&['recorded','fixed'].includes(level.state),'recorded_level_shape');
        if(level.state==='fixed')ensure(field==='talents'&&level.value===5&&'reason'in level&&level.reason==='limited-potential','fixed_level_shape');
      }
      if(actorForUI(catalog,id))validateRecordedGrowth(id,p,catalog);
      else ensure(!catalog.items[id]||catalog.items[id].kind==='character','progression_wrong_kind');
    }
    if(v.owned&&enforceFixedGrowth(id,undefined,catalog))ensure(v.progression!==undefined,'limited_potential_missing');
  }
  ensure(plain(x.covenants)&&Array.isArray(x.covenants.presets)&&x.covenants.presets.length<=6000,'preset_count');
  const presets=new Set<string>(),stat=(s:unknown)=>s===''||STAT_IDS.includes(s as typeof STAT_IDS[number]);
  for(const p of x.covenants.presets){ensure(plain(p)&&validId(p.id)&&!presets.has(p.id)&&text(p.name,200)&&text(p.note)&&text(p.setId,240)&&text(p.customSet,200)&&['owned','planned','unclassified'].includes(p.status),'preset_shape');presets.add(p.id);
    ensure((p.createdAt===null||text(p.createdAt,100))&&(p.updatedAt===null||text(p.updatedAt,100))&&Array.isArray(p.parts)&&p.parts.length===6,'preset_parts');
    p.parts.forEach((part,i)=>{ensure(plain(part)&&part.slot===i+1&&(part.upgradeLevel===null||integer(part.upgradeLevel,0,12))&&plain(part.mainStat)&&stat(part.mainStat.statId)&&text(part.note)&&(part.bonded===undefined||typeof part.bonded==='boolean')&&Array.isArray(part.subStats)&&part.subStats.length===3,'part_shape');
      if(part.mainStat.statId)ensure(catalog.slotPools[i]?.includes(part.mainStat.statId),'main_stat_pool');
      for(const s of part.subStats)for(const entry of [s,s?.target])ensure(plain(entry)&&stat(entry.statId)&&(entry.rank===null||integer(entry.rank,1,8))&&(entry.statId!==''||entry.rank===null),'sub_option_shape');
    });
  }
  ensure(plain(x.bonds),'bond_shape');const owners=new Set<string>();
  for(const [pid,owner]of Object.entries(x.bonds)){ensure(validId(pid)&&validId(owner)&&!owners.has(owner),'duplicate_bond');owners.add(owner);
    const p=x.covenants.presets.find(p=>p.id===pid);
    // Missing records are preserved, not silently deleted after a catalog update.
    if(p)ensure(p.status==='owned','bond_requires_owned_preset');
    if(x.inventory[owner])ensure(x.inventory[owner].owned,'bond_requires_owned_actor');
    if(catalog.items[owner])ensure(catalog.items[owner].kind==='character','bond_wrong_kind');
  }
  ensure(plain(x.notes)&&Object.keys(x.notes).length<=10000&&Object.entries(x.notes).every(([k,v])=>validId(k)&&text(v)),'notes_shape');
  ensure(Array.isArray(x.orphans)&&plain(x.extensions)&&Array.isArray(x.archiveRefs),'archives_shape');
  for(const o of x.orphans)ensure(plain(o)&&validId(o.id)&&text(o.reason,500)&&text(o.location,1000)&&text(o.detectedCatalogVersion,240)&&Object.hasOwn(o,'original'),'orphan_shape');
  const refs=new Set<string>();for(const r of x.archiveRefs){ensure(plain(r)&&validId(r.id)&&!refs.has(r.id)&&/^[a-f0-9]{64}$/.test(r.sha256)&&Number.isSafeInteger(r.bytes)&&r.bytes>=0&&['legacyV2','orphans','source'].includes(r.kind),'archive_ref');refs.add(r.id);}
  ensure(x.archiveRefs.filter(r=>r.kind==='legacyV2').length<=1&&!(x.legacyV2!==undefined&&x.archiveRefs.some(r=>r.kind==='legacyV2')),'ambiguous_legacy_archive');
  ensure(plain(x.migration)&&text(x.migration.from,100)&&text(x.migration.migratedAt,100)&&(x.migration.sourceDigest===null||/^[a-f0-9]{64}$/.test(x.migration.sourceDigest))&&(x.migration.recoveryId===null||validId(x.migration.recoveryId))&&Array.isArray(x.migration.warnings)&&x.migration.warnings.every(v=>text(v,1000)),'migration_shape');
}
export function deepFreeze<T>(value:T):T {if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);for(const child of Object.values(value))deepFreeze(child);}return value;}
