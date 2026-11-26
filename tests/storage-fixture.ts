import type {RecoveryEntry,RecoveryMeta,RecoveryStore} from '../lib/planner/storage/recovery.ts';
import type {WriteLock} from '../lib/planner/storage/locks.ts';
import type {KeyValue} from '../lib/planner/storage/repository.ts';
import {PlannerRepository} from '../lib/planner/storage/repository.ts';
import {catalog,NOW} from './planner-fixture.ts';
export class MemoryKV implements KeyValue {
  values=new Map<string,string>();failWrite=false;failReadAfterWrite=false;quota=Infinity;readsFailed=false;
  getItem(key:string):string|null {if(this.readsFailed)throw Error('readback_unavailable');return this.values.get(key)??null;}
  setItem(key:string,value:string):void {if(this.failWrite||value.length*2>this.quota)throw Error('QuotaExceededError');this.values.set(key,value);if(this.failReadAfterWrite)this.readsFailed=true;}
}
export class MemoryRecovery implements RecoveryStore {
  entries=new Map<string,RecoveryEntry>();failPut=false;
  async put(entry:RecoveryEntry):Promise<void>{if(this.failPut)throw Error('recovery_quota');if(this.entries.has(entry.id))throw Error('duplicate_recovery_id');this.entries.set(entry.id,structuredClone(entry));}
  async get(id:string):Promise<RecoveryEntry|undefined>{const entry=this.entries.get(id);return entry&&structuredClone(entry);}
  async list():Promise<RecoveryMeta[]>{return [...this.entries.values()].map(({raw,...meta})=>structuredClone(meta));}
  async remove(id:string):Promise<void>{this.entries.delete(id);}
}
export class TestLock implements WriteLock {
  mode:'web-locks'|'limited'='web-locks';peers=false;private queue:Promise<unknown>=Promise.resolve();
  run<T>(task:()=>Promise<T>):Promise<T>{const p=this.queue.then(task);this.queue=p.catch(()=>{});return p;}
  otherWriterActive=()=>this.peers;
}
let sequence=0;
export function setup(kv=new MemoryKV(),recovery=new MemoryRecovery(),lock=new TestLock()) {
  const repo=new PlannerRepository({kv,recovery,lock,catalog,now:()=>NOW,uuid:()=>'test-'+(++sequence)});repo.load();return {repo,kv,recovery,lock};
}
