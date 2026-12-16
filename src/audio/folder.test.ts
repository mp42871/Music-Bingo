import { db } from '../db/db';
import { getAudioBlob, listAudio } from '../db/audio';
import * as repo from '../db/repo';
import type { FolderHandle } from '../core/types';
import { allowFolder, folderAccess, linkFolder, readFolderFile, scanFolder, unlinkFolder, type FolderRecord } from './folder';

vi.mock('./ingest', () => ({
  readTags: vi.fn(async (f: File) => ({ title: `T:${f.name}`, artist: 'Tagged', durationMs: 180_000 })),
}));

type Tree = { [name: string]: File | Tree };
const perm = { state: 'granted' as PermissionState };
function dir(name: string, tree: Tree): FolderHandle {
  return {
    kind: 'directory', name,
    async *values() { for (const [n, v] of Object.entries(tree)) yield v instanceof File ? file(n, v) : dir(n, v); },
    async getDirectoryHandle(n: string) { const v = tree[n]; if (!v || v instanceof File) throw new DOMException('missing', 'NotFoundError'); return dir(n, v); },
    async getFileHandle(n: string) { const v = tree[n]; if (!(v instanceof File)) throw new DOMException('missing', 'NotFoundError'); return file(n, v); },
    async queryPermission() { return perm.state; },
    async requestPermission() { perm.state = 'granted'; return perm.state; },
  } as FolderHandle;
}
const file = (name: string, f: File) => ({ kind: 'file' as const, name, getFile: async () => f });
const mp3 = (name: string, bytes = 'abc', modified = 1) => new File([bytes], name, { type: 'audio/mpeg', lastModified: modified });

// Real folder handles can be stored in IndexedDB; these fakes have functions, so keep the record in memory.
let record: FolderRecord | undefined;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  record = undefined;
  perm.state = 'granted';
  vi.spyOn(db.folders, 'get').mockImplementation((async () => record) as never);
  vi.spyOn(db.folders, 'put').mockImplementation((async (r: FolderRecord) => { record = r; return r.id; }) as never);
  vi.spyOn(db.folders, 'delete').mockImplementation((async () => { record = undefined; }) as never);
});
afterEach(() => vi.restoreAllMocks());

const byPath = async () => new Map((await listAudio()).map((f) => [f.path, f]));

test('linking a folder finds the music in it and its subfolders, and nothing else', async () => {
  await linkFolder(dir('Music', {
    'Toto - Africa.mp3': mp3('Toto - Africa.mp3'),
    'cover.jpg': new File(['x'], 'cover.jpg'),
    '80s': { 'Queen - Under Pressure.flac': mp3('Queen - Under Pressure.flac'), 'notes.txt': new File(['x'], 'notes.txt') },
    '.Trash': { 'old.mp3': mp3('old.mp3') },
  }));
  const progress: number[] = [];
  const r = await scanFolder((done) => progress.push(done));
  expect(r).toEqual({ total: 2, added: 2, updated: 0, removed: 0 });
  expect(progress.at(-1)).toBe(2);
  const files = await byPath();
  expect([...files.keys()].sort()).toEqual(['80s/Queen - Under Pressure.flac', 'Toto - Africa.mp3']);
  expect(files.get('Toto - Africa.mp3')).toMatchObject({ title: 'T:Toto - Africa.mp3', artist: 'Tagged', durationMs: 180_000, size: 3, modified: 1 });
  // Nothing copied into the browser.
  expect(await db.audioData.count()).toBe(0);
  expect(await repo.getSetting('musicFolderName', '')).toBe('Music');
});

test('a rescan keeps moved and unchanged files, re-reads changed ones and drops deleted ones (and their links)', async () => {
  const tree: Tree = { 'a.mp3': mp3('a.mp3'), 'b.mp3': mp3('b.mp3', 'bbbb'), 'c.mp3': mp3('c.mp3', 'cc'), 'd.mp3': mp3('d.mp3', 'd') };
  await linkFolder(dir('Music', tree));
  await scanFolder();
  const before = await byPath();
  await repo.savePool({ id: 'p', name: 'P', categories: [], createdAt: 0, updatedAt: 0, songs: [
    { id: 's1', uri: 'spotify:track:1', title: 'One', artist: 'X', album: '', durationMs: 1, categories: [], fileId: before.get('d.mp3')!.id },
    { id: 's2', uri: 'spotify:track:2', title: 'Two', artist: 'X', album: '', durationMs: 1, categories: [], fileId: before.get('b.mp3')!.id },
  ] });
  // b moved into a subfolder, c changed, d deleted, e is new.
  delete tree['b.mp3'];
  delete tree['d.mp3'];
  tree.sub = { 'b.mp3': mp3('b.mp3', 'bbbb', 5) };
  tree['c.mp3'] = mp3('c.mp3', 'ccccc', 9);
  tree['e.mp3'] = mp3('e.mp3');
  await linkFolder(dir('Music', tree));
  expect(await scanFolder()).toEqual({ total: 4, added: 1, updated: 2, removed: 1 });
  const after = await byPath();
  expect(after.get('a.mp3')!.id).toBe(before.get('a.mp3')!.id);
  expect(after.get('sub/b.mp3')!.id).toBe(before.get('b.mp3')!.id);
  expect(after.get('c.mp3')).toMatchObject({ id: before.get('c.mp3')!.id, size: 5, modified: 9 });
  expect(after.has('d.mp3')).toBe(false);
  const songs = (await repo.getPool('p'))!.songs;
  expect(songs[0].fileId).toBeUndefined();
  expect(songs[1].fileId).toBe(before.get('b.mp3')!.id);
});

test('songs play from the folder while it is allowed, and become play-it-yourself while it is not', async () => {
  await linkFolder(dir('Music', { '80s': { 'x.mp3': mp3('x.mp3', 'hello') } }));
  await scanFolder();
  const id = (await listAudio())[0].id;
  expect(await (await getAudioBlob(id))!.text()).toBe('hello');
  perm.state = 'prompt';
  expect(await folderAccess()).toBe('prompt');
  expect(await getAudioBlob(id)).toBeUndefined();
  expect(await allowFolder()).toBe(true);
  expect(await folderAccess()).toBe('granted');
  expect(await readFolderFile('80s/x.mp3')).toBeInstanceOf(File);
  expect(await readFolderFile('80s/missing.mp3')).toBeUndefined();
});

test('files listed in a restored backup reconnect when the same folder is linked', async () => {
  await db.audio.put({ id: 'kept', name: 'x.mp3', path: '80s/x.mp3', modified: 1, title: 'X', artist: 'Y', durationMs: 1, size: 3, type: 'audio/mpeg', addedAt: 1 });
  expect(await folderAccess()).toBe('none');
  await linkFolder(dir('Music', { '80s': { 'x.mp3': mp3('x.mp3', 'abc', 77) } }));
  expect(await scanFolder()).toMatchObject({ total: 1, added: 0, removed: 0 });
  expect((await listAudio()).map((f) => f.id)).toEqual(['kept']);
});

test('unlinking forgets the folder, its files and their links, but keeps copied files', async () => {
  await db.audio.put({ id: 'copied', name: 'c.mp3', title: 'C', artist: '', durationMs: 1, size: 1, type: 'audio/mpeg', addedAt: 1 });
  await linkFolder(dir('Music', { 'x.mp3': mp3('x.mp3') }));
  await scanFolder();
  await unlinkFolder();
  expect(await folderAccess()).toBe('none');
  expect((await listAudio()).map((f) => f.id)).toEqual(['copied']);
});
