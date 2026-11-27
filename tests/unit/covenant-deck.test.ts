import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,state,preset} from '../planner-fixture.ts';
import {STAT_IDS} from '../../lib/planner/domain/types.ts';
import {UNITS,mainValue,subValue,calculateCovenant} from '../../lib/planner/domain/covenant.ts';
import {bindPreset,unlinkPreset} from '../../lib/planner/domain/bond.ts';
import {selectionIssue,cloneDeck,diagnoseDecks} from '../../lib/planner/domain/deck-rules.ts';
import {wheelEffectRank,wheelMainValue} from '../../lib/planner/domain/wheel.ts';

test('all stat main0..12/sub1..8 values preserve original formulas, null, and boundaries',()=>{
  const round=(v:number)=>Math.round(v*1e6)/1e6;
  for(const id of STAT_IDS){for(let n=0;n<=12;n++)assert.equal(mainValue(id,n),round(UNITS[id]*(8+n)));for(let n=1;n<=8;n++)assert.equal(subValue(id,n),round(UNITS[id]*n));assert.equal(mainValue(id,null),null);assert.equal(subValue(id,null),null);assert.equal(mainValue(id,13),null);assert.equal(subValue(id,0),null);}
});
test('target-only sum remains distinct; missing/partial target keeps current in projected totals',()=>{
  const p=preset();p.parts[0].subStats[0]={statId:'crit',rank:4,target:{statId:'',rank:null}};p.parts[0].subStats[1]={statId:'critDmg',rank:2,target:{statId:'amp',rank:8}};
  let t=calculateCovenant(p);assert.equal(t.targetOnly.crit,undefined);assert.equal(t.projectedSub.crit,.8);assert.equal(t.projectedSub.amp,1.6);assert.equal(t.delta.critDmg,-.6);
  p.parts[0].subStats[0].target={statId:'amp',rank:null};t=calculateCovenant(p);assert.equal(t.projectedSub.crit,.8);assert.ok(t.incompleteFields.includes('part:1:target:0'));
});
test('repeated binding is pure, contextual, main-only and never compounds the 50 percent bonus',()=>{
  let s=state();const p=preset('p','owned');p.parts[0].subStats[0]={statId:'crit',rank:4,target:{statId:'',rank:null}};s.covenants.presets=[p];s.inventory.c1={owned:true,exalt:0};s.inventory.c2={owned:true,exalt:0};
  const initial=JSON.stringify(p);
  for(let i=0;i<5;i++){s={...s,...bindPreset(s,catalog,'c1','p')};let t=calculateCovenant(p,{catalog,data:s,forCharacterId:'c1'});assert.equal(t.mainBase.crit,4);assert.equal(t.bondBonus.crit,2);assert.equal(t.currentTotal.crit,6.8);assert.equal(calculateCovenant(p,{catalog,data:s,forCharacterId:'c2'}).bondBonus.crit,0);assert.equal(calculateCovenant(p).bondBonus.crit,0);s=unlinkPreset(s,'p');}
  s={...s,...bindPreset(s,catalog,'c1','p')};assert.throws(()=>bindPreset(s,catalog,'c2','p'));s={...s,...bindPreset(s,catalog,'c2','p',true)};assert.deepEqual(s.bonds,{p:'c2'});assert.equal(JSON.stringify(p),initial);
});
test('every wheel series uses separate effect-rank and stat-growth stages',()=>{
  for(const source of Object.values(catalog.wheelSources))for(let e=0;e<=15;e++){const series=catalog.math.series.find(s=>s.seriesKey===source.rarity+':'+source.mainstatKey)!;const value=Math.round((parseFloat(series.baseValue)+Math.max(0,e-3)*parseFloat(series.perLevel))*10000)/10000;assert.equal(wheelMainValue(source.id,e,catalog)?.value,value);assert.equal(wheelEffectRank(e),Math.min(e,3)+1);}
  assert.throws(()=>wheelEffectRank(-1));assert.throws(()=>wheelEffectRank(16));assert.equal(wheelMainValue('unknown',0,catalog),null);
});
test('realm replacement, Ramona group, support and global duplicates retain original selection semantics',()=>{
  const s=state(),characters=Object.values(catalog.items).filter(i=>i.kind==='character');
  const realms=['chaos','aequor','caro'].map(realm=>characters.find(c=>c.realm===realm)!);
  for(const c of [...realms,catalog.items.c17,catalog.items.c18])s.inventory[c.id]={owned:true,exalt:0};
  s.decks[0].characters[0].id=realms[0].id;s.decks[0].characters[1].id=realms[1].id;
  const pick={deckId:1,kind:'character' as const,index:2,slot:0,itemId:realms[2].id};assert.equal(selectionIssue(s,catalog,pick),'realm_conflict');assert.equal(selectionIssue(s,catalog,{...pick,index:0}),null);
  s.decks[1].characters[0].id='c17';assert.equal(selectionIssue(s,catalog,{...pick,itemId:'c18'}),'already_used');
  s.decks[1].characters[1].id='__support__';assert.equal(selectionIssue(s,catalog,{...pick,itemId:'__support__'}),'already_used');
  const d=cloneDeck(s.decks[1],6);assert.equal(d.characters[1].id,null);assert.equal(d.characters[0].id,'c17');
});
test('two SSR wheels require one15; unowned/lowered/duplicated existing assignments warn without mutation',()=>{
  const s=state(),w=Object.values(catalog.items).filter(i=>i.kind==='wheel'&&i.rarity==='SSR').slice(0,2);w.forEach(i=>s.inventory[i.id]={owned:true,exalt:14});
  s.decks[0].characters[0].wheels[0]=w[0].id;const pick={deckId:1,kind:'wheel' as const,index:0,slot:1,itemId:w[1].id};assert.equal(selectionIssue(s,catalog,pick),'double_ssr_requires_15');s.inventory[w[0].id].exalt=15;assert.equal(selectionIssue(s,catalog,pick),null);
  s.decks[0].characters[0].wheels[1]=w[1].id;s.inventory[w[0].id].exalt=14;s.decks[1].characters[0].wheels[0]=w[0].id;delete s.inventory[w[1].id];const before=JSON.stringify(s),issues=diagnoseDecks(s,catalog);assert.ok(issues.some(i=>i.code==='not_owned'));assert.ok(issues.some(i=>i.code==='double_ssr_requires_15'));assert.ok(issues.some(i=>i.code==='already_used'));assert.equal(JSON.stringify(s),before);
  s.decks[0].characters[0].id='__support__';s.inventory[w[1].id]={owned:true,exalt:15};assert.equal(selectionIssue(s,catalog,pick),'support_has_no_wheels');
});

test('per-part bond applies +50% only to checked parts and stays backward-compatible when undefined',()=>{
  const p=preset('p1','owned');
  p.parts[0].bonded=true;
  p.parts[1].mainStat.statId='critDmg';
  p.parts[1].upgradeLevel=12;
  p.parts[1].bonded=false;
  const data={decks:[],inventory:{c1:{owned:true,exalt:0}},covenants:{presets:[p]},bonds:{p1:'c1'}};
  const r=calculateCovenant(p,{data,catalog,forCharacterId:'c1'});
  assert.equal(r.mainBase.crit,4);
  assert.equal(r.bondBonus.crit,2);
  assert.equal(r.mainBase.critDmg,6);
  assert.equal(r.bondBonus.critDmg,0);
});
