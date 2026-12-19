import { youtubeFind } from './categories';
import { YouTubeError } from './api';

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Vid = { id: string; title: string; channel?: string; dur: string };
/** A fake YouTube: `playlists` are what the search finds, each with its videos. */
function fakeYouTube(playlists: Record<string, Vid[]>, opts: { quota?: boolean } = {}) {
  const calls: URL[] = [];
  const all = new Map(Object.values(playlists).flat().map((v) => [v.id, v]));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(url);
    calls.push(u);
    if (opts.quota) return json({ error: { errors: [{ reason: 'quotaExceeded' }], message: 'quota' } }, 403);
    if (u.pathname.endsWith('/search')) return json({ items: Object.keys(playlists).map((id) => ({ id: { kind: 'youtube#playlist', playlistId: id } })) });
    if (u.pathname.endsWith('/playlistItems')) return json({ items: (playlists[u.searchParams.get('playlistId')!] ?? []).map((v) => ({ contentDetails: { videoId: v.id } })) });
    if (u.pathname.endsWith('/videos')) {
      return json({ items: u.searchParams.get('id')!.split(',').map((id) => all.get(id)!).map((v) => ({
        id: v.id, snippet: { title: v.title, channelTitle: v.channel ?? 'Someone' }, contentDetails: { duration: v.dur }, status: { embeddable: true },
      })) });
    }
    throw new Error(`unexpected ${url}`);
  }));
  return calls;
}

const songs = (prefix: string, n: number): Vid[] => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, title: `Band ${prefix}${i} - Song ${prefix}${i}`, dur: 'PT3M30S' }));

test('searches YouTube for playlists with the words and takes songs from the first one', async () => {
  const calls = fakeYouTube({ PL1: songs('a', 40), PL2: songs('b', 40) });
  const out = await youtubeFind('KEY', '80s hits', 30);
  const search = calls.find((u) => u.pathname.endsWith('/search'))!;
  expect(search.searchParams.get('type')).toBe('playlist');
  expect(search.searchParams.get('q')).toBe('80s hits');
  expect(out).toHaveLength(30);
  expect(out[0]).toMatchObject({ artist: 'Band a0', title: 'Song a0', uri: 'youtube:a0' });
  expect(calls.some((u) => u.searchParams.get('playlistId') === 'PL2')).toBe(false);
});

test('skips videos shorter than a minute or longer than ten minutes', async () => {
  fakeYouTube({ PL1: [
    { id: 'short', title: 'A - Intro', dur: 'PT45S' }, { id: 'long', title: 'B - Full Album', dur: 'PT61M' },
    { id: 'edge1', title: 'C - One Minute', dur: 'PT1M' }, { id: 'edge2', title: 'D - Ten Minutes', dur: 'PT10M' },
  ] });
  const out = await youtubeFind('KEY', 'x', 10);
  expect(out.map((s) => s.title)).toEqual(['One Minute', 'Ten Minutes']);
});

test('reads the next playlist when the first is short, and stops after three', async () => {
  const calls = fakeYouTube({ PL1: songs('a', 5), PL2: songs('b', 5), PL3: songs('c', 5), PL4: songs('d', 5) });
  const out = await youtubeFind('KEY', 'x', 30);
  expect(out).toHaveLength(15);
  const read = calls.filter((u) => u.pathname.endsWith('/playlistItems')).map((u) => u.searchParams.get('playlistId'));
  expect(read).toEqual(['PL1', 'PL2', 'PL3']);
});

test('leaves out songs already found, by artist and title, ignoring capitals', async () => {
  fakeYouTube({ PL1: [
    { id: 'v1', title: 'Toto - Africa', dur: 'PT4M' }, { id: 'v2', title: 'TOTO - africa (Official Video)', dur: 'PT4M' },
    { id: 'v3', title: 'a-ha - Take On Me', dur: 'PT4M' },
  ] });
  const seen = new Set(['a-ha|take on me']);
  const out = await youtubeFind('KEY', 'x', 10, seen);
  expect(out.map((s) => s.title)).toEqual(['Africa']);
  expect(seen.has('toto|africa')).toBe(true);
});

test('says so when YouTube finds no playlist', async () => {
  fakeYouTube({});
  await expect(youtubeFind('KEY', 'zzz', 10)).rejects.toThrow('YouTube didn’t find a playlist for that — try another category or words.');
});

test('a used-up daily allowance gives the readable quota message', async () => {
  fakeYouTube({ PL1: songs('a', 5) }, { quota: true });
  const err = await youtubeFind('KEY', 'x', 10).catch((e) => e);
  expect(err).toBeInstanceOf(YouTubeError);
  expect(err.message).toMatch(/free daily allowance is used up/);
});
