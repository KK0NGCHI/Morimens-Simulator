import React from 'react';
import { createPortal } from 'react-dom';
import type { EffectNode, Item } from '../../lib/planner/domain/types.ts';
import { semanticEffectLines } from './korean-effects.ts';
import { buildVocabulary, namedCardControls, KEYWORD_TOOLTIPS } from './effect-keywords.ts';
import type { EffectVocabulary } from './effect-keywords.ts';
import { imagePath } from './model.ts';
import type { PreviewModel } from './model.ts';
export class Thumb extends React.Component<{model:PreviewModel;item?:Item;size?:number;alt?:string;wide?:boolean;support?:boolean;blocked?:boolean},{failed:string|null}>{
 state={failed:null as string|null};
 render(){const {model,item,size=48,alt='',support=false,blocked=false}=this.props;const path=imagePath(model,item);const style={width:size,height:item?.kind==='wheel'?Math.round(size*454/224):size,flexShrink:0};
  if(blocked)return <span className="mp-thumb-fallback mp-locked-art" style={style} aria-hidden="true"><svg viewBox="0 0 32 32" width="40%" height="40%" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="7" y="14" width="18" height="13" rx="2"/><path d="M11 14V9a5 5 0 0 1 10 0v5M16 19v3"/></svg></span>;
  if(support)return <span className="mp-thumb-fallback mp-support-art" style={style} aria-hidden="true"><svg viewBox="0 0 64 64" width="60%" height="60%" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="25" cy="21" r="9"/><path d="M9 49v-5c0-10 8-15 16-15s16 5 16 15v5M43 13a8 8 0 0 1 0 16m3 5c7 1 11 6 11 13v2"/></svg></span>;
  return path&&this.state.failed!==path?<img className="mp-thumb" style={style} src={path} alt={alt} onError={()=>this.setState({failed:path})}/>:<span className="mp-thumb-fallback" style={style} aria-label={item?'이미지 없음':undefined} aria-hidden={!item}>{item?'◇':'+'}</span>;
 }
}
export function PageHeading({ eyebrow, title, description, action }: {
    eyebrow: string;
    title: string;
    description: string;
    action?: React.ReactNode;
}) { return <header className="mp-page-heading">
        <div>

          <h1>
            {title}
          </h1>

        </div>
        {action && <div className="mp-heading-action">
          {action}
        </div>}
      </header>; }
export function StepSlider({ label, min, max, value, onChange, locked = false, nullable = false, compact = false, ariaLabel }: {
    label: string;
    ariaLabel?: string;
    min: number;
    max: number;
    value: number | null;
    onChange: (n: number | null) => void;
    locked?: boolean;
    nullable?: boolean;
    compact?: boolean;
}) {
    const current = value ?? min;
    if (locked) {
      return <div className="mp-slider is-locked">
        <div className="mp-slidervalue">
          <span>{label}</span>
          <output>{`${current} / ${max} · 고정`}</output>
        </div>
      </div>;
    }
    return <div className={'mp-slider' + (compact ? ' mp-compact' : '')}>
        <div className="mp-slidervalue">
          <span>
            {label}
          </span>
          <output>
            {`${current} / ${max}`}
          </output>
        </div>
        <div className="mp-slider-track">
          <input aria-label={ariaLabel || label} aria-valuetext={`${current} / ${max}`} type="range" min={min} max={max} step={1} value={current} onChange={e => onChange(Number(e.currentTarget.value))}/>
        </div>
        {!compact && <div className="mp-range-labels">
          <span>
            {min}
          </span>
          <span>
            {max}
          </span>
        </div>}
      </div>;
}
const referenceCache=new WeakMap<PreviewModel,{byOwner:Map<string,string[]>;known:Set<string>}>();
function effectVocabulary(model?:PreviewModel,row?:EffectNode,controls:readonly {key:string;text:string}[]=[],text=""):EffectVocabulary{
 if(!model)return buildVocabulary();
 let cached=referenceCache.get(model);if(!cached){const index=new Map<string,string[]>();for(const r of Object.values(model.catalog.records)){if(!['skill','enlighten'].includes(r.kind||'')||!r.ownerAwakenerId)continue;const names=index.get(r.ownerAwakenerId)||[];for(const n of [r.name,model.effectName(r)])if(n&&n.length>1&&!['타격','방어','스킬 1','스킬 2','영지 각성','광기 폭발','초월 폭발','최종 법칙','Strike','Defense','Rouse','Exalt'].includes(n))names.push(n);index.set(r.ownerAwakenerId,names);}cached={byOwner:index,known:new Set([...index.values()].flat())};referenceCache.set(model,cached);}
 const names=[...(cached.byOwner.get(row?.ownerAwakenerId||'')||[])];
 for(const c of controls)if(cached.known.has(c.text))names.push(c.text);
 // The catalog marks derived card references explicitly. Overlay references are only
 // quoted if they also match a named record, not arbitrary status/mechanic labels.
 for(const c of controls)if(c.key.startsWith('derived:')&&c.text&&!c.text.includes('['))names.push(c.text);
 const words=buildVocabulary(model.effectTerms,names);
 for(const n of namedCardControls(text,controls,words))words.set(n,"skill-reference");
 for(const c of controls){const cat=words.get(c.key);if(cat&&c.text)words.set(c.text,cat);}
 return words;
}
export function Effect({text,model,row,controls=[]}:{text:string;model?:PreviewModel;row?:EffectNode;controls?:readonly {key:string;text:string}[]}){
 return <div className="mp-effect">{semanticEffectLines(text,effectVocabulary(model,row,controls,text)).map((line,i)=><p key={i}>{line.map((part,j)=>{if(part.category==='text')return part.text;const tip=KEYWORD_TOOLTIPS[part.text];return <span className={'mp-effect-'+part.category+(tip?' has-tip':'')} data-tip={tip||undefined} tabIndex={tip?0:undefined} key={j}>{part.text}</span>;})}</p>)}</div>;
}

export class TermTooltipLayer extends React.Component<Record<string, never>, { term: string; tip: string; left: number; top: number; up: boolean; container: Element | null } | { term: null }> {
 state: { term: string; tip: string; left: number; top: number; up: boolean; container: Element | null } | { term: null } = { term: null };
 private activeEl: HTMLElement | null = null;
 componentDidMount() {
  document.addEventListener('mouseover', this.onEnter);
  document.addEventListener('mouseout', this.onLeave);
  document.addEventListener('focusin', this.onEnter);
  document.addEventListener('focusout', this.onLeave);
  document.addEventListener('keydown', this.onKey);
  window.addEventListener('scroll', this.dismiss, true);
 }
 componentWillUnmount() {
  document.removeEventListener('mouseover', this.onEnter);
  document.removeEventListener('mouseout', this.onLeave);
  document.removeEventListener('focusin', this.onEnter);
  document.removeEventListener('focusout', this.onLeave);
  document.removeEventListener('keydown', this.onKey);
  window.removeEventListener('scroll', this.dismiss, true);
 }
 private dismiss = () => { this.activeEl = null; if (this.state.term !== null) this.setState({ term: null }); };
 private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') this.dismiss(); };
 private onEnter = (e: Event) => {
  const el = (e.target as HTMLElement | null)?.closest?.('.has-tip[data-tip]') as HTMLElement | null;
  if (!el) return;
  const tip = el.getAttribute('data-tip');
  if (!tip) return;
  this.activeEl = el;
  const rect = el.getBoundingClientRect();
  const maxW = Math.min(260, window.innerWidth - 24);
  const left = Math.max(12 + maxW / 2, Math.min(rect.left + rect.width / 2, window.innerWidth - 12 - maxW / 2));
  const up = rect.top > 90;
  const top = up ? rect.top - 8 : rect.bottom + 8;
  const container = el.closest('dialog[open]') || document.querySelector('.mori-preview');
  this.setState({ term: el.textContent || '', tip, left, top, up, container });
 };
 private onLeave = (e: Event) => {
  if (!this.activeEl) return;
  const rel = (e as MouseEvent | FocusEvent).relatedTarget as Node | null;
  if (rel && this.activeEl.contains(rel)) return;
  if ((e.target as HTMLElement | null)?.closest?.('.has-tip[data-tip]') === this.activeEl) this.dismiss();
 };
 render() {
  if (!this.state.term || !this.state.container) return null;
  return createPortal(
   <div role="tooltip" className={'mp-term-tooltip' + (this.state.up ? ' is-up' : ' is-down')} style={{ left: this.state.left, top: this.state.top }}>
    <strong>{this.state.term}</strong>
    <span>{this.state.tip}</span>
   </div>,
   this.state.container,
  );
 }
}
export function EffectDescription({model,row,level,parent,templateOwner}:{model:PreviewModel;row:EffectNode;level?:number;parent?:EffectNode;templateOwner?:EffectNode}){if(row.family==='soulforge_aptitude'&&level===0)return null;const r=model.resolver.resolve(row,level,parent,templateOwner);return <Effect text={r.text} model={model} row={row.ownerAwakenerId?row:parent||row} controls={r.semanticControls}/>;}
export function Selector({ label, value, onChange, options, ariaLabel }: {
    label: string;
    ariaLabel?: string;
    value: string;
    onChange: (v: string) => void;
    options: {
        value: string;
        label: string;
        disabled?: boolean;
    }[];
}) { return <label className="mp-field">
        <span>
          {label}
        </span>
        <select aria-label={ariaLabel || label} value={value} onChange={e => onChange(e.currentTarget.value)}>
          {options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>)}
        </select>
      </label>; }

export class ModalDialog extends React.Component<{title:string;ariaLabel?:string;className?:string;action?:React.ReactNode;onClose:()=>void;children?:React.ReactNode}>{
 private dialog:HTMLDialogElement|null=null;
 private previous:HTMLElement|null=null;
 componentDidMount(){this.previous=document.activeElement instanceof HTMLElement?document.activeElement:null;if(this.dialog&&!this.dialog.open)this.dialog.showModal();}
 componentWillUnmount(){if(this.dialog?.open)this.dialog.close();if(this.previous?.isConnected)this.previous.focus();}
 render(){const {title,ariaLabel,className='',action,onClose,children}=this.props;
  return <dialog className={('mp-item-dialog '+className).trim()} aria-label={ariaLabel||title} ref={n=>{this.dialog=n;}} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
   <div className="mp-dialog-header">
    <h2>{title}</h2>
    <div className="mp-row mp-wrap">{action}<button type="button" className="mp-plain mp-dialog-close" aria-label="팝업 닫기" onClick={onClose}>×</button></div>
   </div>
   <div className="mp-dialog-body">{children}</div>
  </dialog>;
 }
}
