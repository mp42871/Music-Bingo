import { useEffect, useState } from 'react';
import { parseCardRange } from '../../core/cardEdit';
import { toRanges } from '../../core/phone';
import type { PlanState } from '../../game/store';
import { cardNo } from '../components/CardGrid';

/** Which paper cards are in play, and when the first bingo of each round should come. */
export function GamePlan({ printed, inPlay, firstBingoAt, plan, callsSoFar, onSave, tables }: {
  printed: number[]; inPlay?: string; firstBingoAt?: number; plan: PlanState | null; callsSoFar: number;
  /** Table vs Table: no paper cards, only tables. */
  tables?: boolean;
  onSave(p: { inPlay?: string; firstBingoAt?: number }): void;
}) {
  const [cards, setCards] = useState(inPlay ?? '');
  const [aim, setAim] = useState(firstBingoAt ? String(firstBingoAt) : '');
  useEffect(() => { setCards(inPlay ?? ''); }, [inPlay]);
  useEffect(() => { setAim(firstBingoAt ? String(firstBingoAt) : ''); }, [firstBingoAt]);

  const all = toRanges(printed).split(',').map((r) => r.split('-').map((x) => cardNo(Number(x))).join('–')).join(', ');
  const chosen = cards.trim() ? parseCardRange(cards).filter((n) => printed.includes(n)) : printed;
  const changed = cards.trim() !== (inPlay ?? '') || (Number(aim) || 0) !== (firstBingoAt ?? 0);

  const roundStart = plan && firstBingoAt ? plan.target - firstBingoAt : 0;
  const song = (call: number) => (roundStart > 0 ? `song ${call - roundStart} of this round (song ${call} overall)` : `song ${call}`);
  let status: string;
  if (!firstBingoAt || !plan) status = 'Off — songs play in shuffled order.';
  else if (plan.firstAt === 0) status = plan.target <= callsSoFar ? 'This round already has a bingo.' : `A ${tables ? 'table' : 'card'} already has this pattern — someone can call BINGO now.`;
  else if (plan.firstAt === plan.target) status = `Set: the first bingo should come on ${song(plan.target)}.`;
  else if (plan.firstAt === null) status = `No ${tables ? 'table' : 'card in play'} can finish this pattern with the songs left.`;
  else status = `Closest possible with these cards: ${song(plan.firstAt)} — you asked for ${song(plan.target)}.`;

  return (
    <div className="panel p-4" data-testid="game-plan">
      <h2 className="mb-2 font-bold">Game plan</h2>
      <form className="grid gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); onSave({ inPlay: cards.trim(), firstBingoAt: Number(aim) || 0 }); }}>
        {!tables && <label className="grid gap-1">
          <span>Paper cards handed out</span>
          <input aria-label="Paper cards handed out" value={cards} onChange={(e) => setCards(e.target.value)} placeholder={`All printed cards (${all})`} className="font-mono" />
          <span className="text-xs text-dim">{chosen.length} paper card{chosen.length === 1 ? '' : 's'} in play, plus any phones. e.g. 1-35 or 1-20, 41-50</span>
        </label>}
        <label className="flex flex-wrap items-center gap-2">
          <span>Aim for the first bingo around song</span>
          <input aria-label="First bingo around song" type="number" min={1} max={200} value={aim} onChange={(e) => setAim(e.target.value)} placeholder="Off" className="w-20" />
          <span>of each round</span>
        </label>
        <div className="flex items-center gap-2">
          <button className="btn btn-a" disabled={!changed}>Save plan</button>
          {firstBingoAt ? <button type="button" className="btn" onClick={() => { setAim(''); onSave({ inPlay: cards.trim(), firstBingoAt: 0 }); }}>Turn off</button> : null}
        </div>
        <p role="status" className={plan && firstBingoAt && plan.firstAt === plan.target ? 'text-ok' : 'text-dim'}>{status}</p>
        <p className="text-xs text-dim">{tables
          ? 'The app arranges the songs still to come so the first table completes this round’s pattern on that song. It re-plans for each new round and when tables start. It never shows which table.'
          : 'The app arranges the songs still to come so the first card among those in play completes this round’s pattern on that song. It re-plans for each new round and when phones join. It never shows which card.'}</p>
      </form>
    </div>
  );
}
