import { HELP_GROUPS, HELP_TOPICS } from './topics';

const ROUTES = ['/', '/pools', '/library', '/designer', '/check', '/history', '/settings', '/help', '/tutorial', '/join'];

test('every help topic has a unique id and a known group', () => {
  const ids = HELP_TOPICS.map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const t of HELP_TOPICS) expect(HELP_GROUPS).toContain(t.group);
  for (const g of HELP_GROUPS) expect(HELP_TOPICS.some((t) => t.group === g)).toBe(true);
});

test('links in help point at real topics and pages', () => {
  const ids = new Set(HELP_TOPICS.map((t) => t.id));
  for (const t of HELP_TOPICS) {
    for (const [, , href] of t.body.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      if (href.startsWith('?t=')) expect(ids, `${t.id} → ${href}`).toContain(href.slice(3));
      else if (href.startsWith('/')) expect(ROUTES, `${t.id} → ${href}`).toContain(href.split('?')[0]);
      else expect(href, t.id).toMatch(/^https:\/\//);
    }
  }
});

test('Bingo Wrapped has a help topic naming its four awards', () => {
  const t = HELP_TOPICS.find((x) => x.id === 'wrapped');
  expect(t?.title).toBe('Bingo Wrapped (end-of-night awards)');
  for (const s of ['Fastest Ear', 'The Overthinker', 'Deep Cuts Legend', 'Trigger-Happy', 'NOT YET']) expect(t?.body).toContain(s);
});

test('help explains Music from: Quick game no longer needs Spotify, and categories work with YouTube or the built-in lists', () => {
  const body = (id: string) => HELP_TOPICS.find((x) => x.id === id)!.body;
  expect(body('quick-game')).not.toMatch(/needs Spotify connected/);
  expect(body('quick-game')).toContain('Music from');
  expect(body('quick-game')).toContain('Artist and keyword requests need Spotify or YouTube');
  expect(body('play-yourself')).toContain('Music from');
  expect(body('youtube')).toContain('Music from');
  expect(body('offline')).toContain('Play it yourself');
  expect(body('playlists')).not.toMatch(/fills itself from Spotify\./);
});

test('Table vs Table has a help topic', () => {
  const t = HELP_TOPICS.find((x) => x.id === 'tables');
  expect(t?.group).toBe('Phones (live play)');
  expect(t?.title).toBe('Table vs Table (teams on phones)');
  for (const s of ['How people play', '6×6', '7×7', 'Start a table', 'up to 6 phones', 'Clear the board for everyone at this table?']) expect(t?.body).toContain(s);
  expect(HELP_TOPICS.find((x) => x.id === 'start-game')!.body).toContain('?t=tables');
});
