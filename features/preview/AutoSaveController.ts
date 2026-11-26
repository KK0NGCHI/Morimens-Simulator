import {RAMONA_VARIANTS} from '../../lib/planner/domain/shared-exalt.ts';
import type {Json,PlannerV4} from '../../lib/planner/domain/types.ts';
import type {Command} from '../../lib/planner/storage/commands.ts';
import type {PlannerRepository} from '../../lib/planner/storage/repository.ts';
// Serialize writes and keep each editor's latest unsubmitted value. Rebase only if the
// exact record is unchanged, or the previous write was made by this controller.
export class AutoSaveController {
 private pending=new Map<string,{value:Json;base:string;command:Command;version:number;timer?:ReturnType<typeof setTimeout>}>();
 private queue:Promise<unknown>=Promise.resolve(); private version=0;
 private repo:PlannerRepository; private changed:()=>void; private feedback:(error:string)=>void;
 constructor(repo:PlannerRepository,changed:()=>void,feedback:(error:string)=>void){this.repo=repo;this.changed=changed;this.feedback=feedback;}
 private record(data:PlannerV4,key:string){const [kind,...parts]=key.split(':'),id=parts.join(':');return JSON.stringify(kind==='shared-exalt'?RAMONA_VARIANTS.map(v=>({owned:!!data.inventory[v]?.owned,exalt:data.inventory[v]?.exalt??null})):kind==='progression'?{owned:!!data.inventory[id]?.owned,progression:data.inventory[id]?.progression}:kind==='exalt'?{owned:!!data.inventory[id]?.owned,exalt:data.inventory[id]?.exalt}: (kind==='growth'||kind==='wheel')?data.inventory[id]:kind==='note'?data.notes[id]??'':{preset:data.covenants.presets.find(p=>p.id===id),bond:data.bonds[id]})??'undefined';}
 value(key:string){return this.pending.get(key)?.value;}
 get dirty(){return this.pending.size>0;}
 exportPending(){return JSON.stringify({format:"morimens.preview.unsaved",entries:[...this.pending].map(([key,{timer,...entry}])=>({key,...entry}))},null,2);}
 stage(key:string,value:Json,command:Command,delay=500){const current=this.repo.getSnapshot().confirmed;if(!current)return;const previous=this.pending.get(key);if(previous?.timer)clearTimeout(previous.timer);const entry={value:structuredClone(value),base:previous?.base??this.record(current,key),command:structuredClone(command),version:++this.version,timer:undefined as ReturnType<typeof setTimeout>|undefined};this.pending.set(key,entry);entry.timer=setTimeout(()=>void this.flush(key),delay);this.changed();}
 private enqueue<T>(fn:()=>Promise<T>):Promise<T>{const p=this.queue.then(fn,fn);this.queue=p.catch(()=>{});return p;}
 private async save(key:string){const entry=this.pending.get(key);if(!entry)return true;if(entry.timer)clearTimeout(entry.timer);const state=this.repo.getSnapshot().confirmed;if(!state||this.record(state,key)!==entry.base){this.feedback('다른 변경과 충돌했습니다. 입력값을 보존했습니다.');return false;}
 if(entry.command.type==='set-progression'&&(!Number.isInteger(entry.command.value.level)||Number(entry.command.value.level)<1||Number(entry.command.value.level)>90)){this.feedback('각성체 레벨은 1~90의 정수로 입력하십시오.');return false;}
 if(entry.command.type==='update-preset'&&(!entry.command.preset.name.trim()||(!entry.command.preset.setId&&!entry.command.preset.customSet.trim()))){this.feedback('프리셋 이름과 세트명을 입력하십시오.');return false;}
 const r=await this.repo.dispatch(entry.command,{revision:state.revision,commitId:state.commitId});if(!r.ok){this.feedback(`저장하지 못했습니다: ${r.code}`);return false;}
 const latest=this.pending.get(key);if(latest?.version===entry.version)this.pending.delete(key);else if(latest)latest.base=this.record(r.state,key);this.changed();this.feedback('');return true;}
 flush(key:string){return this.enqueue(()=>this.save(key));}
 flushAll(){return this.enqueue(async()=>{let ok=true;for(const key of this.pending.keys())if(!await this.save(key))ok=false;return ok;});}
 command(command:Command){return this.enqueue(async()=>{for(const key of this.pending.keys())if(!await this.save(key))return false;const r=await this.repo.dispatch(command);this.feedback(r.ok?'':`저장하지 못했습니다: ${r.code}`);return r.ok;});}
 dispose(){for(const entry of this.pending.values())if(entry.timer)clearTimeout(entry.timer);}
}
