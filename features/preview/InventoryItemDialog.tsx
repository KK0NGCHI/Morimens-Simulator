import React from 'react';
import type {Item,PlannerV4} from '../../lib/planner/domain/types.ts';
import {wheelEffectRank} from '../../lib/planner/domain/wheel.ts';
import type {PreviewModel} from './model.ts';
import {wheelMeta} from './model.ts';
import {Effect,EffectDescription,Thumb,StepSlider} from './shared.tsx';
type Props={model:PreviewModel;data:PlannerV4;item:Item;exalt?:number;note?:string;busy:boolean;onOwned:(owned:boolean)=>void;onExalt:(n:number)=>void;onNote?:(s:string)=>void;onActor?:(id:string)=>void;onClose:()=>void};
/** Native modal keeps keyboard focus in the dialog and restores focus to the tile. */
export class InventoryItemDialog extends React.Component<Props,{previewExalt:number}>{
 private dialog:HTMLDialogElement|null=null;
 private previous:HTMLElement|null=null;
 state={previewExalt:this.props.exalt??this.props.data.inventory[this.props.item.id]?.exalt??0};
 componentDidMount(){this.previous=document.activeElement instanceof HTMLElement?document.activeElement:null;this.dialog?.showModal();}
 componentDidUpdate(prev:Props){if(prev.item.id!==this.props.item.id)this.setState({previewExalt:this.props.exalt??this.props.data.inventory[this.props.item.id]?.exalt??0});}
 componentWillUnmount(){if(this.dialog?.open)this.dialog.close();if(this.previous?.isConnected)this.previous.focus();}
 render(){const {model,data,item,onClose,onOwned,onExalt,onNote,onActor,note,busy}=this.props;const owned=!!data.inventory[item.id]?.owned;const exalt=owned?(this.props.exalt??data.inventory[item.id]?.exalt??0):this.state.previewExalt;
 const row=item.sourceId?model.catalog.records[item.sourceId]:undefined;const keyText=model.game.catalog.keyDetails?.[item.id]?.description;
 const ownerSourceId=row?.ownerAwakenerId as string|undefined;
 const ownerActor=ownerSourceId?Object.values(model.catalog.items).find(i=>i.kind==='character'&&i.sourceId===ownerSourceId):undefined;
 return <dialog className="mp-item-dialog" aria-label={`${model.name(item)} 세부 정보`} ref={n=>{this.dialog=n;}} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
 <div className="mp-row mp-between"><h2>{model.name(item)}</h2><button className="mp-plain" aria-label="세부 정보 닫기" onClick={onClose}>×</button></div>
 <div className="mp-item-dialog-profile"><Thumb model={model} item={item} size={88}/><div><small>{item.rarity||''}</small><label className="mp-dialog-owned"><input type="checkbox" checked={owned} disabled={busy} onChange={e=>onOwned(e.currentTarget.checked)}/> 보유</label>{item.kind==='wheel'&&<p>{wheelMeta(model,{...data,inventory:{...data.inventory,[item.id]:{owned:true,exalt}}},item.id)}</p>}{ownerActor&&onActor&&<button type="button" className="mp-plain" onClick={()=>{onClose();onActor(ownerActor.id);}}>전용 각성체: {model.name(ownerActor)} ↗</button>}</div></div>
 {item.kind==='wheel'&&<><StepSlider label={owned?'보유 계령':'도감 계령 미리보기'} ariaLabel={`${model.name(item)} 팝업 계령`} min={0} max={15} value={exalt} onChange={v=>{if(v===null)return;if(owned)onExalt(v);else this.setState({previewExalt:v});}}/><div className="mp-wheel-stage-hint"><span>계령 1~3: 효과 단계 강화 (현재 {wheelEffectRank(exalt)}단계) · 계령 4~15: 주 옵션 성장</span></div></>}
 {item.kind==='wheel'&&row?<EffectDescription model={model} row={row} level={wheelEffectRank(exalt)}/>:keyText?<Effect model={model} text={keyText}/>:<p className="mp-muted">등록된 효과 정보가 없습니다.</p>}
 {onNote&&<div className="mp-dialog-note"><h3>개인 메모</h3><textarea aria-label="개인 메모" placeholder="개인 메모를 남겨 보세요." value={note??''} onChange={e=>onNote(e.currentTarget.value)}/></div>}
 </dialog>;}
}
