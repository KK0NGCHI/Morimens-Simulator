import React from 'react';
import type {Item,PlannerV4} from '../../lib/planner/domain/types.ts';
import {wheelEffectRank} from '../../lib/planner/domain/wheel.ts';
import type {PreviewModel} from './model.ts';
import {wheelMeta} from './model.ts';
import {Effect,EffectDescription,Thumb,StepSlider} from './shared.tsx';
type Props={model:PreviewModel;data:PlannerV4;item:Item;exalt?:number;busy:boolean;onOwned:(owned:boolean)=>void;onExalt:(n:number)=>void;onClose:()=>void};
/** Native modal keeps keyboard focus in the dialog and restores focus to the tile. */
export class InventoryItemDialog extends React.Component<Props>{
 private dialog:HTMLDialogElement|null=null;
 private previous:HTMLElement|null=null;
 componentDidMount(){this.previous=document.activeElement instanceof HTMLElement?document.activeElement:null;this.dialog?.showModal();}
 componentWillUnmount(){if(this.dialog?.open)this.dialog.close();if(this.previous?.isConnected)this.previous.focus();}
 render(){const {model,data,item,onClose,onOwned,onExalt,busy}=this.props;const owned=!!data.inventory[item.id]?.owned;const exalt=this.props.exalt??data.inventory[item.id]?.exalt??0;
 const row=item.sourceId?model.catalog.records[item.sourceId]:undefined;const keyText=model.game.catalog.keyDetails?.[item.id]?.description;
 return <dialog className="mp-item-dialog" aria-label={`${model.name(item)} 세부 정보`} ref={n=>{this.dialog=n;}} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
 <div className="mp-row mp-between"><h2>{model.name(item)}</h2><button className="mp-plain" aria-label="세부 정보 닫기" onClick={onClose}>×</button></div>
 <div className="mp-item-dialog-profile"><Thumb model={model} item={item} size={88}/><div><small>{item.rarity||''}</small><label className="mp-dialog-owned"><input type="checkbox" checked={owned} disabled={busy} onChange={e=>onOwned(e.currentTarget.checked)}/> 보유</label>{item.kind==='wheel'&&<><p>{wheelMeta(model,{...data,inventory:{...data.inventory,[item.id]:{owned:true,exalt}}},item.id)}</p></>}</div></div>
 {item.kind==='wheel'&&owned&&<StepSlider label="계령" ariaLabel={`${model.name(item)} 팝업 계령`} min={0} max={15} value={exalt} onChange={v=>v!==null&&onExalt(v)}/> }
 {item.kind==='wheel'&&row?<EffectDescription model={model} row={row} level={wheelEffectRank(exalt)}/>:keyText?<Effect model={model} text={keyText}/>:<p className="mp-muted">등록된 효과 정보가 없습니다.</p>}
 </dialog>;}
}
