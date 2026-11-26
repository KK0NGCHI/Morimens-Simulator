import type {Catalog, Preset, Progression, StatId, RecordState} from '../types.ts';
import {STAT_IDS} from '../types.ts';
import {actorForUI} from '../catalog.ts';
import {wheelMainValue} from '../wheel.ts';
import {calculateCovenant, mainValue, subValue} from '../covenant.ts';
import {validateRecordedGrowth} from '../growth.ts';
export type SimStatId = 'CON'|'ATK'|'DEF'|StatId;
export const SIM_STATS:SimStatId[]=['CON','ATK','DEF',...STAT_IDS];
export const SUB_KEYS:Record<StatId,string>={crit:'CritRate',critDmg:'CritDamage',mastery:'RealmMastery',amp:'DamageAmplification',aliemus:'AliemusRegen',keyflare:'KeyflareRegen',sigil:'SigilYield',resist:'DeathResistance'};
const WHEEL_KEYS:Record<string,StatId>={CRIT_RATE:'crit',CRIT_DMG:'critDmg',REALM_MASTERY:'mastery',DMG_AMP:'amp',ALIEMUS_REGEN:'aliemus',KEYFLARE_REGEN:'keyflare',SIGIL_YIELD:'sigil',DEATH_RESISTANCE:'resist'};
export const unit=(id:SimStatId)=>['crit','critDmg','amp','sigil','resist'].includes(id)?'%':'';
export interface SimWheel {id:string;exalt:number}
export interface SimInput {actorId:string;progression:Progression;exalt:number;wheels:[SimWheel|null,SimWheel|null];preset:Preset|null;bond:boolean;environment:'normal'|'astral-reign'}
export interface Contribution {source:string;value:number;confidence:'source-recorded'|'cross-checked';reference:string}
export interface StatResult {knownValue:number|null;totalValue:number|null;unit:string;status:'partial'|'complete';contributions:Contribution[]}
export interface SimResult {stats:Record<SimStatId,StatResult>;issues:string[];unresolved:string[];skillModifiers:{id:string;knownValue:number|null;unit:string;description:string}[];catalogVersion:string;ruleVersion:string}
const integer=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const row=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const round=(v:number)=>Number(v.toFixed(8));
export function primaryBase(base:number,level:number,growth:number):number {if(!finite(base)||!finite(growth)||!integer(level,1,90))throw Error('invalid_primary_inputs');const v=(base+level)*growth;return Math.ceil(v-1e-9);}
export function validateSim(input:SimInput,catalog:Catalog):string[]{
 const issues:string[]=[];if(!actorForUI(catalog,input.actorId))issues.push('각성체를 다시 선택하십시오.');
 if(input.progression.level!==null&&!integer(input.progression.level,1,90))issues.push('레벨은 1~90입니다.');
 if(!integer(input.exalt,0,15))issues.push('계령은 0~15입니다.');
 try{validateRecordedGrowth(input.actorId,input.progression,catalog);}catch{issues.push('특성 또는 스킬 레벨이 유효하지 않습니다.');}
 const w=input.wheels.filter((x):x is SimWheel=>!!x);
 if(w.some(x=>catalog.items[x.id]?.kind!=='wheel'||!integer(x.exalt,0,15)))issues.push('명륜 또는 계령이 유효하지 않습니다.');
 if(w.length===2&&w[0].id===w[1].id)issues.push('동일 명륜 중복 장착 불가');
 if(w.length===2&&w.every(x=>catalog.items[x.id]?.rarity==='SSR'&&x.exalt<15))issues.push('SSR 명륜 2장 중 하나는 계령 15여야 합니다.');
 if(input.preset){const p=input.preset;if(p.parts.length!==6||new Set(p.parts.map(x=>x.slot)).size!==6||p.parts.some(x=>!integer(x.slot,1,6)||x.subStats.length!==3||(x.mainStat.statId&&(!catalog.slotPools[x.slot-1]?.includes(x.mainStat.statId)||mainValue(x.mainStat.statId,x.upgradeLevel)===null))||x.subStats.some(s=>s.statId&&subValue(s.statId,s.rank)===null)))issues.push('비밀계약 파츠 또는 옵션 수치가 유효하지 않습니다.');}
 return issues;
}
// Known portions only. No unverified passive, progression or set rule is silently zeroed.
export function calculateSim(input:SimInput,catalog:Catalog):SimResult {
 const stats=Object.fromEntries(SIM_STATS.map(id=>[id,{knownValue:null,totalValue:null,unit:unit(id),status:'partial',contributions:[]} as StatResult])) as Record<SimStatId,StatResult>;
 const result:SimResult={stats,issues:validateSim(input,catalog),unresolved:[],skillModifiers:[],catalogVersion:catalog.version,ruleVersion:'partial-1'};
 const add=(id:SimStatId,source:string,value:number,reference:string,confidence:Contribution['confidence']='source-recorded')=>{if(!finite(value))return;const s=stats[id];s.knownValue=round((s.knownValue??0)+value);s.contributions.push({source,value,reference,confidence});};
 if(result.issues.length)return result;
 const actor=actorForUI(catalog,input.actorId)!;
 for(const id of ['CON','ATK','DEF'] as const){const g=row(actor.statScaling)[id],b=actor.primaryScalingBase;if(input.progression.level!==null&&finite(g)&&finite(b))add(id,'무보정 기초 성장',primaryBase(b,input.progression.level,g),actor.id,'cross-checked');else result.unresolved.push(`${id}: 레벨 또는 성장 자료 없음`);}
 for(const id of STAT_IDS){const v=row(actor.substatsLv1)[SUB_KEYS[id]];if(finite(v))add(id,'원본 Lv.1 기준값',v,actor.id);else result.unresolved.push(`${id}: 초기값 없음`);}
 result.unresolved.push('계령별 세부 스탯 증가 시점 및 초기값 중복 검증 필요','기초 능력치 잠재력 및 기타 특성의 보정식 검증 필요');
 if(input.environment==='astral-reign')result.unresolved.push('영혼 단련 적용 환경: 실제 보정식 미검증');
 for(const [i,w] of input.wheels.entries()){if(!w)continue;const item=catalog.items[w.id],sid=item.sourceId||'',key=catalog.wheelSources[sid]?.mainstatKey,id=WHEEL_KEYS[key],v=wheelMainValue(sid,w.exalt,catalog);if(id&&v&&v.unit===unit(id))add(id,`명륜 ${i+1} 주 옵션`,v.value,sid);else result.unresolved.push(`${w.id}: 주 옵션 또는 단위 확인 필요`);result.unresolved.push(`${w.id}: 명륜 성능 효과의 상시/조건부 보정 미검증`);}
 if(input.preset){const p=input.preset;const context:RecordState={decks:[],inventory:{[input.actorId]:{owned:true,exalt:input.exalt}},covenants:{presets:[{...p,status:'owned'}]},bonds:input.bond?{[p.id]:input.actorId}:{}};const totals=calculateCovenant(p,{data:context,catalog,forCharacterId:input.actorId});for(const [source,vector] of [['비밀계약 주 옵션',totals.mainBase],['비밀계약 부 옵션',totals.subCurrent],['결속 증가분',totals.bondBonus]] as const)for(const id of STAT_IDS){const v=vector[id];if(v!==undefined&&v!==0)add(id,source,v,p.id);}result.unresolved.push('비밀계약 세트 효과의 스탯 보정 미검증');}
 // These are explicitly provisional contributions, not verified totals.
 if(catalog.records['enlighten.doresain.feasts-overture']?.ownerAwakenerId===actor.id&&input.exalt>=1){const v=stats.critDmg.knownValue;if(v!==null)add('crit','식전 의례 (확인된 부분합 기준)',round(v*.1),'enlighten.doresain.feasts-overture');result.unresolved.push('식전 의례: 최종 크리티컬 피해의 미확인 기여량 제외');}
 if(catalog.records['talent.caecus.rebellious-spikes']?.ownerAwakenerId===actor.id){result.skillModifiers.push({id:'talent.caecus.rebellious-spikes',knownValue:stats.sigil.knownValue,unit:'%p',description:'기본 타격 반격 계수 증가 (확인된 부분합 기준)'});result.unresolved.push('반항의 가시: 최종 검은 인장 드롭 미확인 기여량 제외');}
 return result;
}
