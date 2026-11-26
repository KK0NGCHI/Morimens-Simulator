import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,NOW,legacyV3,state,preset} from '../planner-fixture.ts';
import {MemoryKV,setup} from '../storage-fixture.ts';
import {STORE_KEY,validateCanonical} from '../../lib/planner/storage/schema-v4.ts';
import {encodeBackup} from '../../lib/planner/storage/backup.ts';
import {describeGrowth} from '../../lib/planner/domain/growth.ts';
import type {Progression} from '../../lib/planner/domain/types.ts';
import {inspectAndMigrate} from '../../lib/planner/storage/migrations.ts';

test('actual progression edits persist90, family0, skill6 and forced limited5 without populating other skills',async()=>{
  const {repo,kv,recovery,lock}=setup();await repo.dispatch({type:'set-owned',id:'c2',owned:true});
  const source=catalog.items.c2.sourceId,rows=Object.values(catalog.records).filter(r=>r.ownerAwakenerId===source),p:Progression={level:90,talents:{},skills:{}};
  for(const row of rows.filter(r=>r.kind==='talent'&&r.family!=='passive')){const d=describeGrowth(row,catalog);if(d.type==='leveled')p.talents[row.id!]={state:'recorded',value:d.min};}
  const skill=rows.find(r=>r.kind==='skill'&&describeGrowth(r,catalog).type==='leveled')!;p.skills[skill.id!]={state:'recorded',value:6};assert.equal((await repo.dispatch({type:'set-progression',id:'c2',value:p})).ok,true);
  const reloaded=setup(kv,recovery,lock).repo;assert.deepEqual(reloaded.getSnapshot().confirmed!.inventory.c2.progression,p);const before=kv.getItem(STORE_KEY);p.level=0;assert.equal((await reloaded.dispatch({type:'set-progression',id:'c2',value:p})).ok,false);assert.equal(kv.getItem(STORE_KEY),before);
  await reloaded.dispatch({type:'set-owned',id:'c1',owned:true});assert.equal(reloaded.getSnapshot().confirmed!.inventory.c1.progression!.level,1);const registered=reloaded.getSnapshot().confirmed!.inventory.c1.progression!;assert.ok(Object.keys(registered.skills).length>0);assert.ok(Object.values(registered.skills).every(v=>v.value===1));
  const bad=state();bad.inventory.c1={owned:true,exalt:0};assert.throws(()=>validateCanonical(bad,catalog),/limited_potential_missing/);
});
test('restore accepts verified envelopes, archives imported legacy bytes as well as replaced current bytes',async()=>{
  const {repo,recovery}=setup();await repo.dispatch({type:'set-note',id:'c1',value:'current'});const legacy=legacyV3();legacy.notes.c1='import';const raw=JSON.stringify({...legacy,specialOriginal:{untouched:true}}),preview=await repo.prepareRestore(raw);assert.equal((await repo.commitRestore(preview,true)).ok,true);
  assert.ok([...recovery.entries.values()].some(e=>e.raw===raw));assert.ok([...recovery.entries.values()].some(e=>e.reason==='restore'&&e.raw.includes('current')));
  const portable=await repo.portableSnapshot();assert.ok(Object.values(portable.extensions).includes(raw));
  const backup=await encodeBackup(portable,NOW),p=await repo.prepareRestore(backup);assert.equal((await repo.commitRestore(p,true)).ok,true);assert.equal(repo.getSnapshot().confirmed!.notes.c1,'import');
});
test('corrupt current data is checkpointed before valid restore, not replaced by a fresh empty backup',async()=>{
  const kv=new MemoryKV();kv.values.set(STORE_KEY,'{bad current');const {repo,recovery}=setup(kv);const p=await repo.prepareRestore(JSON.stringify(state()));assert.equal((await repo.commitRestore(p,true)).ok,true);assert.ok([...recovery.entries.values()].some(e=>e.raw==='{bad current'));assert.equal(repo.getSnapshot().status,'ready');
});
test('missing/corrupt long-term archives prevent false complete exports; referenced archives cannot be deleted',async()=>{
  const kv=new MemoryKV(),v={...legacyV3(),legacyV2:{complete:'raw'}};kv.values.set(STORE_KEY,JSON.stringify(v));const {repo,recovery}=setup(kv);await repo.commitMigration(true);const ref=repo.getSnapshot().confirmed!.archiveRefs.find(r=>r.kind==='legacyV2')!;
  await assert.rejects(repo.deleteRecovery(ref.id,true),/referenced/);const record=recovery.entries.get(ref.id)!;record.raw='{}';await assert.rejects(repo.portableSnapshot(),/integrity/);
});
test('known key/wheel cannot acquire growth or bonds through malformed restore; invalid stat pool is rejected',async()=>{
  const s=state();s.inventory.k1={owned:true,exalt:0,progression:{level:1,talents:{},skills:{}}};assert.throws(()=>validateCanonical(s,catalog),/wrong_kind/);
  const v={...legacyV3(),schemaVersion:4,format:'future-format'};assert.throws(()=>inspectAndMigrate(JSON.stringify(v),catalog,NOW),/unsupported_format/);
  const pool=state();pool.covenants.presets=[preset()];pool.covenants.presets[0].parts[0].mainStat.statId='amp';assert.throws(()=>validateCanonical(pool,catalog),/main_stat_pool/);
  const keyBond=state();keyBond.inventory.k1={owned:true,exalt:0};keyBond.covenants.presets=[preset('p','owned')];keyBond.bonds.p='k1';assert.throws(()=>validateCanonical(keyBond,catalog),/bond_wrong_kind/);
});
test('limited single-tab mode also supports checkpointed bond changes instead of blocking all personal features',async()=>{
  const {repo,lock,recovery}=setup();lock.mode='limited';repo.acknowledgeLimitedMode();await repo.dispatch({type:'set-owned',id:'c1',owned:true});const p=preset('limited');await repo.dispatch({type:'create-preset',preset:p});p.status='owned';await repo.dispatch({type:'update-preset',preset:p});assert.equal((await repo.dispatch({type:'bind',characterId:'c1',presetId:p.id})).ok,true);assert.equal(repo.getSnapshot().confirmed!.bonds[p.id],'c1');assert.ok([...recovery.entries.values()].some(e=>e.reason==='bind'));assert.equal((await repo.dispatch({type:'reset',confirmed:true})).ok,false);assert.ok(repo.getSnapshot().confirmed!.inventory.c1.owned);
});
test('unresolved IDs remain intact and are exposed as diagnostics, without rewriting them on read',async()=>{
  const s=state();s.inventory.unknown={owned:true,exalt:9};s.notes.unknown='memo';s.covenants.presets=[preset('p','owned')];s.bonds.p='unknown';const kv=new MemoryKV(),raw=JSON.stringify(s);kv.values.set(STORE_KEY,raw);const {repo}=setup(kv);assert.equal(repo.getSnapshot().status,'ready');assert.equal(kv.getItem(STORE_KEY),raw);assert.ok(repo.getSnapshot().issues.some(i=>i.code==='unknown_inventory_id'));assert.ok(repo.getSnapshot().issues.some(i=>i.code==='unresolved_bond'));await repo.dispatch({type:'set-note',id:'c1',value:'other edit'});assert.equal(repo.getSnapshot().confirmed!.inventory.unknown.exalt,9);assert.equal(repo.getSnapshot().confirmed!.bonds.p,'unknown');
});
test('unsubmitted editor drafts protect against storage events and stale forms captured before another tab wrote',async()=>{
  const {repo,kv,recovery,lock}=setup();await repo.dispatch({type:'set-note',id:'c1',value:'base'});const s=repo.getSnapshot().confirmed!,stamp={revision:s.revision,commitId:s.commitId};repo.stageEditorDraft({text:'unsaved editor text'},stamp);const other=setup(kv,recovery,lock).repo;await other.dispatch({type:'set-note',id:'c1',value:'other tab'});repo.observeExternal();assert.equal(repo.getSnapshot().status,'conflict');assert.match(repo.exportDraft(),/unsaved editor text/);assert.equal(repo.load().status,'conflict');assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'stale'})).ok,false);
  repo.load({discardDrafts:true});assert.equal(repo.getSnapshot().confirmed!.notes.c1,'other tab');assert.deepEqual(await repo.dispatch({type:'set-note',id:'c1',value:'stale'},stamp),{ok:false,code:'storage_conflict'});
});
test('edits entered while a save is waiting are retained instead of being cleared by the earlier completion',async()=>{
  const {repo,kv}=setup();const s=repo.getSnapshot().confirmed!,stamp={revision:s.revision,commitId:s.commitId};repo.stageEditorDraft({text:'first'},stamp);const writing=repo.dispatch({type:'set-note',id:'c1',value:'first'},stamp);repo.stageEditorDraft({text:'newer unsaved'},stamp);assert.equal((await writing).ok,true);assert.equal(JSON.parse(kv.getItem(STORE_KEY)!).notes.c1,'first');assert.equal(repo.getSnapshot().status,'conflict');assert.match(repo.exportDraft(),/newer unsaved/);
});
