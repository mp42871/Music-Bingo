import { useEffect, useMemo, useState } from 'react';
import { phoneCard, phoneDefToPool, typedNumberProblem, type PhoneDef } from '../../core/phone';
import { DEFAULT_STYLE } from '../../core/style';
import { pickFreeNumber, type LiveExtra } from '../../live/types';
import { CardGrid, cardNo } from './CardGrid';
import { phoneLine } from '../../core/ear';
import { patternMade } from '../../core/patterns';

interface MyCard { number: number; marks: number[]; history: number[] }
/** `round`: the last round this phone saw (a new clear-card round clears the cards once). */
interface Saved { name: string; cards: MyCard[]; active: number; round?: number }

/** After a BINGO claim, the button can be pressed again this long after (the server ignores repeats within 10 s). */
const BINGO_AGAIN_MS = 10_000;

const load = (key: string): Saved => {
  try { return { name: '', cards: [], active: 0, ...JSON.parse(localStorage.getItem(key) ?? '{}') }; } catch { return { name: '', cards: [], active: 0 }; }
};
const store = (key: string, s: Saved) => { try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* private mode */ } };

/**
 * A player's cards on a phone: pick a number or get a random one, several cards in tabs,
 * tap to daub, Undo, Clear. With live play, joining and BINGO go to the host; without, BINGO says "shout".
 */
export function PlayerCards({ def, storageKey, live, extra }: {
  def: PhoneDef; storageKey: string;
  /** Game extras from the host: hints, song info, recently played, easy mode. */
  extra?: LiveExtra;
  live?: {
    taken(): Promise<number[]>; join(n: number, name: string): Promise<void>; leave(n: number): Promise<void>;
    /** BINGO, with the squares marked on that card (the host sees them against the right ones). */
    claim(n: number, name: string, marks: number[]): Promise<void>;
    /** Fastest Ear: tell the host about a daub or un-daub (fire and forget). */
    daub?(n: number, cell: number, what: { song?: number; artist?: string }, on: boolean): void;
  };
}) {
  const [saved, setSaved] = useState<Saved>(() => load(storageKey));
  const [adding, setAdding] = useState(false);
  const [num, setNum] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const [, rerender] = useState(0);
  const [cleared, setCleared] = useState<string | null>(null);
  const pool = useMemo(() => phoneDefToPool(def), [def]);
  const songs = useMemo(() => new Map(pool.songs.map((s) => [s.id, s])), [pool]);

  const update = (s: Saved) => { setSaved(s); store(storageKey, s); };
  const freeSquares = (n: number) => phoneCard(def, n).cells.map((c, i) => (c.kind === 'free' ? i : -1)).filter((i) => i >= 0);

  // A new round: a clear-card round clears every card once (a phone that never saw a round keeps its daubs).
  const round = extra?.round;
  useEffect(() => {
    if (!round || saved.round === round.n) return;
    // Clear when a clear-card round started since this phone last saw a round (even one it missed).
    const lastClear = round.cleared ?? (round.fresh ? round.n : 0);
    const clear = saved.round !== undefined && round.n > saved.round && saved.round < lastClear;
    update({ ...saved, round: round.n, ...(clear ? { cards: saved.cards.map((c) => ({ ...c, marks: freeSquares(c.number), history: [] })) } : {}) });
    if (clear && saved.cards.length) setCleared(`Round ${round.n} · ${round.name} — your cards have been cleared.`);
  }); // runs after every render; returns at once when the round is already stored
  useEffect(() => {
    if (!cleared) return;
    const t = setTimeout(() => setCleared(null), 10_000);
    return () => clearTimeout(t);
  }, [cleared]);
  // BINGO can be pressed again 10 s after a claim: redraw when that time is up.
  useEffect(() => {
    const ms = sentAt + BINGO_AGAIN_MS - Date.now();
    if (!sentAt || ms <= 0) return;
    const t = setTimeout(() => rerender((x) => x + 1), ms + 20);
    return () => clearTimeout(t);
  }, [sentAt]);

  const addCard = async (n: number | null) => {
    setBusy(true); setErr(null);
    try {
      const problem = n === null ? null : typedNumberProblem(def, n);
      if (problem) { setErr(problem); return; }
      const number = n ?? pickFreeNumber([...saved.cards.map((c) => c.number), ...(live ? await live.taken() : [])]);
      const existing = saved.cards.findIndex((c) => c.number === number);
      if (existing >= 0) { update({ ...saved, active: existing }); setAdding(false); return; }
      await live?.join(number, saved.name);
      const card = phoneCard(def, number);
      const free = card.cells.map((c, i) => (c.kind === 'free' ? i : -1)).filter((i) => i >= 0);
      const cards = [...saved.cards, { number, marks: free, history: [] }];
      update({ ...saved, cards, active: cards.length - 1 });
      setAdding(false); setNum('');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const mine = saved.cards[Math.min(saved.active, saved.cards.length - 1)];
  const card = mine ? phoneCard(def, mine.number) : null;
  const marked = card ? card.cells.map((_, i) => mine.marks.includes(i)) : [];
  // Easy mode: light up squares whose song has been played (the phone's song ids are "p" + index).
  const calledIds = useMemo(() => new Set((extra?.called ?? []).map((i) => `p${i}`)), [extra?.called]);
  const played = card && extra?.called ? card.cells.map((c) => c.kind === 'song' && calledIds.has(c.songId)) : undefined;
  const setMine = (c: MyCard) => update({ ...saved, cards: saved.cards.map((x) => (x.number === mine.number ? c : x)) });
  /** Fastest Ear (when the host has it on): the host times daubs, and later sees un-daubs for Bingo Wrapped. */
  const report = (i: number, on: boolean) => {
    const c = card?.cells[i];
    if (!extra?.ear || !live?.daub || !c || c.kind === 'free') return;
    live.daub(mine.number, i, c.kind === 'song' ? { song: Number(c.songId.slice(1)) } : { artist: c.artist }, on);
  };
  const toggle = (i: number) => {
    if (!card || card.cells[i].kind === 'free') return;
    const on = mine.marks.includes(i);
    setMine({ ...mine, marks: on ? mine.marks.filter((x) => x !== i) : [...mine.marks, i], history: [...mine.history, i] });
    report(i, !on);
    setCleared(null);
    navigator.vibrate?.(12);
  };
  const undo = () => {
    const last = mine.history.at(-1);
    if (last === undefined) return;
    const on = mine.marks.includes(last);
    setMine({ number: mine.number, marks: on ? mine.marks.filter((x) => x !== last) : [...mine.marks, last], history: mine.history.slice(0, -1) });
    report(last, !on);
  };
  // Fastest Ear: this phone's best result in the last song's race.
  const myEar = (() => {
    const cards = extra?.ear?.last?.cards;
    if (!cards) return null;
    const mineAll = saved.cards.map((c) => cards[String(c.number)]).filter((x): x is [number, number] => !!x);
    return mineAll.sort((a, b) => a[1] - b[1])[0] ?? null;
  })();
  const clear = () => {
    if (!card || !confirm(`Clear all daubs on card ${cardNo(mine.number)}?`)) return;
    setMine({ ...mine, marks: card.cells.map((c, i) => (c.kind === 'free' ? i : -1)).filter((i) => i >= 0), history: [] });
  };
  const remove = async () => {
    if (!mine || !confirm(`Remove card ${cardNo(mine.number)} from this phone? Its daubs will be lost.`)) return;
    await live?.leave(mine.number).catch(() => {});
    const cards = saved.cards.filter((c) => c.number !== mine.number);
    update({ ...saved, cards, active: Math.max(0, Math.min(saved.active, cards.length - 1)) });
    setMsg(null); setErr(null);
  };
  const startOver = async () => {
    if (!confirm('Start over? This removes all your cards and daubs for this game from this phone.')) return;
    await Promise.all(saved.cards.map((c) => live?.leave(c.number).catch(() => {})));
    try { localStorage.removeItem(storageKey); } catch { /* private mode */ }
    setSaved({ name: '', cards: [], active: 0 });
    setAdding(false); setMsg(null); setErr(null); setNum('');
  };
  const bingo = async () => {
    if (!mine) return;
    setErr(null);
    if (!live) { setSentAt(Date.now()); setMsg(`Shout BINGO and show the host card ${cardNo(mine.number)}!`); return; }
    try {
      await live.claim(mine.number, saved.name, mine.marks);
      setSentAt(Date.now());
      setMsg(`Sent! The host is checking card ${cardNo(mine.number)}.`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const recentlySent = Date.now() - sentAt < BINGO_AGAIN_MS;
  // BINGO unlocks once this card's marks make the round's pattern (free squares count).
  const patternDone = !card || !round?.pattern
    || patternMade(card.cells.map((c, i) => c.kind === 'free' || mine.marks.includes(i)), def.layout.size, round.pattern, round.custom);

  const picker = (
    <div className="panel grid gap-3 p-4">
      {live && (
        <label className="grid gap-1"><span className="label">Your first name (optional)</span>
          <input aria-label="Your first name (optional)" value={saved.name} maxLength={40} onChange={(e) => update({ ...saved, name: e.target.value })} />
        </label>
      )}
      <div className="grid gap-1">
        <span className="label">Have a paper card? Type its number</span>
        <div className="flex gap-2">
          <input aria-label="Card number" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, '').slice(0, 4))} className="w-28 font-display text-2xl" placeholder="0042" />
          <button type="button" className="btn" disabled={!num || busy || Number(num) < 1} onClick={() => addCard(Number(num))}>Use this card</button>
        </div>
      </div>
      <button type="button" className="btn btn-b py-3 text-lg" disabled={busy} onClick={() => addCard(null)}>Give me a random card</button>
      {saved.cards.length > 0 && <button type="button" className="btn text-sm" onClick={() => setAdding(false)}>Cancel</button>}
    </div>
  );

  return (
    <>
      {err && <p role="alert" className="rounded-lg border border-deck-b/50 bg-deck-b/10 px-3 py-2">{err}</p>}
      {cleared && <p role="status" className="rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-center font-bold">{cleared}</p>}
      {round && !cleared && <p data-testid="phone-round" className="text-center font-display text-lg text-deck-a">Round {round.n} · {round.name}</p>}
      {(saved.cards.length === 0 || adding) ? picker : (
        <>
          <div role="tablist" aria-label="Your cards" className="flex flex-wrap items-center gap-1">
            {saved.cards.map((c, i) => (
              <button key={c.number} type="button" role="tab" aria-selected={c.number === mine.number} className="chip font-mono" aria-pressed={c.number === mine.number}
                onClick={() => update({ ...saved, active: i })}>{cardNo(c.number)}</button>
            ))}
            <button type="button" className="chip" onClick={() => setAdding(true)}>+ Add a card</button>
          </div>
          {card && (
            <>
              {(extra?.hints?.length || extra?.shown || extra?.recent?.length) ? (
                <div data-testid="phone-info" className="panel grid gap-1 px-3 py-2 text-sm">
                  {extra.shown && <div>Now: <strong>{[extra.shown.title, extra.shown.artist].filter(Boolean).join(' — ')}</strong></div>}
                  {extra.hints?.map((h, i) => <div key={i} className="font-mono">💡 {h}</div>)}
                  {extra.recent?.length ? <div className="text-dim">Recently: {extra.recent.slice(0, 3).join(' · ')}</div> : null}
                </div>
              ) : null}
              {myEar && <p data-testid="phone-ear" role="status" className="panel px-3 py-2 text-center font-bold text-deck-a">{phoneLine(myEar[1], myEar[0])}</p>}
              {played && <p className="px-1 text-xs text-dim">Easy mode: glowing squares have been played — tap them to daub.</p>}
              <div className="flex items-center justify-between px-1">
                <span className="text-sm text-dim">Tap a square when you hear that song</span>
                <span data-testid="card-number" className="font-display text-3xl text-deck-a">{cardNo(card.number)}</span>
              </div>
              <div className="aspect-square w-full">
                <CardGrid card={card} layout={def.layout} songsById={songs} style={{ ...DEFAULT_STYLE, title: def.title }} marked={marked} played={played} onToggle={toggle} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn" disabled={!mine.history.length} onClick={undo}>Undo</button>
                <button type="button" className="btn" onClick={clear}>Clear card</button>
              </div>
              <button type="button" className="btn btn-b py-4 font-display text-3xl" disabled={(recentlySent && !!live) || !patternDone} onClick={bingo}>BINGO!</button>
              {!patternDone && round && <p className="text-center text-sm text-dim">Mark this round’s pattern ({round.name}) to call BINGO.</p>}
              {msg && recentlySent && <p role="status" className="text-center text-xl text-ok">{msg}</p>}
              <div className="mt-4 flex justify-center gap-2 text-sm">
                <button type="button" className="btn" onClick={remove}>Remove this card</button>
                <button type="button" className="btn" onClick={startOver}>Start over</button>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
