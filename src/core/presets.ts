import { buildSearchQuery, type SearchFilters } from '../spotify/query';
import { CURATED } from './curatedLists';

export const PRESET_GROUPS = ['Decades', 'Genres', 'Occasions', 'Themes'] as const;
export type PresetGroup = (typeof PRESET_GROUPS)[number];

export interface Preset {
  id: string; name: string; group: PresetGroup;
  /** One search with filters… */
  query?: SearchFilters;
  /** …or several Spotify searches mixed together (used instead of `query` when both are set)… */
  queries?: string[];
  /** …or a hand-picked list ("Artist - Title" per line) looked up song by song. */
  songs?: string;
  /** Play it yourself: the built-in lists this category is cut from (by id), optionally only songs from these years. */
  list?: { from: string[]; years?: [number, number] };
  /** YouTube: search words when the default ("80s hits", "best Disco songs", "Christmas songs") reads badly. */
  yt?: string;
}

const DEC_GENRES = ['pop', 'rock', 'hip-hop', 'dance', 'r-n-b', 'country', 'indie', 'soul'];
const DEC_WORDS = ['love', 'night', 'baby', 'heart', 'dance', 'girl', 'time', 'world'];
/**
 * A span of years as many searches taken in turn — the span, each year, the big genres and common
 * title words — so a 75-song game fills even when Spotify gives only a few results per search.
 */
function decadeQueries(from: number, to: number): string[] {
  const span = `year:${from}-${to}`;
  const years = Array.from({ length: to - from + 1 }, (_, i) => `year:${from + i}`);
  const genres = DEC_GENRES.map((g) => `genre:"${g}" ${span}`);
  const words = DEC_WORDS.map((w) => `${w} ${span}`);
  const out = [span];
  for (let i = 0; i < Math.max(years.length, genres.length, words.length); i++) out.push(...[years[i], genres[i], words[i]].filter(Boolean));
  return [...new Set(out)];
}
const dec = (id: string, name: string, from: number, to: number, list: Preset['list'], yt?: string): Preset =>
  ({ id, name, group: 'Decades', query: { yearFrom: from, yearTo: to }, queries: decadeQueries(from, to), list, ...(yt ? { yt } : {}) });
const gen = (id: string, name: string, genre: string, years?: [number, number], list: Preset['list'] = { from: [id] }, yt?: string): Preset =>
  ({ id, name, group: 'Genres', query: { genre, ...(years ? { yearFrom: years[0], yearTo: years[1] } : {}) }, list, ...(yt ? { yt } : {}) });
/** A decade list, or the songs from some years of one or two. */
const cut = (from: string[], years?: [number, number]): Preset['list'] => ({ from, ...(years ? { years } : {}) });
const picked = (id: string, name: string, group: PresetGroup): Preset => ({ id, name, group, songs: CURATED[id] });

export const PRESETS: Preset[] = [
  dec('50s', '50s', 1950, 1959, cut(['d50s'])), dec('60s', '60s', 1960, 1969, cut(['d60s'])), dec('70s', '70s', 1970, 1979, cut(['d70s'])),
  dec('80s', '80s', 1980, 1989, cut(['d80s'])), dec('90s', '90s', 1990, 1999, cut(['d90s'])), dec('2000s', '2000s', 2000, 2009, cut(['d2000s'])),
  dec('2010s', '2010s', 2010, 2019, cut(['d2010s'])), dec('2020s', '2020s', 2020, 2029, cut(['d2020s'])),
  dec('early80s', 'Early 80s', 1980, 1984, cut(['d80s'], [1980, 1984]), 'early 80s hits'), dec('late80s', 'Late 80s', 1985, 1989, cut(['d80s'], [1985, 1989]), 'late 80s hits'),
  dec('early90s', 'Early 90s', 1990, 1994, cut(['d90s'], [1990, 1994]), 'early 90s hits'), dec('late90s', 'Late 90s', 1995, 1999, cut(['d90s'], [1995, 1999]), 'late 90s hits'),
  dec('y2k', 'Y2K (1998–2003)', 1998, 2003, cut(['d90s', 'd2000s'], [1998, 2003]), 'Y2K hits 1998 2003'),
  dec('2005-2015', '2005–2015', 2005, 2015, cut(['d2000s', 'd2010s'], [2005, 2015]), 'hits 2005 to 2015'),

  gen('country', 'Top Country', 'country', undefined, undefined, 'best country songs'),
  gen('90scountry', '90s Country', 'country', [1990, 1999], cut(['country'], [1990, 1999]), '90s country hits'),
  gen('newcountry', 'New Country', 'country', [2015, 2029], cut(['country'], [2015, 2029]), 'new country hits'),
  gen('classicrock', 'Classic Rock', 'classic rock', undefined, cut(['rock'])), gen('80srock', '80s Rock', 'rock', [1980, 1989], cut(['rock'], [1980, 1989]), '80s rock hits'),
  gen('hairmetal', 'Hair Metal', 'glam metal', undefined, undefined, '80s hair metal hits'),
  gen('altrock', '90s Alternative', 'alternative rock', [1990, 1999], undefined, '90s alternative rock hits'), gen('grunge', 'Grunge', 'grunge'),
  gen('punk', 'Pop Punk & Emo', 'pop punk', undefined, undefined, 'pop punk emo anthems'),
  gen('indie', 'Indie', 'indie rock'), gen('pop', 'Pop Hits', 'pop', undefined, undefined, 'pop hits'), gen('dancepop', 'Dance Pop', 'dance pop'),
  gen('hiphop', 'Hip-Hop', 'hip hop', undefined, undefined, 'best hip hop songs'), gen('90shiphop', '90s Hip-Hop', 'hip hop', [1990, 1999], cut(['hiphop'], [1990, 1999]), '90s hip hop hits'),
  gen('rnb', 'R&B', 'r&b', undefined, undefined, 'best r&b songs'), gen('90srnb', '90s R&B', 'r&b', [1990, 1999], cut(['rnb'], [1990, 1999]), '90s r&b hits'),
  gen('soul', 'Soul', 'soul'), gen('motown', 'Motown', 'motown', undefined, undefined, 'motown hits'),
  gen('funk', 'Funk', 'funk'), gen('disco', 'Disco', 'disco'), gen('newwave', 'New Wave', 'new wave'),
  gen('synthpop', 'Synth-Pop', 'synthpop'), gen('edm', 'EDM', 'edm'), gen('house', 'House', 'house'),
  gen('reggae', 'Reggae', 'reggae'), gen('latin', 'Latin', 'latin'), gen('reggaeton', 'Reggaeton', 'reggaeton'),
  gen('kpop', 'K-Pop', 'k-pop'), gen('yacht', 'Yacht Rock', 'yacht rock'), gen('folk', 'Folk', 'folk'),
  gen('blues', 'Blues', 'blues'), gen('jazz', 'Jazz Standards', 'jazz'), gen('gospel', 'Gospel', 'gospel'),
  gen('broadway', 'Broadway', 'show tunes'), gen('metal', 'Metal', 'metal'), gen('ska', 'Ska', 'ska'),

  picked('christmas', 'Christmas', 'Occasions'),
  picked('halloween', 'Halloween', 'Occasions'),
  picked('wedding', 'Wedding', 'Occasions'),
  picked('summer', 'Summer', 'Occasions'),
  picked('roadtrip', 'Road Trip', 'Occasions'),
  picked('workout', 'Workout', 'Occasions'),
  picked('july4', '4th of July', 'Occasions'),
  picked('stpats', 'St. Patrick’s Day', 'Occasions'),
  picked('valentines', 'Valentine’s Day', 'Occasions'),
  picked('newyear', 'New Year’s Eve', 'Occasions'),
  picked('birthday', 'Birthday Party', 'Occasions'),
  picked('office', 'Office Party', 'Occasions'),

  picked('colors', 'Colors in the Title', 'Themes'),
  picked('numbers', 'Numbers in the Title', 'Themes'),
  picked('places', 'Places in the Title', 'Themes'),
  picked('names', 'Names in the Title', 'Themes'),
  picked('weather', 'Weather', 'Themes'),
  picked('animals', 'Animals', 'Themes'),
  picked('food', 'Food & Drink', 'Themes'),
  picked('cars', 'Cars & Driving', 'Themes'),
  picked('night', 'Night & Day', 'Themes'),
  picked('dance', 'Songs About Dancing', 'Themes'),
  picked('onehit', 'One-Hit Wonders', 'Themes'),
  picked('movies', 'Movie Soundtracks', 'Themes'),
  picked('tv', 'TV Theme Songs', 'Themes'),
  picked('boybands', 'Boy Bands', 'Themes'),
  picked('divas', 'Divas', 'Themes'),
  picked('duets', 'Duets', 'Themes'),
  picked('karaoke', 'Karaoke Classics', 'Themes'),
  picked('anthems', 'Stadium Anthems', 'Themes'),
  picked('covers', 'Famous Covers', 'Themes'),
  picked('kids', '90s Kids', 'Themes'),
];

export function presetQueries(p: Preset): string[] {
  return p.queries ?? (p.query ? [buildSearchQuery(p.query)] : []);
}

/** Number of hand-picked songs, or null for search-based categories (no fixed limit). */
export function presetSize(p: Preset): number | null {
  return p.songs ? p.songs.split('\n').filter((l) => l.trim()).length : null;
}
