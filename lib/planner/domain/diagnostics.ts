import type {Catalog,PlannerV4} from './types.ts';
import {actorForUI} from './catalog.ts';
import {diagnoseDecks} from './deck-rules.ts';
export interface DataIssue {code:string;location:string;id:string}
export function diagnoseRecords(state:PlannerV4,catalog:Catalog):DataIssue[] {
  const issues:DataIssue[]=[];
  for(const [id,entry]of Object.entries(state.inventory)) {
    if(!catalog.items[id])issues.push({code:'unknown_inventory_id',location:'inventory/'+id,id});
    for(const field of ['talents','skills']as const)for(const rid of Object.keys(entry.progression?.[field]||{}))if(!catalog.records[rid])issues.push({code:'unresolved_growth_id',location:`inventory/${id}/${field}/${rid}`,id:rid});
  }
  for(const id of Object.keys(state.notes))if(!catalog.items[id])issues.push({code:'unknown_note_id',location:'notes/'+id,id});
  for(const p of state.covenants.presets)if(p.setId&&!catalog.items[p.setId])issues.push({code:'unknown_set_id',location:'presets/'+p.id+'/setId',id:p.setId});
  for(const [pid,owner]of Object.entries(state.bonds))if(!actorForUI(catalog,owner)||!state.inventory[owner]?.owned||state.covenants.presets.find(p=>p.id===pid)?.status!=='owned')issues.push({code:'unresolved_bond',location:'bonds/'+pid,id:owner});
  for(const issue of diagnoseDecks(state,catalog))issues.push({code:issue.code,location:'decks/'+issue.deckId,id:issue.itemId||String(issue.deckId)});
  return issues;
}
