import { absoluteCall, liveCalls, nextPlanned, segmentStart, withPlanned } from './rounds';
import type { Game, Round } from './types';

const round = (startCall: number, over: Partial<Round> = {}): Round => ({ patternId: 'line', winners: [], startCall, ...over });
const calls = (n: number) => Array.from({ length: n }, (_, i) => ({ songId: `s${i}`, at: i }));
const game = (rounds: Round[], over: Partial<Game> = {}) => ({ rounds, calls: calls(12), ...over }) as Game;

test('segmentStart is 0 without a clear-card round', () => {
  expect(segmentStart(game([round(0), round(3)]))).toBe(0);
});

test('segmentStart is the latest clear-card round’s start', () => {
  const g = game([round(0), round(3, { clear: true }), round(7), round(9, { clear: true })]);
  expect(segmentStart(g)).toBe(9);
  expect(liveCalls(g).map((c) => c.songId)).toEqual(['s9', 's10', 's11']);
  expect(absoluteCall(g, 2)).toBe(11);
});

test('a keep-marks round after a clear-card round counts from the clear round', () => {
  const g = game([round(0), round(3, { clear: true }), round(7)]);
  expect(liveCalls(g)).toHaveLength(9);
});

test('nextPlanned follows the plan', () => {
  const plan = [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }, { patternId: 'blackout' }];
  expect(nextPlanned(game([round(0)]))).toBeNull();
  expect(nextPlanned(game([round(0)], { roundPlan: plan }))).toEqual({ patternId: 'fourCorners', clear: true });
  expect(nextPlanned(game([round(0), round(2), round(4)], { roundPlan: plan }))).toBeNull();
});

test('withPlanned keeps played rounds as played and sets the entry', () => {
  expect(withPlanned(undefined, [round(0)], 1, { patternId: 'x' })).toEqual([{ patternId: 'line' }, { patternId: 'x' }]);
  const plan = [{ patternId: 'twoLines' }, { patternId: 'fourCorners', clear: true }, { patternId: 'blackout' }];
  expect(withPlanned(plan, [round(0, { patternId: 'line' })], 1, { patternId: 'x', clear: true }))
    .toEqual([{ patternId: 'line' }, { patternId: 'x', clear: true }, { patternId: 'blackout' }]);
});
