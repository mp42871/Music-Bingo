import { cleanTitle } from './io';
import type { Song } from './types';

/** "Dancing Queen" → "D______ Q____" (letters hidden, spaces and punctuation kept). */
export function maskTitle(title: string): string {
  return title.split(/(\s+)/).map((w) => (/^\s+$/.test(w) ? w : w.replace(/[\p{L}\p{N}]/gu, (ch, i) => (i === w.search(/[\p{L}\p{N}]/u) ? ch : '_')))).join('');
}

/**
 * Spotify's year is the album's: a greatest-hits album, a remaster or a live album gives the wrong year,
 * so the year hint is left out for those.
 */
const LATER_ALBUM = /remaster|greatest|best of|hits|collection|anthology|essential|anniversary|deluxe|edition|compilation|gold|platinum|ultimate|definitive|years|live|now that'?s what|soundtrack/i;
export const laterRelease = (s: Song) => LATER_ALBUM.test(s.album);

/**
 * Hints for a song, easiest-to-guess last: decade/year, artist's first letter, the title's shape,
 * then the artist. Given one at a time when players are struggling.
 */
export function songHints(song: Song): string[] {
  const title = song.displayTitle ?? cleanTitle(song.title);
  const out: string[] = [];
  if (song.year && !laterRelease(song)) out.push(`Released in ${song.year}`);
  const artist = song.artist.trim();
  if (artist) out.push(`Artist starts with “${artist[0].toUpperCase()}”`);
  const words = title.trim().split(/\s+/).length;
  out.push(`Title: ${maskTitle(title)}  (${words} word${words === 1 ? '' : 's'})`);
  if (artist) out.push(`Artist: ${artist}`);
  return out;
}

/** How many hints are showing: the host's taps, or more as the clip goes on when automatic hints are on. */
export function hintCount(manual: number, autoEverySec: number, clipElapsedMs: number, max: number): number {
  const auto = autoEverySec > 0 ? Math.floor(clipElapsedMs / (autoEverySec * 1000)) : 0;
  return Math.min(max, Math.max(manual, auto));
}
