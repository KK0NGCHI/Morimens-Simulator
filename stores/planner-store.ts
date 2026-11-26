import {PlannerRepository} from '../lib/planner/storage/repository.ts';
import {IndexedDBRecovery} from '../lib/planner/storage/recovery.ts';
import {createBrowserWriteLock} from '../lib/planner/storage/locks.ts';
import type {Catalog} from '../lib/planner/domain/types.ts';

// React can subscribe through useSyncExternalStore after P0 compatibility is verified.
export function createBrowserPlannerStore(catalog:Catalog) {
  const lock=createBrowserWriteLock();
  const repository=new PlannerRepository({catalog,lock,kv:localStorage,recovery:new IndexedDBRecovery(),now:()=>new Date().toISOString(),uuid:()=>crypto.randomUUID()});
  const changed=(event:StorageEvent)=>{if(event.key==='morimens.dzone.v2'||event.key==='morimens.dzone.v05'||event.key===null)repository.observeExternal();};
  window.addEventListener('storage',changed);repository.load();
  return {repository,subscribe:repository.subscribe,getSnapshot:repository.getSnapshot,dispose:()=>{window.removeEventListener('storage',changed);lock.close?.();}};
}
