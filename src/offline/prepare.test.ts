import { db } from '../db/db';
import * as repo from '../db/repo';
import { generateCardSet } from '../core/cards';
import { catPool, layout } from '../test/fixtures';
import type { AudioFile, CardSet } from '../core/types';
import { cacheArt, checkSet, levelVolumes, saveLinks } from './prepare';

vi.mock('../audio/loudness', () => ({ measureGainDb: vi.fn(async () => -3) }));

const file = (id: string, title: string, artist: string, over: Partial<AudioFile> = {}): AudioFile =>
  ({ id, name: `${id}.mp3`, title, artist, durationMs: 200_000, size: 3, type: 'audio/mpeg', addedAt: 1, ...over });

let set: CardSet;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  const pool = catPool();
  await repo.savePool(pool);
  set = { ...generateCardSet(pool, layout(), { seed: 1, count: 5, startNumber: 1 }).set, id: 'cs' };
  await repo.saveCardSet(set);
});

async function store(f: AudioFile) {
  await db.audio.put(f);
  await db.audioData.put({ id: f.id, data: new ArrayBuffer(3), type: 'audio/mpeg' });
}

test('songs with exactly one matching file are linked in the playlist straight away; the rest are listed', async () => {
  const songs = set.songs!;
  await store(file('f0', songs[0].title, songs[0].artist));
  await store(file('f1a', songs[1].title, songs[1].artist));
  await store(file('f1b', songs[1].title, songs[1].artist, { name: 'f1b-live.mp3' }));
  const r = await checkSet(set);
  expect(r.autoLinked).toBe(1);
  expect(r.ambiguous).toEqual([{ songId: songs[1].id, fileIds: ['f1a', 'f1b'] }]);
  expect(r.unmatched).toHaveLength(songs.length - 2);
  expect(r.playable).toBe(1);
  expect(r.songs.find((s) => s.id === songs[0].id)!.fileId).toBe('f0');
  expect((await repo.getPool(set.poolId))!.songs.find((s) => s.id === songs[0].id)!.fileId).toBe('f0');
  // Checking again changes nothing.
  expect((await checkSet(set)).autoLinked).toBe(0);
});

test('a file the host picks is saved in the playlist, and in the cards for a song no longer in the playlist', async () => {
  const [a, b] = set.songs!;
  const pool = (await repo.getPool(set.poolId))!;
  await repo.savePool({ ...pool, songs: pool.songs.filter((s) => s.id !== b.id) });
  await store(file('fa', 'Something else', 'X'));
  await store(file('fb', 'Other', 'Y', { durationMs: 123_000 }));
  const files = await db.audio.toArray();
  await saveLinks(set, { [a.id]: 'fa', [b.id]: 'fb' }, files);
  expect((await repo.getPool(set.poolId))!.songs.find((s) => s.id === a.id)!.fileId).toBe('fa');
  const cards = (await repo.getCardSet('cs'))!;
  expect(cards.songs!.find((s) => s.id === b.id)!.fileId).toBe('fb');
  const r = await checkSet(cards);
  expect(r.playable).toBe(2);
  // Undo: “I'll play it myself”.
  await saveLinks(cards, { [a.id]: null }, files);
  expect((await repo.getPool(set.poolId))!.songs.find((s) => s.id === a.id)!.fileId).toBeUndefined();
});

test('a song typed in by hand takes its length from the file', async () => {
  const pool = (await repo.getPool(set.poolId))!;
  const typed = { ...pool.songs[0], durationMs: 0 };
  await repo.savePool({ ...pool, songs: [typed, ...pool.songs.slice(1)] });
  await store(file('ft', 'Typed', 'Z', { durationMs: 211_000 }));
  await saveLinks(set, { [typed.id]: 'ft' }, await db.audio.toArray());
  expect((await repo.getPool(set.poolId))!.songs[0]).toMatchObject({ fileId: 'ft', durationMs: 211_000 });
});

test('a folder file only counts as ready while the folder can be read', async () => {
  const s = set.songs![0];
  await db.audio.put(file('ff', s.title, s.artist, { path: 'x/ff.mp3' }));
  const r = await checkSet(set);
  expect(r.autoLinked).toBe(1);
  expect(r.playable).toBe(0); // no folder linked on this computer
});

test('levelling measures only files that have not been measured', async () => {
  await store(file('a', 'A', 'A'));
  await store(file('b', 'B', 'B', { gainDb: 2 }));
  const seen: number[] = [];
  expect(await levelVolumes(['a', 'b', 'missing'], (d) => seen.push(d))).toBe(1);
  expect((await db.audio.get('a'))!.gainDb).toBe(-3);
  expect((await db.audio.get('b'))!.gainDb).toBe(2);
  expect(seen.at(-1)).toBe(3);
});

test('album art is fetched once per picture through the offline helper, only when it is running', async () => {
  const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  expect(await cacheArt(['https://i.scdn.co/a'])).toBe(0);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: {} } });
  try {
    expect(await cacheArt(['https://i.scdn.co/a', 'https://i.scdn.co/a', 'https://i.scdn.co/b', ''])).toBe(2);
    expect(fetchMock).toHaveBeenCalledWith('https://i.scdn.co/a', { mode: 'no-cors' });
  } finally {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: undefined });
    vi.unstubAllGlobals();
  }
});
