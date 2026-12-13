import { applyTheme, THEME_SETTING } from './themes';
import { getSetting } from '../db/repo';

const NOTE = 'mb.restoredNote';

/**
 * After restoring a backup, start the app afresh so every setting in it is in use at once —
 * theme, Spotify Client ID, YouTube key, extras, live play, Drive, game defaults…
 */
export async function finishRestore(note: string, reload: () => void = () => window.location.reload()) {
  const theme = await getSetting<string>(THEME_SETTING, '');
  if (theme) applyTheme(theme); // no flash of the old colours while reloading
  try { sessionStorage.setItem(NOTE, note); } catch { /* private mode */ }
  reload();
}

/** The message to show once the app has restarted after a restore. */
export function restoreNote(): string | null {
  try { return sessionStorage.getItem(NOTE); } catch { return null; }
}
export function clearRestoreNote() {
  try { sessionStorage.removeItem(NOTE); } catch { /* private mode */ }
}
