import { useEffect, useMemo, useState } from 'react';
import { awardNames } from '../../core/wrapped';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { joinBackendFor } from '../../live/config';
import { deviceId, type LiveBackend, type LiveExtra, type LiveGame } from '../../live/types';
import { phoneCard } from '../../core/phone';
import { useNoPullToRefresh } from '../hooks/useNoPullToRefresh';
import { applyTheme } from '../../app/themes';

let pollMs = 6000;
/** Tests use a short interval. */
export function setJoinPollMs(ms: number) { pollMs = ms; }

const CARRY = 'mb.join.carry';
interface Saved { name: string; cards: { number: number; marks: number[]; history: number[] }[]; active: number; /** Table vs Table: this phone's table. */ table?: number }
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

/**
 * Following the host into their next game: keep the player's name, and their card numbers where they still
 * fit — phone cards (5000+) always; paper-card numbers when the same printed cards are used again.
 */
async function carryInto(backend: LiveBackend, game: LiveGame): Promise<{ kept: number[]; dropped: number[] } | null> {
  const carry = read<{ to: string; name: string; numbers: number[]; set?: string }>(CARRY);
  if (!carry || carry.to !== game.code || read<Saved>(`mb.join.${game.code}`)?.cards?.length) return null;
  localStorage.removeItem(CARRY);
  // Table vs Table: phones pick a table, not cards — keep just the name.
  if (game.def.tables) { write(`mb.join.${game.code}`, { name: carry.name, cards: [], active: 0 } satisfies Saved); return null; }
  const printed = new Set((game.def.printed ?? []).map(([n]) => n));
  const kept: number[] = [], dropped: number[] = [];
  for (const n of carry.numbers) {
    const fits = n >= 5000 || (carry.set && carry.set === game.def.set && printed.has(n));
    if (!fits) { dropped.push(n); continue; }
    try { await backend.join(game.code, n, carry.name, deviceId()); kept.push(n); } catch { dropped.push(n); }
  }
  const cards = kept.map((number) => ({ number, history: [], marks: phoneCard(game.def, number).cells.map((c, i) => (c.kind === 'free' ? i : -1)).filter((i) => i >= 0) }));
  write(`mb.join.${game.code}`, { name: carry.name, cards, active: 0 } satisfies Saved);
  return { kept, dropped };
}
import { PlayerCards } from '../components/PlayerCards';
import { TablePlay, tableApi } from '../components/TablePlay';
import { JoinAnother } from '../components/JoinAnother';

export default function Join() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [backend, setBackend] = useState<LiveBackend | null | undefined>(undefined);
  const [game, setGame] = useState<LiveGame | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [carried, setCarried] = useState<{ kept: number[]; dropped: number[] } | null>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [extra, setExtra] = useState<LiveExtra | undefined>(undefined);
  const p = params.get('p');
  // Table vs Table: what this phone does at a table (made once per game, so the board isn't re-followed every render).
  const tables = useMemo(() => (backend && code ? tableApi(backend, code, deviceId()) : null), [backend, code]);

  useEffect(() => { void joinBackendFor(params.get('p')).then(setBackend); }, [params]);
  useEffect(() => {
    if (!code || backend === undefined) return;
    if (!backend) { setGame(null); return; }
    let alive = true;
    setReady(false); setCarried(null);
    backend.getGame(code)
      .then(async (g) => {
        if (!alive) return;
        if (g && g.status === 'open') { const c = await carryInto(backend, g).catch(() => null); if (alive) setCarried(c); }
        if (g) write(`mb.join.game.${code}`, g);
        if (alive) { setGame(g); setOffline(false); setReady(true); }
      })
      .catch((e) => {
        if (!alive) return;
        // A refresh on weak Wi-Fi: keep showing this phone's cards from the last copy while it reconnects.
        const cached = read<LiveGame>(`mb.join.game.${code}`);
        if (cached && read<Saved>(`mb.join.${code}`)?.cards?.length) { setGame(cached); setOffline(true); setReady(true); return; }
        setErr(e instanceof Error ? e.message : String(e)); setGame(null);
      });
    return () => { alive = false; };
  }, [code, backend]);

  useNoPullToRefresh();
  useEffect(() => { if (game?.def.theme) applyTheme(game.def.theme, false); }, [game?.def.theme]);

  // Keep an eye on the game: when the host starts the next one, follow it (no new QR code needed).
  useEffect(() => {
    if (!code || !backend || !game) return;
    const t = setInterval(async () => {
      // Only the status (a few bytes), not the whole game: dozens of phones check this every few seconds.
      const st = await backend.gameStatus(code).catch(() => undefined);
      if (st === undefined) return; // offline for a moment: try again next time
      setOffline(false);
      setExtra((old) => (JSON.stringify(old) === JSON.stringify(st?.extra) ? old : st?.extra));
      if (st?.next && st.next !== code) {
        const saved = read<Saved>(`mb.join.${code}`);
        write(CARRY, { to: st.next, name: saved?.name ?? '', numbers: (saved?.cards ?? []).map((c) => c.number), set: game.def.set });
        nav(`/join/${st.next}${p ? `?p=${p}` : ''}`, { replace: true });
      } else if (st && st.status !== game.status) {
        if (st.status !== 'open') { navigator.vibrate?.([200, 100, 200]); document.title = 'Game over — Music Bingo'; }
        const g = { ...game, status: st.status };
        write(`mb.join.game.${code}`, g);
        setGame(g);
      }
    }, pollMs);
    return () => clearInterval(t);
  }, [code, backend, game, nav, p]);


  if (!code) return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="font-display text-4xl"><span className="text-deck-a">Music</span> <span className="text-deck-b">Bingo</span></h1>
      <JoinAnother p={p} autoFocus />
    </main>
  );

  if (game === undefined || (game && !ready)) return <main className="p-6 text-dim">Finding game {code}…</main>;
  if (!game) return (
    <main className="mx-auto max-w-md p-6">
      <p className="text-lg">{err ?? (backend ? `No game with code ${code}. Check the code on the big screen.` : `No game with code ${code} on this site. Scan the QR code on the big screen instead.`)}</p>
      <div className="mt-4"><JoinAnother p={p} /></div>
    </main>
  );
  if (game.status !== 'open') return (
    <main className="mx-auto max-w-md p-6 text-lg">
      <div role="alert" className="rounded-2xl border-2 border-peak bg-peak/10 p-4 text-center">
        <div className="font-display text-3xl">Game over!</div>
        <p className="mt-1">The host ended “{game.title}”. Thanks for playing!</p>
        {(() => {
          // Bingo Wrapped: an award this phone's cards won.
          const me = read<Saved>(`mb.join.${code}`);
          const mine = new Set([...(me?.cards ?? []).map((c) => c.number), ...(me?.table !== undefined ? [me.table] : [])]);
          const won = (extra?.wrapped ?? []).filter((a) => a.cards.some((n) => mine.has(n)));
          return won.length > 0 && <p data-testid="phone-you-won" className="mt-2 text-xl font-bold text-deck-a">{won.map((a) => a.emoji).join(' ')} You won {won.map((a) => a.title).join(' and ')}!</p>;
        })()}
      </div>
      {!!extra?.wrapped?.length && (
        <section data-testid="phone-wrapped" className="mt-4 rounded-2xl border border-rail p-4">
          <h2 className="font-display text-2xl"><span className="text-deck-a">Bingo</span> <span className="text-deck-b">Wrapped</span></h2>
          <ul className="mt-2 grid gap-3">
            {extra.wrapped.map((a) => (
              <li key={a.id} className="flex items-start gap-3">
                <span className="text-3xl leading-none" aria-hidden>{a.emoji}</span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold uppercase tracking-wide text-dim">{a.title}</div>
                  <div className="text-xl font-bold">{awardNames(a)}</div>
                  <div className="text-base text-dim">{a.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {extra?.takeHome && (
        <a href={extra.takeHome} target="_blank" rel="noreferrer" className="btn btn-a mt-4 w-full py-3 text-lg">🎵 Save tonight’s songs on Spotify</a>
      )}
      <p className="mt-4 text-base text-dim">Joining the next game? Keep this page open and you’ll be moved there automatically — or scan the new QR code or type its game code.</p>
      <div className="mt-4"><JoinAnother p={p} /></div>
    </main>
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-3 p-3">
      <div className="flex items-center justify-between px-1 pt-2">
        <h1 className="font-display text-xl">{game.title}</h1>
        <span className="chip text-xs">Game {code}</span>
      </div>
      {offline && <p role="status" className="rounded-lg border border-peak/50 bg-peak/10 px-3 py-2">{game.def.tables ? 'Connection lost — reconnecting… Your table’s board is saved; taps need the connection.' : 'Connection lost — reconnecting… Your cards are safe; keep daubing.'}</p>}
      {carried && (
        <p role="status" className="rounded-lg border border-ok/40 bg-ok/10 px-3 py-2">
          <strong>New game: {game.title}.</strong>{' '}
          {carried.kept.length ? `You’re in with card ${carried.kept.map((n) => `#${String(n).padStart(4, '0')}`).join(', ')}.` : ''}
          {carried.dropped.length ? ` Card ${carried.dropped.map((n) => `#${String(n).padStart(4, '0')}`).join(', ')} isn’t in this game — pick a card.` : ''}
        </p>
      )}
      {game.def.tables ? <TablePlay key={code} def={game.def} extra={extra} storageKey={`mb.join.${code}`} api={tables!} /> : <PlayerCards key={code} def={game.def} extra={extra} storageKey={`mb.join.${code}`} live={{
        taken: () => backend!.takenNumbers(code),
        join: (n, name) => backend!.join(code, n, name, deviceId()),
        leave: (n) => backend!.leave(code, n, deviceId()),
        claim: (n, name, marks) => backend!.claim(code, n, name, deviceId(), marks),
        daub: (n, cell, what, on) => void backend!.daub(code, n, cell, what, on, deviceId()).catch(() => {}),
      }} />}
    </main>
  );
}
