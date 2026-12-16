import { db } from './db';
import type { AudioFile, CardSet, Game, Pool } from '../core/types';

export const savePool = (p: Pool) => db.pools.put(p);
export const getPool = (id: string) => db.pools.get(id);
export const listPools = () => db.pools.orderBy('updatedAt').reverse().toArray();
export const deletePool = (id: string) => db.pools.delete(id);

export const saveCardSet = (s: CardSet) => db.cardSets.put(s);
export const getCardSet = (id: string) => db.cardSets.get(id);
export const listCardSets = () => db.cardSets.orderBy('createdAt').reverse().toArray();
/** A card set can't be deleted while a game that isn't finished uses it (a running game, or one in "Pick up where you left off"). */
export class CardSetInUseError extends Error {
  constructor(public games: string[]) {
    super(`These cards are in use by ${games.length === 1 ? `the game “${games[0]}”` : `${games.length} games (${games.map((g) => `“${g}”`).join(', ')})`}. Finish the game, or clear it from “Pick up where you left off” on the Play page, then delete the cards.`);
    this.name = 'CardSetInUseError';
  }
}

/** Unfinished games using this card set. */
export async function gamesUsingCardSet(id: string): Promise<string[]> {
  return (await db.games.toArray()).filter((g) => g.cardSetId === id && g.status !== 'finished').map((g) => g.name);
}

export async function deleteCardSet(id: string): Promise<void> {
  const games = await gamesUsingCardSet(id);
  if (games.length) throw new CardSetInUseError(games);
  await db.cardSets.delete(id);
}

/** Music files that are gone: songs in playlists stop pointing at them. */
export async function clearFileLinks(ids: Set<string>): Promise<void> {
  if (!ids.size) return;
  for (const p of await db.pools.toArray()) {
    if (!p.songs.some((s) => s.fileId && ids.has(s.fileId))) continue;
    await db.pools.put({ ...p, songs: p.songs.map((s) => { if (!s.fileId || !ids.has(s.fileId)) return s; const { fileId: _x, ...rest } = s; void _x; return rest; }), updatedAt: Date.now() });
  }
}

export const saveGame = (g: Game) => db.games.put(g);
export const getGame = (id: string) => db.games.get(id);
export const listGames = () => db.games.orderBy('createdAt').reverse().toArray();
export const deleteGame = (id: string) => db.games.delete(id);
export const clearGames = () => db.games.clear();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row === undefined ? fallback : (row.value as T);
}
export const setSetting = (key: string, value: unknown) => db.kv.put({ key, value });

/** Settings that only make sense on this device (or are caches): never in a backup. */
const LOCAL_ONLY = new Set(['liveLastCode', 'driveBackupPending', 'driveLastError', 'driveLastBackupAt']);
const isCache = (key: string) => /^(clean-)?curated:/.test(key);
export const backupKey = (key: string) => !LOCAL_ONLY.has(key) && !isCache(key);

export async function exportBackup(): Promise<string> {
  const [pools, cardSets, games, allKv, audio] = await Promise.all([
    db.pools.toArray(), db.cardSets.toArray(), db.games.toArray(), db.kv.toArray(), db.audio.toArray(),
  ]);
  const kv = allKv.filter((r) => backupKey(r.key));
  // Which file in the linked music folder each song uses (no audio), so linking the same folder elsewhere reconnects them.
  const files = audio.filter((f) => f.path);
  return JSON.stringify({ format: 'music-bingo-backup', version: 1, exportedAt: Date.now(), pools, cardSets, games, kv, ...(files.length ? { files } : {}) });
}

/** What a backup holds, in words: "4 playlists, 3 card sets, 12 games (2 in progress) and 15 settings". */
export function describeBackup(json: string): string {
  const d = JSON.parse(json) as { pools?: unknown[]; cardSets?: unknown[]; games?: { status?: string }[]; kv?: unknown[]; files?: unknown[] };
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
  const games = d.games ?? [];
  const open = games.filter((g) => g.status !== 'finished').length;
  const parts = [n(d.pools?.length ?? 0, 'playlist'), n(d.cardSets?.length ?? 0, 'card set'), `${n(games.length, 'game')}${open ? ` (${open} in progress)` : ''}`, n(d.kv?.length ?? 0, 'setting')];
  if (d.files?.length) parts.push(n(d.files.length, 'linked music file'));
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export async function importBackup(json: string, mode: 'merge' | 'replace'): Promise<void> {
  let d: { format?: string; pools?: Pool[]; cardSets?: CardSet[]; games?: Game[]; kv?: { key: string; value: unknown }[]; files?: AudioFile[] };
  try {
    d = JSON.parse(json);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (d?.format !== 'music-bingo-backup') throw new Error('This file is not a Music Bingo backup.');
  // Only music-folder rows (metadata) come from a backup; copied files' audio never does.
  const files = (d.files ?? []).filter((f) => f && typeof f.id === 'string' && typeof f.path === 'string');
  await db.transaction('rw', [db.pools, db.cardSets, db.games, db.kv, db.audio], async () => {
    if (mode === 'replace') await db.audio.bulkDelete((await db.audio.toArray()).filter((f) => f.path).map((f) => f.id));
    const haveFiles = new Set((await db.audio.toArray()).map((f) => f.id));
    await db.audio.bulkPut(files.filter((f) => !haveFiles.has(f.id)));
    if (mode === 'replace') await Promise.all([db.pools.clear(), db.cardSets.clear(), db.games.clear(), db.kv.clear()]);
    await db.pools.bulkPut(d.pools ?? []);
    await db.cardSets.bulkPut(d.cardSets ?? []);
    await db.games.bulkPut(d.games ?? []);
    // Merging keeps this device's own settings; it only adds ones it doesn't have yet.
    const incoming = (d.kv ?? []).filter((r) => mode === 'replace' || backupKey(r.key));
    if (mode === 'replace') await db.kv.bulkPut(incoming);
    else {
      const have = new Set((await db.kv.toArray()).map((r) => r.key));
      await db.kv.bulkPut(incoming.filter((r) => !have.has(r.key)));
    }
  });
}
