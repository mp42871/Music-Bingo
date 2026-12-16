/**
 * The linked music folder (Chrome and Edge on a computer): songs play straight from the
 * host's own folder. Nothing is copied into the browser; the folder is read when a song plays.
 */
import { db, type FolderRow } from '../db/db';
import { clearFileLinks, setSetting } from '../db/repo';
import { uid } from '../core/rng';
import type { AudioFile, FolderFileHandle, FolderHandle } from '../core/types';
import { readTags } from './ingest';

export type FolderRecord = FolderRow;
export const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus|webm)$/i;
const TYPES: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', opus: 'audio/ogg', webm: 'audio/webm' };

/** Whether this browser can link a folder. */
export const folderSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export const getFolder = (): Promise<FolderRecord | undefined> => db.folders.get('music');

/** 'none' when no folder is linked; otherwise whether this tab may read it right now. */
export async function folderAccess(): Promise<'none' | PermissionState> {
  const f = await getFolder();
  if (!f) return 'none';
  try { return (await f.handle.queryPermission?.({ mode: 'read' })) ?? 'granted'; } catch { return 'denied'; }
}

/** Ask to read the folder again (must run inside the host's click). Needs no internet. */
export async function allowFolder(): Promise<boolean> {
  const f = await getFolder();
  if (!f) return false;
  try { return ((await f.handle.requestPermission?.({ mode: 'read' })) ?? 'granted') === 'granted'; } catch { return false; }
}

/** The browser's folder picker. Null when the host cancels. */
export async function pickFolder(): Promise<FolderHandle | null> {
  try {
    return await (window as unknown as { showDirectoryPicker(o: object): Promise<FolderHandle> })
      .showDirectoryPicker({ id: 'music-bingo-music', mode: 'read', startIn: 'music' });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return null;
    throw e;
  }
}

export async function linkFolder(handle: FolderHandle): Promise<void> {
  await db.folders.put({ id: 'music', handle, name: handle.name, linkedAt: Date.now() });
  await setSetting('musicFolderName', handle.name);
}

/** Rows for files in the linked folder (also those listed by a restored backup, before the folder is linked here). */
export const folderFiles = async (): Promise<AudioFile[]> => (await db.audio.toArray()).filter((f) => !!f.path);

async function* walk(dir: FolderHandle, prefix = ''): AsyncGenerator<{ path: string; handle: FolderFileHandle }> {
  for await (const e of dir.values()) {
    if (e.name.startsWith('.')) continue;
    if (e.kind === 'directory') yield* walk(e, `${prefix}${e.name}/`);
    else if (AUDIO_EXT.test(e.name)) yield { path: `${prefix}${e.name}`, handle: e };
  }
}

async function rowFor(file: File, path: string, prev?: AudioFile): Promise<AudioFile> {
  const t = await readTags(file, { fullScan: false });
  const ext = file.name.split('.').pop()!.toLowerCase();
  return {
    id: prev?.id ?? uid(), name: file.name, path, modified: file.lastModified,
    ...t, size: file.size, type: file.type || TYPES[ext] || 'audio/mpeg', addedAt: prev?.addedAt ?? Date.now(),
    // Same bytes, same loudness: keep the measured levelling.
    ...(prev?.gainDb !== undefined && prev.size === file.size ? { gainDb: prev.gainDb } : {}),
  };
}

/**
 * Read the folder and bring the list up to date. A file keeps its id when it's unchanged, changed
 * (tags read again) or moved (same name and size), so playlist links survive. Files that are gone
 * are removed, and playlist songs stop pointing at them.
 */
export async function scanFolder(onProgress?: (done: number, total: number) => void): Promise<{ total: number; added: number; updated: number; removed: number }> {
  const folder = await getFolder();
  if (!folder) throw new Error('No music folder is linked.');
  const found: { path: string; handle: FolderFileHandle }[] = [];
  for await (const x of walk(folder.handle)) found.push(x);
  const old = await folderFiles();
  const byPath = new Map(old.map((r) => [r.path!, r]));
  const taken = new Set<string>();
  const rows: AudioFile[] = [];
  const fresh: { path: string; file: File }[] = [];
  let done = 0, added = 0, updated = 0;
  const tick = () => onProgress?.(++done, found.length);
  for (const x of found) {
    const file = await x.handle.getFile();
    const r = byPath.get(x.path);
    if (!r) { fresh.push({ path: x.path, file }); continue; }
    taken.add(r.id);
    if (r.size === file.size && r.modified === file.lastModified) rows.push(r);
    else { rows.push(await rowFor(file, x.path, r)); updated++; }
    tick();
  }
  for (const u of fresh) {
    const name = u.path.split('/').pop()!;
    const moved = old.find((r) => !taken.has(r.id) && r.name === name && r.size === u.file.size);
    if (moved) { taken.add(moved.id); rows.push({ ...moved, path: u.path, modified: u.file.lastModified }); updated++; }
    else { rows.push(await rowFor(u.file, u.path)); added++; }
    tick();
  }
  const gone = old.filter((r) => !taken.has(r.id)).map((r) => r.id);
  await db.transaction('rw', db.audio, async () => {
    await db.audio.bulkDelete(gone);
    await db.audio.bulkPut(rows);
  });
  await clearFileLinks(new Set(gone));
  return { total: rows.length, added, updated, removed: gone.length };
}

/** The file at `path` in the linked folder, or undefined (no folder, not allowed right now, or not there). */
export async function readFolderFile(path: string): Promise<File | undefined> {
  const f = await getFolder();
  if (!f) return undefined;
  try {
    if (((await f.handle.queryPermission?.({ mode: 'read' })) ?? 'granted') !== 'granted') return undefined;
    const parts = path.split('/');
    let dir = f.handle;
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
    return await (await dir.getFileHandle(parts[parts.length - 1])).getFile();
  } catch {
    return undefined;
  }
}

/** Forget the folder: its files leave the list and songs stop pointing at them. Copied files stay. */
export async function unlinkFolder(): Promise<void> {
  const ids = (await folderFiles()).map((f) => f.id);
  await db.audio.bulkDelete(ids);
  await db.folders.delete('music');
  await clearFileLinks(new Set(ids));
}
