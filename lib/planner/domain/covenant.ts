import type {Part,Preset,StatId,StatVector,RecordState,Catalog} from './types.ts';
import {actorForUI} from './catalog.ts';
export const UNITS:Record<StatId,number>={crit:.2,critDmg:.3,keyflare:.3,amp:.2,sigil:.15,resist:.7,aliemus:.1,mastery:.5};
export const round=(n:number)=>Math.round(n*1e6)/1e6;
export function mainValue(statId:StatId|'',level:number|null):number|null {return statId&&Object.hasOwn(UNITS,statId)&&level!==null&&Number.isInteger(level)&&level>=0&&level<=12?round(UNITS[statId]*(8+level)):null;}
export function subValue(statId:StatId|'',rank:number|null):number|null {return statId&&Object.hasOwn(UNITS,statId)&&rank!==null&&Number.isInteger(rank)&&rank>=1&&rank<=8?round(UNITS[statId]*rank):null;}
export function inferRank(statId:StatId|'',value:unknown):number|null {for(let n=1;n<=8;n++)if(typeof value==='number'&&Math.abs((subValue(statId,n)??NaN)-value)<1e-6)return n;return null;}
export function blankPart(slot:number):Part {return {slot,upgradeLevel:12,mainStat:{statId:''},subStats:[0,1,2].map(()=>({statId:'' as const,rank:null,target:{statId:'' as const,rank:null}}))as Part['subStats'],note:''};}
export function effectiveBond(data:RecordState,presetId:string,characterId:string|null,catalog:Catalog):boolean {
  if(!characterId||data.bonds[presetId]!==characterId||!data.inventory[characterId]?.owned||!actorForUI(catalog,characterId))return false;
  return data.covenants.presets.find(p=>p.id===presetId)?.status==='owned'&&Object.values(data.bonds).filter(id=>id===characterId).length===1;
}
export function isPartBonded(part:Part,presetBonded:boolean):boolean {return presetBonded&&part.bonded!==false;}
export function calculateCovenant(preset:Preset,context?:{data:RecordState;catalog:Catalog;forCharacterId:string|null}) {
  const mainBase:StatVector={},subCurrent:StatVector={},targetOnly:StatVector={},projectedSub:StatVector={},rawBond:StatVector={};
  const incompleteFields:string[]=[];
  const add=(out:StatVector,id:StatId|'',n:number|null)=>{if(id&&n!==null)out[id]=round((out[id]||0)+n);};
  const bonded=!!context&&effectiveBond(context.data,preset.id,context.forCharacterId,context.catalog);
  for(const p of preset.parts) {
    const mv=mainValue(p.mainStat.statId,p.upgradeLevel);add(mainBase,p.mainStat.statId,mv);if(mv===null)incompleteFields.push(`part:${p.slot}:main`);
    if(mv!==null&&isPartBonded(p,bonded))add(rawBond,p.mainStat.statId,round(mv*.5));
    p.subStats.forEach((s,i)=>{const current=subValue(s.statId,s.rank),goal=subValue(s.target.statId,s.target.rank);
      add(subCurrent,s.statId,current);add(targetOnly,s.target.statId,goal);
      add(projectedSub,goal===null?s.statId:s.target.statId,goal===null?current:goal);
      if(current===null)incompleteFields.push(`part:${p.slot}:sub:${i}`);
      if(s.target.statId&&goal===null)incompleteFields.push(`part:${p.slot}:target:${i}`);
    });
  }
  const bondBonus:StatVector={},mainApplied:StatVector={},currentTotal:StatVector={},projectedTotal:StatVector={},delta:StatVector={};
  for(const id of new Set([...Object.keys(mainBase),...Object.keys(subCurrent),...Object.keys(projectedSub)])as Set<StatId>) {
    bondBonus[id]=rawBond[id]||0;mainApplied[id]=round((mainBase[id]||0)+bondBonus[id]!);
    currentTotal[id]=round(mainApplied[id]!+(subCurrent[id]||0));projectedTotal[id]=round(mainApplied[id]!+(projectedSub[id]||0));delta[id]=round(projectedTotal[id]!-currentTotal[id]!);
  }
  const contributions=[{source:'covenant-main',values:mainBase},{source:'covenant-sub',values:subCurrent},{source:'covenant-bond',values:bondBonus}];
  return {mainBase,subCurrent,targetOnly,projectedSub,bondBonus,mainApplied,currentTotal,projectedTotal,delta,incompleteFields,contributions};
}
