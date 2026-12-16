import { db } from './db';
import { audioUsage, deleteAudio, getAudioBlob, listAudio, saveAudio } from './audio';
import { describeBackup, exportBackup, importBackup } from './repo';
import type { AudioFile } from '../core/types';

const meta = (id: string, size: number): AudioFile => ({ id, name: `${id}.mp3`, title: id, artist: 'A', durationMs: 1000, size, type: 'audio/mpeg', addedAt: Date.now() });

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('save, list without blobs, get blob, delete', async () => {
  await saveAudio(meta('a', 3), new Blob(['abc'], { type: 'audio/mpeg' }));
  const list = await listAudio();
  expect(list).toHaveLength(1);
  expect('blob' in list[0]).toBe(false);
  expect((await getAudioBlob('a'))!.size).toBe(3);
  await deleteAudio('a');
  expect(await listAudio()).toHaveLength(0);
});

test('usage sums sizes', async () => {
  await saveAudio(meta('a', 3), new Blob(['abc']));
  await saveAudio(meta('b', 5), new Blob(['abcde']));
  expect(await audioUsage()).toEqual({ count: 2, bytes: 8 });
});

test('backups exclude audio', async () => {
  await saveAudio(meta('a', 3), new Blob(['abc']));
  expect(JSON.parse(await exportBackup())).not.toHaveProperty('audio');
});

test('backups list linked music-folder files (no audio) and restores bring them back', async () => {
  const folderFile: AudioFile = { ...meta('f1', 9), path: '80s/f1.mp3', modified: 5 };
  await db.audio.put(folderFile);
  await saveAudio(meta('copied', 3), new Blob(['abc']));
  const json = await exportBackup();
  const b = JSON.parse(json);
  expect(b.files).toEqual([folderFile]);
  expect(describeBackup(json)).toMatch(/and 1 linked music file$/);

  // Replace: this browser's folder rows become the backup's (copied files stay).
  await db.audio.put({ ...meta('other', 1), path: 'other.mp3' });
  await importBackup(json, 'replace');
  expect((await listAudio()).map((f) => f.id).sort()).toEqual(['copied', 'f1']);
  // Merge: only rows this browser doesn't have are added.
  await db.audio.put({ ...folderFile, title: 'Changed here' });
  await db.audio.delete('f1');
  await db.audio.put({ ...folderFile, id: 'f2', path: 'x.mp3', title: 'Mine' });
  await importBackup(json, 'merge');
  expect((await listAudio()).map((f) => f.id).sort()).toEqual(['copied', 'f1', 'f2']);
});

test('the folder itself is never in a backup', async () => {
  await db.kv.put({ key: 'musicFolderName', value: 'Music' });
  const b = JSON.parse(await exportBackup());
  expect(b).not.toHaveProperty('folders');
  expect(b.kv).toEqual([{ key: 'musicFolderName', value: 'Music' }]);
});
