import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { DEFAULT_CLIP } from '../core/clip';
import type { CardSet, Game } from '../core/types';
import { catPool, layout } from '../test/fixtures';
import type { PlaybackPort } from './controller';
import { liveExtra, useGame } from './store';
import { listenEar, setJudgeDelayMs } from './fastestEar';
import { useEar } from './earState';
import { createFakeBackend } from '../live/fake';
import { setLiveBackend } from '../live/config';
import { NO_EXTRAS, useExtras, type Extras } from '../app/extrasStore';
import { openChannel, type AudienceMessage } from './broadcast';

const pool = catPool();
const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
const cardSet: CardSet = { ...set, id: 'cs1' };
const active = (cardSet.songs ?? []).filter((s) => !s.excluded);
const indexOf = (songId: string) => active.findIndex((s) => s.id === songId);
/** A printed card holding this song, and the square it's on. */
function cardWith(songId: string) {
  for (const c of cardSet.cards) {
    const cell = c.cells.findIndex((x) => x.kind === 'song' && x.songId === songId);
    if (cell >= 0) return { n: c.number, cell };
  }
  throw new Error('no card has it');
}
/** A square on that card holding some other song. */
const otherCell = (n: number, not: string) => cardSet.cards[n - 1].cells.findIndex((x) => x.kind === 'song' && x.songId !== not);
const songAt = (n: number, cell: number) => (cardSet.cards[n - 1].cells[cell] as { songId: string }).songId;

let t = 0;
let fake: ReturnType<typeof createFakeBackend>;
let port: PlaybackPort & Record<string, ReturnType<typeof vi.fn>>;
let stop: () => void = () => {};
const steps: string[] = [];
const first = pool.songs[0].id, second = pool.songs[1].id;

async function setup(extras: Partial<Extras> = { fastestEar: true }, over: Partial<Game> = {}) {
  useExtras.setState({ extras: { ...NO_EXTRAS, ...extras } });
  await repo.saveCardSet(cardSet);
  const game: Game = {
    id: 'g1', name: 'Friday', createdAt: 1, pool, cardSetId: 'cs1', settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0, ...over.settings },
    callOrder: pool.songs.map((s) => s.id), calls: [], rounds: [{ patternId: 'line', winners: [], startCall: 0 }], status: 'live', ...over,
  };
  await repo.saveGame(game);
  port = { play: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}), seek: vi.fn(async () => {}), setVolume: vi.fn(async () => {}) } as never;
  useGame.setState({ makePort: () => port });
  await useGame.getState().load('g1');
  await vi.waitFor(() => expect(useGame.getState().live.code).toBeTruthy());
  stop = listenEar();
  return useGame.getState().live.code!;
}
/** A phone named Jordan holding a card with this song. */
async function jordan(code: string, songId = first) {
  const c = cardWith(songId);
  await fake.join(code, c.n, 'Jordan', 'd1');
  return c;
}
const daub = (code: string, c: { n: number; cell: number }, on = true) =>
  fake.daub(code, c.n, c.cell, { song: indexOf(songAt(c.n, c.cell)) }, on, 'd1');
const stepsDone = (s: string) => vi.waitFor(() => expect(steps).toContain(s));
const judged = () => vi.waitFor(() => expect(useEar.getState().last).not.toBeNull());

beforeEach(async () => {
  await Promise.all(db.tables.map((x) => x.clear()));
  t = 1000; steps.length = 0;
  fake = createFakeBackend({ now: () => t });
  const race = fake.race.bind(fake);
  fake.race = async (code, song, step) => { await race(code, song, step); steps.push(`${step}:${song}`); };
  setLiveBackend(fake);
  setJudgeDelayMs(0);
  useEar.setState({ open: null, last: null, error: null });
});
afterEach(() => { stop(); useGame.getState().unload(); setLiveBackend(undefined); vi.useRealTimers(); });

test('a song that plays starts a race; the clip ending judges it', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const code = await setup();
  const c = await jordan(code);
  const msgs: AudienceMessage[] = [];
  const ch = openChannel()!;
  ch.onmessage = (e) => msgs.push(e.data as AudienceMessage);
  try {
    await useGame.getState().ctrl!.togglePause();
    await stepsDone(`start:${indexOf(first)}`);
    t = 2600;
    await daub(code, c);
    vi.setSystemTime(Date.now() + 31_000); // the clip runs out (the DJ screen's ticker drives the clock)
    useGame.getState().ctrl!.tick();
    expect(useGame.getState().cs!.phase).toBe('gap');
    await judged();
    const last = useEar.getState().last!;
    expect(last.songId).toBe(first);
    expect(last.results).toEqual([{ card: c.n, name: 'Jordan', device: '#d1', ms: 1600 }]);
    expect(useGame.getState().game!.ears).toEqual([{ songId: first, results: last.results }]);
    expect(liveExtra().ear?.last?.cards[String(c.n)]).toEqual([1600, 1]);
    await vi.waitFor(() => expect(msgs.at(-1)?.ear).toMatchObject({ name: 'Jordan', ms: 1600 }));
  } finally { ch.close(); }
});

test('with only Bingo Wrapped on, songs race and are kept, but nothing shows', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const code = await setup({ wrapped: true });
  const c = await jordan(code);
  const msgs: AudienceMessage[] = [];
  const ch = openChannel()!;
  ch.onmessage = (e) => msgs.push(e.data as AudienceMessage);
  try {
    await useGame.getState().ctrl!.togglePause();
    await stepsDone(`start:${indexOf(first)}`);
    t = 2600;
    await daub(code, c);
    vi.setSystemTime(Date.now() + 31_000);
    useGame.getState().ctrl!.tick();
    await judged();
    expect(useGame.getState().game!.ears).toHaveLength(1);
    expect(liveExtra().ear).toEqual({});
    await vi.waitFor(() => expect(msgs.length).toBeGreaterThan(0));
    expect(msgs.some((m) => m.ear)).toBe(false);
  } finally { ch.close(); }
});

test('off by default: no race, and phones aren’t asked for daubs', async () => {
  const code = await setup({});
  await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await useGame.getState().ctrl!.next();
  expect(steps).toEqual([]);
  expect(liveExtra().ear).toBeUndefined();
});

test('no race while the players’ screen shows the title', async () => {
  const code = await setup({ fastestEar: true }, { settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0, screenShows: 'title' } });
  await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await useGame.getState().ctrl!.next();
  expect(steps).toEqual([]);
});

test('a hint ends the race: daubs after it don’t count', async () => {
  const code = await setup();
  const c = await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`start:${indexOf(first)}`);
  useGame.getState().giveHint();
  await stepsDone(`end:${indexOf(first)}`);
  await daub(code, c);
  await judged();
  expect(useEar.getState().last!.results).toEqual([]);
});

test('Reveal ends the race', async () => {
  const code = await setup();
  await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`start:${indexOf(first)}`);
  useGame.getState().setReveal(true);
  await stepsDone(`end:${indexOf(first)}`);
});

test('play-it-yourself: the race starts at Played and ends at Next', async () => {
  const code = await setup();
  const c = await jordan(code);
  (port.play as ReturnType<typeof vi.fn>).mockResolvedValue('manual');
  await useGame.getState().ctrl!.togglePause();
  expect(useGame.getState().cs!.phase).toBe('manual');
  await daub(code, c); // before Played: not timed
  expect(steps).toEqual([]);
  t = 5000;
  useGame.getState().ctrl!.markPlayed();
  await stepsDone(`start:${indexOf(first)}`);
  expect(useGame.getState().cs!.phase).toBe('gap');
  expect(useEar.getState().open).toMatchObject({ songId: first, manual: true });
  t = 7000;
  await daub(code, c, false);
  await daub(code, c);
  await useGame.getState().ctrl!.next();
  await judged();
  expect(useEar.getState().last!.results.map((r) => r.ms)).toEqual([2000]);
});

test('pausing stops the clock', async () => {
  const code = await setup();
  const c = await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`start:${indexOf(first)}`);
  t = 2000;
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`pause:${indexOf(first)}`);
  t = 9000;
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`resume:${indexOf(first)}`);
  t = 9500;
  await daub(code, c);
  await useGame.getState().ctrl!.next();
  await judged();
  expect(useEar.getState().last!.results.map((r) => r.ms)).toEqual([1500]);
});

test('a wrong square doesn’t win', async () => {
  const code = await setup();
  const c = await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`start:${indexOf(first)}`);
  await daub(code, { n: c.n, cell: otherCell(c.n, first) });
  await useGame.getState().ctrl!.next();
  await judged();
  expect(useEar.getState().last!.results).toEqual([]);
});

test('going back to a song already played doesn’t race it again', async () => {
  const code = await setup();
  await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`start:${indexOf(first)}`);
  await useGame.getState().ctrl!.next();
  await stepsDone(`start:${indexOf(second)}`);
  await useGame.getState().ctrl!.previous();
  await stepsDone(`end:${indexOf(second)}`);
  expect(steps.filter((s) => s.startsWith('start'))).toHaveLength(2);
});

test('Easy mode leaves out the playing song while it races', async () => {
  const code = await setup({ fastestEar: true, easyMode: true });
  await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await stepsDone(`start:${indexOf(first)}`);
  expect(liveExtra().called).toEqual([]);
  useGame.getState().giveHint();
  await stepsDone(`end:${indexOf(first)}`);
  expect(liveExtra().called).toEqual([indexOf(first)]);
});

test('an old setup: the race fails, the DJ screen gets one error, the game carries on', async () => {
  fake.race = vi.fn(async () => { throw new Error('Live play needs the newest setup script — copy it from Settings → Live play and run it again in Supabase → SQL Editor.'); });
  const code = await setup();
  await jordan(code);
  await useGame.getState().ctrl!.togglePause();
  await vi.waitFor(() => expect(useEar.getState().error).toMatch(/newest setup script/));
  expect(useGame.getState().cs!.phase).toBe('playing');
  await useGame.getState().ctrl!.next();
  expect(useGame.getState().cs!.phase).toBe('playing');
});
