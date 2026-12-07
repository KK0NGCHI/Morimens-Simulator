// Presentation only: no game values, effects or activation rules are inferred here.
export type EffectCategory = 'attack-coefficient'|'defense-coefficient'|'health-coefficient'|'aliemus'|'buff'|'debuff'|'special-effect'|'mechanic'|'skill-reference'|'text';
export const KEYWORD_GROUPS:Record<'buff'|'debuff'|'special-effect'|'mechanic',readonly string[]>={
 buff:['STR','STR Up','Counter','Alert','Endure','Temporary Realm Mastery','Death Resistance','Realm Mastery','힘','힘 증가','반격','경계','인내','임시 영역 숙련','죽음 저항','영역 숙련','방어막','장벽','힘 상승'],
 debuff:['Vulnerable','STR Down','STR▼','Poison','Weakness','Bleed','Stun','Corrosion','Fragile','Burn','Sealed','Stagnation','Psychic Trauma','Phobic Fixation','Marvelous Debuff','Blighten','Void','Spellbound','Sacrifice','취약','힘 감소','힘▼','중독','허약','출혈','기절','침식','화상','연소','봉인','정체','손상','둔화','정신적 외상','두려움 고착','기묘한 디버프','중상','공허','도취','희생','취약성','쇠약','허약함','힘 저하','힘 하락','약화','부식'],
 'special-effect':['Steal','Steal STR','힘 강탈','힘 탈취','강탈','탈취'],
 mechanic:['Discover','Discovers','Retain','Retained','Exhaust','Devour','Fleeting','Prepare','Team Unique','Turn Unique','Rouse','OverExalt','Tentacle DMG','Embryo Fusion','Ritual','Draw','Discard','Resonance','Fixed DMG','Etched Memory','Keyflare Rouse','발견','보존','소모','삼키기','포식','준비','팀 유일','팀 고유','턴 유일','영지 각성','은열쇠 각성','초월 폭발','촉수 피해','배아 융합','제의','의식','카드 뽑기','카드 버리기','유지','소진','팀당 유일','준비 1','준비 3','예비','배아','제례','일회성','허무','워프','추격','공명','공명 3','고정 피해','각인된 기억','성상'],
};
export const KEYWORD_TOOLTIPS:Record<string,string>={
  '힘':'주는 능동 피해를 증가시킨다.',
  '힘 증가':'주는 능동 피해를 증가시킨다.',
  '힘 감소':'주는 능동 피해가 감소한다.',
  '반격':'공격받을 때 공격자에게 반격 수치와 같은 양의 피해를 입힌다.',
  '경계':'생성하는 실드가 증가한다.',
  '인내':'HP를 1 잃을 때마다 1스택을 얻는다. 최대 HP만큼 축적할 수 있으며 전투가 끝나도 유지된다.',
  '죽음 저항':'치명적인 피해를 받을 때 HP 1로 생존할 확률이다. 발동 후 이번 탐색의 죽음 저항 확률과 이후 획득량이 절반으로 감소한다.',
  '영역 숙련':'계역 특수 능력의 위력과 발동 효과를 증가시킨다.',
  '취약':'받는 능동 피해 및 촉수 피해가 50% 증가하며, 턴 종료 시 1스택이 제거된다.',
  '허약':'주는 능동 피해 및 촉수 피해가 25% 감소하며, 턴 종료 시 1스택이 제거된다.',
  '중독':'턴 종료 시 중독 수치와 같은 양의 피해를 입는다.',
  '출혈':'턴 종료 시 출혈 수치와 같은 양의 피해를 입은 뒤 제거된다.',
  '침식':'능동·촉수 피해를 받을 때 피해량만큼 침식을 제거하고 제거량의 300%만큼 HP를 잃는다. 기타 피해는 절반만 제거한다.',
  '기절':'기절 상태. 행동할 수 없다.',
  '보존':'버리기 단계에서 버린 카드 더미로 들어가지 않고 손패에 남는다.',
  '유지':'턴 종료 시 버림 패로 보내지지 않고 손패에 남아 후속 효과를 발동한다.',
  '예비':'턴 종료 후 산출력 소모가 스택 수만큼 감소한다. 버려진 후에도 발동한다.',
  '소모':'사용 후 버림 패로 보내지지 않고 덱에서 제거된다.',
  '소진':'사용 후 이번 전투에서 제외된다.',
  '일회성':'사용 후 이번 탐색에서 제거된다.',
  '허무':'버리기 단계에서 손패에 남아 있을 경우 카드가 소모되며 이번 전투에서 다시 등장하지 않는다.',
  '연소':'사용 후 최대 HP의 5% 피해를 받고, 턴 종료 시까지 손패에 있을 경우 소모된다.',
  '화상':'턴 종료 시 화상 수치만큼 피해를 입는다.',
  '봉인':'이 카드 또는 광기 폭발은 봉인되어 사용할 수 없으며, 일정 턴 후 해제된다.',
  '포식':'손패에 배아가 있으면 배아 1장을 소모하고 포식 효과를 발동한다.',
  '발견':'무작위로 여러 선택지를 생성해 1장을 선택해 획득한다.',
  '워프':'이 카드를 사용한 후 차원 이동이 발동되거나 현재 초차원 턴일 경우 후속 효과를 발동한다.',
  '공명':'공명 X: 다른 각성체가 누적 X장의 명령 카드를 사용하면 후속 효과가 발동한다. 자신의 명령 카드 사용 또는 턴 종료 시 초기화된다.',
  '공명 3':'공명 3단계: 다른 각성체가 누적 3장의 명령 카드를 사용하면 후속 효과가 발동한다.',
  '추격':'지정된 조건 또는 행동 이후 자동으로 추가 공격을 발동한다.',
  '팀 고유':'팀당 1개만 적용되며 같은 유형의 효과는 중첩되지 않는다.',
  '팀 유일':'팀당 1개만 적용되며 같은 유형의 효과는 중첩되지 않는다.',
  '턴 유일':'해당 효과는 턴마다 최대 1회 발동한다.',
  '영지 각성':'사용 후 이번 전투에서 해당 각성체가 특수한 능력 향상을 획득한다. 중복 사용해도 중첩되지 않는다.',
  '은열쇠 각성':'은열쇠 에너지를 최대치까지 모아 발동하는 은열쇠 스킬 효과다.',
  '초월 폭발':'광기를 최대치 이상(200) 모아 발동하는 강화된 광기 폭발이다.',
  '촉수 피해':'촉수가 적을 공격할 때 입히는 피해량을 증가시킨다.',
  '고정 피해':'크리티컬이 발생하지 않으며 힘, 허약, 취약 등 보너스 영향을 받지 않고 직접 피해를 입힌다.',
  '각인된 기억':'신왕·툴루가 법칙 카드 사용 및 권능 효과에 소모하는 전용 스택이다.',
  '성상':'신왕·툴루가 생성·운용하는 전용 별자리 파생 카드 계열이다.',
  '배아':'혈육 각성체가 광기 폭발 시 소모해 포식 효과를 발동한다. 직접 사용하면 광기 30과 이번 턴 치명타율 +10%를 부여한다.',
  '배아 융합':'배아 융합이 100%에 도달하면 배아 1장을 손패에 추가한다.',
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
