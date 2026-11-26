(function(){
 const C=window.MORIMENS_CATALOG,R=window.MORIMENS_SOURCE_RECORDS,I=window.MORIMENS_SOURCE_INDEX;
 const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const formatted=text=>window.MORIMENS_FORMAT_DESCRIPTION(text);
 const wheelLevels=new Map();
 const referenceLevels=new Map();
 const isPotential=row=>row.family==='gnostic_potential';
 function potentialDefault(row){
  const actor=I.awakeners.find(actor=>actor.id===row.ownerAwakenerId);
  return actor?.availabilityType?.startsWith('LIMITED_')?5:0;
 }
 const clampLevel=value=>Math.max(0,Math.min(15,Math.trunc(Number(value)||0)));
 const wheelRank=level=>Math.min(3,clampLevel(level))+1;
 const getWheelLevel=id=>wheelLevels.get(id)??0;
 const wheelOptions=level=>Array.from({length:16},(_,i)=>`<option value="${i}" ${i===level?'selected':''}>${i}</option>`).join('');
 function resolve(row,level=isPotential(row)?potentialDefault(row):1,parent){
  if(isPotential(row))level=Math.max(0,Math.min(5,Math.trunc(Number(level)||0)));
  const args=window.MorimensReferenceContext.args(row,parent);
  const sourceEnglish=window.MorimensKR.usesEnglish(row,'descriptionTemplate');
  let text=String(window.MorimensKR.text(row,'descriptionTemplate')||'');
  text=text.replace(/\[([^\[\]]+)\]/g,(full,key,offset,whole)=>{
   const arg=args[key.split(':').pop()];if(!arg)return full;
   let v=isPotential(row)&&level===0?0:arg.kind==='scaling'?arg.values[Math.max(0,Math.min(arg.values.length-1,level-1))]:arg.kind==='linear'?Number(arg.base)+(level-1)*Number(arg.gainPerLevel):arg.value;
   if(v===undefined)return full;
   let suffix=arg.suffix||'';if(whole[offset+full.length]==='%'&&suffix==='%')suffix='';
   return String(v)+suffix+(arg.stat&&whole[offset+full.length]!=='%'?' '+window.MorimensKR.term(arg.stat,sourceEnglish):'');
  });
  text=text.replace(/\{plural:([^|]+)\|([^|]+)\|([^}]+)\}/g,(_,n,a,b)=>Number(n)===1?a:b);
  text=text.replace(/<Italic:([^<>]+)>/g,'$1');
  return text.replace(/\{([^{}]+)\}/g,(full,token,offset,whole)=>window.MorimensKR.insideArgument(whole,offset)?token.replace(/^derived:/,''):window.MorimensKR.control(row,token,whole.slice(offset+full.length),sourceEnglish));
 }
 function levels(row,parent){return Math.max(1,window.MorimensReferenceContext.maxLevel(row,parent)||0,...Object.values(window.MorimensReferenceContext.args(row,parent)).map(a=>a?.kind==='scaling'?a.values.length:1))}
 function card(row){
  const max=isPotential(row)?5:levels(row),key=row.id,min=isPotential(row)?0:1;
  const selected=referenceLevels.get(key)??(isPotential(row)?potentialDefault(row):1);
  return `<article class="reference-card"><header><div><h4 data-reference-name="${safe(key)}">${safe(window.MorimensKR.text(row,'name'))}</h4></div><small class="reference-meta">${safe(window.MorimensKR.term(row.slot||row.family||''))}${row.cost!==undefined?' · 소모 '+safe(row.cost):''}</small>${max>1?`<label class="reference-level">Lv.<select data-reference-level="${safe(key)}" aria-label="${safe(window.MorimensKR.text(row,'name'))} 단계">${Array.from({length:max-min+1},(_,i)=>`<option value="${i+min}" ${i+min===selected?'selected':''}>${i+min}</option>`).join('')}</select></label>`:''}</header><div class="effect-copy" data-reference-text="${safe(key)}">${formatted(resolve(row,selected))}</div></article>`;
 }
 function section(title,rows){return rows.length?`<section class="detail-section"><h3>${safe(title)}</h3>${rows.map(card).join('')}</section>`:''}
 function wheelGrowth(source,level){
  const series=I.math.series.find(s=>s.seriesKey===source.rarity+':'+source.mainstatKey);if(!series)return '—';
  const value=parseFloat(series.baseValue)+Math.max(0,level-I.math.growthStartLevel+1)*parseFloat(series.perLevel);
  return String(Math.round(value*10000)/10000)+(series.baseValue.endsWith('%')?'%':'');
 }
 function detail(x){
  const d=C.details[x.id],source=d?.source;
  if(!d||!source)return '';
  let html='';const wheelLevel=wheelLevels.get(x.id)??(owned(x)?exalt(x):0);
  if(x.kind==='character'){
   const rows=d.skills,enh=d.enlightens;
   html+=`<div class="detail-facts"><span>계역 <b>${safe(REALM_LABELS[x.realm])}</b></span><span>역할 <b>${safe(window.MorimensKR.term(d.role))}</b></span><span>보유 계령 <b>${owned(x)?exalt(x):'미보유'}</b></span></div>`;
   html+=section('계령 · E1 / E2 / E3',enh.filter(v=>/^E[123]$/.test(v.slot)).sort((a,b)=>a.slot.localeCompare(b.slot)));
   html+=section('특성',d.talents);
   html+=section('스킬',rows.filter(v=>!['Exalt','OverExalt'].includes(v.slot)).sort((a,b)=>['Strike','Defense','Skill1','Skill2','Rouse'].indexOf(a.slot)-['Strike','Defense','Skill1','Skill2','Rouse'].indexOf(b.slot)));
   html+=section('광기 폭발',rows.filter(v=>v.slot==='Exalt'));
   html+=section('초월 폭발',rows.filter(v=>v.slot==='OverExalt'));
   html+=section('최종 법칙',enh.filter(v=>v.slot==='AbsoluteAxiom'));
  }else if(x.kind==='wheel'){
   html+=`<div class="detail-facts"><span>등급 <b>${safe(x.rarity)}</b></span><span>보유 계령 <b>${owned(x)?exalt(x):'미보유'}</b></span></div><section class="wheel-setting"><div class="wheel-setting-control"><label for="wheelGrowthLevel">계령</label><select id="wheelGrowthLevel">${wheelOptions(wheelLevel)}</select></div><div class="wheel-setting-value"><span>${safe(x.mainStatType)}</span><strong id="wheelGrowthValue">${safe(wheelGrowth(source,wheelLevel))}</strong></div></section><section class="detail-section wheel-effect"><h3>성능</h3><div class="effect-copy" id="wheelEffectText">${formatted(resolve(source,wheelRank(wheelLevel)))}</div></section>`;
   if(source.acquisitionSource)html+=`<section class="detail-section"><h3>획득</h3><p>${safe(window.MorimensKR.text(source,'acquisitionSource'))}</p></section>`;
  }
  return html;
 }
 function covenant(set){return set.sourceRecord?set.sourceRecord.setEffects.map(s=>`<section class="detail-section"><h3>${s.set}세트</h3><div class="effect-copy">${formatted(resolve(s))}</div></section>`).join(''):''}
 function bind(container,x){
  container.querySelectorAll('[data-reference-level]').forEach(select=>select.onchange=()=>{
   const row=R[select.dataset.referenceLevel];if(!row)return;
   referenceLevels.set(row.id,Number(select.value));
   container.querySelectorAll('[data-reference-text]').forEach(p=>{if(p.dataset.referenceText===row.id)p.innerHTML=formatted(resolve(row,Number(select.value)))});
  });
  const level=container.querySelector('#wheelGrowthLevel');if(level)level.onchange=()=>{const selected=clampLevel(level.value);wheelLevels.set(x.id,selected);container.querySelector('#wheelGrowthValue').textContent=wheelGrowth(C.details[x.id].source,selected);container.querySelector('#wheelEffectText').innerHTML=formatted(resolve(C.details[x.id].source,wheelRank(selected)))};
 }
 window.MorimensReference={resolve,levels,detail,covenant,bind,wheelGrowth,wheelRank,getWheelLevel};
})();
