import type {Catalog,EffectNode} from './types.ts';
import {createReferenceContext} from './reference-context.ts';
import {describeGrowth} from './growth.ts';

export interface DescriptionServices {
  text?:(row:EffectNode,field:string)=>string;
  term?:(word:string,sourceEnglish?:boolean)=>string;
  control?:(row:EffectNode,token:string,following:string,sourceEnglish?:boolean)=>string;
  isEnglish?:(row:EffectNode,field:string)=>boolean;
}
export function createDescriptionResolver(catalog:Catalog,services:DescriptionServices={}) {
  const context=createReferenceContext(catalog.records);
  function resolve(row:EffectNode,requested?:number,parent?:EffectNode,templateOwner:EffectNode=row) {
    const d=describeGrowth(row,catalog,parent);
    let level=requested??(d.type==='leveled'?(d.lockedLevel??d.min):1);
    if(d.type==='leveled')level=d.lockedLevel??Math.max(d.min,Math.min(d.max,Math.trunc(level)));
    if(!Number.isFinite(level))throw Error('invalid_effect_level');
    const issues:{code:string;recordId:string;argument?:string}[]=[];
    const missingDependent=d.type==='dependent-effect'&&requested===undefined;
    const sfZero=row.family==='soulforge_aptitude'&&level===0;
    if(sfZero)issues.push({code:'soulforge_zero_activation_unverified',recordId:row.id||''});
    const sourceEnglish=services.isEnglish?.(templateOwner,'descriptionTemplate')??false;
    const args=context.args(row,parent),term=(word:string)=>services.term?.(word,sourceEnglish)??word;
    const semanticControls:{key:string;text:string}[]=[];
    let text=services.text?.(templateOwner,'descriptionTemplate')??templateOwner.descriptionTemplate??'';
    text=text.replace(/\[([^\[\]]+)\]/g,(full,key:string,offset:number,whole:string)=>{
      const arg=args[key.split(':').pop()!];
      if(!arg){if(/(?:StateArg\d+|DescArg\d+|Arg\d+|Talent_[A-Za-z0-9_]+)$/.test(key))issues.push({code:'unresolved_argument',recordId:row.id||'',argument:key});return full;}
      let value:string|number;
      if(sfZero&&arg.kind==='scaling') {
        issues.push({code:'scaling_zero_not_in_source',recordId:row.id||'',argument:key});return '—';
      }
      if(row.family==='gnostic_potential'&&level===0)value=0;
      else if(arg.kind==='scaling')value=arg.values[Math.max(0,Math.min(arg.values.length-1,level-1))];
      else if(arg.kind==='linear')value=Number(arg.base)+(level-1)*Number(arg.gainPerLevel);
      else value=arg.value;
      if(value===undefined||typeof value==='number'&&!Number.isFinite(value)) {
        issues.push({code:'invalid_argument',recordId:row.id||'',argument:key});return '—';
      }
      let suffix=arg.suffix||'';if(whole[offset+full.length]==='%'&&suffix==='%')suffix='';
      return String(value)+suffix+(arg.stat&&whole[offset+full.length]!=='%'?' '+term(arg.stat):'');
    });
    text=text.replace(/\{plural:([^|]+)\|([^|]+)\|([^}]+)\}/g,(_,n,a,b)=>Number(n)===1?a:b).replace(/<Italic:([^<>]+)>/g,'$1');
    text=text.replace(/\{([^{}]+)\}/g,(full,token:string,offset:number,whole:string)=> {
      const start=whole.lastIndexOf('[',offset),end=whole.indexOf(']',offset);
      if(start>whole.lastIndexOf(']',offset)&&end>offset&&/^\[[^\[\]\n]*?(?:StateArg\d+|DescArg\d+|Arg\d+|Talent_[A-Za-z0-9_]+)\]$/.test(whole.slice(start,end+1)))return token.replace(/^derived:/,'');
      const rendered=services.control?.(templateOwner,token,whole.slice(offset+full.length),sourceEnglish)??term(token.replace(/^(derived|overlay):/,''));
      semanticControls.push({key:token,text:rendered});return rendered;
    });
    const status=issues.length?'unresolved':missingDependent?'preview':'resolved';
    return {text,level,issues,status,semanticControls,confirmed:status==='resolved',...(missingDependent?{assumption:'dependent_level_not_supplied'}:{})};
  }
  return {resolve,context};
}
export function effectParagraphs(text:string):{text:string;number:boolean;condition:boolean}[][] {
  return text.split(/\n+|(?<=[.!?。])\s+(?=[^\d])/u).filter(line=>line.trim()).map(line=>{
    const condition=line.match(/^(.{1,70}?(?:일 경우|인 경우|했을 때|할 때|시작 시|종료 시|사용 시|피격 시|처치 시|발동 시|사용한 후|진입하면|발동하면))(?=[,:，\s])/u)?.[1]||'';
    return [...(condition?[{text:condition,number:false,condition:true}]:[]),...line.slice(condition.length).split(/([+-]?\d+(?:\.\d+)?%?)/g).filter(Boolean).map(text=>({text,number:/^[+-]?\d/.test(text),condition:false}))];
  });
}
