(function(global){
 'use strict';
 const S=global.MorimensStore,C=global.MORIMENS_CATALOG,R=global.MorimensCovenantRules,T=global.MORIMENS_TERMINOLOGY||{};
 const $=id=>document.getElementById(id),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const roman=['I','II','III','IV','V','VI'];
 const state={id:S.base().covenants.presets[0]?.id||null,part:0,query:''};
 const presets=()=>S.base().covenants.presets;
 const current=()=>presets().find(p=>p.id===state.id);
 const set=id=>C.sets.find(x=>x.id===id);
 const setName=p=>T[p.setId]||set(p.setId)?.name||p.customSet||'세트 선택';
 const statName=id=>C.stats.find(s=>s.id===id)?.name||'—';
 const statUnit=id=>C.stats.find(s=>s.id===id)?.unit||'';
 const number=(id,value)=>value===null?'—':`${value}${statUnit(id)}`;
 const options=(selected,ids)=>'<option value="">—</option>'+ids.map(id=>`<option value="${id}" ${id===selected?'selected':''}>${escape(statName(id))}</option>`).join('');
 const levels=(selected,min,max,statId=null)=>'<option value="">—</option>'+Array.from({length:max-min+1},(_,i)=>i+min).map(n=>`<option value="${n}" ${n===selected?'selected':''}>${n}${statId?' · '+number(statId,R.subValue(statId,n)):''}</option>`).join('');
 const uid=()=>globalThis.crypto?.randomUUID?.()||'preset_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
 const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
 function totals(p){
  const main={},sub={},target={};
  function add(out,id,value){if(id&&value!==null)out[id]=Math.round(((out[id]||0)+value)*1000000)/1000000;}
  for(const part of p.parts){add(main,part.mainStat.statId,R.mainValue(part.mainStat.statId,part.upgradeLevel));for(const row of part.subStats){add(sub,row.statId,R.subValue(row.statId,row.rank));add(target,row.target.statId,R.subValue(row.target.statId,row.target.rank));}}
  return {main,sub,target};
 }
 function status(sub){
  if(!sub.target.statId||sub.target.rank===null)return '—';
  if(sub.statId!==sub.target.statId||sub.rank===null)return '교체';
  return sub.rank>=sub.target.rank?'달성':`+${sub.target.rank-sub.rank}단계`;
 }
 function init({save,openDialog}){
  function commit(){const p=current();if(p)p.updatedAt=new Date().toISOString();save();}
  function renderList(){
   const list=presets().filter(p=>!state.query||norm([p.name,setName(p),p.note].join(' ')).includes(norm(state.query)));
   $('presetList').innerHTML=list.map(p=>`<button class="preset-row ${p.id===state.id?'selected':''}" data-preset="${escape(p.id)}"><strong>${escape(p.name)}</strong><small>${escape(setName(p))}</small></button>`).join('')||'<p class="preset-empty">프리셋 없음</p>';
   document.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{state.id=b.dataset.preset;state.part=0;render()});
  }
  function render(){
   renderList();const p=current();
   if(!p){$('covenantEditor').innerHTML='<div class="covenant-empty"><button class="simple gold" id="emptyAdd">＋ 프리셋 만들기</button></div>';return void($('emptyAdd').onclick=openNew);}
   const chosen=set(p.setId);
   $('covenantEditor').innerHTML=`<div class="covenant-preset-head">${chosen?.img?`<img src="${escape(chosen.img)}" alt="">`:''}<div class="covenant-preset-title"><input id="presetName" value="${escape(p.name)}" maxlength="200" aria-label="프리셋 이름"><select id="presetSet" aria-label="세트"><option value="">세트 선택</option>${C.sets.map(v=>`<option value="${v.id}" ${v.id===p.setId?'selected':''}>${escape(T[v.id]||v.name)}</option>`).join('')}<option value="_custom" ${p.customSet?'selected':''}>직접 입력</option></select>${p.customSet?`<input id="presetCustomName" value="${escape(p.customSet)}" maxlength="200" aria-label="세트 이름">`:''}</div><button class="simple" id="duplicatePreset">복제</button><button class="link-button danger" id="deletePreset">삭제</button></div><nav class="covenant-part-tabs" aria-label="파츠 선택">${p.parts.map((part,i)=>`<button type="button" data-part-tab="${i}" class="${i===state.part?'active':''}" aria-pressed="${i===state.part}"><strong>${roman[i]}</strong><span data-part-main="${i}">${escape(statName(part.mainStat.statId))}</span></button>`).join('')}</nav><div id="covenantPartEditor"></div><details class="covenant-total"><summary>옵션 합계</summary><div id="covenantTotals"></div></details><details class="covenant-memo" ${p.note?'open':''}><summary>메모</summary><textarea id="presetNote" rows="3" maxlength="10000">${escape(p.note)}</textarea></details>`;
   $('presetName').oninput=ev=>{p.name=ev.target.value;commit();renderList()};
   $('presetNote').oninput=ev=>{p.note=ev.target.value;commit();renderList()};
   $('presetSet').onchange=()=>{
    const value=$('presetSet').value;if(value==='_custom'){const name=prompt('세트 이름',p.customSet||'');if(name?.trim()){p.setId='';p.customSet=name.trim().slice(0,200);commit();}render();return;}
    if(value){p.setId=value;p.customSet='';commit();}render();
   };
   if($('presetCustomName'))$('presetCustomName').onchange=ev=>{p.customSet=ev.target.value.trim().slice(0,200);commit();renderList()};
   $('duplicatePreset').onclick=()=>{const copy=JSON.parse(JSON.stringify(p));copy.id=uid();copy.name=(p.name+' 복제').slice(0,200);copy.createdAt=copy.updatedAt=new Date().toISOString();presets().push(copy);state.id=copy.id;commit();render()};
   $('deletePreset').onclick=()=>{if(!confirm('이 프리셋을 삭제합니까?'))return;S.base().covenants.presets=presets().filter(v=>v.id!==p.id);state.id=presets()[0]?.id||null;save();render()};
   document.querySelectorAll('[data-part-tab]').forEach(b=>b.onclick=()=>{state.part=Number(b.dataset.partTab);document.querySelectorAll('[data-part-tab]').forEach(t=>{t.classList.toggle('active',t===b);t.setAttribute('aria-pressed',String(t===b))});renderPart()});
   renderPart();
  }
  function renderPart(){
   const p=current(),part=p.parts[state.part];
   $('covenantPartEditor').innerHTML=`<div class="covenant-main-row"><span class="part-label">${roman[state.part]}</span><label>주 옵션<select id="mainStat">${options(part.mainStat.statId,C.slotPools[state.part])}</select></label><label>강화<select id="mainLevel">${levels(part.upgradeLevel,0,12)}</select></label><output id="mainValue">${number(part.mainStat.statId,R.mainValue(part.mainStat.statId,part.upgradeLevel))}</output></div><div class="covenant-sub-table"><div class="sub-table-heading"><span></span><strong>현재 부 옵션</strong><strong>목표</strong><span></span></div>${part.subStats.map((sub,i)=>`<div class="covenant-sub-row"><span class="sub-index">${i+1}</span><div class="option-pair"><select id="subStat${i}" aria-label="부 옵션 ${i+1}">${options(sub.statId,C.stats.map(s=>s.id))}</select><select id="subRank${i}" aria-label="부 옵션 ${i+1} 단계" ${!sub.statId?'disabled':''}>${levels(sub.rank,1,8,sub.statId||null)}</select></div><div class="option-pair"><select id="targetStat${i}" aria-label="부 옵션 ${i+1} 목표">${options(sub.target.statId,C.stats.map(s=>s.id))}</select><select id="targetRank${i}" aria-label="부 옵션 ${i+1} 목표 단계" ${!sub.target.statId?'disabled':''}>${levels(sub.target.rank,1,8,sub.target.statId||null)}</select></div><output id="subResult${i}" class="sub-result ${status(sub)==='달성'?'achieved':''}">${status(sub)}</output></div>`).join('')}</div>${part.note?`<details class="covenant-memo"><summary>파츠 메모</summary><textarea id="partNote" rows="2" maxlength="10000">${escape(part.note)}</textarea></details>`:''}`;
   $('mainStat').onchange=ev=>{part.mainStat.statId=ev.target.value;commit();refresh()};
   $('mainLevel').onchange=ev=>{part.upgradeLevel=ev.target.value===''?null:Number(ev.target.value);commit();refresh()};
   for(let i=0;i<3;i++){
    const sub=part.subStats[i];
    $(`subStat${i}`).onchange=ev=>{sub.statId=ev.target.value;sub.rank=sub.statId?(sub.rank??1):null;refreshRank(i,false);commit();refresh()};
    $(`subRank${i}`).onchange=ev=>{sub.rank=ev.target.value===''?null:Number(ev.target.value);commit();refresh()};
    $(`targetStat${i}`).onchange=ev=>{sub.target.statId=ev.target.value;sub.target.rank=sub.target.statId?(sub.target.rank??8):null;refreshRank(i,true);commit();refresh()};
    $(`targetRank${i}`).onchange=ev=>{sub.target.rank=ev.target.value===''?null:Number(ev.target.value);commit();refresh()};
   }
   if($('partNote'))$('partNote').oninput=ev=>{part.note=ev.target.value;commit()};
   refresh();
  }
  function refreshRank(i,target){const sub=current().parts[state.part].subStats[i],entry=target?sub.target:sub,select=$(target?`targetRank${i}`:`subRank${i}`);select.disabled=!entry.statId;select.innerHTML=levels(entry.rank,1,8,entry.statId||null);}
  function refresh(){
   const p=current(),part=p.parts[state.part];
   $('mainValue').textContent=number(part.mainStat.statId,R.mainValue(part.mainStat.statId,part.upgradeLevel));
   document.querySelector(`[data-part-main="${state.part}"]`).textContent=statName(part.mainStat.statId);
   part.subStats.forEach((sub,i)=>{$(`subResult${i}`).textContent=status(sub);$(`subResult${i}`).classList.toggle('achieved',status(sub)==='달성')});
   const sum=totals(p);
   $('covenantTotals').innerHTML=`<table><thead><tr><th></th><th>주 옵션</th><th>부 옵션</th><th>부 옵션 목표</th></tr></thead><tbody>${C.stats.map(st=>`<tr><th>${escape(st.name)}</th><td>${number(st.id,sum.main[st.id]||0)}</td><td>${number(st.id,sum.sub[st.id]||0)}</td><td>${number(st.id,sum.target[st.id]||0)}</td></tr>`).join('')}</tbody></table>`;
  }
  function openNew(){
   $('newPresetSet').value='';$('newPresetName').value='';$('newPresetCustom').value='';$('newPresetCustom').required=false;$('newPresetCustomField').hidden=true;$('newPresetPreview').innerHTML='';openDialog($('newPresetDialog'));
  }
  $('newPreset').onclick=openNew;$('cancelNewPreset').onclick=()=>$('newPresetDialog').close();
  $('presetSearch').oninput=ev=>{state.query=ev.target.value;renderList()};
  $('newPresetSet').onchange=()=>{const selected=set($('newPresetSet').value);$('newPresetCustomField').hidden=$('newPresetSet').value!=='_custom';$('newPresetCustom').required=$('newPresetSet').value==='_custom';$('newPresetPreview').innerHTML=selected?.img?`<img class="new-covenant-icon" src="${escape(selected.img)}" alt="">`:''};
  $('newPresetForm').onsubmit=ev=>{
   ev.preventDefault();const value=$('newPresetSet').value,chosen=set(value),custom=$('newPresetCustom').value.trim();if(!chosen&&!(value==='_custom'&&custom))return;
   const p={id:uid(),name:$('newPresetName').value.trim()||(chosen?(T[chosen.id]||chosen.name):custom),setId:chosen?.id||'',customSet:chosen?'':custom,note:'',parts:Array.from({length:6},(_,i)=>R.blankPart(i+1)),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
   presets().push(p);state.id=p.id;state.part=0;state.query='';$('presetSearch').value='';commit();$('newPresetDialog').close();render();
  };
  return {render};
 }
 global.MorimensCovenants={init,totals,status};
})(typeof window!=='undefined'?window:globalThis);
