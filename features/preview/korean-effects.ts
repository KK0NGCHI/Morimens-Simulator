import { buildVocabulary } from "./effect-keywords.ts";
import type {EffectCategory,EffectVocabulary} from "./effect-keywords.ts";
// Only rearrange already resolved Korean text. Never change argument values,
// source English, original stat units, or the simulation's calculation result.
const number='[+-]?\\d+(?:\\.\\d+)?%';
const stat='최대 생명력|최대 체력|최대 HP|공격력|방어력|체력';
function normalizeNumericParticles(text:string):string {
  // Match resolved numbers or percentages (including slash-separated variants) followed by a particle.
  return text.replace(/(?<![A-Za-z0-9_.])([+-]?\d+(?:\.\d+)?(?:\s*\/\s*[+-]?\d+(?:\.\d+)?)*)(%?)(으로|을|를|이|가|은|는|과|와|로)(?=\s|[.,;:!?\n"')\]」』]|$)/gu,(full,num,pct,josa)=>{
    if(pct) {
      const map:Record<string,string>={을:'를',이:'가',은:'는',과:'와',으로:'로'};
      return num+pct+(map[josa]||josa);
    }
    const lastDigit=num.trim().slice(-1);
    const hasBatchim='013678'.includes(lastDigit);
    const isRieul='178'.includes(lastDigit);
    const fixed=josa==='을'||josa==='를'?(hasBatchim?'을':'를')
      :josa==='이'||josa==='가'?(hasBatchim?'이':'가')
      :josa==='은'||josa==='는'?(hasBatchim?'은':'는')
      :josa==='과'||josa==='와'?(hasBatchim?'과':'와')
      :((hasBatchim&&!isRieul)?'으로':'로');
    return num+fixed;
  });
}

export function koreanEffectText(text:string):string {
  const coefficient=new RegExp(`(${number})\\s*(${stat})`,'g');
  const noun='관통 피해|고정 피해|순수 피해|피해|방어막|힘|경계|반격|중독|침식|인내';
  let out=text.replace(new RegExp(`(${noun})\\s+(${number})\\s*(${stat})(을|를|와|과|이|가|스택|(?=\\s|[.,;\\n]|$))`,'g'),(full,n,numeric,base,particle,offset,whole)=>{
    // A slash-separated value is a choice sequence; retain its ordering and labels.
    if(whole[offset+full.length]==='/'||particle==='이'||particle==='가')return full;
    const josa=particle==='을'||particle==='를'?(n==='방어막'||n==='힘'||n==='반격'||n==='중독'||n==='침식'||n==='인내'?(n==='인내'?'를':'을'):'를'):particle==='와'||particle==='과'?(n.includes('피해')||n==='경계'||n==='인내'?'와':'과'):particle==='스택'?' 스택':'';
    return `${base}의 ${numeric}에 해당하는 ${n}${josa}`;
  });
  out=out.replace(coefficient,(_,numeric,base)=>`${base}의 ${numeric}`);
  out=out.replace(/(HP|체력)\s+(체력의 [+-]?\d+(?:\.\d+)?%)(?:를|을)/g,'$2를');
  out=out.replace(/(광기|산출력)\s+(\d+(?:\.\d+)?)\s+\1(을|를)/g,'$1 $2$3');
  return normalizeNumericParticles(out);
}
export function effectLines(text:string){return koreanEffectText(text).split(/\n+/).filter(t=>t.trim()).map(line=>line.split(/((?:공격력|방어력|최대 생명력|최대 HP|최대 체력|체력)의 [+-]?\d+(?:\.\d+)?%)/g).map((text,i)=>({text,emphasis:i%2===1})));}

export type DisplayToken={text:string;category:EffectCategory};
const statCategory=(stat:string):EffectCategory=>/공격력|ATK/.test(stat)?'attack-coefficient':/방어력|DEF/.test(stat)?'defense-coefficient':'health-coefficient';
const escapeReg=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// Scan once, prioritizing complete references, coefficient spans and longest keywords.
// Ordinary integers, turn counts and condition clauses remain unstyled.
export function semanticEffectLines(text:string,vocabulary:EffectVocabulary=buildVocabulary()):DisplayToken[][]{
 const names=[...vocabulary.keys()].filter(Boolean).sort((a,b)=>b.length-a.length);
 const stat='최대 생명력|최대 체력|최대 HP|공격력|방어력|체력|ATK|DEF|CON';
 const coeff=`(?:${stat})(?:의\\s*|\\s*[×*]\\s*)[+-]?\\d+(?:\\.\\d+)?%(?:\\s*/\\s*[+-]?\\d+(?:\\.\\d+)?%)*`;
 const expression=new RegExp(`「[^」]+」|“[^”]+”|"[^"\n]+"|\\[(${coeff})\\]|(${coeff})|(?:광기(?:를|가)?|Aliemus)\\s*[+-]?\\d+(?:\\.\\d+)?(?:\\s*/\\s*\\d+(?:\\.\\d+)?)*(?![\\d.%/])(?=\\s*(?:(?:을|를|만큼|점|추가로)\\s*){0,3}(?:획득|증가|부여|얻|gain))${names.length?'|'+names.map(escapeReg).join('|'):''}`,'gu');
 return koreanEffectText(text).split(/\n+/).filter(t=>t.trim()).map(line=>{
  const out:DisplayToken[]=[];let pos=0;
  for(const m of line.matchAll(expression)){const at=m.index!,word=m[0];if(at>pos)out.push({text:line.slice(pos,at),category:'text'});pos=at+word.length;
   if(word.startsWith('「')||word.startsWith('“')||word.startsWith('"')){const inner=word.slice(1,-1);out.push({text:`「${inner}」`,category:'skill-reference'});continue;}
   if(m[1]||m[2]){const raw=m[1]||m[2];out.push({text:'['+raw.replace(/의\s*/, ' × ').replace(/\s*\*\s*/,' × ')+']',category:statCategory(raw)});continue;}
   let category=vocabulary.get(word);if(word==='힘'&&/^[든들겨겹껏차]/.test(line.slice(pos)))category='text';if(category){const before=line[at-1]||'',after=line[pos]||'';if((/^[A-Za-z]/.test(word)&&/[A-Za-z]/.test(before))||(/[A-Za-z]$/.test(word)&&/[A-Za-z]/.test(after))){out.push({text:word,category:'text'});continue;}
    // Costs are not the Exhaust keyword. Strength loss is not a buff.
    const prefix=line.slice(Math.max(0,at-32),at),tail=line.slice(pos).split(/[!?。;\n]|\.(?!\d)/)[0];
    if((word==='소모'||word==='소진')&&/(?:산출력|광기|스택|에너지|카드|비용|횟수|수치)\s*$/.test(prefix))category='text';
    if(word==='힘'&&/^(?:을|를|이|가)?[^;。]{0,85}?(?:감소|줄인다|줄이고|낮춘다|낮추고|저하|강탈|탈취)/.test(tail)&&! /획득|증가/.test(tail.split(/감소|줄인다|줄이고|낮춘다|낮추고|저하|강탈|탈취/)[0]))category='debuff';
    out.push({text:category==='skill-reference'?`「${word}」`:word,category});continue;}
   // Only the amount, not the surrounding word, uses the Aliemus color.
   const energy=word.match(/^(.*?)([+-]?\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)*)$/);if(energy){out.push({text:energy[1],category:'text'},{text:energy[2],category:'aliemus'});}else out.push({text:word,category:'text'});
  }
  if(pos<line.length)out.push({text:line.slice(pos),category:'text'});return out;
 });
}
