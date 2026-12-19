import type { Preset } from '../presets';
import type { Song } from '../types';
import { DECADE_LISTS } from './decades';
import { GENRE_LISTS } from './genres';
import { parseList, listSong, type ListLine } from './parse';

/** Every built-in list a category can be cut from, by id. */
export const LIST_SOURCES: Record<string, string> = { ...DECADE_LISTS, ...GENRE_LISTS };

/** A category's built-in songs (no repeats): its own lists, cut to its years, or its hand-picked list. */
export function builtinLines(p: Preset): ListLine[] {
  const lines = p.list
    ? p.list.from.flatMap((id) => parseList(LIST_SOURCES[id] ?? ''))
      .filter((l) => !p.list!.years || (l.year !== undefined && l.year >= p.list!.years[0] && l.year <= p.list!.years[1]))
    : parseList(p.songs ?? '');
  const seen = new Set<string>();
  return lines.filter((l) => {
    const k = `${l.artist}|${l.title}`.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The category as play-it-yourself songs; Clean songs only leaves explicit ones out. */
export function builtinSongs(p: Preset, opts: { clean: boolean }): Song[] {
  return builtinLines(p).filter((l) => !opts.clean || !l.explicit).map(listSong);
}

/** What to search YouTube for to find playlists for this category. */
export function youtubeWords(p: Preset): string {
  if (p.yt) return p.yt;
  if (p.group === 'Decades') return `${p.name} hits`;
  if (p.group === 'Genres') return `best ${p.name} songs`;
  return `${p.name} songs`;
}
