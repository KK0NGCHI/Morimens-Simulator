import type {Catalog,PlannerV4,Preset} from '../types.ts';
import {initialProgression} from '../growth.ts';
import {ownedExalt} from '../shared-exalt.ts';
import {effectiveBond} from '../covenant.ts';
import type {SimInput} from './calculate.ts';
export type SimMode='owned'|'virtual';
export interface OwnedSelection {actorId:string;wheelIds:[string|null,string|null];presetId:string|null;environment:SimInput['environment'];context?:SimInput['context']}
export interface Session {schemaVersion:1;mode:SimMode;owned:OwnedSelection;virtual:SimInput|null}
export function blankSession():Session{return {schemaVersion:1,mode:'owned',owned:{actorId:'',wheelIds:[null,null],presetId:null,environment:'normal'},virtual:null};}
const isPlain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isEnv=(v:unknown):v is SimInput['environment']=>v==='normal'||v==='astral-reign';
export function parseSession(raw:string):Session {
 if(raw.length>2*1024*1024)throw Error('시뮬레이션 파일 크기가 너무 큽니다.');
 const parsed:unknown=JSON.parse(raw);
 if(!isPlain(parsed)||parsed.schemaVersion!==1||!['owned','virtual'].includes(String(parsed.mode)))throw Error('지원하지 않는 시뮬레이션 파일 형식입니다.');
 const o=parsed.owned;
 if(!isPlain(o)||typeof o.actorId!=='string'||!Array.isArray(o.wheelIds)||o.wheelIds.length!==2||o.wheelIds.some(x=>x!==null&&typeof x!=='string')||(o.presetId!==null&&typeof o.presetId!=='string')||!isEnv(o.environment))throw Error('보유 모드 시뮬레이션 데이터가 손상되었습니다.');
 const v=parsed.virtual;
 if(v!==null){
  if(!isPlain(v)||typeof v.actorId!=='string'||!isPlain(v.progression)||!isPlain(v.progression.talents)||!isPlain(v.progression.skills)||typeof v.exalt!=='number'||!Array.isArray(v.wheels)||v.wheels.length!==2||v.wheels.some(w=>w!==null&&(!isPlain(w)||typeof w.id!=='string'||typeof w.exalt!=='number'))||typeof v.bond!=='boolean'||!isEnv(v.environment)||(v.preset!==null&&(!isPlain(v.preset)||!Array.isArray(v.preset.parts)||v.preset.parts.length!==6)))throw Error('가상 모드 시뮬레이션 데이터가 손상되었습니다.');
 }
 return parsed as unknown as Session;
}
export function ownedSelectionWarnings(s:OwnedSelection,data:PlannerV4,catalog:Catalog):string[] {
 const warnings:string[]=[];
 s.wheelIds.forEach((id,i)=>{
  if(!id)return;
  if(catalog.items[id]?.kind!=='wheel')warnings.push(`명륜 ${i+1} 슬롯에 선택된 항목을 카탈로그에서 찾을 수 없어 미장착으로 표시합니다.`);
  else if(!data.inventory[id]?.owned)warnings.push(`명륜 ${i+1} 슬롯의 명륜이 현재 미보유 상태여서 계산에서 제외되었습니다. 다시 선택해 주세요.`);
 });
 if(s.presetId){
  const found=data.covenants.presets.find(p=>p.id===s.presetId);
  if(!found)warnings.push('이전에 선택한 비밀계약 프리셋이 삭제되어 미장착으로 표시합니다.');
  else if(found.status!=='owned')warnings.push(`비밀계약 프리셋 '${found.name}'이 보유 상태가 아니어서 계산에서 제외되었습니다.`);
 }
 return warnings;
}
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
