import type { Catalog, Item } from './types.ts';
const realms=['chaos','aequor','caro','ultra'];
const rarities=['SSR','Genesis','SR','R','N'];
const rank=(list:string[],value:unknown)=>{const i=list.indexOf(String(value));return i<0?list.length:i;};
const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';
export function compareCharacters(a:Item,b:Item,catalog:Catalog){
 const aa=catalog.actors[a.sourceId||''],bb=catalog.actors[b.sourceId||''];
 return rank(realms,a.realm)-rank(realms,b.realm)||rank(rarities,aa?.rarity??a.rarity)-rank(rarities,bb?.rarity??b.rarity)||date(bb?.releaseDate).localeCompare(date(aa?.releaseDate))||a.id.localeCompare(b.id,'en',{numeric:true});
}
export function orderCharacters<T extends Item>(items:T[],catalog:Catalog):T[]{return items.every(i=>i.kind==='character')?[...items].sort((a,b)=>compareCharacters(a,b,catalog)):items;}
