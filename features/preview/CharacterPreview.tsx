import {orderCharacters} from '../../lib/planner/domain/character-order.ts';
import React from 'react';
import type { EffectNode, Item, PlannerV4, Progression, StatId } from '../../lib/planner/domain/types.ts';
import type { GrowthDescriptor } from '../../lib/planner/domain/growth.ts';
import { describeGrowth } from '../../lib/planner/domain/growth.ts';
import { actorForUI } from '../../lib/planner/domain/catalog.ts';
import type { Command } from '../../lib/planner/storage/commands.ts';
import { actorEffects, characterMeta, actorType, wheelOption, FAMILIES, FAMILY_NAMES, REALMS, SLOT_NAMES, SKILL_ORDER, STAT_NAMES } from './model.ts';
import type { PreviewModel } from './model.ts';
import { Effect, EffectDescription, ModalDialog, PageHeading, Selector, StepSlider, Thumb } from './shared.tsx';
import { upgradePresentation } from './upgrade-presentation.ts';
import type { CollectionKind } from './navigation.ts';
import {InventoryItemDialog} from './InventoryItemDialog.tsx';
export type GrowthEdit = {
  progression: Progression;
  exalt: number;
};
const ordered = (rows: EffectNode[], order: string[], key: 'slot' | 'family') => [...rows].sort((a, b) => (order.indexOf(a[key] || '') < 0 ? 99 : order.indexOf(a[key] || '')) - (order.indexOf(b[key] || '') < 0 ? 99 : order.indexOf(b[key] || '')));
const defaultLevel = (d: GrowthDescriptor) => d.type === 'leveled' ? d.lockedLevel ?? d.min : undefined;
const actualLevel = (row: EffectNode, data: PlannerV4, id: string) => data.inventory[id]?.progression?.[row.kind === 'talent' ? 'talents' : 'skills'][row.id || '']?.value;

function Profile({ model, data, id, editing = false }: { model: PreviewModel; data: PlannerV4; id: string; editing?: boolean }) {
  const item = model.catalog.items[id], actor = actorForUI(model.catalog, id), entry = data.inventory[id];
  return <div className="mp-profile mp-panel">
    <Thumb model={model} item={item} size={120} wide />
    <div className="mp-profile-info">
      <div className="mp-row mp-wrap">
        <span className={`mp-realm-badge is-${item.realm || ''}`}>{REALMS[item.realm || ''] || item.realm}</span>
        <small>{String(actor?.rarity || item.rarity || '')} · {actorType(model, id)}</small>
      </div>
      <h2>{model.name(item)}</h2>
      <small>{actor?.name || item.name}</small>
      <div className="mp-profile-stats">
        <div><small>보유 상태</small><b>{entry?.owned ? '보유 중' : '미보유'}</b></div>
        <div><small>실제 레벨</small><b>{entry?.owned ? entry.progression?.level ?? 1 : '—'}</b></div>
        <div><small>실제 계령</small><b>{entry?.owned ? `${entry.exalt}/15` : '—'}</b></div>
      </div>
      {!editing && <small>아래 레벨 조절은 도감 열람용이며 보유 기록에는 반영되지 않습니다.</small>}
    </div>
  </div>;
}



function UpgradeEffects({ model, row, level, levelFor }: { model: PreviewModel; row: EffectNode; level?: number; levelFor?: (r: EffectNode) => number | undefined }) {
  if (!row.upgrades?.length || (row.family === 'soulforge_aptitude' && level === 0)) return null;
  return <div className="mp-upgrades" aria-label="강화 효과">{row.upgrades.map(u => {
    const result = upgradePresentation(row, u, model.catalog), source = result.source;
    const label = source ? `${source.slot ? SLOT_NAMES[source.slot] || source.slot : source.family ? FAMILY_NAMES[source.family] || source.family : ''} · ${model.effectName(source)}`.replace(/^ · /, '') : '강화 효과';
    const effective = result.linked && source ? levelFor?.(source) : level;
    return <div className="mp-patch" key={u.id}><h4>{label}</h4>
      {result.row && <EffectDescription model={model} row={result.row} level={effective} parent={result.parent} templateOwner={result.templateOwner} />}
      {result.keywords.length > 0 && <Effect model={model} text={result.keywords.map(k => { const term = model.effectTerms?.[k.id] || model.effectTerms?.[k.id.replace(/^mechanic\./, '')] || ({ 'mechanic.retain': '유지', 'mechanic.prepare': '준비' } as Record<string, string>)[k.id] || k.id; return term + (k.value !== undefined ? ' ' + k.value : ''); }).join(' · ')} />}
      {!result.row && !result.keywords.length && <small>연결된 효과</small>}
    </div>;
  })}</div>;
}

function EffectBlock({ model, row, level, change, allowSlider = true, referenceLevel, levelFor }: { model: PreviewModel; row: EffectNode; level?: number; change?: (n: number) => void; allowSlider?: boolean; referenceLevel?: number; levelFor?: (r: EffectNode) => number | undefined }) {
  const d = describeGrowth(row, model.catalog), actual = d.type === 'leveled' ? (d.lockedLevel ?? level ?? d.min) : d.type === 'dependent-effect' ? referenceLevel : undefined;
  return <article className="mp-effect-block">
    <div>
      <small>{row.family ? FAMILY_NAMES[row.family] || row.family : SLOT_NAMES[row.slot || ''] || row.slot}</small>
      <h3>{model.effectName(row)}</h3>
    </div>
    {d.type === 'leveled' && allowSlider && change && <StepSlider label="레벨" ariaLabel={`${model.effectName(row)} 레벨`} min={d.min} max={d.max} value={actual ?? d.min} locked={d.lockedLevel !== undefined} onChange={n => n !== null && change(n)} compact />}
    <EffectDescription model={model} row={row} level={actual} />
    <UpgradeEffects model={model} row={row} level={actual} levelFor={levelFor} />
  </article>;
}

export function CodexPreview({ model, data, id, onActor, levels, onLevels, onInventory, onSimulator, note, onNote, onBack }: {
  model: PreviewModel;
  data: PlannerV4;
  id: string;
  onActor: (id: string) => void;
  levels: Record<string, number>;
  onLevels: (levels: Record<string, number>) => void;
  onInventory: () => void;
  onSimulator?: () => void;
  note: string;
  onNote: (v: string) => void;
  onSaveNote: () => void;
  busy: boolean;
  noteDirty: boolean;
  onBack: () => void;
}) {
  const rows = actorEffects(model.catalog, id), talents = ordered(rows.filter(r => r.kind === 'talent'), FAMILIES, 'family'), skills = ordered(rows.filter(r => r.kind === 'skill'), SKILL_ORDER, 'slot'), enlightens = ordered(rows.filter(r => r.kind === 'enlighten' && r.slot !== 'OverExalt'), ['E1', 'E2', 'E3', 'AbsoluteAxiom'], 'slot');
  const change = (row: EffectNode, n: number) => onLevels({ ...levels, [row.id!]: n });
  const ref = (r: EffectNode) => { const d = describeGrowth(r, model.catalog); if (d.type !== 'dependent-effect' || d.sourceIds.length !== 1) return undefined; const src = model.catalog.records[d.sourceIds[0]]; return levels[d.sourceIds[0]] ?? (src ? defaultLevel(describeGrowth(src, model.catalog)) : undefined); };
  const levelFor = (r: EffectNode) => { const d = describeGrowth(r, model.catalog); return d.type === 'dependent-effect' ? ref(r) : d.type === 'leveled' ? levels[r.id!] ?? defaultLevel(d) : undefined; };
  const item = model.catalog.items[id];
  return <ModalDialog key={id} title={item ? model.name(item) : '각성체 도감'} className="mp-large-dialog" onClose={onBack}>
    <div className="mp-codex-layout">
      <aside className="mp-codex-nav mp-panel">
        <h3>목차</h3>
        {[['mp-talents', '공통 특성'], ['mp-passive', '고유 특성'], ['mp-skills', '스킬'], ['mp-enlighten', '계령 효과'], ['mp-note', '개인 메모']].filter(([key]) => key !== 'mp-passive' || talents.some(r => r.family === 'passive')).map(([key, label]) => <a key={key} href={'#' + key} onClick={e => { e.preventDefault(); document.getElementById(key)?.scrollIntoView({ block: 'start' }); }}>{label}</a>)}
        {data.inventory[id]?.owned && <button className="mp-plain" onClick={onInventory}>보유 정보 편집 ↗</button>}
        {onSimulator && <button className="mp-plain" onClick={onSimulator}>스탯 시뮬레이터 ↗</button>}
      </aside>
      <section className="mp-codex-content">
        <Profile model={model} data={data} id={id} />
        <div className="mp-codex-tools">
          <span className="mp-tag">열람용 미리보기</span>
          <button onClick={() => { const next = { ...levels }; rows.forEach(r => { const v = actualLevel(r, data, id); if (v !== undefined) next[r.id!] = v; }); onLevels(next); }} disabled={!data.inventory[id]?.owned}>보유 레벨 불러오기</button>
          <button className="mp-plain" onClick={() => onLevels({})}>미리보기 초기화</button>
        </div>
        <section className="mp-panel mp-codex-section" id="mp-talents">
          <h2>공통 특성</h2>
          <div className="mp-talent-grid">{talents.filter(r => r.family !== 'passive').map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={levelFor} level={levels[r.id!]} change={n => change(r, n)} />)}</div>
        </section>
        {talents.some(r => r.family === 'passive') && <section className="mp-panel mp-codex-section" id="mp-passive">
          <h2>고유 특성</h2>
          {talents.filter(r => r.family === 'passive').map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={levelFor} allowSlider={false} />)}
        </section>}
        <section className="mp-panel mp-codex-section" id="mp-skills">
          <div className="mp-row mp-between mp-wrap">
            <h2>스킬</h2>
            <button className="mp-plain" onClick={() => { const next = { ...levels }; skills.forEach(r => { if (describeGrowth(r, model.catalog).type === 'leveled') next[r.id!] = 6; }); onLevels(next); }}>모두 최대 레벨</button>
          </div>
          <div className="mp-skill-grid">{skills.filter(r => ['Strike', 'Defense', 'Skill1', 'Skill2'].includes(r.slot || '')).map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={levelFor} level={levels[r.id!]} change={n => change(r, n)} />)}</div>
          <div className="mp-wide-skills">{skills.filter(r => !['Strike', 'Defense', 'Skill1', 'Skill2', 'AbsoluteAxiom'].includes(r.slot || '')).map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={levelFor} level={levels[r.id!]} change={n => change(r, n)} />)}</div>
        </section>
        <section className="mp-panel mp-codex-section" id="mp-enlighten">
          <h2>계령 효과</h2>
          {enlightens.map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={levelFor} referenceLevel={ref(r)} allowSlider={false} />)}
        </section>
        <section className="mp-panel" id="mp-note">
          <h2>개인 메모</h2>
          <textarea aria-label="개인 메모" placeholder="각성체 운용 메모를 남겨 보세요." value={note} maxLength={10000} onChange={e => onNote(e.currentTarget.value)} />
        </section>
      </section>
    </div>
  </ModalDialog>;
}

export function CodexCollection({ model, query, onQuery, onActor, realm, onRealm }: { model: PreviewModel; query: string; onQuery: (s: string) => void; onActor: (id: string) => void; realm: string; onRealm: (s: string) => void }) {
  const items = orderCharacters(Object.values(model.catalog.items).filter(i => i.kind === 'character' && (realm === 'all' || i.realm === realm) && `${model.name(i)} ${i.name}`.toLowerCase().includes(query.trim().toLowerCase())), model.catalog);
  return <><PageHeading eyebrow="" title="각성체 도감" description="" /><section className="mp-panel mp-collection"><div className="mp-realm-tabs" role="group" aria-label="계역 필터">{[['all', '전체'], ...Object.entries(REALMS)].map(([key, label]) => <button key={key} aria-pressed={realm === key} onClick={() => onRealm(key)}>{label}</button>)}</div><div className="mp-collection-search"><input aria-label="도감 검색" placeholder="이름 검색" value={query} onChange={e => onQuery(e.currentTarget.value)} /></div><div className="mp-collection-grid mp-tiles-character">{items.map(i => <article className="mp-collection-tile" key={i.id}><button onClick={() => onActor(i.id)}><Thumb model={model} item={i} size={100} /><b>{model.name(i)}</b><small>{characterMeta(model, i.id)}</small></button></article>)}</div>{!items.length && <p className="mp-empty">검색 결과가 없습니다.</p>}</section></>;
}

class BulkWheelDialog extends React.Component<{ model: PreviewModel; data: PlannerV4; busy: boolean; onApply: (ids: string[]) => void; onClose: () => void }, { rarity: 'SR' | 'R'; selected: Set<string> }> {
  private dialog: HTMLDialogElement | null = null;
  constructor(props: { model: PreviewModel; data: PlannerV4; busy: boolean; onApply: (ids: string[]) => void; onClose: () => void }) {
    super(props);
    const initial = Object.values(props.model.catalog.items).filter(i => i.kind === 'wheel' && i.rarity === 'SR' && (!props.data.inventory[i.id]?.owned || props.data.inventory[i.id].exalt < 15)).map(i => i.id);
    this.state = { rarity: 'SR', selected: new Set(initial) };
  }
  componentDidMount() { this.dialog?.showModal(); }
  componentWillUnmount() { if (this.dialog?.open) this.dialog.close(); }
  private list = (rarity: 'SR' | 'R'): Item[] => Object.values(this.props.model.catalog.items).filter(i => i.kind === 'wheel' && i.rarity === rarity);
  private switchRarity = (rarity: 'SR' | 'R') => {
    const next = this.list(rarity).filter(i => !this.props.data.inventory[i.id]?.owned || this.props.data.inventory[i.id].exalt < 15).map(i => i.id);
    this.setState({ rarity, selected: new Set(next) });
  };
  render() {
    const { model, data, busy, onApply, onClose } = this.props, { rarity, selected } = this.state;
    const rows = this.list(rarity);
    const toggle = (id: string) => { const next = new Set(selected); if (next.has(id)) next.delete(id); else next.add(id); this.setState({ selected: next }); };
    return <dialog className="mp-item-dialog mp-bulk-wheel-dialog" aria-label="SR/R 명륜 일괄 등록" ref={n => { this.dialog = n; }} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mp-row mp-between"><h2>SR · R 명륜 일괄 등록 (계령 15)</h2><button className="mp-plain" aria-label="닫기" onClick={onClose}>×</button></div>
      <div className="mp-row mp-between mp-wrap">
        <div className="mp-collection-tabs" role="group" aria-label="명륜 등급 선택">
          {(['SR', 'R'] as const).map(r => <button key={r} aria-pressed={rarity === r} onClick={() => this.switchRarity(r)}>{r} 명륜</button>)}
        </div>
        <div className="mp-row">
          <button className="mp-plain" onClick={() => this.setState({ selected: new Set(rows.map(i => i.id)) })}>전체 선택</button>
          <button className="mp-plain" onClick={() => this.setState({ selected: new Set() })}>선택 해제</button>
        </div>
      </div>
      <div className="mp-bulk-wheel-list">
        {rows.map(i => {
          const owned = data.inventory[i.id]?.owned, exalt = data.inventory[i.id]?.exalt ?? 0;
          return <label key={i.id} className="mp-bulk-wheel-row">
            <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} />
            <Thumb model={model} item={i} size={32} />
            <span><b>{model.name(i)}</b><small>{wheelOption(model, i.id)} · {owned ? `보유 (계령 ${exalt})` : '미보유'}</small></span>
          </label>;
        })}
      </div>
      <div className="mp-row mp-between mp-wrap">
        <small>선택한 {selected.size}종을 보유 상태 및 계령 15로 등록합니다.</small>
        <div className="mp-row">
          <button onClick={onClose}>취소</button>
          <button className="mp-primary" disabled={busy || selected.size === 0} onClick={() => { onApply([...selected]); onClose(); }}>선택 항목 등록</button>
        </div>
      </div>
    </dialog>;
  }
}

type InventoryProps = {
  startDetail?: boolean;
  startItemId?: string;
  startCodexMode?: boolean;
  kind: CollectionKind;
  onKind: (kind: CollectionKind) => void;
  onBack: () => void;
  wheelValue: (id: string) => number | undefined;
  onWheel: (id: string, value: number) => void;
  model: PreviewModel;
  data: PlannerV4;
  id: string;
  onActor: (id: string) => void;
  edit: GrowthEdit;
  onEdit: (v: GrowthEdit) => void;
  onSave: () => void;
  onDiscard: () => void;
  onCodex: () => void;
  onSimulator?: () => void;
  noteFor?: (id: string) => string;
  onNoteFor?: (id: string, v: string) => void;
  command: (c: Command) => Promise<boolean>;
  busy: boolean;
  dirty: boolean;
};

export class InventoryPreview extends React.Component<InventoryProps, { query: string; realm: string; rarity: string; wheelStat: string; onlyOwned: boolean; codexView: boolean; detailId: string | null; bulkWheelOpen: boolean; previewLevels: Record<string, number>; detailTab: 'edit' | 'codex' }> {
  state = { query: '', realm: 'all', rarity: 'all', wheelStat: 'all', onlyOwned: false, codexView: false, detailId: this.props.startItemId ?? null as string | null, bulkWheelOpen: false, previewLevels: {} as Record<string, number>, detailTab: (this.props.startCodexMode ? 'codex' : 'edit') as 'edit' | 'codex' };
  componentDidUpdate(prev: InventoryProps) {
    if (prev.startItemId !== this.props.startItemId && this.props.startItemId) this.setState({ detailId: this.props.startItemId });
    if (prev.id !== this.props.id || prev.startCodexMode !== this.props.startCodexMode) {
      this.setState({ detailTab: this.props.startCodexMode ? 'codex' : 'edit', previewLevels: {} });
    }
  }
  render() {
    const { model, data, id, onActor, edit, onEdit, onSimulator, command, busy, noteFor, onNoteFor } = this.props;
    const rows = actorEffects(model.catalog, id), talents = ordered(rows.filter(r => r.kind === 'talent'), FAMILIES, 'family'), skills = ordered(rows.filter(r => r.kind === 'skill'), SKILL_ORDER, 'slot'), enlightens = ordered(rows.filter(r => r.kind === 'enlighten' && r.slot !== 'OverExalt'), ['E1', 'E2', 'E3', 'AbsoluteAxiom'], 'slot'), owned = data.inventory[id]?.owned;
    const { query, realm, rarity, wheelStat, onlyOwned, codexView, bulkWheelOpen, previewLevels, detailTab } = this.state;
    const { kind, onKind, onBack } = this.props;
    const listOnly = !this.props.startDetail;
    const effectiveTab: 'edit' | 'codex' = owned ? detailTab : 'codex';
    const previewRef = (r: EffectNode) => { const d = describeGrowth(r, model.catalog); if (d.type !== 'dependent-effect' || d.sourceIds.length !== 1) return undefined; const src = model.catalog.records[d.sourceIds[0]]; return previewLevels[d.sourceIds[0]] ?? (src ? defaultLevel(describeGrowth(src, model.catalog)) : undefined); };
    const previewLevelFor = (r: EffectNode) => { const d = describeGrowth(r, model.catalog); return d.type === 'dependent-effect' ? previewRef(r) : d.type === 'leveled' ? previewLevels[r.id!] ?? defaultLevel(d) : undefined; };
    const update = (row: EffectNode, d: GrowthDescriptor, n: number | null) => { if (!row.id || d.type !== 'leveled' || d.lockedLevel !== undefined) return; const field = row.kind === 'talent' ? 'talents' : 'skills', p = structuredClone(edit.progression); if (n === null) delete p[field][row.id]; else p[field][row.id] = { state: 'recorded', value: n }; onEdit({ ...edit, progression: p }); };
    const levelFor = (r: EffectNode): number | undefined => { const d = describeGrowth(r, model.catalog); if (d.type === 'dependent-effect' && d.sourceIds.length === 1) { const src = model.catalog.records[d.sourceIds[0]]; return src && describeGrowth(src, model.catalog).type === 'leveled' ? edit.progression[src.kind === 'talent' ? 'talents' : 'skills'][src.id!]?.value ?? defaultLevel(describeGrowth(src, model.catalog)) : undefined; } return d.type === 'leveled' ? d.lockedLevel ?? edit.progression[r.kind === 'talent' ? 'talents' : 'skills'][r.id!]?.value ?? d.min : undefined; };
    const growth = (r: EffectNode) => {
      const d = describeGrowth(r, model.catalog);
      if (d.type !== 'leveled') return <div key={r.id} className="mp-skill-pop"><details><summary>{model.effectName(r)}</summary><EffectDescription model={model} row={r} /></details><div className="mp-hover-effect"><EffectDescription model={model} row={r} /></div><UpgradeEffects model={model} row={r} level={levelFor(r)} levelFor={levelFor} /></div>;
      const field = r.kind === 'talent' ? 'talents' : 'skills';
      return <div className="mp-growth-row" key={r.id}>
        <small>{r.family ? FAMILY_NAMES[r.family] : SLOT_NAMES[r.slot || ''] || r.slot}</small>
        <div className="mp-skill-pop"><details><summary>{model.effectName(r)}</summary><EffectDescription model={model} row={r} level={d.lockedLevel ?? edit.progression[field][r.id!]?.value ?? d.min} /></details><div className="mp-hover-effect"><EffectDescription model={model} row={r} level={d.lockedLevel ?? edit.progression[field][r.id!]?.value ?? d.min} /></div></div>
        <StepSlider label="레벨" ariaLabel={model.effectName(r)} min={d.min} max={d.max} value={d.lockedLevel ?? edit.progression[field][r.id!]?.value ?? d.min} locked={d.lockedLevel !== undefined} nullable onChange={n => update(r, d, n)} />
        <UpgradeEffects model={model} row={r} level={levelFor(r)} levelFor={levelFor} />
      </div>;
    };

    const visibleItems = orderCharacters(Object.values(model.catalog.items).filter(i => {
      if (i.kind !== kind) return false;
      if (onlyOwned && !data.inventory[i.id]?.owned) return false;
      if (kind === 'character' && realm !== 'all' && i.realm !== realm) return false;
      if (kind === 'wheel' && rarity !== 'all' && i.rarity !== rarity) return false;
      if (kind === 'wheel' && wheelStat !== 'all' && wheelOption(model, i.id) !== STAT_NAMES[wheelStat as StatId]) return false;
      return `${model.name(i)} ${i.name}`.toLowerCase().includes(query.trim().toLowerCase());
    }), model.catalog);

    const actorItem = model.catalog.items[id];
    const actorSourceId = actorItem?.sourceId;
    const relatedWheels = actorSourceId ? Object.values(model.catalog.items).filter(w => w.kind === 'wheel' && model.catalog.records[w.sourceId || '']?.ownerAwakenerId === actorSourceId) : [];
    return <>
      <PageHeading eyebrow="" title="도감 · 보유" description="" />
      <div className="mp-inventory-layout">
        <section className="mp-panel mp-collection">
          <div className="mp-collection-tabs" role="group" aria-label="항목 종류">
            {([['character', '각성체'], ['wheel', '명륜'], ['key', '은열쇠']] as const).map(([k, label]) => <button key={k} aria-pressed={kind === k} onClick={() => { this.setState({ query: '', realm: 'all', rarity: 'all', wheelStat: 'all', detailId: null }); onKind(k); }}>{label}</button>)}
          </div>
          {kind === 'character' && <div className="mp-realm-tabs" role="group" aria-label="계역 필터">{[['all', '전체'], ...Object.entries(REALMS)].map(([key, label]) => <button key={key} aria-pressed={realm === key} onClick={() => this.setState({ realm: key })}>{label}</button>)}</div>}
          <div className="mp-filter-bar">
            <input aria-label="목록 검색" placeholder="이름 검색" value={query} onChange={e => this.setState({ query: e.currentTarget.value })} />
            {kind === 'wheel' && <>
              <select aria-label="명륜 등급 필터" value={rarity} onChange={e => this.setState({ rarity: e.currentTarget.value })}><option value="all">전체 등급</option>{['SSR', 'SR', 'R', 'N'].map(r => <option key={r} value={r}>{r}</option>)}</select>
              <select aria-label="명륜 주 옵션 필터" value={wheelStat} onChange={e => this.setState({ wheelStat: e.currentTarget.value })}><option value="all">전체 옵션</option>{Object.entries(STAT_NAMES).map(([sid, label]) => <option key={sid} value={sid}>{label}</option>)}</select>
            </>}
            <label className="mp-check-inline"><input type="checkbox" checked={onlyOwned} onChange={e => this.setState({ onlyOwned: e.currentTarget.checked })} /> 보유만 보기</label>
            <label className="mp-check-inline"><input type="checkbox" checked={codexView} onChange={e => this.setState({ codexView: e.currentTarget.checked })} /> 간략 보기</label>
            {kind === 'wheel' && !codexView && <button className="mp-plain" disabled={busy} onClick={() => this.setState({ bulkWheelOpen: true })}>SR/R 일괄 등록</button>}
            {kind === 'key' && !codexView && <button className="mp-plain" disabled={busy || Object.values(model.catalog.items).filter(i => i.kind === 'key').every(i => data.inventory[i.id]?.owned)} onClick={() => void command({ type: 'bulk-keys', ids: Object.values(model.catalog.items).filter(i => i.kind === 'key').map(i => i.id) })}>은열쇠 전체 보유 등록</button>}
          </div>
          <div className={'mp-collection-grid mp-inventory-tiles mp-tiles-' + kind}>
            {visibleItems.map(i => {
              const isOwned = !!data.inventory[i.id]?.owned;
              return <article className={'mp-collection-tile mp-inventory-tile' + (!codexView && !isOwned ? ' is-unowned' : '')} key={i.id}>
                <div className="mp-inventory-tile-art">
                  <button className="mp-tile-art-button" aria-label={`${model.name(i)} 세부 정보`} onClick={() => kind === 'character' ? onActor(i.id) : this.setState({ detailId: i.id })}><Thumb model={model} item={i} size={kind === 'wheel' ? 124 : 100} /></button>
                  {!codexView && <label className="mp-owned-check" title={`${model.name(i)} 보유`}><input type="checkbox" aria-label={`${model.name(i)} 보유`} checked={isOwned} disabled={busy} onChange={e => void command({ type: 'set-owned', id: i.id, owned: e.currentTarget.checked, confirmed: true })} /></label>}
                </div>
                <button className="mp-tile-caption" onClick={() => kind === 'character' ? onActor(i.id) : this.setState({ detailId: i.id })} title={model.name(i)}>
                  <b>{model.name(i)}</b>
                  <small>{kind === 'character' ? characterMeta(model, i.id) : kind === 'wheel' ? `${i.rarity || ''} · ${wheelOption(model, i.id)}` : ''}</small>
                </button>
                {!codexView && kind !== 'key' && isOwned && <div className="mp-tile-exalt"><StepSlider label="계령" ariaLabel={`${model.name(i)} 계령`} min={0} max={15} value={this.props.wheelValue(i.id) ?? data.inventory[i.id].exalt} onChange={v => v !== null && this.props.onWheel(i.id, v)} compact /></div>}
              </article>;
            })}
          </div>
          {!visibleItems.length && <p className="mp-empty">표시할 항목이 없습니다.</p>}
          {bulkWheelOpen && <BulkWheelDialog model={model} data={data} busy={busy} onApply={ids => void command({ type: 'bulk-wheels', ids })} onClose={() => this.setState({ bulkWheelOpen: false })} />}
          {this.state.detailId && model.catalog.items[this.state.detailId]?.kind === kind && <InventoryItemDialog model={model} data={data} item={model.catalog.items[this.state.detailId]} exalt={this.props.wheelValue(this.state.detailId)} note={noteFor?.(this.state.detailId) ?? data.notes[this.state.detailId] ?? ''} onNote={onNoteFor ? v => onNoteFor(this.state.detailId!, v) : undefined} onActor={actorId => { this.setState({ detailId: null }); onKind('character'); onActor(actorId); }} busy={busy} onOwned={owned => void command({ type: 'set-owned', id: this.state.detailId!, owned, confirmed: true })} onExalt={value => this.props.onWheel(this.state.detailId!, value)} onClose={() => this.setState({ detailId: null })} />}
        </section>
        {!listOnly && <ModalDialog key={id} title={actorItem ? model.name(actorItem) : '각성체 정보'} className="mp-large-dialog" action={<>{onSimulator && <button className="mp-plain" onClick={onSimulator}>스탯 시뮬레이터 ↗</button>}</>} onClose={onBack}>
          <section className="mp-inventory-content">
            <Profile model={model} data={data} id={id} editing={effectiveTab === 'edit'} />
            <div className="mp-row mp-between mp-wrap">
              <div className="mp-row mp-wrap">
                <button className={owned ? '' : 'mp-primary'} onClick={() => { void command({ type: 'set-owned', id, owned: !owned, confirmed: true }); }}>{owned ? '보유 해제' : '보유 등록'}</button>
                {relatedWheels.map(w => <button key={w.id} type="button" className="mp-plain" onClick={() => { onKind('wheel'); this.setState({ detailId: w.id }); }}>전용 명륜: {model.name(w)} ↗</button>)}
              </div>
              <div className="sim-mode-switch" role="group" aria-label="열람 모드">
                <button type="button" aria-pressed={effectiveTab === 'codex'} onClick={() => this.setState({ detailTab: 'codex' })}>도감 미리보기</button>
                <button type="button" aria-pressed={effectiveTab === 'edit'} disabled={!owned} onClick={() => this.setState({ detailTab: 'edit' })}>내 육성 편집</button>
              </div>
            </div>
            {effectiveTab === 'codex' ? <>
              <div className="mp-codex-tools">
                <span className="mp-tag">도감 열람용 미리보기</span>
                <button onClick={() => { const next = { ...previewLevels }; rows.forEach(r => { const v = actualLevel(r, data, id); if (v !== undefined) next[r.id!] = v; }); this.setState({ previewLevels: next }); }} disabled={!owned}>보유 레벨 불러오기</button>
                <button className="mp-plain" onClick={() => this.setState({ previewLevels: {} })}>미리보기 초기화</button>
              </div>
              <section className="mp-panel mp-codex-section">
                <h2>공통 특성</h2>
                <div className="mp-talent-grid">{talents.filter(r => r.family !== 'passive').map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={previewLevelFor} level={previewLevels[r.id!]} change={n => this.setState({ previewLevels: { ...previewLevels, [r.id!]: n } })} />)}</div>
              </section>
              {talents.some(r => r.family === 'passive') && <section className="mp-panel mp-codex-section">
                <h2>고유 특성</h2>
                {talents.filter(r => r.family === 'passive').map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={previewLevelFor} allowSlider={false} />)}
              </section>}
              <section className="mp-panel mp-codex-section">
                <div className="mp-row mp-between mp-wrap">
                  <h2>스킬</h2>
                  <button className="mp-plain" onClick={() => { const next = { ...previewLevels }; skills.forEach(r => { if (describeGrowth(r, model.catalog).type === 'leveled') next[r.id!] = 6; }); this.setState({ previewLevels: next }); }}>모두 최대 레벨</button>
                </div>
                <div className="mp-skill-grid">{skills.filter(r => ['Strike', 'Defense', 'Skill1', 'Skill2'].includes(r.slot || '')).map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={previewLevelFor} level={previewLevels[r.id!]} change={n => this.setState({ previewLevels: { ...previewLevels, [r.id!]: n } })} />)}</div>
                <div className="mp-wide-skills">{skills.filter(r => !['Strike', 'Defense', 'Skill1', 'Skill2', 'AbsoluteAxiom'].includes(r.slot || '')).map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={previewLevelFor} level={previewLevels[r.id!]} change={n => this.setState({ previewLevels: { ...previewLevels, [r.id!]: n } })} />)}</div>
              </section>
              <section className="mp-panel mp-codex-section">
                <h2>계령 효과</h2>
                {enlightens.map(r => <EffectBlock key={r.id} model={model} row={r} levelFor={previewLevelFor} referenceLevel={previewRef(r)} allowSlider={false} />)}
              </section>
            </> : <>
              <section className="mp-panel">
                <h2>기본 육성</h2>
                <div className="mp-basic-growth">
                  <label className="mp-field">
                    <span>각성체 레벨 (1~90)</span>
                    <input aria-label="각성체 레벨" type="number" min={1} max={90} step={1} value={edit.progression.level ?? ''} onChange={e => onEdit({ ...edit, progression: { ...edit.progression, level: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) } })} />
                  </label>
                  <StepSlider label="각성체 계령" min={0} max={15} value={edit.exalt} onChange={n => n !== null && onEdit({ ...edit, exalt: n })} />
                </div>
              </section>
              <section className="mp-panel">
                <h2>공통 특성</h2>
                <div className="mp-inventory-talents">{talents.filter(r => r.family !== 'passive').map(growth)}</div>
              </section>
              {talents.some(r => r.family === 'passive') && <section className="mp-panel"><h2>고유 특성</h2>{talents.filter(r => r.family === 'passive').map(r => <article className="mp-passive-readonly" key={r.id}><h3>{model.effectName(r)}</h3><EffectDescription model={model} row={r} /><UpgradeEffects model={model} row={r} levelFor={levelFor} /></article>)}</section>}
              <section className="mp-panel">
                <div className="mp-row mp-between mp-wrap">
                  <h2>스킬 레벨</h2>
                  <button className="mp-plain" onClick={() => { const p = structuredClone(edit.progression); skills.forEach(r => { if (describeGrowth(r, model.catalog).type === 'leveled') p.skills[r.id!] = { state: 'recorded', value: 6 }; }); onEdit({ ...edit, progression: p }); }}>모두 최대 레벨</button>
                </div>
                <div className="mp-growth-grid">{skills.map(growth)}</div>
              </section>
            </>}
            {onNoteFor && <section className="mp-panel">
              <h2>개인 메모</h2>
              <textarea aria-label="개인 메모" placeholder="각성체 운용 메모를 남겨 보세요." value={noteFor?.(id) ?? data.notes[id] ?? ''} maxLength={10000} onChange={e => onNoteFor(id, e.currentTarget.value)} />
            </section>}
          </section>
        </ModalDialog>}
      </div>
    </>;
  }
}
