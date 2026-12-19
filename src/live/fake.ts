import type { PhoneDef } from '../core/phone';
import { LIVE_REFUSALS, randomCode, type LiveBackend, type LiveClaim, type LiveExtra } from './types';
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
  const watchers = new Set<{ code: string; on: { players(cards: number[]): void; claim(c: LiveClaim): void } }>();
  let id = 0;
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
      return Object.fromEntries(players.filter((p) => p.code === code && p.name).map((p) => [p.cardNumber, p.name]));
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
