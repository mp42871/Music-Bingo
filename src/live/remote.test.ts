import { newRemoteKey, parseCmd, remoteLink, type RemoteMsg } from './remote';
import { createFakeBackend } from './fake';

test('parseCmd accepts every remote button', () => {
  for (const t of ['hello', 'toggle', 'next', 'prev', 'replay', 'mute', 'duck', 'hint', 'nextRound'] as const) expect(parseCmd({ t })).toEqual({ t });
  expect(parseCmd({ t: 'seek', ms: -10000 })).toEqual({ t: 'seek', ms: -10000 });
  expect(parseCmd({ t: 'seek', ms: 10000 })).toEqual({ t: 'seek', ms: 10000 });
  expect(parseCmd({ t: 'volume', delta: 5 })).toEqual({ t: 'volume', delta: 5 });
  expect(parseCmd({ t: 'volume', delta: -5 })).toEqual({ t: 'volume', delta: -5 });
  expect(parseCmd({ t: 'check', id: 'a1', card: 42 })).toEqual({ t: 'check', id: 'a1', card: 42 });
  expect(parseCmd({ t: 'record', id: 'a2', card: 42, name: 'Sam' })).toEqual({ t: 'record', id: 'a2', card: 42, name: 'Sam' });
  expect(parseCmd({ t: 'record', id: 'a2', card: 42 })).toEqual({ t: 'record', id: 'a2', card: 42 });
  expect(parseCmd({ t: 'dismiss', claim: '7' })).toEqual({ t: 'dismiss', claim: '7' });
});

test('parseCmd ignores anything else', () => {
  for (const bad of [
    null, 'toggle', 42, {}, { t: 'explode' }, { t: 'seek', ms: 1e9 }, { t: 'seek', ms: '10000' }, { t: 'volume', delta: 50 },
    { t: 'check', id: 'x', card: 1.5 }, { t: 'check', id: 'x' }, { t: 'check', card: 3 }, { t: 'check', id: 'x', card: -1 },
    { t: 'record', id: 'x', card: 3, name: 7 }, { t: 'dismiss' }, { t: 'check', id: 'x'.repeat(100), card: 3 },
  ]) expect(parseCmd(bad)).toBeNull();
  // Names are trimmed and kept short, like on the DJ screen.
  expect(parseCmd({ t: 'record', id: 'a', card: 3, name: `  ${'n'.repeat(200)}  ` })).toEqual({ t: 'record', id: 'a', card: 3, name: 'n'.repeat(40) });
});

test('a remote key is 128 random bits in a link-safe form', () => {
  const a = newRemoteKey(), b = newRemoteKey();
  expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(a).not.toBe(b);
  expect(remoteLink('https://x.test/app/', a, 'PP')).toBe(`https://x.test/app/#/remote/${a}?p=PP`);
});

test('the relay reaches other devices on the same link only, never the sender', () => {
  const fake = createFakeBackend();
  const got = { dj: [] as RemoteMsg[], phone: [] as RemoteMsg[], other: [] as RemoteMsg[] };
  const dj = fake.remote('k1', (m) => got.dj.push(m));
  const phone = fake.remote('k1', (m) => got.phone.push(m));
  fake.remote('k2', (m) => got.other.push(m));
  phone.send({ k: 'cmd', cmd: { t: 'next' } });
  expect(got.dj).toEqual([{ k: 'cmd', cmd: { t: 'next' } }]);
  expect(got.phone).toEqual([]);
  expect(got.other).toEqual([]);
  dj.send({ k: 'ended', why: 'replaced' });
  expect(got.phone).toEqual([{ k: 'ended', why: 'replaced' }]);
  phone.close();
  dj.send({ k: 'ended', why: 'finished' });
  expect(got.phone).toHaveLength(1);
});
