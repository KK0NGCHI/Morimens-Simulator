import type {EffectNode} from '../../lib/planner/domain/types.ts';
import type {Catalog} from '../../lib/planner/domain/types.ts';
import type {createDescriptionResolver} from '../../lib/planner/domain/descriptions.ts';
import {koreanEffectText} from './korean-effects.ts';
export type Upgrade = NonNullable<EffectNode['upgrades']>[number];
export interface UpgradePresentation {row?:EffectNode;parent?:EffectNode;templateOwner?:EffectNode;source?:EffectNode;keywords:{id:string;value?:string|number}[];linked?:boolean}
export function upgradePresentation(row:EffectNode,upgrade:Upgrade,catalog:Catalog):UpgradePresentation{
 const patch=upgrade.patch, source=catalog.records[upgrade.upgraderId];
 const keywords=Array.isArray(patch.cardKeywords)?patch.cardKeywords.filter((x):x is {id:string;value?:string|number}=>!!x&&typeof x.id==='string'):[];
 if(patch.descriptionTemplate)return {row:patch,parent:row,source,keywords};
 if(patch.descriptionArgs&&Object.keys(patch.descriptionArgs).length&&row.descriptionTemplate)return {row:patch,parent:row,templateOwner:row,source,keywords};
 if(keywords.length)return {source,keywords};
 // A link-only patch has no local effect text. Show the linked effect as a reference, not an invented replacement.
 if(source?.descriptionTemplate)return {row:source,source,keywords,linked:true};
 return {source,keywords};
}

export function splitEffectLinesAndSentences(text:string):string[][] {
 const lines:string[][]=[];
 for(const rawLine of text.split(/\n+/)) {
  const line=rawLine.trim();
  if(!line)continue;
  const sents:string[]=[];
  let start=0,depth=0;
  for(let i=0;i<line.length;i++) {
   const ch=line[i];
   const prevCh=i>0?line[i-1]:'';
   if(ch==='['||ch==='{')depth++;
   else if((ch===']'||ch==='}')&&depth>0) {
    depth--;
    if(depth===0&&'.!?。'.includes(prevCh)) {
     const rest=line.slice(i+1);
     const m=rest.match(/^(\s+)(?=[^\d])/u);
     if(m) {
      const part=line.slice(start,i+1).trim();
      if(part)sents.push(part);
      start=i+1+m[1].length;
      i=start-1;
     }
    }
   }
   else if(depth===0&&(ch==='.'||ch==='!'||ch==='?'||ch==='。')) {
    const rest=line.slice(i+1);
    const m=rest.match(/^(\s+)(?=[^\d])/u);
    if(m) {
     const part=line.slice(start,i+1).trim();
     if(part)sents.push(part);
     start=i+1+m[1].length;
     i=start-1;
    }
   }
  }
  const tail=line.slice(start).trim();
  if(tail)sents.push(tail);
  if(sents.length)lines.push(sents);
 }
 return lines;
}

export function extractUpgradeDelta(prevText:string,seenSentences:Set<string>,patchText:string):{kind:'added'|'changed';text:string;sentences:string[]}|null {
 const prevSents=splitEffectLinesAndSentences(prevText).flat();
 const patchLines=splitEffectLinesAndSentences(patchText);
 const patchSents=patchLines.flat();
 const addedLines=patchLines.map(sents=>sents.filter(s=>!seenSentences.has(s))).filter(sents=>sents.length>0);
 const deltaSents=addedLines.flat();
 if(!deltaSents.length)return null;
 const removedCount=prevSents.filter(s=>!patchSents.includes(s)).length;
 const kind=removedCount===0?'added':'changed';
 const prefix=kind==='added'?'추가 효과: ':'변경 효과: ';
 const joined=addedLines.map(sents=>sents.join(' ')).join('\n');
 return {kind,text:prefix+joined,sentences:patchSents};
}

export interface UpgradeDisplayItem {
 upgrade:Upgrade;
 source?:EffectNode;
 linked?:boolean;
 text?:string;
 controls:readonly {key:string;text:string}[];
 keywords:{id:string;value?:string|number}[];
}

export function presentUpgrades(
 row:EffectNode,
 catalog:Catalog,
 resolver:ReturnType<typeof createDescriptionResolver>,
 level?:number,
 levelFor?:(source:EffectNode)=>number|undefined,
):UpgradeDisplayItem[] {
 if(!row.upgrades?.length)return [];
 const baseNorm=row.descriptionTemplate?koreanEffectText(resolver.resolve(row,level).text):'';
 let prevNorm=baseNorm;
 const seenSents=new Set(splitEffectLinesAndSentences(baseNorm).flat());
 let prevKeywordsKey='';
 return row.upgrades.map(u=>{
  const result=upgradePresentation(row,u,catalog);
  const source=result.source;
  const kwKey=result.keywords.map(k=>`${k.id}:${k.value??''}`).sort().join('|');
  const effective=result.linked&&source?levelFor?.(source):level;

  if(!result.row) {
   if(kwKey&&kwKey===prevKeywordsKey&&source?.descriptionTemplate) {
    const linkedRes=resolver.resolve(source,levelFor?.(source));
    return {upgrade:u,source,linked:true,text:linkedRes.text,controls:linkedRes.semanticControls,keywords:[]};
   }
   if(kwKey)prevKeywordsKey=kwKey;
   return {upgrade:u,source,controls:[],keywords:result.keywords};
  }

  if(result.linked) {
   const linkedRes=resolver.resolve(result.row,effective,result.parent,result.templateOwner);
   if(kwKey)prevKeywordsKey=kwKey;
   return {upgrade:u,source,linked:true,text:linkedRes.text,controls:linkedRes.semanticControls,keywords:result.keywords};
  }

  const patchRes=resolver.resolve(result.row,effective,result.parent,result.templateOwner);
  const patchNorm=koreanEffectText(patchRes.text);

  // When a patch matches the base or previous tier verbatim (common for substat-bonus/cumulative entries),
  // avoid repeating the unchanged card text; show new keywords or fall back to the upgrader's own description.
  if(patchNorm===baseNorm||patchNorm===prevNorm) {
   if(kwKey&&kwKey!==prevKeywordsKey) {
    prevKeywordsKey=kwKey;
    return {upgrade:u,source,controls:[],keywords:result.keywords};
   }
   if(source?.descriptionTemplate) {
    const linkedRes=resolver.resolve(source,levelFor?.(source));
    return {upgrade:u,source,linked:true,text:linkedRes.text,controls:linkedRes.semanticControls,keywords:kwKey&&kwKey!==prevKeywordsKey?result.keywords:[]};
   }
   return {upgrade:u,source,controls:[],keywords:result.keywords};
  }

  const delta=extractUpgradeDelta(prevNorm,seenSents,patchNorm);
  prevNorm=patchNorm;
  if(kwKey)prevKeywordsKey=kwKey;
  if(delta) {
   for(const s of delta.sentences)seenSents.add(s);
   return {upgrade:u,source,linked:false,text:delta.text,controls:patchRes.semanticControls,keywords:result.keywords};
  }
  return {upgrade:u,source,linked:false,text:patchNorm,controls:patchRes.semanticControls,keywords:result.keywords};
 });
}
