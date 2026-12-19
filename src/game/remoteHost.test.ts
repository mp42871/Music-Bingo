import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { DEFAULT_CLIP } from '../core/clip';
import type { Game } from '../core/types';
import { catPool, layout } from '../test/fixtures';
import type { PlaybackPort } from './controller';
import { useGame } from './store';
import { listenRemote, remoteState, renewRemote, useRemote } from './remoteHost';
import { createFakeBackend } from '../live/fake';
import { setLiveBackend } from '../live/config';
import type { RemoteCmd, RemoteMsg, RemoteReply, RemoteState } from '../live/remote';

const pool = catPool();
const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
const topRow = (n: number) => set.cards[n - 1].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
let port: PlaybackPort & Record<string, ReturnType<typeof vi.fn>>;
let stop: () => void = () => {};

async function setup(calls: string[] = [], over: Partial<Game> = {}) {
  await repo.saveCardSet({ ...set, id: 'cs1' });
  const order = [...calls, ...pool.songs.map((s) => s.id).filter((id) => !calls.includes(id))];
  const game: Game = {
    id: 'g1', name: 'Friday', createdAt: 1, pool, cardSetId: 'cs1', settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0 },
    callOrder: order, calls: calls.map((songId, i) => ({ songId, at: i })), rounds: [{ patternId: 'line', winners: [], startCall: 0 }], status: 'live',
    remoteKey: 'secret1', ...over,
  };
  await repo.saveGame(game);
  port = { play: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}), seek: vi.fn(async () => {}), setVolume: vi.fn(async () => {}) } as never;
  useGame.setState({ makePort: () => port });
  await useGame.getState().load('g1');
  stop = await listenRemote('secret1');
}

/** A phone on the same link: what it receives, and a way to press buttons. */
function phone(secret = 'secret1') {
  const got: RemoteMsg[] = [];
  const link = fake.remote(secret, (m) => got.push(m));
  const states = () => got.filter((m): m is Extract<RemoteMsg, { k: 'state' }> => m.k === 'state').map((m) => m.state);
  return {
    got, link,
    last: (): RemoteState => states().at(-1)!,
    replies: () => got.filter((m): m is Extract<RemoteMsg, { k: 'reply' }> => m.k === 'reply').map((m) => m.reply as RemoteReply),
    /** Press a button and wait for the DJ screen's answer (it always sends the state after a command). */
    press: async (cmd: RemoteCmd) => {
      const before = states().length;
      link.send({ k: 'cmd', cmd });
      if ('id' in cmd) await vi.waitFor(() => expect(got.some((m) => m.k === 'reply' && m.reply.id === cmd.id)).toBe(true));
      else await vi.waitFor(() => expect(states().length).toBeGreaterThan(before));
    },
  };
}

let fake: ReturnType<typeof createFakeBackend>;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  fake = createFakeBackend();
  setLiveBackend(fake);
  useRemote.setState({ lastSeen: 0, error: null });
});
afterEach(() => { stop(); useGame.getState().unload(); setLiveBackend(undefined); });

test('a phone that says hello gets the game at once, and the DJ screen shows it connected', async () => {
  await setup();
  const p = phone();
  await p.press({ t: 'hello' });
  expect(p.last()).toMatchObject({ title: 'Friday', round: 1, pattern: 'Single line', callNumber: 0, phase: 'idle', hidden: false });
  expect(p.last().total).toBe(pool.songs.length);
  expect(useRemote.getState().lastSeen).toBeGreaterThan(Date.now() - 1000);
});

test('play/pause, next, volume, seek, mute and talk over do what the DJ screen buttons do', async () => {
  await setup();
  const p = phone();
  await p.press({ t: 'toggle' });
  expect(port.play).toHaveBeenCalledTimes(1);
  expect(p.last()).toMatchObject({ phase: 'playing', callNumber: 1, song: { title: 'Song 0', artist: 'Artist 0' }, ticking: true });
  expect(p.last().leftMs).toBe(30_000);
  await p.press({ t: 'toggle' });
  expect(port.pause).toHaveBeenCalled();
  expect(p.last().phase).toBe('paused');
  await p.press({ t: 'next' });
  expect(port.play).toHaveBeenCalledTimes(2);
  expect(p.last().callNumber).toBe(2);
  const vol = useGame.getState().cs!.volume;
  await p.press({ t: 'volume', delta: -5 });
  expect(useGame.getState().cs!.volume).toBe(vol - 5);
  expect(p.last().volume).toBe(vol - 5);
  await p.press({ t: 'seek', ms: 10000 });
  expect(port.seek).toHaveBeenCalled();
  await p.press({ t: 'mute' });
  expect(p.last().muted).toBe(true);
  await p.press({ t: 'duck' });
  expect(p.last().ducked).toBe(true);
  await p.press({ t: 'prev' });
  expect(port.play).toHaveBeenCalledTimes(3);
});

test('a play-it-yourself song: the big button marks it played', async () => {
  await setup();
  (port.play as ReturnType<typeof vi.fn>).mockResolvedValue('manual');
  const p = phone();
  await p.press({ t: 'toggle' });
  expect(p.last().phase).toBe('manual');
  expect(useGame.getState().game!.calls).toHaveLength(0);
  await p.press({ t: 'toggle' });
  expect(useGame.getState().game!.calls).toHaveLength(1);
});

test('hints stop when there are none left', async () => {
  await setup();
  const p = phone();
  await p.press({ t: 'toggle' });
  expect(p.last().hints).toEqual({ shown: 0, max: 3 });
  for (let i = 0; i < 5; i++) await p.press({ t: 'hint' });
  expect(useGame.getState().hintLevel).toBe(3);
  expect(p.last().hints).toEqual({ shown: 3, max: 3 });
});

test('checking a card pauses the music and answers with the song that completed it', async () => {
  await setup(topRow(1)); // card #0001 has a full top row
  const p = phone();
  await p.press({ t: 'toggle' });
  expect(useGame.getState().cs!.phase).toBe('playing');
  await p.press({ t: 'check', id: 'c1', card: 1 });
  expect(useGame.getState().cs!.phase).toBe('paused');
  const label = useGame.getState().songs.get(topRow(1).at(-1)!)!.title;
  expect(p.replies()).toEqual([{ id: 'c1', kind: 'check', card: 1, found: true, valid: true, atCall: 5, song: `${label} — ${useGame.getState().songs.get(topRow(1).at(-1)!)!.artist}`, missing: 0 }]);
  await p.press({ t: 'check', id: 'c2', card: 2 });
  expect(p.replies()[1]).toMatchObject({ id: 'c2', found: true, valid: false });
  expect((p.replies()[1] as { missing: number }).missing).toBeGreaterThan(0);
  await p.press({ t: 'check', id: 'c3', card: 4321 });
  expect(p.replies()[2]).toEqual({ id: 'c3', kind: 'check', card: 4321, found: false });
});

test('recording a winner only works for a card with bingo, and clears its phone claim', async () => {
  await setup(topRow(1));
  const p = phone();
  await p.press({ t: 'record', id: 'r1', card: 2, name: 'Lee' });
  expect(p.replies()[0]).toMatchObject({ id: 'r1', kind: 'record', ok: false });
  expect(useGame.getState().game!.rounds[0].winners).toEqual([]);
  const code = await vi.waitFor(() => { const c = useGame.getState().live.code; if (!c) throw new Error('not live yet'); return c; });
  await fake.join(code, 1, 'Sam', 'phoneS');
  await fake.claim(code, 1, 'Sam', 'phoneS');
  await vi.waitFor(() => expect(p.last().claims).toMatchObject([{ cardNumber: 1, name: 'Sam', valid: true, atCall: 5 }]));
  await p.press({ t: 'record', id: 'r2', card: 1, name: 'Sam' });
  expect(p.replies()[1]).toMatchObject({ id: 'r2', ok: true });
  expect(useGame.getState().game!.rounds[0].winners).toMatchObject([{ cardNumber: 1, name: 'Sam', atCall: 5 }]);
  expect(useGame.getState().live.claims).toEqual([]);
  expect(p.last().winners).toEqual([{ cardNumber: 1, name: 'Sam' }]);
});

test('in a clear-card round the remote counts the round’s songs and records song numbers from the game’s start', async () => {
  const row = topRow(1);
  const others = pool.songs.map((s) => s.id).filter((id) => !row.includes(id));
  await setup([...others.slice(0, 3), ...row], {
    callOrder: [...row, ...others],
    rounds: [{ patternId: 'line', winners: [], startCall: 0, endCall: 3 }, { patternId: 'line', winners: [], startCall: 3, clear: true }],
  });
  const p = phone();
  await p.press({ t: 'hello' });
  expect(p.last().callNumber).toBe(5);
  expect(p.last().total).toBe(pool.songs.length);
  await p.press({ t: 'check', id: 'c1', card: 1 });
  expect(p.replies()[0]).toMatchObject({ id: 'c1', valid: true, atCall: 5, song: expect.stringContaining(useGame.getState().songs.get(row.at(-1)!)!.title) });
  await p.press({ t: 'record', id: 'r1', card: 1, name: 'Sam' });
  expect(useGame.getState().game!.rounds[1].winners).toMatchObject([{ cardNumber: 1, name: 'Sam', atCall: 8 }]);
});

test('the remote learns the next planned round and can start it in one tap', async () => {
  await setup([], { roundPlan: [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }] });
  const p = phone();
  await p.press({ t: 'hello' });
  expect(p.last().next).toBe('Four corners');
  await p.press({ t: 'nextRound' });
  expect(useGame.getState().game!.rounds).toHaveLength(2);
  expect(useGame.getState().game!.rounds[1]).toMatchObject({ patternId: 'fourCorners', clear: true });
  expect(p.last()).toMatchObject({ round: 2, pattern: 'Four corners' });
  expect(p.last().next).toBeUndefined();
});

test('hidden titles are marked hidden for the remote', async () => {
  await setup([], { settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0, hideTitles: true } });
  const p = phone();
  await p.press({ t: 'toggle' });
  expect(p.last()).toMatchObject({ hidden: true, song: { title: 'Song 0' } });
  useGame.getState().setReveal(true);
  expect(p.last().hidden).toBe(false);
});

test('anything that is not a remote command is ignored', async () => {
  await setup();
  const p = phone();
  p.link.send({ k: 'cmd', cmd: { t: 'seek', ms: 1e9 } as never });
  p.link.send({ k: 'cmd', cmd: { t: 'explode' } as never });
  await new Promise((r) => setTimeout(r, 0));
  expect(port.seek).not.toHaveBeenCalled();
  expect(useRemote.getState().lastSeen).toBe(0);
});

test('the state is sent again every few seconds so a remote knows the DJ screen is there', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    await setup();
    const p = phone();
    const before = p.got.length;
    vi.advanceTimersByTime(4000);
    expect(p.got.length).toBe(before + 1);
    expect(remoteState()?.title).toBe('Friday');
  } finally { vi.useRealTimers(); }
});

test('finishing the game tells remotes it has ended and stops listening', async () => {
  await setup();
  const p = phone();
  await useGame.getState().finish();
  expect(p.got.at(-1)).toEqual({ k: 'ended', why: 'finished' });
  p.link.send({ k: 'cmd', cmd: { t: 'toggle' } });
  await new Promise((r) => setTimeout(r, 20));
  expect(port.play).not.toHaveBeenCalled();
});

test('a new link cuts off phones on the old one', async () => {
  await setup();
  const p = phone();
  await renewRemote();
  expect(p.got.at(-1)).toEqual({ k: 'ended', why: 'replaced' });
  const key = useGame.getState().game!.remoteKey!;
  expect(key).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect((await repo.getGame('g1'))!.remoteKey).toBe(key);
});
