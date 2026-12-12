import { CURATED } from '../core/curatedLists';
import { manualSong } from '../core/manualSongs';
import { shuffle, uid } from '../core/rng';
import type { Game, Pool, Song } from '../core/types';
import { listGames } from '../db/repo';
import { parseCurated } from '../spotify/curated';
import { saveGameFromSongs } from './quickGame';

export const PRACTICE_NAME = 'Practice game';
export const STARTER_NAME = 'Starter: sing-along classics';

/** Well-known sing-along songs as play-it-yourself songs: no music service needed. */
export function starterSongs(n = 40): Song[] {
  return shuffle(parseCurated(CURATED.karaoke), Math.random).slice(0, n).map((l) => manualSong(l));
}

export function starterPool(): Pool {
  const now = Date.now();
  return { id: uid(), name: STARTER_NAME, songs: starterSongs(), categories: [], createdAt: now, updatedAt: now };
}

/** A game to try the DJ screen with: 30 songs you play yourself and 10 cards. Reuses an unfinished one. */
export async function practiceGame(): Promise<Game> {
  const open = (await listGames()).find((g) => g.name === PRACTICE_NAME && g.status !== 'finished');
  if (open) return open;
  return (await saveGameFromSongs(PRACTICE_NAME, starterSongs(30), { songs: 30, cards: 10, size: 5 })).game;
}
