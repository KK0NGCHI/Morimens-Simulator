import type {Catalog, Preset, StatId, StatVector} from '../types.ts';
import type {SimContext} from './passive-rules.ts';

// Each preset represents six parts of one set. The 3-piece effect belongs to
// the stat snapshot used by character passives; the 6-piece effect does not.
const THREE:Record<string,StatId>={
 'covenant-0001':'mastery','covenant-0002':'aliemus','covenant-0003':'crit','covenant-0004':'critDmg','covenant-0005':'crit','covenant-0006':'resist','covenant-0007':'resist','covenant-0008':'mastery','covenant-0009':'keyflare','covenant-0010':'amp','covenant-0011':'mastery','covenant-0012':'aliemus','covenant-0013':'keyflare','covenant-0014':'critDmg','covenant-0015':'sigil','covenant-0016':'resist','covenant-0017':'amp','covenant-0018':'sigil','covenant-0019':'keyflare','covenant-0020':'amp','covenant-0021':'crit','covenant-0022':'aliemus','covenant-0023':'resist','covenant-0024':'crit',
};
export const CONDITIONAL_SIX_PIECE_SETS = new Set(['covenant-0004', 'covenant-0014', 'covenant-0021']);

export function covenantSetSource(p:Preset|null,catalog:Catalog):string {
 return p&&catalog.items[p.setId]?.kind==='covenant'?catalog.items[p.setId].sourceId||'':'';
}
export function threePiece(p:Preset,catalog:Catalog):StatVector{
 const sid=covenantSetSource(p,catalog),stat=THREE[sid];
 if(!stat||p.parts.length<3)return {};
 const e=(catalog.records[sid]?.setEffects as {set:number;descriptionArgs?:{Arg1?:{kind:string;value?:string|number}}}[]|undefined)?.find(e=>e.set===3);
 const arg=e?.descriptionArgs?.Arg1,v=Number(arg?.value);
 return arg?.kind==='fixed'&&Number.isFinite(v)?{[stat]:v}:{};
}
// Display the 6-piece stat bonus assuming the explicitly described trigger is
// active (unless explicitly toggled off via context.sixPieceActive === false).
// Variable tentacle count is an explicit simulator-only input.
// No card-only damage/heal/shield bonus, resource generation or base Aliemus is
// relabelled as one of the eleven personal stats.
export function sixPiece(p:Preset,catalog:Catalog,base:StatVector,context?:SimContext):StatVector{
 if(p.parts.length!==6)return {};
 const sid=covenantSetSource(p,catalog);
 if(CONDITIONAL_SIX_PIECE_SETS.has(sid)&&context?.sixPieceActive===false)return {};
 switch(sid){
  case 'covenant-0004':return {crit:30};
  case 'covenant-0006':return {resist:25};
  case 'covenant-0014':return {crit:35,critDmg:35};
  case 'covenant-0015':return {resist:-Math.min(100,Math.max(0,base.resist??0))};
  case 'covenant-0021':return {critDmg:8*Math.min(10,Math.max(0,context?.cocoonTentacles??0))};
  default:return {};
 }
}
