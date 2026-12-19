import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { DEFAULT_CLIP } from '../core/clip';
import type { CardSet, Game } from '../core/types';
import { catPool, layout } from '../test/fixtures';
import type { PlaybackPort } from './controller';
import { setWrappedWaitMs, useGame } from './store';
import { setJudgeDelayMs } from './fastestEar';
import { useEar } from './earState';
import { createFakeBackend } from '../live/fake';
import { setLiveBackend } from '../live/config';
import { NO_EXTRAS, useExtras, type Extras } from '../app/extrasStore';
import { openChannel, type AudienceMessage } from './broadcast';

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

/** Listen to what the DJ screen sends the players' screen. */
function screenMsgs() {
  const msgs: AudienceMessage[] = [];
  const ch = openChannel()!;
  ch.onmessage = (e) => msgs.push(e.data as AudienceMessage);
  return { msgs, close: () => ch.close() };
}
/** Sam (card 5001, phone d1) takes 3 marks back off and calls BINGO too soon once; card 5002 is on another phone. */
async function sam(code: string) {
  await fake.join(code, 5001, 'Sam', 'd1');
  await fake.join(code, 5002, '', 'd2');
  await vi.waitFor(() => expect(useGame.getState().live.phoneCards).toEqual([5001, 5002]));
  for (const on of [true, false, true, false, true, false]) await fake.daub(code, 5001, 3, { song: 0 }, on, 'd1');
  await fake.claim(code, 5001, 'Sam', 'd1', []);
  await vi.waitFor(() => expect(useGame.getState().game!.notYet).toHaveLength(1));
}

test('End game works out the awards, keeps them with the game, and tells phones before closing', async () => {
  const code = await setup();
  await sam(code);
  const screen = screenMsgs();
  try {
    await useGame.getState().finish();
    const w = useGame.getState().game!.wrapped!;
    expect(w.awards.map((a) => a.id)).toEqual(['overthinker', 'trigger']);
    expect(w.awards.map((a) => a.names)).toEqual([['Sam'], ['Sam']]);
    expect((await repo.getGame('g1'))?.wrapped).toEqual(w);
    const st = await fake.gameStatus(code);
    expect(st?.status).toBe('closed');
    expect(st?.extra?.wrapped).toEqual(w.awards);
    await vi.waitFor(() => expect(screen.msgs.at(-1)).toMatchObject({ ended: true, wrapped: { awards: w.awards, at: w.at } }));
  } finally { screen.close(); }
});

test('End game still ends when live play can’t be read; awards from the game’s own records still come', async () => {
  const code = await setup();
  await sam(code);
  vi.spyOn(fake, 'undaubs').mockRejectedValue(new Error('offline'));
  await useGame.getState().finish();
  expect(useGame.getState().game!.status).toBe('finished');
  expect(useGame.getState().game!.wrapped!.awards.map((a) => a.id)).toEqual(['trigger']);
});

test('End game doesn’t wait long for live play that doesn’t answer', async () => {
  const code = await setup();
  await sam(code);
  setWrappedWaitMs(50);
  try {
    vi.spyOn(fake, 'playerDevices').mockReturnValue(new Promise(() => {}));
    await useGame.getState().finish();
    expect(useGame.getState().game!.status).toBe('finished');
    expect(useGame.getState().game!.wrapped!.awards.map((a) => a.names)).toEqual([['Sam'], ['Sam']]);
  } finally { setWrappedWaitMs(5000); }
});

test('no awards, no Wrapped: nobody qualified, or Wrapped is off', async () => {
  let code = await setup();
  await fake.join(code, 5001, 'Sam', 'd1');
  await useGame.getState().finish();
  expect(useGame.getState().game!.wrapped).toBeUndefined();
  expect((await fake.gameStatus(code))?.extra?.wrapped).toBeUndefined();
  useGame.getState().unload();

  await Promise.all(db.tables.map((x) => x.clear()));
  code = await setup({});
  await fake.join(code, 5001, 'Sam', 'd1');
  for (const on of [true, false, true, false, true, false]) await fake.daub(code, 5001, 3, { song: 0 }, on, 'd1');
  await useGame.getState().finish();
  expect(useGame.getState().game!.wrapped).toBeUndefined();
});

test('Game over counts every song in the game', async () => {
  const ids = pool.songs.map((x) => x.id);
  await setup({}, {
    calls: [{ songId: ids[0], at: 1 }, { songId: ids[1], at: 2 }, { songId: ids[2], at: 3 }],
    rounds: [{ patternId: 'line', winners: [{ cardNumber: 1, atCall: 2 }], startCall: 0, endCall: 2 }, { patternId: 'fourCorners', winners: [], startCall: 2, clear: true }],
  });
  const screen = screenMsgs();
  try {
    await useGame.getState().finish();
    await vi.waitFor(() => expect(screen.msgs.at(-1)).toMatchObject({ ended: true, callNumber: 3 }));
  } finally { screen.close(); }
});
