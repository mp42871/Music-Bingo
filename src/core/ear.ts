import type { Card } from './types';

/** Fastest Ear: a daub or un-daub that reached the live-play service during a race. */
export interface RaceDaub {
  /** Arrival order. */
  id: number;
  card: number;
  /** The square's position on the card. */
  cell: number;
  /** What the phone said the square holds: a song (index in the phones' song list) or an artist. */
  song: number | null;
  artist: string | null;
  /** A daub (true) or an un-daub (false). */
  on: boolean;
  /** The service's fingerprint of the phone (never its private id). */
  device: string;
  /** Race time when it arrived (paused time left out). */
  ms: number;
}
export interface EarResult { card: number; name: string; device: string; ms: number }
/** One raced song's results, fastest first (kept with the game for Bingo Wrapped). */
export interface EarRecord { songId: string; results: EarResult[] }

/** A phone with this many wrong daubs in a race before its first right one is out for that song. */
export const WRONG_LIMIT = 3;

/**
 * Who spotted the song, fastest first. Each daub is checked against the real card (anything that
 * doesn't match is thrown away); a phone counts once, with its first right daub.
 */
export function judgeRace(race: { song: number; artist: string }, daubs: RaceDaub[], cardAt: (n: number) => Card | null, nameOf: (n: number) => string): EarResult[] {
  const wrong = new Map<string, number>();
  const done = new Set<string>();
  const out: EarResult[] = [];
  for (const x of [...daubs].sort((a, b) => a.id - b.id)) {
    if (!x.on || done.has(x.device)) continue;
    const cell = cardAt(x.card)?.cells[x.cell];
    let hit: boolean;
    if (cell?.kind === 'song' && x.song !== null && cell.songId === `p${x.song}`) hit = x.song === race.song;
    else if (cell?.kind === 'artist' && x.artist !== null && cell.artist === x.artist) hit = x.artist === race.artist;
    else continue;
    if (!hit) { wrong.set(x.device, (wrong.get(x.device) ?? 0) + 1); continue; }
    done.add(x.device);
    if ((wrong.get(x.device) ?? 0) >= WRONG_LIMIT) continue;
    out.push({ card: x.card, name: nameOf(x.card) || cardLabel(x.card), device: x.device, ms: x.ms });
  }
  return out.sort((a, b) => a.ms - b.ms);
}

export const earTime = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
export const cardLabel = (n: number) => `Card #${String(n).padStart(4, '0')}`;
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const end = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${end}`;
}
export const badgeText = (name: string, ms: number) => `⚡ ${name} spotted it in ${earTime(ms)}!`;
export const phoneLine = (rank: number, ms: number) =>
  rank === 1 ? `⚡ Fastest! You spotted it in ${earTime(ms)}` : `⚡ You spotted it in ${earTime(ms)} — ${ordinal(rank)} fastest`;
export const djLine = (r: EarResult[]) =>
  r.length ? `⚡ Fastest Ear: ${r[0].name} ${earTime(r[0].ms)} · ${r.length} spotted it` : '⚡ Fastest Ear: nobody spotted it';
