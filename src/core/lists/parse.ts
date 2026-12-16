import { manualSong } from '../manualSongs';
import type { Song } from '../types';

/** One song in a built-in list: `Artist - Title`, then optionally ` | 1984` (release year) and ` | E` (explicit lyrics). */
export interface ListLine { artist: string; title: string; year?: number; explicit?: boolean }

export function parseListLine(raw: string): ListLine {
  const [main, ...tags] = raw.split(' | ').map((x) => x.trim());
  const i = main.indexOf(' - ');
  const line: ListLine = i < 0 ? { artist: '', title: main } : { artist: main.slice(0, i).trim(), title: main.slice(i + 3).trim() };
  for (const t of tags) {
    if (/^\d{4}$/.test(t)) line.year = Number(t);
    else if (t === 'E') line.explicit = true;
  }
  return line;
}

export function parseList(text: string): ListLine[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map(parseListLine);
}

/** A built-in list song as a play-it-yourself song. */
export function listSong(l: ListLine): Song {
  return { ...manualSong(l), ...(l.year ? { year: l.year } : {}), explicit: !!l.explicit };
}
