import React from 'react';
import { STAT_IDS } from '../../lib/planner/domain/types.ts';
import type { StatId } from '../../lib/planner/domain/types.ts';
import { mainValue, subValue } from '../../lib/planner/domain/covenant.ts';
import { fmt, STAT_NAMES } from './model.ts';
import { StepSlider } from './shared.tsx';

export const SUB_RANKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const MAIN_QUICK_LEVELS = [0, 4, 8, 12] as const;

export function MainOptionChips({
  slotPool,
  statId,
  upgradeLevel,
  onSelect,
  onLevel,
  compact = false,
}: {
  slotPool: readonly StatId[];
  statId: StatId | '';
  upgradeLevel: number;
  onSelect: (nextStatId: StatId | '') => void;
  onLevel: (nextLevel: number | null) => void;
  compact?: boolean;
}) {
  return <>
    <div className="mp-main-chips" role="group" aria-label="주 옵션 종류">
      {slotPool.map(id => {
        const selected = statId === id;
        const previewVal = fmt(mainValue(id, upgradeLevel), id);
        return <button key={id} type="button" className="mp-stat-chip mp-main-chip" aria-pressed={selected} onClick={() => onSelect(selected ? '' : id)}>
          <span>{STAT_NAMES[id]}</span>
          <small>{previewVal}</small>
        </button>;
      })}
    </div>
    {statId ? <div className="mp-main-upgrade">
      <StepSlider label="강화 단계" min={0} max={12} value={upgradeLevel} onChange={onLevel} compact={compact} />
      <div className="mp-quick-levels" role="group" aria-label="강화 단계 빠른 선택">
        {MAIN_QUICK_LEVELS.map(lv => <button key={lv} type="button" className="mp-rank-chip" aria-pressed={upgradeLevel === lv} onClick={() => onLevel(lv)}>+{lv}</button>)}
      </div>
    </div> : <small className="mp-muted">주 옵션을 선택하면 강화 단계를 조절할 수 있습니다.</small>}
  </>;
}

export function SubOptionPicker({
  label,
  option,
  onChange,
}: {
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
