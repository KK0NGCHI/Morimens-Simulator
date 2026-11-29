import type {Actor,Catalog,EffectNode,Item,StatId} from '../domain/types.ts';

export interface RawGame {
  revision:string;core:Item[];masterAdditions:Item[];
  catalog:{version:string;sets:Item[];slotPools:StatId[][];stats:{id:string;name:string}[];keyDetails?:Record<string,{description:string;tags?:string[]}>};
  sourceIndex:{awakeners:Actor[];wheels:{id:string;name:string;kind:string;rarity:string;mainstatKey:string;lineupToken?:string}[];math:Catalog['math']};
  records:Record<string,EffectNode>;sourceIcons:Record<string,string>;
}
const statKeys:Record<string,string>={CRIT_RATE:'crit',CRIT_DMG:'critDmg',REALM_MASTERY:'mastery',DMG_AMP:'amp',ALIEMUS_REGEN:'aliemus',KEYFLARE_REGEN:'keyflare',SIGIL_YIELD:'sigil',DEATH_RESISTANCE:'resist'};
export function createCatalog(game:RawGame):Catalog {
  const items:Record<string,Item>=Object.create(null);
  const sources=new Set<string>();
  const insert=(item:Item)=>{if(items[item.id])throw Error('duplicate_ui_id');items[item.id]={...item};if(item.sourceId)sources.add(item.sourceId);};
  for(const item of [...game.core,...game.masterAdditions,...game.catalog.sets])insert(item);
  const generated=(prefix:string,id:string)=>prefix+'_skey_'+encodeURIComponent(id.replace(/^[^-]+-/,''));
  for(const actor of game.sourceIndex.awakeners)if(!sources.has(actor.id))insert({id:generated('c',actor.id),sourceId:actor.id,kind:'character',name:actor.name,nameEn:actor.name,img:game.sourceIcons[actor.id]||'',realm:actor.realm.toLowerCase()});
  for(const wheel of game.sourceIndex.wheels)if(!sources.has(wheel.id))insert({id:generated('w',wheel.id),sourceId:wheel.id,kind:'wheel',name:wheel.name,nameEn:wheel.name,img:game.sourceIcons[wheel.id]||'',rarity:wheel.rarity,mainStatType:game.catalog.stats.find(s=>s.id===statKeys[wheel.mainstatKey])?.name||wheel.mainstatKey});
  for(const row of Object.values(game.records))if(row.kind==='covenant'&&row.id&&!sources.has(row.id))insert({id:generated('cv',row.id),sourceId:row.id,kind:'covenant',name:row.name||row.id,sourceRecord:row,img:game.sourceIcons[row.id]||''});
  return {version:game.catalog.version,items,actors:Object.fromEntries(game.sourceIndex.awakeners.map(a=>[a.id,a])),records:game.records,slotPools:game.catalog.slotPools,wheelSources:Object.fromEntries(game.sourceIndex.wheels.map(w=>[w.id,w])),math:game.sourceIndex.math};
}
export {actorForUI} from '../domain/catalog.ts';
