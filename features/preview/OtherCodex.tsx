import React from 'react';
import type {PreviewModel} from './model.ts';
import {STAT_NAMES,wheelOption,fmt} from './model.ts';
import {Thumb,StepSlider,Effect,EffectDescription} from './shared.tsx';
import {wheelEffectRank,wheelMainValue} from '../../lib/planner/domain/wheel.ts';
import type {EffectNode,Item,PlannerV4,StatId} from '../../lib/planner/domain/types.ts';
export type CodexKind='character'|'wheel'|'key'|'covenant';
export const CODEX_KINDS: [CodexKind,string][]=[['character','각성체'],['wheel','명륜'],['key','은열쇠'],['covenant','비밀계약']];
export function CodexTabs({kind,onKind}:{kind:CodexKind;onKind:(v:CodexKind)=>void}){return <div className="mp-collection-tabs" role="group" aria-label="도감 종류">{CODEX_KINDS.map(([k,n])=><button key={k} aria-pressed={k===kind} onClick={()=>onKind(k)}>{n}</button>)}</div>;}
type Props={model:PreviewModel;data:PlannerV4;kind:Exclude<CodexKind,'character'>;itemId?:string;onItem:(id?:string)=>void;note:string;onNote:(s:string)=>void};
export class OtherCodex extends React.Component<Props,{query:string;exalt:number;option:string}>{
 state={query:'',exalt:this.props.itemId?this.props.data.inventory[this.props.itemId]?.exalt??0:0,option:'all'};
 componentDidUpdate(prev:Props){if(prev.kind!==this.props.kind||prev.itemId!==this.props.itemId)this.setState({exalt:this.props.itemId?this.props.data.inventory[this.props.itemId]?.exalt??0:0,query:prev.kind!==this.props.kind?'':this.state.query,option:prev.kind!==this.props.kind?'all':this.state.option});}
 render(){const {model,data,kind,itemId,onItem,note,onNote}=this.props;const item=itemId?model.catalog.items[itemId]:undefined;const {exalt,query,option}=this.state;
 if(!item||item.kind!==kind){const items=Object.values(model.catalog.items).filter(i=>i.kind===kind&&(option==='all'||kind!=='wheel'||wheelOption(model,i.id)===STAT_NAMES[option as StatId])&&(model.name(i)+' '+i.name).toLowerCase().includes(query.toLowerCase()));return <section className="mp-panel mp-collection"><div className="mp-collection-search"><input aria-label="도감 검색" placeholder="이름 검색" value={query} onChange={e=>this.setState({query:e.target.value})}/>{kind==='wheel'&&<select aria-label="주 옵션" value={option} onChange={e=>this.setState({option:e.target.value})}><option value="all">전체 옵션</option>{Object.entries(STAT_NAMES).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select>}</div><div className={'mp-collection-grid mp-tiles-'+kind}>{items.map(i=><button key={i.id} className="mp-collection-tile" onClick={()=>onItem(i.id)}><Thumb model={model} item={i} size={100}/><b>{model.name(i)}</b>{kind==='wheel'&&<small>{wheelOption(model,i.id)}</small>}</button>)}</div></section>;}
 const row=model.catalog.records[item.sourceId||''],v=kind==='wheel'?wheelMainValue(item.sourceId||'',exalt,model.catalog):null;
 const setEffects=row?.setEffects as (EffectNode&{set:number})[]|undefined;
 return <section className="mp-panel other-codex"><button className="mp-plain" onClick={()=>onItem()}>← 일람으로 돌아가기</button><div className="mp-row mp-wrap"><Thumb model={model} item={item} size={106}/><div><h2>{model.name(item)}</h2><small>{item.rarity||''}</small>{kind==='wheel'&&<p className="mp-value">{wheelOption(model,item.id)} {v&&v.value+v.unit}</p>}</div></div>{kind==='wheel'&&<><StepSlider label="열람 계령" min={0} max={15} value={exalt} onChange={n=>n!==null&&this.setState({exalt:n})}/><small>실제 보유 계령: {data.inventory[item.id]?.owned?`${data.inventory[item.id].exalt}/15`:'미보유'}</small>{row&&<EffectDescription model={model} row={row} level={wheelEffectRank(exalt)}/>}</>}{kind==='key'&&<Effect model={model} text={model.game.catalog.keyDetails?.[item.id]?.description||''}/ >}{kind==='covenant'&&setEffects?.map(e=><div key={e.set}><h3>{e.set}세트 효과</h3><EffectDescription model={model} row={e}/></div>)}<h3>개인 메모</h3><textarea aria-label="개인 메모" placeholder="개인 메모를 남겨 보세요." value={note} onChange={e=>onNote(e.target.value)}/></section>;
 }
}
