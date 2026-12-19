import { useState } from 'react';
import { PATTERNS } from '../../core/patterns';
import type { CardSize, PlannedRound } from '../../core/types';
import { PatternPicker } from '../components/PatternPicker';

export function RoundDialog({ round, size, initial, onStart, onFinish, onClose }: {
  round: number; size: CardSize;
  /** The next planned round, if there is one: the dialog starts on it. */
  initial?: PlannedRound;
  onStart(patternId: string, mask?: number[], clear?: boolean): void; onFinish(): void; onClose(): void;
}) {
  const [pattern, setPattern] = useState(initial?.patternId ?? 'twoLines');
  const [mask, setMask] = useState<number[]>(initial?.customMask ?? []);
  const [clear, setClear] = useState(!!initial?.clear);
  return (
    <div role="dialog" aria-modal="true" aria-label="Next round" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <div className="panel w-full max-w-md p-5">
        <h2 className="mb-4 text-xl font-bold">Round {round} is over</h2>
        <label className="flex flex-col gap-1">
          <span className="label">Pattern</span>
          <select aria-label="Pattern" value={pattern} onChange={(e) => setPattern(e.target.value)}>
            {PATTERNS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="mt-3"><PatternPicker size={size} patternId={pattern} mask={mask} onMask={setMask} /></div>
        <label className="mt-3 flex flex-col gap-1">
          <span className="label">Cards</span>
          <select aria-label="Cards" value={clear ? 'clear' : 'keep'} onChange={(e) => setClear(e.target.value === 'clear')}>
            <option value="keep">Keep marks</option>
            <option value="clear">Clear cards</option>
          </select>
        </label>
        <p className="mt-3 text-sm text-dim">
          {clear
            ? 'Everyone starts with a fresh card: phones clear their marks, paper players start a new card, and every song can play again. The music pauses — press Play to start the round.'
            : 'Keep the same cards and keep playing — songs already called still count.'}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn" onClick={onFinish}>End game</button>
          <button type="button" className="btn btn-b" onClick={() => onStart(pattern, pattern === 'custom' ? mask : undefined, clear)}>Start round {round + 1}</button>
        </div>
      </div>
    </div>
  );
}
