/**
 * "Get ready for offline": link a card set's songs to music files (the linked folder or files
 * copied into the browser), level their volume and save their album art — while online.
 */
import { applyLinks, matchFiles, withLatestFiles } from '../core/offline';
import type { AudioFile, CardSet, Song } from '../core/types';
import { db } from '../db/db';
import { getAudioBlob, setAudioGain } from '../db/audio';
import { getCardSet, getPool, saveCardSet, savePool } from '../db/repo';
import { readFolderFile } from '../audio/folder';
import { measureGainDb } from '../audio/loudness';
import { liveSongsFor } from '../game/liveSongs';

export interface SetCheck {
  /** The card set's songs (not left out), with their current file links. */
  songs: Song[];
  files: AudioFile[];
  /** Songs linked just now because exactly one file matched. */
  autoLinked: number;
  /** Songs that match more than one file: the host picks. */
  ambiguous: { songId: string; fileIds: string[] }[];
  /** Songs with no file: the host picks one, or plays them themselves. */
  unmatched: string[];
  /** Songs whose music file can be read on this computer right now. */
  playable: number;
}

const poolIds = (set: CardSet) => (set.poolIds?.length ? set.poolIds : [set.poolId]);

async function currentSongs(set: CardSet): Promise<Song[]> {
  const fresh = (await getCardSet(set.id)) ?? set;
  return withLatestFiles((fresh.songs ?? []).filter((s) => !s.excluded), await liveSongsFor(fresh));
}

/** Which of these songs' files can be read now: stored in the browser, or in the linked folder while it's allowed. */
async function readable(songs: Song[], files: AudioFile[]): Promise<number> {
  const stored = new Set((await db.audioData.toCollection().primaryKeys()) as string[]);
  const byId = new Map(files.map((f) => [f.id, f]));
  let n = 0;
  for (const s of songs) {
    const f = s.fileId ? byId.get(s.fileId) : undefined;
    if (!f) continue;
    if (stored.has(f.id) || (f.path && (await readFolderFile(f.path)))) n++;
  }
  return n;
}

/** Save the host's choices (file id, or null for "I'll play it myself") in the playlists and in the cards. */
export async function saveLinks(set: CardSet, links: Record<string, string | null>, files: AudioFile[]): Promise<CardSet> {
  for (const id of poolIds(set)) {
    const pool = await getPool(id);
    if (pool && pool.songs.some((s) => s.id in links)) await savePool({ ...pool, songs: applyLinks(pool.songs, links, files), updatedAt: Date.now() });
  }
  // Songs taken out of the playlist since the cards were made keep their link in the cards themselves.
  const fresh = (await getCardSet(set.id)) ?? set;
  const next = { ...fresh, songs: applyLinks(fresh.songs ?? [], links, files) };
  await saveCardSet(next);
  return next;
}

/** Link every song that matches exactly one file, and say what's left. */
export async function checkSet(set: CardSet): Promise<SetCheck> {
  const files = await db.audio.toArray();
  const ids = new Set(files.map((f) => f.id));
  let songs = await currentSongs(set);
  const missing = songs.filter((s) => !s.fileId || !ids.has(s.fileId));
  const m = matchFiles(missing, files);
  if (m.matched.length) {
    await saveLinks(set, Object.fromEntries(m.matched.map((x) => [x.songId, x.fileId])), files);
    songs = await currentSongs(set);
  }
  return { songs, files, autoLinked: m.matched.length, ambiguous: m.ambiguous, unmatched: m.unmatchedSongs, playable: await readable(songs, files) };
}

/** Even out the volume of files that haven't been measured yet. Returns how many were measured. */
export async function levelVolumes(fileIds: string[], onProgress?: (done: number, total: number) => void): Promise<number> {
  let measured = 0;
  for (const [i, id] of fileIds.entries()) {
    const f = await db.audio.get(id);
    if (f && f.gainDb === undefined) {
      const blob = await getAudioBlob(id);
      if (blob) { await setAudioGain(id, await measureGainDb(blob).catch(() => 0)); measured++; }
    }
    onProgress?.(i + 1, fileIds.length);
  }
  return measured;
}

/**
 * Ask the app's offline helper to keep each album picture now (it serves them offline later).
 * Returns how many were fetched; 0 when the helper isn't running in this tab.
 */
export async function cacheArt(urls: string[]): Promise<number> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return 0;
  let n = 0;
  for (const url of new Set(urls.filter(Boolean))) {
    try { await fetch(url, { mode: 'no-cors' }); n++; } catch { /* offline or blocked: skip */ }
  }
  return n;
}
