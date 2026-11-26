import type {PlannerV4} from './types.ts';
export const RAMONA_VARIANTS = ['c17','c18'] as const;
export const sharesExalt = (id:string):boolean => RAMONA_VARIANTS.some(v=>v===id);
export function ownedExalt(data:PlannerV4,id:string):number {
  return sharesExalt(id) ? Math.max(0,...RAMONA_VARIANTS.map(v=>data.inventory[v]?.owned?data.inventory[v].exalt:0)) : data.inventory[id]?.exalt??0;
}
export function setSharedExalt(data:PlannerV4,id:string,value:number):void {
  for(const v of sharesExalt(id)?RAMONA_VARIANTS:[id])if(data.inventory[v]?.owned)data.inventory[v].exalt=value;
}
/** Reconcile old independently recorded values without decreasing either. Preserve the original pair. */
export function reconcileSharedExalt(data:PlannerV4):boolean {
  const [a,b]=RAMONA_VARIANTS.map(id=>data.inventory[id]);
  if(!a?.owned||!b?.owned||a.exalt===b.exalt)return false;
  if(!Object.hasOwn(data.extensions,'ramona-exalt-before-sharing'))data.extensions['ramona-exalt-before-sharing']={c17:a.exalt,c18:b.exalt};
  setSharedExalt(data,'c17',Math.max(a.exalt,b.exalt));return true;
}
