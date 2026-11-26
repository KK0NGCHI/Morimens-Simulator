import test from 'node:test';import assert from 'node:assert/strict';
import {formatDescription} from '../public/planner/live/detail-text.js';
test('paragraphs separate sentences without splitting decimals and highlight only short conditions and numbers',()=>{
 const html=formatDescription('턴 시작 시, 광기 2.5를 획득한다. 피해 +10%.\n방어막 30 획득.');
 assert.equal((html.match(/<p>/g)||[]).length,3);
 assert.match(html,/<span class="effect-condition">턴 시작 시<\/span>/);
 assert.match(html,/<strong class="effect-number">2\.5<\/strong>/);
 assert.match(html,/<strong class="effect-number">\+10%<\/strong>/);
 assert.match(html,/광기/);
});
test('descriptions escape markup and preserve every displayed numeric value',()=>{
 const html=formatDescription('<img onerror="alert(9)"> HP 25% 이하일 경우, 108 회복.');
 assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
 assert.deepEqual(html.match(/\d+(?:\.\d+)?%?/g),['9','25%','108']);
});
