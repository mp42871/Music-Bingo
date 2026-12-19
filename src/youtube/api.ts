import type { Song } from '../core/types';

const API = 'https://www.googleapis.com/youtube/v3';

/** The playlist id in a YouTube or YouTube Music link (or the bare id). */
export function parseYouTubePlaylist(input: string): string | null {
  const s = input.trim();
  const m = s.match(/[?&]list=([A-Za-z0-9_-]{10,64})/);
  if (m) return m[1].replace(/^VL/, '');
  return /^(PL|OL|RD|UU|FL|LL)[A-Za-z0-9_-]{8,62}$/.test(s) ? s : null;
}

const NOISE = /\s*[([][^)\]]*\b(?:official|video|audio|lyrics?|visuali[sz]er|hd|hq|4k|remaster(?:ed)?|mv|oficial)\b[^)\]]*[)\]]/gi;

/** Song title and artist from a YouTube video's title and channel ("Artist - Title", "Artist - Topic" channels, VEVO). */
export function songFromVideo(v: { id: string; title: string; channel: string; durationMs?: number; thumb?: string }): Song {
  let title = v.title.replace(NOISE, '').replace(/\s{2,}/g, ' ').trim();
  let artist = v.channel.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\s*Official$/i, '').trim();
  const topic = /-\s*Topic$/i.test(v.channel);
  const dash = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (!topic && dash) { artist = dash[1].trim(); title = dash[2].trim(); }
  title = title.replace(/^["“](.+)["”]$/, '$1');
  return {
    id: `yt:${v.id}`, uri: `youtube:${v.id}`, title, artist, album: '', durationMs: v.durationMs ?? 0,
    categories: [], ...(v.thumb ? { artUrl: v.thumb } : {}),
  };
}

/** "PT3M45S" → 225000 */
export function isoDurationMs(iso: string): number {
  const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return (((d * 24 + h) * 60 + min) * 60 + s) * 1000;
}

export class YouTubeError extends Error {}

export async function get<T>(key: string, path: string, params: Record<string, string>): Promise<T> {
  const q = new URLSearchParams({ ...params, key });
  const res = await fetch(`${API}/${path}?${q}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason ?? '';
    throw new YouTubeError(
      reason === 'quotaExceeded' ? 'YouTube’s free daily allowance is used up — it resets at midnight Pacific time. Importing a playlist by link uses much less than searching.'
        : reason === 'keyInvalid' || res.status === 400 && /key/i.test(body?.error?.message ?? '') ? 'That YouTube API key isn’t valid — check it in Settings → YouTube.'
          : reason === 'playlistNotFound' ? 'That playlist wasn’t found — it may be private. Make it public or unlisted and try again.'
            : body?.error?.message ?? `YouTube request failed (${res.status}).`,
    );
  }
  return body as T;
}

type VideoItem = { id: string; snippet?: { title?: string; channelTitle?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string }; status?: { embeddable?: boolean } };

/** Full details (title, channel, length, whether it can be embedded) for up to 50 videos per request (1 unit each). */
export async function videos(key: string, ids: string[]): Promise<Song[]> {
  const out: Song[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await get<{ items?: VideoItem[] }>(key, 'videos', { part: 'snippet,contentDetails,status', id: ids.slice(i, i + 50).join(','), maxResults: '50' });
    for (const v of r.items ?? []) {
      if (v.status?.embeddable === false) continue; // can't play on other websites
      out.push(songFromVideo({
        id: v.id, title: v.snippet?.title ?? '', channel: v.snippet?.channelTitle ?? '',
        durationMs: isoDurationMs(v.contentDetails?.duration ?? ''), thumb: v.snippet?.thumbnails?.medium?.url ?? v.snippet?.thumbnails?.default?.url,
      }));
    }
  }
  return out;
}

/** The video ids in a playlist, 50 per page, reading at most `pages` pages (1 unit each). */
export async function playlistVideoIds(key: string, id: string, pages: number): Promise<string[]> {
  const ids: string[] = [];
  let page = '';
  for (let n = 0; n < pages; n++) {
    const r = await get<{ items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string }>(key, 'playlistItems', {
      part: 'contentDetails', playlistId: id, maxResults: '50', ...(page ? { pageToken: page } : {}),
    });
    for (const it of r.items ?? []) if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
    if (!r.nextPageToken) break;
    page = r.nextPageToken;
  }
  return ids;
}

/** A YouTube / YouTube Music playlist's songs and name. Cheap: about 2 units per 50 songs. */
export async function youtubePlaylist(key: string, link: string): Promise<{ name: string; songs: Song[]; skipped: number }> {
  const id = parseYouTubePlaylist(link);
  if (!id) throw new YouTubeError('That doesn’t look like a YouTube or YouTube Music playlist link (it should contain “list=”).');
  const meta = await get<{ items?: { snippet?: { title?: string } }[] }>(key, 'playlists', { part: 'snippet', id });
  const name = meta.items?.[0]?.snippet?.title ?? 'YouTube playlist';
  const ids = await playlistVideoIds(key, id, 20);
  const songs = await videos(key, [...new Set(ids)]);
  return { name, songs, skipped: new Set(ids).size - songs.length };
}

/** Search YouTube for music videos. Each search uses about 1% of the free daily allowance. */
export async function searchYouTube(key: string, q: string): Promise<Song[]> {
  const r = await get<{ items?: { id?: { videoId?: string } }[] }>(key, 'search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '15', q, videoEmbeddable: 'true' });
  return videos(key, (r.items ?? []).map((x) => x.id?.videoId).filter((x): x is string => !!x));
}
