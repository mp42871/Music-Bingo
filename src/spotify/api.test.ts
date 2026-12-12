import { SpotifyApi, SpotifyError, trackToSong } from './api';

const track = {
  id: 't1', uri: 'spotify:track:t1', name: 'Jolene', duration_ms: 160000,
  artists: [{ name: 'Dolly Parton' }, { name: 'X' }],
  album: { name: 'Jolene', release_date: '1973-10-15', images: [{ url: 'big', width: 640 }, { url: 'small', width: 64 }] },
};

test('trackToSong maps fields', () => {
  expect(trackToSong(track)).toEqual({
    id: 't1', uri: 'spotify:track:t1', title: 'Jolene', artist: 'Dolly Parton, X', album: 'Jolene',
    year: 1973, durationMs: 160000, artUrl: 'big', categories: [],
  });
});

test('429 then 200 resolves after Retry-After', async () => {
  vi.useFakeTimers();
  const f = vi.fn()
    .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '2' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ tracks: { items: [track], total: 1 } }), { status: 200 }));
  vi.stubGlobal('fetch', f);
  const api = new SpotifyApi(async () => 'tok');
  const p = api.searchTracks('jolene');
  await vi.advanceTimersByTimeAsync(2100);
  const res = await p;
  expect(res.songs[0].title).toBe('Jolene');
  expect(f).toHaveBeenCalledTimes(2);
  expect(String(f.mock.calls[0][0])).toContain('limit=10');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('persistent 429 throws a readable SpotifyError', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('', { status: 429, headers: { 'Retry-After': '1' } })));
  const api = new SpotifyApi(async () => 'tok');
  const p = api.searchTracks('x').catch((e) => e);
  await vi.advanceTimersByTimeAsync(10_000);
  const err = await p;
  expect(err).toBeInstanceOf(SpotifyError);
  expect(err.message).toMatch(/busy|limit/i);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('not connected throws', async () => {
  const api = new SpotifyApi(async () => null);
  await expect(api.searchTracks('x')).rejects.toThrow(/Connect Spotify/);
});

test('playlistSongs uses the items endpoint and falls back to tracks', async () => {
  const item = { track: { ...track, id: 't9', uri: 'spotify:track:t9' } };
  const f = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Not found' } }), { status: 404 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [item], next: null }), { status: 200 }));
  vi.stubGlobal('fetch', f);
  const songs = await new SpotifyApi(async () => 'tok').playlistSongs('https://open.spotify.com/playlist/37i9dQZF1DX4UtSsGT1Sbe');
  expect(songs.map((s) => s.id)).toEqual(['t9']);
  expect(String(f.mock.calls[0][0])).toContain('/playlists/37i9dQZF1DX4UtSsGT1Sbe/items');
  expect(String(f.mock.calls[1][0])).toContain('/playlists/37i9dQZF1DX4UtSsGT1Sbe/tracks');
  vi.unstubAllGlobals();
});

test('a playlist Spotify will not share gives a clear message', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ error: { message: 'Forbidden' } }), { status: 403 })));
  await expect(new SpotifyApi(async () => 'tok').playlistSongs('37i9dQZF1DX4UtSsGT1Sbe')).rejects.toThrow(/only share playlists you created or collaborate on/);
  vi.unstubAllGlobals();
});

test('playlistInfo returns the name', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'p', name: 'Road Trip', images: [] }), { status: 200 })));
  expect(await new SpotifyApi(async () => 'tok').playlistInfo('37i9dQZF1DX4UtSsGT1Sbe')).toMatchObject({ id: 'p', name: 'Road Trip' });
  vi.unstubAllGlobals();
});

describe('explaining Spotify errors', () => {
  test('a Spotify account not on the app’s user list (plain-text 403) says what to do', async () => {
    const { explainSpotifyError } = await import('./api');
    expect(explainSpotifyError(403, 'Check settings on developer.spotify.com/dashboard, the user may not be registered.')).toMatch(/User Management/);
  });
  test('Premium, devices, blocked networks and anything else Spotify says', async () => {
    const { explainSpotifyError } = await import('./api');
    expect(explainSpotifyError(403, { error: { status: 403, message: 'Player command failed: Premium required' } })).toBe('Spotify Premium is required for playback.');
    expect(explainSpotifyError(404, { error: { message: 'Device not found' } })).toMatch(/Pick a device/);
    expect(explainSpotifyError(403, '<!DOCTYPE html><html><body>Access denied by policy</body></html>')).toMatch(/network/);
    expect(explainSpotifyError(403, { error: { message: 'Insufficient client scope' } })).toBe('Spotify said: Insufficient client scope (403)');
    expect(explainSpotifyError(500, undefined)).toBe('Spotify request failed (500).');
  });
});

test('trackToSong records whether Spotify marks a song explicit', () => {
  expect(trackToSong({ ...track, explicit: true }).explicit).toBe(true);
  expect(trackToSong({ ...track, explicit: false }).explicit).toBe(false);
  expect(trackToSong(track).explicit).toBeUndefined();
});

test('explicitInfo asks for tracks in batches, and one at a time if batches are refused', async () => {
  const f = vi.fn(async (url: string) => {
    if (url.includes('/tracks?ids=')) return new Response(JSON.stringify({ error: { message: 'Forbidden' } }), { status: 403 });
    const id = url.split('/tracks/')[1];
    return new Response(JSON.stringify({ id, explicit: id === 'b' }), { status: 200 });
  });
  vi.stubGlobal('fetch', f);
  const info = await new SpotifyApi(async () => 'tok').explicitInfo(['a', 'b']);
  expect([...info]).toEqual([['a', false], ['b', true]]);
  vi.unstubAllGlobals();
});
