import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,state,preset} from '../planner-fixture.ts';
import {primaryBase,calculateSim,validateSim} from '../../lib/planner/domain/simulator/calculate.ts';
import {virtualInput,ownedInput,blankSession} from '../../lib/planner/domain/simulator/session.ts';
import {initialProgression} from '../../lib/planner/domain/growth.ts';
import {parsePreviewRoute,previewHash} from '../../features/preview/navigation.ts';
import {wheelMainValue} from '../../lib/planner/domain/wheel.ts';
import {calculateCovenant} from '../../lib/planner/domain/covenant.ts';
const idFor=(sid:string)=>Object.values(catalog.items).find(x=>x.sourceId===sid)!.id;
const actorForEffect=(id:string)=>idFor(catalog.records[id].ownerAwakenerId!);
test('all recorded Lv.1 primary stats and 24 level 60/90 cross-check',()=>{let count=0;for(const a of Object.values(catalog.actors)){const b=a.primaryScalingBase as number;for(const id of ['CON','ATK','DEF']){assert.equal(primaryBase(b,1,(a.statScaling as Record<string,number>)[id]),(a.baseStatsLv1 as Record<string,number>)[id]);count++;}}assert.equal(count,Object.keys(catalog.actors).length*3);const x=virtualInput(idFor('awakener-0001'),catalog);for(const [l,expected] of [[1,[35,45,20]],[60,[132,168,76]],[90,[182,231,105]]] as const){x.progression.level=l;const r=calculateSim(x,catalog);assert.deepEqual(['CON','ATK','DEF'].map(id=>r.stats[id as 'CON'].contributions.find(c=>c.source==='무보정 기초 성장')?.value),expected);assert.ok(Object.values(r.stats).every(s=>s.totalValue===null&&s.status==='partial'));}});
test('SSR limitation applies in both slots, rejects duplicates, accepts 15+0',()=>{const a=Object.values(catalog.items).filter(i=>i.kind==='wheel'&&i.rarity==='SSR');const x=virtualInput('c1',catalog);x.wheels=[{id:a[0].id,exalt:14},{id:a[1].id,exalt:14}];assert.ok(validateSim(x,catalog).some(s=>s.includes('SSR')));x.wheels[0]!.exalt=15;x.wheels[1]!.exalt=0;assert.deepEqual(validateSim(x,catalog),[]);x.wheels[0]!.exalt=0;x.wheels[1]!.exalt=15;assert.deepEqual(validateSim(x,catalog),[]);x.wheels[0]!.id=x.wheels[1]!.id;assert.ok(validateSim(x,catalog).some(s=>s.includes('중복')));});
test('equipment contributions and bond apply only main options, input is unchanged',()=>{const x=virtualInput('c1',catalog);x.preset=preset();x.preset.parts[0].mainStat.statId=catalog.slotPools[0][0];x.preset.parts[0].subStats[0]={statId:'crit',rank:4,target:{statId:'critDmg',rank:8}};x.bond=true;const original=JSON.stringify(x);const result=calculateSim(x,catalog);assert.equal(result.issues.length,0);const stat=x.preset.parts[0].mainStat.statId;const expected=calculateCovenant(x.preset).mainBase[stat]!;assert.equal(result.stats[stat].contributions.find(c=>c.source==='결속 증가분')?.value,expected*.5);assert.equal(result.stats.crit.contributions.find(c=>c.source==='비밀계약 부 옵션')?.value,.8);assert.equal(JSON.stringify(x),original);});
test('owned mode reads real records, copy virtual edits do not mutate source',()=>{const s=state();s.inventory.c1={owned:true,exalt:12,progression:initialProgression('c1',catalog)};const p=preset('p','owned');p.parts[0].mainStat.statId=catalog.slotPools[0][0];s.covenants.presets.push(p);s.bonds.p='c1';const selection={...blankSession().owned,actorId:'c1',presetId:'p'};const before=JSON.stringify(s);const o=ownedInput(selection,s,catalog)!;assert.equal(o.bond,true);const v=virtualInput('c1',catalog,o);v.exalt=15;v.progression.level=90;v.preset!.name='changed';assert.equal(JSON.stringify(s),before);assert.equal(o.exalt,12);assert.notEqual(o.preset!.name,v.preset!.name);});
test('Doresain and Caecus modifiers affect only correct targets and have partial provenance',()=>{const a=virtualInput(actorForEffect('enlighten.doresain.feasts-overture'),catalog);a.exalt=0;assert.ok(!calculateSim(a,catalog).stats.crit.contributions.some(c=>c.source.startsWith('식전')));a.exalt=1;const r=calculateSim(a,catalog);assert.equal(r.stats.crit.contributions.find(c=>c.source.startsWith('식전'))?.value,Number((r.stats.critDmg.knownValue!*.1).toFixed(8)));const c=virtualInput(actorForEffect('talent.caecus.rebellious-spikes'),catalog);const rc=calculateSim(c,catalog);assert.equal(rc.skillModifiers.find(m=>m.id==='talent.caecus.rebellious-spikes')?.knownValue,rc.stats.sigil.knownValue);assert.ok(!rc.stats.ATK.contributions.some(x=>x.reference.includes('rebellious-spikes')));});
test('all available wheel primary stat values respect source unit and map',()=>{for(const w of Object.values(catalog.items).filter(i=>i.kind==='wheel')){const x=virtualInput('c1',catalog);x.wheels=[{id:w.id,exalt:15},null];const value=wheelMainValue(w.sourceId!,15,catalog);const r=calculateSim(x,catalog);if(value)assert.ok(Object.values(r.stats).some(s=>s.contributions.some(c=>c.source==='명륜 1 주 옵션'&&c.value===value.value)),w.id);}});
test('simulator hash routes are stable and do not include private build',()=>{for(const route of [{page:'sim',mode:'owned',actorId:'c1'},{page:'sim',mode:'virtual',actorId:'c18'}] as const)assert.deepEqual(parsePreviewRoute(previewHash(route)),route);});

test('all 62 actors receive primary potential and substat growth without double-counting initial stage',()=>{
 for(const item of Object.values(catalog.items).filter(i=>i.kind==='character')){
  const a=catalog.actors[item.sourceId!],x=virtualInput(item.id,catalog);x.progression.level=90;x.exalt=15;x.context={edify:5};
  const r=calculateSim(x,catalog);assert.deepEqual(r.issues,[],item.id);
  const p=Object.values(catalog.records).find(v=>v.ownerAwakenerId===a.id&&v.family==='gnostic_potential')!;
  const level=x.progression.talents[p.id!].value;
  for(const id of ['CON','ATK','DEF'] as const)assert.equal(r.stats[id].knownValue,Math.ceil(((a.primaryScalingBase as number)+90+2*level)*(a.statScaling as Record<string,number>)[id]-1e-9),item.id+id);
  for(const s of Object.values(r.stats))assert.ok(s.knownValue===null||Number.isFinite(s.knownValue),item.id);
 }
});
test('Clementine, Mouchette and both Ramona forms receive correct personal stat conversions',()=>{
 const c=virtualInput(actorForEffect('talent.clementine.hive-resonance'),catalog);let r=calculateSim(c,catalog);
 for(const id of ['crit','critDmg'] as const)assert.equal(r.stats[id].contributions.find(x=>x.reference==='talent.clementine.hive-resonance')?.value,Number((r.stats.keyflare.knownValue!*.35).toFixed(8)));
 const m=virtualInput(actorForEffect('enlighten.mouchette.mist-realm-traveler'),catalog);m.exalt=1;r=calculateSim(m,catalog);
 assert.equal(r.stats.crit.contributions.find(x=>x.reference==='enlighten.mouchette.mist-realm-traveler')?.value,Number((r.stats.resist.knownValue!*.15).toFixed(8)));
 for(const id of ['talent.ramona.silverheart-resonance','talent.ramona-timeworn.silverheart-resonance']){const x=virtualInput(actorForEffect(id),catalog);x.context={affinity:4};const r=calculateSim(x,catalog);assert.equal(r.stats.keyflare.contributions.find(c=>c.reference===id)?.value,4.5);}
});
test('realm scenario remains separate from personal stats',()=>{
 const x=virtualInput(actorForEffect('talent.lotan-cetarchon.primordial-breath'),catalog);
 const before=calculateSim(x,catalog);x.context={realm:'pure',teamKeyflare:30};const after=calculateSim(x,catalog);
 assert.deepEqual(after.stats,before.stats);assert.equal(after.skillModifiers.find(m=>m.id.endsWith(':amp'))?.knownValue,100);assert.equal(after.skillModifiers.find(m=>m.id.endsWith(':keyflare'))?.knownValue,30);
});
test('Astral Reign applies common growth and Ryker-specific stats only in the selected environment',()=>{
 const x=virtualInput(actorForEffect('talent.ryker.winner-takes-all'),catalog);
 const id='talent.ryker.soulforge-aptitude';x.progression.talents[id]={state:'recorded',value:10};
 const normal=calculateSim(x,catalog);x.environment='astral-reign';const astral=calculateSim(x,catalog);
 assert.equal(astral.stats.crit.knownValue!-normal.stats.crit.knownValue!,20);assert.equal(Number((astral.stats.sigil.knownValue!-normal.stats.sigil.knownValue!).toFixed(8)),80);
 assert.equal(astral.stats.ATK.knownValue,Math.ceil(normal.stats.ATK.knownValue!*1.3-1e-9));
});

import {PASSIVE_MODIFIERS,DIRECT_PASSIVES,REALM_PASSIVES,activeEffect,passiveCategory} from '../../lib/planner/domain/simulator/passive-rules.ts';
test('all registered effect rules resolve to catalog records and are active only at the required exalt',()=>{
 for(const id of new Set([...Object.keys(PASSIVE_MODIFIERS),...DIRECT_PASSIVES,...Object.keys(REALM_PASSIVES)])){
  const r=catalog.records[id];assert.ok(r?.ownerAwakenerId,id);assert.ok(activeEffect(r,15),id);
  if(r.kind==='enlighten')assert.equal(activeEffect(r,0),false,id);
  else assert.equal(r.family,'passive',id);
 }
 for(const r of Object.values(catalog.records).filter(r=>r.family==='passive'))assert.ok(passiveCategory(r),r.id);
});

import {threePiece,sixPiece} from '../../lib/planner/domain/simulator/set-rules.ts';
test('all 21 covenant 3-piece effects use the recorded stat amount',()=>{
 const expected=[['mastery',12],['aliemus',2.4],['crit',4.8],['critDmg',7.2],['crit',4.8],['resist',16.8],['resist',16.8],['mastery',12],['keyflare',7.2],['amp',7.2],['mastery',12],['aliemus',2.4],['keyflare',7.2],['critDmg',7.2],['sigil',3.6],['resist',25.2],['amp',4.8],['sigil',3.6],['keyflare',7.2],['amp',4.8],['crit',7.2]] as const;
 for(let i=0;i<expected.length;i++){const [id,v]=expected[i],p=preset();p.setId=idFor('covenant-'+String(i+1).padStart(4,'0'));assert.deepEqual(threePiece(p,catalog),{[id]:v});}
});
test('Mouchette: 3-piece resistance enters passive conversion but 6-piece resistance never feeds it',()=>{
 const x=virtualInput(actorForEffect('enlighten.mouchette.mist-realm-traveler'),catalog);x.exalt=1;x.progression.level=90;
 const before=calculateSim(x,catalog);x.preset=preset();x.preset.setId=idFor('covenant-0006');const after=calculateSim(x,catalog);
 const resistWithoutSix=after.stats.resist.knownValue!-25;
 assert.equal(after.stats.resist.contributions.find(c=>c.source==='비밀계약 3세트')?.value,16.8);
 assert.equal(after.stats.resist.contributions.find(c=>c.source==='비밀계약 6세트')?.value,25);
 assert.equal(after.stats.crit.contributions.find(c=>c.reference==='enlighten.mouchette.mist-realm-traveler')?.value,Number((resistWithoutSix*.15).toFixed(8)));
 assert.equal(after.stats.critDmg.contributions.find(c=>c.reference==='enlighten.mouchette.mist-realm-traveler')?.value,Number((resistWithoutSix*.15).toFixed(8)));
 assert.ok(after.stats.resist.knownValue!>before.stats.resist.knownValue!);
});
test('six-piece conditional stat contributions do not become other stat categories',()=>{
 const p=preset();p.setId=idFor('covenant-0004');assert.deepEqual(sixPiece(p,catalog,{}),{crit:30});
 p.setId=idFor('covenant-0014');assert.deepEqual(sixPiece(p,catalog,{}),{crit:35,critDmg:35});
 p.setId=idFor('covenant-0015');assert.deepEqual(sixPiece(p,catalog,{resist:125}),{resist:-100});
 p.setId=idFor('covenant-0021');assert.deepEqual(sixPiece(p,catalog,{},{cocoonTentacles:7}),{critDmg:56});
 p.setId=idFor('covenant-0009');assert.deepEqual(sixPiece(p,catalog,{}),{});
});
test('level growth is automatic and ignores old stored edify overrides',()=>{
 const x=virtualInput('c1',catalog);for(const [level,stage] of [[1,0],[10,0],[11,1],[20,1],[21,2],[50,4],[51,5],[60,5],[90,5]]){x.progression.level=level;x.context={edify:0};const r=calculateSim(x,catalog);assert.equal(r.stats.crit.contributions.find(c=>c.source==='레벨 성장분')?.value??0,1.6*stage);}
});

import {parseSession,ownedSelectionWarnings} from '../../lib/planner/domain/simulator/session.ts';
test('parseSession roundtrips valid sessions and rejects malformed payloads',()=>{
 const valid=blankSession();valid.mode='virtual';valid.virtual=virtualInput('c1',catalog);
 const parsed=parseSession(JSON.stringify(valid));assert.deepEqual(parsed,valid);
 assert.throws(()=>parseSession('{bad json'));
 assert.throws(()=>parseSession(JSON.stringify({...valid,schemaVersion:2})));
 assert.throws(()=>parseSession(JSON.stringify({...valid,owned:{...valid.owned,wheelIds:['w1']}})));
});
test('ownedSelectionWarnings reports unowned wheels and deleted or non-owned presets without mutating state',()=>{
 const s=state();s.inventory.c1={owned:true,exalt:0,progression:initialProgression('c1',catalog)};
 const planned=preset('p-planned','planned');s.covenants.presets.push(planned);
 const before=JSON.stringify(s);
 const w1=Object.values(catalog.items).find(i=>i.kind==='wheel')!.id;
 const warnings=ownedSelectionWarnings({actorId:'c1',wheelIds:[w1,null],presetId:'p-planned',environment:'normal'},s,catalog);
 assert.equal(warnings.length,2);
 assert.equal(JSON.stringify(s),before);
});
test('sixPiece respects explicit conditional toggle and passive rules avoid abbreviated stat labels',()=>{
 const p=preset();p.setId=idFor('covenant-0004');
 assert.deepEqual(sixPiece(p,catalog,{},{sixPieceActive:false}),{});
 p.setId=idFor('covenant-0014');
 assert.deepEqual(sixPiece(p,catalog,{},{sixPieceActive:false}),{});
 p.setId=idFor('covenant-0021');
 assert.deepEqual(sixPiece(p,catalog,{},{cocoonTentacles:5,sixPieceActive:false}),{});
 for(const mods of Object.values(PASSIVE_MODIFIERS))for(const mod of mods){
  assert.ok(!/치확|치피|피증|영숙|죽저/.test(mod.description),mod.description);
 }
});
