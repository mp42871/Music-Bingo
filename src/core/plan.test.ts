import { firstBingoAt, planOrder } from './plan';
import { generateCardSet } from './cards';
import { liveWinners } from './check';
import { masksFor } from './patterns';
import { mulberry32, shuffle } from './rng';
import { catPool, layout } from '../test/fixtures';

const pool = catPool(15); // 75 songs
const byId = new Map(pool.songs.map((s) => [s.id, s]));
const ids = pool.songs.map((s) => s.id);
const cardsOf = (n: number, seed = 1) => generateCardSet(pool, layout(), { seed, count: n, startNumber: 1 }).set.cards;

/** The slow way: call songs one by one until some card has the pattern. */
function bruteFirst(cards: ReturnType<typeof cardsOf>, masks: number[][], called: string[], upcoming: string[]) {
  const all = [...called, ...upcoming];
  for (let n = called.length; n <= all.length; n++) {
    if (liveWinners(cards, all.slice(0, n).map((songId) => ({ songId, at: 0 })), masks, byId).length) return n <= called.length ? 0 : n;
  }
  return null;
}

test('first-bingo timing matches calling the songs one by one', () => {
  const r = mulberry32(5);
  for (const pattern of ['line', 'fourCorners', 'x', 'blackout']) {
    const masks = masksFor(pattern, 5);
    for (let k = 0; k < 6; k++) {
      const cards = cardsOf(15, k + 1);
      const order = shuffle(ids, r);
      const called = order.slice(0, k * 3);
      const upcoming = order.slice(k * 3);
      expect(firstBingoAt(cards, masks, byId, called, upcoming)).toBe(bruteFirst(cards, masks, called, upcoming));
    }
  }
});

test('the first bingo lands on the target song (line, 40 cards, song 15)', () => {
  const cards = cardsOf(40);
  const masks = masksFor('line', 5);
  const upcoming = shuffle(ids, mulberry32(2));
  const r = planOrder({ cards, masks, songsById: byId, called: [], upcoming, target: 15, rand: mulberry32(3) });
  expect(r.firstAt).toBe(15);
  expect(bruteFirst(cards, masks, [], r.order)).toBe(15);
  expect([...r.order].sort()).toEqual([...ids].sort()); // same songs, new order
});

test('a later target than usual is reached by holding back songs that would finish cards early', () => {
  const cards = cardsOf(20);
  const masks = masksFor('line', 5);
  const r = planOrder({ cards, masks, songsById: byId, called: [], upcoming: shuffle(ids, mulberry32(4)), target: 35, rand: mulberry32(9) });
  expect(r.firstAt).toBe(35);
});

test('songs already played never move, and the target counts from the start of the game', () => {
  const cards = cardsOf(30);
  const masks = masksFor('fourCorners', 5);
  const order = shuffle(ids, mulberry32(6));
  const called = order.slice(0, 8);
  const r = planOrder({ cards, masks, songsById: byId, called, upcoming: order.slice(8), target: 30, rand: mulberry32(1) });
  expect(r.order).not.toContain(called[0]);
  expect(r.order).toHaveLength(67);
  expect(r.firstAt).toBe(30);
});

test('a target that is too early gives the soonest possible bingo instead', () => {
  const cards = cardsOf(10);
  const masks = masksFor('blackout', 5);
  const r = planOrder({ cards, masks, songsById: byId, called: [], upcoming: shuffle(ids, mulberry32(7)), target: 5, rand: mulberry32(2) });
  expect(r.firstAt).toBe(24); // a full card needs all 24 of its songs
});

test('when a card already has the pattern, nothing changes', () => {
  const cards = cardsOf(5);
  const masks = masksFor('line', 5);
  const row = cards[0].cells.slice(0, 5).flatMap((c) => (c.kind === 'song' ? [c.songId] : []));
  const upcoming = ids.filter((id) => !row.includes(id));
  const r = planOrder({ cards, masks, songsById: byId, called: row, upcoming, target: 20 });
  expect(r.firstAt).toBe(0);
  expect(r.order).toEqual(upcoming);
});
