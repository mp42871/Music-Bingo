import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Settings from './Settings';
import * as repo from '../../db/repo';
import { db } from '../../db/db';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('client id saves, redirect uri shows, connect needs a client id', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const input = await screen.findByLabelText('Spotify Client ID');
  expect(input).toHaveValue('');
  expect(screen.getByText(window.location.origin + window.location.pathname)).toBeInTheDocument();
  const connect = screen.getByRole('button', { name: 'Connect Spotify' });
  expect(connect).toBeDisabled();
  expect(screen.getByText(/First-time Spotify setup/).closest('details')).toHaveAttribute('open');
  await userEvent.type(input, 'abc123');
  await userEvent.click(screen.getByRole('button', { name: 'Save Client ID' }));
  await waitFor(async () => expect(await repo.getSetting('clientId', '')).toBe('abc123'));
});

test('backup controls exist', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  expect(await screen.findByRole('button', { name: 'Download backup' })).toBeInTheDocument();
  expect(screen.getByLabelText('Restore from backup file')).toBeInTheDocument();
});

test('after a restore, the app comes back on Settings saying so — once', async () => {
  sessionStorage.setItem('mb.restoredNote', 'Restored “x” — everything, including all settings, now comes from the backup.');
  const { unmount } = render(<MemoryRouter><Settings /></MemoryRouter>);
  expect(await screen.findByText(/✓ Restored “x”/)).toBeInTheDocument();
  unmount();
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await screen.findByRole('button', { name: 'Download backup' });
  expect(screen.queryByText(/Restored “x”/)).not.toBeInTheDocument();
});

test('clip defaults save', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const clip = await screen.findByLabelText('Clip length (seconds)');
  await userEvent.clear(clip);
  await userEvent.type(clip, '20');
  await userEvent.click(screen.getByRole('button', { name: 'Save game defaults' }));
  await waitFor(async () => expect((await repo.getSetting<{ clipSec: number }>('clip', { clipSec: 0 })).clipSec).toBe(20));
});

test('warns when Spotify will soon ask to reconnect', async () => {
  const { markAuthorized } = await import('../../spotify/auth');
  const { useSpotify } = await import('../../app/spotifyStore');
  markAuthorized(Date.now() - 172 * 86_400_000);
  useSpotify.setState({ connected: true });
  render(<MemoryRouter><Settings /></MemoryRouter>);
  expect(await screen.findByText(/Spotify will ask you to reconnect in 8 days/)).toBeInTheDocument();
});

test('live play settings save the Supabase project and offer the setup script', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const url = await screen.findByLabelText('Supabase Project URL');
  await userEvent.type(url, 'https://abcd.supabase.co');
  await userEvent.type(screen.getByLabelText('Supabase publishable key'), 'sb_publishable_xyz');
  await userEvent.click(screen.getByRole('button', { name: 'Save live play settings' }));
  await waitFor(async () => {
    expect(await repo.getSetting('supabaseUrl', '')).toBe('https://abcd.supabase.co');
    expect(await repo.getSetting('supabaseKey', '')).toBe('sb_publishable_xyz');
  });
  expect(screen.getByRole('button', { name: 'Copy setup script' })).toBeInTheDocument();
  expect(screen.getByText(/create table if not exists live_games/)).toBeInTheDocument();
});

test('a project URL must be https', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.type(await screen.findByLabelText('Supabase Project URL'), 'abcd.supabase.co');
  await userEvent.click(screen.getByRole('button', { name: 'Save live play settings' }));
  expect(await screen.findByText(/should start with https:\/\//)).toBeInTheDocument();
});

test('with the site’s live play built in, nothing needs setting up and your own project is under Advanced', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ url: 'https://site.supabase.co', key: 'sb_publishable_site' }) })));
  render(<MemoryRouter><Settings /></MemoryRouter>);
  expect(await screen.findByText(/Built in — nothing to set up/)).toBeInTheDocument();
  expect(screen.getByText('Advanced: use your own Supabase project')).toBeInTheDocument();
  expect(screen.getByLabelText('Supabase Project URL')).toHaveValue('');
  vi.unstubAllGlobals();
});

test('the app theme can be changed in Settings', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('radio', { name: '60s Groovy' }));
  expect(document.documentElement.dataset.theme).toBe('groovy60s');
  expect(screen.getByRole('radio', { name: '60s Groovy' })).toHaveAttribute('aria-checked', 'true');
});

test('Clean songs only can be turned on in Settings', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const sw = await screen.findByRole('switch', { name: 'Clean songs only' });
  expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(sw).toHaveTextContent('Off');
  await userEvent.click(sw);
  expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(sw).toHaveTextContent('On');
  expect(screen.getByText('Clean songs only is ON — explicit songs will be skipped.')).toBeInTheDocument();
  await waitFor(async () => expect(await repo.getSetting('cleanOnly', false)).toBe(true));
  await userEvent.click(sw);
  expect(sw).toHaveAttribute('aria-checked', 'false');
  await waitFor(async () => expect(await repo.getSetting('cleanOnly', true)).toBe(false));
  (await import('../../app/cleanStore')).useClean.setState({ on: false });
});

test('every game extra starts off and can be switched on', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  for (const name of ['Celebrate winners', 'Winner fanfare', 'Prizes per round', 'Recently played', 'Tie-breaker draw', 'Info on phones', 'Easy mode', 'Fastest Ear', 'Tonight’s playlist']) {
    expect(await screen.findByRole('switch', { name })).toHaveAttribute('aria-checked', 'false');
  }
  await userEvent.click(screen.getByRole('switch', { name: 'Celebrate winners' }));
  await waitFor(async () => expect((await repo.getSetting<{ celebrate?: boolean }>('extras', {})).celebrate).toBe(true));
  const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
  useExtras.setState({ extras: NO_EXTRAS });
});

test('Bingo Wrapped is off to start; turning it on shows its four awards, all on', async () => {
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const wrapped = await screen.findByRole('switch', { name: 'Bingo Wrapped' });
  expect(wrapped).toHaveAttribute('aria-checked', 'false');
  expect(screen.queryByRole('switch', { name: 'Deep Cuts Legend' })).not.toBeInTheDocument();
  await userEvent.click(wrapped);
  for (const name of ['Fastest Ear award', 'The Overthinker', 'Deep Cuts Legend', 'Trigger-Happy']) {
    expect(await screen.findByRole('switch', { name })).toHaveAttribute('aria-checked', 'true');
  }
  await userEvent.click(screen.getByRole('switch', { name: 'Deep Cuts Legend' }));
  const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
  expect(useExtras.getState().extras.wrappedOff).toEqual(['deepCuts']);
  expect(screen.getByRole('switch', { name: 'Deep Cuts Legend' })).toHaveAttribute('aria-checked', 'false');
  useExtras.setState({ extras: NO_EXTRAS });
});

test('YouTube key saves and can be tested', async () => {
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/search') ? { items: [] } : { items: [] }), { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter><Settings /></MemoryRouter>);
  const input = await screen.findByLabelText('YouTube API key');
  expect(screen.getByRole('button', { name: 'Test key' })).toBeDisabled();
  await userEvent.type(input, ' AIzaTEST ');
  await userEvent.click(screen.getByRole('button', { name: 'Save key' }));
  await waitFor(async () => expect(await repo.getSetting('youtubeKey', '')).toBe('AIzaTEST'));
  await userEvent.click(screen.getByRole('button', { name: 'Test key' }));
  expect(await screen.findByText('Works — YouTube is ready.')).toBeInTheDocument();
  const yt = fetch.mock.calls.map((c) => String(c[0])).find((u) => u.includes('/youtube/v3/'))!;
  expect(new URL(yt).searchParams.get('key')).toBe('AIzaTEST');
  vi.unstubAllGlobals();
});
