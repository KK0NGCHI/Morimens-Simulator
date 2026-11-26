(function(){
 'use strict';
 const S=window.MorimensStore,C=window.MORIMENS_CATALOG,T=window.MORIMENS_TERMINOLOGY||{};
 const $x=id=>document.getElementById(id),e=esc;
 const uid=()=>globalThis.crypto?.randomUUID?.()||'id_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
 const roman=['I','II','III','IV','V','VI'];
 const norm=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const stat=id=>C.stats.find(s=>s.id===id);
 const statName=id=>stat(id)?.name||id||'미입력';
 const statValue=s=>s?.value===null||s?.value===undefined?'미입력':`${s.value}${stat(s.statId)?.unit||''}`;
 const label=x=>T[x.id]||x.name;
 const cvs=()=>S.base().covenants;
 const setById=id=>C.sets.find(s=>s.id===id);
 const all=()=>[...MASTER,...C.sets];
 const record=id=>all().find(x=>x.id===id);
 const ui={page:'deck',codexKind:'character',codexQuery:'',codexFilter:'all',codexRole:'all',codexOwned:false,detailId:null};
 let savedTimer;
 function save(){try{S.save();$x('saveStatus').textContent='자동 저장됨';clearTimeout(savedTimer);savedTimer=setTimeout(()=>{$x('saveStatus').textContent=''},1800);}catch(err){$x('saveStatus').textContent='저장 실패';toast(err.message)}}
 function download(name,text,type='application/json'){saveRoster(name,text,type)}
 // Shell is inserted around the existing, compatible D-Zone screens.
 const nav=document.querySelector('.page-tabs');
 $x('tabInventory').insertAdjacentHTML('afterend','<button class="page-tab" id="tabCovenants" role="tab" aria-controls="covenantView" aria-selected="false">비밀계약</button><button class="page-tab" id="tabCodex" role="tab" aria-controls="codexView" aria-selected="false">도감</button>');
 nav.insertAdjacentHTML('afterend',`<div class="global-tools"><div><span id="saveStatus" role="status"></span><button class="simple" id="backupAll">전체 백업</button><button class="simple" id="restoreAll">백업 복원</button><input id="restoreFile" type="file" accept=".json,application/json" hidden></div></div><div class="notice" id="storageNotice" hidden></div>`);
 document.querySelector('.workspace').insertAdjacentHTML('beforeend',`
  <section id="covenantView" role="tabpanel" aria-labelledby="tabCovenants" hidden>
   <header class="page-heading"><h1>비밀계약</h1><button class="simple gold" id="newPreset">＋ 프리셋</button></header>
   <div class="covenant-workspace"><aside class="preset-sidebar"><input class="search" id="presetSearch" type="search" placeholder="프리셋 검색" aria-label="프리셋 검색"><div id="presetList"></div></aside><div id="covenantEditor"></div></div>
  </section>
  <section id="codexView" role="tabpanel" aria-labelledby="tabCodex" hidden>
   <header class="page-heading"><h1>도감</h1></header>
   <div class="codex-toolbar"><div class="segmented" id="codexKinds"><button data-codex-kind="character" class="active">각성체 <span>62</span></button><button data-codex-kind="wheel">명륜 <span>147</span></button><button data-codex-kind="covenant">비밀계약 <span>21</span></button><button data-codex-kind="key">은열쇠 <span>56</span></button></div><input class="search" id="codexSearch" type="search" placeholder="이름 · 효과 검색" aria-label="도감 검색"><select id="codexFilter" aria-label="도감 필터"></select><select id="codexRole" aria-label="역할 필터"><option value="all">역할 전체</option><option value="ASSAULT">공격형</option><option value="WARDEN">방어형</option><option value="CHORUS">보조형</option></select><label class="check-label"><input type="checkbox" id="codexOwned">보유</label></div>
   <div class="result-bar"><span id="codexCount"></span></div><div class="codex-grid" id="codexGrid"></div>
  </section>
  <dialog id="newPresetDialog" class="piece-dialog"><form id="newPresetForm"><header class="detail-toolbar"><h2>프리셋 만들기</h2><button class="simple" type="button" id="cancelNewPreset">취소 ×</button></header><div class="new-preset-fields"><label class="field">세트<select id="newPresetSet" required><option value="">세트 선택</option>${C.sets.map(v=>`<option value="${e(v.id)}">${e(label(v))}</option>`).join('')}<option value="_custom">직접 입력</option></select></label><label class="field" id="newPresetCustomField" hidden>세트 이름<input id="newPresetCustom" maxlength="200"></label><label class="field">프리셋 이름<input id="newPresetName" maxlength="200" placeholder="세트 이름을 기본으로 사용"></label><div id="newPresetPreview"></div></div><footer class="dialog-footer"><button class="simple gold" type="submit">만들기</button></footer></form></dialog>
  <dialog id="detailDialog" class="detail-dialog"><div class="detail-toolbar"><span>도감 상세</span><button class="simple" id="closeDetail">닫기 ×</button></div><div id="detailBody"></div></dialog>

  <dialog id="restoreDialog" class="piece-dialog"><header class="detail-toolbar"><h2>백업 복원</h2><button class="simple" id="cancelRestore">취소 ×</button></header><div id="restoreSummary"></div><p class="notice">현재 기록 전체를 교체한다. 교체 전 기록을 먼저 백업할 수 있다.</p><footer class="dialog-footer"><button class="simple" id="beforeRestoreBackup">현재 기록 백업</button><button class="simple gold" id="confirmRestore">전체 교체</button></footer></dialog>
 `);
 let scrollLock=null;
 function syncDialogScroll(){
  const open=[...document.querySelectorAll('dialog')].some(d=>d.open);
  if(open&&!scrollLock){const body=document.body;scrollLock={y:window.scrollY||0,position:body.style.position,top:body.style.top,width:body.style.width};document.documentElement.classList.add('modal-open');body.style.position='fixed';body.style.top=`-${scrollLock.y}px`;body.style.width='100%';}
  else if(!open&&scrollLock){const previous=scrollLock;scrollLock=null;const body=document.body;body.style.position=previous.position;body.style.top=previous.top;body.style.width=previous.width;document.documentElement.classList.remove('modal-open');window.scrollTo?.(0,previous.y);}
 }
 function openDialog(dialog){dialog.showModal();syncDialogScroll();}
 document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',syncDialogScroll));
 if(typeof MutationObserver!=='undefined'){const observer=new MutationObserver(syncDialogScroll);document.querySelectorAll('dialog').forEach(d=>observer.observe(d,{attributes:true,attributeFilter:['open']}));}
 if(S.warning){$x('storageNotice').hidden=false;$x('storageNotice').textContent=S.warning;}
 function page(name,updateHash=true){
  ui.page=name;openPanel(false);hideTooltip();
  const screens={deck:'deckView',inventory:'inventoryView',covenants:'covenantView',codex:'codexView'};
  for(const [k,v]of Object.entries(screens))$x(v).hidden=k!==name;
  document.querySelector('.app').classList.toggle('inventory-mode',name!=='deck');
  for(const [k,id]of Object.entries({deck:'tabDzone',inventory:'tabInventory',covenants:'tabCovenants',codex:'tabCodex'})){
   $x(id).classList.toggle('active',k===name);$x(id).setAttribute('aria-selected',String(k===name));
  }
  if(name==='deck')render();if(name==='inventory')renderInventory();if(name==='covenants')covenantUI.render();if(name==='codex')renderCodex();
  if(updateHash&&location.hash!=='#'+name)location.hash=name;
 }
 for(const [id,name]of Object.entries({tabDzone:'deck',tabInventory:'inventory',tabCovenants:'covenants',tabCodex:'codex'}))$x(id).onclick=()=>page(name);
 nav.addEventListener('keydown',ev=>{const tabs=[...nav.querySelectorAll('[role=tab]')];const i=tabs.indexOf(document.activeElement);if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;ev.preventDefault();const n=ev.key==='Home'?0:ev.key==='End'?tabs.length-1:(i+(ev.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[n].focus();tabs[n].click()});
 const resetTools=$x('deckView').querySelector('.tools');const deckToolbar=document.createElement('div');deckToolbar.className='deck-toolbar';$x('deckTabs').before(deckToolbar);deckToolbar.append($x('deckTabs'),resetTools);
 const covenantUI=window.MorimensCovenants.init({save,openDialog});
 function renderCodex(){
  const filters=ui.codexKind==='character'?Object.entries(REALM_LABELS):ui.codexKind==='wheel'?['SSR','SR','R','N'].map(x=>[x,x]):ui.codexKind==='key'?[]:C.stats.map(s=>[s.id,s.name]);
  $x('codexFilter').innerHTML='<option value="all">전체</option>'+filters.map(([v,n])=>`<option value="${v}" ${ui.codexFilter===v?'selected':''}>${e(n)}</option>`).join('');
  $x('codexGrid').classList.toggle('wheel-grid',['wheel','key'].includes(ui.codexKind));$x('codexFilter').hidden=ui.codexKind==='key';
  $x('codexOwned').disabled=ui.codexKind==='covenant';$x('codexRole').hidden=ui.codexKind!=='character';
  document.querySelectorAll('[data-codex-kind]').forEach(b=>{b.classList.toggle('active',b.dataset.codexKind===ui.codexKind);b.querySelector('span').textContent=all().filter(x=>x.kind===b.dataset.codexKind).length});
  const rows=all().filter(x=>x.kind===ui.codexKind&&(x.kind!=='character'||ui.codexRole==='all'||C.details[x.id]?.role===ui.codexRole)&&(ui.codexFilter==='all'||(x.kind==='character'?x.realm:x.kind==='wheel'?x.rarity:x.statId)===ui.codexFilter)&&(!ui.codexOwned||x.kind==='covenant'||owned(x))&&(!ui.codexQuery||norm([label(x),EN_NAMES[x.id],x.mainStatType,x.six,JSON.stringify(C.details[x.id]||{})+' '+window.MorimensKR.searchText(C.details[x.id])+' '+window.MorimensKR.searchNames(C.details[x.id])+' '+JSON.stringify(C.keyDetails?.[x.id]||{})+' '+JSON.stringify(x.sourceRecord||{})+' '+window.MorimensKR.searchText(x.sourceRecord)].join(' ')).includes(norm(ui.codexQuery))));
  if(ui.codexKind==='wheel')rows.sort(window.MORIMENS_COMPARE_WHEELS);
  $x('codexCount').textContent=`${rows.length}개 항목`;
  $x('codexGrid').innerHTML=rows.map(x=>`<button class="codex-card ${x.kind}" data-detail="${e(x.id)}"><span class="codex-art">${x.img?`<img loading="lazy" decoding="async" src="${e(x.img)}" alt="">`:`<span class="codex-monogram">${x.kind==='covenant'?'Ⅵ':'M'}</span>`}</span><span class="codex-copy"><small>${x.kind==='character'?e(REALM_LABELS[x.realm]):x.kind==='wheel'?e(x.rarity):x.kind==='key'?'은열쇠':'비밀계약'}</small><strong>${e(label(x))}</strong><span>${e(x.kind==='wheel'?x.mainStatType:x.kind==='covenant'?statName(x.statId):EN_NAMES[x.id]||'')}</span></span></button>`).join('')||'<div class="empty-state">검색 결과 없음</div>';
 }
 document.querySelectorAll('[data-codex-kind]').forEach(b=>b.onclick=()=>{ui.codexKind=b.dataset.codexKind;ui.codexFilter='all';renderCodex()});
 $x('codexSearch').oninput=ev=>{ui.codexQuery=ev.target.value;renderCodex()};
 $x('codexRole').onchange=ev=>{ui.codexRole=ev.target.value;renderCodex()};
 $x('codexFilter').onchange=ev=>{ui.codexFilter=ev.target.value;renderCodex()};
 $x('codexOwned').onchange=ev=>{ui.codexOwned=ev.target.checked;renderCodex()};
 const block=(title,text)=>text?`<section class="detail-section"><h3>${e(title)}</h3><div class="effect-copy">${window.MORIMENS_FORMAT_DESCRIPTION(text)}</div></section>`:'';
 function showDetail(id,hash=true){
  const x=record(id);if(!x)return;hideTooltip();ui.detailId=id;const d=C.details[id]||{};
  let html=`<header class="detail-hero ${x.kind}">${x.img?`<img src="${e(x.img)}" alt="">`:'<span class="detail-symbol">Ⅵ</span>'}<div><p class="eyebrow">${x.kind==='character'?'각성체':x.kind==='wheel'?'명륜':x.kind==='key'?'은열쇠':'비밀계약'}</p><h2>${e(label(x))}</h2><p>${e(EN_NAMES[id]||'')}</p></div></header>`;
  if(C.details[id]&&x.kind!=='covenant'){
   html+=window.MorimensReference.detail(x);
  }else if(x.kind==='character'){
   html+=`<div class="detail-facts"><span>계역 <b>${e(REALM_LABELS[x.realm])}</b></span><span>역할 <b>${e(window.MorimensKR.term(d.role||'—'))}</b></span><span>보유 계령 <b>${owned(x)?exalt(x):'미보유'}</b></span></div>`;
   html+=block('계령',d.enlighten)+block('특성',d.talents)+block('스킬',d.skills)+block('광기 폭발',d.madness)+block('초월 폭발',d.transcendence)+block('최종 법칙',d.finalLaw);
  }else if(x.kind==='wheel'){
   html+=`<div class="detail-facts"><span>등급 <b>${e(x.rarity)}</b></span><span>주 옵션 <b>${e(x.mainStatType)}</b></span><span>보유 계령 <b>${owned(x)?exalt(x):'미보유'}</b></span></div>`;
   html+=block('주 옵션 성장',d.growth)+block('성능 · 단계별 효과',d.effect);
  }else if(x.kind==='key'){
   html+=block('효과',C.keyDetails?.[x.id]?.description||'');
  }else{
   html+=window.MorimensReference.covenant(x)||block('3세트',`${statName(x.statId)} +${x.threeValue}${stat(x.statId)?.unit||''}`)+block('6세트',x.six);
   html+='<section class="detail-section"><h3>파츠별 주 옵션</h3><table class="pool-table"><tbody>'+C.slotPools.map((pool,i)=>`<tr><th>${roman[i]}</th><td>${pool.map(statName).map(e).join(' · ')}</td></tr>`).join('')+'</tbody></table></section>';
  }
  html+=`<section class="detail-section"><h3>개인 메모</h3><textarea id="detailNote" rows="4" maxlength="10000" placeholder="이 항목에 관한 메모">${e(S.base().notes[id]||'')}</textarea></section>`;

  $x('detailBody').innerHTML=html;window.MorimensReference.bind($x('detailBody'),x);$x('detailNote').oninput=ev=>{S.base().notes[id]=ev.target.value;save()};
  if(!$x('detailDialog').open)openDialog($x('detailDialog'));$x('detailDialog').scrollTop=0;
  if(hash)location.hash=`codex/${x.kind}/${id}`;
 }
 document.addEventListener('click',ev=>{const b=ev.target.closest('[data-detail]');if(b)showDetail(b.dataset.detail)});
 $x('closeDetail').onclick=()=>$x('detailDialog').close();
 $x('detailDialog').addEventListener('close',()=>{ui.detailId=null;if(location.hash.startsWith('#codex/'))location.hash=ui.page});
 function backup(){download(`morimens_backup_${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(S.snapshot(),null,2));}
 $x('backupAll').onclick=backup;$x('beforeRestoreBackup').onclick=backup;
 $x('restoreAll').onclick=()=>{$x('restoreFile').value='';$x('restoreFile').click()};
 let pendingRestore=null;
 $x('restoreFile').onchange=async ev=>{
  const f=ev.target.files[0];if(!f)return;
  try{if(f.size>10*1024*1024)throw new Error('백업 파일은 10MB 이하여야 한다.');const raw=JSON.parse(await f.text());if(raw.schemaVersion!==undefined&&![2,3].includes(raw.schemaVersion))throw new Error('지원하지 않는 백업 버전이다.');pendingRestore=[2,3].includes(raw.schemaVersion)?S.validate(raw):S.migrate(raw);if(![2,3].includes(raw.schemaVersion)&&(!raw.decks||!raw.inventory))throw new Error('Morimens 백업 파일이 아니다.');
   $x('restoreSummary').textContent=`덱 ${pendingRestore.decks.length}개 · 보유 기록 ${Object.keys(pendingRestore.inventory).length}개 · 프리셋 ${pendingRestore.covenants.presets.length}개`;openDialog($x('restoreDialog'));
  }catch(err){pendingRestore=null;toast('복원 불가: '+err.message)}
 };
 $x('cancelRestore').onclick=()=>{pendingRestore=null;$x('restoreDialog').close()};
 $x('confirmRestore').onclick=()=>{if(!pendingRestore)return;try{S.restore(pendingRestore);location.reload()}catch(err){toast('복원 실패: '+err.message)}};
 // Detail buttons remain in the deck view.
 const oldCards=renderCards;renderCards=function(){oldCards();document.querySelectorAll('.member').forEach((node,i)=>{const id=current().characters[i]?.id;if(id&&!isSupport(id))node.querySelector('.member-copy').insertAdjacentHTML('beforeend',`<button class="info-link" data-detail="${e(id)}">도감 ↗</button>`)});document.querySelectorAll('.wheel-slot[data-tooltip-item]').forEach(node=>{const id=node.dataset.tooltipItem;if(id)node.insertAdjacentHTML('afterend',`<button class="wheel-info" data-detail="${e(id)}" aria-label="${e(itemLabel(get('wheel',id)))} 도감">i</button>`)});};
 function route(){const parts=location.hash.slice(1).split('/');if(parts[0]==='codex'&&parts[2]&&record(parts[2])){if($x('detailDialog').open&&ui.detailId===parts[2])return;if(ui.page==='deck')page('codex',false);showDetail(parts[2],false);return}if($x('detailDialog').open)$x('detailDialog').close();page(['deck','inventory','covenants','codex'].includes(parts[0])?parts[0]:'deck',false);}
 function refreshInventoryNames(){
  if($x('inventoryView').hidden)return;
  const focused=document.activeElement;
  if(focused?.matches('[data-manage-exalt]')){
   for(const card of $x('inventoryGrid').querySelectorAll('.inventory-card')){
    const item=get(inventoryUI.kind,card.dataset.item),name=itemLabel(item);
    card.querySelector('.inventory-title').textContent=name;
    card.querySelector('.inventory-art img')?.setAttribute('alt',name);
    for(const field of card.querySelectorAll('[data-inv-toggle],[data-manage-own],[data-manage-exalt]')){
     field.setAttribute('aria-label',name+' · '+tr(field.hasAttribute('data-manage-exalt')?'계령':'보유'));
    }
   }
  }else renderInventory();
 }
 window.addEventListener('morimens:names-changed',()=>{
  hideTooltip();
  renderList();renderCards();refreshInventoryNames();
  if($x('bulkDialog').open)renderBulk();
  if(ui.page==='codex')renderCodex();
  for(const option of document.querySelectorAll('#presetSet option,#newPresetSet option')){
   const chosen=setById(option.value);
   if(chosen)option.textContent=label(chosen);
  }
  for(const button of document.querySelectorAll('#presetList [data-preset]')){
   const chosen=setById(cvs().presets.find(p=>p.id===button.dataset.preset)?.setId);
   if(chosen)button.querySelector('small').textContent=label(chosen);
  }
  if(!$x('detailDialog').open)return;
  const detail=record(ui.detailId);
  if(detail)$x('detailBody').querySelector('.detail-hero h2').textContent=label(detail);
  for(const heading of $x('detailBody').querySelectorAll('[data-reference-name]')){
   const row=window.MORIMENS_SOURCE_RECORDS[heading.dataset.referenceName];
   if(!row)continue;
   heading.textContent=window.MorimensKR.text(row,'name');
   heading.closest('.reference-card')?.querySelector('[data-reference-level]')?.setAttribute('aria-label',heading.textContent+' 단계');
  }
 });
 window.addEventListener('hashchange',route);

 route();
})();
