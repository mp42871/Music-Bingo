import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { DEFAULT_CLIP } from '../core/clip';
import { liveCalls } from '../core/rounds';
import type { CardSet, Game } from '../core/types';
import { catPool, layout } from '../test/fixtures';
import type { PlaybackPort } from './controller';
import { liveExtra, useGame } from './store';
import { createFakeBackend } from '../live/fake';
import { setLiveBackend } from '../live/config';
import { NO_EXTRAS, useExtras, type Extras } from '../app/extrasStore';

const pool = catPool();
const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
const cardSet: CardSet = { ...set, id: 'cs1' };
const ids = pool.songs.map((s) => s.id);
const [a, b, c, d] = ids;
let port: PlaybackPort;

async function setup(over: Partial<Game> = {}, extras: Partial<Extras> = {}) {
  useExtras.setState({ extras: { ...NO_EXTRAS, ...extras } });
  await repo.saveCardSet(cardSet);
  const game: Game = {
    id: 'g1', name: 'Friday', createdAt: 1, pool, cardSetId: 'cs1', settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0 },
    callOrder: ids, calls: [{ songId: a, at: 1 }, { songId: b, at: 2 }], rounds: [{ patternId: 'line', winners: [], startCall: 0 }], status: 'live', ...over,
  };
  await repo.saveGame(game);
  port = { play: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}), seek: vi.fn(async () => {}), setVolume: vi.fn(async () => {}) } as never;
  useGame.setState({ makePort: () => port });
  await useGame.getState().load('g1');
}
const st = () => useGame.getState();

beforeEach(async () => {
  await Promise.all(db.tables.map((x) => x.clear()));
  setLiveBackend(createFakeBackend());
});
afterEach(() => { st().ctrl?.detach(); });

test('a clear-card round brings every song back and counts only its own songs', async () => {
  await setup();
  await st().endRound([]);
  await st().startRound('line', undefined, true);
  const g = st().game!;
  expect(g.rounds[1].clear).toBe(true);
  expect(st().ctrl!.upcoming()).toEqual(expect.arrayContaining([a, b]));
  expect(liveCalls(g)).toHaveLength(0);
  expect(liveExtra().round).toEqual({ n: 2, name: 'Single line', pattern: 'line', fresh: true, cleared: 2 });
  expect((await repo.getGame('g1'))!.rounds[1].clear).toBe(true);
});

test('the volume and mute carry over to a clear-card round', async () => {
  await setup();
  st().ctrl!.setVolume(40);
  st().ctrl!.toggleMute();
  await st().startRound('line', undefined, true);
  expect(st().ctrl!.state.volume).toBe(40);
  expect(st().ctrl!.state.muted).toBe(true);
});

test('a keep-marks round keeps the song list going', async () => {
  await setup();
  const ctrl = st().ctrl;
  const order = st().game!.callOrder;
  await st().startRound('twoLines');
  expect(st().ctrl).toBe(ctrl);
  expect(st().game!.callOrder).toEqual(order);
  expect(st().game!.rounds[1].clear).toBeUndefined();
  expect(liveExtra().round).toEqual({ n: 2, name: 'Two lines', pattern: 'twoLines' });
});

test('starting a round that differs from the plan updates the plan', async () => {
  await setup({ roundPlan: [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }] });
  await st().startRound('x');
  expect(st().game!.roundPlan![1]).toEqual({ patternId: 'x' });
});

test('Start next round follows the plan', async () => {
  await setup({ roundPlan: [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }] });
  expect(await st().startNextRound()).toBe(true);
  const g = st().game!;
  expect(g.rounds).toHaveLength(2);
  expect(g.rounds[0].endCall).toBe(2);
  expect(g.rounds[1]).toMatchObject({ patternId: 'fourCorners', clear: true, startCall: 2 });
  expect(await st().startNextRound()).toBe(false);
});

test('a keep-marks round after a clear-card round tells phones which round cleared the cards', async () => {
  await setup();
  await st().startRound('line', undefined, true);
  await st().endRound([]);
  await st().startRound('twoLines');
  expect(liveExtra().round).toEqual({ n: 3, name: 'Two lines', pattern: 'twoLines', cleared: 2 });
});

test('a double tap on Start next round starts the planned round once', async () => {
  await setup({ roundPlan: [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }, { patternId: 'blackout' }] });
  const [first, second] = await Promise.all([st().startNextRound(), st().startNextRound()]);
  expect([first, second]).toEqual([true, false]);
  expect(st().game!.rounds.map((r) => r.patternId)).toEqual(['line', 'fourCorners']);
  expect(await st().startNextRound()).toBe(true);
  expect(st().game!.rounds.map((r) => r.patternId)).toEqual(['line', 'fourCorners', 'blackout']);
});

test('setRoundPlan changes the rounds to come', async () => {
  await setup({ roundPlan: [{ patternId: 'twoLines' }, { patternId: 'fourCorners' }] });
  await st().setRoundPlan([{ patternId: 'blackout', clear: true }, { patternId: 'x' }]);
  expect(st().game!.roundPlan).toEqual([{ patternId: 'line' }, { patternId: 'blackout', clear: true }, { patternId: 'x' }]);
});

test('reloading mid clear-card round resumes inside the round', async () => {
  const rest = ids.filter((x) => ![a, b, c, d].includes(x));
  await setup({
    callOrder: [c, d, a, b, ...rest],
    calls: [a, b, c, d].map((songId, i) => ({ songId, at: i })),
    rounds: [{ patternId: 'line', winners: [], startCall: 0, endCall: 2 }, { patternId: 'line', winners: [], startCall: 2, clear: true }],
  });
  const up = st().ctrl!.upcoming();
  expect(up).not.toContain(c);
  expect(up).not.toContain(d);
  expect(up.slice(0, 2)).toEqual([a, b]);
});

test('Easy mode lights only the clear-card round’s songs', async () => {
  await setup({}, { easyMode: true });
  await st().startRound('line', undefined, true);
  await st().ctrl!.togglePause();
  await vi.waitFor(() => expect(st().game!.calls).toHaveLength(3));
  expect(liveExtra().called).toHaveLength(1);
});

test('phones get the round’s pattern, with a custom pattern’s squares', async () => {
  await setup({ rounds: [{ patternId: 'fourCorners', winners: [], startCall: 0 }] });
  expect(liveExtra().round).toMatchObject({ n: 1, name: 'Four corners', pattern: 'fourCorners' });
  expect(liveExtra().round).not.toHaveProperty('custom');
  await st().endRound([]);
  await st().startRound('custom', [0, 6, 12, 18, 24]);
  expect(liveExtra().round).toMatchObject({ n: 2, pattern: 'custom', custom: [0, 6, 12, 18, 24] });
});
