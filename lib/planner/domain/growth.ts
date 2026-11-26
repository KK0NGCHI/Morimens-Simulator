import type {Catalog,EffectNode,LevelValue,Progression} from './types.ts';
import {actorForUI} from './catalog.ts';
import {createReferenceContext} from './reference-context.ts';

const contexts=new WeakMap<Catalog,ReturnType<typeof createReferenceContext>>();
export const FAMILIES={madness_omen:{min:1,max:12},soulforge_aptitude:{min:0,max:10},gnostic_potential:{min:0,max:5}} as const;
export type GrowthDescriptor={type:'fixed-effect';recordId:string;review?:string}
  |{type:'dependent-effect';recordId:string;sourceIds:string[];resolved:false}
  |{type:'leveled';recordId:string;family?:string;min:number;max:number;lockedLevel?:5};
export const integer=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
export function describeGrowth(row:EffectNode,catalog:Catalog,parent?:EffectNode):GrowthDescriptor {
  const recordId=row.id||parent?.id||'';
  if(row.kind==='enlighten') {
    const args=row.descriptionArgs||{};
    if(Object.values(args).some(a=>a.kind==='scaling'&&a.values.length>1))return {type:'dependent-effect',recordId,sourceIds:Object.values(catalog.records).filter(r=>r.kind==='skill'&&r.upgrades?.some(u=>u.upgraderId===row.id)).map(r=>r.id!),resolved:false};
    return {type:'fixed-effect',recordId};
  }
  if(row.kind==='talent'&&row.family&&Object.hasOwn(FAMILIES,row.family)) {
    const bounds=FAMILIES[row.family as keyof typeof FAMILIES];
    const fixed=row.family==='gnostic_potential'&&catalog.actors[row.ownerAwakenerId||'']?.availabilityType?.startsWith('LIMITED_');
    return {type:'leveled',recordId,family:row.family,...bounds,...(fixed?{lockedLevel:5 as const}:{})};
  }
  let context=contexts.get(catalog);if(!context){context=createReferenceContext(catalog.records);contexts.set(catalog,context);}
  const args=context.args(row,parent);
  const max=Math.max(context.maxLevel(row,parent)||1,...Object.values(args).map(a=>a.kind==='scaling'?a.values.length:1));
  if(row.kind==='talent'&&row.family==='passive'&&max<=1)return {type:'fixed-effect',recordId};
  if(!['skill','talent'].includes(row.kind||'')&&parent===undefined)return {type:'fixed-effect',recordId};
  if(max<=1)return {type:'fixed-effect',recordId,...(Object.values(args).some(a=>a.kind==='linear')?{review:'linear_without_level_metadata'}:{})};
  if(row.kind==='skill'&&max!==6)return {type:'fixed-effect',recordId,review:'skill_range_requires_review'};
  return {type:'leveled',recordId,min:1,max:row.kind==='skill'?6:max};
}
export function normalizeGrowth(row:EffectNode,n:unknown,catalog:Catalog):number|null {
  const d=describeGrowth(row,catalog);if(d.type!=='leveled')return null;
  return d.lockedLevel??(integer(n,d.min,d.max)?n:null);
}
export function enforceFixedGrowth(uiId:string,progression:Progression|undefined,catalog:Catalog):Progression|undefined {
  const actor=actorForUI(catalog,uiId);if(!actor?.availabilityType?.startsWith('LIMITED_'))return progression;
  const rows=Object.values(catalog.records).filter(r=>r.kind==='talent'&&r.ownerAwakenerId===actor.id&&r.family==='gnostic_potential');
  if(!rows.length)return progression;
  const result=structuredClone(progression||{level:null,talents:{},skills:{}});
  for(const row of rows)result.talents[row.id!]={state:'fixed',value:5,reason:'limited-potential'};
  return result;
}
export function validateRecordedGrowth(uiId:string,value:Progression,catalog:Catalog):void {
  const actor=actorForUI(catalog,uiId);if(!actor)throw Error('unknown_actor');
  if(value.level!==null&&!integer(value.level,1,90))throw Error('actor_level_range');
  for(const [field,kind]of [['talents','talent'],['skills','skill']]as const)for(const [id,v]of Object.entries(value[field])) {
    const row=catalog.records[id];if(!row)continue; // Existing unresolved records are preserved; commands reject new IDs.
    if(row.ownerAwakenerId!==actor.id||row.kind!==kind)throw Error('growth_owner_mismatch');
    const d=describeGrowth(row,catalog);
    if(d.type!=='leveled'||!integer(v.value,d.min,d.max))throw Error('growth_range');
    if(d.lockedLevel!==undefined&&(v.value!==5||v.state!=='fixed'))throw Error('limited_potential_fixed');
    if(v.state==='fixed'&&d.lockedLevel===undefined)throw Error('unexpected_fixed_growth');
  }
  const required=enforceFixedGrowth(uiId,undefined,catalog);
  if(required)for(const id of Object.keys(required.talents))if(value.talents[id]?.state!=='fixed'||value.talents[id]?.value!==5)throw Error('limited_potential_missing');
}

// New ownership records use actual minimum levels; historical records are not overwritten.
export function initialProgression(uiId:string,catalog:Catalog,old?:Progression):Progression|undefined {
 const actor=actorForUI(catalog,uiId);if(!actor)return old;const p=structuredClone(old||{level:1,talents:{},skills:{}});p.level??=1;
 for(const row of Object.values(catalog.records)){if(row.ownerAwakenerId!==actor.id||!row.id||!['talent','skill'].includes(row.kind||''))continue;const d=describeGrowth(row,catalog);if(d.type!=='leveled')continue;if(row.kind==='talent')p.talents[row.id]??=d.lockedLevel===5?{state:'fixed',value:5,reason:'limited-potential'}:{state:'recorded',value:d.min};else p.skills[row.id]??={state:'recorded',value:d.min};}
 return enforceFixedGrowth(uiId,p,catalog)||p;
}
