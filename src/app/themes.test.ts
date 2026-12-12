import { applyTheme, DEFAULT_THEME, savedThemeId, THEMES, themeById } from './themes';

beforeEach(() => localStorage.clear());

test('there is a theme for every decade from the 50s to the 2020s, plus party and mood themes', () => {
  const names = THEMES.filter((t) => t.group === 'Decades').map((t) => t.name);
  expect(names).toEqual(['50s Diner', '60s Groovy', '70s Disco', '80s Neon', '90s Fresh', '2000s Y2K', '2010s Indie', '2020s Modern']);
  expect(THEMES.length).toBeGreaterThanOrEqual(15);
  expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
});

test('choosing a theme repaints the app and is remembered on this device', () => {
  applyTheme('disco70s');
  const s = document.documentElement.style;
  expect(s.getPropertyValue('--color-deck-a')).toBe('#f4c542');
  expect(s.getPropertyValue('--font-display')).toContain('Shrikhand');
  expect(document.documentElement.dataset.theme).toBe('disco70s');
  expect(savedThemeId()).toBe('disco70s');
});

test('a player’s phone follows the host’s theme without changing its own choice', () => {
  applyTheme('holiday');
  applyTheme('halloween', false);
  expect(document.documentElement.dataset.theme).toBe('halloween');
  expect(savedThemeId()).toBe('holiday');
});

test('unknown or missing themes fall back to 80s Neon', () => {
  expect(themeById('nope').id).toBe(DEFAULT_THEME);
  expect(savedThemeId()).toBe(DEFAULT_THEME);
});

/** WCAG contrast of two #rrggbb colors. */
function contrast(a: string, b: string) {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test.each(THEMES.map((t) => [t.name, t] as const))('%s is readable', (_n, t) => {
  const c = t.colors;
  expect(contrast(c.ink, c.night)).toBeGreaterThanOrEqual(7);
  expect(contrast(c.ink, c.booth)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.dim, c.booth)).toBeGreaterThanOrEqual(3);
  expect(contrast(c.onA, c.a)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.onB, c.b)).toBeGreaterThanOrEqual(3);
  expect(contrast(c.a, c.booth)).toBeGreaterThanOrEqual(3);
  expect(contrast(c.ok, c.booth)).toBeGreaterThanOrEqual(3);
  expect(contrast(c.peak, c.booth)).toBeGreaterThanOrEqual(3);
});
