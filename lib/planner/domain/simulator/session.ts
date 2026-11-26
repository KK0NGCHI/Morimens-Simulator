import type {Catalog,PlannerV4,Preset,Progression} from '../types.ts';
import {initialProgression} from '../growth.ts';
import {ownedExalt} from '../shared-exalt.ts';
import {effectiveBond} from '../covenant.ts';
import type {SimInput} from './calculate.ts';
export type SimMode='owned'|'virtual';
export interface OwnedSelection {actorId:string;wheelIds:[string|null,string|null];presetId:string|null;environment:SimInput['environment'];context?:SimInput['context']}
export interface Session {schemaVersion:1;mode:SimMode;owned:OwnedSelection;virtual:SimInput|null}
export function blankSession():Session{return {schemaVersion:1,mode:'owned',owned:{actorId:'',wheelIds:[null,null],presetId:null,environment:'normal'},virtual:null};}
export function ownedInput(s:OwnedSelection,data:PlannerV4,catalog:Catalog):SimInput|null {
 if(!data.inventory[s.actorId]?.owned||catalog.items[s.actorId]?.kind!=='character')return null;
 const record=data.inventory[s.actorId],p=data.covenants.presets.find(p=>p.id===s.presetId&&p.status==='owned');
 return {actorId:s.actorId,progression:structuredClone(record.progression??{level:null,talents:{},skills:{}}),exalt:ownedExalt(data,s.actorId),wheels:s.wheelIds.map(id=>id&&data.inventory[id]?.owned&&catalog.items[id]?.kind==='wheel'?{id,exalt:data.inventory[id].exalt}:null) as SimInput['wheels'],preset:p?structuredClone(p):null,bond:!!p&&effectiveBond(data,p.id,s.actorId,catalog),environment:s.environment,context:s.context?structuredClone(s.context):undefined};
}
export function virtualInput(actorId:string,catalog:Catalog,source?:SimInput|null):SimInput {
 if(source&&source.actorId===actorId){const x=structuredClone(source);x.progression=initialProgression(actorId,catalog,x.progression)!;return x;}
 return {actorId,progression:initialProgression(actorId,catalog)??{level:1,talents:{},skills:{}},exalt:0,wheels:[null,null],preset:null,bond:false,environment:'normal'};
}
export function copyPreset(p:Preset):Preset{return structuredClone(p);}
