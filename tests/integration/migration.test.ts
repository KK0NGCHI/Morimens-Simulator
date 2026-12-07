import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,NOW,state,preset,legacyV3} from '../planner-fixture.ts';
import {setup,MemoryKV} from '../storage-fixture.ts';
import {STORE_KEY,OLD_KEY,validateCanonical} from '../../lib/planner/storage/schema-v4.ts';
import {inspectAndMigrate} from '../../lib/planner/storage/migrations.ts';
import {encodeBackup,decodeBackup} from '../../lib/planner/storage/backup.ts';
import {digest} from '../../lib/planner/storage/recovery.ts';

test('v3 preserves IDs/exalt/notes/presets/extras; only locked potential is filled, with raw recovery before writing',async()=>{
  const v=legacyV3();v.inventory.c1={owned:true,exalt:15};v.inventory.unknown={owned:true,exalt:7};v.decks[0].characters[0].id='missing-character';v.notes.c1='memo';v.covenants.presets.push(preset());const input={...v,legacyV2:{original:'kept'},future:{raw:'field'}};const raw=JSON.stringify(input),kv=new MemoryKV();kv.values.set(STORE_KEY,raw);const {repo,recovery}=setup(kv);
  assert.equal(repo.getSnapshot().status,'migration');assert.equal(kv.getItem(STORE_KEY),raw);const done=await repo.commitMigration(true);assert.equal(done.ok,true);const s=repo.getSnapshot().confirmed!;
  assert.equal(s.inventory.c1.exalt,15);assert.equal(s.inventory.c1.progression!.level,null);assert.deepEqual(s.inventory.c1.progression!.skills,{});assert.equal(s.inventory.unknown.exalt,7);assert.equal(s.decks[0].characters[0].id,'missing-character');assert.equal(s.notes.c1,'memo');assert.equal(s.covenants.presets[0].status,'unclassified');assert.deepEqual(s.extensions.root,{future:{raw:'field'}});assert.equal(s.legacyV2,undefined);assert.ok(s.archiveRefs.some(r=>r.kind==='legacyV2'));
  assert.ok([...recovery.entries.values()].some(e=>e.raw===raw&&e.reason==='migration'));assert.deepEqual((await repo.portableSnapshot()).legacyV2,input.legacyV2);
});
test('all v3 existing exalt integers0..15 survive migration',()=>{
  for(let n=0;n<=15;n++){const v=legacyV3();v.inventory.c2={owned:true,exalt:n};assert.equal(inspectAndMigrate(JSON.stringify(v),catalog,NOW).state.inventory.c2.exalt,n);}
});
test('actual v05 key is preserved, malformed extras are archived, short deck lists pad without deleting IDs',async()=>{
  const raw=JSON.stringify({decks:[{id:8,name:'old',characters:[],key:null}],inventory:{c2:{owned:true,exalt:15}},unknownField:'untouched'});const kv=new MemoryKV();kv.values.set(OLD_KEY,raw);const {repo,recovery}=setup(kv);
  assert.equal(repo.getSnapshot().migration!.from,'v05');assert.equal((await repo.commitMigration(true)).ok,true);assert.equal(kv.getItem(OLD_KEY),raw);const s=repo.getSnapshot().confirmed!;assert.equal(s.decks.length,1);assert.equal(s.decks[0].id,8);assert.equal(s.inventory.c2.exalt,15);assert.ok([...recovery.entries.values()].some(e=>e.sourceKey===OLD_KEY&&e.raw===raw));
});
test('v2 mixed sets split losslessly through complete legacy archive, including targets and extra substats',()=>{
  const v=legacyV3();const piece=(id:string,slot:number,setId:string)=>({id,slot,setId,customSet:'',status:'planned',upgradeLevel:12,mainStat:{statId:'crit',value:99},subStats:[{statId:'crit',value:.2},{statId:'critDmg',value:.6},{statId:'amp',value:.4},{statId:'sigil',value:.3}],target:{statId:'amp',value:1},note:'part memo'});
  const input={...v,schemaVersion:2,covenants:{pieces:{a:piece('a',1,'setA'),b:piece('b',2,'setB'),unused:piece('unused',3,'unused')},presets:[{id:'p',name:'mixed',note:'preset memo',tags:'tags',favorite:true,pieceIds:['a','b',null,null,null,null]}]}};
  const original=JSON.stringify(input),out=inspectAndMigrate(original,catalog,NOW);assert.equal(out.state.covenants.presets.length,2);assert.deepEqual(out.state.legacyV2,input);assert.equal(JSON.stringify(input),original);assert.equal(out.state.covenants.presets[0].parts[0].subStats[0].rank,1);assert.equal(out.state.covenants.presets[0].parts[0].subStats[0].target.rank,null);
});
test('candidate-v4 progression/status/bond migrate, unknown growth and duplicate bonds are kept as orphans',()=>{
  const v=legacyV3();v.covenants.presets=[preset('p','owned')];const input={...v,schemaVersion:4,inventory:{c1:{owned:true,exalt:15,progression:{level:90,talentLevels:{'talent.24.gnostic-potential':0},skillLevels:{'missing-skill':6}},boundCovenantPresetId:'p'},c2:{owned:true,exalt:0,boundCovenantPresetId:'p'}}};
  const s=inspectAndMigrate(JSON.stringify(input),catalog,NOW).state;assert.deepEqual(s.bonds,{});assert.equal(s.orphans.filter(o=>o.reason==='unresolved_bond').length,2);assert.ok(s.orphans.some(o=>o.reason==='unresolved_growth'));assert.equal(s.inventory.c1.progression!.level,90);assert.equal(s.inventory.c1.progression!.talents['talent.24.gnostic-potential'].value,5);
});
test('corrupt, unsafe, oversized counts and future versions cannot overwrite current raw',async()=>{
  const kv=new MemoryKV();kv.values.set(STORE_KEY,'{broken');const {repo}=setup(kv);assert.equal(repo.getSnapshot().status,'corrupt');assert.equal(repo.exportCurrentRaw(),'{broken');assert.equal((await repo.dispatch({type:'set-note',id:'c1',value:'x'})).ok,false);
  for(const value of [{...state(),formatRevision:2},{...legacyV3(),decks:Array.from({length:101},(_,i)=>({...state().decks[0],id:i+1}))}])assert.throws(()=>inspectAndMigrate(JSON.stringify(value),catalog,NOW));
  assert.throws(()=>inspectAndMigrate('{"__proto__":{},"decks":[],"inventory":{}}',catalog,NOW));assert.equal(kv.getItem(STORE_KEY),'{broken');
});
test('portable v4 backup roundtrips archives; checksum and public-name format failures are rejected',async()=>{
  const input={...legacyV3(),legacyV2:{everything:'original'}};const kv=new MemoryKV();kv.values.set(STORE_KEY,JSON.stringify(input));const {repo}=setup(kv);assert.equal((await repo.commitMigration(true)).ok,true);
  const portable=await repo.portableSnapshot(),raw=await encodeBackup(portable,NOW),decoded=await decodeBackup(raw);validateCanonical(JSON.parse(decoded),catalog);assert.deepEqual(JSON.parse(decoded).legacyV2,input.legacyV2);assert.equal(JSON.parse(decoded).archiveRefs.length,0);assert.ok(Object.keys(JSON.parse(decoded).extensions).some(k=>k.startsWith('source-archive:')));
  const tampered=JSON.parse(raw);tampered.payload.notes.c1='changed';await assert.rejects(decodeBackup(JSON.stringify(tampered)),/backup_digest/);await assert.rejects(decodeBackup('{"schemaVersion":1,"overrides":{}}'),/separate/);assert.equal(await digest(decoded),JSON.parse(raw).payloadSha256);
});
