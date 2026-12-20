import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { findCard } from '../core/claim';
import { DEFAULT_CLIP } from '../core/clip';
import type { CardSet, Game } from '../core/types';
import { catPool, layout } from '../test/fixtures';
import type { PlaybackPort } from './controller';
import { useGame } from './store';
import { createFakeBackend } from '../live/fake';
import { setLiveBackend } from '../live/config';
import { NO_EXTRAS, useExtras, type Extras } from '../app/extrasStore';
import { openChannel, type AudienceMessage } from './broadcast';

const pool = catPool();
const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
const cardSet: CardSet = { ...set, id: 'cs1' };

let fake: ReturnType<typeof createFakeBackend>;

async function setup(over: Partial<Game> = { tables: { size: 7 } }, extras: Partial<Extras> = {}) {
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
});
afterEach(() => { useGame.getState().unload(); setLiveBackend(undefined); useExtras.setState({ extras: NO_EXTRAS }); });

test('a table game plays on 7×7 boards and tells phones it’s Table vs Table', async () => {
  const code = await setup();
  expect(useGame.getState().cardSet!.layout.size).toBe(7);
  const def = (await fake.getGame(code))!.def;
  expect(def.tables).toBe(true);
  expect(def.layout.size).toBe(7);
  expect(def.printed).toEqual([]);
});

test('a normal game still sends no tables flag', async () => {
  const code = await setup({});
  expect(useGame.getState().cardSet!.layout.size).toBe(5);
  expect((await fake.getGame(code))!.def.tables).toBeUndefined();
});

test('tables at the game are counted as cards in play', async () => {
  const code = await setup();
  const n = await fake.startTable(code, 'Ear Worms', 'Sam', 'd1');
  await fake.joinTable(code, n, 'Alex', 'd2');
  await vi.waitFor(() => expect(useGame.getState().live.players).toBe(2));
  const live = useGame.getState().live;
  expect(live.tables).toEqual([{ number: n, name: 'Ear Worms', players: ['Sam', 'Alex'], seats: 2 }]);
  expect(live.phoneCards).toEqual([n]);
});

test('a table’s BINGO is checked on its 7×7 board', async () => {
  const code = await setup();
  const n = await fake.startTable(code, 'Ear Worms', '', 'd1');
  await fake.claimTable(code, n, 'd1');
  await vi.waitFor(() => expect(useGame.getState().live.claims).toHaveLength(1));
  expect(useGame.getState().live.claims[0]).toMatchObject({ name: 'Ear Worms', valid: false, missing: 6 }); // a line through the free middle
  // Play the board's top row (7 songs, no free square there): now it's a bingo.
  const board = findCard(useGame.getState().cardSet!, n)!.card;
  const row = board.cells.slice(0, 7).map((c) => (c.kind === 'song' ? c.songId : ''));
  const g = useGame.getState().game!;
  useGame.setState({ game: { ...g, calls: row.map((songId, i) => ({ songId, at: i + 1 })) } });
  await fake.claimTable(code, n, 'd1');
  // The newer claim replaces the older one, so Check card shows the board as it is now.
  await vi.waitFor(() => expect(useGame.getState().live.claims[0]).toMatchObject({ valid: true, atCall: 7 }));
  expect(useGame.getState().live.claims).toHaveLength(1);
});

test('a clear-card round clears every table’s board', async () => {
  const code = await setup();
  const n = await fake.startTable(code, 'Ear Worms', '', 'd1');
  await fake.markTable(code, n, 3, true, {}, 'd1');
  await useGame.getState().startRound('line', undefined, true);
  await vi.waitFor(async () => expect(await fake.tableMarks(code, n)).toEqual([]));
});

test('Wrapped counts a table as one player', async () => {
  const code = await setup({ tables: { size: 6 } }, { wrapped: true });
  const n = await fake.startTable(code, 'Ear Worms', 'Sam', 'd1');
  await fake.joinTable(code, n, 'Alex', 'd2');
  for (const [on, d] of [[true, 'd1'], [false, 'd2'], [true, 'd1'], [false, 'd1'], [true, 'd2'], [false, 'd2']] as const) await fake.markTable(code, n, 3, on, { song: 0 }, d);
  await vi.waitFor(() => expect(useGame.getState().live.tables).toHaveLength(1));
  await useGame.getState().finish();
  const w = useGame.getState().game!.wrapped!;
  expect(w.awards.find((a) => a.id === 'overthinker')).toMatchObject({ names: ['Ear Worms'], cards: [n], detail: 'Took 3 marks back off' });
});

test('the players’ screen says Table vs Table', async () => {
  const msgs: AudienceMessage[] = [];
  const ch = openChannel()!;
  ch.onmessage = (e) => msgs.push(e.data as AudienceMessage);
  try {
    await setup();
    useGame.getState().setShowQr(true);
    await vi.waitFor(() => expect(msgs.at(-1)).toMatchObject({ title: 'Table vs Table', tables: true }));
    expect(msgs.at(-1)!.phoneUrl).toBeUndefined();
  } finally { ch.close(); }
});
