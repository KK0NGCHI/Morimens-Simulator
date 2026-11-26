import type {Catalog,RecordState} from './types.ts';
import {actorForUI} from './catalog.ts';

export function bindPreset(data:RecordState,catalog:Catalog,characterId:string,presetId:string,confirmTransfer=false):RecordState {
  if(!actorForUI(catalog,characterId)||!data.inventory[characterId]?.owned)throw Error('owned_actor_required');
  if(data.covenants.presets.find(p=>p.id===presetId)?.status!=='owned')throw Error('owned_preset_required');
  const oldPreset=Object.keys(data.bonds).find(id=>data.bonds[id]===characterId&&id!==presetId);
  const oldOwner=data.bonds[presetId];
  if((oldPreset||oldOwner&&oldOwner!==characterId)&&!confirmTransfer)throw Error('bond_confirmation_required');
  const next=structuredClone(data);
  for(const [id,owner]of Object.entries(next.bonds))if(id===presetId||owner===characterId)delete next.bonds[id];
  next.bonds[presetId]=characterId;return next;
}
export function unlinkPreset<T extends RecordState>(data:T,presetId:string):T {
  const next=structuredClone(data);delete next.bonds[presetId];return next;
}
