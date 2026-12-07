import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {plainKorean} from '../scripts/plain-korean.mjs';
import {compareWheels} from '../public/planner/live/catalog-order.js';

test('wheel rarity sort preserves old-to-new order within each rarity',()=>{
  const game=JSON.parse(fs.readFileSync('data-source/game.json','utf8'));
  const wheels=game.core.filter(item=>item.kind==='wheel');
  const sorted=[...wheels].sort(compareWheels);
  const rank={SSR:0,SR:1,R:2,N:3};
  for(let i=1;i<sorted.length;i++) assert.ok(rank[sorted[i-1].rarity]<=rank[sorted[i].rarity]);
  for(const rarity of Object.keys(rank)) assert.deepEqual(sorted.filter(x=>x.rarity===rarity),wheels.filter(x=>x.rarity===rarity));
  assert.equal(sorted.filter(x=>x.rarity==='SSR').at(-1).sourceId,'wheel-0187');
});
test('plain Korean keeps grammatical predicates, source English and game tokens',()=>{
  assert.equal(plainKorean('효과가 발동합니다. 카드를 뽑습니다. {Team Unique} [StateArg1]개를 획득합니다. 할 수 있습니다.'),
    '효과가 발동한다. 카드를 뽑는다. {Team Unique} [StateArg1]개를 획득한다. 할 수 있다.');
  assert.equal(plainKorean('명륜입니다. 2배입니다. 감소시킵니다. 바뀝니다. 저장했습니다. 적용됩니다. 필요합니다.'),
    '명륜이다. 2배다. 감소시킨다. 바뀐다. 저장했다. 적용된다. 필요하다.');
  assert.equal(plainKorean('해당하지 않습니다. 많이 쌓입니다. 카드가 많습니다. 이미 종료됐습니다.'),'해당하지 않는다. 많이 쌓인다. 카드가 많다. 이미 종료됐다.');
  assert.equal(plainKorean('중첩되지 않습니다. 획득하지 않습니다. 이름이 올바르지 않습니다.'),'중첩되지 않는다. 획득하지 않는다. 이름이 올바르지 않다.');
  assert.equal(plainKorean('Gain [StateArg1] {derived:Next Time It Rains}.'),'Gain [StateArg1] {derived:Next Time It Rains}.');
});
