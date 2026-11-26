import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadPlannerData, createNames, translatedField } from '../public/planner/live/data-model.js';
import { buildPlannerModel } from '../public/planner/live/adapter-live.js';

const directory = new URL('../public/planner/data/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', directory)));
const buffers = Object.fromEntries(await Promise.all(['game','translations','catalog'].map(async key =>
  [manifest[key].url, await readFile(new URL(manifest[key].url, directory))]
)));
const data = Object.fromEntries(Object.keys(buffers).map(url => [url, JSON.parse(buffers[url])]));
const fixture = () => Object.fromEntries(['game','translations','catalog'].map(key =>
  [key, structuredClone(data[manifest[key].url])]
));
function fetcher(corrupt = false) {
  return async url => {
    const filename = new URL(url).pathname.split('/').pop();
    return new Response(filename === 'manifest.json' ? JSON.stringify(manifest) :
      corrupt ? '{"wrong":true}' : buffers[filename]);
  };
}

test('verifies all resources and falls back to only a validated last-good snapshot', async () => {
  let cached;
  const cache = { get: async () => cached, put: async bundle => { cached = bundle; } };
  const options = { base: new URL('https://example.test/planner/data/'), cache };
  const fresh = await loadPlannerData({ ...options, fetcher: fetcher() });
  assert.equal(fresh.cached, false);
  assert.equal(fresh.game.core.length, 268);
  const fallback = await loadPlannerData({ ...options, fetcher: fetcher(true) });
  assert.equal(fallback.cached, true);
  assert.deepEqual(fallback.game, fresh.game);
  cached.resources.game = new TextEncoder().encode('{}');
  await assert.rejects(loadPlannerData({ ...options, fetcher: fetcher(true) }));
});

test('names survive English renames, respect tombstones and ignore out-of-order snapshots', () => {
  const {catalog} = fixture();
  const names = createNames(catalog);
  const key = 'awakener-0001';
  names.apply({ revision: 1, overrides: { [key]: { name: '수정 이름', version: 1 } } });
  assert.equal(names.get(key), '수정 이름');
  names.apply({ revision: 0, overrides: {} });
  assert.equal(names.get(key), '수정 이름');
  names.apply({ revision: 2, overrides: { [key]: { name: null, version: 2 } } });
  assert.equal(names.get(key), '24');
  const entry = { english: 'Before', korean: '번역' };
  assert.equal(translatedField('After', 'name', entry), '번역');
  assert.equal(translatedField('After', 'descriptionTemplate', entry), 'After');
  assert.equal(entry.korean, '번역');
});

test('new actors, wheels and covenants get deterministic IDs and preserve raw record identity', () => {
  const {game} = fixture();
  const sample = game.sourceIndex.awakeners[0];
  const actor = { ...sample, id: 'awakener-9999', name: 'New Name' };
  game.sourceIndex.awakeners.push(actor);
  game.records[actor.id] = actor;
  const w = { ...game.sourceIndex.wheels[0], id: 'wheel-9999', name: 'New Wheel' };
  game.sourceIndex.wheels.push(w);
  game.records[w.id] = w;
  const c = { ...game.records['covenant-0001'], id: 'covenant-9999', name: 'New Covenant' };
  game.records[c.id] = c;
  const model = buildPlannerModel(game);
  assert.equal(model.core[0].id, 'c1');
  assert.equal(model.additions.find(x => x.sourceId === actor.id).id, 'c_skey_9999');
  assert.equal(model.additions.find(x => x.sourceId === w.id).id, 'w_skey_9999');
  assert.equal(model.catalog.sets.find(x => x.sourceId === c.id).id, 'cv_skey_9999');
  assert.equal(model.catalog.details.c_skey_9999.source, actor);
  assert.equal(model.catalog.details.w_skey_9999.source, w);
  assert.ok(Object.isFrozen(actor));
});

test('live renderer resolves inherited arguments in every shipped description and uses raw changed English', async () => {
  const { runInNewContext } = await import('node:vm');
  const { installKoreanRuntime } = await import('../public/planner/live/korean-runtime-live.js');
  const { game, catalog, translations } = fixture();
  const row = game.records['skill.agrippa.path-of-the-lost'];
  const patch = row.upgrades[0].patch;
  const model = buildPlannerModel(game);
  const context = {
    MORIMENS_SOURCE_RECORDS: model.records,
    MORIMENS_SOURCE_INDEX: model.index,
    MORIMENS_CATALOG: model.catalog
  };
  context.window = context;
  const names = createNames(catalog);
  installKoreanRuntime(context, translations, names.get);
  const [referenceContext, reference] = await Promise.all([
    readFile(new URL('../public/planner/data/reference-context.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/planner/js/reference.js', import.meta.url), 'utf8')
  ]);
  runInNewContext(referenceContext + '\n' + reference, context);
  const resolver = context.MorimensReference;
  const potentials=Object.values(model.records).filter(row=>row.family==='gnostic_potential');
  assert.equal(potentials.length,62);
  for(const potential of potentials){
    const actor=model.index.awakeners.find(actor=>actor.id===potential.ownerAwakenerId);
    const expectedDefault=actor.availabilityType.startsWith('LIMITED_')?5:0;
    assert.equal(potential.minLevel,0);
    assert.equal(potential.maxLevel,5);
    assert.equal(potential.defaultLevel,expectedDefault);
    assert.equal(resolver.resolve(potential),resolver.resolve(potential,expectedDefault));
    assert.equal(resolver.resolve(potential,6),resolver.resolve(potential,5));
    assert.ok((resolver.resolve(potential,0).match(/\d+(?:\.\d+)?/g)||[]).every(value=>Number(value)===0));
  }
  assert.equal(resolver.levels(patch), 6);
  globalThis.uiLang = 'KR';
  try {
    assert.match(resolver.resolve(patch, 6), /25% 방어력/);
    let descriptions = 0;
    let renders = 0;
    function visit(item) {
      if (!item || typeof item !== 'object') return;
      if (item.descriptionTemplate) {
        descriptions++;
        for (let level = 1; level <= resolver.levels(item); level++) {
          for (const lang of ['KR','EN']) {
            globalThis.uiLang = lang;
            const result = resolver.resolve(item, level);
            assert.doesNotMatch(result, /\[[^\[\]\n]*?(?:StateArg\d+|DescArg\d+|Arg\d+|Talent_[A-Za-z0-9_]+)\]/);
            assert.doesNotMatch(result, /\b(?:NaN|Infinity|undefined)\b/);
            renders++;
          }
        }
      }
      for (const child of Object.values(item)) visit(child);
    }
    visit(model.records);
    assert.equal(descriptions, 1416);
    assert.equal(renders, 13056);
    globalThis.uiLang = 'KR';
    const changedKey = '/' + row.id + '/upgrades/0/patch/descriptionTemplate';
    const originalEnglish = translations.entries[changedKey].english;
    translations.entries[changedKey].english = 'Prior revision';
    assert.match(resolver.resolve(patch, 6), /25% DEF Shield/);
    translations.entries[changedKey].english = originalEnglish;
    assert.match(resolver.resolve(patch, 6), /25% 방어력/);
    names.apply({ revision: 1, overrides: { [row.id]: { name: '공용 스킬명', version: 1 } } });
    assert.equal(context.MorimensKR.text(row, 'name'), '공용 스킬명');
    globalThis.uiLang = 'EN';
    assert.equal(context.MorimensKR.text(row, 'name'), row.name);
  } finally {
    delete globalThis.uiLang;
  }
});


async function updateFetcher(change) {
  const game = fixture().game;
  change(game);
  const contents = JSON.stringify(game);
  const { createHash } = await import('node:crypto');
  const changed = { ...manifest, game: { ...manifest.game, sha256: createHash('sha256').update(contents).digest('hex') } };
  const fallback = fetcher();
  return url => {
    const filename = new URL(url).pathname.split('/').pop();
    if (filename === 'manifest.json') return new Response(JSON.stringify(changed));
    if (filename === manifest.game.url) return new Response(contents);
    return fallback(url);
  };
}
test('structural errors in a hash-valid update cannot overwrite last-good data', async () => {
  let cached;
  let writes = 0;
  const cache = { get: async () => cached, put: async bundle => { cached = bundle; writes++; } };
  const options = { base: new URL('https://example.test/planner/data/'), cache };
  await loadPlannerData({ ...options, fetcher: fetcher() });
  const invalidChanges = [
    game => {
      const patch = game.records['skill.agrippa.path-of-the-lost'].upgrades[0].patch;
      patch.descriptionArgs = { Arg1: { kind: 'scaling' } };
    },
    game => {
      const original = game.sourceIndex.wheels[0];
      game.sourceIndex.wheels.push({ ...original, id: 'wheel-9987' }, { ...original, id: 'variant-9987' });
    },
    game => {
      const original = game.sourceIndex.wheels[0];
      game.sourceIndex.wheels.push({ ...original, id: 'wheel-9987' });
      game.core.push({ ...game.core[0], id: 'w_skey_9987', sourceId: undefined });
    }
  ];
  for (const change of invalidChanges) {
    const bad = await updateFetcher(change);
    const fallback = await loadPlannerData({ ...options, fetcher: bad });
    assert.equal(fallback.cached, true);
    assert.equal(fallback.game.core.length, 268);
  }
  assert.equal(writes, 1);
});
