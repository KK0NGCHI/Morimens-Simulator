// Presentation only: no game values, effects or activation rules are inferred here.
export type EffectCategory = 'attack-coefficient'|'defense-coefficient'|'health-coefficient'|'aliemus'|'buff'|'debuff'|'special-effect'|'mechanic'|'skill-reference'|'text';
export const KEYWORD_GROUPS:Record<'buff'|'debuff'|'special-effect'|'mechanic',readonly string[]>={
 buff:['STR','STR Up','Counter','Alert','Endure','Temporary Realm Mastery','Death Resistance','Realm Mastery','힘','힘 증가','반격','경계','인내','임시 영역 숙련','죽음 저항','영역 숙련','방어막','장벽','힘 상승'],
 debuff:['Vulnerable','STR Down','STR▼','Poison','Weakness','Bleed','Stun','Corrosion','Fragile','Burn','Sealed','Stagnation','Psychic Trauma','Phobic Fixation','Marvelous Debuff','Blighten','Void','Spellbound','Sacrifice','취약','힘 감소','힘▼','중독','허약','출혈','기절','침식','화상','연소','봉인','정체','손상','둔화','정신적 외상','두려움 고착','기묘한 디버프','중상','공허','도취','희생','취약성','쇠약','허약함','힘 저하','힘 하락','약화','부식'],
 'special-effect':['Steal','Steal STR','힘 강탈','힘 탈취','강탈','탈취'],
 mechanic:['Discover','Discovers','Retain','Retained','Exhaust','Devour','Fleeting','Prepare','Team Unique','Turn Unique','Rouse','OverExalt','Tentacle DMG','Embryo Fusion','Ritual','Draw','Discard','Resonance','Fixed DMG','Etched Memory','Keyflare Rouse','발견','보존','소모','삼키기','포식','준비','팀 유일','팀 고유','턴 유일','영지 각성','은열쇠 각성','초월 폭발','촉수 피해','배아 융합','제의','의식','카드 뽑기','카드 버리기','유지','소진','팀당 유일','준비 1','준비 3','예비','배아','제례','일회성','허무','워프','추격','공명','공명 3','고정 피해','각인된 기억','성상'],
};
export const KEYWORD_TOOLTIPS:Record<string,string>={
  '힘':'공격 피해량을 증가시키는 버프',
  '반격':'피격 시 공격자에게 반격 피해를 가하는 버프',
  '경계':'피해를 경감하거나 방어 효과를 강화하는 상태',
  '인내':'방어막 및 생존력을 강화하는 누적 버프',
  '죽음 저항':'치명적인 피해를 받았을 때 생존할 확률',
  '영역 숙련':'계역 특수 효과 및 촉수·배아 등 영역 메커니즘 위력 증가',
  '취약':'받는 피해가 증가하는 디버프',
  '허약':'가하는 피해가 감소하는 디버프',
  '중독':'턴 종료 시 누적 수치만큼 피해를 입히는 디버프',
  '출혈':'행동 또는 턴 경과 시 추가 피해를 입히는 디버프',
  '침식':'특수 조건으로 체력·방어막을 갉아먹는 디버프',
  '기절':'행동이 불가능해지는 상태 이상',
  '보존':'턴 종료 시 버려지지 않고 손패에 유지됨',
  '예비':'손패에 머무는 동안 매 턴 비용 감소 또는 효과 강화',
  '소모':'사용 후 이번 전투에서 제외됨',
  '포식':'배아 등 자원을 소모해 추가 효과를 발동',
  '발견':'제시된 후보 카드 중 1장을 선택해 획득',
  '공명':'연속 조건·스택 달성 시 추가 효과가 발동되는 메커니즘',
  '공명 3':'공명 3단계 달성 시 추가 효과 발동',
  '추격':'특정 조건 후 자동으로 추가 공격을 발동',
  '팀 고유':'파티 전체에서 1개만 적용되며 중복 중첩되지 않음',
  '팀 유일':'파티 전체에서 1개만 적용되며 중복 중첩되지 않음',
  '턴 유일':'한 턴에 최대 1회만 발동',
  '영지 각성':'각성체의 핵심 영지 패시브를 활성화하는 카드',
  '은열쇠 각성':'은열쇠 에너지를 소모해 발동하는 각성 효과',
  '초월 폭발':'최대 광기 초과 시 발동하는 강화 광기 폭발',
  '촉수 피해':'심해 계역 촉수의 공격 피해 기준 수치',
  '고정 피해':'방어력 등의 영향을 덜 받는 고정 수치 기반 피해',
  '각인된 기억':'신왕·툴루의 법칙·강화 효과에 소모되는 전용 스택',
  '성상':'신왕·툴루가 생성하는 전용 파생 카드 계열',
  '배아':'혈육 계역의 핵심 자원으로 포식·융합에 사용',
  '배아 융합':'배아를 소모해 광기 폭발 또는 스킬을 강화',
};
export type EffectVocabulary = ReadonlyMap<string,EffectCategory>;
export function buildVocabulary(terms:Record<string,string>={}, references:readonly string[]=[]):Map<string,EffectCategory>{
 const words=new Map<string,EffectCategory>();
 for(const [category,keys] of Object.entries(KEYWORD_GROUPS))for(const key of keys){words.set(key,category as EffectCategory);if(terms[key])words.set(terms[key],category as EffectCategory);}
 for(const name of references)if(name.length>1&&!words.has(name))words.set(name,'skill-reference');
 return words;
}

/** Controls that explicitly name a card in the resolved sentence; do not quote
 * arbitrary overlay/stance/status tokens merely because they were braced. */
export function namedCardControls(text:string,controls:readonly {key:string;text:string}[],vocabulary:EffectVocabulary):string[]{
 return controls.filter(c=>{if(!c.text||c.text.length<2||vocabulary.has(c.text))return false;if(c.key.startsWith('derived:'))return true;
  const escaped=c.text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp(escaped+'(?:의)?\\s*(?:[0-9]+\\s*장(?:을|를|이|가)?|카드(?:를|가|의|에|로|와|는))').test(text);
 }).map(c=>c.text);
}
