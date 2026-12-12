import { isoDurationMs, parseYouTubePlaylist, searchYouTube, songFromVideo, youtubePlaylist } from './api';

afterEach(() => vi.unstubAllGlobals());

test('parseYouTubePlaylist reads YouTube and YouTube Music links', () => {
  expect(parseYouTubePlaylist('https://music.youtube.com/playlist?list=PLabcdef1234567890')).toBe('PLabcdef1234567890');
  expect(parseYouTubePlaylist('https://www.youtube.com/watch?v=abc&list=OLAK5uy_kXyz12345&index=2')).toBe('OLAK5uy_kXyz12345');
  expect(parseYouTubePlaylist('https://music.youtube.com/browse/VLPLabcdef1234567890?list=VLPLabcdef1234567890')).toBe('PLabcdef1234567890');
  expect(parseYouTubePlaylist('PLabcdef1234567890')).toBe('PLabcdef1234567890');
  expect(parseYouTubePlaylist('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  expect(parseYouTubePlaylist('hello')).toBeNull();
});

test('songFromVideo splits "Artist - Title" and strips video noise', () => {
  const s = songFromVideo({ id: 'v1', title: 'Queen - Bohemian Rhapsody (Official Video Remastered)', channel: 'Queen Official', durationMs: 355000, thumb: 'https://i.ytimg.com/x.jpg' });
  expect(s).toMatchObject({ id: 'yt:v1', uri: 'youtube:v1', artist: 'Queen', durationMs: 355000, artUrl: 'https://i.ytimg.com/x.jpg' });
  expect(s.title).toMatch(/^Bohemian Rhapsody/);
  expect(songFromVideo({ id: 'v2', title: 'Take On Me (Official Video) [4K]', channel: 'a-ha' })).toMatchObject({ title: 'Take On Me', artist: 'a-ha' });
});

test('songFromVideo uses the artist from "- Topic" channels (YouTube Music) and VEVO channels', () => {
  expect(songFromVideo({ id: 'v', title: 'Dancing Queen', channel: 'ABBA - Topic' })).toMatchObject({ title: 'Dancing Queen', artist: 'ABBA' });
  // Topic channels keep a dash inside the real title
  expect(songFromVideo({ id: 'v', title: 'Hey Ya! - Radio Mix', channel: 'OutKast - Topic' })).toMatchObject({ title: 'Hey Ya! - Radio Mix', artist: 'OutKast' });
  expect(songFromVideo({ id: 'v', title: 'Rolling in the Deep', channel: 'AdeleVEVO' })).toMatchObject({ artist: 'Adele' });
});

test('isoDurationMs', () => {
  expect(isoDurationMs('PT3M45S')).toBe(225000);
  expect(isoDurationMs('PT1H2M3S')).toBe(3723000);
  expect(isoDurationMs('PT59S')).toBe(59000);
  expect(isoDurationMs('P0D')).toBe(0);
  expect(isoDurationMs('nonsense')).toBe(0);
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('youtubePlaylist pages through the playlist, skips videos that can’t be embedded, and never sends the key anywhere else', async () => {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    calls.push(url);
    const u = new URL(url);
    expect(u.origin).toBe('https://www.googleapis.com');
    expect(u.searchParams.get('key')).toBe('KEY');
    if (u.pathname.endsWith('/playlists')) return json({ items: [{ snippet: { title: 'Party Mix' } }] });
    if (u.pathname.endsWith('/playlistItems')) {
      return u.searchParams.get('pageToken')
        ? json({ items: [{ contentDetails: { videoId: 'c' } }] })
        : json({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }, { contentDetails: { videoId: 'a' } }], nextPageToken: 'P2' });
    }
    if (u.pathname.endsWith('/videos')) {
      expect(u.searchParams.get('id')).toBe('a,b,c');
      return json({ items: [
        { id: 'a', snippet: { title: 'Toto - Africa', channelTitle: 'TotoVEVO' }, contentDetails: { duration: 'PT4M55S' }, status: { embeddable: true } },
        { id: 'b', snippet: { title: 'Blocked', channelTitle: 'X' }, contentDetails: { duration: 'PT3M' }, status: { embeddable: false } },
        { id: 'c', snippet: { title: 'Africa', channelTitle: 'Weezer - Topic' }, contentDetails: { duration: 'PT4M' }, status: { embeddable: true } },
      ] });
    }
    throw new Error(`unexpected ${url}`);
  }));
  const r = await youtubePlaylist('KEY', 'https://music.youtube.com/playlist?list=PLabcdef1234567890');
  expect(r.name).toBe('Party Mix');
  expect(r.skipped).toBe(1);
  expect(r.songs.map((s) => [s.uri, s.artist, s.title, s.durationMs])).toEqual([
    ['youtube:a', 'Toto', 'Africa', 295000],
    ['youtube:c', 'Weezer', 'Africa', 240000],
  ]);
  expect(calls.filter((c) => c.includes('playlistItems'))).toHaveLength(2);
});

test('youtubePlaylist explains bad links, used-up quota and private playlists', async () => {
  await expect(youtubePlaylist('KEY', 'https://www.youtube.com/watch?v=abc')).rejects.toThrow(/list=/);
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: { message: 'quota', errors: [{ reason: 'quotaExceeded' }] } }, 403)));
  await expect(youtubePlaylist('KEY', 'PLabcdef1234567890')).rejects.toThrow(/daily allowance/);
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: { message: 'nf', errors: [{ reason: 'playlistNotFound' }] } }, 404)));
  await expect(youtubePlaylist('KEY', 'PLabcdef1234567890')).rejects.toThrow(/private/);
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: { message: 'API key not valid. Please pass a valid API key.', errors: [{ reason: 'badRequest' }] } }, 400)));
  await expect(youtubePlaylist('BAD', 'PLabcdef1234567890')).rejects.toThrow(/key isn’t valid/);
});

test('searchYouTube looks up embeddable music videos', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/search')) {
      expect(u.searchParams.get('videoEmbeddable')).toBe('true');
      expect(u.searchParams.get('q')).toBe('africa toto');
      return json({ items: [{ id: { videoId: 'a' } }] });
    }
    return json({ items: [{ id: 'a', snippet: { title: 'Toto - Africa (Official HD Video)', channelTitle: 'TotoVEVO' }, contentDetails: { duration: 'PT4M55S' }, status: { embeddable: true } }] });
  }));
  expect((await searchYouTube('KEY', 'africa toto')).map((s) => `${s.artist} / ${s.title}`)).toEqual(['Toto / Africa']);
});

test('songFromVideo keeps meaningful brackets like (feat. …) and (Live)', () => {
  expect(songFromVideo({ id: 'v', title: 'Mark Ronson - Uptown Funk (feat. Bruno Mars) (Official Video)', channel: 'Mark Ronson' }).title).toBe('Uptown Funk (feat. Bruno Mars)');
  expect(songFromVideo({ id: 'v', title: 'Nirvana - Lithium (Live at Reading 1992) [HD]', channel: 'NirvanaVEVO' }).title).toBe('Lithium (Live at Reading 1992)');
  expect(songFromVideo({ id: 'v', title: 'PSY - GANGNAM STYLE(강남스타일) M/V', channel: 'officialpsy' }).artist).toBe('PSY');
});
