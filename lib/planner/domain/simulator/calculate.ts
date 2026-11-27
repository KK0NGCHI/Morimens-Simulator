import type {Catalog, Preset, Progression, StatId, RecordState} from '../types.ts';
import {STAT_IDS} from '../types.ts';
import {actorForUI} from '../catalog.ts';
import {wheelMainValue} from '../wheel.ts';
import {calculateCovenant, mainValue, subValue} from '../covenant.ts';
import {validateRecordedGrowth} from '../growth.ts';
import {actorRules,argValue} from './passive-rules.ts';
import type {SimContext} from './passive-rules.ts';
import {threePiece,sixPiece,covenantSetSource} from './set-rules.ts';
export type SimStatId = 'CON'|'ATK'|'DEF'|StatId;
export const SIM_STATS:SimStatId[]=['CON','ATK','DEF',...STAT_IDS];
export const SUB_KEYS:Record<StatId,string>={crit:'CritRate',critDmg:'CritDamage',mastery:'RealmMastery',amp:'DamageAmplification',aliemus:'AliemusRegen',keyflare:'KeyflareRegen',sigil:'SigilYield',resist:'DeathResistance'};
const WHEEL_KEYS:Record<string,StatId>={CRIT_RATE:'crit',CRIT_DMG:'critDmg',REALM_MASTERY:'mastery',DMG_AMP:'amp',ALIEMUS_REGEN:'aliemus',KEYFLARE_REGEN:'keyflare',SIGIL_YIELD:'sigil',DEATH_RESISTANCE:'resist'};
export const unit=(id:SimStatId)=>['crit','critDmg','amp','sigil','resist'].includes(id)?'%':'';
export interface SimWheel {id:string;exalt:number}
export interface SimInput {actorId:string;progression:Progression;exalt:number;wheels:[SimWheel|null,SimWheel|null];preset:Preset|null;bond:boolean;environment:'normal'|'astral-reign';context?:SimContext}
export interface Contribution {source:string;value:number;confidence:'source-recorded'|'cross-checked';reference:string}
export interface StatResult {knownValue:number|null;totalValue:number|null;unit:string;status:'partial'|'complete';contributions:Contribution[]}
export interface SimResult {stats:Record<SimStatId,StatResult>;issues:string[];unresolved:string[];skillModifiers:{id:string;knownValue:number|null;unit:string;description:string}[];catalogVersion:string;ruleVersion:string}
const integer=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const row=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const round=(v:number)=>Number(v.toFixed(8));
export function primaryBase(base:number,level:number,growth:number):number {if(!finite(base)||!finite(growth)||!integer(level,1,90))throw Error('invalid_primary_inputs');const v=(base+level)*growth;return Math.ceil(v-1e-9);}
export function validateSim(input:SimInput,catalog:Catalog):string[]{
 const issues:string[]=[];if(!actorForUI(catalog,input.actorId))issues.push('각성체를 다시 선택해 주세요.');
 if(input.progression.level!==null&&!integer(input.progression.level,1,90))issues.push('레벨은 1~90 범위로 입력해 주세요.');
 if(!integer(input.exalt,0,15))issues.push('계령은 0~15 범위로 입력해 주세요.');
 const c=input.context;if(c&&(c.cocoonTentacles!==undefined&&!integer(c.cocoonTentacles,0,10)||c.affinity!==undefined&&!integer(c.affinity,0,Number.MAX_SAFE_INTEGER)||c.lemurians!==undefined&&!integer(c.lemurians,0,3)||c.realm!==undefined&&!['off','mixed','pure'].includes(c.realm)||c.teamKeyflare!==undefined&&(!finite(c.teamKeyflare)||c.teamKeyflare<0)||c.sixPieceActive!==undefined&&typeof c.sixPieceActive!=='boolean'))issues.push('친밀도·세트·팀 조건 입력이 유효하지 않습니다.');
 try{validateRecordedGrowth(input.actorId,input.progression,catalog);}catch{issues.push('특성 또는 스킬 레벨이 유효하지 않습니다.');}
 const w=input.wheels.filter((x):x is SimWheel=>!!x);
 if(w.some(x=>catalog.items[x.id]?.kind!=='wheel'||!integer(x.exalt,0,15)))issues.push('명륜 또는 계령 값이 유효하지 않습니다.');
 if(w.length===2&&w[0].id===w[1].id)issues.push('같은 명륜은 중복 장착할 수 없습니다.');
 if(w.length===2&&w.every(x=>catalog.items[x.id]?.rarity==='SSR'&&x.exalt<15))issues.push('SSR 명륜을 2장 장착하려면 그중 1장의 계령이 15여야 합니다.');
 if(input.preset){const p=input.preset;if(p.parts.length!==6||new Set(p.parts.map(x=>x.slot)).size!==6||p.parts.some(x=>!integer(x.slot,1,6)||x.subStats.length!==3||(x.mainStat.statId&&(!catalog.slotPools[x.slot-1]?.includes(x.mainStat.statId)||mainValue(x.mainStat.statId,x.upgradeLevel)===null))||x.subStats.some(s=>s.statId&&subValue(s.statId,s.rank)===null)))issues.push('비밀계약 파츠 또는 옵션 수치가 유효하지 않습니다.');}
 return issues;
}
// Known portions only. No unverified passive, progression or set rule is silently zeroed.
export function calculateSim(input:SimInput,catalog:Catalog):SimResult {
 const stats=Object.fromEntries(SIM_STATS.map(id=>[id,{knownValue:null,totalValue:null,unit:unit(id),status:'partial',contributions:[]} as StatResult])) as Record<SimStatId,StatResult>;
 const result:SimResult={stats,issues:validateSim(input,catalog),unresolved:[],skillModifiers:[],catalogVersion:catalog.version,ruleVersion:'growth-passives-3'};
 const add=(id:SimStatId,source:string,value:number,reference:string,confidence:Contribution['confidence']='source-recorded')=>{if(!finite(value))return;const s=stats[id];s.knownValue=round((s.knownValue??0)+value);s.contributions.push({source,value,reference,confidence});};
 if(result.issues.length)return result;
 const actor=actorForUI(catalog,input.actorId)!;
 const talent=(family:string)=>Object.values(catalog.records).find(r=>r.ownerAwakenerId===actor.id&&r.kind==='talent'&&r.family===family);
 const potentialRow=talent('gnostic_potential'),soulRow=talent('soulforge_aptitude');
 const potential=potentialRow?.id?input.progression.talents[potentialRow.id]?.value:undefined;
 const soul=soulRow?.id?input.progression.talents[soulRow.id]?.value??null:null;
 const level=input.progression.level;
 const bonus=potential===undefined?null:argValue(potentialRow,'Arg1',potential);
 const soulBonus=input.environment==='astral-reign'&&soul!==null?argValue(soulRow,'Arg1',soul):0;
 const edify=level===null?null:Math.min(5,Math.floor((level-1)/10));
 if(bonus===null)result.unresolved.push('기초 능력치 잠재력 미입력');
 if(input.environment==='astral-reign'&&soul===null)result.unresolved.push('영혼 단련 레벨 미입력');
 if(edify===null)result.unresolved.push('레벨 미입력: 육성 성장분 제외');
 for(const id of ['CON','ATK','DEF'] as const){
   const g=row(actor.statScaling)[id],b=actor.primaryScalingBase;
   if(level!==null&&finite(g)&&finite(b)){
     const base=primaryBase(b,level,g);add(id,'무보정 기초 성장',base,actor.id,'cross-checked');
     // Potential is bonus levels, not an additional separate flat value.
     const grown=Math.ceil((b+level+(bonus??0))*g-1e-9);
     if(bonus!==null&&bonus!==0)add(id,'기초 능력치 잠재력',grown-base,potentialRow?.id||actor.id);
     if(soulBonus!==null&&soulBonus!==0)add(id,'영혼 단련',Math.ceil(grown*(1+soulBonus/100)-1e-9)-grown,soulRow?.id||actor.id);
   }else result.unresolved.push(id+': 레벨 또는 성장 자료 없음');
 }
 for(const id of STAT_IDS){
   const key=SUB_KEYS[id],v=row(actor.substatsLv1)[key],g=row(actor.substatScaling)[key];
   if(finite(v))add(id,'원본 Lv.1 기준값',v,actor.id);else result.unresolved.push(id+': 초기값 없음');
   if(finite(g)&&g!==0){
     if(edify!==null&&edify>0)add(id,'레벨 성장분',g*edify,actor.id);
     if(input.exalt>3)add(id,'계령 4~15 성장분',g*(input.exalt-3),actor.id);
   }else if(!finite(g))result.unresolved.push(id+': 성장 계수 없음');
 }
 for(const [i,w] of input.wheels.entries()){if(!w)continue;const item=catalog.items[w.id],sid=item.sourceId||'',key=catalog.wheelSources[sid]?.mainstatKey,id=WHEEL_KEYS[key],v=wheelMainValue(sid,w.exalt,catalog);if(id&&v&&v.unit===unit(id))add(id,`명륜 ${i+1} 주 옵션`,v.value,sid);else result.unresolved.push(`${w.id}: 주 옵션 또는 단위 확인 필요`);result.unresolved.push(`${w.id}: 명륜 성능 효과의 상시/조건부 보정 미검증`);}
 if(input.preset){const p=input.preset;const context:RecordState={decks:[],inventory:{[input.actorId]:{owned:true,exalt:input.exalt}},covenants:{presets:[{...p,status:'owned'}]},bonds:input.bond?{[p.id]:input.actorId}:{}};const totals=calculateCovenant(p,{data:context,catalog,forCharacterId:input.actorId});for(const [source,vector] of [['비밀계약 주 옵션',totals.mainBase],['비밀계약 부 옵션',totals.subCurrent],['결속 증가분',totals.bondBonus]] as const)for(const id of STAT_IDS){const v=vector[id];if(v!==undefined&&v!==0)add(id,source,v,p.id);}const sid=covenantSetSource(p,catalog);for(const id of STAT_IDS){const v=threePiece(p,catalog)[id];if(v!==undefined&&v!==0)add(id,'비밀계약 3세트',v,sid);}}
 actorRules(input,catalog,result,add,soul,soulRow);
 // Snapshot after character conversions. Six-piece effects are display-only
 // stat contributions and never feed character conversions or one another.
 if(input.preset){const p=input.preset,sid=covenantSetSource(p,catalog);const base=Object.fromEntries(STAT_IDS.map(id=>[id,stats[id].knownValue??0]));const bonus=sixPiece(p,catalog,base,input.context);for(const id of STAT_IDS){const v=bonus[id];if(v!==undefined&&v!==0)add(id,'비밀계약 6세트',v,sid);}}
 // The current model computes personal out-of-combat stats and documented
 // contributions. Unmodelled gear/set rules and battle effects are not zero.
 return result;
}
