import 'fake-indexeddb/auto';
import { PRESETS } from '../core/presets';
import type { Song } from '../core/types';
import { findCategorySongs, findRequestSongs, ARTIST_NEEDS } from './findSongs';
import { youtubeFind } from '../youtube/categories';

vi.mock('../youtube/categories', () => ({ youtubeFind: vi.fn() }));
const yt = vi.mocked(youtubeFind);

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const song = (n: number, extra: Partial<Song> = {}): Song => ({ id: `sp${n}`, uri: `spotify:track:${n}`, title: `Song ${n}`, artist: `Artist ${n}`, album: '', durationMs: 200000, categories: [], ...extra });

function fakeSpotify() {
  let n = 0;
  return { searchTracks: vi.fn(async (_q: string, _o: number, _n: number) => ({ songs: Array.from({ length: 10 }, () => song(++n)), total: 500 })) };
}

beforeEach(() => yt.mockReset());

test('Play it yourself takes songs from the built-in list and never calls Spotify or YouTube', async () => {
  const spotify = fakeSpotify();
  const out = await findCategorySongs('yourself', preset('80s'), 30, new Set(), { spotify, youtubeKey: 'KEY', clean: false });
  expect(out).toHaveLength(30);
  expect(out.every((s) => s.id.startsWith('manual:') && s.year! >= 1980 && s.year! <= 1989)).toBe(true);
  expect(spotify.searchTracks).not.toHaveBeenCalled();
  expect(yt).not.toHaveBeenCalled();
});

test('Play it yourself with Clean songs only leaves explicit songs out and skips songs already picked', async () => {
  const seen = new Set<string>();
  const first = await findCategorySongs('yourself', preset('hiphop'), 20, seen, { spotify: fakeSpotify(), youtubeKey: '', clean: true });
  expect(first.some((s) => s.explicit)).toBe(false);
  const second = await findCategorySongs('yourself', preset('90shiphop'), 100, seen, { spotify: fakeSpotify(), youtubeKey: '', clean: true });
  const firstIds = new Set(first.map((s) => s.id));
  expect(second.some((s) => firstIds.has(s.id))).toBe(false);
});

test('Spotify works as before: hand-picked lists are looked up, other categories searched', async () => {
  const spotify = fakeSpotify();
  const searched = await findCategorySongs('spotify', preset('80s'), 15, new Set(), { spotify, youtubeKey: '', clean: false });
  expect(searched).toHaveLength(15);
  expect(spotify.searchTracks.mock.calls.some(([q]) => /year:1980-1989/.test(String(q)))).toBe(true);
  const picked = PRESETS.find((p) => p.songs)!;
  spotify.searchTracks.mockClear();
  await findCategorySongs('spotify', picked, 3, new Set(), { spotify, youtubeKey: '', clean: false });
  expect(spotify.searchTracks.mock.calls[0][0]).toMatch(/track:/);
});

test('YouTube searches with the category words, an artist’s greatest hits, or the typed words', async () => {
  yt.mockResolvedValue([song(1, { id: 'yt:a', uri: 'youtube:a' })]);
  const deps = { spotify: fakeSpotify(), youtubeKey: 'KEY', clean: false };
  await findCategorySongs('youtube', preset('80s'), 30, new Set(), deps);
  expect(yt).toHaveBeenLastCalledWith('KEY', '80s hits', 30, expect.any(Set));
  await findRequestSongs('youtube', { kind: 'artist', name: ' Queen ' }, 40, deps);
  expect(yt).toHaveBeenLastCalledWith('KEY', 'Queen greatest hits', 40, expect.any(Set));
  await findRequestSongs('youtube', { kind: 'text', text: 'road trip singalongs' }, 40, deps);
  expect(yt).toHaveBeenLastCalledWith('KEY', 'road trip singalongs', 40, expect.any(Set));
  expect(deps.spotify.searchTracks).not.toHaveBeenCalled();
});

test('artist and keyword requests with Play it yourself ask for a category instead', async () => {
  const spotify = fakeSpotify();
  await expect(findRequestSongs('yourself', { kind: 'artist', name: 'Queen' }, 30, { spotify, youtubeKey: '', clean: false })).rejects.toThrow(ARTIST_NEEDS);
  expect(ARTIST_NEEDS).toBe('Artist and keyword requests need Spotify or YouTube — pick a category instead.');
  expect(spotify.searchTracks).not.toHaveBeenCalled();
});

test('Spotify requests search the artist or the words', async () => {
  const spotify = fakeSpotify();
  await findRequestSongs('spotify', { kind: 'artist', name: 'Queen' }, 10, { spotify, youtubeKey: '', clean: false });
  expect(spotify.searchTracks.mock.calls[0][0]).toBe('artist:"Queen"');
});
