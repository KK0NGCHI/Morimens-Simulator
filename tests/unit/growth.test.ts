import test from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../planner-fixture.ts';
import {describeGrowth,normalizeGrowth,enforceFixedGrowth,validateRecordedGrowth} from '../../lib/planner/domain/growth.ts';
import {createDescriptionResolver,effectParagraphs} from '../../lib/planner/domain/descriptions.ts';
import {createReferenceContext} from '../../lib/planner/domain/reference-context.ts';
import type {EffectNode} from '../../lib/planner/domain/types.ts';

test('all family ranges and 34 limited actors are identified from original IDs, not order',()=>{
  let locked=0;for(const [family,min,max]of [['madness_omen',1,12],['soulforge_aptitude',0,10],['gnostic_potential',0,5]]as const) {
    const rows=Object.values(catalog.records).filter(r=>r.family===family).reverse();assert.equal(rows.length,62);
    for(const row of rows){const d=describeGrowth(row,catalog);assert.equal(d.type,'leveled');if(d.type!=='leveled')continue;assert.equal(d.min,min);assert.equal(d.max,max);assert.equal(normalizeGrowth(row,max+1,catalog),d.lockedLevel??null);if(d.lockedLevel){locked++;assert.equal(normalizeGrowth(row,0,catalog),5);}else assert.equal(normalizeGrowth(row,min,catalog),min);}
  }assert.equal(locked,34);
});
test('373 scaling skills, 61 fixed skills, 48 passive effects and 22 dependent E effects have distinct descriptors',()=>{
  let skills=0,fixed=0,passive=0,dependent=0;
  for(const row of Object.values(catalog.records)){const d=describeGrowth(row,catalog);if(row.kind==='skill'){if(d.type==='leveled'){skills++;assert.deepEqual([d.min,d.max],[1,6]);}else fixed++;}if(row.family==='passive'){passive++;assert.equal(d.type,'fixed-effect');}if(d.type==='dependent-effect')dependent++;}
  assert.deepEqual([skills,fixed,passive,dependent],[373,61,48,22]);
});
test('limited potential is forced to 5 in normalized records and calculations; other values stay unrecorded',()=>{
  const p=enforceFixedGrowth('c1',undefined,catalog)!;assert.equal(p.level,null);assert.deepEqual(p.skills,{});assert.equal(Object.keys(p.talents).length,1);
  const id=Object.keys(p.talents)[0];assert.deepEqual(p.talents[id],{state:'fixed',value:5,reason:'limited-potential'});validateRecordedGrowth('c1',p,catalog);
  assert.throws(()=>validateRecordedGrowth('c1',{...p,level:91},catalog));assert.throws(()=>validateRecordedGrowth('c1',{...p,talents:{[id]:{state:'recorded',value:0}}},catalog));
  const resolver=createDescriptionResolver(catalog);assert.equal(resolver.resolve(catalog.records[id],0).text,resolver.resolve(catalog.records[id],5).text);
});
test('soulforge zero preserves the Vivian linear counterexample and marks missing scaling as unverified',()=>{
  const row=catalog.records['talent.vivian.soulforge-aptitude'];const result=createDescriptionResolver(catalog).resolve(row,0);
  assert.equal(result.confirmed,false);assert.match(result.text,/from 50% to 50%/);assert.ok(result.issues.some(i=>i.code==='scaling_zero_not_in_source'));assert.match(result.text,/—/);assert.doesNotMatch(result.text,/NaN|Infinity|undefined/);
});
test('every shipped description and inherited patch resolves levels without unresolved numeric arguments',()=>{
  const resolver=createDescriptionResolver(catalog);let count=0;
  function visit(v:unknown){if(!v||typeof v!=='object')return;const row=v as EffectNode;if(row.descriptionTemplate){const args=resolver.context.args(row),max=Math.max(resolver.context.maxLevel(row)||1,...Object.values(args).map(a=>a.kind==='scaling'?a.values.length:1));for(let n=1;n<=max;n++){const out=resolver.resolve(row,n);assert.doesNotMatch(out.text,/\[[^\[\]\n]*(?:Arg\d+|Talent_[A-Za-z0-9_]+)\]|\b(?:NaN|Infinity|undefined)\b/,row.id);assert.ok(!out.issues.some(i=>i.code==='unresolved_argument'),row.id);count++;}}for(const child of Object.values(v))visit(child);}
  visit(catalog.records);assert.ok(count>3000);
});
test('independent effects do not inherit sibling arguments; only patches inherit parent scope',()=>{
  const root={a:{descriptionTemplate:'[Arg1]',descriptionArgs:{Arg1:{kind:'fixed',value:2}},upgrades:[{patch:{descriptionTemplate:'[Arg1]'}}]},b:{descriptionTemplate:'[Arg1]'}};
  const c=createReferenceContext(root);assert.deepEqual(c.args(root.b),{});assert.equal(c.args(root.a.upgrades[0].patch).Arg1.kind,'fixed');
  const tokens=effectParagraphs('<script>1.25%</script> 사용 시 2%');assert.equal(tokens.flat().map(t=>t.text).join(''),'<script>1.25%</script> 사용 시 2%');
});
