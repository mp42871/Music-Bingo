import { freeIndex, generateCardSet } from './cards';
import { findCard } from './claim';
import { phoneCard } from './phone';
import { gameCardSet, tableLayout, tableSet, tableSizeProblem } from './tables';
import type { CardSet } from './types';
import { catPool, flatPool, layout } from '../test/fixtures';
import { liveDef } from '../game/phoneLink';

const set = (): CardSet => ({ ...generateCardSet(catPool(), layout(), { seed: 1, count: 5, startNumber: 1 }).set, id: 'cs1' });
/** A whole-playlist set of n songs. */
const flat = (n: number, over: Partial<CardSet['layout']> = {}): CardSet => {
  const l = layout({ size: 5, headerMode: 'theme', columnCategories: [], ...over });
  const pool = flatPool(Math.max(n, 25));
  const s = generateCardSet(pool, l, { seed: 2, count: 1, startNumber: 1 }).set;
  return { ...s, id: 'f', songs: pool.songs.slice(0, n) };
};

test('tableLayout turns a 5×5 category layout into a whole-playlist board', () => {
  const t = tableLayout(layout(), 7);
  expect(t.size).toBe(7);
  expect(t.headerMode).toBe('theme');
  expect(t.themeCategory).toBeUndefined();
  expect(t.columnCategories).toEqual([]);
  expect(t.cellContent).toBe('title');
});

test('7×7 keeps the free middle; 6×6 has none', () => {
  expect(freeIndex(tableLayout(layout(), 7))).toBe(24);
  expect(freeIndex(tableLayout(layout({ freeCenter: false }), 7))).toBeNull();
  expect(freeIndex(tableLayout(layout(), 6))).toBeNull();
});

test('tableSet keeps the songs, seed and id, with no printed cards', () => {
  const s = set();
  const t = tableSet(s, 6);
  expect(t.id).toBe(s.id);
  expect(t.seed).toBe(s.seed);
  expect(t.songs).toBe(s.songs);
  expect(t.cards).toEqual([]);
  expect(t.layout.size).toBe(6);
});

test('a phone’s board is the same as the host’s', () => {
  const ts = tableSet(set(), 7);
  const active = (ts.songs ?? []).filter((x) => !x.excluded);
  const phone = phoneCard(liveDef(ts), 5123).cells.map((c) => (c.kind === 'song' ? active[Number(c.songId.slice(1))].id : c.kind));
  const host = findCard(ts, 5123)!.card.cells.map((c) => (c.kind === 'song' ? c.songId : c.kind));
  expect(phone).toEqual(host);
  expect(host.filter((c) => c === 'free')).toHaveLength(1);
  expect(new Set(host.filter((c) => c !== 'free')).size).toBe(48);
});

test('tableSizeProblem says when a card set can’t fill a board', () => {
  expect(tableSizeProblem(flat(35), 6)).toBe('6×6 needs 36 songs — this card set has 35.');
  expect(tableSizeProblem(flat(36), 6)).toBeNull();
  expect(tableSizeProblem(flat(47), 7)).toBe('7×7 needs 48 songs — this card set has 47.');
  expect(tableSizeProblem(flat(48), 7)).toBeNull();
  expect(tableSizeProblem(flat(48, { freeCenter: false }), 7)).toBe('7×7 needs 49 songs — this card set has 48.');
  // Artist bingo counts artists (catPool has one artist per song).
  const artists: CardSet = { ...set(), layout: layout({ cellContent: 'artistBingo' }), songs: catPool().songs.slice(0, 30) };
  expect(tableSizeProblem(artists, 6)).toBe('6×6 needs 36 artists — this card set has 30.');
});

test('gameCardSet uses the table board only in a table game', () => {
  const s = set();
  expect(gameCardSet(s, {})).toBe(s);
  expect(gameCardSet(s, { tables: { size: 6 } }).layout.size).toBe(6);
});
