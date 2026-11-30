import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { joinBackendFor } from '../../live/config';
import { deviceId, type LiveBackend, type LiveGame } from '../../live/types';
import { phoneCard } from '../../core/phone';
import { useNoPullToRefresh } from '../hooks/useNoPullToRefresh';

let pollMs = 6000;
/** Tests use a short interval. */
export function setJoinPollMs(ms: number) { pollMs = ms; }

const CARRY = 'mb.join.carry';
interface Saved { name: string; cards: { number: number; marks: number[]; history: number[] }[]; active: number }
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

export default function Join() {
  const { code } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [backend, setBackend] = useState<LiveBackend | null | undefined>(undefined);
  const [game, setGame] = useState<LiveGame | null | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [carried, setCarried] = useState<{ kept: number[]; dropped: number[] } | null>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const p = params.get('p');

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

  // Keep an eye on the game: when the host starts the next one, follow it (no new QR code needed).
  useEffect(() => {
    if (!code || !backend || !game) return;
    const t = setInterval(async () => {
      const g = await backend.getGame(code).catch(() => undefined);
      if (g === undefined) return; // offline for a moment: try again next time
      setOffline(false);
      if (g) write(`mb.join.game.${code}`, g);
      const next = g?.def.next;
      if (next && next !== code) {
        const saved = read<Saved>(`mb.join.${code}`);
        write(CARRY, { to: next, name: saved?.name ?? '', numbers: (saved?.cards ?? []).map((c) => c.number), set: g!.def.set });
        nav(`/join/${next}${p ? `?p=${p}` : ''}`, { replace: true });
      } else if (g && g.status !== game.status) setGame(g);
    }, pollMs);
    return () => clearInterval(t);
  }, [code, backend, game, nav, p]);


  if (!code) return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="font-display text-4xl"><span className="text-deck-a">Music</span> <span className="text-deck-b">Bingo</span></h1>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) nav(`/join/${typed.trim()}${params.get('p') ? `?p=${params.get('p')}` : ''}`); }}>
        <label className="grid gap-1"><span className="label">Game code</span>
          <input aria-label="Game code" inputMode="numeric" autoFocus value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 6))} className="font-display text-4xl tracking-widest" placeholder="4821" />
        </label>
        <button className="btn btn-b py-3 text-lg" disabled={!typed}>Join</button>
      </form>
    </main>
  );

  if (game === undefined || (game && !ready)) return <main className="p-6 text-dim">Finding game {code}…</main>;
  if (!game) return (
    <main className="mx-auto max-w-md p-6">
      <p className="text-lg">{err ?? (backend ? `No game with code ${code}. Check the code on the big screen.` : `No game with code ${code} on this site. Scan the QR code on the big screen instead.`)}</p>
      <button type="button" className="btn mt-4" onClick={() => nav('/join')}>Try another code</button>
    </main>
  );
  if (game.status !== 'open') return (
    <main className="mx-auto max-w-md p-6 text-lg">
      <p>This game has ended. Thanks for playing!</p>
      <p className="mt-2 text-base text-dim">Keep this page open — when the host starts the next game, you’ll be taken to it.</p>
    </main>
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-3 p-3">
      <div className="flex items-center justify-between px-1 pt-2">
        <h1 className="font-display text-xl">{game.title}</h1>
        <span className="chip text-xs">Game {code}</span>
      </div>
      {offline && <p role="status" className="rounded-lg border border-peak/50 bg-peak/10 px-3 py-2">Connection lost — reconnecting… Your cards are safe; keep daubing.</p>}
      {carried && (
        <p role="status" className="rounded-lg border border-ok/40 bg-ok/10 px-3 py-2">
          <strong>New game: {game.title}.</strong>{' '}
          {carried.kept.length ? `You’re in with card ${carried.kept.map((n) => `#${String(n).padStart(4, '0')}`).join(', ')}.` : ''}
          {carried.dropped.length ? ` Card ${carried.dropped.map((n) => `#${String(n).padStart(4, '0')}`).join(', ')} isn’t in this game — pick a card.` : ''}
        </p>
      )}
      <PlayerCards key={code} def={game.def} storageKey={`mb.join.${code}`} live={{
        taken: () => backend!.takenNumbers(code),
        join: (n, name) => backend!.join(code, n, name, deviceId()),
        leave: (n) => backend!.leave(code, n, deviceId()),
        claim: (n, name) => backend!.claim(code, n, name, deviceId()),
      }} />
    </main>
  );
}
