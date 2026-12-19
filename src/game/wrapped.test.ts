import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { DEFAULT_CLIP } from '../core/clip';
import type { CardSet, Game } from '../core/types';
import { catPool, layout } from '../test/fixtures';
import type { PlaybackPort } from './controller';
import { useGame } from './store';
import { setJudgeDelayMs } from './fastestEar';
import { useEar } from './earState';
import { createFakeBackend } from '../live/fake';
import { setLiveBackend } from '../live/config';
import { NO_EXTRAS, useExtras, type Extras } from '../app/extrasStore';

const pool = catPool();
const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
const cardSet: CardSet = { ...set, id: 'cs1' };

let fake: ReturnType<typeof createFakeBackend>;

async function setup(extras: Partial<Extras> = { wrapped: true }, over: Partial<Game> = {}) {
  useExtras.setState({ extras: { ...NO_EXTRAS, ...extras } });
  await repo.saveCardSet(cardSet);
  const game: Game = {
    id: 'g1', name: 'Friday', createdAt: 1, pool, cardSetId: 'cs1', settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0 },
    callOrder: pool.songs.map((s) => s.id), calls: [], rounds: [{ patternId: 'line', winners: [], startCall: 0 }], status: 'live', ...over,
  };
  await repo.saveGame(game);
  const port = { play: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}), seek: vi.fn(async () => {}), setVolume: vi.fn(async () => {}) } as unknown as PlaybackPort;
  useGame.setState({ makePort: () => port });
  await useGame.getState().load('g1');
  await vi.waitFor(() => expect(useGame.getState().live.code).toBeTruthy());
  return useGame.getState().live.code!;
}

beforeEach(async () => {
  await Promise.all(db.tables.map((x) => x.clear()));
  fake = createFakeBackend();
  setLiveBackend(fake);
  setJudgeDelayMs(0);
  useEar.setState({ open: null, last: null, error: null });
});
afterEach(() => { useGame.getState().unload(); setLiveBackend(undefined); useExtras.setState({ extras: NO_EXTRAS }); });

test('with Wrapped on, NOT YET claims are kept with the game, once each', async () => {
  const code = await setup();
  await fake.join(code, 5001, 'Sam', 'd1');
  await fake.claim(code, 5001, 'Sam', 'd1', []);
  await vi.waitFor(() => expect(useGame.getState().live.claims).toHaveLength(1));
  expect(useGame.getState().live.claims[0].valid).toBe(false);
  await useGame.getState().goLive(); // like after a refresh: the watch sends recent claims again
  await vi.waitFor(() => expect(useGame.getState().live.claims).toHaveLength(1));
  expect(useGame.getState().game!.notYet).toEqual([{ id: '1', card: 5001 }]);
  await vi.waitFor(async () => expect((await repo.getGame('g1'))?.notYet).toEqual([{ id: '1', card: 5001 }]));
});

test('with Wrapped off, NOT YET claims aren’t kept', async () => {
  const code = await setup({});
  await fake.join(code, 5001, 'Sam', 'd1');
  await fake.claim(code, 5001, 'Sam', 'd1', []);
  await vi.waitFor(() => expect(useGame.getState().live.claims).toHaveLength(1));
  expect(useGame.getState().game!.notYet).toBeUndefined();
});
