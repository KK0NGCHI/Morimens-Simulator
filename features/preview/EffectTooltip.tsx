import React from 'react';
import type {Item,PlannerV4} from '../../lib/planner/domain/types.ts';
import {wheelEffectRank} from '../../lib/planner/domain/wheel.ts';
import {wheelMeta} from './model.ts';
import type {PreviewModel} from './model.ts';
import {Effect,EffectDescription,Thumb} from './shared.tsx';
let sequence=0;
type Props={model:PreviewModel;data:PlannerV4;item?:Item;disabled?:boolean;children:React.ReactNode};
export class EffectTooltip extends React.Component<Props,{open:boolean;left:number;top:number;width:number;maxHeight:number;up:boolean}>{
 state={open:false,left:0,top:0,width:320,maxHeight:250,up:true};
 private anchor:HTMLDivElement|null=null;private popup:HTMLDivElement|null=null;private timer:ReturnType<typeof setTimeout>|undefined;private id='mp-item-tip-'+(++sequence);private pinned=false;private pointer:{x:number;y:number}|null=null;
 componentDidMount(){window.addEventListener('scroll',this.dismiss,true);window.addEventListener('resize',this.dismiss);document.addEventListener('pointerdown',this.outside);document.addEventListener('keydown',this.escape);}
 componentWillUnmount(){clearTimeout(this.timer);window.removeEventListener('scroll',this.dismiss,true);window.removeEventListener('resize',this.dismiss);document.removeEventListener('pointerdown',this.outside);document.removeEventListener('keydown',this.escape);}
 private outside=(e:PointerEvent)=>{if(!this.anchor?.contains(e.target as Node))this.dismiss();};
 private escape=(e:KeyboardEvent)=>{if(e.key==='Escape')this.dismiss();};
 private dismiss=(e?:Event)=>{if(e?.type==='scroll'&&this.popup?.contains(e.target as Node))return;clearTimeout(this.timer);this.pinned=false;this.pointer=null;if(this.state.open)this.setState({open:false});};
 private hide=()=>{clearTimeout(this.timer);if(!this.pinned)this.timer=setTimeout(()=>{this.pointer=null;this.setState({open:false});},140);};
 private position=()=>{const rect=this.anchor?.getBoundingClientRect();if(!rect)return;const point=this.pointer??{x:rect.left+rect.width/2,y:rect.top};const width=Math.min(340,window.innerWidth-24),left=Math.max(12,Math.min(point.x-width/2,window.innerWidth-width-12));const above=Math.max(0,point.y-20),below=Math.max(0,window.innerHeight-point.y-20);const up=above>=Math.min(180,below)||above>=below;const maxHeight=Math.max(60,Math.min(340,up?above:below));this.setState({open:true,left,top:up?point.y-8:point.y+12,width,maxHeight,up});};
 private show=(delay=180)=>{clearTimeout(this.timer);if(!this.props.item||!this.anchor)return;this.timer=setTimeout(this.position,delay);};
 private move=(e:React.MouseEvent)=>{if(this.popup?.contains(e.target as Node)||this.pinned)return;this.pointer={x:e.clientX,y:e.clientY};if(this.state.open)this.position();};
 render(){const {model,data,item,children,disabled}=this.props;if(!item||!['wheel','key'].includes(item.kind))return <>{children}</>;
 const row=item.sourceId?model.catalog.records[item.sourceId]:undefined,exalt=data.inventory[item.id]?.exalt??0,keyText=model.game.catalog.keyDetails?.[item.id]?.description;
 return <div className="mp-tip-anchor" ref={n=>{this.anchor=n;}} tabIndex={disabled?0:undefined} aria-describedby={this.state.open?this.id:undefined} onMouseEnter={e=>{if(window.matchMedia('(hover:hover)').matches){this.pointer={x:e.clientX,y:e.clientY};this.show();}}} onMouseMove={this.move} onMouseLeave={this.hide} onFocus={()=>{if(!this.pointer)this.show(0);}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))this.hide();}}>
  {children}<button type="button" className="mp-touch-effect" aria-label={`${model.name(item)} 효과 보기`} aria-expanded={this.state.open} onClick={e=>{e.stopPropagation();if(this.state.open&&this.pinned)this.dismiss();else{this.pinned=true;this.pointer=null;this.show(0);}}}>i</button>
  {this.state.open&&<div id={this.id} ref={n=>{this.popup=n;}} role="tooltip" className="mp-item-tooltip" data-rarity={item.rarity||undefined} style={{left:this.state.left,top:this.state.top,width:this.state.width,maxHeight:this.state.maxHeight,transform:this.state.up?'translateY(-100%)':undefined}} onMouseEnter={()=>clearTimeout(this.timer)} onMouseLeave={this.hide}>
    <div className="mp-tip-head"><Thumb model={model} item={item} size={34}/><div><h3>{model.name(item)}</h3>{item.kind==='wheel'&&<small>{item.rarity&&<span className={'mp-rarity-pill mp-rarity-'+item.rarity.toLowerCase()}>{item.rarity}</span>}<span>계령 {exalt} · {wheelMeta(model,data,item.id)}</span></small>}</div></div>
    {item.kind==='wheel'&&row?<EffectDescription model={model} row={row} level={wheelEffectRank(exalt)}/>:keyText?<Effect text={keyText} model={model}/>:<small>효과 정보 없음</small>}
  </div>}
 </div>;
 }
}
