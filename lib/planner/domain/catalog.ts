import type {Actor,Catalog} from './types.ts';
export function actorForUI(catalog:Catalog,id:string):Actor|undefined {
 const item=catalog.items[id];return item?.kind==='character'&&item.sourceId?catalog.actors[item.sourceId]:undefined;
}
