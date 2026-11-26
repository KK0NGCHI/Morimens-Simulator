import type {Catalog,Deck,RecordState} from './types.ts';
export const SUPPORT_ID='__support__';
export const characterGroup=(id:string)=>['c17','c18'].includes(id)?'ramona':id;
export function emptyDeck(id:number):Deck {return {id,name:`Deck ${String(id).padStart(2,'0')}`,stage:'',characters:Array.from({length:4},()=>({id:null,wheels:[null,null]}))as Deck['characters'],key:null};}
export interface Selection {deckId:number;kind:'character'|'wheel'|'key';index:number;slot:number;itemId:string}
export function selectionIssue(data:RecordState,catalog:Catalog,s:Selection):string|null {
  const deck=data.decks.find(d=>d.id===s.deckId);if(!deck||!Number.isInteger(s.index)||s.index<0||s.index>3||!Number.isInteger(s.slot)||s.slot<0||s.slot>1)return 'invalid_target';
  const support=s.kind==='character'&&s.itemId===SUPPORT_ID;
  const item=catalog.items[s.itemId];if(!support&&(!item||item.kind!==s.kind))return 'unknown_item';
  if(!support&&!data.inventory[s.itemId]?.owned)return 'not_owned';
  for(const d of data.decks) {
    if(s.kind==='key'&&d.id!==s.deckId&&d.key===s.itemId)return 'already_used';
    for(let i=0;i<4;i++) {
      const member=d.characters[i];
      if(s.kind==='character'&&!(d.id===s.deckId&&i===s.index)&&member.id&&characterGroup(member.id)===characterGroup(s.itemId))return 'already_used';
      if(s.kind==='wheel')for(let j=0;j<2;j++)if(!(d.id===s.deckId&&i===s.index&&j===s.slot)&&member.wheels[j]===s.itemId)return 'already_used';
    }
  }
  if(s.kind==='character'&&!support) {
    const realms=new Set(deck.characters.filter((_,i)=>i!==s.index).map(m=>catalog.items[m.id||'']?.realm).filter(Boolean));if(item?.realm)realms.add(item.realm);if(realms.size>2)return 'realm_conflict';
  }
  if(s.kind==='wheel') {
    const m=deck.characters[s.index];if(m.id===SUPPORT_ID)return 'support_has_no_wheels';
    const other=m.wheels[1-s.slot];if(item?.rarity==='SSR'&&catalog.items[other||'']?.rarity==='SSR'&&(data.inventory[s.itemId]?.exalt||0)<15&&(data.inventory[other||'']?.exalt||0)<15)return 'double_ssr_requires_15';
  }
  return null;
}
export function diagnoseDecks(data:RecordState,catalog:Catalog):{deckId:number;code:string;itemId?:string}[] {
  const issues:{deckId:number;code:string;itemId?:string}[]=[];
  const uses=new Map<string,{deckId:number;id:string}[]>();
  const add=(kind:string,id:string,d:Deck)=>{const key=kind+':'+(kind==='character'?characterGroup(id):id);uses.set(key,[...(uses.get(key)||[]),{deckId:d.id,id}]);if(id!==SUPPORT_ID&&(!catalog.items[id]||!data.inventory[id]?.owned))issues.push({deckId:d.id,code:catalog.items[id]?'not_owned':'unknown_item',itemId:id});};
  for(const d of data.decks) {
    const realms=new Set(d.characters.map(m=>catalog.items[m.id||'']?.realm).filter(Boolean));if(realms.size>2)issues.push({deckId:d.id,code:'realm_conflict'});
    for(const m of d.characters) {
      if(m.id)add('character',m.id,d);
      for(const id of m.wheels)if(id)add('wheel',id,d);
      if(m.id===SUPPORT_ID&&m.wheels.some(Boolean))issues.push({deckId:d.id,code:'support_has_no_wheels'});
      if(m.wheels.every(id=>catalog.items[id||'']?.rarity==='SSR')&&m.wheels.every(id=>(data.inventory[id||'']?.exalt||0)<15))issues.push({deckId:d.id,code:'double_ssr_requires_15'});
    }
    if(d.key)add('key',d.key,d);
  }
  for(const rows of uses.values())if(rows.length>1)for(const row of rows)issues.push({deckId:row.deckId,code:'already_used',itemId:row.id});
  return issues;
}
export function cloneDeck(deck:Deck,newId:number):Deck {
  const copy=structuredClone(deck);copy.id=newId;copy.name=(copy.name+' 복제').slice(0,200);
  for(const m of copy.characters)if(m.id===SUPPORT_ID){m.id=null;m.wheels=[null,null];}return copy;
}
export function usageConflict(data:RecordState,s:Selection){
 for(const d of [...data.decks].sort((a,b)=>Number(a.id===s.deckId)-Number(b.id===s.deckId))){
  const hit=s.kind==='key'?d.id!==s.deckId&&d.key===s.itemId:d.characters.some((m,i)=>s.kind==='character'?!(d.id===s.deckId&&i===s.index)&&!!m.id&&characterGroup(m.id)===characterGroup(s.itemId):m.wheels.some((w,j)=>!(d.id===s.deckId&&i===s.index&&j===s.slot)&&w===s.itemId));
  if(hit)return {code:d.id===s.deckId?'used_in_current_deck':'used_in_other_deck',deckId:d.id,deckName:d.name};
 }return null;
}
