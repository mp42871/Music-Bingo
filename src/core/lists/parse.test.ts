import { listSong, parseList } from './parse';
import { parseCurated } from '../../spotify/curated';
import { manualSong } from '../manualSongs';

const TEXT = 'Queen - Bohemian Rhapsody | 1975\nEminem - Lose Yourself | 2002 | E\n\nA - B';

test('list lines carry an optional year and explicit mark', () => {
  expect(parseList(TEXT)).toEqual([
    { artist: 'Queen', title: 'Bohemian Rhapsody', year: 1975 },
    { artist: 'Eminem', title: 'Lose Yourself', year: 2002, explicit: true },
    { artist: 'A', title: 'B' },
  ]);
});

test('Spotify lookups of the same lists use only artist and title', () => {
  expect(parseCurated(TEXT)).toEqual([
    { artist: 'Queen', title: 'Bohemian Rhapsody' },
    { artist: 'Eminem', title: 'Lose Yourself' },
    { artist: 'A', title: 'B' },
  ]);
});

test('a list song is a play-it-yourself song with its year and explicit flag', () => {
  const [q, e] = parseList(TEXT).map(listSong);
  expect(q.id).toBe(manualSong({ artist: 'Queen', title: 'Bohemian Rhapsody' }).id);
  expect(q).toMatchObject({ year: 1975, explicit: false, durationMs: 0, categories: [] });
  expect(e.explicit).toBe(true);
});
