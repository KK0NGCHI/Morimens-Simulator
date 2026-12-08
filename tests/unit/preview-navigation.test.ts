import test from 'node:test';import assert from 'node:assert/strict';
import {parsePreviewRoute,previewHash} from '../../features/preview/navigation.ts';
import type {PreviewRoute} from '../../features/preview/navigation.ts';
import {upgradePresentation,presentUpgrades,splitEffectLinesAndSentences} from '../../features/preview/upgrade-presentation.ts';
import {createDescriptionResolver} from '../../lib/planner/domain/descriptions.ts';
import {catalog} from '../planner-fixture.ts';
const routes:PreviewRoute[]=[{page:'deck',deckId:2},{page:'inventory',kind:'character'},{page:'inventory',kind:'character',actorId:'c1'},{page:'inventory',kind:'wheel'},{page:'inventory',kind:'key'},{page:'codex'},{page:'codex',actorId:'c28'},{page:'covenant',presetId:'preview-preset-1'}];
test('preview navigation list/detail/category and deck routes round-trip',()=>{for(const route of routes)assert.deepEqual(parsePreviewRoute(previewHash(route)),route);});
test('malformed or invalid routes fall back without creating invalid slot targets',()=>{assert.deepEqual(parsePreviewRoute('#deck/0'),{page:'deck',deckId:1});assert.deepEqual(parsePreviewRoute('#%'),{page:'deck',deckId:1});assert.deepEqual(parsePreviewRoute('#inventory/wheel/c1'),{page:'inventory',kind:'wheel'});assert.deepEqual(parsePreviewRoute('#codex/character/%3Cscript%3E'),{page:'codex'});});
test('args-only upgrades reuse the original translated template with patch args, not an empty block',()=>{const row={descriptionTemplate:'Deal [Arg1] DMG.',descriptionArgs:{Arg1:{kind:'fixed' as const,value:10}},upgrades:[{id:'u',upgraderId:'missing',operation:'override_args',patch:{descriptionArgs:{Arg1:{kind:'fixed' as const,value:20}}}}]};const result=upgradePresentation(row,row.upgrades[0],catalog);const resolved=createDescriptionResolver(catalog,{text:(r,f)=>r===row&&f==='descriptionTemplate'?'[Arg1] 피해':r.descriptionTemplate||''}).resolve(result.row!,1,result.parent,result.templateOwner);assert.equal(resolved.text,'20 피해');});
test('all actual upgrades have direct patch, linked source, or keyword content',()=>{const stats={direct:0,linked:0,keywords:0,missing:0};for(const row of Object.values(catalog.records))for(const u of row.upgrades||[]){const result=upgradePresentation(row,u,catalog);if(result.linked)stats.linked++;else if(result.row)stats.direct++;else if(result.keywords.length)stats.keywords++;else stats.missing++;}assert.equal(stats.missing,0);assert.ok(stats.direct>0&&stats.linked>0&&stats.keywords>0);});
test('presentUpgrades strips repeated base text into 추가/변경 효과 and avoids mid-bracket splits',()=>{
 assert.deepEqual(splitEffectLinesAndSentences('[포식: 첫 문장. 둘째 문장.] 셋째 문장.'),[['[포식: 첫 문장. 둘째 문장.]','셋째 문장.']]);
 const localCatalog={...catalog,records:{...catalog.records,up1:{id:'up1',descriptionTemplate:'계령 1 원문'},up2:{id:'up2',descriptionTemplate:'계령 2 고유 효과'}}};
 const skill={descriptionTemplate:'기본 피해 10을 입힌다. 광기 5를 획득한다.',upgrades:[
  {id:'u1',upgraderId:'up1',operation:'mixed',patch:{descriptionTemplate:'기본 피해 10을 입힌다. 광기 5를 획득한다. 추가 힘을 획득한다.'}},
  {id:'u2',upgraderId:'up2',operation:'mixed',patch:{descriptionTemplate:'기본 피해 10을 입힌다. 광기 5를 획득한다. 추가 힘을 획득한다.'}},
  {id:'u3',upgraderId:'up1',operation:'mixed',patch:{descriptionTemplate:'기본 피해 20을 입힌다. 광기 5를 획득한다. 추가 힘을 획득한다.'}},
 ]};
 const resolver=createDescriptionResolver(localCatalog);
 const items=presentUpgrades(skill,localCatalog,resolver,1);
 assert.equal(items[0].text,'추가 효과: 추가 힘을 획득한다.');
 assert.equal(items[1].linked,true);
 assert.equal(items[1].text,'계령 2 고유 효과');
 assert.equal(items[2].text,'변경 효과: 기본 피해 20을 입힌다.');
});
