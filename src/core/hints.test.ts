import { hintCount, maskTitle, songHints } from './hints';
import { song } from '../test/fixtures';

test('titles are masked to their first letters', () => {
  expect(maskTitle('Dancing Queen')).toBe('D______ Q____');
  expect(maskTitle("Don't Stop Believin'")).toBe("D__'_ S___ B_______'");
});

test('hints go from vague to giveaway', () => {
  const h = songHints(song(1, { title: 'Dancing Queen - 2001 Remaster', artist: 'ABBA', year: 1976 }));
  expect(h).toEqual(['Released in 1976', 'Artist starts with “A”', 'Title: D______ Q____  (2 words)', 'Artist: ABBA']);
  expect(songHints(song(2, { title: 'Hello', artist: '', year: undefined }))).toEqual(['Title: H____  (1 word)']);
});

test('automatic hints add up as the clip plays, never fewer than the host gave', () => {
  expect(hintCount(0, 0, 25_000, 4)).toBe(0);
  expect(hintCount(0, 10, 25_000, 4)).toBe(2);
  expect(hintCount(3, 10, 5_000, 4)).toBe(3);
  expect(hintCount(0, 5, 60_000, 4)).toBe(4);
});

test('no year hint when the year probably comes from a greatest-hits album or a remaster', () => {
  const base = { title: 'Dancing Queen', artist: 'ABBA', year: 2008 };
  expect(songHints(song(1, { ...base, album: 'ABBA Gold: Greatest Hits' }))[0]).toBe('Artist starts with “A”');
  expect(songHints(song(2, { ...base, album: 'Arrival (Deluxe Edition)' }))[0]).toBe('Artist starts with “A”');
  expect(songHints(song(3, { ...base, year: 1976, album: 'Arrival' }))[0]).toBe('Released in 1976');
});
