import { cardLabel, type EarRecord } from './ear';

/** Bingo Wrapped: end-of-night awards for phone players, worked out from what the phones did. */
export type AwardId = 'ear' | 'overthinker' | 'deepCuts' | 'trigger';
export const AWARD_ORDER: AwardId[] = ['ear', 'overthinker', 'deepCuts', 'trigger'];
export const AWARDS: Record<AwardId, { emoji: string; title: string }> = {
  ear: { emoji: '⚡', title: 'Fastest Ear' },
  overthinker: { emoji: '🤔', title: 'The Overthinker' },
  deepCuts: { emoji: '💿', title: 'Deep Cuts Legend' },
  trigger: { emoji: '🚨', title: 'Trigger-Happy' },
};
export interface Award {
  id: AwardId; emoji: string; title: string;
  /** Who won it (shared on a tie, at most 3). */
  names: string[];
  /** Every card the winning phones held (so a phone can tell it won). */
  cards: number[];
  detail: string;
}
/** The awards and when they were made (the players' screen times its slides from then). */
export interface Wrapped { awards: Award[]; at: number }
export interface WrappedInput {
  ears: EarRecord[];
  undaubs: { card: number; device: string }[];
  /** The card number of each NOT YET claim. */
  notYet: number[];
  /** Card → phone fingerprint, from live play. */
  devices: Record<number, string>;
  /** Card → first name given when joining. */
  names: Record<number, string>;
  /** Phone cards in the game. */
  phoneCards: number;
  off: AwardId[];
}

const MAX_SHARED = 3;
const MIN_EAR_SONGS = 3;
const MIN_UNDAUBS = 3;
const MIN_DEEP_CUT_CARDS = 3;

export const awardNames = (a: Award) => a.names.join(' & ');

export function computeAwards(input: WrappedInput): Award[] {
  const { ears, undaubs, notYet, devices, names, phoneCards, off } = input;

  // Which phone each card is on: live play's record, else a phone seen daubing it, else the card alone.
  const seen = new Map<number, string>();
  for (const r of ears) for (const x of r.results) if (!seen.has(x.card)) seen.set(x.card, x.device);
  for (const x of undaubs) if (!seen.has(x.card)) seen.set(x.card, x.device);
  const keyOf = (card: number) => devices[card] ?? seen.get(card) ?? `card:${card}`;

  const cardsOf = new Map<string, Set<number>>();
  const note = (card: number) => {
    const k = keyOf(card);
    if (!cardsOf.has(k)) cardsOf.set(k, new Set());
    cardsOf.get(k)!.add(card);
    return k;
  };
  for (const c of Object.keys(devices)) note(Number(c));
  for (const r of ears) for (const x of r.results) note(x.card);
  for (const x of undaubs) note(x.card);
  for (const c of notYet) note(c);

  const earNames = new Map<number, string>();
  for (const r of ears) for (const x of r.results) if (x.name && x.name !== cardLabel(x.card) && !earNames.has(x.card)) earNames.set(x.card, x.name);
  const sortedCards = (k: string) => [...(cardsOf.get(k) ?? [])].sort((a, b) => a - b);
  const nameOf = (k: string) => {
    const cards = sortedCards(k);
    for (const c of cards) if (names[c]) return names[c];
    for (const c of cards) if (earNames.has(c)) return earNames.get(c)!;
    return cardLabel(cards[0]);
  };

  /** The players with the best score (lower or higher wins); more than 3 tied → nobody stands out. */
  const best = (scores: Map<string, number[]>, better: (a: number[], b: number[]) => number): string[] => {
    const all = [...scores.entries()];
    if (!all.length) return [];
    all.sort((a, b) => better(a[1], b[1]));
    const top = all.filter((x) => better(x[1], all[0][1]) === 0).map((x) => x[0]);
    if (top.length > MAX_SHARED) return [];
    return top.sort((a, b) => sortedCards(a)[0] - sortedCards(b)[0]);
  };
  const award = (id: AwardId, winners: string[], detail: string): Award => ({
    id, ...AWARDS[id], names: winners.map(nameOf), cards: winners.flatMap(sortedCards).sort((a, b) => a - b), detail,
  });

  const out: Award[] = [];
  for (const id of AWARD_ORDER) {
    if (off.includes(id)) continue;
    if (id === 'ear') {
      const times = new Map<string, number[]>();
      for (const r of ears) {
        const done = new Set<string>();
        for (const x of r.results) {
          const k = keyOf(x.card);
          if (done.has(k)) continue;
          done.add(k);
          times.set(k, [...(times.get(k) ?? []), x.ms]);
        }
      }
      // score: [average ms, songs]
      const scores = new Map([...times].filter(([, t]) => t.length >= MIN_EAR_SONGS).map(([k, t]) => [k, [t.reduce((a, b) => a + b, 0) / t.length, t.length]]));
      const w = best(scores, (a, b) => a[0] - b[0]);
      if (w.length) {
        const [avg, n] = scores.get(w[0])!;
        out.push(award(id, w, `${(avg / 1000).toFixed(1)} s average over ${n} songs`));
      }
    } else if (id === 'overthinker') {
      const counts = new Map<string, number[]>();
      for (const x of undaubs) { const k = keyOf(x.card); counts.set(k, [(counts.get(k)?.[0] ?? 0) + 1]); }
      const scores = new Map([...counts].filter(([, [n]]) => n >= MIN_UNDAUBS));
      const w = best(scores, (a, b) => b[0] - a[0]);
      if (w.length) out.push(award(id, w, `Took ${scores.get(w[0])![0]} marks back off`));
    } else if (id === 'deepCuts') {
      if (phoneCards < MIN_DEEP_CUT_CARDS) continue;
      // score: [deep cuts, total ms on them]
      const scores = new Map<string, number[]>();
      for (const r of ears) {
        const who = new Set(r.results.map((x) => keyOf(x.card)));
        if (who.size !== 1) continue;
        const k = [...who][0];
        const ms = r.results[0].ms;
        const [n, total] = scores.get(k) ?? [0, 0];
        scores.set(k, [n + 1, total + ms]);
      }
      const w = best(scores, (a, b) => b[0] - a[0] || a[1] - b[1]);
      if (w.length) { const n = scores.get(w[0])![0]; out.push(award(id, w, `The only one to spot ${n} song${n === 1 ? '' : 's'}`)); }
    } else {
      const counts = new Map<string, number[]>();
      for (const c of notYet) { const k = keyOf(c); counts.set(k, [(counts.get(k)?.[0] ?? 0) + 1]); }
      const w = best(counts, (a, b) => b[0] - a[0]);
      if (w.length) { const n = counts.get(w[0])![0]; out.push(award(id, w, `Called BINGO too soon ${n === 1 ? 'once' : `${n} times`}`)); }
    }
  }
  return out;
}
