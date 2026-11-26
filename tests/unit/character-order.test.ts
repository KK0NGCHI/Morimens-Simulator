import test from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../planner-fixture.ts';
import {orderCharacters,compareCharacters} from '../../lib/planner/domain/character-order.ts';
test('character sorting is deterministic, grouped by realm, rarity and newest release first',()=>{
 const chars=Object.values(catalog.items).filter(x=>x.kind==='character');const ids=chars.map(x=>x.id);
 const sorted=orderCharacters(chars,catalog);assert.deepEqual(sorted.map(x=>x.id),orderCharacters([...chars].reverse(),catalog).map(x=>x.id));assert.deepEqual(chars.map(x=>x.id),ids);assert.equal(sorted.length,62);assert.equal(sorted[0].realm,'chaos');assert.equal(sorted.at(-1)?.realm,'ultra');
 for(let i=1;i<sorted.length;i++)assert.ok(compareCharacters(sorted[i-1],sorted[i],catalog)<=0);
});
test('wheel and key order is untouched',()=>{for(const kind of ['wheel','key']){const items=Object.values(catalog.items).filter(x=>x.kind===kind);assert.equal(orderCharacters(items,catalog),items);}});
