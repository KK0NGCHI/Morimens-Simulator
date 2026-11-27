import {orderCharacters} from '../../lib/planner/domain/character-order.ts';
import React from 'react';
import {deckImage} from '../../lib/planner/export/deck-image.ts';
import type { PlannerV4, Deck }  from '../../lib/planner/domain/types.ts';
import { diagnoseDecks, selectionIssue, SUPPORT_ID, usageConflict } from '../../lib/planner/domain/deck-rules.ts';
import type { Selection } from '../../lib/planner/domain/deck-rules.ts';
import type { Command } from '../../lib/planner/storage/commands.ts';
import { PageHeading, Thumb } from './shared.tsx';
import { EffectTooltip } from './EffectTooltip.tsx';
import { imagePath, characterMeta, wheelOption, REALMS, STAT_NAMES } from './model.ts';
import type { PreviewModel } from './model.ts';
type Target = Omit<Selection, 'itemId'>;
const REASONS: Record<string, string> = { already_used: '다른 슬롯에서 사용 중', realm_conflict: '계역 충돌', double_ssr_requires_15: '계령 부족', not_owned: '미보유', support_has_no_wheels: '조력은 명륜 장착 불가' };
type RenameProps={deck:Deck;list?:boolean;selected?:boolean;onSelect?:()=>void;command:(c:Command)=>Promise<boolean>};
class DeckName extends React.Component<RenameProps,{editing:boolean;value:string}>{
 state={editing:false,value:''};
 private finish=()=>{if(!this.state.editing)return;const n=this.state.value.trim();this.setState({editing:false});if(n&&n!==this.props.deck.name)void this.props.command({type:'rename-deck',id:this.props.deck.id,name:n});};
 private begin=()=>this.setState({editing:true,value:this.props.deck.name});
 render(){const {deck,list,selected,onSelect}=this.props;
 if(this.state.editing)return <div className={list?'mp-deck-tab is-editing':'mp-deck-title-edit'}><input aria-label="덱 이름 수정" maxLength={36} autoFocus value={this.state.value} onFocus={e=>e.currentTarget.select()} onChange={e=>this.setState({value:e.currentTarget.value})} onBlur={this.finish} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();this.finish();}if(e.key==='Escape'){e.preventDefault();this.setState({editing:false});}}}/></div>;
 return list?<button aria-pressed={selected} className={'mp-deck-tab'+(selected?' is-selected':'')} onClick={onSelect} onDoubleClick={this.begin} onKeyDown={e=>{if(e.key==='F2'){e.preventDefault();this.begin();}}}><span className="mp-deck-number">{String(deck.id).padStart(2,'0')}</span><span><b>{deck.name}</b></span></button>:<h2 className="mp-deck-name" tabIndex={0} onDoubleClick={this.begin} onKeyDown={e=>{if(e.key==='F2'||e.key==='Enter'){e.preventDefault();this.begin();}}}>{deck.name}</h2>;
 }
}
function DeckContent({ model, data, deckId, onDeck, target, onTarget, query, onQuery, command, onCodex, busy, realm, onRealm, wheelFilter, onWheelFilter }: {
    model: PreviewModel;
    data: PlannerV4;
    deckId: number;
    onDeck: (id: number) => void;
    target: Target | null;
    onTarget: (target: Target | null) => void;
    query: string;
    onQuery: (v: string) => void;
    command: (c: Command) => Promise<boolean>;
    onCodex: (id: string) => void;
    busy: boolean;
    wheelFilter:string;
    onWheelFilter:(v:string)=>void;
    realm:string;
    onRealm:(realm:string)=>void;
}) {
    const deck = data.decks.find(d => d.id === deckId) || data.decks[0];
    const issues = diagnoseDecks(data, model.catalog).filter(i => i.deckId === deck.id);
    const chosen = target?.kind || 'character';
    const name = (id: string | null) => id === SUPPORT_ID ? '조력 각성체' : id && model.catalog.items[id] ? model.name(model.catalog.items[id]) : id || '미장착';
    const candidates = orderCharacters(Object.values(model.catalog.items).filter(i => i.kind === chosen && (chosen!=='character'||realm==='all'||i.realm===realm) && (chosen!=='wheel'||wheelFilter==='all'||wheelOption(model,i.id)===STAT_NAMES[wheelFilter as keyof typeof STAT_NAMES]) && data.inventory[i.id]?.owned && `${model.name(i)} ${i.name}`.toLowerCase().includes(query.toLowerCase())),model.catalog);
    const conflictText = (id:string, issue:string) => issue==='selected'?'편성 중':issue==='already_used' ? (target && usageConflict(data,{...target,itemId:id})?.code==='used_in_other_deck'?'다른 덱에서 사용 중':'다른 슬롯에서 사용 중') : REASONS[issue] || issue;
    const supportIssue=target&&chosen==='character'?selectionIssue(data,model.catalog,{...target,itemId:SUPPORT_ID}):null;
    const currentId=target?(chosen==='character'?deck.characters[target.index]?.id:chosen==='wheel'?deck.characters[target.index]?.wheels[target.slot]:deck.key):null;
    const candidateRows=[...candidates.map(item=>({id:item.id,item,issue:target?(item.id===currentId?'selected':selectionIssue(data,model.catalog,{...target,itemId:item.id})):null})),...(chosen==='character'&&realm==='all'&&(!query||'조력 각성체'.includes(query))?[{id:SUPPORT_ID,item:undefined,issue:currentId===SUPPORT_ID?'selected':supportIssue}]:[])].sort((a,b)=>Number(!!a.issue)-Number(!!b.issue));
    const select = async (id: string) => { if (target && await command({ type: 'select', selection: { ...target, itemId: id } }) && window.innerWidth <= 1000) {
        onTarget(null);
        document.querySelector('.mp-formation')?.scrollIntoView({ block: 'start' });
    } };
    return <>
        <PageHeading eyebrow="D-ZONE / FORMATION" title="D-Zone" description="계역과 보유 장비를 확인하며 여러 덱을 편성합니다." action={<div className="mp-row mp-wrap"><button disabled={busy} onClick={()=>void deckImage(data,model.catalog.items,model.name,i=>imagePath(model,i)).then(blob=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='morimens-decks.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}).catch(e=>alert(String(e.message||e)))}>전체 덱 PNG</button><button className="mp-primary" disabled={busy || data.decks.length >= 100} onClick={async () => { if (await command({ type: 'add-deck' }))
        onDeck(data.next); }}>＋ 새 덱</button></div>}/>
        <div className="mp-deck-layout">
          <aside className="mp-deck-sidebar mp-panel">
            <div className="mp-row mp-between">
              <h2>내 덱</h2>
              <small>{data.decks.length}개</small>
            </div>
            <div className="mp-deck-list">
              {data.decks.map(d=><DeckName key={d.id} deck={d} list selected={deck.id===d.id} command={command} onSelect={()=>{if(deck.id!==d.id){onDeck(d.id);onTarget({deckId:d.id,index:0,slot:0,kind:'character'});}}}/>)}
            </div>
          </aside>
          <section className="mp-panel mp-formation">
            <div className="mp-row mp-between mp-wrap">
              <div>

                <DeckName key={deck.id} deck={deck} command={command}/>
              </div>
              <details className="mp-more">
                <summary aria-label="덱 관리" title="더보기"><span aria-hidden="true">···</span></summary>
                <div>
                  <button onClick={() => { const n = window.prompt('덱 이름', deck.name); if (n?.trim())
        void command({ type: 'rename-deck', id: deck.id, name: n }); }}>이름 변경</button>
                  <button onClick={async () => { if (await command({ type: 'clone-deck', id: deck.id }))
        onDeck(data.next); }}>복제</button>
                  <button onClick={() => { void command({ type: 'clear-deck', id: deck.id, confirmed: true }); }}>편성 비우기</button>
                  <button className="mp-danger" disabled={data.decks.length <= 5} onClick={() => { if (window.confirm('이 덱을 삭제할까요?'))
        void command({ type: 'delete-deck', id: deck.id, confirmed: true }); }}>삭제</button>
                </div>
              </details>
            </div>
            {issues.length > 0 && <p className="mp-warning">현재 편성에 확인이 필요한 항목 {issues.length}개 · 기존 기록은 유지됩니다.</p>}
            <div className="mp-members">
              {deck.characters.map((m, i) => <article className={'mp-member'+(m.id===SUPPORT_ID?' is-support':'')} key={i}>
                <div className="mp-member-tools">

                  {m.id && <button className="mp-plain mp-member-clear" aria-label={`${i + 1}번 슬롯 비우기`} onClick={() => { void command({ type: 'clear-member', id: deck.id, index: i }); }}>×</button>}
                </div>
                <button className="mp-portrait" aria-label={`${i + 1}번 각성체 선택`} onClick={() => onTarget({ deckId: deck.id, index: i, slot: 0, kind: 'character' })}>
                  <Thumb model={model} item={m.id ? model.catalog.items[m.id] : undefined} size={146} wide support={m.id===SUPPORT_ID}/>
                  <span className="mp-portrait-caption">
                    <strong>
                      {m.id ? name(m.id) : '각성체 선택'}
                    </strong>
                    <small>
                      {m.id === SUPPORT_ID ? '조력' : m.id ? `${characterMeta(model, m.id)} · 계령 ${data.inventory[m.id]?.exalt ?? 0}` : ''}
                    </small>
                  </span>
                </button>
                <div className="mp-wheels">
                  {m.wheels.map((id, j) => <div className="mp-wheel-cell" key={j}>{id&&<button className="mp-plain mp-wheel-clear" aria-label={`${i+1}번 명륜 ${j+1} 해제`} onClick={()=>void command({type:'clear-equipment',deckId:deck.id,kind:'wheel',index:i,slot:j})}>×</button>}<EffectTooltip key={j} model={model} data={data} item={id?model.catalog.items[id]:undefined}><button aria-label={`${i + 1}번 각성체 명륜 ${j + 1} 선택`} className="mp-wheel-slot" disabled={m.id === SUPPORT_ID} onClick={() => onTarget({ deckId: deck.id, index: i, slot: j, kind: 'wheel' })}>
                    <Thumb model={model} item={id ? model.catalog.items[id] : undefined} size={70} blocked={m.id===SUPPORT_ID}/>
                    <span>
                      <b>
                        {m.id===SUPPORT_ID?'장착 불가':id ? name(id) : '명륜 선택'}
                      </b>
                      <small>
                        {m.id===SUPPORT_ID?'':id ? wheelOption(model,id) : '미장착'}
                      </small>
                    </span>
                  </button></EffectTooltip></div>)}
                </div>
              </article>)}
            </div>
            <div className="mp-key-row">
              <button className="mp-key-slot" onClick={() => onTarget({ deckId: deck.id, index: 0, slot: 0, kind: 'key' })}>
                <Thumb model={model} item={deck.key ? model.catalog.items[deck.key] : undefined} size={44}/>
                <span>
                  {deck.key ? name(deck.key) : '은열쇠 선택'}
                </span>
                <span aria-hidden="true">⌄</span>
              </button>
              {deck.key&&<button className="mp-plain" aria-label="은열쇠 해제" onClick={()=>void command({type:'clear-equipment',deckId:deck.id,kind:'key',index:0,slot:0})}>×</button>}
            </div>
          </section>
          <aside className="mp-panel mp-picker">
            <div className="mp-row mp-between">
              <h2>
                {target ? `${chosen === 'character' ? '각성체' : chosen === 'wheel' ? '명륜' : '은열쇠'} 일람` : '각성체 일람'}
              </h2>
              {target && <button className="mp-plain" aria-label="후보 닫기" onClick={() => onTarget(null)}>닫기</button>}
            </div>
            {chosen==='character'&&<div className="mp-realm-tabs" role="group" aria-label="계역 필터">{[['all','전체'],...Object.entries(REALMS)].map(([key,label])=><button key={key} aria-pressed={realm===key} onClick={()=>onRealm(key)}>{label}</button>)}</div>}
            <div className="mp-picker-search"><input aria-label="후보 검색" placeholder="이름 검색" value={query} onChange={e=>onQuery(e.currentTarget.value)}/>{chosen==='wheel'&&<select aria-label="명륜 주 옵션 필터" value={wheelFilter} onChange={e=>onWheelFilter(e.currentTarget.value)}><option value="all">전체 옵션</option>{Object.entries(STAT_NAMES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>}</div>
            {!target ? <div className="mp-empty">왼쪽 편성 슬롯을 선택해 주세요.</div> : <div className={"mp-candidates mp-tiles mp-tiles-"+chosen}>
              {candidateRows.map(({id,item,issue})=>{const conflict=issue?conflictText(id,issue):'';const deckName=usageConflict(data,{...target,itemId:id})?.deckName;return <EffectTooltip key={id} model={model} data={data} item={item} disabled={busy||!!issue}><button className={'mp-candidate mp-ribbon-candidate'+(chosen==='character'?' mp-character-candidate':'')+(id===SUPPORT_ID?' mp-support-candidate':'')} disabled={busy||!!issue} onClick={()=>void select(id)}><span className="mp-candidate-art"><Thumb model={model} item={item} support={id===SUPPORT_ID} size={90}/>{issue&&<span className={'mp-conflict-ribbon reason-'+issue} title={deckName}>{conflict}</span>}</span><span className="mp-candidate-meta"><b>{id===SUPPORT_ID?'조력 각성체':model.name(item!)}</b><small>{id===SUPPORT_ID?'조력':chosen==='character'?characterMeta(model,id):chosen==='wheel'?wheelOption(model,id):''}</small></span></button></EffectTooltip>;})}
            </div>}
          </aside>
        </div>
      </>;
}

export class DeckPreview extends React.Component<Omit<React.ComponentProps<typeof DeckContent>,'wheelFilter'|'onWheelFilter'>,{wheelFilter:string}>{state={wheelFilter:'all'};render(){return <DeckContent {...this.props} wheelFilter={this.state.wheelFilter} onWheelFilter={wheelFilter=>this.setState({wheelFilter})}/>;}}
