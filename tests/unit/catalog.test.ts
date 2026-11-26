import test from 'node:test';import assert from 'node:assert/strict';
import {game,catalog} from '../planner-fixture.ts';
import {createCatalog} from '../../lib/planner/data/catalog.ts';
import {buildPlannerModel} from '../../public/planner/live/adapter-live.js';
import {fresh,validateCanonical} from '../../lib/planner/storage/schema-v4.ts';
import {applyCommand} from '../../lib/planner/storage/commands.ts';

test('typed computational projection retains every shipped UI/source ID mapping and does not mutate source',()=>{
  const raw=JSON.stringify(game),m=buildPlannerModel(structuredClone(game)),items=[...m.core,...m.additions,...m.catalog.sets];assert.equal(Object.keys(catalog.items).length,items.length);
  for(const item of items){assert.equal(catalog.items[item.id].sourceId,item.sourceId);assert.equal(catalog.items[item.id].kind,item.kind);}assert.equal(JSON.stringify(game),raw);
});
test('new original actor/wheel/set IDs match live adapter deterministic IDs and artwork paths',()=>{
  const g=structuredClone(game),a={...g.sourceIndex.awakeners[0],id:'awakener-9999',name:'New actor'},w={...g.sourceIndex.wheels[0],id:'wheel-9999',name:'New wheel'},set={...g.records['covenant-0001'],id:'covenant-9999',name:'New set'};
  g.sourceIndex.awakeners.push(a);g.sourceIndex.wheels.push(w);g.records[set.id]=set;g.sourceIcons[a.id]='assets/new.webp';g.sourceIcons[w.id]='assets/wheel.webp';g.sourceIcons[set.id]='assets/set.webp';
  const c=createCatalog(g);assert.equal(c.items.c_skey_9999.sourceId,a.id);assert.equal(c.items.w_skey_9999.sourceId,w.id);assert.equal(c.items.cv_skey_9999.sourceId,set.id);assert.equal(c.items.c_skey_9999.img,g.sourceIcons[a.id]);
  const m=buildPlannerModel(structuredClone(g));for(const item of [...m.additions,...m.catalog.sets])assert.equal(c.items[item.id].sourceId,item.sourceId);
});
test('a new limited actor without a shipped potential record is not assigned a fabricated talent',()=>{
  const g=structuredClone(game);g.sourceIndex.awakeners.push({...g.sourceIndex.awakeners[0],id:'awakener-9999',name:'Incomplete source'});const c=createCatalog(g),s=applyCommand(fresh(c.version,'2026-11-25T04:00:00.000Z'),{type:'set-owned',id:'c_skey_9999',owned:true},c,'2026-11-25T04:00:00.000Z');validateCanonical(s,c);assert.deepEqual(s.inventory.c_skey_9999.progression,{level:1,talents:{},skills:{}});
});
