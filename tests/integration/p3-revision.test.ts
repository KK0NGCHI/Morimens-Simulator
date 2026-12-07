import test from 'node:test';import assert from 'node:assert/strict';
import {setup} from '../storage-fixture.ts';import {catalog} from '../planner-fixture.ts';
import {AutoSaveController} from '../../features/preview/AutoSaveController.ts';
import {initialProgression,describeGrowth} from '../../lib/planner/domain/growth.ts';
import {usageConflict} from '../../lib/planner/domain/deck-rules.ts';
import {koreanEffectText,effectLines} from '../../features/preview/korean-effects.ts';
import {STORE_KEY} from '../../lib/planner/storage/schema-v4.ts';
test('automatic saves serialize different editors and retain the most recent value',async()=>{
 const {repo,kv}=setup(),c=new AutoSaveController(repo,()=>{},()=>{});c.stage('note:c1','a',{type:'set-note',id:'c1',value:'a'},10000);c.stage('note:c2','b',{type:'set-note',id:'c2',value:'b'},10000);c.stage('note:c1','latest',{type:'set-note',id:'c1',value:'latest'},10000);assert.equal(await c.flushAll(),true);assert.equal(c.dirty,false);assert.deepEqual(JSON.parse(kv.getItem(STORE_KEY)!).notes,{c1:'latest',c2:'b'});c.dispose();
});
test('automatic save preserves a newer draft during an earlier write',async()=>{
 const {repo}=setup(),c=new AutoSaveController(repo,()=>{},()=>{});c.stage('note:c1','first',{type:'set-note',id:'c1',value:'first'},10000);const writing=c.flush('note:c1');await Promise.resolve();c.stage('note:c1','second',{type:'set-note',id:'c1',value:'second'},10000);await writing;assert.equal(c.value('note:c1'),'second');assert.equal(await c.flushAll(),true);assert.equal(repo.getSnapshot().confirmed!.notes.c1,'second');c.dispose();
});
test('same-record external conflict does not silently overwrite the other tab',async()=>{
 const {repo,kv,recovery,lock}=setup();const c=new AutoSaveController(repo,()=>{},()=>{});c.stage('note:c1','mine',{type:'set-note',id:'c1',value:'mine'},10000);const other=setup(kv,recovery,lock).repo;await other.dispatch({type:'set-note',id:'c1',value:'theirs'});repo.observeExternal();assert.equal(await c.flushAll(),false);assert.equal(c.value('note:c1'),'mine');assert.equal(JSON.parse(kv.getItem(STORE_KEY)!).notes.c1,'theirs');c.dispose();
});
test('failed write leaves input available and retry succeeds',async()=>{
 const {repo,kv}=setup();const c=new AutoSaveController(repo,()=>{},()=>{});c.stage('note:c1','kept',{type:'set-note',id:'c1',value:'kept'},10000);kv.failWrite=true;assert.equal(await c.flushAll(),false);assert.equal(c.value('note:c1'),'kept');kv.failWrite=false;assert.equal(await c.flushAll(),true);assert.equal(repo.getSnapshot().confirmed!.notes.c1,'kept');c.dispose();
});
test('new owned growth defaults include only actual levelled records and fixed limited potential',()=>{
 for(const item of Object.values(catalog.items).filter(i=>i.kind==='character')){const p=initialProgression(item.id,catalog)!;assert.equal(p.level,1);for(const row of Object.values(catalog.records).filter(r=>r.ownerAwakenerId===item.sourceId&&['talent','skill'].includes(r.kind||''))){const d=describeGrowth(row,catalog),v=(row.kind==='skill'?p.skills:p.talents)[row.id!];if(d.type==='leveled')assert.equal(v.value,d.lockedLevel??d.min);else assert.equal(v,undefined);}}
});
test('deck usage diagnostic distinguishes current member and other deck',()=>{
 const {repo}=setup();const data=structuredClone(repo.getSnapshot().confirmed!);data.decks[0].characters[1].id='c1';data.decks[1].characters[0].id='c2';const target={deckId:1,kind:'character' as const,index:0,slot:0};assert.equal(usageConflict(data,{...target,itemId:'c1'})?.code,'used_in_current_deck');assert.equal(usageConflict(data,{...target,itemId:'c2'})?.code,'used_in_other_deck');
});
test('Korean coefficient correction retains numbers and ordinary conditions; character 24 is not a highlighted coefficient',()=>{
 assert.equal(koreanEffectText('피해 10% 공격력을 입힌다.'),'공격력의 10%에 해당하는 피해를 입힌다.');assert.equal(koreanEffectText('방어막 50% 방어력을 획득한다.'),'방어력의 50%에 해당하는 방어막을 획득한다.');assert.equal(koreanEffectText('무작위로 관통 피해 25% 공격력을 3회 입힌다.'),'무작위로 공격력의 25%에 해당하는 관통 피해를 3회 입힌다.');const parts=effectLines('「24」가 공격할 때 피해 18.75% 공격력을 입힌다.')[0];assert.equal(parts.filter(p=>p.emphasis).map(p=>p.text).join(''),'공격력의 18.75%');
});

test('Ramona variants share exalt without sharing ownership; old mismatches preserve original values',async()=>{
 const {repo,kv}=setup();const read=()=>repo.getSnapshot().confirmed!;
 assert.equal((await repo.dispatch({type:'set-owned',id:'c17',owned:true})).ok,true);
 assert.equal((await repo.dispatch({type:'set-exalt',id:'c17',value:12})).ok,true);assert.equal(read().inventory.c18,undefined);
 await repo.dispatch({type:'set-owned',id:'c18',owned:true});assert.equal(read().inventory.c18.exalt,12);
 await repo.dispatch({type:'set-exalt',id:'c18',value:3});assert.equal(read().inventory.c17.exalt,3);
 await repo.dispatch({type:'set-owned',id:'c18',owned:false,confirmed:true});assert.equal(read().inventory.c17.exalt,3);assert.equal(read().inventory.c18,undefined);
 await repo.dispatch({type:'set-owned',id:'c18',owned:true});assert.equal(read().inventory.c18.exalt,3);
 const old=JSON.parse(kv.getItem(STORE_KEY)!);old.inventory.c17.exalt=7;old.inventory.c18.exalt=13;kv.setItem(STORE_KEY,JSON.stringify(old));
 const next=setup(kv).repo;assert.equal(next.getSnapshot().confirmed!.inventory.c17.exalt,13);assert.deepEqual(next.getSnapshot().confirmed!.extensions['ramona-exalt-before-sharing'],{c17:7,c18:13});
 await next.dispatch({type:'set-note',id:'c1',value:'save'});assert.equal(JSON.parse(kv.getItem(STORE_KEY)!).inventory.c17.exalt,13);
});
test('bulk key registration is idempotent and refuses non-key IDs',async()=>{
 const {repo}=setup();const ids=Object.values(catalog.items).filter(i=>i.kind==='key').map(i=>i.id);
 assert.equal((await repo.dispatch({type:'bulk-keys',ids})).ok,true);assert.equal(ids.filter(id=>repo.getSnapshot().confirmed!.inventory[id]?.owned).length,57);
 assert.equal((await repo.dispatch({type:'bulk-keys',ids})).ok,true);assert.equal((await repo.dispatch({type:'bulk-keys',ids:['c1']})).ok,false);
});
