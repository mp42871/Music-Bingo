import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PoolEditor from './PoolEditor';
import Pools from './Pools';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { useSpotify } from '../../app/spotifyStore';
import { useYouTubeKey } from '../../app/youtubeKey';
import type { Pool } from '../../core/types';

const pool = (): Pool => ({ id: 'p1', name: 'Party', songs: [], categories: [], createdAt: 1, updatedAt: 1 });

async function renderEditor(p: Pool = pool()) {
  await repo.savePool(p);
  render(
    <MemoryRouter initialEntries={[`/pools/${p.id}`]}>
      <Routes><Route path="/pools/:id" element={<PoolEditor />} /><Route path="/pools" element={<Pools />} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByDisplayValue(p.name);
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function stubYouTube() {
  const fetch = vi.fn(async (url: string) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/playlists')) return json({ items: [{ snippet: { title: 'Wedding Bangers' } }] });
    if (u.pathname.endsWith('/playlistItems')) return json({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] });
    if (u.pathname.endsWith('/search')) return json({ items: [{ id: { videoId: 'a' } }] });
    return json({ items: [
      { id: 'a', snippet: { title: 'Toto - Africa (Official HD Video)', channelTitle: 'TotoVEVO' }, contentDetails: { duration: 'PT4M55S' }, status: { embeddable: true } },
      ...(u.searchParams.get('id')?.includes('b') ? [{ id: 'b', snippet: { title: 'Blocked', channelTitle: 'X' }, contentDetails: { duration: 'PT3M' }, status: { embeddable: false } }] : []),
    ] });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  useSpotify.setState({ connected: false });
  useYouTubeKey.setState({ key: '' });
});
afterEach(() => vi.unstubAllGlobals());

test('a pasted list can be added without Spotify — songs you play yourself', async () => {
  await renderEditor();
  await userEvent.click(screen.getByRole('button', { name: 'Import' }));
  await userEvent.click(screen.getByRole('tab', { name: 'Paste a list' }));
  await userEvent.type(screen.getByLabelText('Song list'), 'Toto - Africa{enter}a-ha - Take On Me');
  await userEvent.click(screen.getByRole('button', { name: 'Add without looking them up' }));
  expect(screen.getByText(/2 songs from your list \(you’ll play them yourself\)/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add 2 songs' }));
  await waitFor(async () => {
    const songs = (await repo.getPool('p1'))!.songs;
    expect(songs.map((s) => [s.artist, s.title])).toEqual([['Toto', 'Africa'], ['a-ha', 'Take On Me']]);
    expect(songs.every((s) => s.uri.startsWith('manual:') && s.durationMs === 0)).toBe(true);
  });
  // nothing to preview for a song you play yourself
  expect(screen.queryByRole('button', { name: 'Preview Africa' })).not.toBeInTheDocument();
});

test('a song can be typed in by hand from Find songs', async () => {
  await renderEditor();
  await userEvent.type(screen.getByLabelText('Title of song to add'), 'September');
  await userEvent.type(screen.getByLabelText('Artist of song to add'), 'Earth, Wind & Fire');
  await userEvent.click(screen.getByRole('button', { name: 'Add song' }));
  await waitFor(async () => expect((await repo.getPool('p1'))!.songs.map((s) => `${s.artist} / ${s.title}`)).toEqual(['Earth, Wind & Fire / September']));
  expect(screen.getByLabelText('Title of song to add')).toHaveValue('');
});

test('YouTube playlist import needs a key, then loads the playlist and skips blocked videos', async () => {
  const fetch = stubYouTube();
  await renderEditor();
  await userEvent.click(screen.getByRole('button', { name: 'Import' }));
  await userEvent.click(screen.getByRole('tab', { name: 'YouTube / YouTube Music playlist' }));
  expect(screen.getByText(/Add a free YouTube API key in Settings/)).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  useYouTubeKey.setState({ key: 'KEY' });
  await userEvent.type(await screen.findByLabelText('YouTube playlist link'), 'https://music.youtube.com/playlist?list=PLabcdef1234567890');
  await userEvent.click(screen.getByRole('button', { name: 'Load' }));
  expect(await screen.findByText(/1 song from “Wedding Bangers” on YouTube \(1 video skipped/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Add 1 song' }));
  await waitFor(async () => expect((await repo.getPool('p1'))!.songs.map((s) => [s.uri, s.artist, s.title])).toEqual([['youtube:a', 'Toto', 'Africa']]));
  // previews open the video on YouTube
  const link = await screen.findByRole('link', { name: 'Preview Africa on YouTube' });
  expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=a');
  expect(link).toHaveAttribute('target', '_blank');
});

test('YouTube search shows only once a key is saved, and adds results', async () => {
  stubYouTube();
  await renderEditor();
  expect(screen.queryByLabelText('Search YouTube')).not.toBeInTheDocument();
  useYouTubeKey.setState({ key: 'KEY' });
  await userEvent.type(await screen.findByLabelText('Search YouTube'), 'africa{enter}');
  const results = await screen.findByRole('list', { name: 'YouTube results' });
  await userEvent.click(within(results).getByRole('button', { name: 'Add Africa' }));
  await waitFor(async () => expect((await repo.getPool('p1'))!.songs.map((s) => s.uri)).toEqual(['youtube:a']));
});

test('Playlists page makes a new playlist from a YouTube link', async () => {
  stubYouTube();
  useYouTubeKey.setState({ key: 'KEY' });
  render(
    <MemoryRouter initialEntries={['/pools']}>
      <Routes><Route path="/pools" element={<Pools />} /><Route path="/pools/:id" element={<PoolEditor />} /></Routes>
    </MemoryRouter>,
  );
  await userEvent.click(await screen.findByRole('button', { name: 'Import from YouTube' }));
  const dialog = screen.getByRole('dialog', { name: 'Import from YouTube' });
  await userEvent.type(within(dialog).getByLabelText('YouTube playlist link'), 'https://www.youtube.com/playlist?list=PLabcdef1234567890');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
  expect(await screen.findByDisplayValue('Wedding Bangers')).toBeInTheDocument();
  const [p] = await repo.listPools();
  expect(p.songs.map((s) => s.uri)).toEqual(['youtube:a']);
  expect(p.sources).toBeUndefined(); // "refresh from Spotify" must not try a YouTube playlist
});
