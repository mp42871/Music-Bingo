import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { phoneCard, phoneDefToPool, type PhoneDef } from '../../core/phone';
import { DEFAULT_STYLE } from '../../core/style';
import { TABLE_SEATS } from '../../core/tables';
import { LIVE_REFUSALS, type LiveBackend, type LiveExtra, type LiveTable } from '../../live/types';
import { phoneLine } from '../../core/ear';
import { patternMade } from '../../core/patterns';
import { CardGrid, cardNo } from './CardGrid';

let pollMs = 5000;
/** Tests use a short interval. */
export function setTablePollMs(ms: number) { pollMs = ms; }

/** After a BINGO claim, the button can be pressed again this long after (the server ignores repeats within 10 s). */
const BINGO_AGAIN_MS = 10_000;

/** What a phone at Table vs Table does, for this phone. */
export interface TableApi {
  tables(): Promise<LiveTable[]>;
  start(tableName: string, name: string): Promise<number>;
  join(n: number, name: string): Promise<void>;
  leave(): Promise<void>;
  marks(n: number): Promise<number[]>;
  mark(n: number, cell: number, on: boolean, what: { song?: number; artist?: string }): Promise<void>;
  clear(n: number): Promise<void>;
  claim(n: number): Promise<void>;
  watch(n: number, onMark: (cell: number, on: boolean) => void): () => void;
}

export function tableApi(b: LiveBackend, code: string, device: string): TableApi {
  return {
    tables: () => b.tables(code),
    start: (t, name) => b.startTable(code, t, name, device),
    join: (n, name) => b.joinTable(code, n, name, device),
    leave: () => b.leaveTable(code, device),
    marks: (n) => b.tableMarks(code, n),
    mark: (n, cell, on, what) => b.markTable(code, n, cell, on, what, device),
    clear: (n) => b.clearTable(code, n, device),
    claim: (n) => b.claimTable(code, n, device),
    watch: (n, onMark) => b.watchTable(code, n, onMark),
  };
}

/** Kept on the phone (the same key as phone cards, so following the host to the next game keeps the name). */
interface Saved { name: string; cards: []; active: 0; table?: number; taps?: { cell: number; on: boolean }[] }
const load = (key: string): Saved => {
  try { return { name: '', ...JSON.parse(localStorage.getItem(key) ?? '{}'), cards: [], active: 0 }; } catch { return { name: '', cards: [], active: 0 }; }
};
const store = (key: string, s: Saved) => { try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* private mode */ } };
const NOT_HERE = LIVE_REFUSALS.not_at_table(0);

/**
 * Table vs Table on a phone: start a table or pick one, then share its board — any tap marks the square
 * for the whole table. The board is saved on the live-play server: changes arrive as they happen, and
 * the phone reads the whole board again every few seconds, when it wakes up and when a round starts.
 */
export function TablePlay({ def, extra, storageKey, api }: { def: PhoneDef; extra?: LiveExtra; storageKey: string; api: TableApi }) {
  const [saved, setSaved] = useState<Saved>(() => load(storageKey));
  const [list, setList] = useState<LiveTable[] | null>(null);
  const [tableName, setTableName] = useState('');
  const [marks, setMarks] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const [, rerender] = useState(0);
  const pool = useMemo(() => phoneDefToPool(def), [def]);
  const songs = useMemo(() => new Map(pool.songs.map((s) => [s.id, s])), [pool]);
  // A board read that started before this phone's latest tap (or while one was on its way) would undo it on screen.
  const seq = useRef(0);
  const pending = useRef(0);

  const update = useCallback((s: Saved) => { setSaved(s); store(storageKey, s); }, [storageKey]);
  const table = saved.table;
  const at = list?.find((t) => t.number === table);

  // By name, so a player finds their table quickly.
  const refreshList = useCallback(() => {
    void api.tables().then((l) => setList([...l].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })))).catch(() => {});
  }, [api]);
  const reread = useCallback(async () => {
    if (table === undefined) return;
    const startSeq = seq.current;
    if (pending.current) return;
    const m = await api.marks(table).catch(() => null);
    if (m && seq.current === startSeq && !pending.current) setMarks(new Set(m));
  }, [api, table]);

  const leaveToLobby = useCallback((why: string | null) => {
    update({ ...load(storageKey), table: undefined, taps: [] });
    setMarks(new Set());
    setErr(why);
    refreshList();
  }, [refreshList, storageKey, update]);

  // The list of tables: in the lobby every few seconds; at a table now and then (for teammates' names).
  useEffect(() => {
    refreshList();
    const t = setInterval(refreshList, table === undefined ? pollMs : pollMs * 3);
    return () => clearInterval(t);
  }, [refreshList, table]);

  // At a table: make sure this phone is still seated (after a reload), then follow the board.
  useEffect(() => {
    if (table === undefined) return;
    let alive = true;
    api.join(table, load(storageKey).name).then(() => { if (alive) void reread(); })
      .catch((e) => { if (alive) leaveToLobby(e instanceof Error ? e.message : String(e)); });
    const off = api.watch(table, (cell, on) => {
      setMarks((m) => { const n = new Set(m); if (on) n.add(cell); else n.delete(cell); return n; });
    });
    const t = setInterval(() => void reread(), pollMs);
    const wake = () => { if (document.visibilityState !== 'hidden') void reread(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { alive = false; off(); clearInterval(t); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, table]);

  // A new round (a clear-card round clears every board on the server): read the board again.
  const roundNo = extra?.round?.n;
  const seenRound = useRef(roundNo);
  useEffect(() => {
    if (roundNo === seenRound.current) return;
    seenRound.current = roundNo;
    void reread();
  }, [roundNo, reread]);

  // BINGO can be pressed again 10 s after a claim: redraw when that time is up.
  useEffect(() => {
    const ms = sentAt + BINGO_AGAIN_MS - Date.now();
    if (!sentAt || ms <= 0) return;
    const t = setTimeout(() => rerender((x) => x + 1), ms + 20);
    return () => clearTimeout(t);
  }, [sentAt]);

  const sitAt = async (go: () => Promise<number>) => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      const n = await go();
      update({ ...saved, table: n, taps: [] });
      setTableName('');
      refreshList();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); refreshList(); }
    finally { setBusy(false); }
  };

  /** A server refusal: back to the list if this phone isn't at the table any more; otherwise say so and catch up. */
  const refused = (e: unknown) => {
    const m = e instanceof Error ? e.message : String(e);
    if (m === NOT_HERE) { leaveToLobby(m); return; }
    setErr(m);
    void reread();
  };

  const card = table !== undefined ? phoneCard(def, table) : null;
  const free = card ? card.cells.map((c, i) => (c.kind === 'free' ? i : -1)).filter((i) => i >= 0) : [];
  const marked = card ? card.cells.map((c, i) => c.kind === 'free' || marks.has(i)) : [];

  /** Mark or unmark a square for everyone at the table: on screen now, then on the server. */
  const setSquare = (cell: number, on: boolean, taps: Saved['taps']) => {
    if (!card || table === undefined) return;
    const c = card.cells[cell];
    if (c.kind === 'free') return;
    seq.current++;
    pending.current++;
    setMarks((m) => { const n = new Set(m); if (on) n.add(cell); else n.delete(cell); return n; });
    update({ ...saved, taps });
    setErr(null);
    navigator.vibrate?.(12);
    api.mark(table, cell, on, c.kind === 'song' ? { song: Number(c.songId.slice(1)) } : { artist: c.artist })
      .catch(refused)
      .finally(() => { pending.current--; });
  };
  const toggle = (i: number) => {
    if (!card || card.cells[i].kind === 'free') return;
    const on = !marks.has(i);
    setSquare(i, on, [...(saved.taps ?? []), { cell: i, on }]);
  };
  const undo = () => {
    const last = saved.taps?.at(-1);
    if (!last) return;
    setSquare(last.cell, !last.on, saved.taps!.slice(0, -1));
  };
  const clear = async () => {
    if (table === undefined || !confirm('Clear the board for everyone at this table?')) return;
    seq.current++;
    pending.current++;
    setMarks(new Set());
    update({ ...saved, taps: [] });
    try { await api.clear(table); } catch (e) { refused(e); } finally { pending.current--; }
  };
  const bingo = async () => {
    if (table === undefined) return;
    setErr(null);
    try {
      await api.claim(table);
      setSentAt(Date.now());
      setMsg(`Sent! The host is checking table ${cardNo(table)}.`);
    } catch (e) { refused(e); }
  };
  const leave = async () => {
    await api.leave().catch(() => {});
    setMsg(null);
    leaveToLobby(null);
  };

  const recentlySent = Date.now() - sentAt < BINGO_AGAIN_MS;
  // BINGO unlocks once the table's board makes the round's pattern (free squares count).
  const round = extra?.round;
  const patternDone = !card || !round?.pattern || patternMade(marked, def.layout.size, round.pattern, round.custom);
  // Easy mode: light up squares whose song has been played (the phone's song ids are "p" + index).
  const calledIds = useMemo(() => new Set((extra?.called ?? []).map((i) => `p${i}`)), [extra?.called]);
  const played = card && extra?.called ? card.cells.map((c) => c.kind === 'song' && calledIds.has(c.songId)) : undefined;
  const ear = table !== undefined ? extra?.ear?.last?.cards?.[String(table)] : undefined;

  return (
    <>
      {err && <p role="alert" className="rounded-lg border border-deck-b/50 bg-deck-b/10 px-3 py-2">{err}</p>}
      {round && <p data-testid="phone-round" className="text-center font-display text-lg text-deck-a">Round {round.n} · {round.name}</p>}
      {!card ? (
        <div className="grid gap-3">
          <div className="panel grid gap-3 p-4">
            <label className="grid gap-1"><span className="label">Your first name (optional)</span>
              <input aria-label="Your first name (optional)" value={saved.name} maxLength={40} onChange={(e) => update({ ...saved, name: e.target.value })} />
            </label>
            <form className="grid gap-1" onSubmit={(e) => { e.preventDefault(); if (tableName.trim()) void sitAt(() => api.start(tableName, saved.name)); }}>
              <span className="label">Start a table</span>
              <div className="flex gap-2">
                <input aria-label="Table name" value={tableName} maxLength={40} placeholder="e.g. The Ear Worms" className="min-w-0 flex-1" onChange={(e) => setTableName(e.target.value)} />
                <button className="btn btn-b" disabled={busy || !tableName.trim()}>Start a table</button>
              </div>
            </form>
          </div>
          <section className="panel grid gap-2 p-4">
            <h2 className="font-bold">…or join a table</h2>
            {list && list.length === 0 && <p className="text-sm text-dim">No tables yet — start one, and your friends can join it.</p>}
            {list === null && <p className="text-sm text-dim">Finding tables…</p>}
            {!!list?.length && (
              <ul aria-label="Tables" className="grid gap-2">
                {list.map((t) => (
                  <li key={t.number} className="flex items-center gap-3 rounded-lg border border-rail px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{t.name}</div>
                      <div className="text-sm text-dim">
                        {t.players.filter(Boolean).length ? <span>{t.players.filter(Boolean).join(', ')} · </span> : null}
                        <span>{t.seats} of {TABLE_SEATS}</span>
                      </div>
                    </div>
                    <button type="button" className="btn" aria-label={`Join ${t.name}`} disabled={busy || t.seats >= TABLE_SEATS}
                      onClick={() => void sitAt(async () => { await api.join(t.number, saved.name); return t.number; })}>
                      {t.seats >= TABLE_SEATS ? 'Full' : 'Join'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <h2 className="truncate font-display text-2xl">{at?.name ?? ' '}</h2>
              {!!at?.players.filter(Boolean).length && <p className="text-sm text-dim">At this table: {at.players.filter(Boolean).join(', ')}</p>}
            </div>
            <span data-testid="table-number" className="font-display text-2xl text-deck-a">{cardNo(table!)}</span>
          </div>
          {(extra?.hints?.length || extra?.shown || extra?.recent?.length) ? (
            <div data-testid="phone-info" className="panel grid gap-1 px-3 py-2 text-sm">
              {extra.shown && <div>Now: <strong>{[extra.shown.title, extra.shown.artist].filter(Boolean).join(' — ')}</strong></div>}
              {extra.hints?.map((h, i) => <div key={i} className="font-mono">💡 {h}</div>)}
              {extra.recent?.length ? <div className="text-dim">Recently: {extra.recent.slice(0, 3).join(' · ')}</div> : null}
            </div>
          ) : null}
          {ear && <p data-testid="phone-ear" role="status" className="panel px-3 py-2 text-center font-bold text-deck-a">{phoneLine(ear[1], ear[0])}</p>}
          {played && <p className="px-1 text-xs text-dim">Easy mode: glowing squares have been played — tap them to mark.</p>}
          <p className="px-1 text-sm text-dim">Anyone at the table can tap a square — it changes for everyone.</p>
          <div className="aspect-square w-full">
            <CardGrid card={card} layout={{ ...def.layout, themeLabel: at?.name || def.layout.themeLabel }} songsById={songs}
              style={{ ...DEFAULT_STYLE, title: def.title }} marked={marked} played={played} onToggle={toggle} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn" disabled={!saved.taps?.length} onClick={undo}>Undo</button>
            <button type="button" className="btn" onClick={clear}>Clear card</button>
          </div>
          <button type="button" className="btn btn-b py-4 font-display text-3xl" disabled={recentlySent || !patternDone} onClick={bingo}>BINGO!</button>
          {!patternDone && round && <p className="text-center text-sm text-dim">Mark this round’s pattern ({round.name}) to call BINGO.</p>}
          {msg && recentlySent && <p role="status" className="text-center text-xl text-ok">{msg}</p>}
          <div className="mt-4 flex justify-center text-sm">
            <button type="button" className="btn" onClick={leave}>Leave table</button>
          </div>
          {free.length > 0 && <span className="sr-only">The middle square is free.</span>}
        </>
      )}
    </>
  );
}
