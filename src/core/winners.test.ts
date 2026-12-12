import { mergeWinners, withoutWinner, withWinner } from './winners';
import { DEFAULT_CLIP } from './clip';
import type { Game } from './types';
import { catPool } from '../test/fixtures';

const game = (winners: number[] = [], removed?: number[]): Game => ({
  id: 'g', name: 'G', createdAt: 1, pool: catPool(1), cardSetId: 'cs', settings: DEFAULT_CLIP, callOrder: [], calls: [], status: 'live',
  rounds: [{ patternId: 'line', startCall: 0, winners: winners.map((n) => ({ cardNumber: n, atCall: 5 })), ...(removed ? { removedWinners: removed } : {}) }],
});
const nums = (g: Game) => g.rounds[0].winners.map((w) => w.cardNumber).sort((a, b) => a - b);

test('a winner recorded on the Check page survives the DJ console saving its own copy', () => {
  expect(nums(mergeWinners(game([1]), game([1, 7])))).toEqual([1, 7]);
});

test('a winner the host removed on purpose isn’t brought back by an older copy', () => {
  const mine = withoutWinner(game([1, 7]), 7);
  expect(nums(mine)).toEqual([1]);
  expect(nums(mergeWinners(mine, game([1, 7])))).toEqual([1]);
});

test('recording a removed winner again puts them back', () => {
  const g = withWinner(withoutWinner(game([7]), 7), { cardNumber: 7, atCall: 9, name: 'Sam' });
  expect(nums(g)).toEqual([7]);
  expect(g.rounds[0].removedWinners).toEqual([]);
});

test('nothing to merge: the same game comes back untouched', () => {
  const g = game([1]);
  expect(mergeWinners(g, game([1]))).toBe(g);
});
