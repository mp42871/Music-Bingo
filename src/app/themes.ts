import { getSetting, setSetting } from '../db/repo';
/** App-wide color themes: the DJ console, setup pages, the players' screen and (live) players' phones. */
export interface AppTheme {
  id: string;
  name: string;
  group: 'Decades' | 'Parties & holidays' | 'Moods';
  light?: boolean;
  /** Display font for headings and big numbers. */
  font: string;
  colors: {
    night: string; booth: string; booth2: string; rail: string;
    a: string; b: string; peak: string; ok: string; ink: string; dim: string;
    /** Text on an `a` / `b` colored button. */
    onA: string; onB: string;
  };
}

const t = (id: string, name: string, group: AppTheme['group'], font: string, c: AppTheme['colors'], light = false): AppTheme =>
  ({ id, name, group, font, colors: c, ...(light ? { light } : {}) });

export const DEFAULT_THEME = 'neon80s';

export const THEMES: AppTheme[] = [
  // Decades
  t('diner50s', '50s Diner', 'Decades', 'Pacifico', { night: '#fbf3e4', booth: '#ffffff', booth2: '#f4e7d0', rail: '#e2cba8', a: '#0f7a7e', b: '#d7263d', peak: '#b86e00', ok: '#1f7a3a', ink: '#2b1d16', dim: '#7a6352', onA: '#ffffff', onB: '#ffffff' }, true),
  t('groovy60s', '60s Groovy', 'Decades', 'Righteous', { night: '#1e0b2c', booth: '#2c1240', booth2: '#3a1852', rail: '#5b2a7a', a: '#ff9f1c', b: '#e84393', peak: '#ffe066', ok: '#7bd389', ink: '#fff3e0', dim: '#c9a6d9', onA: '#2a1300', onB: '#2a0016' }),
  t('disco70s', '70s Disco', 'Decades', 'Shrikhand', { night: '#1a0f08', booth: '#2a1a0e', booth2: '#3a2414', rail: '#5c3a1f', a: '#f4c542', b: '#e8743b', peak: '#ffd98a', ok: '#9fd36b', ink: '#fff1dc', dim: '#c8a98a', onA: '#2a1a00', onB: '#2a0e00' }),
  t('neon80s', '80s Neon', 'Decades', 'Bungee', { night: '#0d0820', booth: '#17112e', booth2: '#201842', rail: '#2e2558', a: '#2de2ff', b: '#ff3ea5', peak: '#ffb020', ok: '#7cf29a', ink: '#efeaff', dim: '#9a90c2', onA: '#06121a', onB: '#1a0410' }),
  t('fresh90s', '90s Fresh', 'Decades', 'Permanent Marker', { night: '#0b1021', booth: '#141b36', booth2: '#1c2550', rail: '#2e3a7a', a: '#00c2c7', b: '#a066ff', peak: '#ffd400', ok: '#7cf29a', ink: '#f2f4ff', dim: '#9aa3cf', onA: '#00191a', onB: '#14002e' }),
  t('y2k2000s', '2000s Y2K', 'Decades', 'Audiowide', { night: '#120f24', booth: '#1d1938', booth2: '#29234d', rail: '#4a4380', a: '#9ee8ff', b: '#ff7ad9', peak: '#d4ff5c', ok: '#8dffb0', ink: '#f5f3ff', dim: '#a9a3d6', onA: '#0a1a24', onB: '#2a0620' }),
  t('indie2010s', '2010s Indie', 'Decades', 'Bebas Neue', { night: '#1b1e23', booth: '#24282f', booth2: '#2d323b', rail: '#3d4450', a: '#ffb3a7', b: '#5ec2b7', peak: '#f6c453', ok: '#8fd694', ink: '#f2f2f2', dim: '#a0a7b4', onA: '#2a1210', onB: '#062420' }),
  t('modern2020s', '2020s Modern', 'Decades', 'Sora', { night: '#0a0a0f', booth: '#14141c', booth2: '#1c1c27', rail: '#2a2a3a', a: '#8b6dff', b: '#00d1a0', peak: '#ffb547', ok: '#4ade80', ink: '#f4f4f8', dim: '#9a9ab0', onA: '#0d0628', onB: '#00140e' }),
  // Parties & holidays
  t('holiday', 'Holiday Cheer', 'Parties & holidays', 'Pacifico', { night: '#0f1a14', booth: '#16261d', booth2: '#1d3226', rail: '#2f4d3b', a: '#e63946', b: '#52b788', peak: '#f4c542', ok: '#95d5b2', ink: '#fdf6ec', dim: '#a9c2b3', onA: '#1a0005', onB: '#06180f' }),
  t('halloween', 'Halloween', 'Parties & holidays', 'Shrikhand', { night: '#120a14', booth: '#1e1022', booth2: '#2a1530', rail: '#452250', a: '#ff7a00', b: '#a36bf0', peak: '#f9f871', ok: '#7bd389', ink: '#fbeee0', dim: '#b9a1c4', onA: '#1a0a00', onB: '#160424' }),
  t('valentine', 'Valentine’s', 'Parties & holidays', 'Pacifico', { night: '#2a0a16', booth: '#3a1020', booth2: '#4a162b', rail: '#6e2340', a: '#ff8fab', b: '#ff3d6e', peak: '#ffd166', ok: '#8ce99a', ink: '#fff0f4', dim: '#e0a6b8', onA: '#3a0515', onB: '#ffffff' }),
  t('stpats', 'St. Patrick’s', 'Parties & holidays', 'Righteous', { night: '#08170f', booth: '#0f2418', booth2: '#153020', rail: '#245236', a: '#3ddc84', b: '#f4c542', peak: '#ffe08a', ok: '#a7f3c0', ink: '#effff4', dim: '#9cc9ad', onA: '#03200f', onB: '#2a1d00' }),
  t('july4', 'Fourth of July', 'Parties & holidays', 'Bungee', { night: '#0b1530', booth: '#132044', booth2: '#1a2a57', rail: '#2c3f7a', a: '#ffffff', b: '#e63946', peak: '#f4c542', ok: '#8ce99a', ink: '#f5f7ff', dim: '#a9b4d9', onA: '#0b1530', onB: '#ffffff' }),
  t('beach', 'Beach Party', 'Parties & holidays', 'Righteous', { night: '#04212b', booth: '#07303d', booth2: '#0b3d4d', rail: '#14596e', a: '#ffd166', b: '#06d6a0', peak: '#ff9f68', ok: '#b5f5c8', ink: '#f0fbff', dim: '#93c3cf', onA: '#2a1e00', onB: '#00241a' }),
  // Moods
  t('vinyl', 'Vinyl Classic', 'Moods', 'Bebas Neue', { night: '#141210', booth: '#1e1b18', booth2: '#282420', rail: '#3d3731', a: '#e9d8a6', b: '#e5383b', peak: '#ee9b00', ok: '#a7c957', ink: '#f6efe3', dim: '#b3a693', onA: '#1e1b18', onB: '#ffffff' }),
  t('midnight', 'Midnight Blue', 'Moods', 'Sora', { night: '#071018', booth: '#0e1b28', booth2: '#142536', rail: '#22384f', a: '#4cc9f0', b: '#7b8cff', peak: '#ffc857', ok: '#80ed99', ink: '#eaf4ff', dim: '#8fa6bd', onA: '#03141c', onB: '#0a0f2e' }),
  t('daylight', 'Daylight', 'Moods', 'Sora', { night: '#f6f7fb', booth: '#ffffff', booth2: '#eef0f7', rail: '#d5d9e6', a: '#0067d6', b: '#d1105a', peak: '#a86400', ok: '#16803c', ink: '#151826', dim: '#5d6378', onA: '#ffffff', onB: '#ffffff' }, true),
];

export const themeById = (id: string | null | undefined): AppTheme => THEMES.find((x) => x.id === id) ?? THEMES.find((x) => x.id === DEFAULT_THEME)!;

const KEY = 'mb.theme';

/** The theme chosen on this device. */
export function savedThemeId(): string {
  try { return themeById(localStorage.getItem(KEY)).id; } catch { return DEFAULT_THEME; }
}

/** Paint the app in a theme. `save` remembers it on this device (players' pages pass false: they follow the host). */
export function applyTheme(id: string | null | undefined, save = true) {
  const th = themeById(id);
  const s = document.documentElement.style;
  const c = th.colors;
  const vars: Record<string, string> = {
    '--color-night': c.night, '--color-booth': c.booth, '--color-booth-2': c.booth2, '--color-rail': c.rail,
    '--color-deck-a': c.a, '--color-deck-b': c.b, '--color-peak': c.peak, '--color-ok': c.ok,
    '--color-ink': c.ink, '--color-dim': c.dim, '--color-on-a': c.onA, '--color-on-b': c.onB,
    '--font-display': `"${th.font}", system-ui, sans-serif`,
  };
  for (const [k, v] of Object.entries(vars)) s.setProperty(k, v);
  s.colorScheme = th.light ? 'light' : 'dark';
  document.documentElement.dataset.theme = th.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.night);
  if (save) { try { localStorage.setItem(KEY, th.id); } catch { /* private mode */ } }
}

/** Follow theme changes made in another window of this browser (e.g. the players' screen). */
export function followThemeChanges() {
  window.addEventListener('storage', (e) => { if (e.key === KEY) applyTheme(e.newValue, false); });
}

/** The theme also lives with the other settings, so backups (file and Google Drive) carry it. */
export const THEME_SETTING = 'theme';

/** The host picks a theme: paint it, remember it on this device, and keep it with the other settings. */
export async function chooseTheme(id: string) {
  applyTheme(id);
  await setSetting(THEME_SETTING, themeById(id).id);
}

/** At start: a theme restored from a backup wins; otherwise this device's choice is saved with the settings. */
export async function syncThemeSetting() {
  const stored = await getSetting<string>(THEME_SETTING, '');
  if (stored && THEMES.some((x) => x.id === stored)) { if (stored !== savedThemeId()) applyTheme(stored); }
  else await setSetting(THEME_SETTING, savedThemeId());
}
