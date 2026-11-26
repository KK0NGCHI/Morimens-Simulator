import { buildPlannerModel } from './adapter-live.js';

const resources = ['game', 'translations', 'catalog'];
const sha256 = /^[a-f0-9]{64}$/;
const kinds = new Set(['character', 'key', 'wheel', 'skill', 'talent', 'enlighten', 'covenant']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = value => typeof value === 'string';
const nonempty = value => string(value) && value.length > 0;
const itemId = value => string(value) && /^[a-z0-9_-]+$/i.test(value);
const stringMap = value => object(value) && Object.values(value).every(string);
const localAsset = path => path === '' || (string(path) && /^assets\/(?!\/)[^\\?#:]+$/.test(path) && !path.split('/').includes('..'));

function requireData(condition) {
  if (!condition) throw new Error('Invalid planner data');
}
function validateManifest(manifest) {
  requireData(object(manifest) && manifest.schemaVersion === 1 && nonempty(manifest.version));
  for (const name of resources) {
    const file = manifest[name];
    requireData(object(file) && string(file.url) && /^[a-z0-9][a-z0-9.-]*\.json$/i.test(file.url) &&
      typeof file.sha256 === 'string' && sha256.test(file.sha256));
  }
}
function validateDescriptions(root) {
  const pending = [root];
  const value = input => typeof input === 'number' ? Number.isFinite(input) : nonempty(input);
  const numeric = input => value(input) && String(input).trim() !== '' && Number.isFinite(Number(input));
  while (pending.length) {
    const node = pending.pop();
    if (Object.hasOwn(node, 'descriptionArgs')) {
      requireData(object(node.descriptionArgs));
      for (const arg of Object.values(node.descriptionArgs)) {
        requireData(object(arg) && (arg.suffix === undefined || string(arg.suffix)) &&
          (arg.stat === undefined || string(arg.stat)));
        if (arg.kind === 'scaling') {
          requireData(Array.isArray(arg.values) && arg.values.length > 0 && arg.values.every(value));
        } else if (arg.kind === 'fixed') {
          requireData(value(arg.value));
        } else {
          requireData(arg.kind === 'linear' && numeric(arg.base) && numeric(arg.gainPerLevel));
        }
      }
    }
    for (const child of Object.values(node)) {
      if (child !== null && typeof child === 'object') pending.push(child);
    }
  }
}

function validateGame(game) {
  requireData(object(game) && game.schemaVersion === 1 && nonempty(game.revision));
  requireData(stringMap(game.englishNames) && stringMap(game.sourceIcons) && Object.values(game.sourceIcons).every(localAsset));
  requireData(Array.isArray(game.core) && game.core.length > 0 && Array.isArray(game.masterAdditions));
  const master = [...game.core, ...game.masterAdditions];
  requireData(master.every(item => object(item) && itemId(item.id) && nonempty(item.name) &&
    ['character','wheel','key'].includes(item.kind) && localAsset(item.img || '') &&
    (item.sourceId === undefined || nonempty(item.sourceId)) &&
    (item.kind !== 'character' || ['chaos','aequor','caro','ultra'].includes(item.realm)) &&
    (item.kind !== 'wheel' || (['SSR','SR','R','N'].includes(item.rarity) && nonempty(item.mainStatType)))));
  requireData(new Set(master.map(item => item.id)).size === master.length);
  const { catalog, sourceIndex, records } = game;
  requireData(object(catalog) && Array.isArray(catalog.sets) && Array.isArray(catalog.stats) && Array.isArray(catalog.slotPools));
  requireData(catalog.stats.every(stat => object(stat) && itemId(stat.id) && nonempty(stat.name) && string(stat.unit)) &&
    catalog.slotPools.every(pool => Array.isArray(pool) && pool.every(string)) &&
    catalog.sets.every(set => object(set) && itemId(set.id) && nonempty(set.name) &&
      string(set.statId) && string(set.six) && (set.sourceId === undefined || nonempty(set.sourceId))));
  requireData(object(sourceIndex) && nonempty(sourceIndex.revision) && Array.isArray(sourceIndex.awakeners) &&
    Array.isArray(sourceIndex.wheels) && object(sourceIndex.math) && Array.isArray(sourceIndex.math.series));
  requireData(sourceIndex.math.series.every(item => object(item) && nonempty(item.seriesKey) &&
    nonempty(item.baseValue) && nonempty(item.perLevel)));
  requireData(sourceIndex.awakeners.every(row => object(row) && itemId(row.id) && nonempty(row.name) &&
    row.kind === 'awakener' && ['CHAOS','AEQUOR','CARO','ULTRA'].includes(String(row.realm).toUpperCase())) &&
    sourceIndex.wheels.every(row => object(row) && itemId(row.id) && nonempty(row.name) &&
    row.kind === 'wheel' && ['SSR','SR','R','N'].includes(row.rarity) && nonempty(row.mainstatKey)));
  const indexed = [...sourceIndex.awakeners, ...sourceIndex.wheels];
  requireData(new Set(indexed.map(row => row.id)).size === indexed.length &&
    new Set(catalog.sets.map(set => set.id)).size === catalog.sets.length);
  requireData(object(records) && Object.entries(records).every(([id, row]) => object(row) &&
    row.id === id && nonempty(row.kind) && nonempty(row.name) &&
    (row.kind !== 'covenant' || (Array.isArray(row.setEffects) &&
      row.setEffects.every(effect => object(effect) && Number.isInteger(effect.set) && string(effect.descriptionTemplate))))));
}
function validateTranslation(translation) {
  requireData(object(translation) && object(translation.entries) && stringMap(translation.terms) && stringMap(translation.controls));
  requireData(Object.entries(translation.entries).every(([path, entry]) => path.startsWith('/') &&
    object(entry) && string(entry.english) && string(entry.korean)));
}
function validateCatalog(catalog) {
  requireData(Array.isArray(catalog) && catalog.length > 0 && catalog.every(row => object(row) &&
    nonempty(row.key) && nonempty(row.english) && kinds.has(row.kind) && string(row.ownerEnglish) &&
    (row.existingKorean === undefined || string(row.existingKorean))));
  requireData(new Set(catalog.map(row => row.key)).size === catalog.length);
}

async function decodeBundle(bundle) {
  requireData(object(bundle) && object(bundle.resources));
  validateManifest(bundle.manifest);
  const result = { version: bundle.manifest.version };
  await Promise.all(resources.map(async name => {
    const bytes = bundle.resources[name];
    requireData(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes));
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
    requireData(hash === bundle.manifest[name].sha256);
    result[name] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  }));
  validateGame(result.game);
  validateDescriptions(result.game.records);
  validateDescriptions(result.game.sourceIndex);
  validateTranslation(result.translations);
  validateCatalog(result.catalog);
  result.model = buildPlannerModel(result.game);
  return result;
}

export async function fetchData(url, read, { fetcher = fetch, cache = 'no-store', timeout = 8500 } = {}) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetcher(url, { cache, signal: controller.signal, credentials: 'same-origin' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await read(response);
  } finally {
    clearTimeout(deadline);
  }
}

export async function loadPlannerData({ base, fetcher, cache }) {
  try {
    const manifest = await fetchData(new URL('manifest.json', base), response => response.json(), { fetcher });
    validateManifest(manifest);
    const files = await Promise.all(resources.map(async name => [
      name, await fetchData(new URL(manifest[name].url, base), response => response.arrayBuffer(), { fetcher })
    ]));
    const bundle = { manifest, resources: Object.fromEntries(files) };
    const result = await decodeBundle(bundle);
    try { await cache?.put(bundle); } catch { /* Private browsing or quota can prevent persistence. */ }
    return { ...result, cached: false };
  } catch (error) {
    try {
      const bundle = await cache?.get();
      if (bundle) return { ...await decodeBundle(bundle), cached: true };
    } catch { /* Treat an unreadable or invalid cache as unavailable. */ }
    throw error;
  }
}

export const pointerPart = value => String(value).replace(/~/g, '~0').replace(/\//g, '~1');
export const nameKey = item => item.sourceId || 'core:' + item.id;
export function translatedField(original, field, entry) {
  return entry?.korean && (field === 'name' || entry.english === original) ? entry.korean : original;
}

export function createNames(catalog) {
  const base = new Map(catalog.map(row => [row.key, row.existingKorean || row.english]));
  let snapshot = { revision: 0, overrides: Object.create(null) };
  return {
    get snapshot() { return snapshot; },
    get(key) { return snapshot.overrides[key]?.name ?? base.get(key); },
    apply(value) {
      requireData(object(value) && Number.isSafeInteger(value.revision) && value.revision >= 0 && object(value.overrides));
      const overrides = Object.create(null);
      for (const [key, row] of Object.entries(value.overrides)) {
        requireData(object(row) && Number.isSafeInteger(row.version) && row.version > 0 &&
          (row.name === null || (nonempty(row.name) && row.name.length <= 240 && row.name.trim() === row.name &&
            !/[\u0000-\u001f\u007f-\u009f]/.test(row.name))));
        overrides[key] = Object.freeze({ name: row.name, version: row.version });
      }
      if (value.revision <= snapshot.revision) return false;
      snapshot = Object.freeze({ revision: value.revision, overrides: Object.freeze(overrides) });
      return true;
    }
  };
}
