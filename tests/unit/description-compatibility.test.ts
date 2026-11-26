import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {catalog,game} from '../planner-fixture.ts';
import {installKoreanRuntime} from '../../public/planner/live/korean-runtime-live.js';
import {createDescriptionResolver} from '../../lib/planner/domain/descriptions.ts';
import type {DescriptionServices} from '../../lib/planner/domain/descriptions.ts';
import type {EffectNode} from '../../lib/planner/domain/types.ts';

test('positive-level KR/EN output matches original live resolver across original records and inherited patches',()=>{
  const translations=JSON.parse(readFileSync(new URL('../../data-source/translations.json',import.meta.url),'utf8'));
  const scope:Record<string,unknown>={MORIMENS_SOURCE_RECORDS:catalog.records,MORIMENS_SOURCE_INDEX:game.sourceIndex,MORIMENS_CATALOG:game.catalog};scope.window=scope;
  installKoreanRuntime(scope,translations,(id:string)=>translations.entries['/'+id.replace(/~/g,'~0').replace(/\//g,'~1')+'/name']?.korean);
  runInNewContext(readFileSync(new URL('../../public/planner/data/reference-context.js',import.meta.url),'utf8')+'\n'+readFileSync(new URL('../../public/planner/js/reference.js',import.meta.url),'utf8'),scope);
  const kr=scope.MorimensKR as {text:NonNullable<DescriptionServices['text']>;term:NonNullable<DescriptionServices['term']>;control:NonNullable<DescriptionServices['control']>;usesEnglish:NonNullable<DescriptionServices['isEnglish']>};
  const old=scope.MorimensReference as {resolve:(row:EffectNode,n:number)=>string};
  const resolver=createDescriptionResolver(catalog,{text:kr.text,term:kr.term,control:kr.control,isEnglish:kr.usesEnglish});
  const globals=globalThis as unknown as Record<string,unknown>;const previous=globals.uiLang;let compared=0;
  try {for(const lang of ['KR','EN']){globals.uiLang=lang;const visit=(value:unknown)=>{
    if(!value||typeof value!=='object')return;const row=value as EffectNode;
    if(row.descriptionTemplate){const args=resolver.context.args(row),max=Math.max(resolver.context.maxLevel(row)||1,...Object.values(args).map(a=>a.kind==='scaling'?a.values.length:1));for(let n=1;n<=max;n++){
      const level=row.family==='gnostic_potential'&&catalog.actors[row.ownerAwakenerId||'']?.availabilityType?.startsWith('LIMITED_')?5:n;
      assert.equal(resolver.resolve(row,level).text,old.resolve(row,level),lang+':'+row.id+':'+level);compared++;
    }}for(const child of Object.values(value))visit(child);
  };visit(catalog.records);}}
  finally {if(previous===undefined)delete globals.uiLang;else globals.uiLang=previous;}
  assert.ok(compared>6000);
});
