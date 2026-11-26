
const MASTER=window.MORIMENS_CORE.map(x=>({...x}));
const STAT_LABELS=['영역 숙련','은열쇠 충전','피해 증폭','광기 회복','죽음 저항','검은 인장 드롭','크리티컬 확률','크리티컬 피해'];
const REALM_LABELS={chaos:'혼돈',aequor:'심해',caro:'혈육',ultra:'초차원'};
// Additional records carry their own metadata; they never rely on item order.
const EXTRA=Array.isArray(window.MORIMENS_MASTER_ADDITIONS)?window.MORIMENS_MASTER_ADDITIONS:[];
const validKinds=new Set(['character','wheel','key']);
const presentIds=new Set(MASTER.map(x=>x.id));
for(const record of EXTRA){
 if(!record||typeof record!=='object'||!validKinds.has(record.kind)||typeof record.id!=='string'||!record.id.trim()||typeof record.name!=='string'||!record.name.trim()||presentIds.has(record.id)){console.warn('추가 마스터 항목 건너뜀:',record);continue;}
 const item={...record};
 if(item.kind==='character'&&!Object.keys(REALM_LABELS).includes(item.realm)){console.warn('계역이 올바르지 않다:',item);continue;}
 if(item.kind==='wheel'){
   if(!['SSR','SR','R','N'].includes(item.rarity)||!item.mainStatType){console.warn('명륜 등급 또는 주 옵션 누락:',item);continue;}
   if(!STAT_LABELS.includes(item.mainStatType))STAT_LABELS.push(item.mainStatType);
 }
 item.img=item.img||'';
 MASTER.push(item);presentIds.add(item.id);
}
const lookup={character:new Map(),wheel:new Map(),key:new Map()};for(const x of MASTER)lookup[x.kind].set(x.id,x);
const get=(kind,id)=>kind==='character'&&id===SUPPORT_ID?supportItem:lookup[kind].get(id);
const initial=()=>({decks:Array.from({length:5},(_,i)=>blank(i+1)),active:1,next:6,pick:{kind:'character',index:0,slot:0},search:'',rarity:'전체',realm:'전체',mainStat:'전체',season:false});
function blank(i){return{id:i,name:`Deck ${String(i).padStart(2,'0')}`,stage:'',characters:Array.from({length:4},()=>({id:null,wheels:[null,null]})),key:null}}
// Master data is read-only; inventory and decks are kept separately in localStorage.
const STORAGE_KEY='morimens.dzone.v05';
const storageTemplate=()=>({decks:Array.from({length:5},(_,i)=>blank(i+1)),next:6,inventory:{},season:false});
function readSaved(){return window.MorimensStore.base()}
let stored=readSaved();
let state={...initial(),decks:stored.decks.length?stored.decks:initial().decks,active:stored.decks[0]?.id||1,next:stored.next||6,season:true};
const inventory=stored.inventory||{};
// Variant exclusion is only for deck assignment. Inventory and Exalt levels are independent.
const RAMONA_IDS=['c17','c18'];
const SUPPORT_ID='__support__';
const supportItem={id:SUPPORT_ID,name:'조력',nameEn:'Support',kind:'character',realm:null,img:null};
const isSupport=id=>id===SUPPORT_ID;
function characterGroupId(id){return RAMONA_IDS.includes(id)?'ramona':id}
function sameCharacterGroup(a,b){return !!(a&&b&&characterGroupId(a)===characterGroupId(b))}
function owned(item){return !!(item&&(isSupport(item.id)||inventory[item.id]?.owned))}
function exalt(item){return item?.kind==='key'?0:Math.max(0,Math.min(15,Number(inventory[item?.id]?.exalt)||0))}
function persist(){try{window.MorimensStore.updateBase({decks:state.decks,next:state.next,inventory,season:true})}catch(e){toast('저장 실패: 전체 백업으로 기록을 보존하십시오.')}}
function toggleOwned(item,enabled){
 if(!item)return;
 const id=item.id;
 if(enabled){if(!inventory[id]?.owned)inventory[id]={owned:true,exalt:0}}
 else delete inventory[id];
 persist();render();renderInventory();
}
function setExalt(item,value){if(!owned(item))return;const n=Number(value);if(!Number.isFinite(n))return;inventory[item.id]={owned:true,exalt:Math.max(0,Math.min(15,Math.trunc(n)))};persist();renderList();renderCards();renderInventory()}


// Export only owned roster records. No localStorage snapshot, unowned entries, or deck data is disclosed.
const EN_NAMES=window.MORIMENS_EN_NAMES||{};
const UI_LANGUAGE_KEY='morimens.dzone.ui.language';
let uiLang='KR';
try{uiLang=localStorage.getItem(UI_LANGUAGE_KEY)==='EN'?'EN':'KR'}catch(e){}
const UI_EN={
 '보유 관리':'Collection','각성체':'Awakeners','명륜':'Wheels','은열쇠':'Silver Keys',
 '전체 덱 이미지':'Export decks PNG','목록 열기':'Open list','초기화':'Reset','덱 비우기':'Clear deck','이름 변경':'Rename','복제':'Duplicate','삭제':'Delete',
 '스테이지 입력':'Stage','이름 검색':'Search names','덱 선택':'Select deck',
 '선택 목록 닫기':'Close selection panel','화면 선택':'Pages',
 '보유 항목을 체크하고 계령을 입력하면 자동 저장된다.':'Select owned items and set Exalt levels. Changes save automatically.',
 '내보내기 언어':'Export language','TXT 내보내기':'Export TXT','CSV 내보내기':'Export CSV','텍스트 복사':'Copy text',
 '보유':'Owned only','보유':'Owned','계령':'Exalt',
 '전체':'All','혼돈':'Chaos','심해':'Aequor','혈육':'Caro','초차원':'Ultra',
 '영역 숙련':'Realm Mastery','은열쇠 충전':'Silver Key Charge','피해 증폭':'Damage Amplification',
 '광기 회복':'Aliemus Recovery','죽음 저항':'Death Resistance','검은 인장 드롭':'Black Seal Drop',
 '크리티컬 확률':'Critical Rate','크리티컬 피해':'Critical Damage',
 '주 옵션 · 전체':'Main stat · All','주 옵션':'Main stat',
 '각성체 선택':'Select Awakener','명륜 선택':'Select Wheel','은열쇠 선택':'Select Silver Key',
 '이미지를 눌러 선택':'Click to select','이미지 준비 중':'Image unavailable','빈 슬롯':'Empty slot',
 '명륜 미선택':'No wheel','지우기':'Clear','＋ 덱 추가':'＋ Add deck',
 '보유한 항목이 없다. 보유 관리에서 등록할 수 있다.':'No owned items. Add them in Collection.',
 '조건에 맞는 보유 항목이 없다.':'No matching owned items.',
 '검색 결과 없음':'No results found.',
 '사이트에 자동 저장':'Your collection, Exalt levels and decks save in this browser.',
 '가챠 대상은 직접 확인 후 선택한다.':'Select confirmed gacha items manually.','사용 중':'In use','계령 제한':'Exalt limit','미보유':'Not owned',
 '각성체를 추가할 수 있다':'Add more Awakeners',
 '서로 다른 계역은 최대 2종이다':'A deck may contain at most 2 different realms',
 '미보유 항목이 포함되어 있다':'The deck contains unowned items',
 '명륜 슬롯이 비어 있다':'Wheel slots are empty',
 '은열쇠를 선택할 수 있다':'Select a Silver Key',
 '다른 덱과 은열쇠 중복':'Silver Key used in another deck',
 '다른 덱과 각성체 중복':'Awakener used in another deck',
 '다른 덱과 명륜 중복':'Wheel used in another deck',
 '모든 슬롯이 배치되었다.':'All slots are filled.',
 '보유하지 않은 항목이다.':'You do not own this item.',
 '이 덱에 이미 배치한 각성체다.':'Already assigned to this deck.',
 '이 덱에 이미 배치한 명륜이다.':'Already equipped in this deck.',
 'SSR 명륜 2장 중 최소 1장의 계령이 15여야 한다.':'At least one of two SSR Wheels must be Exalt 15.',
 '기본 5개 덱은 삭제하지 않는다.':'The initial five decks cannot be deleted.',
 '브라우저에 데이터를 저장하지 못했다.':'Unable to save data in this browser.',
 '보유 현황 텍스트를 복사했다.':'Collection text copied.',
 '클립보드 접근에 실패했다. TXT 내보내기를 사용하십시오.':'Clipboard unavailable. Use Export TXT.',
 '효과 설명을 불러오는 중이다.':'Loading effect details...',
 '효과 설명을 불러오지 못했다. 온라인 연결이 필요하다.':'Effect details unavailable. An internet connection is required.',
 '이미지 없음':'No image',
};
const tr=(kr)=>uiLang==='EN'?(UI_EN[kr]||kr):kr;
const koreanItemName=item=>window.MORIMENS_TERMINOLOGY?.[item.id]||item.name;
const itemLabel=(item)=>item?(uiLang==='EN'?(item.nameEn||EN_NAMES[item.id]||item.name):koreanItemName(item)):'';
const realmLabel=(realm)=>uiLang==='EN'?(REALM_EN[realm]||realm):(REALM_LABELS[realm]||realm);
const statLabel=(stat)=>uiLang==='EN'?(STAT_EN[stat]||stat):stat;
const kindSingular=kind=>uiLang==='EN'?({character:'Awakener',wheel:'Wheel',key:'Silver Key'}[kind]||kind):({character:'각성체',wheel:'명륜',key:'은열쇠'}[kind]||kind);
const tf=(kr,...vals)=>tr(kr).replace(/\{(\d+)\}/g,(_,i)=>String(vals[Number(i)]??''));
function refreshStaticLanguage(){
 document.documentElement.lang=uiLang==='EN'?'en':'ko';
 const textSelectors={
  '#tabInventory':'보유 관리','#openPanel':'목록 열기','#reset':'초기화',
  '#shareDecks':'전체 덱 이미지','#clearDeck':'덱 비우기','#rename':'이름 변경','#clone':'복제','#remove':'삭제',
  '#inventoryView .inventory-head h1':'보유 관리',
  '#bulkOpen': 'SR·R 일괄 등록 · 계령 15'
 };
 for(const [selector,kr] of Object.entries(textSelectors)){
  const node=document.querySelector(selector);
  if(!node)continue;
  node.textContent=tr(kr);
 }
 for(const btn of document.querySelectorAll('[data-kind],[data-inv-kind]')){
  btn.textContent=tr({character:'각성체',wheel:'명륜',key:'은열쇠'}[btn.dataset.kind||btn.dataset.invKind]);
 }
 for(const id of ['search','inventorySearch']){
  const node=$(id);node.placeholder=tr('이름 검색');node.setAttribute('aria-label',tr('이름 검색'));
 }
 $('uiKr').classList.toggle('active',uiLang==='KR');$('uiEn').classList.toggle('active',uiLang==='EN');
 $('uiKr').setAttribute('aria-pressed',String(uiLang==='KR'));
 $('uiEn').setAttribute('aria-pressed',String(uiLang==='EN'));
 $('panel').querySelector('#closePanel').setAttribute('aria-label',tr('선택 목록 닫기'));
 $('bulkOpen').textContent=uiLang==='EN'?'Bulk SR/R · Exalt 15':'SR·R 일괄 등록 · 계령 15';
 const note=document.querySelector('.under');if(note)note.textContent=tr('사이트에 자동 저장');
 $('inventoryEmpty').textContent=tr('검색 결과 없음');
 const pageTabs=document.querySelector('.page-tabs');if(pageTabs)pageTabs.setAttribute('aria-label',tr('화면 선택'));
}
function setUILanguage(lang){
 if(!['KR','EN'].includes(lang)||lang===uiLang)return;
 uiLang=lang;try{localStorage.setItem(UI_LANGUAGE_KEY,uiLang)}catch(e){}
 refreshStaticLanguage();render();renderInventory();
}

const REALM_EN={chaos:'Chaos',aequor:'Aequor',caro:'Caro',ultra:'Ultra'};
const STAT_EN={'영역 숙련':'Realm Mastery','은열쇠 충전':'Silver Key Charge','피해 증폭':'Damage Amplification','광기 회복':'Aliemus Recovery','죽음 저항':'Death Resistance','검은 인장 드롭':'Black Seal Drop','크리티컬 확률':'Critical Rate','크리티컬 피해':'Critical Damage'};
function saveRoster(name,text,mime){
 const blob=new Blob([text],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}

const $=id=>document.getElementById(id);const current=()=>state.decks.find(x=>x.id===state.active);const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IMG=(item,kind)=>item?.img?`<img loading="lazy" decoding="async" src="${esc(item.img)}" alt="${esc(itemLabel(item))}">`:'<span class="empty-art">＋</span>';
function openPanel(show){$('panel').classList.toggle('open',show);$('backdrop').classList.toggle('show',show)}
function targetLabel(){const p=state.pick;return p.kind==='key'?tr('은열쇠 선택'):p.kind==='character'?`${kindSingular('character')} ${p.index+1} · ${uiLang==='EN'?'Select':'선택'}`:`${kindSingular('character')} ${p.index+1} · ${kindSingular('wheel')} ${p.slot+1} · ${uiLang==='EN'?'Select':'선택'}`}
function pick(kind,index=0,slot=0){const changed=state.pick.kind!==kind;state.pick={kind,index,slot};if(changed){state.search='';$('search').value='';}render();if(innerWidth<=700)openPanel(true)}

function usedInOtherDeck(item){
 if(!item)return null;
 const deck=state.decks.find(d=>d.id!==state.active&&(item.kind==='key' ? d.key===item.id : item.kind==='character' ? d.characters.some(m=>sameCharacterGroup(m.id,item.id)) : d.characters.some(m=>m.wheels.includes(item.id))));
 return deck?.name||null;
}
function usedInCurrentOtherSlot(item){
 const d=current();if(!d||!item)return false;
 const {kind,index,slot}=state.pick;
 if(item.kind==='character')return d.characters.some((m,i)=>i!==index&&sameCharacterGroup(m.id,item.id));
 if(item.kind==='wheel')return d.characters.some((m,i)=>m.wheels.some((x,j)=>x===item.id&&(i!==index||j!==slot)));
 return false;
}
function candidateDisabled(item){
 if(isSupport(item?.id)){const elsewhere=state.decks.find(d=>d.characters.some((m,i)=>m.id===SUPPORT_ID && (d.id!==state.active||i!==state.pick.index)));return elsewhere?(uiLang==='EN'?`Support is already used in ${elsewhere.name}`:`조력은 ${elsewhere.name}에서 이미 사용 중`):null}
 const otherDeck=usedInOtherDeck(item);
 if(otherDeck)return uiLang==='EN'?`Used in ${otherDeck}`:`${otherDeck}에서 사용 중`;
 if(usedInCurrentOtherSlot(item))return uiLang==='EN'?'Already used in another slot of this deck':'현재 덱의 다른 슬롯에서 사용 중';
 if(item.kind==='character' && window.MORIMENS_REALM_CONFLICT(current().characters,item,state.pick.index,id=>get('character',id)))return uiLang==='EN'?'Realm conflict':'계역 충돌';
 if(item.kind==='wheel'){
  const m=current()?.characters[state.pick.index];
  const other=get('wheel',m?.wheels[1-state.pick.slot]);
  if(other?.id!==item.id&&violatesDoubleSSR(item,other))return uiLang==='EN'?'Two SSR Wheels require at least one Exalt 15':'SSR 명륜 2장: 1장 이상 계령 15 필요';
 }
 return null;
}

function renderList(){
 const {kind}=state.pick;
 $('targetLabel').textContent=targetLabel();
 document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('active',b.dataset.kind===kind));
 $('gallery').className='gallery-grid '+kind;
 let controls='';
 if(kind==='character'){
   controls=['전체','혼돈','심해','혈육','초차원'].map(v=>`<button class="filter ${v===state.realm?'active':''}" data-realm="${v}">${tr(v)}</button>`).join('');
 }else if(kind==='wheel'){
   controls=['전체','SSR','SR','R','N'].map(v=>`<button class="filter ${v===state.rarity?'active':''}" data-rarity="${v}">${tr(v)}</button>`).join('');
   controls+=`<select class="stat-select" id="mainStatFilter" aria-label="${tr('주 옵션')}"><option value="전체">${tr('주 옵션 · 전체')}</option>${STAT_LABELS.map(v=>`<option value="${esc(v)}" ${state.mainStat===v?'selected':''}>${esc(statLabel(v))}</option>`).join('')}</select>`;
 }
 $('filters').classList.toggle('realm-filters',kind==='character');
 $('filters').innerHTML=controls;
 $('filters').querySelectorAll('[data-realm]').forEach(b=>b.onclick=()=>{state.realm=b.dataset.realm;renderList()});
 $('filters').querySelectorAll('[data-rarity]').forEach(b=>b.onclick=()=>{state.rarity=b.dataset.rarity;renderList()});
 const statSelect=$('mainStatFilter');if(statSelect)statSelect.onchange=e=>{state.mainStat=e.target.value;renderList()};
 const q=state.search.replace(/\s/g,'').toLowerCase();
 const reverseRealm=Object.fromEntries(Object.entries(REALM_LABELS).map(([key,v])=>[v,key]));
 const items=(kind==='character'?[supportItem,...MASTER]:MASTER).filter(x=>x.kind===kind
  &&owned(x)
  &&(!q||[x.name,itemLabel(x),x.nameEn,EN_NAMES[x.id]].some(n=>String(n||'').replace(/\s/g,'').toLowerCase().includes(q)))
  &&(kind!=='character'||isSupport(x.id)||state.realm==='전체'||x.realm===reverseRealm[state.realm])
  &&(kind!=='wheel'||((state.rarity==='전체'||x.rarity===state.rarity)&&(state.mainStat==='전체'||x.mainStatType===state.mainStat))));
 items.sort((a,b)=>kind==='wheel'?window.MORIMENS_COMPARE_WHEELS(a,b):Number(!!candidateDisabled(a))-Number(!!candidateDisabled(b)));
 $('gallery').innerHTML=items.map(x=>{const reason=candidateDisabled(x);return `<div class="candidate ${owned(x)?'owned':''} ${reason?'candidate-blocked':''}" data-item="${x.id}" data-tooltip-item="${x.id}" data-tooltip-kind="${kind}"><button class="candidate-select" data-select="${x.id}" ${reason?'disabled':''} aria-label="${esc(itemLabel(x))}${reason?' · '+esc(reason):''}" title="${esc(reason||itemLabel(x))}"><div class="thumb ${kind} ${x.img?'':'noimage'}">${isSupport(x.id)?'<span class="support-symbol">✦</span>':IMG(x,kind)}</div>${kind==='wheel'?`<span class="candidate-tag">${x.rarity}</span>`:''}<div class="candidate-name">${esc(itemLabel(x))}</div>${kind==='wheel'?`<div class="candidate-stat">${esc(statLabel(x.mainStatType))}</div>`:''}</button>${reason?`<div class="used-label">${esc(reason==='계역 충돌'||reason==='Realm conflict'?reason:reason.includes('사용 중')||reason.startsWith('Used')?' '+tr('사용 중'):tr('계령 제한'))}</div>`:''}</div>`}).join('');
 $('emptyResults').hidden=items.length>0;
 $('emptyResults').textContent=MASTER.some(x=>x.kind===kind&&owned(x))?tr('검색 결과 없음'):'';
 $('gallery').querySelectorAll('[data-select]:not(:disabled)').forEach(b=>b.onclick=()=>apply(b.dataset.select));
}
const inventoryUI={kind:'character',query:'',realm:'전체',rarity:'전체',stat:'전체',ownedOnly:false};
function showPage(page){
 const onInventory=page==='inventory';
 $('deckView').hidden=onInventory;$('inventoryView').hidden=!onInventory;
 document.querySelector('.app').classList.toggle('inventory-mode',onInventory);
 $('tabDzone').classList.toggle('active',!onInventory);$('tabInventory').classList.toggle('active',onInventory);
 $('tabDzone').setAttribute('aria-selected',String(!onInventory));$('tabInventory').setAttribute('aria-selected',String(onInventory));
 if(onInventory){openPanel(false);hideTooltip();renderInventory()}else render();
}
function renderInventory(){
 if($('inventoryView').hidden)return;
 const kind=inventoryUI.kind;
 $('bulkTools').hidden=kind!=='wheel';
 document.querySelectorAll('[data-inv-kind]').forEach(b=>b.classList.toggle('active',b.dataset.invKind===kind));
 let f=`<button type="button" class="filter ${inventoryUI.ownedOnly?'active':''}" data-inv-owned="1">${tr('보유')}</button>`;
 if(kind==='character')f+='<div class="realm-filter-group">'+['전체','혼돈','심해','혈육','초차원'].map(v=>`<button type="button" class="filter ${inventoryUI.realm===v?'active':''}" data-inv-realm="${v}">${tr(v)}</button>`).join('')+'</div>';
 if(kind==='wheel'){
  f+=['전체','SSR','SR','R','N'].map(v=>`<button type="button" class="filter ${inventoryUI.rarity===v?'active':''}" data-inv-rarity="${v}">${tr(v)}</button>`).join('');
  f+=`<select id="invStat" class="stat-select" aria-label="${tr('주 옵션')}"><option value="전체">${tr('주 옵션 · 전체')}</option>${STAT_LABELS.map(v=>`<option value="${esc(v)}" ${inventoryUI.stat===v?'selected':''}>${esc(statLabel(v))}</option>`).join('')}</select>`;
 }
 $('inventoryFilters').innerHTML=f;
 $('inventoryFilters').querySelectorAll('[data-inv-owned]').forEach(b=>b.onclick=()=>{inventoryUI.ownedOnly=!inventoryUI.ownedOnly;renderInventory()});
 $('inventoryFilters').querySelectorAll('[data-inv-realm]').forEach(b=>b.onclick=()=>{inventoryUI.realm=b.dataset.invRealm;renderInventory()});
 $('inventoryFilters').querySelectorAll('[data-inv-rarity]').forEach(b=>b.onclick=()=>{inventoryUI.rarity=b.dataset.invRarity;renderInventory()});
 if($('invStat'))$('invStat').onchange=e=>{inventoryUI.stat=e.target.value;renderInventory()};
 const reverseRealm=Object.fromEntries(Object.entries(REALM_LABELS).map(([v,t])=>[t,v]));
 const q=inventoryUI.query.replace(/\s/g,'').toLowerCase();
 const items=MASTER.filter(x=>x.kind===kind &&(!inventoryUI.ownedOnly||owned(x))&&(!q||[x.name,itemLabel(x),x.nameEn,EN_NAMES[x.id]].some(n=>String(n||'').replace(/\s/g,'').toLowerCase().includes(q)))&&(kind!=='character'||inventoryUI.realm==='전체'||x.realm===reverseRealm[inventoryUI.realm])&&(kind!=='wheel'||((inventoryUI.rarity==='전체'||x.rarity===inventoryUI.rarity)&&(inventoryUI.stat==='전체'||x.mainStatType===inventoryUI.stat))));
 if(kind==='wheel')items.sort(window.MORIMENS_COMPARE_WHEELS);
 $('inventoryGrid').className='inventory-grid collection-grid '+kind+'-collection';
 $('inventoryGrid').innerHTML=items.map(x=>`<article class="inventory-card ${kind} ${owned(x)?'is-owned':''}" data-item="${esc(x.id)}"><button type="button" class="inventory-main" data-inv-toggle="${esc(x.id)}" aria-label="${esc(itemLabel(x))} · ${tr('보유')}"><span class="inventory-art ${kind} ${x.img?'':'noimage'}">${x.img?IMG(x,kind):'<span class="empty-art" aria-label="이미지 없음"></span>'}</span><span class="inventory-labels">${kind==='character'?'<small>'+esc(realmLabel(x.realm)||'')+'</small>':kind==='wheel'?'<small>'+esc(x.rarity)+'</small>':''}<span class="inventory-title">${esc(itemLabel(x))}</span>${kind==='wheel'?'<span class="inventory-subtitle">'+esc(statLabel(x.mainStatType))+'</span>':''}</span></button><div class="inventory-controls"><label class="inventory-check"><input type="checkbox" data-manage-own="${esc(x.id)}" ${owned(x)?'checked':''} aria-label="${esc(itemLabel(x))} · ${tr('보유')}"><span>${tr('보유')}</span></label>${kind!=='key'?`<label class="inventory-num"><span>${tr('계령')}</span><input type="number" min="0" max="15" step="1" inputmode="numeric" data-manage-exalt="${esc(x.id)}" value="${exalt(x)}" ${owned(x)?'':'disabled'} aria-label="${esc(itemLabel(x))} · ${tr('계령')}"></label>`:''}</div></article>`).join('');
 $('inventoryEmpty').hidden=items.length!==0;
 $('inventoryGrid').querySelectorAll('[data-inv-toggle]').forEach(b=>b.onclick=()=>{const item=get(kind,b.dataset.invToggle);toggleOwned(item,!owned(item))});
 $('inventoryGrid').querySelectorAll('[data-manage-own]').forEach(b=>b.onchange=()=>toggleOwned(get(kind,b.dataset.manageOwn),b.checked));
 $('inventoryGrid').querySelectorAll('[data-manage-exalt]').forEach(b=>{
   b.addEventListener('focus',()=>{if(b.value==='0')b.value='';});
   b.addEventListener('blur',()=>{if(b.value.trim()==='')b.value='0';setExalt(get(kind,b.dataset.manageExalt),b.value)});
   b.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();b.blur()}});
 });
}

const TOOLTIP_SOURCE='https://morimenz-kr.github.io/Morimens.Info.kr/data/';
const detailCache={wheel:null,key:null};const loadingDetails={};
const normalizeName=s=>String(s||'').replace(/[\s·:：「」]/g,'').toLowerCase();
const matchAliases={'도박의지혜':'도박의지헤','머릿속의소리':'머릿속의목소리','문의해답':'문을여는답','재회의소원':'소원을다시만나다','허무의색채':'허세의색채색','저택의옛이야기':'심집순이의옛이야기','마음이텅빈자':'마음이허한사람','끝없이쓰이는새장':'끝없이쓰여지는새장','안개속에서':'안개경계에서온','봄의헌시':'봄의현시'};
async function loadDetails(kind){
 if(detailCache[kind])return detailCache[kind];
 if(loadingDetails[kind])return loadingDetails[kind];
 const filename=kind==='wheel'?'wheel_list.json':'silverkey_list.json';
 loadingDetails[kind]=fetch(TOOLTIP_SOURCE+filename).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(rows=>{
  const map=new Map();for(const row of rows)map.set(normalizeName(row.korean_name),row);
  detailCache[kind]=map;return map;
 }).catch(()=>null).finally(()=>delete loadingDetails[kind]);
 return loadingDetails[kind];
}
const tooltip=document.createElement('aside');tooltip.id='effectTooltip';tooltip.className='effect-tooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;document.body.append(tooltip);
let hoverItem=null,hoverNode=null;
function tooltipPosition(e){if(tooltip.hidden)return;const w=tooltip.offsetWidth||350,h=tooltip.offsetHeight||120;const x=Math.max(12,Math.min(innerWidth-w-12,(e?.clientX||0)+18));const y=Math.max(12,Math.min(innerHeight-h-12,(e?.clientY||0)+18));tooltip.style.left=x+'px';tooltip.style.top=y+'px';}
function tooltipText(item,row){
 const stat=row?.main_stat||item.mainStatType||'';
 const description=row?.description||'';
 return `<div class="tooltip-title">${esc(itemLabel(item))}</div>${item.kind==='wheel'?`<div class="tooltip-stat">${esc(item.rarity)} · ${esc(uiLang==='EN'?statLabel(item.mainStatType):stat)}</div>`:''}<div class="tooltip-body">${description?esc(description):`<span class="tooltip-muted">${tr('효과 설명을 불러오는 중이다.')}</span>`}</div>`;
}
async function showTooltip(item,node,e){
 if(!item||item.kind==='character')return;
 hoverItem=item;hoverNode=node;
 const source=window.MORIMENS_CATALOG.details[item.id]?.source;
 if(item.kind==='wheel'&&source?.descriptionTemplate){
  const reference=window.MorimensReference;
  const rank=reference.wheelRank(owned(item)?exalt(item):0);
  tooltip.innerHTML=tooltipText(item,{description:reference.resolve(source,rank)});
  tooltip.hidden=false;tooltipPosition(e);return;
 }
 const existing=detailCache[item.kind];let name=normalizeName(item.name);const key=matchAliases[name]||name;
 const result=existing?.get(key)||existing?.get(name);
 tooltip.innerHTML=tooltipText(item,result);tooltip.hidden=false;tooltipPosition(e);
 if(!existing){
  const map=await loadDetails(item.kind);
  if(hoverItem!==item||hoverNode!==node)return;
  const found=map?.get(key)||map?.get(name);
  tooltip.innerHTML=found?tooltipText(item,found):`<div class="tooltip-title">${esc(itemLabel(item))}</div><div class="tooltip-stat">${esc(statLabel(item.mainStatType||''))}</div><div class="tooltip-body tooltip-muted">${tr('효과 설명을 불러오지 못했다. 온라인 연결이 필요하다.')}</div>`;
  tooltipPosition(e);
 }
}
function hideTooltip(){hoverItem=null;hoverNode=null;tooltip.hidden=true;}
document.addEventListener('pointerover',e=>{
 const node=e.target.closest?.('[data-tooltip-item]');if(!node||node===hoverNode)return;
 const item=get(node.dataset.tooltipKind,node.dataset.tooltipItem);if(!item||item.kind==='character')return;
 showTooltip(item,node,e);
});
document.addEventListener('pointermove',e=>{if(hoverNode)tooltipPosition(e)});
document.addEventListener('pointerout',e=>{if(hoverNode&&!hoverNode.contains(e.relatedTarget))hideTooltip()});
document.addEventListener('focusin',e=>{const n=e.target.closest?.('[data-tooltip-item]');if(n){const item=get(n.dataset.tooltipKind,n.dataset.tooltipItem);showTooltip(item,n,{clientX:Math.max(20,n.getBoundingClientRect().left),clientY:n.getBoundingClientRect().bottom})}});
document.addEventListener('focusout',hideTooltip);

$('tabInventory').onclick=()=>showPage('inventory');$('tabDzone').onclick=()=>showPage('deck');
$('inventoryKinds').querySelectorAll('[data-inv-kind]').forEach(b=>b.onclick=()=>{inventoryUI.kind=b.dataset.invKind;inventoryUI.query='';inventoryUI.realm='전체';inventoryUI.rarity='전체';inventoryUI.stat='전체';$('inventorySearch').value='';renderInventory()});
$('inventorySearch').oninput=e=>{inventoryUI.query=e.target.value;renderInventory()};
function violatesDoubleSSR(w1,w2){
 return !!(w1 && w2 && w1.rarity==='SSR' && w2.rarity==='SSR' && exalt(w1)<15 && exalt(w2)<15);
}
function apply(id){
 const {kind,index,slot}=state.pick,d=current(),c=d.characters;
 const item=get(kind,id);
 if(!owned(item)){toast(tr('보유하지 않은 항목이다.'));return}
 const reason=candidateDisabled(item);if(reason){toast(reason);return}
 if(kind==='character'){
  if(isSupport(id)&&state.decks.some(deck=>deck.characters.some((m,i)=>m.id===SUPPORT_ID&&(deck.id!==d.id||i!==index)))){toast(uiLang==='EN'?'Support is limited to one slot across all decks.':'조력은 모든 덱에서 1번만 사용할 수 있다.');return}
  if(c.some((m,i)=>i!==index&&sameCharacterGroup(m.id,id))){toast(tr('이 덱에 이미 배치한 각성체다.'));return}
  c[index].id=id;
  if(isSupport(id))c[index].wheels=[null,null];
 }else if(kind==='wheel'){
  if(c.some((m,i)=>m.wheels.some((wid,j)=>wid===id&&(i!==index||j!==slot)))){toast(tr('이 덱에 이미 배치한 명륜이다.'));return}
  const other=get('wheel',c[index].wheels[1-slot]);
  if(violatesDoubleSSR(item,other)){
   toast(tr('SSR 명륜 2장 중 최소 1장의 계령이 15여야 한다.'));
   return;
  }
  c[index].wheels[slot]=id;
 }else d.key=id;
 persist();render();if(innerWidth<=700)openPanel(false);
}
function slot(wid,i,j){if(isSupport(current()?.characters[i]?.id))return `<span class="wheel-slot support-wheel-empty" aria-label="${uiLang==='EN'?'Not available for Support':'조력은 명륜 미장착'}"><span class="support-dash">—</span></span>`;const w=get('wheel',wid);const focused=state.pick.kind==='wheel'&&state.pick.index===i&&state.pick.slot===j;return `<button data-tooltip-kind="wheel" data-tooltip-item="${esc(wid||'')}" class="wheel-slot ${focused?'targeted':''}" data-target="wheel:${i}:${j}" title="${esc(w?itemLabel(w):tr('명륜 선택'))}">${w?IMG(w,'wheel'):'<span class="add-icon">＋</span>'}${w?`<span class="wheel-badge">${w.rarity}</span>`:''}</button>`}
function renderCards(){const d=current();$('deckName').textContent=d.name;$('cards').innerHTML=d.characters.map((c,i)=>{const a=isSupport(c.id)?supportItem:get('character',c.id),w0=get('wheel',c.wheels[0]),w1=get('wheel',c.wheels[1]);return `<section class="member ${state.pick.kind==='character'&&state.pick.index===i?'focused':''}"><div class="member-main"><button class="portrait" data-target="character:${i}:0" title="${tr('각성체 선택')}">${isSupport(c.id)?'<span class="support-portrait">✦</span>':a?IMG(a,'character'):'<span class="empty-art">＋</span>'}</button><div class="member-copy"><span class="member-number">${String(i+1).padStart(2,'0')}</span><button class="member-name" data-target="character:${i}:0">${esc(a?itemLabel(a):tr('각성체 선택'))}</button><span class="member-note">${isSupport(c.id)?(uiLang==='EN'?'Once across all decks · no Wheels':'전체 덱 1회 · 명륜 미장착'):a?`${realmLabel(a.realm)||kindSingular('character')} · ${tr('계령')} ${exalt(a)}${owned(a)?'':' · '+tr('미보유')}`:tr('빈 슬롯')}</span></div><div class="wheels">${slot(c.wheels[0],i,0)}${slot(c.wheels[1],i,1)}</div></div><div class="member-footer"><span class="names">${esc(w0?itemLabel(w0):tr('명륜 미선택'))} · ${esc(w1?itemLabel(w1):tr('명륜 미선택'))}</span><button class="clear" data-clear="${i}" title="${uiLang==='EN'?'Clear this Awakener slot':'이 각성체 슬롯 지우기'}">${tr('지우기')}</button></div></section>`}).join('');$('cards').querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>{const[t,i,j]=b.dataset.target.split(':');pick(t,Number(i),Number(j))});$('cards').querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>{d.characters[Number(b.dataset.clear)]={id:null,wheels:[null,null]};persist();render()});const key=get('key',d.key);$('silver').innerHTML=`<span class="silver-thumb">${key?IMG(key,'key'):'<span class="empty-art">＋</span>'}</span><span class="silver-copy"><div class="silver-label">${kindSingular('key')}</div><div class="silver-name">${esc(key?itemLabel(key):tr('은열쇠 선택'))}</div><div class="silver-desc">${key?.name==='밤에서 태어난 알'?tr('이미지 준비 중'):tr('이미지를 눌러 선택')}</div></span>`;$('silver').dataset.tooltipKind='key';$('silver').dataset.tooltipItem=key?.id||'';$('silver').onclick=()=>pick('key')}
function renderTabs(){$('deckTabs').innerHTML=state.decks.map(x=>`<button class="deck ${x.id===state.active?'active':''}" data-deck="${x.id}">${esc(x.name)}</button>`).join('')+`<button class="deck-add" id="addDeck">${tr('＋ 덱 추가')}</button>`;document.querySelectorAll('[data-deck]').forEach(el=>el.onclick=()=>{state.active=Number(el.dataset.deck);render()});$('addDeck').onclick=()=>{const id=state.next++;state.decks.push(blank(id));state.active=id;persist();render()}}
function render(){renderTabs();renderList();renderCards()}
let toastTimer;function toast(msg){const x=$('toast');x.textContent=msg;x.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>x.classList.remove('show'),2200)}
$('types').querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>pick(b.dataset.kind,state.pick.index,state.pick.slot));$('search').oninput=e=>{state.search=e.target.value;renderList()};$('openPanel').onclick=()=>openPanel(true);$('closePanel').onclick=()=>openPanel(false);$('backdrop').onclick=()=>openPanel(false);
// Share artwork is loaded only on demand. Data URLs remain canvas-safe when opened as file://.
let shareArtPromise=null;
function loadShareArt(){
 if(window.MORIMENS_SHARE_ART)return Promise.resolve(window.MORIMENS_SHARE_ART);
 if(!shareArtPromise)shareArtPromise=new Promise(resolve=>{
  const script=document.createElement('script');script.src='share-art.js';
  script.onload=()=>resolve(window.MORIMENS_SHARE_ART||{});
  script.onerror=()=>resolve({});
  document.head.append(script);
 });
 return shareArtPromise;
}
// One PNG summarises every deck (5–10 or more). Personal inventory is never exported here.
async function exportDecksImage(){
 const decks=state.decks;
 if(decks.length>20){toast(uiLang==='EN'?'Please export up to 20 decks.':'20개 이하의 덱만 이미지로 내보낼 수 있다.');return}
 // Compact, title-free 3-column overview. Render at 1.5x for sharper PNG text and artwork.
 const width=1024,margin=20,gap=12,colCount=3;
 const colW=(width-2*margin-gap*(colCount-1))/colCount,rowH=240;
 const rows=Math.ceil(decks.length/colCount),height=2*margin+rows*rowH+(rows-1)*gap;
 const scale=1.5;
 let c=document.createElement('canvas');
 c.width=Math.round(width*scale);c.height=Math.round(height*scale);
 let ctx=c.getContext('2d');if(!ctx){toast('Canvas unavailable');return}
 ctx.scale(scale,scale);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 const bg='#ffffff',line='#e7dfce',gold='#b18a31',ink='#26241f',muted='#7b766d';
 const images=new Map();
 const encodedArt=await loadShareArt();
 const imagePaths=new Set();
 for(const d of decks){for(const m of d.characters){const ch=get('character',m.id);if(ch?.img)imagePaths.add(ch.img);for(const id of m.wheels){const w=get('wheel',id);if(w?.img)imagePaths.add(w.img)}}const key=get('key',d.key);if(key?.img)imagePaths.add(key.img)}
 await Promise.all([...imagePaths].map(src=>new Promise(resolve=>{const im=new Image();im.onload=()=>{images.set(src,im);resolve()};im.onerror=resolve;im.src=encodedArt[src]||src})));
 function rect(x,y,w,h,stroke=line,fill=bg){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.strokeRect(x+.35,y+.35,w-.7,h-.7)}
 function txt(str,x,y,size=12,color=ink,bold=false,maxWidth){ctx.fillStyle=color;ctx.font=`${bold?'600':'400'} ${size}px system-ui, 'Malgun Gothic', sans-serif`;ctx.fillText(String(str||''),x,y,maxWidth)}
 function art(item,x,y,w,h){const im=item?.img&&images.get(item.img);if(!im)return;const sc=Math.min(w/im.width,h/im.height);ctx.drawImage(im,x+(w-im.width*sc)/2,y+(h-im.height*sc)/2,im.width*sc,im.height*sc)}
 function draw(withArt){
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  decks.forEach((d,di)=>{
   const x=margin+(di%colCount)*(colW+gap),y=margin+Math.floor(di/colCount)*(rowH+gap);
   rect(x,y,colW,rowH);
   ctx.fillStyle='#fff9ed';ctx.fillRect(x+.5,y+.5,colW-1,37);
   ctx.fillStyle=gold;ctx.fillRect(x,y,3,37);
   txt(d.name,x+11,y+24,14,ink,true,colW-150);
   
   d.characters.forEach((m,mi)=>{
    const yy=y+43+mi*39,ch=isSupport(m.id)?supportItem:get('character',m.id);
    rect(x+9,yy,35,35,'#eee8dd','#fafaf8');if(withArt&&ch)art(ch,x+10,yy+1,33,33);
    if(isSupport(m.id))txt('✦',x+18,yy+25,19,gold,true);
    txt(ch?itemLabel(ch):'—',x+50,yy+15,12,ink,true,176);
    txt(ch&&!isSupport(m.id)?`${realmLabel(ch.realm)} · ${uiLang==='EN'?'Exalt':'계령'} ${exalt(ch)}`:isSupport(m.id)?(uiLang==='EN'?'Support':'조력'):'',x+50,yy+30,9,muted,false,176);
    // Only wheel artwork is included — wheel titles and rarity labels are omitted.
    m.wheels.forEach((id,wi)=>{const wheel=get('wheel',id),xx=x+colW-66+wi*30;
     rect(xx,yy,24,35,'#eee8dd','#fafaf8');
     if(wheel&&withArt)art(wheel,xx+1,yy+1,22,33);
     else if(!wheel)txt('—',xx+8,yy+22,11,muted);
    });
   });
   const key=get('key',d.key);ctx.strokeStyle=line;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x+9,y+202);ctx.lineTo(x+colW-9,y+202);ctx.stroke();
   if(key&&withArt)art(key,x+10,y+207,15,25);
   txt(`${uiLang==='EN'?'Silver Key':'은열쇠'}: ${key?itemLabel(key):'—'}`,x+(key?.img?32:11),y+224,11,ink,true,colW-48);
  });
 }
 draw(true);
 let blob=await new Promise(resolve=>{try{c.toBlob(resolve,'image/png')}catch(e){resolve(null)}});
 if(!blob){c=document.createElement('canvas');c.width=Math.round(width*scale);c.height=Math.round(height*scale);ctx=c.getContext('2d');ctx.scale(scale,scale);draw(false);blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))}
 if(!blob){toast(uiLang==='EN'?'Image export failed.':'이미지를 생성하지 못했다.');return}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='morimens_dzone_decks.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 toast(uiLang==='EN'?'Deck overview exported.':'전체 덱 공유 이미지를 내보냈다.');
}
$('shareDecks').onclick=()=>exportDecksImage().catch(e=>{console.error(e);toast(uiLang==='EN'?'Export failed.':'이미지 내보내기에 실패했다.')});

$('clearDeck').onclick=()=>{const d=current();if(!confirm(uiLang==='EN'?`Clear all slots in ${d.name}? Your collection and other decks will remain unchanged.`:`${d.name}의 편성 슬롯을 모두 비우시겠습니까? 보유 현황과 다른 덱은 유지된다.`))return;d.characters=blank(d.id).characters;d.key=null;persist();render();toast(uiLang==='EN'?'Deck cleared.':'현재 덱의 편성을 비웠다.')};
$('rename').onclick=()=>{let x=prompt(uiLang==='EN'?'Deck name':'덱 이름',current().name);if(x?.trim()){current().name=x.trim().slice(0,36);persist();render();renderInventory()}};$('clone').onclick=()=>{let d=JSON.parse(JSON.stringify(current()));d.id=state.next++;d.name+=uiLang==='EN'?' Copy':' 복제';for(const m of d.characters){if(isSupport(m.id)){m.id=null;m.wheels=[null,null]}}state.decks.push(d);state.active=d.id;persist();render()};$('remove').onclick=()=>{if(state.decks.length<=5){toast(tr('기본 5개 덱은 삭제하지 않는다.'));return}state.decks=state.decks.filter(d=>d.id!==state.active);state.active=state.decks[0].id;persist();render()};$('reset').onclick=()=>{if(confirm(uiLang==='EN'?'Reset collection, Exalt levels, and all decks?':'보유 현황, 계령, 모든 덱 편성을 초기화하시겠습니까?')){state=initial();Object.keys(inventory).forEach(k=>delete inventory[k]);persist();render();renderInventory()}};


// SR includes limited/event Wheels. Do not infer gacha availability from rarity alone.
const bulkDialog=$('bulkDialog');
const bulkWheels=()=>MASTER.filter(x=>x.kind==='wheel'&&(x.rarity==='SR'||x.rarity==='R'));
let bulkSelected=new Set();
function renderBulk(){
 const items=bulkWheels();
 $('bulkList').innerHTML=items.map(x=>`<label class="bulk-item"><input type="checkbox" data-bulk-id="${esc(x.id)}" ${bulkSelected.has(x.id)?'checked':''}><span>${esc(itemLabel(x))}</span><em>${x.rarity}</em></label>`).join('');
 $('bulkCount').textContent=uiLang==='EN'?`${bulkSelected.size} selected`:`${bulkSelected.size}개 선택`;
 $('bulkList').querySelectorAll('[data-bulk-id]').forEach(b=>b.onchange=()=>{if(b.checked)bulkSelected.add(b.dataset.bulkId);else bulkSelected.delete(b.dataset.bulkId);renderBulk()});
}
$('bulkOpen').onclick=()=>{bulkSelected=new Set(bulkWheels().filter(x=>x.rarity==='R').map(x=>x.id));renderBulk();bulkDialog.showModal()};
$('bulkClose').onclick=$('bulkCancel').onclick=()=>bulkDialog.close();
$('bulkAllR').onclick=()=>{for(const x of bulkWheels().filter(x=>x.rarity==='R'))bulkSelected.add(x.id);renderBulk()};
$('bulkAllSR').onclick=()=>{for(const x of bulkWheels().filter(x=>x.rarity==='SR'))bulkSelected.add(x.id);renderBulk()};
$('bulkNone').onclick=()=>{bulkSelected.clear();renderBulk()};
$('bulkApply').onclick=()=>{const selected=bulkWheels().filter(x=>bulkSelected.has(x.id));if(!selected.length){toast(uiLang==='EN'?'No Wheels selected.':'선택한 명륜이 없다.');return}
 if(!confirm(uiLang==='EN'?`Set ${selected.length} selected SR/R Wheels to Owned and Exalt 15?`:`선택한 SR·R 명륜 ${selected.length}종을 보유·계령 15로 설정하시겠습니까?`))return;
 for(const x of selected)inventory[x.id]={owned:true,exalt:15};persist();render();renderInventory();bulkDialog.close();toast(uiLang==='EN'?`${selected.length} Wheels updated.`:`${selected.length}종을 계령 15로 등록했다.`)};

$('uiKr').onclick=()=>setUILanguage('KR');$('uiEn').onclick=()=>setUILanguage('EN');
refreshStaticLanguage();
render();
