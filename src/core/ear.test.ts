import type { Card } from './types';
import { badgeText, cardLabel, djLine, earTime, judgeRace, ordinal, phoneLine, type RaceDaub } from './ear';

// Card 5001: song 4, ABBA, free, song 7, song 8, song 9. Card 5002: song 4 at cell 2.
const cards: Record<number, Card> = {
  5001: { number: 5001, cells: [{ kind: 'song', songId: 'p4' }, { kind: 'artist', artist: 'ABBA' }, { kind: 'free' }, { kind: 'song', songId: 'p7' }, { kind: 'song', songId: 'p8' }, { kind: 'song', songId: 'p9' }] },
  5002: { number: 5002, cells: [{ kind: 'song', songId: 'p1' }, { kind: 'song', songId: 'p2' }, { kind: 'song', songId: 'p4' }, { kind: 'song', songId: 'p7' }] },
  5003: { number: 5003, cells: [{ kind: 'song', songId: 'p4' }, { kind: 'song', songId: 'p7' }, { kind: 'song', songId: 'p8' }, { kind: 'song', songId: 'p9' }] },
};
const cardAt = (n: number) => cards[n] ?? null;
const names: Record<number, string> = { 5001: 'Jordan', 5002: 'Sam', 5003: 'Alex' };
const nameOf = (n: number) => names[n] ?? cardLabel(n);
const race = { song: 4, artist: 'Toto' };
let id = 0;
const d = (card: number, cell: number, what: { song?: number; artist?: string }, ms: number, device = `dev${card}`, on = true): RaceDaub =>
  ({ id: ++id, card, cell, song: what.song ?? null, artist: what.artist ?? null, on, device, ms });

test('a hit is the playing song’s square or its artist’s square', () => {
  expect(judgeRace(race, [d(5001, 0, { song: 4 }, 1600)], cardAt, nameOf)).toEqual([{ card: 5001, name: 'Jordan', device: 'dev5001', ms: 1600 }]);
  expect(judgeRace({ song: 9, artist: 'ABBA' }, [d(5001, 1, { artist: 'ABBA' }, 2000)], cardAt, nameOf).map((r) => r.ms)).toEqual([2000]);
  expect(judgeRace(race, [d(5001, 3, { song: 7 }, 900)], cardAt, nameOf)).toEqual([]);
});

test('a daub that doesn’t match the card is thrown away (and isn’t counted as wrong)', () => {
  // Says song 4, but cell 3 holds song 7: forged, ignored. Three of those, then a real hit: still in.
  const forged = [1, 2, 3].map((i) => d(5001, 3, { song: 4 }, 100 * i));
  expect(judgeRace(race, forged, cardAt, nameOf)).toEqual([]);
  expect(judgeRace(race, [...forged, d(5001, 0, { song: 4 }, 1500)], cardAt, nameOf).map((r) => r.ms)).toEqual([1500]);
  expect(judgeRace(race, [d(5001, 2, { song: 4 }, 100), d(9999, 0, { song: 4 }, 100)], cardAt, nameOf)).toEqual([]);
});

test('un-daubs never count', () => {
  expect(judgeRace(race, [d(5001, 0, { song: 4 }, 1200, 'a', false)], cardAt, nameOf)).toEqual([]);
});

test('one phone counts once, with its first hit', () => {
  const r = judgeRace(race, [d(5001, 0, { song: 4 }, 2100, 'one'), d(5002, 2, { song: 4 }, 1800, 'one')], cardAt, nameOf);
  expect(r).toEqual([{ card: 5001, name: 'Jordan', device: 'one', ms: 2100 }]);
});

test('two late daubs are fine, three wrong daubs put a phone out', () => {
  const a = [d(5001, 3, { song: 7 }, 300, 'A'), d(5001, 4, { song: 8 }, 600, 'A'), d(5001, 0, { song: 4 }, 900, 'A')];
  const b = [d(5003, 1, { song: 7 }, 100, 'B'), d(5003, 2, { song: 8 }, 200, 'B'), d(5003, 3, { song: 9 }, 300, 'B'), d(5003, 0, { song: 4 }, 400, 'B')];
  expect(judgeRace(race, [...a, ...b], cardAt, nameOf).map((r) => r.device)).toEqual(['A']);
});

test('results are fastest first; a tie goes to the earlier arrival', () => {
  const r = judgeRace(race, [d(5003, 0, { song: 4 }, 2500, 'x'), d(5002, 2, { song: 4 }, 1800, 'y'), d(5001, 0, { song: 4 }, 1800, 'z')], cardAt, nameOf);
  expect(r.map((x) => x.device)).toEqual(['y', 'z', 'x']);
});

test('a player with no name shows as their card number', () => {
  const r = judgeRace(race, [d(5001, 0, { song: 4 }, 1000)], cardAt, () => '');
  expect(r[0].name).toBe('Card #5001');
  expect(cardLabel(123)).toBe('Card #0123');
});

test('wording', () => {
  expect(earTime(1640)).toBe('1.6s');
  expect(earTime(12_400)).toBe('12.4s');
  expect(earTime(800)).toBe('0.8s');
  expect(badgeText('Jordan', 1600)).toBe('⚡ Jordan spotted it in 1.6s!');
  expect(phoneLine(1, 1600)).toBe('⚡ Fastest! You spotted it in 1.6s');
  expect(phoneLine(3, 2400)).toBe('⚡ You spotted it in 2.4s — 3rd fastest');
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  expect(djLine([{ card: 1, name: 'Jordan', device: 'a', ms: 1600 }, { card: 2, name: 'Sam', device: 'b', ms: 2000 }])).toBe('⚡ Fastest Ear: Jordan 1.6s · 2 spotted it');
  expect(djLine([])).toBe('⚡ Fastest Ear: nobody spotted it');
});
