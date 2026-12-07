// Presentation only: no game values, effects or activation rules are inferred here.
export type EffectCategory = 'attack-coefficient'|'defense-coefficient'|'health-coefficient'|'aliemus'|'buff'|'debuff'|'special-effect'|'mechanic'|'skill-reference'|'text';
export const KEYWORD_GROUPS:Record<'buff'|'debuff'|'special-effect'|'mechanic',readonly string[]>={
 buff:['STR','STR Up','Counter','Alert','Endure','Temporary Realm Mastery','Death Resistance','Realm Mastery','힘','힘 증가','반격','경계','인내','임시 영역 숙련','죽음 저항','영역 숙련','방어막','장벽','힘 상승'],
 debuff:['Vulnerable','STR Down','STR▼','Poison','Weakness','Bleed','Stun','Corrosion','Fragile','Burn','Sealed','Stagnation','Psychic Trauma','Phobic Fixation','Marvelous Debuff','Blighten','Void','Spellbound','Sacrifice','취약','힘 감소','힘▼','중독','허약','출혈','기절','침식','화상','연소','봉인','정체','손상','둔화','정신적 외상','두려움 고착','기묘한 디버프','중상','공허','도취','희생','취약성','쇠약','허약함','힘 저하','힘 하락','약화','부식'],
 'special-effect':['Steal','Steal STR','힘 강탈','힘 탈취','강탈','탈취'],
 mechanic:['Discover','Discovers','Retain','Retained','Exhaust','Devour','Fleeting','Prepare','Team Unique','Turn Unique','Rouse','OverExalt','Tentacle DMG','Embryo Fusion','Ritual','Draw','Discard','발견','보존','소모','삼키기','포식','준비','팀 유일','턴 유일','영지 각성','초월 폭발','촉수 피해','배아 융합','제의','의식','카드 뽑기','카드 버리기','유지','소진','팀당 유일','준비 1','준비 3','예비','배아','의식','제례','일회성','허무','워프','추격'],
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
