import { computeAwards, awardNames, type WrappedInput } from './wrapped';
import { cardLabel, type EarRecord } from './ear';

const input = (over: Partial<WrappedInput>): WrappedInput => ({
  ears: [], undaubs: [], notYet: [], devices: {}, names: {}, phoneCards: 10, off: [], ...over,
});
let song = 0;
/** One raced song's results: [card, device, ms] each. */
const rec = (...results: [number, string, number][]): EarRecord => ({
  songId: `s${++song}`,
  results: results.map(([card, device, ms]) => ({ card, device, ms, name: cardLabel(card) })),
});
const u = (card: number, device: string, n: number) => Array.from({ length: n }, () => ({ card, device }));

test('Fastest Ear goes to the lowest average over at least 3 songs', () => {
  const ears = [rec([5001, 'a', 2000], [5002, 'b', 1000], [5003, 'c', 3000]), rec([5001, 'a', 3000], [5002, 'b', 1000], [5003, 'c', 3000]), rec([5001, 'a', 2200], [5003, 'c', 3000])];
  const [ear] = computeAwards(input({ ears, names: { 5001: 'Jordan' } }));
  expect(ear).toMatchObject({ id: 'ear', emoji: '⚡', title: 'Fastest Ear', names: ['Jordan'], cards: [5001], detail: '2.4 s average over 3 songs' });
});

test('The Overthinker needs at least 3 un-daubs', () => {
  expect(computeAwards(input({ undaubs: u(5001, 'a', 2) }))).toEqual([]);
  expect(computeAwards(input({ undaubs: [...u(5001, 'a', 2), ...u(5002, 'b', 4)] }))[0])
    .toMatchObject({ id: 'overthinker', emoji: '🤔', title: 'The Overthinker', names: ['Card #5002'], detail: 'Took 4 marks back off' });
});

test('Deep Cuts counts songs only one player spotted; a tie goes to the lower total time', () => {
  const ears = [rec([5001, 'a', 5000]), rec([5002, 'b', 3000]), rec([5001, 'a', 2000], [5002, 'b', 2500])];
  expect(computeAwards(input({ ears })).find((a) => a.id === 'deepCuts'))
    .toMatchObject({ emoji: '💿', title: 'Deep Cuts Legend', names: ['Card #5002'], detail: 'The only one to spot 1 song' });
});

test('Deep Cuts needs at least 3 phone cards', () => {
  expect(computeAwards(input({ ears: [rec([5001, 'a', 5000])], phoneCards: 2 })).find((a) => a.id === 'deepCuts')).toBeUndefined();
});

test('Trigger-Happy counts NOT YET claims per phone, across its cards', () => {
  const a = computeAwards(input({ notYet: [5001, 5002, 5003], devices: { 5001: 'x', 5002: 'x', 5003: 'y' }, names: { 5002: 'Sam' } }));
  expect(a).toEqual([expect.objectContaining({ id: 'trigger', emoji: '🚨', title: 'Trigger-Happy', names: ['Sam'], cards: [5001, 5002], detail: 'Called BINGO too soon 2 times' })]);
});

test('a NOT YET claim for a card with no known phone counts for that card alone', () => {
  expect(computeAwards(input({ notYet: [7] }))[0]).toMatchObject({ names: ['Card #0007'], cards: [7], detail: 'Called BINGO too soon once' });
});

test('ties share the award, up to 3 names', () => {
  const [a] = computeAwards(input({ notYet: [5002, 5001], names: { 5001: 'Jordan', 5002: 'Sam' } }));
  expect(a.names).toEqual(['Jordan', 'Sam']);
  expect(awardNames(a)).toBe('Jordan & Sam');
  expect(computeAwards(input({ notYet: [1, 2, 3, 4] }))).toEqual([]);
});

test('switched-off awards are left out, and the rest come in order', () => {
  const all = input({ ears: [rec([5001, 'a', 1000]), rec([5001, 'a', 1000]), rec([5001, 'a', 1000])], undaubs: u(5002, 'b', 3), notYet: [5003] });
  expect(computeAwards(all).map((a) => a.id)).toEqual(['ear', 'overthinker', 'deepCuts', 'trigger']);
  expect(computeAwards({ ...all, off: ['ear', 'trigger'] }).map((a) => a.id)).toEqual(['overthinker', 'deepCuts']);
});
