import React from 'react';
import type {EffectNode,PlannerV4,Preset} from '../../lib/planner/domain/types.ts';
import {describeGrowth} from '../../lib/planner/domain/growth.ts';
import {orderCharacters} from '../../lib/planner/domain/character-order.ts';
import {wheelEffectRank} from '../../lib/planner/domain/wheel.ts';
import {calculateSim,SIM_STATS} from '../../lib/planner/domain/simulator/calculate.ts';
import type {SimInput,SimStatId} from '../../lib/planner/domain/simulator/calculate.ts';
import {blankSession,ownedInput,ownedSelectionWarnings,parseSession,virtualInput} from '../../lib/planner/domain/simulator/session.ts';
import type {Session,SimMode} from '../../lib/planner/domain/simulator/session.ts';
import {actorEffects,characterMeta,REALMS,ROMAN,SKILL_ORDER,STAT_NAMES,newPreset,wheelOption} from '../preview/model.ts';
import type {PreviewModel} from '../preview/model.ts';
import {EffectDescription,PageHeading,Thumb,StepSlider} from '../preview/shared.tsx';
import {MainOptionChips,SubOptionPicker} from '../preview/OptionChips.tsx';
import {DIRECT_PASSIVES,PASSIVE_MODIFIERS,REALM_PASSIVES,activeEffect} from '../../lib/planner/domain/simulator/passive-rules.ts';
import {CONDITIONAL_SIX_PIECE_SETS,covenantSetSource} from '../../lib/planner/domain/simulator/set-rules.ts';

const labels:Record<SimStatId,string>={CON:'체력',ATK:'공격력',DEF:'방어력',...STAT_NAMES};
const number=(x:number|null)=>x===null?'—':String(Number(x.toFixed(4)));
const sourceLabels:Record<string,string>={
 '원본 Lv.1 기준값':'기본',
 '무보정 기초 성장':'기본',
 '레벨 성장분':'레벨 성장',
 '계령 4~15 성장분':'계령 성장',
 '기초 능력치 잠재력':'기초 능력치 잠재력',
 '영혼 단련':'영혼 단련',
 '결속 증가분':'결속',
 '명륜 1 주 옵션':'명륜 1 주 옵션',
 '명륜 2 주 옵션':'명륜 2 주 옵션',
 '비밀계약 주 옵션':'비밀계약 주 옵션',
 '비밀계약 부 옵션':'비밀계약 부 옵션',
 '비밀계약 3세트':'비밀계약 3세트',
 '비밀계약 6세트':'비밀계약 6세트',
};
const BASE_CONTRIB_SOURCES=new Set(['원본 Lv.1 기준값','무보정 기초 성장']);
// Keep 6 rows / 11 entries structure; group visually by primary stats (CON/ATK/DEF) vs 8 substats
const statRows:SimStatId[][]=[
 ['CON','ATK'],
 ['DEF'],
 ['crit','critDmg'],
 ['amp','mastery'],
 ['aliemus','keyflare'],
 ['sigil','resist'],
];

function readSession(key:string):{session:Session;raw:string|null;error:string}{
 let raw:null|string=null;
 try{
  raw=localStorage.getItem(key);
  if(!raw)return {session:blankSession(),raw,error:''};
  return {session:parseSession(raw),raw,error:''};
 }catch{
  return {session:blankSession(),raw,error:'저장된 시뮬레이션 데이터를 불러오지 못했습니다. 기존 원문은 그대로 보존됩니다.'};
 }
}
function exportSession(raw:string){
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='morimens-simulation.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

type Props={model:PreviewModel;data:PlannerV4;mode:SimMode;actorId?:string;onNavigate:(mode:SimMode,id?:string)=>void;onEditOwned?:(id:string)=>void;onOpenCovenant?:(presetId?:string)=>void;operational:boolean};
export class SimulatorPage extends React.Component<Props,{session:Session;error:string;notice:string;query:string;realm:string;partTab:number;wheelPicker:number|null;wheelQuery:string;wheelFilter:string}>{
 private key=this.props.operational?'morimens.sim.v1':'morimens.preview.sim.v1';
 private initial=readSession(this.key);
 private base=this.initial.raw;
 private blocked=!!this.initial.error;
 state={session:this.initial.session,error:this.initial.error,notice:'',query:'',realm:'all',partTab:0,wheelPicker:null as number|null,wheelQuery:'',wheelFilter:''};

 private update=(next:Session)=>{
  this.setState({session:next,notice:''});
  try{
   if(this.blocked||localStorage.getItem(this.key)!==this.base)throw Error('다른 탭에서 시뮬레이션 기록이 변경되었거나 손상된 기록과 충돌했습니다. 현재 세팅을 내보낸 뒤 새로고침해 주세요.');
   const raw=JSON.stringify(next);
   localStorage.setItem(this.key,raw);
   this.base=raw;
   this.setState({error:''});
  }catch(e){
   this.blocked=true;
   this.setState({error:e instanceof Error?e.message:String(e)});
  }
 };

 private sync=()=>{
  const {model,data,mode,actorId}=this.props,{session}=this.state;
  const {catalog}=model;
  const actors=orderCharacters(Object.values(catalog.items).filter(i=>i.kind==='character'&&(mode==='virtual'||data.inventory[i.id]?.owned)),catalog);
  const prior=mode==='owned'?session.owned.actorId:session.virtual?.actorId;
  const selected=actorId??(prior||actors[0]?.id||'');
  if(mode==='owned'){
   if(session.owned.actorId!==selected||session.mode!==mode)this.update({...session,mode,owned:{...session.owned,actorId:selected}});
  }else if(actors.some(i=>i.id===selected)&&(session.virtual?.actorId!==selected||session.mode!==mode)){
   const v=session.virtual?.actorId===selected?session.virtual:virtualInput(selected,catalog,ownedInput({...session.owned,actorId:selected},data,catalog));
   this.update({...session,mode,virtual:v});
  }
 };

 componentDidMount(){this.sync();window.addEventListener('storage',this.onStorage);}
 componentDidUpdate(prev:Props){if(prev.mode!==this.props.mode||prev.actorId!==this.props.actorId||prev.data!==this.props.data)this.sync();}
 componentWillUnmount(){window.removeEventListener('storage',this.onStorage);}
 private onStorage=(e:StorageEvent)=>{
  if((e.key===this.key||e.key===null)&&e.newValue!==this.base){
   this.blocked=true;
   this.setState({error:'다른 탭에서 시뮬레이션 기록이 변경되었습니다. 현재 세팅을 내보낸 뒤 새로고침해 주세요.'});
  }
 };

 private importFile=async(file:File)=>{
  try{
   const imported=parseSession(await file.text());
   this.blocked=false;
   this.base=localStorage.getItem(this.key);
   this.update(imported);
   this.setState({notice:'시뮬레이션 세팅을 불러왔습니다.',error:''});
   const nextId=imported.mode==='owned'?imported.owned.actorId||undefined:imported.virtual?.actorId;
   this.props.onNavigate(imported.mode,nextId);
  }catch(e){
   this.setState({error:e instanceof Error?e.message:'시뮬레이션 파일을 불러오지 못했습니다.'});
  }
 };

 render(){
  const {model,data,mode,actorId,onNavigate}=this.props;
  const {session,error,notice,query,realm}=this.state;
  const update=this.update;
  const {catalog}=model;
  const actors=orderCharacters(Object.values(catalog.items).filter(i=>i.kind==='character'&&(mode==='virtual'||data.inventory[i.id]?.owned)),catalog);
  const previous=mode==='owned'?session.owned.actorId:session.virtual?.actorId;
  const selected=actorId??(previous||actors[0]?.id||'');
  const usable=actors.some(i=>i.id===selected);
  const owned={...session.owned,actorId:selected};
  const v=usable&&mode==='virtual'?(session.virtual?.actorId===selected?session.virtual:virtualInput(selected,catalog,ownedInput({...session.owned,actorId:selected},data,catalog))):null;
  const input=mode==='owned'&&usable?ownedInput(owned,data,catalog):v;
  const ownedWarnings=mode==='owned'&&usable?ownedSelectionWarnings(owned,data,catalog):[];
  const edit=(patch:Partial<SimInput>)=>{if(v)update({...session,mode,virtual:{...v,...patch}});};
  const editOwned=(patch:Partial<Session['owned']>)=>update({...session,mode,owned:{...owned,...patch}});
  const setMode=(m:SimMode)=>{
   if(m==='virtual'&&!session.virtual&&input){
    const copy=virtualInput(input.actorId,catalog,input);
    update({...session,mode:m,virtual:copy});
    onNavigate(m,copy.actorId);
   }else{
    onNavigate(m,m==='owned'?session.owned.actorId||undefined:session.virtual?.actorId);
   }
  };
  const wheels=Object.values(catalog.items).filter(i=>i.kind==='wheel'&&(mode==='virtual'||data.inventory[i.id]?.owned));
  const presets=data.covenants.presets.filter(p=>mode==='virtual'||p.status==='owned');
  const result=input?calculateSim(input,catalog):null;
  const available=actors.filter(i=>(realm==='all'||i.realm===realm)&&(model.name(i)+' '+characterMeta(model,i.id)).toLowerCase().includes(query.toLowerCase()));
  const editContext=(patch:Partial<NonNullable<SimInput['context']>>)=>{const context={...input?.context,...patch};if(mode==='owned')editOwned({context});else edit({context});};
  const rules=input?actorEffects(catalog,input.actorId):[];
  const {wheelPicker,wheelQuery,wheelFilter}=this.state;
  const closePicker=()=>this.setState({wheelPicker:null});
  const chooseWheel=(i:number,id:string|null)=>{
   if(!input)return;
   if(mode==='owned'){
    const wheelIds=[...owned.wheelIds] as Session['owned']['wheelIds'];
    wheelIds[i]=id;
    editOwned({wheelIds});
   }else{
    const next=[...input.wheels] as SimInput['wheels'];
    next[i]=id?{id,exalt:next[i]?.id===id?next[i]!.exalt:data.inventory[id]?.exalt??0}:null;
    edit({wheels:next});
   }
   closePicker();
  };
  const optionNames=[...new Set(wheels.map(w=>wheelOption(model,w.id)))].sort((a,b)=>a.localeCompare(b,'ko'));
  const effectContributions=result?rules.flatMap(r=>{
   if(!r.id||(!DIRECT_PASSIVES.has(r.id)&&r.family!=='soulforge_aptitude'))return [];
   const contributions=SIM_STATS.flatMap(id=>result.stats[id].contributions.filter(c=>c.reference===r.id&&c.source!=='영혼 단련').map(c=>({id,c})));
   return contributions.length?[{row:r,contributions}]:[];
  }):[];
  const linkedStats=new Set<SimStatId>();
  if(input){
   for(const r of rules){
    if(!r.id||!activeEffect(r,input.exalt))continue;
    for(const mod of PASSIVE_MODIFIERS[r.id]||[])linkedStats.add(mod.stat);
    if(r.id==='enlighten.doresain.feasts-overture')linkedStats.add('critDmg');
    if(r.id==='talent.clementine.hive-resonance')linkedStats.add('keyflare');
    if(r.id==='enlighten.mouchette.mist-realm-traveler')linkedStats.add('resist');
   }
  }
  const toggleSoul=(checked:boolean)=>{
   const environment:SimInput['environment']=checked?'astral-reign':'normal';
   mode==='owned'?editOwned({environment}):edit({environment});
  };
  const modifyPreset=(fn:(p:Preset)=>void)=>{if(!v?.preset)return;const p=structuredClone(v.preset);fn(p);edit({preset:p});};
  const setSid=covenantSetSource(input?.preset??null,catalog);
  const setEffects=setSid?(catalog.records[setSid]?.setEffects as (EffectNode&{set:number})[]|undefined):undefined;
  const equippedWheelRows=input?input.wheels.map((w,i)=>w?{slot:i+1,wheel:w,item:catalog.items[w.id],row:catalog.records[catalog.items[w.id]?.sourceId||'']}:null).filter((x):x is NonNullable<typeof x>=>!!x&&!!x.row):[];
  const statTalents=input?rules.filter(r=>r.kind==='talent'&&r.family!=='madness_omen'&&describeGrowth(r,catalog).type==='leveled'&&!!r.id):[];
  const realmRule=rules.find(r=>r.id&&REALM_PASSIVES[r.id]);
  const realmType=realmRule?.id?REALM_PASSIVES[realmRule.id]:undefined;
  const hasConditionalSixPiece=!!(setSid&&CONDITIONAL_SIX_PIECE_SETS.has(setSid));
  const formatUnresolved=(text:string)=>text.replace(/^([^:]+):/,(_,id)=>{
   const item=catalog.items[id];
   if(item)return `${model.name(item)}:`;
   if(Object.hasOwn(labels,id))return `${labels[id as SimStatId]}:`;
   return `${id}:`;
  });

  const renderGrowthRow=(r:EffectNode)=>{
   if(!input||!r.id)return null;
   const d=describeGrowth(r,catalog);
   if(d.type!=='leveled')return null;
   const id=r.id,field=r.kind==='talent'?'talents':'skills',value=input.progression[field][id]?.value;
   return <div key={id} className="sim-growth-cell">
    {mode==='owned'?<p className="sim-readonly-line"><span>{model.effectName(r)}</span>{value!==undefined?<b>{value}</b>:this.props.onEditOwned?<button type="button" className="mp-plain" onClick={()=>this.props.onEditOwned!(input.actorId)}>입력 필요 ↗</button>:<b>입력 필요</b>}</p>:<StepSlider label={model.effectName(r)} min={d.min} max={d.max} value={value??d.min} locked={d.lockedLevel!==undefined} onChange={n=>{if(n===null||d.lockedLevel!==undefined)return;const progression=structuredClone(input.progression);progression[field][id]={state:'recorded',value:n};edit({progression});}} compact/>}
    {r.family==='soulforge_aptitude'&&<label className="sim-soul-check"><input type="checkbox" checked={input.environment==='astral-reign'} onChange={e=>toggleSoul(e.target.checked)}/> 영혼 단련 적용</label>}
   </div>;
  };

  return <>
   <PageHeading eyebrow="" title="스탯 시뮬레이터" description="" action={
    <div className="sim-toolbar">
     <div className="sim-mode-switch" role="group" aria-label="시뮬레이터 모드">
      <button aria-pressed={mode==='owned'} onClick={()=>setMode('owned')}>보유 모드</button>
      <button aria-pressed={mode==='virtual'} onClick={()=>setMode('virtual')}>가상 모드</button>
     </div>
     <details className="mp-more">
      <summary aria-label="시뮬레이션 파일 관리" title="내보내기 및 가져오기"><span aria-hidden="true">···</span></summary>
      <div>
       <button onClick={()=>exportSession(JSON.stringify(session))}>시뮬레이션 내보내기</button>
       <label className="mp-file-btn">시뮬레이션 가져오기<input type="file" accept=".json,application/json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void this.importFile(f);}}/></label>
      </div>
     </details>
    </div>
   }/>
   {notice&&<p role="status" className="mp-feedback">{notice}</p>}
   {error&&<p role="alert" className="mp-warning mp-error">{error} {this.base&&<button onClick={()=>exportSession(this.base!)}>기존 원문 내보내기</button>}</p>}
   {ownedWarnings.length>0&&<div role="status" className="mp-warning">{ownedWarnings.map((w,i)=><p key={i}>{w}</p>)}</div>}
   <a className="mp-mobile-link" href="#sim-results">스테이터스 결과로 이동 ↓</a>
   <div className="sim-layout">
    <aside className="mp-panel sim-actors">
     <h3>각성체</h3>
     <div className="mp-realm-tabs sim-realm-tabs" role="group" aria-label="계역 필터">{[['all','전체'],...Object.entries(REALMS)].map(([key,label])=><button key={key} aria-pressed={realm===key} onClick={()=>this.setState({realm:key})}>{label}</button>)}</div>
     <input aria-label="각성체 검색" placeholder="이름 검색" value={query} onChange={e=>this.setState({query:e.target.value})}/>
     <div className="sim-actor-scroll">
      <div className="sim-actor-grid">
       {available.map(i=><button key={i.id} aria-pressed={i.id===selected} onClick={()=>onNavigate(mode,i.id)}><Thumb model={model} item={i} size={45}/><small>{model.name(i)}</small></button>)}
       {!available.length&&<p className="mp-empty sim-grid-empty">{actors.length===0&&mode==='owned'?'보유한 각성체가 없습니다.':'검색 결과가 없습니다.'}</p>}
      </div>
     </div>
    </aside>

    <section className="mp-panel sim-editor">
     {!input?<div className="mp-empty sim-empty-box">
      <p>{mode==='owned'?'보유한 각성체가 없거나 선택되지 않았습니다.':'계산할 각성체를 선택해 주세요.'}</p>
      {mode==='owned'&&<button className="mp-primary" onClick={()=>setMode('virtual')}>가상 모드로 전환</button>}
     </div>:<>
      <div className="sim-actor-header">
       <Thumb model={model} item={catalog.items[input.actorId]} size={64}/>
       <div className="sim-actor-meta">
        <h2>{model.name(catalog.items[input.actorId])}</h2>
        <small>{characterMeta(model,input.actorId)} · {mode==='owned'?'보유 모드 (내 기록 기준)':'가상 모드 (자유 실험 · 원본 미변경)'}</small>
       </div>
      </div>

      <div className="sim-section">
       <div className="mp-row mp-between mp-wrap">
        <h3>육성</h3>
        {mode==='owned'&&this.props.onEditOwned&&<button type="button" className="mp-plain mp-compact-link" onClick={()=>this.props.onEditOwned!(input.actorId)}>보유 정보 수정 ↗</button>}
       </div>
       <div className="sim-level-row">
        <label className="mp-field">
         <span>레벨 (1~90)</span>
         {mode==='virtual'?<input aria-label="가상 레벨" type="number" min={1} max={90} value={input.progression.level??1} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=90)edit({progression:{...input.progression,level:n}});}}/>:this.props.onEditOwned&&input.progression.level===null?<button type="button" className="mp-plain" onClick={()=>this.props.onEditOwned!(input.actorId)}>입력 필요 ↗</button>:<strong className="mp-value sim-readonly-val">{input.progression.level??'입력 필요'}</strong>}
        </label>
        <StepSlider label="계령" min={0} max={15} value={input.exalt} locked={mode==='owned'} compact onChange={n=>n!==null&&edit({exalt:n})}/>
       </div>
       <div className="sim-growth">{statTalents.map(renderGrowthRow)}</div>
       {rules.some(r=>r.id?.includes('silverheart-resonance'))&&<label className="mp-field sim-extra-field"><span>친밀도</span><input aria-label="친밀도" type="number" min={0} step={1} value={input.context?.affinity??0} onChange={e=>{const n=Number(e.target.value);if(Number.isSafeInteger(n)&&n>=0)editContext({affinity:n});}}/></label>}
       {input.environment==='astral-reign'&&rules.some(r=>r.id==='talent.faros.soulforge-aptitude')&&<label className="mp-field sim-extra-field"><span>다른 렘리아 각성체 수</span><select aria-label="다른 렘리아 각성체 수" value={input.context?.lemurians??0} onChange={e=>editContext({lemurians:Number(e.target.value)})}>{[0,1,2,3].map(n=><option key={n} value={n}>{n}명</option>)}</select></label>}
       {realmRule&&<div className="sim-context-row">
        <label className="mp-field sim-extra-field"><span>탐색 계역 조건</span><select aria-label="탐색 계역 조건" value={input.context?.realm??'off'} onChange={e=>editContext({realm:e.target.value as 'off'|'mixed'|'pure'})}><option value="off">미적용</option><option value="mixed">혼합 계역 (피해 증폭 +50%)</option><option value="pure">단일 계역 (피해 증폭 +100%)</option></select></label>
        {realmType==='chaos'&&input.context?.realm&&input.context.realm!=='off'&&<label className="mp-field sim-extra-field"><span>팀 평균 은열쇠 충전</span><input aria-label="팀 평균 은열쇠 충전" type="number" min={0} step={0.1} value={input.context?.teamKeyflare??0} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=0)editContext({teamKeyflare:n});}}/></label>}
       </div>}

      </div>

      <div className="sim-section">
       <div className="mp-row mp-between mp-wrap">
        <h3>명륜</h3>
        {mode==='owned'&&<div className="mp-row mp-wrap">{data.decks.flatMap(d=>d.characters.map((m,i)=>({d,m,i}))).filter(x=>x.m.id===input.actorId).map(({d,m,i})=><button key={d.id+':'+i} type="button" className="mp-plain mp-compact-link" title={m.wheels.map(id=>id&&catalog.items[id]?model.name(catalog.items[id]):'미장착').join(' · ')} onClick={()=>editOwned({wheelIds:[...m.wheels]})}>{d.name} 명륜 불러오기</button>)}</div>}
       </div>
       <div className="sim-equipped-wheels">
        {[0,1].map(i=>{
         const w=input.wheels[i];
         return <div className="sim-wheel" key={i}>
          <button type="button" className={'sim-wheel-trigger'+(w?'':' is-empty')} aria-label={`명륜 ${i+1} 선택`} onClick={()=>this.setState({wheelPicker:i,wheelQuery:'',wheelFilter:''})}>
           <Thumb model={model} item={w?catalog.items[w.id]:undefined} size={38}/>
           <span><b>{w?model.name(catalog.items[w.id]):`명륜 ${i+1} 선택`}</b>{w&&<small>{wheelOption(model,w.id)}</small>}</span>
          </button>
          {w&&<StepSlider label="명륜 계령" ariaLabel={`명륜 ${i+1} 계령`} min={0} max={15} value={w.exalt} locked={mode==='owned'} onChange={n=>{if(n===null)return;const next=[...input.wheels] as SimInput['wheels'];next[i]={...w,exalt:n};edit({wheels:next});}} compact/>}
         </div>;
        })}
       </div>
       {equippedWheelRows.length>0&&<details className="sim-detail-box"><summary>장착 명륜 효과 보기</summary>{equippedWheelRows.map(({slot,wheel,item,row})=><div key={slot} className="sim-effect-item"><b>명륜 {slot} · {model.name(item)} (계령 {wheel.exalt})</b><EffectDescription model={model} row={row} level={wheelEffectRank(wheel.exalt)}/></div>)}</details>}
      </div>

      {wheelPicker!==null&&<dialog className="mp-item-dialog sim-wheel-dialog" aria-label="명륜 선택" ref={el=>{if(el&&!el.open)el.showModal();}} onClose={closePicker} onClick={e=>{if(e.target===e.currentTarget)closePicker();}}>
       <div className="mp-dialog-header sim-wheel-dialog-header"><h2>명륜 {wheelPicker+1} 선택</h2><button className="mp-plain mp-dialog-close" aria-label="명륜 선택 닫기" onClick={closePicker}>×</button></div>
       <div className="sim-wheel-search">
        <input aria-label="명륜 검색" placeholder="이름 검색" value={wheelQuery} onChange={e=>this.setState({wheelQuery:e.target.value})}/>
        <select aria-label="명륜 주 옵션" value={wheelFilter} onChange={e=>this.setState({wheelFilter:e.target.value})}><option value="">전체 옵션</option>{optionNames.map(n=><option key={n}>{n}</option>)}</select>
        <button onClick={()=>chooseWheel(wheelPicker,null)}>미장착</button>
       </div>
       <div className="sim-wheel-catalog">
        {wheels.filter(w=>(!wheelFilter||wheelOption(model,w.id)===wheelFilter)&&model.name(w).toLowerCase().includes(wheelQuery.toLowerCase())).map(w=>{
         const other=input.wheels[1-wheelPicker],selected=input.wheels[wheelPicker]?.id===w.id,duplicate=other?.id===w.id,exalt=selected?input.wheels[wheelPicker]!.exalt:data.inventory[w.id]?.exalt??0,restricted=mode==='owned'&&other&&catalog.items[other.id]?.rarity==='SSR'&&w.rarity==='SSR'&&other.exalt<15&&exalt<15;
         return <button key={w.id} aria-pressed={selected} disabled={duplicate||!!restricted} aria-label={model.name(w)} onClick={()=>chooseWheel(wheelPicker,w.id)}>
          <span className="sim-wheel-art"><Thumb model={model} item={w} size={66}/>{(duplicate||restricted)&&<span className="sim-wheel-ribbon">{duplicate?'장착 중':'계령 부족'}</span>}</span>
          <b>{model.name(w)}</b>
          <small>{wheelOption(model,w.id)}</small>
          <small>{w.rarity??''} · 계령 {exalt}</small>
         </button>;
        })}
       </div>
      </dialog>}

      <div className="sim-section">
       <div className="mp-row mp-between mp-wrap">
        <h3>비밀계약</h3>
        {mode==='owned'&&this.props.onOpenCovenant&&<button type="button" className="mp-plain mp-compact-link" onClick={()=>this.props.onOpenCovenant!(input.preset?.id)}>비밀계약 관리 ↗</button>}
       </div>
       <select aria-label="비밀계약" value={mode==='owned'?owned.presetId??'':input.preset?.id??''} onChange={e=>{const id=e.target.value;if(mode==='owned')editOwned({presetId:id||null});else if(id==='sim-new')edit({preset:newPreset(catalog,'','sim-new','가상 세팅','unclassified'),bond:false});else{const picked=presets.find(p=>p.id===id)??null;edit({preset:structuredClone(picked),bond:!!picked&&data.bonds[picked.id]===input.actorId});}}}>
        <option value="">미장착</option>
        {presets.map(p=><option key={p.id} value={p.id}>{p.name}{data.bonds[p.id]===input.actorId?' (결속 중)':''}</option>)}
        {mode==='virtual'&&<option value="sim-new">신규 가상 세팅</option>}
        {input.preset&&!presets.some(p=>p.id===input.preset?.id)&&input.preset.id!=='sim-new'&&<option value={input.preset.id}>{input.preset.name} (복사본)</option>}
       </select>
       {mode==='virtual'&&input.preset&&<label className="mp-field sim-extra-field"><span>비밀계약 세트</span><select aria-label="비밀계약 세트" value={input.preset.setId} onChange={e=>modifyPreset(p=>{p.setId=e.target.value;p.customSet=p.setId?'':'직접 입력';})}><option value="">미설정</option>{Object.values(catalog.items).filter(i=>i.kind==='covenant').map(i=><option key={i.id} value={i.id}>{model.name(i)}</option>)}</select></label>}
       <div className="sim-bond-section">
        <div className="mp-row mp-between mp-wrap">
         <span className="sim-bond-label">파츠별 결속 (주 옵션 +50%){mode==='owned'&&input.preset?(input.bond?' · 결속 적용 중':' · 미결속 (비밀계약 탭에서 설정)'):''}</span>
         {mode==='virtual'&&input.preset&&<label className="sim-soul-check sim-bond-all"><input type="checkbox" checked={input.bond&&input.preset.parts.every(pt=>pt.bonded!==false)} onChange={e=>{const on=e.target.checked;const next=structuredClone(input.preset!);next.parts.forEach(pt=>{pt.bonded=on;});edit({preset:next,bond:on});}}/> 전체</label>}
        </div>
        <div className="sim-bond-parts" role="group" aria-label="파츠별 결속">
         {ROMAN.map((label,idx)=>{
          const checked=!!input.preset&&input.bond&&input.preset.parts[idx]?.bonded!==false;
          return <label key={label} className="sim-bond-part"><input type="checkbox" aria-label={`${label}번 파츠 결속`} checked={checked} disabled={mode==='owned'||!input.preset} onChange={e=>{if(!input.preset)return;const on=e.target.checked;const next=structuredClone(input.preset);next.parts.forEach((pt,pi)=>{const cur=input.bond&&pt.bonded!==false;pt.bonded=pi===idx?on:cur;});edit({preset:next,bond:next.parts.some(pt=>pt.bonded)});}}/><span>{label}</span></label>;
         })}
        </div>
       </div>
       {hasConditionalSixPiece&&<label className="sim-soul-check"><input type="checkbox" checked={input.context?.sixPieceActive!==false} onChange={e=>editContext({sixPieceActive:e.currentTarget.checked})}/> 6세트 조건부 효과 적용</label>}
       {setSid==='covenant-0021'&&input.context?.sixPieceActive!==false&&<label className="mp-field sim-extra-field"><span>촉수 수 (0~10)</span><input aria-label="촉수 수" type="number" min={0} max={10} value={input.context?.cocoonTentacles??0} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=0&&n<=10)editContext({cocoonTentacles:n});}}/></label>}
       {setEffects&&setEffects.length>0&&<details className="sim-detail-box"><summary>비밀계약 세트 효과 보기</summary>{setEffects.map(e=><div key={e.set} className="sim-effect-item"><b>{e.set}세트 효과</b><EffectDescription model={model} row={e}/></div>)}</details>}
       {mode==='virtual'&&input.preset&&(()=>{const pi=this.state.partTab,p=input.preset.parts[pi];return <details className="sim-detail-box" open><summary>가상 파츠 편집</summary><div className="sim-part-tabs" role="group" aria-label="가상 파츠 선택">{input.preset.parts.map((pt,idx)=><button key={pt.slot} type="button" aria-pressed={pi===idx} onClick={()=>this.setState({partTab:idx})}><b>{ROMAN[idx]}</b><small className="sim-part-stat">{pt.mainStat.statId?STAT_NAMES[pt.mainStat.statId]:'미설정'}</small><small>{pt.mainStat.statId?`+${pt.upgradeLevel??12}`:'—'} · {pt.subStats.filter(s=>s.statId&&s.rank!==null).length}/3</small></button>)}</div><div className="sim-part-editor"><div className="sim-part-main-block"><b className="sim-part-heading">{ROMAN[pi]}번 파츠 주 옵션</b><MainOptionChips slotPool={catalog.slotPools[p.slot-1]} statId={p.mainStat.statId} upgradeLevel={p.upgradeLevel??12} compact onSelect={nextStatId=>modifyPreset(x=>{x.parts[pi].mainStat.statId=nextStatId;})} onLevel={n=>modifyPreset(x=>{x.parts[pi].upgradeLevel=n;})}/></div><div className="sim-part-subs-block">{p.subStats.map((s,j)=><div key={j} className="sim-sub-chip-row"><SubOptionPicker label={`부 옵션 ${j+1}`} option={s} onChange={v=>modifyPreset(x=>{x.parts[pi].subStats[j]={...x.parts[pi].subStats[j],...v};})}/></div>)}</div></div></details>;})()}
      </div>

      {mode==='virtual'&&<div className="sim-footer-actions">{data.inventory[input.actorId]?.owned&&<button className="mp-plain" onClick={()=>{const p=ownedInput({...session.owned,actorId:input.actorId},data,catalog);if(p&&confirm('현재 가상 세팅을 보유 기록 세팅으로 덮어쓸까요?'))update({...session,virtual:virtualInput(p.actorId,catalog,p)});}}>보유 세팅 불러오기</button>}<button className="mp-plain" onClick={()=>{if(confirm('현재 가상 세팅을 기본값으로 초기화할까요?'))update({...session,virtual:virtualInput(input.actorId,catalog)});}}>가상 세팅 초기화</button></div>}
     </>}
    </section>

    <aside className="mp-panel sim-results" id="sim-results">
     <div className="mp-row mp-between"><h3>스테이터스</h3>{linkedStats.size>0&&<small>강조: 고유 효과 연동</small>}</div>
     {result&&<>
      {result.issues.length>0?<p role="alert" className="mp-warning mp-error">{result.issues.join(' · ')}</p>:<>
       <div className="sim-stat-list">
        {statRows.map((ids,i)=><div className={'sim-stat-row'+(i===1?' is-group-break':'')} key={i}>
         {ids.map(id=>{
          const s=result.stats[id];
          return <details key={id} className={'sim-stat-entry'+(linkedStats.has(id)?' is-linked':'')}>
           <summary><span>{labels[id]}</span><b>{number(s.knownValue)}{s.knownValue!==null?s.unit:''}</b></summary>
           {s.contributions.map((c,j)=><p key={j}><strong>{sourceLabels[c.source]??c.source}</strong><span>{!BASE_CONTRIB_SOURCES.has(c.source)&&c.value>=0?'+':''}{number(c.value)}{s.unit}</span></p>)}
          </details>;
         })}
        </div>)}
       </div>
       {effectContributions.length>0&&<div>
        <h3>스테이터스 보정 효과</h3>
        <div className="sim-direct-effects">
         {effectContributions.map(({row,contributions})=><div className="sim-direct-effect" key={row.id}>
          <div className="mp-row mp-between"><b>{model.effectName(row)}</b><small>{row.kind==='enlighten'?`계령 ${({E1:1,E2:2,E3:3,AbsoluteAxiom:15} as Record<string,number>)[row.slot||'']??''}`:'특성'}</small></div>
          {contributions.map(({id,c},i)=><p key={i}><strong>{labels[id]}</strong><span>{c.value>=0?'+':''}{number(c.value)}{result.stats[id].unit==='%'?'%p':result.stats[id].unit}</span></p>)}
         </div>)}
        </div>
       </div>}
       {result.skillModifiers.length>0&&<div>
        <h3>스킬·조건부 보정</h3>
        <div className="sim-direct-effects">
         {result.skillModifiers.map(m=><div className="sim-direct-effect" key={m.id}><p><strong>{m.description}</strong><span>{m.knownValue!==null?(m.knownValue>=0?'+':'')+number(m.knownValue)+m.unit:'—'}</span></p></div>)}
        </div>
       </div>}
       {result.unresolved.length>0&&<details className="sim-unresolved"><summary>미반영 · 확인 필요 항목 ({result.unresolved.length})</summary><ul>{result.unresolved.map((u,i)=><li key={i}>{formatUnresolved(u)}</li>)}</ul></details>}
      </>}
     </>}
    </aside>
   </div>
  </>;
 }
}
