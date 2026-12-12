import { hashSeed } from './rng';
import type { Song } from './types';

/**
 * Songs without any service attached ("play it yourself"): the host plays each one from any app — Apple Music,
 * YouTube Music, a CD — and presses Played. Same title and artist always give the same song.
 */
export function manualSong(line: { title: string; artist: string; categories?: string[]; startMs?: number }): Song {
  const key = `${line.artist.trim()}|${line.title.trim()}`.toLowerCase().replace(/\s+/g, ' ');
  const id = `manual:${hashSeed(key).toString(36)}${hashSeed(`${key}#`).toString(36)}`;
  return {
    id, uri: id, title: line.title.trim(), artist: line.artist.trim(), album: '', durationMs: 0,
    categories: line.categories ?? [], ...(line.startMs !== undefined ? { startMs: line.startMs } : {}),
  };
}
