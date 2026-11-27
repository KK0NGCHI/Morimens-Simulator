import type {Catalog, EffectNode, StatId} from '../types.ts';
import type {SimInput, SimStatId, Contribution, SimResult} from './calculate.ts';

export interface SimContext {
 edify?:number; // Legacy saved input; no longer used in calculations.
 cocoonTentacles?:number;
 sixPieceActive?:boolean;
 affinity?:number;
 lemurians?:number;
 realm?:'off'|'mixed'|'pure';
 teamKeyflare?:number;
}
type Add=(id:SimStatId,source:string,value:number,reference:string,confidence?:Contribution['confidence'])=>void;
type Modifier={stat:StatId;factor:number;description:string;unit?:string;offset?:number};
const m=(stat:StatId,factor:number,description:string,unit='%p',offset=0):Modifier=>({stat,factor,description,unit,offset});
// Values below are explicit per-point coefficients in the source record. Do not
// treat a card effect, relative multiplier, or battle resource as a global stat.
export const PASSIVE_MODIFIERS:Record<string,Modifier[]>={
 'talent.agrippa.seal-of-the-pact':[m('sigil',.5,'창백한 축복 기본 방어막 계수 증가'),m('sigil',1,'창백한 축복 기본 중독 계수 증가')],
 'talent.alva.dynamic-vision':[m('resist',.5,'기본 피해 증가','%')],
 'talent.aurita.happy-little-fairy':[m('aliemus',1,'전투 시작 촉수 피해 (광기 회복 기여)','% 공격력'),m('crit',1,'전투 시작 촉수 피해 (크리티컬 확률 기여)','% 공격력')],
 'talent.caecus.rebellious-spikes':[m('sigil',1,'기본 타격 반격 계수 증가')],
 'talent.casiah.master-of-magic':[m('mastery',.2,'마술 카니발 기본 피해 증가','%')],
 'talent.castor.cleansing-feathers':[m('amp',1,'기본 침식량 증가','%')],
 'talent.celeste.voyage-horn':[m('mastery',.5,'카드 사용 후 촉수 피해 보너스')],
 'talent.corposant.cinders':[m('resist',.2,'기본 피해 증가','%'),m('resist',.05,'방어막 증가','%')],
 'talent.doll.gnosis-deconstruction':[m('aliemus',.5,'외과 수술·등가 교환 체력 회복 효과 증가','%')],
 'talent.erica.external-power-source':[m('keyflare',.5,'전자기 폭발 임시 크리티컬 확률 증가'),m('keyflare',.5,'전자기 폭발 임시 크리티컬 피해 증가')],
 'talent.faint.secondary-swaddle':[m('resist',.2,'별의 요람·끝없는 별빛 반격 증가','%'),m('resist',2,'별의 요람 죽음 저항 한도 증가','%')],
 'talent.faros.homesick':[m('amp',.4,'잃어버린 렘리아 방어막 증가','%')],
 'talent.helot.pain-sigil':[m('amp',.3,'생존의 막다른 길 사용 턴 피해 증가','%')],
 'talent.horla.writing-with-feeling':[m('resist',.1,'현재 감정 패시브의 원래 효과 대비 증가','%')],
 'talent.jenkins.a-common-enemy':[m('crit',2,'기본 타격·브라운 기본 피해 증가','%')],
 'talent.lily.surging-darkness':[m('resist',.25,'금단의 늪·기본 방어 기본 방어막 증가','%'),m('resist',.25,'보스전 인내 축적 및 한도 증가','%')],
 'talent.miryam.undying-piety':[m('critDmg',.2,'광기 폭발 힘·촉수·광기·중독 효과 증가','%')],
 'talent.nautila.daily-maintenance':[m('mastery',.25,'준비 완료 반격 피해 증가','%')],
 'talent.nymphaea.immerse':[m('amp',.5,'죽음의 종소리·자아의 통로 기본 중독 효과 증가','%')],
 'talent.ogier.formless-refinement':[m('sigil',3,'일곱 가지 기예와 미덕 임시 힘 증가','%')],
 'talent.pandia.punishment-time':[m('crit',.2,'영구 반격 생성량 증가','%')],
 'talent.ramona.silverheart-resonance':[m('keyflare',1,'여왕의 검 기본 피해 증가','%'),m('keyflare',.75,'여왕의 검 사용 후 임시 영역 숙련 증가','')],
 'talent.ramona-timeworn.silverheart-resonance':[m('keyflare',.2,'기본 타격 루프 크리티컬 확률 증가'),m('keyflare',.2,'기본 방어 루프 광기 획득','')],
 'talent.ryker.winner-takes-all':[m('sigil',.05,'적 처치 시 검은 인장 획득량 (반올림 전, 탐색당 최대 5회)','',5)],
 'talent.salvador.origin-of-all-life':[m('sigil',.15,'용광로 최대치 증가','% 최대 체력')],
 'talent.sanga.enlightenment-of-death':[m('resist',.03,'기본 타격·방어 광기 획득 증가',''),m('resist',.15,'잃어버린 예술 크리티컬 확률 보너스'),m('resist',.15,'잃어버린 예술 크리티컬 피해 보너스')],
 'talent.sorel.guardian-of-vanity':[m('crit',.2,'기본 방어 광기 획득 증가','')],
 'talent.tinct.planetary-traveler':[m('sigil',.15,'별빛 오로라 임시 크리티컬 확률 증가')],
 'talent.tulu.divine-kings-power':[m('aliemus',5,'기본 타격 촉수·힘 보너스'),m('aliemus',15,'심연의 명령 촉수·힘 보너스')],
 'talent.wanda.revelation':[m('amp',.75,'꿈의 묘지 반격 증가','%')],
 'enlighten.arachne.future-as-i-foresee':[m('mastery',.25,'광기 폭발 임시 피해 증폭 추가 증가')],
 'enlighten.caraboo.secret-devotions':[m('mastery',.15,'눈의 주술 고정 피해 추가 증가','%'),m('mastery',.05,'눈의 주술 광기 추가 획득','')],
 'enlighten.clementine.soul-healing-journey':[m('keyflare',2,'생명체 재구성 추가 은열쇠 획득','')],
 'enlighten.lotan-cetarchon.rotting-remains':[m('sigil',.5,'타격 크리티컬 확률 증가', '%p',10),m('sigil',1,'타격 기본 피해 증가','%',20)],
 'enlighten.miryam.solitary-pilgrimage':[m('critDmg',.15,'고양된 장작더미 임시 크리티컬 피해 증가')],
 'enlighten.murphy-fauxborn.kneelers-supplication':[m('keyflare',.2,'렘리아의 왈츠 촉수·방어막·최종 피해 증가','%',10)],
 'enlighten.ogier-oathbound.stand-to-defend':[m('crit',.3,'불굴의 심장 방어막·힘 계수 증가','%p',10),m('crit',.3,'저류 1스택당 크리티컬 피해 증가','%p',10)],
 'enlighten.pontos.lure-of-light':[m('critDmg',.2,'파생 카드 고정 피해 증가','%',10),m('critDmg',.1,'사냥 기본 힘 감소 효과 증가','%',5)],
 'enlighten.ramona.innocent-departure':[m('keyflare',3,'여왕의 검 버릴 때 은열쇠 획득','')],
 'enlighten.ryker.honest-return':[m('sigil',.15,'탐색 시작 검은 인장 획득량 (반올림 전)','',15)],
 'enlighten.saya.ill-be-your-very-own-monster':[m('sigil',.25,'광기 폭발 기본 방어막 증가','%',5),m('sigil',.5,'내장 개화 기본 침식 증가','%',10)],
 'enlighten.vortice.endless-tide':[m('mastery',.005,'파생 포탄 추가 고정 피해','% 대상 최대 체력',.5),m('mastery',.5,'광기 폭발 이후 영역 숙련 증가','',50)],
 'enlighten.xu.enmity-of-the-heart':[m('amp',.2,'뼈에 사무친 그리움 태아 융합 증가','',15)],
};
export const REALM_PASSIVES:Record<string,'chaos'|'aequor'|'caro'|'ultra'>={
 'talent.lotan-cetarchon.primordial-breath':'chaos','talent.ogier-oathbound.primordial-breath':'chaos','talent.vivian.primordial-breath':'chaos',
 'talent.murphy-fauxborn.lightless-bottom':'aequor','talent.vortice.lightless-bottom':'aequor','talent.pontos.lightless-bottom':'aequor',
 'talent.caraboo.eden-of-propagation':'caro','talent.saya.eden-of-propagation':'caro','talent.arachne.destined-threads':'ultra'
};
export const DIRECT_PASSIVES=new Set(['talent.clementine.hive-resonance','talent.ramona.silverheart-resonance','talent.ramona-timeworn.silverheart-resonance','enlighten.doresain.feasts-overture','enlighten.mouchette.mist-realm-traveler']);
export function passiveCategory(row:EffectNode):string{
 const id=row.id||'';
 if(DIRECT_PASSIVES.has(id))return '상시 스탯 연동';
 if(REALM_PASSIVES[id])return '계역·팀 조건';
 if(PASSIVE_MODIFIERS[id])return '스킬·조건부 효과';
 return '전투 기믹 · 설명 참조';
}
export function activeEffect(row:EffectNode,exalt:number):boolean {
 if(row.kind==='talent')return row.family==='passive';
 if(row.kind!=='enlighten')return false;
 const threshold:Record<string,number>={E1:1,E2:2,E3:3,AbsoluteAxiom:15};
 return threshold[row.slot||'']!==undefined&&exalt>=threshold[row.slot||''];
}
export function argValue(row:EffectNode|undefined,key:string,level:number):number|null{
 if(level===0)return 0;
 const a=row?.descriptionArgs?.[key];if(!a)return null;
 const v=a.kind==='linear'?Number(a.base)+(level-1)*Number(a.gainPerLevel):a.kind==='scaling'?Number(a.values[level-1]):Number(a.value);
 return Number.isFinite(v)?v:null;
}
export function actorRules(input:SimInput,catalog:Catalog,result:SimResult,add:Add,soul:number|null,soulRow:EffectNode|undefined){
 const actor=catalog.items[input.actorId]?.sourceId;
 const rows=Object.values(catalog.records).filter(r=>r.ownerAwakenerId===actor&&!!r.id);
 const has=(id:string)=>rows.some(r=>r.id===id&&activeEffect(r,input.exalt));
 const value=(id:SimStatId)=>result.stats[id].knownValue;
 const out=(id:string,knownValue:number|null,unit:string,description:string)=>result.skillModifiers.push({id,knownValue:knownValue===null?null:Number(knownValue.toFixed(8)),unit,description});
 const affine=input.context?.affinity??0;
 const ramona=rows.find(r=>r.id==='talent.ramona.silverheart-resonance'||r.id==='talent.ramona-timeworn.silverheart-resonance');
 if(ramona?.id){add('keyflare','심장과 은의 공명',2.5+.5*affine,ramona.id);if(input.context?.affinity===undefined)result.unresolved.push('친밀도가 입력되지 않아 0 기준으로 계산했습니다.');}
 if(input.environment==='astral-reign'&&soul!==null&&soul>0&&soulRow?.id){
   const sid=soulRow.id;
   if(ramona){const p=argValue(soulRow,'Arg3',soul),v=value('keyflare');if(p!==null&&v!==null)add('keyflare','영혼 단련 은열쇠 충전 증가',v*p/100,sid);}
   if(sid==='talent.ryker.soulforge-aptitude'){const crit=argValue(soulRow,'Arg3',soul),sigil=argValue(soulRow,'Arg4',soul);if(crit!==null)add('crit','영혼 단련 크리티컬 확률',crit,sid);if(sigil!==null)add('sigil','영혼 단련 검은 인장 드롭',sigil,sid);}
   if(sid==='talent.faros.soulforge-aptitude'){const allies=input.context?.lemurians;if(allies===undefined)result.unresolved.push('파로스: 다른 렘리아 각성체 수를 선택해 주세요.');else add('amp','영혼 단련 렘리아 팀 효과',[0,20,50,100][allies],sid);}
 }
 const conversion=(effect:string,from:StatId,targets:StatId[],factor:number,label:string)=>{if(!has(effect))return;const v=value(from);if(v===null){result.unresolved.push(label+': 참조할 스탯 값이 없습니다.');return;}for(const target of targets)add(target,label,Number((v*factor).toFixed(8)),effect);};
 conversion('enlighten.doresain.feasts-overture','critDmg',['crit'],.1,'식전 의례');
 conversion('talent.clementine.hive-resonance','keyflare',['crit','critDmg'],.35,'군체 감응');
 conversion('enlighten.mouchette.mist-realm-traveler','resist',['crit','critDmg'],.15,'안개 속의 여행자');
 for(const r of rows){const id=r.id;if(!id||!activeEffect(r,input.exalt))continue;const mods=PASSIVE_MODIFIERS[id]||[];mods.forEach((rule,i)=>{const v=value(rule.stat);out(i===0?id:id+':'+i,v===null?null:v*rule.factor+(rule.offset??0),rule.unit??'',rule.description);});}
 // Realm transformations are a separate scenario: never add them to the personal
 // equipment totals or stack different realm transforms together.
 const realm=rows.find(r=>r.id&&REALM_PASSIVES[r.id]);
 if(realm?.id&&input.context?.realm&&input.context.realm!=='off'){
   const type=REALM_PASSIVES[realm.id],pure=input.context.realm==='pure',mult=pure?2:1;
   out(realm.id+':amp',50*mult,'%p','탐색 조건: 팀 피해 증폭 증가');
   if(type==='chaos'){out(realm.id+':atk',10,'%','탐색 조건: 공격력 증가율');out(realm.id+':def',10,'%','탐색 조건: 방어력 증가율');out(realm.id+':keyflare',input.context.teamKeyflare??null,'','탐색 조건: 팀 평균 은열쇠 충전으로 대체');}
   if(type==='caro')out(realm.id+':hp',10,'%','탐색 조건: 최대 체력 증가율');
 }
}
