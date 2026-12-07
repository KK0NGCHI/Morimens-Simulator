import {ownedExalt,setSharedExalt,reconcileSharedExalt} from '../domain/shared-exalt.ts';
import type {Catalog,Deck,PlannerV4,Preset,Progression} from '../domain/types.ts';
import {actorForUI} from '../domain/catalog.ts';
import {enforceFixedGrowth,initialProgression,integer,validateRecordedGrowth} from '../domain/growth.ts';
import {bindPreset} from '../domain/bond.ts';
import {cloneDeck,emptyDeck,selectionIssue} from '../domain/deck-rules.ts';
import type {Selection} from '../domain/deck-rules.ts';
import {ensure} from './errors.ts';

export type Command =
  |{type:'set-owned';id:string;owned:boolean;confirmed?:boolean}
  |{type:'set-exalt';id:string;value:number}
  |{type:'set-progression';id:string;value:Progression;exalt?:number}
  |{type:'bulk-wheels';ids:string[]}
  |{type:'bulk-keys';ids:string[]}
  |{type:'set-note';id:string;value:string}
  |{type:'bind';characterId:string;presetId:string;confirmed?:boolean}
  |{type:'unbind';presetId:string}
  |{type:'create-preset';preset:Preset}
  |{type:'update-preset';preset:Preset;confirmed?:boolean}
  |{type:'clone-preset';id:string;newId:string}
  |{type:'delete-preset';id:string;confirmed:boolean}
  |{type:'select';selection:Selection}
  |{type:'add-deck'}|{type:'clone-deck';id:number}
  |{type:'rename-deck';id:number;name:string}
  |{type:'clear-deck';id:number;confirmed:boolean}
  |{type:'clear-member';id:number;index:number}
  |{type:'clear-equipment';deckId:number;kind:'wheel'|'key';index:number;slot:number}
  |{type:'set-deck-covenant';deckId:number;index:number;covenantId:string|null}
  |{type:'import-ingame-deck';deckId:number;characters:Deck['characters'];key:string|null}
  |{type:'delete-deck';id:number;confirmed:boolean}
  |{type:'reset';confirmed:boolean};
export function destructive(command:Command,current:PlannerV4):boolean {
  return ['reset','delete-preset','clear-deck','delete-deck','clear-member'].includes(command.type)
    ||command.type==='set-owned'&&!command.owned
    ||command.type==='update-preset'&&command.preset.status!=='owned'&&!!current.bonds[command.preset.id]
    ||command.type==='bind'||command.type==='unbind';
}
export function applyCommand(current:PlannerV4,command:Command,catalog:Catalog,now:string):PlannerV4 {
  const x=structuredClone(current);reconcileSharedExalt(x);
  const getDeck=(id:number)=>{const d=x.decks.find(d=>d.id===id);ensure(d,'unknown_deck');return d;};
  switch(command.type) {
    case 'set-note':ensure(!!catalog.items[command.id]||Object.hasOwn(x.notes,command.id),'unknown_item');x.notes[command.id]=command.value;break;
    case 'set-owned': {
      ensure(!!catalog.items[command.id]&&catalog.items[command.id].kind!=='covenant','unknown_item');
      if(command.owned){const fresh=!x.inventory[command.id]?.owned;if(fresh)x.inventory[command.id]={owned:true,exalt:ownedExalt(x,command.id)};const p=fresh?initialProgression(command.id,catalog):enforceFixedGrowth(command.id,x.inventory[command.id].progression,catalog);if(p)x.inventory[command.id].progression=p;}
      else {ensure(command.confirmed,'confirmation_required');for(const [pid,owner]of Object.entries(x.bonds))if(owner===command.id)delete x.bonds[pid];delete x.inventory[command.id];}break;
    }
    case 'set-exalt':ensure(x.inventory[command.id]?.owned&&['character','wheel'].includes(catalog.items[command.id]?.kind||''),'owned_levelled_item_required');ensure(integer(command.value,0,15),'exalt_range');setSharedExalt(x,command.id,command.value);break;
    case 'set-progression': {
      ensure(!!actorForUI(catalog,command.id)&&x.inventory[command.id]?.owned,'owned_actor_required');
      for(const field of ['talents','skills']as const)for(const rid of Object.keys(command.value[field]))ensure(!!catalog.records[rid]||Object.hasOwn(current.inventory[command.id]?.progression?.[field]||{},rid),'unknown_growth_record');
      const p=enforceFixedGrowth(command.id,structuredClone(command.value),catalog)!;validateRecordedGrowth(command.id,p,catalog);x.inventory[command.id].progression=p;if(command.exalt!==undefined){ensure(integer(command.exalt,0,15),'exalt_range');setSharedExalt(x,command.id,command.exalt);}break;
    }
    case 'bulk-wheels':for(const id of command.ids){const item=catalog.items[id];ensure(item?.kind==='wheel'&&['SR','R'].includes(item.rarity||''),'bulk_wheel_rarity');x.inventory[id]={...x.inventory[id],owned:true,exalt:15};}break;
    case 'bulk-keys':for(const id of command.ids){ensure(catalog.items[id]?.kind==='key','bulk_key_kind');if(!x.inventory[id]?.owned)x.inventory[id]={owned:true,exalt:0};}break;
    case 'bind':x.bonds=bindPreset(x,catalog,command.characterId,command.presetId,command.confirmed).bonds;break;
    case 'unbind':delete x.bonds[command.presetId];break;
    case 'create-preset':ensure(!x.covenants.presets.some(p=>p.id===command.preset.id),'duplicate_preset');ensure(command.preset.status==='unclassified','new_preset_unclassified');x.covenants.presets.push(structuredClone(command.preset));break;
    case 'clone-preset':{const p=x.covenants.presets.find(p=>p.id===command.id);ensure(p,'unknown_preset');ensure(!x.covenants.presets.some(p=>p.id===command.newId),'duplicate_preset');const copy=structuredClone(p);copy.id=command.newId;copy.name=(copy.name+' 복제').slice(0,200);copy.status='planned';copy.createdAt=copy.updatedAt=now;x.covenants.presets.push(copy);break;}
    case 'update-preset':{const i=x.covenants.presets.findIndex(p=>p.id===command.preset.id);ensure(i>=0,'unknown_preset');if(command.preset.status!=='owned'&&x.bonds[command.preset.id]){ensure(command.confirmed,'confirmation_required');delete x.bonds[command.preset.id];}x.covenants.presets[i]={...structuredClone(command.preset),updatedAt:now};break;}
    case 'delete-preset':ensure(command.confirmed,'confirmation_required');ensure(x.covenants.presets.some(p=>p.id===command.id),'unknown_preset');delete x.bonds[command.id];x.covenants.presets=x.covenants.presets.filter(p=>p.id!==command.id);break;
    case 'select':{const s=command.selection,issue=selectionIssue(x,catalog,s);ensure(!issue,issue||'selection');const d=getDeck(s.deckId);if(s.kind==='character'){d.characters[s.index].id=s.itemId;if(s.itemId==='__support__'){d.characters[s.index].wheels=[null,null];delete d.characters[s.index].covenant;}}else if(s.kind==='wheel')d.characters[s.index].wheels[s.slot]=s.itemId;else d.key=s.itemId;break;}
    case 'add-deck':{ensure(x.decks.length<100,'deck_count');const used=new Set(x.decks.map(d=>d.id));let id=1;while(used.has(id))id++;x.decks.push(emptyDeck(id));x.next=Math.max(x.next,id+1);break;}
    case 'clone-deck':{ensure(x.decks.length<100,'deck_count');const used=new Set(x.decks.map(d=>d.id));let id=1;while(used.has(id))id++;x.decks.push(cloneDeck(getDeck(command.id),id));x.next=Math.max(x.next,id+1);break;}
    case 'rename-deck':ensure(command.name.trim().length>0,'deck_name');getDeck(command.id).name=command.name.trim().slice(0,36);break;
    case 'clear-deck':ensure(command.confirmed,'confirmation_required');getDeck(command.id).characters=emptyDeck(command.id).characters;getDeck(command.id).key=null;break;
    case 'clear-equipment':{const d=getDeck(command.deckId);if(command.kind==='key')d.key=null;else{ensure(integer(command.index,0,3)&&integer(command.slot,0,1),'member_index');d.characters[command.index].wheels[command.slot]=null;}break;}
    case 'set-deck-covenant':{const d=getDeck(command.deckId);ensure(integer(command.index,0,3),'member_index');ensure(command.covenantId===null||catalog.items[command.covenantId]?.kind==='covenant','unknown_item');if(command.covenantId)d.characters[command.index].covenant=command.covenantId;else delete d.characters[command.index].covenant;break;}
    case 'import-ingame-deck':{const d=getDeck(command.deckId);ensure(command.key===null||catalog.items[command.key]?.kind==='key','unknown_item');d.characters=command.characters.map(m=>{ensure(m.id===null||catalog.items[m.id]?.kind==='character','unknown_item');ensure(m.wheels.every(w=>w===null||catalog.items[w]?.kind==='wheel'),'unknown_item');ensure(m.covenant===undefined||m.covenant===null||catalog.items[m.covenant]?.kind==='covenant','unknown_item');return m.covenant?{id:m.id,wheels:[m.wheels[0],m.wheels[1]],covenant:m.covenant}:{id:m.id,wheels:[m.wheels[0],m.wheels[1]]};}) as Deck['characters'];d.key=command.key;break;}
    case 'clear-member':ensure(Number.isInteger(command.index)&&command.index>=0&&command.index<4,'member_index');getDeck(command.id).characters[command.index]={id:null,wheels:[null,null]};break;
    case 'delete-deck':ensure(command.confirmed,'confirmation_required');getDeck(command.id);x.decks=x.decks.filter(d=>d.id!==command.id);break;
    case 'reset':ensure(command.confirmed,'confirmation_required');x.decks=[];x.next=1;x.inventory={};x.bonds={};x.season=true;break;
  }
  return x;
}
