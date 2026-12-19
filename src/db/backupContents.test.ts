import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { db } from './db';
import * as repo from './repo';
import { chooseTheme, savedThemeId, syncThemeSetting } from '../app/themes';
import { finishRestore, restoreNote } from '../app/restore';
import { catPool, layout } from '../test/fixtures';
import { generateCardSet } from '../core/cards';
import { DEFAULT_CLIP } from '../core/clip';
import type { Game } from '../core/types';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); localStorage.clear(); sessionStorage.clear(); });

/** Every setting a host can change, as the app stores them. */
const SETTINGS: Record<string, unknown> = {
  theme: 'neon80s', clientId: 'spotify-client', youtubeKey: 'AIzaKEY', googleClientId: 'google-client',
  extras: { celebrate: true, easyMode: true }, cleanOnly: true, clip: { ...DEFAULT_CLIP, clipSec: 25 },
  layout: layout(), printStyle: { title: 'Party' }, supabaseUrl: 'https://x.supabase.co', supabaseKey: 'sb_publishable_x',
  driveAutoBackup: true, tutorial: { path: 'spotify', ticked: ['print'] },
};

function game(id: string, status: Game['status']): Game {
  const pool = catPool();
  return { id, name: id, createdAt: 1, pool, cardSetId: 'cs', settings: DEFAULT_CLIP, callOrder: pool.songs.map((s) => s.id), calls: [{ songId: pool.songs[0].id, at: 1 }], rounds: [{ patternId: 'line', winners: [{ cardNumber: 3, atCall: 1 }], startCall: 0 }], status };
}

test('a backup holds every playlist, card set, game (finished and in progress) and every setting', async () => {
  const pool = catPool();
  await repo.savePool(pool);
  const { set } = generateCardSet(pool, layout(), { seed: 1, count: 5, startNumber: 1 });
  await repo.saveCardSet({ ...set, id: 'cs' });
  await repo.saveGame(game('finished', 'finished'));
  await repo.saveGame(game('playing', 'live'));
  for (const [k, v] of Object.entries(SETTINGS)) await repo.setSetting(k, v);

  const json = await repo.exportBackup();
  const b = JSON.parse(json);
  expect(b.pools.map((p: { id: string }) => p.id)).toEqual([pool.id]);
  expect(b.cardSets.map((c: { id: string }) => c.id)).toEqual(['cs']);
  expect(b.games.map((g: { id: string }) => g.id).sort()).toEqual(['finished', 'playing']);
  expect(Object.fromEntries(b.kv.map((r: { key: string; value: unknown }) => [r.key, r.value]))).toEqual(SETTINGS);
  expect(repo.describeBackup(json)).toBe(`1 playlist, 1 card set, 2 games (1 in progress) and ${Object.keys(SETTINGS).length} settings`);

  // …and a Replace restore on an empty browser brings all of it back.
  await Promise.all(db.tables.map((t) => t.clear()));
  await repo.importBackup(json, 'replace');
  for (const [k, v] of Object.entries(SETTINGS)) expect(await repo.getSetting(k, null), k).toEqual(v);
  expect((await repo.getGame('playing'))!.status).toBe('live');
  expect((await repo.getCardSet('cs'))!.cards).toHaveLength(5);
});

test('the app theme is kept with the settings, so it is backed up and restored', async () => {
  await chooseTheme('disco70s');
  expect(await repo.getSetting('theme', '')).toBe('disco70s');
  // A device that chose its theme before this was added: the choice is copied into the settings at start.
  await repo.setSetting('theme', '');
  localStorage.setItem('mb.theme', 'fresh90s');
  await syncThemeSetting();
  expect(await repo.getSetting('theme', '')).toBe('fresh90s');
  // A restored theme wins over this device's.
  await repo.setSetting('theme', 'groovy60s');
  await syncThemeSetting();
  expect(savedThemeId()).toBe('groovy60s');
  expect(document.documentElement.dataset.theme).toBe('groovy60s');
});

test('after a restore the app restarts in the restored theme and says what happened', async () => {
  await repo.setSetting('theme', 'y2k2000s');
  const reload = vi.fn();
  await finishRestore('Restored it.', reload);
  expect(reload).toHaveBeenCalled();
  expect(document.documentElement.dataset.theme).toBe('y2k2000s');
  expect(restoreNote()).toBe('Restored it.');
});

/**
 * Settings must live in the database so backups carry them. Only these files may use the browser's own storage,
 * each for something that must not travel in a backup.
 */
const DEVICE_ONLY: Record<string, string> = {
  'app/themes.ts': 'paints the theme before the app loads — the theme itself is also kept in the settings',
  'spotify/auth.ts': 'Spotify sign-in tokens: secret, and tied to this browser',
  'drive/google.ts': 'whether this browser has signed in to Google',
  'live/types.ts': 'a private id for this phone or computer in live play',
  'ui/pages/Join.tsx': 'a player’s own phone: which game they joined',
  'ui/components/PlayerCards.tsx': 'a player’s own phone: their cards and daubs',
  'ui/components/TablePlay.tsx': 'a player’s own phone: their table and taps',
  'app/registerUpdates.ts': 'when this tab last updated itself',
  'app/restore.ts': 'the one-time “restored” message across the restart',
};

test('nothing a host sets is kept outside the database (so nothing is left out of backups)', () => {
  const root = join(__dirname, '..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && /\b(localStorage|sessionStorage)\b/.test(readFileSync(p, 'utf8'))) files.push(p.slice(root.length + 1).replace(/\\/g, '/'));
    }
  };
  walk(root);
  expect(files.filter((f) => f !== 'test-setup.ts').sort()).toEqual(Object.keys(DEVICE_ONLY).sort());
});
