import test from 'node:test';import assert from 'node:assert/strict';
import {semanticEffectLines} from '../../features/preview/korean-effects.ts';
import {buildVocabulary,KEYWORD_GROUPS,namedCardControls} from '../../features/preview/effect-keywords.ts';
import {createDescriptionResolver} from '../../lib/planner/domain/descriptions.ts';
import {catalog} from '../planner-fixture.ts';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const styled=(s:string,refs:string[]=[])=>semanticEffectLines(s,buildVocabulary({},refs)).flat().filter(x=>x.category!=='text');
test('coefficient colors distinguish attack, defense and health; plain numbers and 24 are not numerical emphasis',()=>{
 const tokens=styled('「24」는 피해 10% 공격력을 3회 입힌다. 방어막 20% 방어력을 획득한다. 체력의 12.5%를 회복한다. 2턴 동안 15% 증가한다.');
 assert.deepEqual(tokens.filter(x=>x.category.endsWith('coefficient')).map(x=>[x.text,x.category]),[['[공격력 × 10%]','attack-coefficient'],['[방어력 × 20%]','defense-coefficient'],['[체력 × 12.5%]','health-coefficient']]);assert.ok(!tokens.some(x=>['3','2','15%'].includes(x.text)));
});
test('known debuff vocabulary is uniformly classified, not colored as an attack coefficient',()=>{
 const words=buildVocabulary();for(const k of KEYWORD_GROUPS.debuff)assert.equal(words.get(k),'debuff',k);
 for(const k of ['취약','중독','허약','출혈','침식','기절','손상','둔화','정신적 외상','두려움 고착'])assert.equal(styled(k)[0].category,'debuff');assert.equal(styled('강탈')[0].category,'special-effect');
});
test('references are quoted once, generic labels remain mechanics, Aliemus acquisition amount is gold',()=>{
 const v=styled('인격 조정과 「영혼의 협주곡」, 성례. 영지 각성으로 광기 25를 획득한다.', ['인격 조정','영혼의 협주곡','성례']);
 assert.deepEqual(v.filter(x=>x.category==='skill-reference').map(x=>x.text),['「인격 조정」','「영혼의 협주곡」','「성례」']);assert.equal(v.find(x=>x.category==='aliemus')?.text,'25');assert.equal(v.find(x=>x.text==='영지 각성')?.category,'mechanic');
});
test('resolver exposes actual control tokens without modifying its text',()=>{
 const r=createDescriptionResolver(catalog).resolve({descriptionTemplate:'Gain {Poison} and {derived:Sacrament}.'});assert.equal(r.text,'Gain Poison and Sacrament.');assert.deepEqual(r.semanticControls,[{key:'Poison',text:'Poison'},{key:'derived:Sacrament',text:'Sacrament'}]);
});
test('every existing catalog asset has a byte-identical ASCII alias (one intentional missing key)',()=>{
 const game=JSON.parse(readFileSync('data-source/game.json','utf8'));const missing:string[]=[];let count=0;
 for(const i of [...game.core,...game.masterAdditions,...game.catalog.sets]){const path=i.img||game.sourceIcons[i.sourceId];if(!path){missing.push(i.id);continue;}const ext=path.match(/\.[A-Za-z0-9]+$/)[0].toLowerCase();const alias='public/planner/assets/catalog/'+i.id+ext;assert.ok(existsSync(alias),alias);assert.equal(createHash('sha256').update(readFileSync(alias)).digest('hex'),createHash('sha256').update(readFileSync('public/planner/'+path)).digest('hex'),i.id);count++;}assert.deepEqual(missing,['k33']);assert.equal(count,296);
});
test('ordinary Arithmetica cost stays plain; Strength reduction uses debuff color',()=>{
 const v=styled('산출력 소모가 1 감소한다. 모든 적의 힘을 11만큼 임시로 줄인다. 광기 10을 소모한다. 광기 15를 획득한다.');
 assert.ok(v.filter(x=>x.text==='소모').length<=1);assert.equal(v.find(x=>x.text==='힘')?.category,'debuff');assert.deepEqual(v.filter(x=>x.category==='aliemus').map(x=>x.text),['15']);
});
test('Miryam-style decimal coefficient strength reduction and multi-amount Aliemus display',()=>{
 const v=styled('모든 적의 힘을 공격력의 12.5%/공격력의 31.25%/공격력의 62.5%만큼 임시로 줄인다. 광기 10/25/50을 획득한다.');assert.equal(v.find(x=>x.text==='힘')?.category,'debuff');assert.deepEqual(v.filter(x=>x.category==='aliemus').map(x=>x.text),['10/25/50']);
});
test('card references use explicit control plus card-count context and do not guess arbitrary status labels',()=>{const controls=[{key:'이단의 신앙',text:'이단의 신앙'},{key:'중독',text:'중독'},{key:'알 수 없는 효과',text:'알 수 없는 효과'}];assert.deepEqual(namedCardControls('이단의 신앙 1장을 손패에 넣는다. 중독을 부여한다. 알 수 없는 효과를 발동한다.',controls,buildVocabulary()),['이단의 신앙']);});
test('koreanEffectText normalizes particles after resolved numbers, percentages, and prefixed damage types',()=>{
 const v=styled('고정 피해 5000% 공격력을 입히고 광기 5을 획득한다. 은열쇠 에너지 100를 얻고 산출력 1를 소모해 3로 줄인다.');
 assert.deepEqual(v.filter(x=>x.category==='attack-coefficient').map(x=>x.text),['[공격력 × 5000%]']);
 assert.deepEqual(v.filter(x=>x.category==='aliemus').map(x=>x.text),['5']);
 const lines=semanticEffectLines('고정 피해 5000% 공격력을 입히고 광기 5을 획득한다. 은열쇠 에너지 100를 얻고 산출력 1를 소모해 비용을 3로 줄인다.')[0].map(x=>x.text).join('');
 assert.equal(lines,'[공격력 × 5000%]에 해당하는 고정 피해를 입히고 광기 5를 획득한다. 은열쇠 에너지 100을 얻고 산출력 1을 소모해 비용을 3으로 줄인다.');
});
