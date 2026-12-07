import test from 'node:test';import assert from 'node:assert/strict';
import {state,preset,catalog,NOW} from '../planner-fixture.ts';
import {setup,MemoryKV,MemoryRecovery,TestLock} from '../storage-fixture.ts';
import {STORE_KEY,validateCanonical} from '../../lib/planner/storage/schema-v4.ts';
import {inspectAndMigrate} from '../../lib/planner/storage/migrations.ts';

test('shared exclusive lock yields exactly one successful writer and one conflict, keeping the loser draft',async()=>{
  const kv=new MemoryKV(),recovery=new MemoryRecovery(),lock=new TestLock();const a=setup(kv,recovery,lock).repo,b=setup(kv,recovery,lock).repo;
  const r=await Promise.all([a.dispatch({type:'set-note',id:'c1',value:'A'}),b.dispatch({type:'set-note',id:'c2',value:'B'})]);assert.equal(r.filter(r=>r.ok).length,1);assert.equal(r.find(r=>!r.ok)?.code,'storage_conflict');assert.equal(b.getSnapshot().draft?.type,'set-note');assert.equal(JSON.parse(kv.getItem(STORE_KEY)!).revision,1);assert.equal(JSON.parse(kv.getItem(STORE_KEY)!).notes.c1,'A');
});
test('limited mode allows acknowledged ordinary edits, detects another tab, and blocks unsafe migration/restore',async()=>{
  const lock=new TestLock();lock.mode='limited';const {repo,kv}=setup(undefined,undefined,lock);
  assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'a'})).ok,false);repo.acknowledgeLimitedMode();assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'a'})).ok,true);assert.ok(repo.getSnapshot().warnings.includes('limited_single_tab_mode_no_atomic_guarantee'));
  lock.peers=true;assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'b'})).ok,false);assert.equal(JSON.parse(kv.getItem(STORE_KEY)!).notes.c1,'a');lock.peers=false;
  const preview=await repo.prepareRestore(JSON.stringify(state()));assert.deepEqual(await repo.commitRestore(preview,true),{ok:false,code:'web_locks_required_for_destructive_operation'});
});
test('quota failure never reports saved or replaces confirmed state and preserves retryable draft',async()=>{
  const {repo,kv}=setup();assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'old'})).ok,true);const old=kv.getItem(STORE_KEY),snapshot=repo.getSnapshot().confirmed;kv.failWrite=true;
  const result=await repo.dispatch({type:'set-note',id:'c1',value:'new'});assert.equal(result.ok,false);assert.equal(repo.getSnapshot().status,'error');assert.equal(repo.getSnapshot().confirmed,snapshot);assert.equal(kv.getItem(STORE_KEY),old);assert.equal(repo.getSnapshot().draft?.type,'set-note');kv.failWrite=false;assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'new'})).ok,true);
});
test('2MiB is only a warning; valid existing data is editable even when archive storage is unavailable',async()=>{
  const kv=new MemoryKV(),r=new MemoryRecovery(),s=state();s.legacyV2={blob:'x'.repeat(1100*1024)};kv.quota=4*1024*1024;kv.values.set(STORE_KEY,JSON.stringify(s));r.failPut=true;const {repo}=setup(kv,r);
  assert.equal(repo.getSnapshot().status,'ready');assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'still editable'})).ok,true);assert.ok(repo.getSnapshot().warnings.includes('large_active_record'));assert.deepEqual(repo.getSnapshot().confirmed!.legacyV2,s.legacyV2);
});
test('restore requires a verified checkpoint; quota/checkpoint failures keep raw and memory unchanged',async()=>{
  const {repo,kv,recovery}=setup();await repo.dispatch({type:'set-note',id:'c1',value:'old'});const old=kv.getItem(STORE_KEY),before=repo.getSnapshot().confirmed;const target=state();target.notes.c1='replacement';const preview=await repo.prepareRestore(JSON.stringify(target));recovery.failPut=true;
  assert.equal((await repo.commitRestore(preview,true)).ok,false);assert.equal(kv.getItem(STORE_KEY),old);assert.equal(repo.getSnapshot().confirmed,before);recovery.failPut=false;
  assert.equal((await repo.commitRestore(preview,true)).ok,true);assert.ok([...recovery.entries.values()].some(e=>e.raw===old&&e.reason==='restore'));assert.equal(repo.getSnapshot().confirmed!.revision,2);assert.equal(repo.getSnapshot().confirmed!.notes.c1,'replacement');
});
test('restore ignores mutable preview state and rejects a stale base or changed preview bytes',async()=>{
  const {repo}=setup();await repo.dispatch({type:'set-note',id:'c1',value:'old'});const preview=await repo.prepareRestore(JSON.stringify(state()));preview.plan.state.notes.c1='injected';assert.equal((await repo.commitRestore(preview,true)).ok,true);assert.equal(repo.getSnapshot().confirmed!.notes.c1,undefined);
  const stale=await repo.prepareRestore(JSON.stringify(state()));await repo.dispatch({type:'set-note',id:'c1',value:'next'});assert.deepEqual(await repo.commitRestore(stale,true),{ok:false,code:'stale_restore_preview'});
  const bad=await repo.prepareRestore(JSON.stringify(state()));bad.plan.raw+=' ';assert.equal((await repo.commitRestore(bad,true)).ok,false);
});
test('migration checkpoint failure leaves original v3 byte-for-byte; source archive is not required for ordinary reads',async()=>{
  const raw=JSON.stringify({...state(),schemaVersion:3}),kv=new MemoryKV();kv.values.set(STORE_KEY,raw);const recovery=new MemoryRecovery();recovery.failPut=true;const {repo}=setup(kv,recovery);
  assert.equal(repo.getSnapshot().status,'migration');assert.equal((await repo.commitMigration(true)).ok,false);assert.equal(kv.getItem(STORE_KEY),raw);assert.equal(repo.getSnapshot().confirmed,null);
});
test('storage events retain dirty drafts and same revision/different commit IDs block stale writes',async()=>{
  const {repo,kv}=setup();await repo.dispatch({type:'set-note',id:'c1',value:'old'});kv.failWrite=true;await repo.dispatch({type:'set-note',id:'c1',value:'draft'});kv.failWrite=false;const other=JSON.parse(kv.getItem(STORE_KEY)!);other.commitId='different-same-revision';kv.values.set(STORE_KEY,JSON.stringify(other));repo.observeExternal();assert.equal(repo.getSnapshot().status,'conflict');assert.match(repo.exportDraft(),/draft/);assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'overwrite'})).ok,false);
});
test('write then unreadable readback becomes outcome-unknown and blocks blind retries',async()=>{
  const {repo,kv}=setup();kv.failReadAfterWrite=true;assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'written'})).ok,false);assert.equal(repo.getSnapshot().status,'outcome-unknown');assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'retry'})).ok,false);kv.readsFailed=false;kv.failReadAfterWrite=false;repo.load({discardDrafts:true});assert.equal(repo.getSnapshot().confirmed!.notes.c1,'written');
});
test('100/101 deck and6000/6001 preset boundaries apply before persistence',async()=>{
  const s=state();s.decks=Array.from({length:100},(_,i)=>({...s.decks[0],id:i+1}));s.next=101;const kv=new MemoryKV();kv.values.set(STORE_KEY,JSON.stringify(s));const {repo}=setup(kv);const old=kv.getItem(STORE_KEY);assert.equal((await repo.dispatch({type:'add-deck'})).ok,false);assert.equal(kv.getItem(STORE_KEY),old);
  s.covenants.presets=Array.from({length:6000},(_,i)=>preset('p'+i));validateCanonical(s,catalog);s.covenants.presets.push(preset('overflow'));assert.throws(()=>validateCanonical(s,catalog),/preset_count/);
});
test('bond transfer/delete/status/clone/unown are single commits with rollback on quota failure',async()=>{
  const {repo,kv}=setup();for(const id of ['c1','c2'])assert.equal((await repo.dispatch({type:'set-owned',id,owned:true})).ok,true);
  const p=preset('p');await repo.dispatch({type:'create-preset',preset:p});p.status='owned';await repo.dispatch({type:'update-preset',preset:p});await repo.dispatch({type:'bind',characterId:'c1',presetId:'p'});assert.deepEqual(repo.getSnapshot().confirmed!.bonds,{p:'c1'});
  kv.failWrite=true;assert.equal((await repo.dispatch({type:'bind',characterId:'c2',presetId:'p',confirmed:true})).ok,false);assert.deepEqual(repo.getSnapshot().confirmed!.bonds,{p:'c1'});kv.failWrite=false;await repo.dispatch({type:'bind',characterId:'c2',presetId:'p',confirmed:true});assert.deepEqual(repo.getSnapshot().confirmed!.bonds,{p:'c2'});
  await repo.dispatch({type:'clone-preset',id:'p',newId:'copy'});assert.equal(repo.getSnapshot().confirmed!.covenants.presets.find(p=>p.id==='copy')!.status,'planned');assert.equal(repo.getSnapshot().confirmed!.bonds.copy,undefined);
  p.status='planned';await repo.dispatch({type:'update-preset',preset:p,confirmed:true});assert.deepEqual(repo.getSnapshot().confirmed!.bonds,{});p.status='owned';await repo.dispatch({type:'update-preset',preset:p});await repo.dispatch({type:'bind',characterId:'c1',presetId:'p'});await repo.dispatch({type:'set-owned',id:'c1',owned:false,confirmed:true});assert.deepEqual(repo.getSnapshot().confirmed!.bonds,{});
});
test('reset clears collection/progression/bonds but keeps presets, notes and archive references',async()=>{
  const {repo}=setup();await repo.dispatch({type:'set-owned',id:'c1',owned:true});await repo.dispatch({type:'create-preset',preset:preset()});await repo.dispatch({type:'set-note',id:'c1',value:'memo'});assert.equal((await repo.dispatch({type:'reset',confirmed:true})).ok,true);const s=repo.getSnapshot().confirmed!;assert.deepEqual(s.inventory,{});assert.deepEqual(s.bonds,{});assert.equal(s.notes.c1,'memo');assert.equal(s.covenants.presets.length,1);assert.equal(s.decks.length,0);
  assert.equal((await repo.dispatch({type:'add-deck'})).ok,true);assert.equal(repo.getSnapshot().confirmed!.decks[0].id,1);
});
test('recovery management exposes count/date/reason/bytes, exports verified bytes, and requires explicit deletion',async()=>{
  const {repo}=setup();await repo.dispatch({type:'set-note',id:'c1',value:'old'});await repo.dispatch({type:'reset',confirmed:true});const summary=await repo.recoverySummary();assert.equal(summary.count,1);assert.ok(summary.bytes>0);assert.equal(summary.entries[0].createdAt,NOW);assert.equal(summary.entries[0].reason,'reset');assert.equal('raw'in summary.entries[0],false);assert.match(await repo.exportRecovery(summary.entries[0].id),/old/);await assert.rejects(repo.deleteRecovery(summary.entries[0].id,false),/confirmation/);await repo.deleteRecovery(summary.entries[0].id,true);assert.equal((await repo.recoverySummary()).count,0);
});
