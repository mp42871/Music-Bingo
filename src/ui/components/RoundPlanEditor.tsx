import type { CardSize, PlannedRound } from '../../core/types';
import { PATTERNS } from '../../core/patterns';
import { PatternPicker } from './PatternPicker';

/**
 * The game's rounds, from round `from + 1` on: each one's pattern and, from round 2,
 * whether players keep their marks or start a fresh card.
 */
export function RoundPlanEditor({ plan, onChange, size, from }: {
  plan: PlannedRound[]; onChange(p: PlannedRound[]): void; size: CardSize; from: number;
}) {
  const set = (i: number, entry: PlannedRound) => onChange(plan.map((p, j) => (j === i ? entry : p)));
  const entry = (patternId: string, customMask: number[] | undefined, clear: boolean): PlannedRound =>
    ({ patternId, ...(patternId === 'custom' && customMask ? { customMask } : {}), ...(clear ? { clear: true } : {}) });
  const rows = plan.map((p, i) => ({ p, i })).slice(from);
  return (
    <div className="grid gap-3">
      {rows.length === 0 && <p className="text-sm text-dim">No more rounds planned.</p>}
      {rows.map(({ p, i }) => {
        const n = i + 1;
        return (
          <div key={i} className="grid gap-2 rounded-xl border border-rail p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="label">Round {n}</span>
                <select aria-label={`Round ${n} pattern`} value={p.patternId}
                  onChange={(e) => set(i, entry(e.target.value, p.customMask, !!p.clear))}>
                  {PATTERNS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
              {n >= 2 && (
                <select aria-label={`Round ${n} cards`} value={p.clear ? 'clear' : 'keep'} className="w-auto"
                  onChange={(e) => set(i, entry(p.patternId, p.customMask, e.target.value === 'clear'))}>
                  <option value="keep">Keep marks</option>
                  <option value="clear">Clear cards</option>
                </select>
              )}
              {n >= 2 && (
                <button type="button" className="btn text-sm" aria-label={`Remove round ${n}`}
                  onClick={() => onChange(plan.filter((_, j) => j !== i))}>✕</button>
              )}
            </div>
            {p.patternId === 'custom' && (
              <PatternPicker size={size} patternId="custom" mask={p.customMask ?? []} onMask={(m) => set(i, entry('custom', m, !!p.clear))} />
            )}
          </div>
        );
      })}
      <button type="button" className="btn justify-self-start" onClick={() => onChange([...plan, { patternId: 'twoLines' }])}>Add a round</button>
    </div>
  );
}
