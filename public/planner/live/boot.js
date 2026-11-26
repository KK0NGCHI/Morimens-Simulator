import { createNames, fetchData, loadPlannerData, nameKey, pointerPart } from './data-model.js';
import { installKoreanRuntime } from './korean-runtime-live.js';
import { compareWheels } from './catalog-order.js';
import { realmConflict } from './deck-rules.js';
import { formatDescription } from './detail-text.js';

const dataDirectory = new URL('../data/', import.meta.url);
const plannerDirectory = new URL('../', import.meta.url);
const status = document.querySelector('#plannerDataStatus');
const app = document.querySelector('.app');
let names;
let items = [];
let usingCache = false;
let online = false;
let inFlight;
let database;

function openCache() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('morimens-planner-data', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Planner cache blocked'));
  });
  return database;
}
async function accessCache(mode, operation) {
  const db = await openCache();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('snapshots', mode);
    const request = operation(tx.objectStore('snapshots'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}
const cache = {
  get: () => accessCache('readonly', store => store.get('data')),
  put: value => accessCache('readwrite', store => store.put(value, 'data'))
};
function storeNames(snapshot) {
  return accessCache('readwrite', store => {
    const previous = store.get('names');
    previous.onsuccess = () => {
      if ((previous.result?.revision ?? -1) <= snapshot.revision) store.put(snapshot, 'names');
    };
    return previous;
  });
}

function updateStatus() {
  const message = [
    usingCache ? '연결 문제로 마지막으로 확인한 게임 데이터를 표시한다.' : '',
    online ? '' : '공개 이름 서버에 연결하지 못했다.'
  ].filter(Boolean).join(' ');
  status.textContent = message;
  status.hidden = !message;
}
function updateTerminology() {
  for (const item of items) {
    window.MORIMENS_TERMINOLOGY[item.id] = names.get(nameKey(item)) || item.name;
  }
}
function announceNames() {
  window.dispatchEvent(new CustomEvent('morimens:names-changed'));
}
function applyNames(snapshot) {
  const changed = names.apply(snapshot);
  const connected = !online;
  online = true;
  if (changed) {
    updateTerminology();
    void storeNames(names.snapshot).catch(() => {});
  }
  updateStatus();
  if (changed || connected) announceNames();
  return names.snapshot;
}
function requestNames() {
  return fetchData(new URL('/api/names', location.origin), response => response.json(), { timeout: 5000 });
}
function refreshNames() {
  if (inFlight) return inFlight;
  const before = names.snapshot.revision;
  inFlight = requestNames().then(applyNames).catch(error => {
    if (names.snapshot.revision === before && online) {
      online = false;
      updateStatus();
      announceNames();
    }
    throw error;
  }).finally(() => { inFlight = undefined; });
  return inFlight;
}

let finishReady, rejectReady;
const ready = new Promise((resolve, reject) => { finishReady = resolve; rejectReady = reject; });
void ready.catch(() => {});
const live = window.MorimensLive = {
  ready,
  catalog: [],
  version: '',
  get online() { return online; },
  get names() { return names?.snapshot ?? { revision: 0, overrides: {} }; },
  getName: key => names?.get(key),
  applyNames,
  refreshNames
};

function loadScript(path) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(path, plannerDirectory).href;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Planner script unavailable: ' + path));
    document.head.append(script);
  });
}

async function start() {
  const firstNames = requestNames().then(snapshot => ({ snapshot })).catch(() => ({}));
  const [data, previousNames] = await Promise.all([
    loadPlannerData({ base: dataDirectory, cache }),
    accessCache('readonly', store => store.get('names')).catch(() => undefined)
  ]);
  const model = data.model;
  items = [...model.core, ...model.additions, ...model.catalog.sets];
  const byKey = new Map(items.map(item => [nameKey(item), item]));
  live.version = data.version;
  live.catalog = Object.freeze(data.catalog.map(row => {
    const item = byKey.get(row.key);
    const curated = data.translations.entries['/' + pointerPart(row.key) + '/name']?.korean;
    const originalKorean = /[가-힣]/.test(item?.name || '') ? item.name : undefined;
    return Object.freeze({ ...row, existingKorean: row.existingKorean || originalKorean || curated || undefined });
  }));
  names = createNames(live.catalog);
  if (previousNames) {
    try { names.apply(previousNames); } catch { /* Invalid cached name data can be replaced by the server. */ }
  }
  usingCache = data.cached;
  Object.assign(window, {
    MORIMENS_COMPARE_WHEELS: compareWheels,
    MORIMENS_REALM_CONFLICT: realmConflict,
    MORIMENS_FORMAT_DESCRIPTION: formatDescription,
    MORIMENS_CORE: model.core,
    MORIMENS_MASTER_ADDITIONS: model.additions,
    MORIMENS_CATALOG: model.catalog,
    MORIMENS_EN_NAMES: model.englishNames,
    MORIMENS_SOURCE_INDEX: model.index,
    MORIMENS_SOURCE_RECORDS: model.records,
    MORIMENS_SOURCE_ICONS: data.game.sourceIcons,
    MORIMENS_KOREAN_TRANSLATIONS: data.translations,
    MORIMENS_TERMINOLOGY: Object.create(null)
  });
  updateTerminology();
  installKoreanRuntime(window, data.translations, live.getName);
  const { snapshot } = await firstNames;
  if (snapshot) {
    try { applyNames(snapshot); } catch { /* Keep curated and cached display names if the response is invalid. */ }
  }
  updateStatus();

  for (const path of [
    'data/covenant-rules.js', 'js/storage.js', 'js/legacy.js', 'data/reference-context.js',
    'js/reference.js', 'js/covenants.js', 'js/app.js'
  ]) await loadScript(path);
  const refreshVisible = () => {
    if (document.visibilityState === 'visible') void refreshNames().catch(() => {});
  };
  window.setInterval(refreshVisible, 30_000);
  window.addEventListener('focus', refreshVisible);
  document.addEventListener('visibilitychange', refreshVisible);

  app.style.visibility = '';
  finishReady(live);
}

void start().catch(error => {
  rejectReady(error);
  status.hidden = false;
  status.textContent = location.protocol === 'file:' ? '게임 데이터를 불러오려면 웹사이트 주소에서 여십시오.' :
    '게임 데이터를 불러오지 못했다. 연결을 확인한 후 새로고침하십시오.';
  console.error(error);
});
