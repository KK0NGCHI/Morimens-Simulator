import {createNames, fetchData, loadPlannerData} from './data-model.js';

const status = document.querySelector('#adminStatus');
const ready = loadPlannerData({base:new URL('../data/', import.meta.url)});
let names, connected = false, inFlight;
const live = window.MorimensLive = {
  ready:ready.then(data => {
    live.catalog = data.catalog;
    names = createNames(data.catalog);
    return refreshNames().catch(() => {}).then(() => live);
  }),
  catalog:[], get names() {return names.snapshot;}, get online() {return connected;},
  getName:key => names.get(key), applyNames, refreshNames
};
function applyNames(snapshot) {
  names.apply(snapshot);
  connected = true;
  window.dispatchEvent(new Event('morimens:names-changed'));
  return names.snapshot;
}
function refreshNames() {
  if (inFlight) return inFlight;
  inFlight = fetchData(new URL('/api/names',location.origin), response => response.json())
    .then(applyNames).catch(error => {
      connected = false;
      window.dispatchEvent(new Event('morimens:names-changed'));
      throw error;
    }).finally(() => {inFlight = undefined;});
  return inFlight;
}
live.ready.then(() => {
  status.hidden = true;
  const script = document.createElement('script');
  script.src = new URL('name-editor.js',import.meta.url).href;
  document.head.append(script);
  const refresh = () => {if(document.visibilityState === 'visible') void refreshNames().catch(() => {});};
  window.addEventListener('focus',refresh);
  setInterval(refresh,30_000);
}).catch(() => {status.textContent = '관리 자료를 불러오지 못했다. 연결을 확인한 후 새로고침하십시오.';});
