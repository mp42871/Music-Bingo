import { createFakeBackend } from './fake';
import type { PhoneDef } from '../core/phone';

const def = { v: 2, seed: 1, layout: { size: 5 }, title: 'T', cats: [], s: [] } as unknown as PhoneDef;
let t = 0;
async function game() {
  const fake = createFakeBackend({ now: () => t });
  const code = await fake.publish('Friday', def);
  await fake.join(code, 5001, 'Jordan', 'd1');
  return { fake, code };
}
beforeEach(() => { t = 0; });

test('daubs during a race carry the race time; pauses don’t count', async () => {
  const { fake, code } = await game();
  t = 1000; await fake.race(code, 4, 'start');
  t = 2000; await fake.race(code, 4, 'pause');
  t = 9000; await fake.race(code, 4, 'resume');
  t = 9500; await fake.daub(code, 5001, 3, { song: 4 }, true, 'd1');
  const got = await fake.raceDaubs(code, 4);
  expect(got).toHaveLength(1);
  expect(got[0]).toMatchObject({ card: 5001, cell: 3, song: 4, artist: null, on: true, ms: 1500 });
  expect(got[0].device).not.toBe('d1');
});

test('a daub while paused counts at the moment the clock stopped', async () => {
  const { fake, code } = await game();
  t = 1000; await fake.race(code, 4, 'start');
  t = 3500; await fake.race(code, 4, 'pause');
  t = 8000; await fake.daub(code, 5001, 0, { artist: 'ABBA' }, true, 'd1');
  expect((await fake.raceDaubs(code, 4)).map((x) => [x.ms, x.artist])).toEqual([[2500, 'ABBA']]);
});

test('only the phone holding the card can daub; outsiders are ignored silently', async () => {
  const { fake, code } = await game();
  await fake.race(code, 4, 'start');
  await expect(fake.daub(code, 5001, 3, { song: 4 }, true, 'd2')).resolves.toBeUndefined();
  await expect(fake.daub(code, 5002, 3, { song: 4 }, true, 'd1')).resolves.toBeUndefined();
  expect(await fake.raceDaubs(code, 4)).toEqual([]);
});

test('daubs after the race ends, or with no race, are kept but not in raceDaubs', async () => {
  const { fake, code } = await game();
  await fake.daub(code, 5001, 1, { song: 2 }, true, 'd1');
  await fake.race(code, 4, 'start');
  await fake.daub(code, 5001, 1, { song: 2 }, false, 'd1');
  await fake.race(code, 4, 'end');
  await fake.daub(code, 5001, 3, { song: 4 }, true, 'd1');
  expect((await fake.raceDaubs(code, 4)).map((x) => x.on)).toEqual([false]);
  expect(fake.daubs).toHaveLength(3);
});

test('starting a race ends the open one', async () => {
  const { fake, code } = await game();
  t = 0; await fake.race(code, 4, 'start');
  t = 1000; await fake.race(code, 5, 'start');
  t = 1500; await fake.daub(code, 5001, 3, { song: 5 }, true, 'd1');
  expect(await fake.raceDaubs(code, 4)).toEqual([]);
  expect((await fake.raceDaubs(code, 5)).map((x) => x.ms)).toEqual([500]);
});

test('player names by card', async () => {
  const { fake, code } = await game();
  await fake.join(code, 5002, '', 'd2');
  expect(await fake.playerNames(code)).toEqual({ 5001: 'Jordan' });
});

test('a BINGO claim carries the phone’s marks to the host', async () => {
  const { fake, code } = await game();
  const got: { marks?: number[] | null }[] = [];
  fake.watch(code, { players: () => {}, claim: (c) => got.push(c) });
  await fake.claim(code, 5001, 'Jordan', 'd1', [0, 6, 12]);
  expect(got[0].marks).toEqual([0, 6, 12]);
});

test('Wrapped reads: un-daubs and who holds each card', async () => {
  const { fake, code } = await game();
  for (const on of [true, false, true, false]) await fake.daub(code, 5001, 3, { song: 4 }, on, 'd1');
  expect(await fake.undaubs(code)).toEqual([{ card: 5001, device: '#d1' }, { card: 5001, device: '#d1' }]);
  expect(await fake.playerDevices(code)).toEqual({ 5001: '#d1' });
});
