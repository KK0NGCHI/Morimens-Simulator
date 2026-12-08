import React from 'react';
import { STAT_IDS } from '../../lib/planner/domain/types.ts';
import type { EffectNode, Part, PlannerV4, Preset, StatId, SubOption } from '../../lib/planner/domain/types.ts';
import { calculateCovenant, mainValue, round, subValue } from '../../lib/planner/domain/covenant.ts';
import type { Command } from '../../lib/planner/storage/commands.ts';
import { fmt, newPreset, ROMAN, STAT_NAMES } from './model.ts';
import type { PreviewModel } from './model.ts';
import { EffectDescription, PageHeading, Selector, StepSlider, Thumb } from './shared.tsx';
import { OtherCodex } from './OtherCodex.tsx';
const STATUS = { owned: '보유', planned: '계획', unclassified: '미분류' };
const SUB_RANKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const MAIN_QUICK_LEVELS = [0, 4, 8, 12] as const;

function SetEffects({ model, preset, onOpenCodex }: { model: PreviewModel; preset: Preset; onOpenCodex?: (id: string) => void }) {
  const item = model.catalog.items[preset.setId];
  const source = item?.sourceId;
  const row = source ? model.catalog.records[source] : undefined;
  const effects = row?.setEffects as (EffectNode & { set: number })[] | undefined;
  return <div className="mp-set-effects">
    <div className="mp-row mp-between mp-wrap">
      <h3>세트 효과</h3>
      {item && onOpenCodex && <button type="button" className="mp-plain mp-compact-link" onClick={() => onOpenCodex(item.id)}>도감에서 보기 ↗</button>}
    </div>
    {effects?.length ? effects.map(e => <div key={e.set}>
      <small>{e.set}세트</small>
      <EffectDescription row={e} model={model} />
    </div>) : <p className="mp-muted">등록된 세트 효과가 없습니다.</p>}
    <small>기본 옵션 합계에는 세트 효과가 포함되지 않습니다.</small>
  </div>;
}

function SubOptionPicker({ label, option, onChange }: {
  label: string;
  option: { statId: StatId | ''; rank: number | null };
  onChange: (value: { statId: StatId | ''; rank: number | null }) => void;
}) {
  const rank = option.rank ?? 1;
  const val = option.statId ? subValue(option.statId, rank) : null;
  return <div className="mp-sub-picker">
    <div className="mp-row mp-between mp-wrap">
      <div className="mp-sub-title">
        <b>{label}</b>
        {option.statId ? <span className="mp-sub-current">{STAT_NAMES[option.statId]} · {rank}단계 <b className="mp-value">+{fmt(val, option.statId)}</b></span> : <small className="mp-muted">미설정</small>}
      </div>
      {option.statId && <button type="button" className="mp-plain mp-clear-btn" aria-label={`${label} 초기화`} onClick={() => onChange({ statId: '', rank: null })}>초기화</button>}
    </div>
    <div className="mp-stat-chips" role="group" aria-label={`${label} 종류`}>
      {STAT_IDS.map(id => {
        const selected = option.statId === id;
        return <button key={id} type="button" className="mp-stat-chip" aria-pressed={selected} onClick={() => onChange(selected ? { statId: '', rank: null } : { statId: id, rank: option.rank ?? 1 })}>{STAT_NAMES[id]}</button>;
      })}
    </div>
    {option.statId && <div className="mp-rank-row">
      <small className="mp-rank-label">단계</small>
      <div className="mp-rank-strip" role="group" aria-label={`${label} 단계`}>
        {SUB_RANKS.map(n => <button key={n} type="button" className="mp-rank-chip" aria-pressed={rank === n} onClick={() => onChange({ statId: option.statId, rank: n })}>{n}</button>)}
      </div>
    </div>}
  </div>;
}

type Props = {
  model: PreviewModel;
  data: PlannerV4;
  presetId: string;
  preset: Preset | undefined;
  onPreset: (id: string) => void;
  onEdit: (p: Preset) => void;
  onSave: () => void;
  onDiscard: () => void;
  command: (c: Command) => Promise<boolean>;
  partIndex: number;
  onPart: (n: number) => void;
  guidePart: number;
  onGuidePart: (n: number) => void;
  guideLevel: number;
  onGuideLevel: (n: number) => void;
  query: string;
  onQuery: (v: string) => void;
  setFilter: string;
  onSetFilter: (v: string) => void;
  dirty: boolean;
  busy: boolean;
  viewMode?: 'presets' | 'codex';
  onViewMode?: (m: 'presets' | 'codex') => void;
  codexItemId?: string;
  onCodexItem?: (id?: string) => void;
  codexNote?: string;
  onCodexNote?: (v: string) => void;
};

export class CovenantPreview extends React.Component<Props, { statusFilter: 'all' | Preset['status']; localView: 'presets' | 'codex' }> {
  state = { statusFilter: 'all' as 'all' | Preset['status'], localView: 'presets' as 'presets' | 'codex' };
  render() {
    const { model, data, presetId, preset, onPreset, onEdit, command, partIndex, onPart, guidePart, onGuidePart, guideLevel, onGuideLevel, query, onQuery, setFilter, onSetFilter, busy, viewMode, onViewMode, codexItemId, onCodexItem, codexNote, onCodexNote } = this.props;
    const { statusFilter, localView } = this.state;
    const activeView = viewMode ?? localView;
    const setView = (m: 'presets' | 'codex') => { if (onViewMode) onViewMode(m); else this.setState({ localView: m }); };
    const sets = Object.values(model.catalog.items).filter(i => i.kind === 'covenant');
    const setLabel = (p: Preset) => model.catalog.items[p.setId] ? model.name(model.catalog.items[p.setId]) : p.customSet || p.setId || '미설정';
    const create = async (setId = sets[0]?.id || '') => {
      const id = crypto.randomUUID();
      const setItem = setId ? model.catalog.items[setId] : undefined;
      const presetName = setItem ? `${model.name(setItem)} 세팅` : '새 비밀계약';
      if (await command({ type: 'create-preset', preset: newPreset(model.catalog, setId, id, presetName) })) {
        if (activeView === 'codex' && !onViewMode) setView('presets');
        onPreset(id);
      }
    };
    const customLabels = [...new Set(data.covenants.presets.filter(p => !p.setId || !model.catalog.items[p.setId]).map(setLabel))];
    const filterKey = (p: Preset) => p.setId && model.catalog.items[p.setId] ? 'set:' + p.setId : 'custom:' + setLabel(p);
    const list = data.covenants.presets.filter(p => (statusFilter === 'all' || p.status === statusFilter) && (setFilter === 'all' || filterKey(p) === setFilter) && `${p.name} ${setLabel(p)} ${p.note}`.toLowerCase().includes(query.toLowerCase()));
    const owner = preset && data.bonds[preset.id], ownerItem = owner ? model.catalog.items[owner] : undefined;
    const projectedData = preset ? { ...data, covenants: { presets: data.covenants.presets.map(p => p.id === preset.id ? preset : p) } } : data;
    const displayPreset = preset ? { ...preset, parts: preset.parts.map(p => ({ ...p, upgradeLevel: p.mainStat.statId ? (p.upgradeLevel ?? 12) : p.upgradeLevel, subStats: p.subStats.map(s => ({ ...s, rank: s.statId ? (s.rank ?? 1) : null })) })) as Preset['parts'] } : undefined;
    const totals = displayPreset ? calculateCovenant(displayPreset, { data: projectedData, catalog: model.catalog, forCharacterId: owner || null }) : null;
    const part = preset?.parts[partIndex];
    const updatePart = (p: Part) => { if (!preset) return; const next = structuredClone(preset); next.parts[partIndex] = p; onEdit(next); };
    const changeSub = (i: number, v: SubOption) => { if (!part) return; const next = structuredClone(part); next.subStats[i] = v; updatePart(next); };
    const visibleStats = STAT_IDS.filter(id => totals && [totals.mainBase, totals.subCurrent].some(v => Object.hasOwn(v, id)));
    const isBondActive = !!(ownerItem && preset?.status === 'owned');
    const isCurrentPartBonded = isBondActive && part?.bonded !== false;
    const mainLevel = part?.upgradeLevel ?? 12;
    const rawMainVal = part ? mainValue(part.mainStat.statId, mainLevel) : null;
    const bondedMainVal = rawMainVal !== null && isCurrentPartBonded ? round(rawMainVal * 1.5) : null;

    const changeBondOwner = (nextOwner: string) => {
      if (!preset) return;
      if (!nextOwner) {
        void command({ type: 'unbind', presetId: preset.id });
        return;
      }
      const needsConfirm = Object.entries(data.bonds).some(([pid, cid]) => (cid === nextOwner && pid !== preset.id) || (pid === preset.id && cid !== nextOwner));
      if (needsConfirm && !window.confirm('기존 결속 관계를 변경할까요?')) return;
      void command({ type: 'bind', characterId: nextOwner, presetId: preset.id, confirmed: true });
    };

    return <>
      <PageHeading eyebrow="" title="비밀계약" description="" action={activeView === 'presets' ? <button className="mp-primary" disabled={busy} onClick={() => void create()}>＋ 새 프리셋</button> : undefined} />
      <div className="mp-collection-tabs" role="group" aria-label="비밀계약 보기">
        <button aria-pressed={activeView === 'presets'} onClick={() => setView('presets')}>내 프리셋</button>
        <button aria-pressed={activeView === 'codex'} onClick={() => setView('codex')}>세트 도감</button>
      </div>
      {activeView === 'codex' ? <OtherCodex model={model} data={data} kind="covenant" itemId={codexItemId} onItem={id => onCodexItem?.(id)} note={codexNote ?? ''} onNote={v => onCodexNote?.(v)} onCreatePreset={setId => void create(setId)} /> : <div className="mp-covenant-layout">
        <aside className="mp-panel mp-preset-list">
          <div className="mp-row mp-between">
            <h2>프리셋 목록</h2>
            <small>{list.length} / {data.covenants.presets.length}</small>
          </div>
          <div className="mp-preset-status-tabs" role="group" aria-label="프리셋 상태 필터">
            {([['all', '전체'], ['owned', '보유'], ['planned', '계획'], ['unclassified', '미분류']] as const).map(([k, label]) => <button key={k} aria-pressed={statusFilter === k} onClick={() => this.setState({ statusFilter: k })}>{label}</button>)}
          </div>
          <input aria-label="프리셋 검색" placeholder="프리셋 검색" value={query} onChange={e => onQuery(e.currentTarget.value)} />
          <Selector label="세트 필터" ariaLabel="프리셋 세트 필터" value={setFilter} onChange={onSetFilter} options={[{ value: 'all', label: '전체 세트' }, ...sets.map(i => ({ value: 'set:' + i.id, label: model.name(i) })), ...customLabels.map(label => ({ value: 'custom:' + label, label }))]} />
          <div className="mp-preset-mobile">
            <Selector label="프리셋 선택" value={list.some(p => p.id === presetId) ? presetId : ''} onChange={v => v && onPreset(v)} options={[{ value: '', label: '프리셋 선택' }, ...list.map(p => ({ value: p.id, label: p.name }))]} />
          </div>
          <div className="mp-preset-rows">
            {list.map(p => {
              const boundId = data.bonds[p.id];
              const boundName = boundId && model.catalog.items[boundId] ? model.name(model.catalog.items[boundId]) : '';
              return <button key={p.id} className={'mp-preset-row' + (p.id === presetId ? ' is-selected' : '')} aria-pressed={p.id === presetId} onClick={() => onPreset(p.id)}>
                <Thumb model={model} item={model.catalog.items[p.setId]} size={38} />
                <span>
                  <b>{p.name}</b>
                  <small>{setLabel(p)}</small>
                  <small>{STATUS[p.status]}{boundName ? ` · 결속: ${boundName}` : ''}</small>
                </span>
              </button>;
            })}
            {!list.length && <p className="mp-empty">검색 결과가 없습니다.</p>}
          </div>
        </aside>
        {preset && part && totals ? <>
          <section className="mp-panel mp-preset-editor">
            <div className="mp-row mp-between mp-wrap">
              <div className="mp-preset-meta">
                <Thumb model={model} item={model.catalog.items[preset.setId]} size={44} />
                <div>
                  <h2>{preset.name}</h2>
                  <small>{setLabel(preset)} · {STATUS[preset.status]}{ownerItem ? ` · 결속: ${model.name(ownerItem)}` : ''}</small>
                </div>
              </div>
              <details className="mp-more">
                <summary aria-label="프리셋 관리" title="더보기"><span aria-hidden="true">···</span></summary>
                <div>
                  <button onClick={async () => { const id = crypto.randomUUID(); if (await command({ type: 'clone-preset', id: preset.id, newId: id })) onPreset(id); }}>복제</button>
                  <button className="mp-danger" onClick={() => { if (window.confirm('프리셋과 결속 관계를 삭제할까요?')) void command({ type: 'delete-preset', id: preset.id, confirmed: true }); }}>삭제</button>
                </div>
              </details>
            </div>

            <div className="mp-preset-fields">
              <label className="mp-field">
                <span>프리셋 이름</span>
                <input aria-label="프리셋 이름" maxLength={200} value={preset.name} onChange={e => onEdit({ ...preset, name: e.currentTarget.value })} />
              </label>
              <Selector label="세트 선택" value={preset.setId} onChange={v => onEdit({ ...preset, setId: v, customSet: v ? '' : preset.customSet || '직접 입력' })} options={[{ value: '', label: '직접 입력' }, ...sets.map(s => ({ value: s.id, label: model.name(s) }))]} />
              {!preset.setId && <label className="mp-field">
                <span>직접 입력 세트명</span>
                <input value={preset.customSet} maxLength={200} onChange={e => onEdit({ ...preset, customSet: e.currentTarget.value })} />
              </label>}
              {preset.status === 'owned' && <Selector label="결속 각성체" value={owner || ''} options={[{ value: '', label: '미결속' }, ...Object.values(model.catalog.items).filter(i => i.kind === 'character' && data.inventory[i.id]?.owned).map(i => ({ value: i.id, label: model.name(i) }))]} onChange={changeBondOwner} />}
              <Selector label="보유 상태" value={preset.status} onChange={v => onEdit({ ...preset, status: v as Preset['status'] })} options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))} />
            </div>

            {isBondActive && <div className="mp-bond-parts-bar">
              <div className="mp-row mp-between mp-wrap">
                <span className="mp-bond-parts-title">{model.name(ownerItem)} 파츠별 결속 (주 옵션 +50%)</span>
                <label className="mp-check-inline"><input type="checkbox" checked={preset.parts.every(pt => pt.bonded !== false)} onChange={e => { const on = e.currentTarget.checked; const next = structuredClone(preset); next.parts.forEach(pt => { pt.bonded = on; }); onEdit(next); }} /> 전체</label>
              </div>
              <div className="mp-bond-parts-row" role="group" aria-label="파츠별 결속 선택">
                {preset.parts.map((pt, idx) => <label key={pt.slot} className="mp-bond-part-check">
                  <input type="checkbox" aria-label={`${ROMAN[idx]}번 파츠 결속`} checked={pt.bonded !== false} onChange={e => { const next = structuredClone(preset); next.parts[idx].bonded = e.currentTarget.checked; onEdit(next); }} />
                  <span>{ROMAN[idx]}</span>
                </label>)}
              </div>
            </div>}

            <div className="mp-part-strip" aria-label="파츠 선택">
              {preset.parts.map((p, i) => <button key={p.slot} aria-label={`${ROMAN[i]}번 파츠`} aria-pressed={partIndex === i} className={'mp-part-slot' + (partIndex === i ? ' is-selected' : '')} onClick={() => onPart(i)}>
                <span className="mp-part-icon">{ROMAN[i]}</span>
                <b>{p.mainStat.statId ? STAT_NAMES[p.mainStat.statId] : '미설정'}</b>
                <small>{p.mainStat.statId ? `+${p.upgradeLevel ?? 12}` : '—'} · {p.subStats.filter(s => s.statId && s.rank !== null).length}/3</small>
                {isBondActive && p.bonded !== false && <span className="mp-part-bond-tag">결속</span>}
              </button>)}
            </div>
            <a className="mp-mobile-link" href="#mp-summary">전체 옵션 합계로 이동 ↓</a>

            <section className="mp-main-option">
              <div className="mp-row mp-between mp-wrap">
                <div className="mp-row mp-wrap">
                  <h3>{ROMAN[partIndex]}번 파츠 주 옵션</h3>
                  {part.mainStat.statId && <button type="button" className="mp-plain mp-clear-btn" aria-label={`${ROMAN[partIndex]}번 파츠 주 옵션 초기화`} onClick={() => updatePart({ ...part, mainStat: { statId: '' } })}>초기화</button>}
                </div>
                <div className="mp-main-value-box">
                  <strong className="mp-value mp-large-value">{fmt(rawMainVal, part.mainStat.statId || undefined)}</strong>
                  {bondedMainVal !== null && <span className="mp-bonded-val">결속 적용 <b>{fmt(bondedMainVal, part.mainStat.statId || undefined)}</b></span>}
                </div>
              </div>
              <div className="mp-main-chips" role="group" aria-label="주 옵션 종류">
                {model.catalog.slotPools[partIndex].map(id => {
                  const selected = part.mainStat.statId === id;
                  const previewVal = fmt(mainValue(id, mainLevel), id);
                  return <button key={id} type="button" className="mp-stat-chip mp-main-chip" aria-pressed={selected} onClick={() => updatePart({ ...part, mainStat: { statId: selected ? '' : id }, upgradeLevel: part.upgradeLevel ?? 12 })}>
                    <span>{STAT_NAMES[id]}</span>
                    <small>{previewVal}</small>
                  </button>;
                })}
              </div>
              {part.mainStat.statId ? <div className="mp-main-upgrade">
                <StepSlider label="강화 단계" min={0} max={12} value={mainLevel} onChange={n => updatePart({ ...part, upgradeLevel: n })} compact />
                <div className="mp-quick-levels" role="group" aria-label="강화 단계 빠른 선택">
                  {MAIN_QUICK_LEVELS.map(lv => <button key={lv} type="button" className="mp-rank-chip" aria-pressed={mainLevel === lv} onClick={() => updatePart({ ...part, upgradeLevel: lv })}>+{lv}</button>)}
                </div>
              </div> : <small className="mp-muted">주 옵션을 선택하면 강화 단계를 조절할 수 있습니다.</small>}
            </section>

            <section className="mp-sub-options">
              <h3>부 옵션</h3>
              {part.subStats.map((s, i) => <div key={i} className="mp-sub-row"><SubOptionPicker label={`부 옵션 ${i + 1}`} option={s} onChange={v => changeSub(i, { ...s, ...v })} /></div>)}
            </section>

            <details className="mp-guide-details">
              <summary>파츠별 주 옵션 가이드</summary>
              <div className="mp-guide-controls">
                <Selector label="가이드 파츠" value={String(guidePart)} onChange={v => onGuidePart(Number(v))} options={ROMAN.map((label, i) => ({ value: String(i), label: `${label}번` }))} />
                <StepSlider label="가이드 강화 단계" min={0} max={12} value={guideLevel} onChange={n => n !== null && onGuideLevel(n)} compact />
              </div>
              <table className="mp-table">
                <thead><tr><th>가능한 주 옵션</th><th>+{guideLevel} 수치</th></tr></thead>
                <tbody>{model.catalog.slotPools[guidePart].map(id => <tr key={id}><td>{STAT_NAMES[id]}</td><td>{fmt(mainValue(id, guideLevel), id)}</td></tr>)}</tbody>
              </table>
            </details>

            <details className="mp-guide-details">
              <summary>프리셋 메모{preset.note ? ' (작성됨)' : ''}</summary>
              <textarea aria-label="프리셋 메모" placeholder="프리셋 운용 메모를 남겨 보세요." value={preset.note} maxLength={10000} onChange={e => onEdit({ ...preset, note: e.currentTarget.value })} />
            </details>
          </section>

          <aside className="mp-panel mp-covenant-summary" id="mp-summary">
            <h2 className="mp-summary-heading">전체 옵션 수치</h2>
            {isBondActive && <div className="mp-bond-mini">
              <Thumb model={model} item={ownerItem} size={36} />
              <span><b>{model.name(ownerItem)} 결속</b><small>결속 체크된 파츠 주 옵션 +50%</small></span>
            </div>}
            {visibleStats.length ? <table className="mp-table">
              <thead><tr><th>옵션</th><th>주 옵션</th><th>부 옵션</th><th>합계</th></tr></thead>
              <tbody>{visibleStats.map(id => <tr key={id}><td>{STAT_NAMES[id]}</td><td>{fmt(totals.mainApplied[id] || 0, id)}</td><td className="mp-value">{fmt(totals.subCurrent[id] || 0, id)}</td><td><b>{fmt(totals.currentTotal[id] || 0, id)}</b></td></tr>)}</tbody>
            </table> : <p className="mp-empty">설정된 옵션이 없습니다.</p>}

            {visibleStats.length > 0 && <details className="mp-totals-detail">
              <summary>합계 세부 내역</summary>
              {visibleStats.map(id => <div key={id} className="mp-total-detail-row">
                <b>{STAT_NAMES[id]}</b>
                <dl>
                  <dt>기본 주 옵션</dt><dd>{fmt(totals.mainBase[id] || 0, id)}</dd>
                  {ownerItem && <><dt>결속 증가분</dt><dd>+{fmt(totals.bondBonus[id] || 0, id)}</dd><dt>적용 주 옵션</dt><dd>{fmt(totals.mainApplied[id] || 0, id)}</dd></>}
                  <dt>현재 부 옵션</dt><dd>{fmt(totals.subCurrent[id] || 0, id)}</dd>
                </dl>
              </div>)}
            </details>}
            <SetEffects model={model} preset={preset} onOpenCodex={id => onCodexItem?.(id)} />
          </aside>
        </> : <section className="mp-panel mp-empty">프리셋을 만들거나 선택해 주세요.</section>}
      </div>}
    </>;
  }
}
