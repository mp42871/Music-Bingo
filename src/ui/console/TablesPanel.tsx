import type { LiveTable } from '../../live/types';
import { cardNo } from '../components/CardGrid';

/** Table vs Table: every table in this game and who’s sitting at it. */
export function TablesPanel({ tables }: { tables: LiveTable[] }) {
  const sorted = [...tables].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="panel p-4" data-testid="tables-panel">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-bold">Tables</h2>
        <span className="chip">{tables.length}</span>
      </div>
      {sorted.length === 0
        ? <p className="text-sm text-dim">No tables yet. The first phone at each table names it; the rest join it from the list.</p>
        : (
          <ul className="grid gap-2 text-sm">
            {sorted.map((t) => (
              <li key={t.number} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{t.name}</span>
                <span className="font-mono text-xs text-dim">table {cardNo(t.number)}</span>
                <span className="ml-auto text-xs text-dim">{t.seats} of 6</span>
                <span className="w-full text-dim">{t.players.length ? t.players.join(', ') : 'Nobody at this table right now'}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
