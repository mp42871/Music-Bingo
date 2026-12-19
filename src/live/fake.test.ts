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

// ── Table vs Table ──
const tdef = { ...def, layout: { size: 6 }, tables: true } as unknown as PhoneDef;
async function tableGame() {
  const fake = createFakeBackend({ now: () => t });
  const code = await fake.publish('Friday', tdef);
  return { fake, code };
}

test('a phone starts a table and sits at it', async () => {
  const { fake, code } = await tableGame();
  const n = await fake.startTable(code, 'The Ear Worms', 'Sam', 'd1');
  expect(n).toBeGreaterThanOrEqual(5000);
  expect(n).toBeLessThanOrEqual(9999);
  expect(await fake.tables(code)).toEqual([{ number: n, name: 'The Ear Worms', players: ['Sam'], seats: 1 }]);
});

test('table names are tidied and unique ignoring capitals', async () => {
  const { fake, code } = await tableGame();
  await fake.startTable(code, '  The   Ear Worms ', '', 'd1');
  expect((await fake.tables(code))[0].name).toBe('The Ear Worms');
  await expect(fake.startTable(code, 'the ear worms', '', 'd2')).rejects.toThrow('That name’s taken — join it, or pick another.');
  await expect(fake.startTable(code, '   ', '', 'd2')).rejects.toThrow('Give your table a name (up to 40 letters).');
});

test('a seventh phone can’t join a table; a phone is at one table at a time', async () => {
  const { fake, code } = await tableGame();
  const a = await fake.startTable(code, 'A', 'P1', 'd1');
  for (let i = 2; i <= 6; i++) await fake.joinTable(code, a, `P${i}`, `d${i}`);
  await expect(fake.joinTable(code, a, 'P7', 'd7')).rejects.toThrow('That table is full (6 phones). Pick another, or start a new table.');
  const b = await fake.startTable(code, 'B', 'P7', 'd7');
  await fake.joinTable(code, b, 'P2', 'd2');
  const list = await fake.tables(code);
  expect(list.find((x) => x.number === a)).toMatchObject({ seats: 5, players: ['P1', 'P3', 'P4', 'P5', 'P6'] });
  expect(list.find((x) => x.number === b)).toMatchObject({ seats: 2, players: ['P7', 'P2'] });
});

test('only phones at the table can mark it; teammates get the change', async () => {
  const { fake, code } = await tableGame();
  const a = await fake.startTable(code, 'A', '', 'd1');
  const b = await fake.startTable(code, 'B', '', 'd2');
  await expect(fake.markTable(code, a, 3, true, { song: 1 }, 'd2')).rejects.toThrow('You’re not at this table any more — pick it again from the list.');
  const seenA: [number, boolean][] = [], seenB: [number, boolean][] = [];
  const offA = fake.watchTable(code, a, (cell, on) => seenA.push([cell, on]));
  const offB = fake.watchTable(code, b, (cell, on) => seenB.push([cell, on]));
  await fake.markTable(code, a, 3, true, { song: 1 }, 'd1');
  await fake.markTable(code, a, 7, true, { song: 2 }, 'd1');
  await fake.markTable(code, a, 3, false, { song: 1 }, 'd1');
  expect(await fake.tableMarks(code, a)).toEqual([7]);
  expect(seenA).toEqual([[3, true], [7, true], [3, false]]);
  expect(seenB).toEqual([]);
  offA(); offB();
});

test('a table’s BINGO carries its name and its board', async () => {
  const { fake, code } = await tableGame();
  const got: { name: string; marks?: number[] | null; cardNumber: number }[] = [];
  fake.watch(code, { players: () => {}, claim: (c) => got.push(c) });
  const a = await fake.startTable(code, 'The Ear Worms', '', 'd1');
  await fake.markTable(code, a, 9, true, {}, 'd1');
  await fake.markTable(code, a, 2, true, {}, 'd1');
  await fake.claimTable(code, a, 'd1');
  expect(got).toEqual([expect.objectContaining({ cardNumber: a, name: 'The Ear Worms', marks: [2, 9] })]);
});

test('marks are reported like daubs, with the table as the player', async () => {
  const { fake, code } = await tableGame();
  const a = await fake.startTable(code, 'A', '', 'd1');
  await fake.joinTable(code, a, '', 'd2');
  t = 1000; await fake.race(code, 3, 'start');
  t = 2500; await fake.markTable(code, a, 4, true, { song: 3 }, 'd2');
  t = 3000; await fake.markTable(code, a, 4, false, { song: 3 }, 'd1');
  const daubs = await fake.raceDaubs(code, 3);
  expect(daubs[0]).toMatchObject({ card: a, cell: 4, song: 3, on: true, device: `table:${a}`, ms: 1500 });
  expect(await fake.undaubs(code)).toEqual([{ card: a, device: `table:${a}` }]);
});

test('clearTable clears one board; clearTables clears all', async () => {
  const { fake, code } = await tableGame();
  const a = await fake.startTable(code, 'A', '', 'd1');
  const b = await fake.startTable(code, 'B', '', 'd2');
  await fake.markTable(code, a, 1, true, {}, 'd1');
  await fake.markTable(code, b, 2, true, {}, 'd2');
  await fake.clearTable(code, a, 'd1');
  expect(await fake.tableMarks(code, a)).toEqual([]);
  expect(await fake.tableMarks(code, b)).toEqual([2]);
  await fake.clearTables(code);
  expect(await fake.tableMarks(code, b)).toEqual([]);
});

test('100 tables at most', async () => {
  const { fake, code } = await tableGame();
  for (let i = 0; i < 100; i++) await fake.startTable(code, `T${i}`, '', `d${i}`);
  await expect(fake.startTable(code, 'One more', '', 'dx')).rejects.toThrow('This game has 100 tables already — join one of them.');
});

test('watch reports tables', async () => {
  const { fake, code } = await tableGame();
  const seen: number[] = [];
  fake.watch(code, { players: () => {}, claim: () => {}, tables: (list) => seen.push(list.reduce((s, x) => s + x.seats, 0)) });
  const a = await fake.startTable(code, 'A', '', 'd1');
  await fake.joinTable(code, a, '', 'd2');
  await fake.leaveTable(code, 'd1');
  expect(seen).toEqual([0, 1, 2, 1]);
});

test('playerNames includes tables', async () => {
  const { fake, code } = await tableGame();
  const a = await fake.startTable(code, 'The Ear Worms', 'Sam', 'd1');
  expect(await fake.playerNames(code)).toEqual({ [a]: 'The Ear Worms' });
});

test('startTable refuses in a normal game', async () => {
  const { fake, code } = await game();
  await expect(fake.startTable(code, 'A', '', 'd9')).rejects.toThrow('This game isn’t a Table vs Table game.');
});
