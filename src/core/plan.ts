import { shuffle } from './rng';
import type { Card, Song } from './types';

/**
 * The call number (1 = first song of the game) on which the first of these cards completes a pattern,
 * if songs are called in this order after the ones already called. 0 = a card already has it; null = never.
 */
export function firstBingoAt(
  cards: Card[], masks: number[][], songsById: Map<string, Song>, called: readonly string[], upcoming: readonly string[],
): number | null {
  const at = new Map<string, number>();
  for (const id of called) at.set(id, 0);
  upcoming.forEach((id, i) => { if (!at.has(id)) at.set(id, called.length + 1 + i); });
  // Artist squares are marked by the first song by that artist.
  const artistAt = new Map<string, number>();
  for (const [id, t] of at) {
    const a = songsById.get(id)?.artist;
    if (a !== undefined && t < (artistAt.get(a) ?? Infinity)) artistAt.set(a, t);
  }
  let best = Infinity;
  for (const card of cards) {
    const cellAt = card.cells.map((c) => (c.kind === 'free' ? 0 : c.kind === 'song' ? at.get(c.songId) ?? Infinity : artistAt.get(c.artist) ?? Infinity));
    for (const m of masks) {
      let done = 0;
      for (const i of m) { if (cellAt[i] > done) done = cellAt[i]; if (done >= best) break; }
      if (done < best) best = done;
    }
  }
  return best === Infinity ? null : best;
}

export interface PlanResult {
  /** The upcoming songs in their new order. */
  order: string[];
  /** Call number of the first bingo with that order (0 = already happened, null = never). */
  firstAt: number | null;
}

/**
 * Re-orders the songs still to come so the first bingo among `cards` lands as close as possible to
 * call number `target`. Songs already called never move. Tries many orders: some built around one card
 * finishing exactly on the target song, then nudges songs that finish a card too early to later on.
 */
export function planOrder(opts: {
  cards: Card[]; masks: number[][]; songsById: Map<string, Song>;
  called: readonly string[]; upcoming: readonly string[]; target: number;
  rand?: () => number; tries?: number;
}): PlanResult {
  const { cards, masks, songsById, called, upcoming, target } = opts;
  const rand = opts.rand ?? Math.random;
  const tries = opts.tries ?? 60;
  const eval_ = (o: string[]) => firstBingoAt(cards, masks, songsById, called, o);
  const score = (f: number | null) => (f === null ? 1e6 : Math.abs(f - target) + (f < target ? 0.5 : 0));

  let best: PlanResult = { order: [...upcoming], firstAt: eval_([...upcoming]) };
  if (!cards.length || !upcoming.length || best.firstAt === 0 || best.firstAt === target) return best;

  const calledSet = new Set(called);
  const slot = (call: number) => call - called.length - 1; // index in `upcoming` of a call number
  const tSlot = Math.max(0, Math.min(upcoming.length - 1, slot(target)));
  const byArtist = new Map<string, string[]>();
  for (const id of upcoming) { const a = songsById.get(id)?.artist; if (a !== undefined) byArtist.set(a, [...(byArtist.get(a) ?? []), id]); }

  /** An order where one card's pattern is finished by the song at the target slot. */
  const aimed = (): string[] => {
    const card = cards[Math.floor(rand() * cards.length)];
    const mask = masks[Math.floor(rand() * masks.length)];
    const need: string[] = [];
    for (const i of mask) {
      const c = card.cells[i];
      if (c.kind === 'song' && !calledSet.has(c.songId) && upcoming.includes(c.songId)) need.push(c.songId);
      if (c.kind === 'artist') {
        const opts2 = byArtist.get(c.artist);
        if (opts2 && ![...calledSet].some((id) => songsById.get(id)?.artist === c.artist)) need.push(opts2[Math.floor(rand() * opts2.length)]);
      }
    }
    const needs = [...new Set(need)];
    if (!needs.length || needs.length > upcoming.length) return shuffle(upcoming, rand);
    const last = Math.max(tSlot, needs.length - 1);
    const early = shuffle(Array.from({ length: last }, (_, i) => i), rand).slice(0, needs.length - 1);
    const out: (string | null)[] = Array(upcoming.length).fill(null);
    const [finisher, ...rest] = shuffle(needs, rand);
    out[last] = finisher;
    rest.forEach((id, k) => { out[early[k]] = id; });
    const others = shuffle(upcoming.filter((id) => !needs.includes(id)), rand);
    return out.map((x) => x ?? others.shift()!);
  };

  /** A card finishes too early: move the song that finished it to somewhere after the target. */
  const delay = (o: string[], f: number): string[] => {
    const i = slot(f);
    if (i < 0 || i >= o.length) return o;
    const next = [...o];
    const [id] = next.splice(i, 1);
    const from = Math.min(next.length, tSlot + 1);
    next.splice(from + Math.floor(rand() * (next.length - from + 1)), 0, id);
    return next;
  };

  for (let t = 0; t < tries && best.firstAt !== target; t++) {
    let o = t % 3 === 2 ? shuffle(upcoming, rand) : aimed();
    let f = eval_(o);
    for (let k = 0; k < 40 && f !== null && f > 0 && f < target; k++) { o = delay(o, f); f = eval_(o); }
    if (score(f) < score(best.firstAt)) best = { order: o, firstAt: f };
  }
  return best;
}
