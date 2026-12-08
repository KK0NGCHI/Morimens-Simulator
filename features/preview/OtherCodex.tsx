import React from 'react';
import type {PreviewModel} from './model.ts';
import {STAT_NAMES,wheelOption} from './model.ts';
import {Thumb,StepSlider,Effect,EffectDescription,ModalDialog} from './shared.tsx';
import {wheelEffectRank,wheelMainValue} from '../../lib/planner/domain/wheel.ts';
import type {EffectNode,PlannerV4,StatId} from '../../lib/planner/domain/types.ts';
export type CodexKind='character'|'wheel'|'key'|'covenant';
export const CODEX_KINDS: [CodexKind,string][]=[['character','각성체'],['wheel','명륜'],['key','은열쇠'],['covenant','비밀계약']];
export function CodexTabs({kind,onKind}:{kind:CodexKind;onKind:(v:CodexKind)=>void}){return <div className="mp-collection-tabs" role="group" aria-label="도감 종류">{CODEX_KINDS.map(([k,n])=><button key={k} aria-pressed={k===kind} onClick={()=>onKind(k)}>{n}</button>)}</div>;}
type Props={model:PreviewModel;data:PlannerV4;kind:Exclude<CodexKind,'character'>;itemId?:string;onItem:(id?:string)=>void;note:string;onNote:(s:string)=>void;onCreatePreset?:(setId:string)=>void};
export class OtherCodex extends React.Component<Props,{query:string;exalt:number;option:string;rarity:string}>{
 state={query:'',exalt:this.props.itemId?this.props.data.inventory[this.props.itemId]?.exalt??0:0,option:'all',rarity:'all'};
 componentDidUpdate(prev:Props){if(prev.kind!==this.props.kind||prev.itemId!==this.props.itemId)this.setState({exalt:this.props.itemId?this.props.data.inventory[this.props.itemId]?.exalt??0:0,query:prev.kind!==this.props.kind?'':this.state.query,option:prev.kind!==this.props.kind?'all':this.state.option,rarity:prev.kind!==this.props.kind?'all':this.state.rarity});}
 render(){
  const {model,data,kind,itemId,onItem,note,onNote,onCreatePreset}=this.props;
  const item=itemId?model.catalog.items[itemId]:undefined;
  const activeItem=item&&item.kind===kind?item:undefined;
  const {exalt,query,option,rarity}=this.state;
  const items=Object.values(model.catalog.items).filter(i=>i.kind===kind&&(rarity==='all'||kind!=='wheel'||i.rarity===rarity)&&(option==='all'||kind!=='wheel'||wheelOption(model,i.id)===STAT_NAMES[option as StatId])&&(model.name(i)+' '+i.name).toLowerCase().includes(query.toLowerCase()));
  const row=activeItem?model.catalog.records[activeItem.sourceId||'']:undefined;
  const v=activeItem&&kind==='wheel'?wheelMainValue(activeItem.sourceId||'',exalt,model.catalog):null;
  const setEffects=row?.setEffects as (EffectNode&{set:number})[]|undefined;
  return <section className="mp-panel mp-collection">
   <div className="mp-filter-bar">
    <input aria-label="도감 검색" placeholder="이름 검색" value={query} onChange={e=>this.setState({query:e.target.value})}/>
    {kind==='wheel'&&<>
     <select aria-label="명륜 등급" value={rarity} onChange={e=>this.setState({rarity:e.target.value})}><option value="all">전체 등급</option>{['SSR','SR','R','N'].map(r=><option key={r} value={r}>{r}</option>)}</select>
     <select aria-label="주 옵션" value={option} onChange={e=>this.setState({option:e.target.value})}><option value="all">전체 옵션</option>{Object.entries(STAT_NAMES).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select>
    </>}
   </div>
   {kind==='covenant'?<div className="mp-covenant-codex-list">
    {items.map(i=>{
     const r=model.catalog.records[i.sourceId||''];
     const effects=r?.setEffects as (EffectNode&{set:number})[]|undefined;
     const three=effects?.find(e=>e.set===3),six=effects?.find(e=>e.set===6);
     return <button key={i.id} className="mp-covenant-codex-row" onClick={()=>onItem(i.id)}>
      <Thumb model={model} item={i} size={56}/>
      <span className="mp-covenant-codex-meta">
       <b>{model.name(i)}</b>
       {three&&<span className="mp-tag">3세트 · {model.resolver.resolve(three).text}</span>}
       {six&&<span className="mp-covenant-codex-summary">6세트 · {model.resolver.resolve(six).text}</span>}
      </span>
     </button>;
    })}
   </div>:<div className={'mp-collection-grid mp-tiles-'+kind}>
    {items.map(i=><article key={i.id} className="mp-collection-tile"><button onClick={()=>onItem(i.id)}><Thumb model={model} item={i} size={kind==='wheel'?124:100}/><b>{model.name(i)}</b>{kind==='wheel'&&<small>{i.rarity||''} · {wheelOption(model,i.id)}</small>}</button></article>)}
   </div>}
   {!items.length&&<p className="mp-empty">검색 결과가 없습니다.</p>}
   {activeItem&&<ModalDialog key={activeItem.id} title={model.name(activeItem)} className="mp-codex-dialog" action={kind==='covenant'&&onCreatePreset?<button type="button" className="mp-primary" onClick={()=>onCreatePreset(activeItem.id)}>이 세트로 프리셋 만들기</button>:undefined} onClose={()=>onItem()}>
    <div className="other-codex">
     <div className="mp-row mp-wrap">
      <Thumb model={model} item={activeItem} size={96}/>
      <div>
       <small>{activeItem.rarity||''}</small>
       {kind==='wheel'&&<p className="mp-value">{wheelOption(model,activeItem.id)} {v&&v.value+v.unit}</p>}
      </div>
     </div>
     {kind==='wheel'&&<>
      <StepSlider label="열람 계령" min={0} max={15} value={exalt} onChange={n=>n!==null&&this.setState({exalt:n})}/>
      <div className="mp-wheel-stage-hint">
       <span>실제 보유 계령: {data.inventory[activeItem.id]?.owned?`${data.inventory[activeItem.id].exalt}/15`:'미보유'}</span>
       <span>·</span>
       <span>계령 1~3: 효과 단계 강화 (현재 {wheelEffectRank(exalt)}단계) · 계령 4~15: 주 옵션 성장</span>
      </div>
      {row&&<EffectDescription model={model} row={row} level={wheelEffectRank(exalt)}/>}
     </>}
     {kind==='key'&&<Effect model={model} text={model.game.catalog.keyDetails?.[activeItem.id]?.description||''}/>}
     {kind==='covenant'&&setEffects?.map(e=><div key={e.set}><h3>{e.set}세트 효과</h3><EffectDescription model={model} row={e}/></div>)}
     <div><h3>개인 메모</h3><textarea aria-label="개인 메모" placeholder="개인 메모를 남겨 보세요." value={note} onChange={e=>onNote(e.target.value)}/></div>
    </div>
   </ModalDialog>}
  </section>;
 }
}
