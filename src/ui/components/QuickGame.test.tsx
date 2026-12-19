import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QuickGame } from './QuickGame';
import { useSpotify } from '../../app/spotifyStore';
import { db } from '../../db/db';
import { song } from '../../test/fixtures';

function Where() { const l = useLocation(); return <p>at {l.pathname}{l.search}</p>; }

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('pick a category, start, and land in the console with cards ready', async () => {
  let i = 0;
  useSpotify.setState({ connected: true, api: { searchTracks: vi.fn(async () => ({ total: 500, songs: Array.from({ length: 10 }, () => song(i++, { title: `Hit ${i}`, artist: `Band ${i}` })) })) } as never });
  render(<MemoryRouter initialEntries={['/']}><Routes>
    <Route path="/" element={<QuickGame onClose={() => {}} />} />
    <Route path="/console/:id" element={<Where />} />
  </Routes></MemoryRouter>);
  await userEvent.click(screen.getByRole('button', { name: '80s' }));
  await userEvent.click(screen.getByRole('button', { name: /Start the game/ }));
  expect(await screen.findByText(/at \/console\/.+\?new=1/, {}, { timeout: 5000 })).toBeInTheDocument();
});

test('an artist can be typed instead', async () => {
  const searchTracks = vi.fn(async () => ({ total: 500, songs: Array.from({ length: 10 }, (_, k) => song(Math.random() * 1e9 | 0, { title: `T${k}${Math.random()}` })) }));
  useSpotify.setState({ connected: true, api: { searchTracks } as never });
  render(<MemoryRouter><Routes><Route path="/" element={<QuickGame onClose={() => {}} />} /><Route path="/console/:id" element={<Where />} /></Routes></MemoryRouter>);
  await userEvent.click(screen.getByRole('tab', { name: 'An artist' }));
  await userEvent.type(screen.getByLabelText('Artist'), 'Prince');
  await userEvent.click(screen.getByRole('button', { name: /Start the game/ }));
  await waitFor(() => expect(searchTracks).toHaveBeenCalledWith('artist:"Prince"', 0, 10));
});

describe('without Spotify', () => {
  afterEach(async () => {
    const { useNet } = await import('../../app/online');
    useNet.setState({ online: true });
  });

  test('with no Spotify and no YouTube key, only Play it yourself is offered and a game builds offline from the built-in list', async () => {
    const { useNet } = await import('../../app/online');
    const { useYouTubeKey } = await import('../../app/youtubeKey');
    const { useMusicFrom } = await import('../../app/musicFrom');
    useNet.setState({ online: false });
    useYouTubeKey.setState({ key: '' });
    useMusicFrom.setState({ saved: 'spotify' });
    const searchTracks = vi.fn();
    useSpotify.setState({ connected: false, api: { searchTracks } as never });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<MemoryRouter><Routes><Route path="/" element={<QuickGame onClose={() => {}} />} /><Route path="/console/:id" element={<Where />} /></Routes></MemoryRouter>);
    const from = screen.getByRole('group', { name: 'Music from' });
    expect([...from.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Play it yourself']);
    expect(screen.getByRole('button', { name: 'Play it yourself' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: '80s' }));
    await userEvent.click(screen.getByRole('button', { name: /Start the game/ }));
    const at = await screen.findByText(/at \/console\/.+\?new=1/, {}, { timeout: 5000 });
    const id = at.textContent!.match(/console\/([^?]+)/)![1];
    const game = await db.games.get(id);
    expect(game!.pool.songs.length).toBe(50);
    expect(game!.pool.songs.every((s) => s.id.startsWith('manual:'))).toBe(true);
    expect(searchTracks).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test('Play it yourself: artist and keyword requests ask for a category instead', async () => {
    const { useYouTubeKey } = await import('../../app/youtubeKey');
    useYouTubeKey.setState({ key: '' });
    useSpotify.setState({ connected: false });
    render(<MemoryRouter><QuickGame onClose={() => {}} /></MemoryRouter>);
    await userEvent.click(screen.getByRole('tab', { name: 'An artist' }));
    expect(screen.getByText('Artist and keyword requests need Spotify or YouTube — pick a category instead.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Artist')).toBeNull();
    expect(screen.getByRole('button', { name: /Start the game/ })).toBeDisabled();
  });

  test('with Spotify connected, picking Play it yourself never asks Spotify and is remembered', async () => {
    const { useMusicFrom } = await import('../../app/musicFrom');
    useMusicFrom.setState({ saved: '' });
    const searchTracks = vi.fn();
    useSpotify.setState({ connected: true, api: { searchTracks } as never });
    render(<MemoryRouter><Routes><Route path="/" element={<QuickGame onClose={() => {}} />} /><Route path="/console/:id" element={<Where />} /></Routes></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Spotify' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Play it yourself' }));
    expect(useMusicFrom.getState().saved).toBe('yourself');
    await userEvent.click(screen.getByRole('button', { name: '90s' }));
    await userEvent.click(screen.getByRole('button', { name: /Start the game/ }));
    expect(await screen.findByText(/at \/console\//, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(searchTracks).not.toHaveBeenCalled();
  });
});
