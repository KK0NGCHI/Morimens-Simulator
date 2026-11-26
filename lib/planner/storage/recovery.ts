import {ensure} from './errors.ts';
import {utf8Bytes} from './limits.ts';

export interface RecoveryEntry {id:string;kind:'checkpoint'|'legacyV2'|'orphans'|'source'|'draft';reason:string;createdAt:string;bytes:number;sha256:string;raw:string;sourceKey:string;sourceRevision:number|null}
export type RecoveryMeta=Omit<RecoveryEntry,'raw'>;
export interface RecoveryStore {put(entry:RecoveryEntry):Promise<void>;get(id:string):Promise<RecoveryEntry|undefined>;list():Promise<RecoveryMeta[]>;remove(id:string):Promise<void>}
export async function digest(raw:string):Promise<string> {return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export async function verifyEntry(entry:RecoveryEntry):Promise<void> {ensure(utf8Bytes(entry.raw)===entry.bytes&&await digest(entry.raw)===entry.sha256,'recovery_integrity');}
export async function writeVerified(store:RecoveryStore,entry:RecoveryEntry):Promise<void> {await verifyEntry(entry);await store.put(entry);const actual=await store.get(entry.id);ensure(actual&&actual.sha256===entry.sha256,'recovery_write_failed');await verifyEntry(actual);}
export class IndexedDBRecovery implements RecoveryStore {
  private database:Promise<IDBDatabase>|undefined;
  private readonly databaseName:string;
  constructor(databaseName='morimens-planner-recovery'){this.databaseName=databaseName;}
  close(){void this.database?.then(db=>db.close(),()=>{});this.database=undefined;}
  private open():Promise<IDBDatabase> {
    if(!this.database)this.database=new Promise((resolve,reject)=>{
      let blocked=false;
      const request=indexedDB.open(this.databaseName,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('entries',{keyPath:'id'});
      request.onsuccess=()=>{if(blocked){request.result.close();return;}request.result.onversionchange=()=>{request.result.close();this.database=undefined;};resolve(request.result);};
      request.onerror=()=>{this.database=undefined;reject(request.error);};request.onblocked=()=>{blocked=true;this.database=undefined;reject(Error('recovery_blocked'));};
    });return this.database;
  }
  private async request<T>(mode:IDBTransactionMode,operation:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T> {
    const db=await this.open();return new Promise((resolve,reject)=>{
      const tx=db.transaction('entries',mode),req=operation(tx.objectStore('entries'));
      tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('recovery_aborted'));
    });
  }
  async put(entry:RecoveryEntry):Promise<void> {await this.request('readwrite',s=>s.add(entry));}
  get(id:string):Promise<RecoveryEntry|undefined> {return this.request('readonly',s=>s.get(id));}
  async remove(id:string):Promise<void> {await this.request('readwrite',s=>s.delete(id));}
  async list():Promise<RecoveryMeta[]> {
    const db=await this.open();return new Promise((resolve,reject)=>{
      const rows:RecoveryMeta[]=[],tx=db.transaction('entries','readonly'),req=tx.objectStore('entries').openCursor();
      req.onsuccess=()=>{const cursor=req.result;if(cursor){const {raw,...meta}=cursor.value as RecoveryEntry;rows.push(meta);cursor.continue();}};
      tx.oncomplete=()=>resolve(rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  }
}
