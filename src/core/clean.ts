import type { Song } from './types';

export const isExplicit = (s: Song) => s.explicit === true;

/**
 * Clean songs only: explicit songs are left out of the playlist (not on cards, never played) unless the host
 * ticked "Use" on that song themselves (`excluded: false`).
 */
export function leaveOutExplicit(songs: Song[]): { songs: Song[]; leftOut: number } {
  let leftOut = 0;
  const out = songs.map((s) => {
    if (!isExplicit(s) || s.excluded !== undefined) return s;
    leftOut++;
    return { ...s, excluded: true };
  });
  return { songs: leftOut ? out : songs, leftOut };
}
