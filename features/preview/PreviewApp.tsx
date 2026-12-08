'use client';
import React from 'react';
import {SimulatorPage} from '../simulator/SimulatorPage.tsx';
import {OtherCodex,CodexTabs} from './OtherCodex.tsx';
import type {CodexKind} from './OtherCodex.tsx';
import {StoragePanel} from './StoragePanel.tsx';
import type {SimMode} from '../../lib/planner/domain/simulator/session.ts';
import {sharesExalt,ownedExalt} from '../../lib/planner/domain/shared-exalt.ts';
import type { Json, PlannerV4, Preset, Progression } from '../../lib/planner/domain/types.ts';
import type { Selection } from '../../lib/planner/domain/deck-rules.ts';
import type { Command } from '../../lib/planner/storage/commands.ts';
import type { Snapshot } from '../../lib/planner/storage/repository.ts';
import { loadPreviewModel, defaultProgression } from './model.ts';
import type { PreviewModel } from './model.ts';
import { DeckPreview } from './DeckPreview.tsx';
import { InventoryPreview } from './CharacterPreview.tsx';
import type { GrowthEdit } from './CharacterPreview.tsx';
import { CovenantPreview } from './CovenantPreview.tsx';
import { TermTooltipLayer } from './shared.tsx';
import { AutoSaveController } from './AutoSaveController.ts';
import { parsePreviewRoute, previewHash } from './navigation.ts';
import type { Page, PreviewRoute, CollectionKind } from './navigation.ts';
type Target = Omit<Selection, 'itemId'>;
interface State {
    model: PreviewModel | null;
    snapshot: Snapshot | null;
    page: Page;
    actorId: string;
    deckId: number;
    target: Target | null;
    deckQuery: string;
    levels: Record<string, number>;
    presetId: string;
    partIndex: number;
    guidePart: number;
    guideLevel: number;
    presetQuery: string;
    presetSetFilter:string;
    message: string;
    error: boolean;
    loadingError: string;
    inventoryDetail?: boolean;
    inventoryKind: CollectionKind;
    codexDetail: boolean;
    codexQuery: string;
    deckRealm:string;
    codexRealm:string;
    codexKind:CodexKind;
    codexItemId?:string;
    simMode:SimMode;
    simActorId?:string;
    theme:'light'|'dark';
}
const pages: [
    Page,
    string
][] = [['deck', 'D-Zone'], ['inventory', '도감 · 보유'], ['covenant', '비밀계약'], ['sim','스탯 시뮬레이터']];
export default class PreviewApp extends React.Component<{
    loadModel?: () => Promise<PreviewModel>;
    operational?:boolean;
}, State> {
    state: State = { model: null, snapshot: null, page: 'deck', actorId: 'c1', deckId: 1, target: { deckId: 1, kind: 'character', index: 0, slot: 0 }, deckQuery: '', levels: {}, presetId: 'preview-preset-1', partIndex: 1, guidePart: 1, guideLevel: 12, presetQuery: '', presetSetFilter:'all', message: '', error: false, loadingError: '', inventoryKind:'character', codexDetail:false, codexQuery:'',deckRealm:'all',codexRealm:'all',codexKind:'character',simMode:'owned',theme:typeof window!=='undefined'&&window.localStorage?.getItem('morimens-theme')==='dark'?'dark':'light' };
    private toggleTheme = () => { this.setState(s => { const next = s.theme === 'dark' ? 'light' : 'dark'; try { window.localStorage.setItem('morimens-theme', next); } catch {} return { theme: next }; }); };
    private unsubscribe?: () => void;
    private mounted = false;
    private autosave?: AutoSaveController;
    private beforeUnload = (e:BeforeUnloadEvent)=>{if(this.autosave?.dirty){e.preventDefault();e.returnValue="";}};
    componentDidMount() { this.mounted = true; window.addEventListener("beforeunload",this.beforeUnload); window.addEventListener("popstate",this.onHistory); window.addEventListener("hashchange",this.onHistory); this.previousScrollRestoration=window.history.scrollRestoration;window.history.scrollRestoration="manual";window.addEventListener("scroll",this.recordScroll,{passive:true});this.applyRoute(parsePreviewRoute(window.location.hash)); void this.start(); }
    componentWillUnmount() { this.mounted = false; this.unsubscribe?.(); this.autosave?.dispose(); this.state.model?.dispose?.(); window.removeEventListener("beforeunload",this.beforeUnload); window.removeEventListener("popstate",this.onHistory); window.removeEventListener("hashchange",this.onHistory);window.removeEventListener("scroll",this.recordScroll);window.history.scrollRestoration=this.previousScrollRestoration; }
    async start() { try {
        const model = await (this.props.loadModel ?? loadPreviewModel)();
        if (!this.mounted){model.dispose?.();return;}
        this.unsubscribe?.();
        this.state.model?.dispose?.();
        this.autosave?.dispose();
        this.autosave = new AutoSaveController(model.repository,()=>{if(this.mounted)this.forceUpdate();},message=>{if(this.mounted)this.setState({message,error:!!message});});
        this.unsubscribe = model.repository.subscribe(() => this.setState({ snapshot: model.repository.getSnapshot() }));
        this.setState({ model, snapshot: model.repository.getSnapshot(), loadingError: model.repository.getSnapshot().confirmed?'':'저장된 개인 기록을 불러오지 못했습니다. 기존 원문 데이터는 그대로 보존됩니다.' });
    }
    catch (e) {
        if (this.mounted)
            this.setState({ loadingError: e instanceof Error ? e.message : String(e) });
    } }
    private lastHash = '';
    private scrollPositions=new Map<string,number>();
    private recordScroll=()=>this.scrollPositions.set(this.lastHash,window.scrollY);
    private previousScrollRestoration:ScrollRestoration='auto';
    private onHistory = () => { const hash=window.location.hash; if(hash===this.lastHash)return; void this.autosave?.flushAll();this.applyRoute(parsePreviewRoute(hash),true); };
    private applyRoute = (r:PreviewRoute,restore=false) => {
        this.lastHash=window.location.hash;
        const scrollTop=restore?this.scrollPositions.get(this.lastHash)??0:0;
        this.setState(prev=>({...prev,page:r.page,
          inventoryDetail:r.page==='inventory'&&!!r.actorId, inventoryKind:r.page==='inventory'?r.kind:prev.inventoryKind,
          codexDetail:r.page==='codex'&&!!r.actorId,codexKind:r.page==='codex'?r.kind??'character':prev.codexKind,codexItemId:r.page==='codex'?r.itemId:prev.codexItemId,
          actorId:(r.page==='inventory'||r.page==='codex')&&r.actorId?r.actorId:prev.actorId,
          levels:r.page==='codex'&&r.actorId===prev.actorId?prev.levels:{},
          deckId:r.page==='deck'?r.deckId:prev.deckId,
          target:r.page==='deck'?{deckId:r.deckId,kind:'character',index:0,slot:0}:prev.target,
          deckQuery:r.page==='deck'?'':prev.deckQuery,
          presetId:r.page==='covenant'&&r.presetId?r.presetId:prev.presetId,
          simMode:r.page==='sim'?r.mode:prev.simMode,simActorId:r.page==='sim'?r.actorId:prev.simActorId,
          partIndex:r.page==='covenant'?0:prev.partIndex, guidePart:r.page==='covenant'?0:prev.guidePart
        }),()=>window.scrollTo(0,scrollTop));
    };
    private go = (r:PreviewRoute) => {void this.autosave?.flushAll();this.recordScroll();const hash=previewHash(r);if(window.location.hash!==hash)window.history.pushState(null,'',hash);this.applyRoute(r);};
    navigate = (page:Page) => { if(page==='deck')this.go({page,deckId:this.state.deckId});else if(page==='inventory')this.go({page,kind:this.state.inventoryKind});else if(page==='codex')this.go(this.state.codexKind==='character'?{page}:{page,kind:this.state.codexKind});else if(page==='sim')this.go({page,mode:this.state.simMode,actorId:this.state.simActorId});else this.go({page,presetId:this.state.presetId}); };
    actor = (actorId:string) => {if(this.state.page==='inventory')this.go({page:'inventory',kind:'character',actorId});else this.go({page:'codex',actorId});};
    preset = (presetId:string) => this.go({page:'covenant',presetId});
    openSimulator = (actorId:string, owned:boolean) => this.go({page:'sim', mode:owned?'owned':'virtual', actorId});
    command = (command:Command):Promise<boolean> => this.autosave?.command(command) ?? Promise.resolve(false);
    stage = (key:string,value:Json,command:Command,delay=500)=>this.autosave?.stage(key,value,command,delay);
    discard = (_key:string)=>{};
    exportPending = ()=>{const raw=this.autosave?.exportPending();if(!raw)return;const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='morimens-unsaved.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
    render() {
        const { model, snapshot, page, actorId, deckId, target, deckQuery, levels, presetId, partIndex, guidePart, guideLevel, presetQuery, message, error, loadingError } = this.state;
        const data = snapshot?.confirmed;
        if(model&&snapshot&&!data&&this.props.operational)return <main className="mori-preview mp-page"><StoragePanel model={model} snapshot={snapshot}/></main>;
        if (!model || !snapshot || !data)
            return <main className="mori-preview mp-loading">
        <div className="mp-panel">
          <div className="mp-eyebrow">{this.props.operational ? 'MORIMENS' : 'MORIMENS / PREVIEW'}</div>
          <h1>
            {loadingError ? '데이터 불러오기 실패' : '게임 데이터 확인 중'}
          </h1>
          <p>
            {loadingError || '카탈로그 데이터를 불러오고 있습니다.'}
          </p>
          {loadingError && <button className="mp-primary" onClick={() => { this.setState({ loadingError: '' }); void this.start(); }}>다시 시도</button>}
        </div>
      </main>;
        const validActor=model.catalog.items[actorId]?.kind==='character';
        const id = model.catalog.items[actorId]?.kind === 'character' ? actorId : Object.values(model.catalog.items).find(i => i.kind === 'character')!.id;
        const progression = defaultProgression(model.catalog,id,data.inventory[id]?.progression);
        const growthKey = 'progression:' + id, noteKey = 'note:' + id;
        const growthDraft = this.autosave?.value(growthKey);
        const exaltKey=(itemId:string)=>sharesExalt(itemId)?'shared-exalt:ramona':'exalt:'+itemId;
        const pendingExalt=(itemId:string)=>this.autosave?.value(exaltKey(itemId)) as number|undefined;
        const setExalt=(itemId:string,value:number)=>this.stage(exaltKey(itemId),value,{type:'set-exalt',id:itemId,value});
        const edit:GrowthEdit = {progression:growthDraft?growthDraft as unknown as Progression:progression,exalt:pendingExalt(id)??ownedExalt(data,id)};
        const selected = data.covenants.presets.find(p => p.id === presetId) || data.covenants.presets[0];
        const pk = selected ? 'preset:' + selected.id : '';
        const pd = this.autosave?.value(pk);
        const p = pd ? pd as unknown as Preset : selected;
        const noteDraft = this.autosave?.value(noteKey);
        const note = noteDraft !== undefined ? String(noteDraft) : data.notes[id] || '';
        const busy = snapshot.status === 'saving';
        const dirty = !!this.autosave?.dirty;
        const showArchive = page === 'inventory' || (page === 'codex' && this.state.codexKind !== 'covenant');
        const showCovenant = page === 'covenant' || (page === 'codex' && this.state.codexKind === 'covenant');
        const archiveKind: CollectionKind = page === 'codex' && (this.state.codexKind === 'wheel' || this.state.codexKind === 'key') ? this.state.codexKind : this.state.inventoryKind;
        const noteFor = (itemId: string) => String(this.autosave?.value('note:' + itemId) ?? data.notes[itemId] ?? '');
        const onNoteFor = (itemId: string, value: string) => this.stage('note:' + itemId, value, { type: 'set-note', id: itemId, value });
        const isCurrentTab = (key: Page) => (key === 'inventory' && showArchive) || (key === 'covenant' && showCovenant) || page === key;
        return <div className="mori-preview" data-theme={this.state.theme}>
        <a className="mp-skip-link" href="#mp-main">본문으로 건너뛰기</a>
        <header className="mp-header"><nav aria-label="메인 메뉴">{pages.map(([key,label])=><button key={key} aria-current={isCurrentTab(key)?'page':undefined} className={isCurrentTab(key)?'is-current':''} onClick={()=>this.navigate(key)}>{label}</button>)}</nav><div className="mp-header-actions"><span className={'mp-save-status'+(busy||dirty?' is-dirty':'')} aria-live="polite">{busy?'저장 중…':dirty?'변경 사항 저장 중…':'저장됨'}</span><button type="button" className="mp-theme-toggle" aria-label={this.state.theme==='dark'?'라이트 모드로 전환':'다크 모드로 전환'} onClick={this.toggleTheme}>{this.state.theme==='dark'?'☀ 라이트':'☾ 다크'}</button></div></header>
        <main className="mp-page" id="mp-main" tabIndex={-1}>
          {message && <p role="status" className={'mp-feedback ' + (error ? 'mp-warning mp-error' : '')}>
            <span>{message}</span> {error&&<button onClick={()=>void this.autosave?.flushAll()}>다시 저장</button>} {error&&this.autosave?.dirty&&<button onClick={this.exportPending}>입력값 내보내기</button>}
          </p>}
          {snapshot.archiveHealth.status === 'degraded' && <p role="alert" className="mp-warning">보관 자료 일부가 누락되었거나 손상되어 완전한 백업을 생성할 수 없습니다.</p>}
          {page === 'deck' && <DeckPreview model={model} data={data} deckId={deckId} onDeck={v => this.go({page:'deck',deckId:v})} target={target&&!data.decks.some(d=>d.id===target.deckId)?(data.decks[0]?{deckId:data.decks[0].id,kind:'character',index:0,slot:0}:null):target} onTarget={v => this.setState({ target: v, deckQuery: '',deckRealm:'all' }, () => { if (v && window.innerWidth <= 1000)
            document.querySelector('.mp-picker')?.scrollIntoView({ block: 'start' }); })} realm={this.state.deckRealm} onRealm={v=>this.setState({deckRealm:v})} query={deckQuery} onQuery={v => this.setState({ deckQuery: v })} command={this.command} onCodex={v => this.go({page:'codex',actorId:v})} busy={busy}/>} 
          {showArchive && <InventoryPreview startDetail={(this.state.inventoryDetail || (page === 'codex' && this.state.codexDetail)) && validActor} startItemId={page === 'codex' ? this.state.codexItemId : undefined} startCodexMode={page === 'codex'} kind={archiveKind} onKind={kind=>this.go({page:'inventory',kind})} onBack={()=>this.go({page:'inventory',kind:'character'})} wheelValue={pendingExalt} onWheel={setExalt} model={model} data={data} id={id} onActor={actorId=>this.go({page:'inventory',kind:'character',actorId})} edit={edit} onEdit={v => {if(v.exalt!==edit.exalt)setExalt(id,v.exalt);if(JSON.stringify(v.progression)!==JSON.stringify(edit.progression))this.stage(growthKey,v.progression as unknown as Json,{type:"set-progression",id,value:v.progression});}} onSave={()=>{}} onDiscard={() => this.discard(growthKey)} onCodex={() => this.go({page:'codex',actorId:id})} onSimulator={()=>this.openSimulator(id,!!data.inventory[id]?.owned)} noteFor={noteFor} onNoteFor={onNoteFor} command={this.command} busy={busy} dirty={!!growthDraft}/>} 
          {page === 'sim' && <SimulatorPage model={model} data={data} mode={this.state.simMode} actorId={this.state.simActorId} onNavigate={(mode,actorId)=>this.go({page:'sim',mode,actorId})} onEditOwned={actorId=>this.go({page:'inventory',kind:'character',actorId})} onOpenCovenant={presetId=>this.go({page:'covenant',presetId})} operational={!!this.props.operational}/>}
          {showCovenant && <CovenantPreview model={model} data={data} presetId={selected?.id || ''} preset={p} onPreset={this.preset} onEdit={v=>{if(data.bonds[v.id]&&v.status!=='owned'&&!window.confirm('보유 상태를 변경하면 기존 결속이 해제됩니다. 계속할까요?'))return;this.stage(pk,v as unknown as Json,{type:'update-preset',preset:v,confirmed:true});}} onSave={()=>{}} onDiscard={() => this.discard(pk)} command={this.command} partIndex={partIndex} onPart={v => this.setState({ partIndex: v, guidePart: v })} guidePart={guidePart} onGuidePart={v => this.setState({ guidePart: v })} guideLevel={guideLevel} onGuideLevel={v => this.setState({ guideLevel: v })} query={presetQuery} onQuery={v => this.setState({ presetQuery: v })} setFilter={this.state.presetSetFilter} onSetFilter={v=>this.setState({presetSetFilter:v})} dirty={!!pd} busy={busy} viewMode={page==='codex'&&this.state.codexKind==='covenant'?'codex':'presets'} onViewMode={m=>this.go(m==='codex'?{page:'codex',kind:'covenant'}:{page:'covenant',presetId:this.state.presetId})} codexItemId={this.state.codexItemId} onCodexItem={itemId=>this.go({page:'codex',kind:'covenant',itemId})} codexNote={noteFor(this.state.codexItemId||'')} onCodexNote={v=>{const cid=this.state.codexItemId;if(cid)onNoteFor(cid,v);}}/>}
          {this.props.operational&&<details className="mp-settings"><summary>백업 설정</summary><StoragePanel model={model} snapshot={snapshot} flush={()=>this.autosave?.flushAll()??Promise.resolve()}/></details>}
        </main>
        <nav className="mp-mobile-nav" aria-label="모바일 메뉴">{pages.map(([key,label])=><button key={key} aria-current={isCurrentTab(key)?'page':undefined} className={isCurrentTab(key)?'is-current':''} onClick={()=>this.navigate(key)}>{label}</button>)}<button type="button" className="mp-mobile-theme" aria-label={this.state.theme==='dark'?'라이트 모드로 전환':'다크 모드로 전환'} onClick={this.toggleTheme}>{this.state.theme==='dark'?'☀':'☾'}</button></nav>
        <TermTooltipLayer />
      </div>;
    }
}
