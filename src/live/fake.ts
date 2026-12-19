import type { PhoneDef } from '../core/phone';
import { LIVE_REFUSALS, randomCode, tidyTableName, type LiveBackend, type LiveClaim, type LiveExtra, type LiveTable } from './types';
import { MAX_TABLES, TABLE_SEATS } from '../core/tables';
import type { RemoteMsg } from './remote';
import type { RaceDaub } from '../core/ear';

/** Host-remote rooms, shared by every fake backend (like one real live-play project). */
const rooms = new Map<string, Set<(m: RemoteMsg) => void>>();

/** In-memory live backend shared by host and players (tests, and a single-browser demo). */
export function createFakeBackend(opts: { now?: () => number } = {}): LiveBackend & {
  claims: LiveClaim[]; players: { code: string; cardNumber: number; name: string; device: string }[];
  daubs: (RaceDaub & { code: string; race: number | null })[];
} {
  const now = opts.now ?? Date.now;
  // Fastest Ear: one race per game code at a time; daubs stamped with the race time.
  const races = new Map<string, { song: number; start: number; pausedAt: number | null; pausedMs: number; ended: boolean }>();
  const daubs: (RaceDaub & { code: string; race: number | null })[] = [];
  let daubId = 0;
  const games = new Map<string, { title: string; def: PhoneDef; status: 'open' | 'closed'; extra?: LiveExtra }>();
  const players: { code: string; cardNumber: number; name: string; device: string }[] = [];
  const count = (code: string) => { for (const w of watchers) if (w.code === code) w.on.players(players.filter((p) => p.code === code).map((p) => p.cardNumber)); };
  const claims: LiveClaim[] = [];
  const watchers = new Set<{ code: string; on: Parameters<LiveBackend['watch']>[1] }>();
  let id = 0;
  // Table vs Table: tables, the phones at them (one table per phone), each board's marked squares and who's listening to it.
  const tables: { code: string; number: number; name: string }[] = [];
  const members: { code: string; device: string; number: number; name: string }[] = [];
  const marks = new Map<string, Set<number>>();
  const boardWatchers = new Map<string, Set<(cell: number, on: boolean) => void>>();
  const refuse = (why: keyof typeof LIVE_REFUSALS): never => { throw new Error(LIVE_REFUSALS[why](0)); };
  const listTables = (code: string): LiveTable[] => tables.filter((x) => x.code === code).sort((a, b) => a.number - b.number).map((x) => {
    const at = members.filter((m) => m.code === code && m.number === x.number);
    return { number: x.number, name: x.name, players: at.map((m) => m.name), seats: at.length };
  });
  const tablesChanged = (code: string) => { for (const w of watchers) if (w.code === code) w.on.tables?.(listTables(code)); };
  const board = (code: string, n: number) => { const k = `${code}:${n}`; if (!marks.has(k)) marks.set(k, new Set()); return marks.get(k)!; };
  const setMark = (code: string, n: number, cell: number, on: boolean) => {
    const b = board(code, n);
    if (on) b.add(cell); else b.delete(cell);
    for (const f of boardWatchers.get(`${code}:${n}`) ?? []) f(cell, on);
  };
  const seated = (code: string, n: number, device: string) => {
    if (games.get(code)?.status !== 'open') refuse('closed');
    if (!members.some((m) => m.code === code && m.number === n && m.device === device)) refuse('not_at_table');
  };
  const sit = (code: string, n: number, name: string, device: string) => {
    const i = members.findIndex((m) => m.code === code && m.device === device);
    if (i >= 0) members.splice(i, 1);
    members.push({ code, device, number: n, name: name.trim().slice(0, 40) });
  };
  return {
    claims, players, daubs,
    async publish(title, def, reuse) {
      const code = reuse && games.has(reuse) ? reuse : (() => { let c; do c = randomCode(); while (games.has(c)); return c; })();
      games.set(code, { title, def, status: 'open' });
      return code;
    },
    async close(code) { const g = games.get(code); if (g) g.status = 'closed'; },
    async forward(from, to) { const g = games.get(from); if (g) { g.status = 'closed'; g.def = { ...g.def, next: to }; } },
    watch(code, on) {
      const w = { code, on };
      watchers.add(w);
      on.players(players.filter((p) => p.code === code).map((p) => p.cardNumber));
      on.tables?.(listTables(code));
      for (const c of claims) if (c.code === code && c.at > Date.now() - 120_000) on.claim(c); // like after a refresh
      return () => watchers.delete(w);
    },
    async getGame(code) { const g = games.get(code); return g ? { code, ...g } : null; },
    async gameStatus(code) { const g = games.get(code); return g ? { status: g.status, ...(g.def.next ? { next: g.def.next } : {}), ...(g.extra ? { extra: g.extra } : {}) } : null; },
    async setExtra(code, extra) { const g = games.get(code); if (g) g.extra = extra; },
    async takenNumbers(code) { return players.filter((p) => p.code === code).map((p) => p.cardNumber); },
    async join(code, cardNumber, name, device) {
      const g = games.get(code);
      if (g?.status !== 'open') throw new Error(LIVE_REFUSALS.closed(cardNumber));
      if (cardNumber < 5000 && g.def.printed && !g.def.printed.some(([n]) => n === cardNumber)) throw new Error(LIVE_REFUSALS.not_printed(cardNumber));
      const held = players.find((p) => p.code === code && p.cardNumber === cardNumber);
      if (held && held.device !== device) throw new Error(LIVE_REFUSALS.taken(cardNumber));
      if (held) { held.name = name; return; }
      players.push({ code, cardNumber, name, device });
      count(code);
    },
    async leave(code, cardNumber, device) {
      const i = players.findIndex((p) => p.code === code && p.cardNumber === cardNumber && p.device === device);
      if (i >= 0) { players.splice(i, 1); count(code); }
    },
    async claim(code, cardNumber, name, device, marks) {
      if (games.get(code)?.status !== 'open') throw new Error(LIVE_REFUSALS.closed(cardNumber));
      if (!players.some((p) => p.code === code && p.cardNumber === cardNumber && p.device === device)) throw new Error(LIVE_REFUSALS.not_joined(cardNumber));
      const c = { id: String(++id), code, cardNumber, name, at: Date.now(), marks: marks ?? null };
      claims.push(c);
      for (const w of watchers) if (w.code === code) w.on.claim(c);
    },
    async daub(code, cardNumber, cell, what, on, device) {
      if (games.get(code)?.status !== 'open') return;
      if (!players.some((p) => p.code === code && p.cardNumber === cardNumber && p.device === device)) return;
      const r = races.get(code);
      const open = r && !r.ended ? r : null;
      daubs.push({
        id: ++daubId, code, card: cardNumber, cell, song: what.song ?? null, artist: what.artist ?? null, on, device: `#${device}`,
        race: open?.song ?? null, ms: open ? Math.max(0, (open.pausedAt ?? now()) - open.start - open.pausedMs) : 0,
      });
    },
    async race(code, song, step) {
      const r = races.get(code);
      if (step === 'start') {
        for (const x of daubs) if (x.code === code && x.race === song) x.race = null;
        races.set(code, { song, start: now(), pausedAt: null, pausedMs: 0, ended: false });
        return;
      }
      if (!r || r.song !== song || r.ended) return;
      if (step === 'pause' && r.pausedAt === null) r.pausedAt = now();
      if (step === 'resume' && r.pausedAt !== null) { r.pausedMs += now() - r.pausedAt; r.pausedAt = null; }
      if (step === 'end') r.ended = true;
    },
    async raceDaubs(code, song) {
      return daubs.filter((x) => x.code === code && x.race === song).map(({ code: _c, race: _r, ...x }) => x);
    },
    async playerNames(code) {
      return {
        ...Object.fromEntries(players.filter((p) => p.code === code && p.name).map((p) => [p.cardNumber, p.name])),
        ...Object.fromEntries(tables.filter((x) => x.code === code).map((x) => [x.number, x.name])),
      };
    },
    async tables(code) { return listTables(code); },
    async startTable(code, tableName, name, device) {
      const g = games.get(code);
      if (g?.status !== 'open') refuse('closed');
      if (!g!.def.tables) refuse('not_tables');
      const t = tidyTableName(tableName);
      if (!t || t.length > 40) refuse('bad_name');
      const mine = tables.filter((x) => x.code === code);
      if (mine.some((x) => x.name.toLowerCase() === t.toLowerCase())) refuse('name_taken');
      if (mine.length >= MAX_TABLES) refuse('too_many_tables');
      let n: number;
      do n = 5000 + Math.floor(Math.random() * 5000); while (mine.some((x) => x.number === n));
      tables.push({ code, number: n, name: t });
      sit(code, n, name, device);
      tablesChanged(code);
      return n;
    },
    async joinTable(code, table, name, device) {
      if (games.get(code)?.status !== 'open') refuse('closed');
      if (!tables.some((x) => x.code === code && x.number === table)) refuse('no_table');
      const here = members.find((m) => m.code === code && m.number === table && m.device === device);
      if (here) { here.name = name.trim().slice(0, 40); tablesChanged(code); return; }
      if (members.filter((m) => m.code === code && m.number === table).length >= TABLE_SEATS) refuse('table_full');
      sit(code, table, name, device);
      tablesChanged(code);
    },
    async leaveTable(code, device) {
      const i = members.findIndex((m) => m.code === code && m.device === device);
      if (i >= 0) { members.splice(i, 1); tablesChanged(code); }
    },
    async tableMarks(code, table) { return [...board(code, table)].sort((a, b) => a - b); },
    async markTable(code, table, cell, on, what, device) {
      seated(code, table, device);
      setMark(code, table, cell, on);
      const r = races.get(code);
      const open = r && !r.ended ? r : null;
      daubs.push({
        id: ++daubId, code, card: table, cell, song: what.song ?? null, artist: what.artist ?? null, on, device: `table:${table}`,
        race: open?.song ?? null, ms: open ? Math.max(0, (open.pausedAt ?? now()) - open.start - open.pausedMs) : 0,
      });
    },
    async clearTable(code, table, device) {
      seated(code, table, device);
      for (const cell of [...board(code, table)]) setMark(code, table, cell, false);
    },
    async claimTable(code, table, device) {
      seated(code, table, device);
      const c = { id: String(++id), code, cardNumber: table, name: tables.find((x) => x.code === code && x.number === table)?.name ?? '', at: Date.now(), marks: [...board(code, table)].sort((a, b) => a - b) };
      claims.push(c);
      for (const w of watchers) if (w.code === code) w.on.claim(c);
    },
    watchTable(code, table, onMark) {
      const k = `${code}:${table}`;
      if (!boardWatchers.has(k)) boardWatchers.set(k, new Set());
      boardWatchers.get(k)!.add(onMark);
      return () => { boardWatchers.get(k)?.delete(onMark); };
    },
    async clearTables(code) {
      // Like the server: the boards are emptied without telling each phone (phones re-read on the new round).
      for (const [k, b] of marks) if (k.startsWith(`${code}:`)) b.clear();
    },
    async undaubs(code) {
      return daubs.filter((x) => x.code === code && !x.on).map((x) => ({ card: x.card, device: x.device }));
    },
    async playerDevices(code) {
      return Object.fromEntries(players.filter((p) => p.code === code).map((p) => [p.cardNumber, `#${p.device}`]));
    },
    remote(secret, onMsg, onStatus) {
      const room = rooms.get(secret) ?? new Set();
      rooms.set(secret, room);
      // Each link gets its own handler, so a message never comes back to the device that sent it.
      const mine = (m: RemoteMsg) => onMsg(structuredClone(m));
      room.add(mine);
      onStatus?.(true);
      return {
        send(m) { for (const h of [...room]) if (h !== mine) h(m); },
        close() { room.delete(mine); if (!room.size) rooms.delete(secret); },
      };
    },
  };
}
