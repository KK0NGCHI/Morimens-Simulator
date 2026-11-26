import test from 'node:test';import assert from 'node:assert/strict';
import {setup,MemoryKV,MemoryRecovery} from '../storage-fixture.ts';
import {legacyV3,catalog,NOW} from '../planner-fixture.ts';
import {STORE_KEY} from '../../lib/planner/storage/schema-v4.ts';
import {inspectAndMigrate} from '../../lib/planner/storage/migrations.ts';
import {createDescriptionResolver} from '../../lib/planner/domain/descriptions.ts';
const stamp=(repo:ReturnType<typeof setup>['repo'])=>{const s=repo.getSnapshot().confirmed!;return {revision:s.revision,commitId:s.commitId};};
test('unrelated saves and successful submissions preserve other editors; stale tokens cannot submit',async()=>{
 const {repo}=setup();const base=stamp(repo);
 const a=repo.stageEditorDraft({level:90},base,'growth:c1');repo.stageEditorDraft({memo:'draft B'},base,'note:c2');
 assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'unrelated'})).ok,true);
 assert.equal(repo.getSnapshot().editorDrafts['growth:c1'].value && repo.getSnapshot().editorDrafts['growth:c1'].version,a.version);
 assert.equal(Object.keys(repo.getSnapshot().editorDrafts).length,2);
 assert.deepEqual(await repo.dispatch({type:'set-note',id:'c2',value:'stale'},undefined,{...a,version:999}),{ok:false,code:'stale_editor_submission'});
 // Deliberate re-review against the current stamp, not automatic rebase.
 const b=repo.stageEditorDraft({memo:'reviewed'},stamp(repo),'note:c2');
 assert.equal((await repo.dispatch({type:'set-note',id:'c2',value:'reviewed'},undefined,b)).ok,true);
 assert.deepEqual(Object.keys(repo.getSnapshot().editorDrafts),['growth:c1']);assert.equal(repo.getSnapshot().status,'dirty');
});
test('a later version of the submitted editor cannot be erased by an earlier save',async()=>{
 const {repo}=setup(),base=stamp(repo);const first=repo.stageEditorDraft({note:'first'},base,'note:c1');
 const task=repo.dispatch({type:'set-note',id:'c1',value:'first'},base,first);const second=repo.stageEditorDraft({note:'second'},base,'note:c1');
 assert.equal((await task).ok,true);assert.equal(repo.getSnapshot().editorDrafts['note:c1'].version,second.version);assert.equal(repo.getSnapshot().status,'conflict');
});
test('archive loss detected on load, active recovery explicitly incomplete and not a restore payload',async()=>{
 const kv=new MemoryKV(),recovery=new MemoryRecovery();kv.values.set(STORE_KEY,JSON.stringify({...legacyV3(),legacyV2:{raw:'keep'}}));const {repo}=setup(kv,recovery);
 assert.equal((await repo.commitMigration(true)).ok,true);const ref=repo.getSnapshot().confirmed!.archiveRefs.find(r=>r.kind==='legacyV2')!;await recovery.remove(ref.id);
 const reloaded=setup(kv,recovery).repo;assert.equal((await reloaded.refreshArchiveHealth()).status,'degraded');assert.equal(reloaded.getSnapshot().archiveHealth.issues[0].code,'referenced_archive_missing');
 assert.equal((await reloaded.dispatch({type:'set-note',id:'c1',value:'active survives'})).ok,true);
 await assert.rejects(()=>reloaded.portableSnapshot(),/referenced_archive_missing/);
 const partial=await reloaded.exportActiveRecovery();assert.equal(JSON.parse(partial).complete,false);assert.equal(JSON.parse(partial).activeRecord.notes.c1,'active survives');await assert.rejects(()=>reloaded.prepareRestore(partial),/partial_recovery_not_full_backup/);
});
test('archive access and content errors are separately surfaced',async()=>{
 const kv=new MemoryKV(),recovery=new MemoryRecovery();kv.values.set(STORE_KEY,JSON.stringify({...legacyV3(),legacyV2:{raw:'keep'}}));const {repo}=setup(kv,recovery);await repo.commitMigration(true);const ref=repo.getSnapshot().confirmed!.archiveRefs.find(r=>r.kind==='legacyV2')!;
 recovery.entries.get(ref.id)!.raw='tampered';assert.equal((await repo.refreshArchiveHealth()).issues[0].code,'recovery_integrity');
 recovery.get=async()=>{throw Error('idb_unavailable');};assert.ok((await repo.refreshArchiveHealth()).issues.every(x=>x.code==='idb_unavailable'));
});
test('dependent effects distinguish assumed preview from explicit reference level',()=>{
 const r=createDescriptionResolver(catalog),row=catalog.records['enlighten.caecus.bloodline-awaken'];const assumed=r.resolve(row);assert.equal(assumed.status,'preview');assert.equal(assumed.confirmed,false);assert.equal(assumed.assumption,'dependent_level_not_supplied');assert.equal(r.resolve(row,6).status,'resolved');
});
test('mixed v2 migration exposes exact original slots and output slots and requires confirmation',()=>{
 const piece=(slot:number,setId:string)=>({slot,setId,upgradeLevel:12,mainStat:{statId:'crit'},subStats:[]});const raw=JSON.stringify({...legacyV3(),schemaVersion:2,covenants:{pieces:{a:piece(1,'setA'),b:piece(3,'setB')},presets:[{id:'p',name:'mixed',pieceIds:['a',null,'b',null,null,null]},{id:'p_set_1',name:'reserved',pieceIds:[null,null,null,null,null,null]}]}});
 const plan=inspectAndMigrate(raw,catalog,NOW);assert.equal(plan.requiresConfirmation,true);assert.deepEqual(plan.presetSplits[0].originalSlots,[1,3]);assert.deepEqual(plan.presetSplits[0].outputs.map(o=>o.slots),[[1],[3]]);assert.equal(plan.presetSplits[0].outputs[1].id,'p_set_2');assert.equal(plan.state.covenants.presets.length,3);assert.equal(plan.raw,raw);
});
test('explicit draft review can recover from own-save stale draft but never bypass an external write',async()=>{
 const {repo,kv}=setup();const base=stamp(repo);repo.stageEditorDraft({level:90},base,'growth:c1');await repo.dispatch({type:'set-note',id:'c2',value:'own save'});repo.stageEditorDraft({level:89},base,'growth:c1');assert.equal(repo.getSnapshot().status,'conflict');
 const token=repo.reviewEditorDraft('growth:c1',stamp(repo));assert.equal(repo.getSnapshot().status,'dirty');assert.equal(repo.getSnapshot().editorDrafts['growth:c1'].version,token.version);
 const external=JSON.parse(kv.getItem(STORE_KEY)!);external.commitId='external';kv.values.set(STORE_KEY,JSON.stringify(external));repo.observeExternal();assert.throws(()=>repo.reviewEditorDraft('growth:c1',stamp(repo)),/storage_conflict/);
});
test('progression and exalt save in one validated command without partial writes',async()=>{
 const {repo,kv}=setup();await repo.dispatch({type:'set-owned',id:'c1',owned:true});const old=kv.getItem(STORE_KEY);const p=repo.getSnapshot().confirmed!.inventory.c1.progression!;
 const rejected=await repo.dispatch({type:'set-progression',id:'c1',value:{...p,level:90},exalt:16});assert.equal(rejected.ok,false);assert.equal(kv.getItem(STORE_KEY),old);
 const saved=await repo.dispatch({type:'set-progression',id:'c1',value:{...p,level:90},exalt:15});assert.equal(saved.ok,true);assert.equal(repo.getSnapshot().confirmed!.inventory.c1.exalt,15);assert.equal(repo.getSnapshot().confirmed!.inventory.c1.progression!.level,90);
});
test('a valid token for one editor cannot clear a different editor through an unrelated command',async()=>{
 const {repo}=setup();const token=repo.stageEditorDraft({level:90},stamp(repo),'growth:c1');assert.deepEqual(await repo.dispatch({type:'set-note',id:'c1',value:'memo'},undefined,token),{ok:false,code:'editor_command_mismatch'});assert.equal(repo.getSnapshot().editorDrafts['growth:c1'].version,token.version);
});
