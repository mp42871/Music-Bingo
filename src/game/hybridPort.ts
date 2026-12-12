import { pickSource, type Source } from '../core/offline';
import type { ClipSettings, Song } from '../core/types';
import type { PlaybackPort } from './controller';
import type { YouTubePlayer } from '../youtube/player';
import { youtubeId } from '../core/offline';

export interface FilePlayer {
  /** Starts the file at positionMs, moved earlier if needed so clipMs of music remains. */
  load(blob: Blob, positionMs: number, clipMs: number): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(ms: number): Promise<void>;
  setVolume(pct: number): Promise<void>;
  stop(): void;
  /** Levelling gain for the file about to play (dB). */
  setTrimDb?(db: number): void;
  /** Called inside the host's click so the browser lets audio start. */
  prime?(): void;
}

export interface HybridDeps {
  spotify: PlaybackPort;
  file: FilePlayer;
  /** YouTube's embedded player (only on the DJ screen). */
  youtube?: YouTubePlayer;
  getSong(uri: string): Song | undefined;
  getBlob(fileId: string): Promise<Blob | undefined>;
  getFileGain?(fileId: string): Promise<number>;
  policy(): ClipSettings['source'];
  clipMs(): number;
  online(): boolean;
  spotifyReady(): boolean;
  onSource(s: Source): void;
  onNotice(msg: string): void;
  onNetworkFailure(): void;
}

const isNetworkError = (e: unknown) =>
  e instanceof TypeError || /failed to fetch|network|load failed|offline/i.test(e instanceof Error ? e.message : String(e));

/** Plays each song from the best source it has right now: Spotify, a music file, or "manual" (host plays it). */
export function createHybridPort(d: HybridDeps): PlaybackPort & { current(): Source | null } {
  let active: Source | null = null;
  let volume: number | null = null;
  const name = (s: Song) => s.displayTitle ?? s.title;

  const use = (s: Source) => {
    if (active === 'file' && s !== 'file') d.file.stop();
    if (active === 'spotify' && s !== 'spotify') d.spotify.pause().catch(() => {});
    if (active === 'youtube' && s !== 'youtube') d.youtube?.stop();
    active = s;
    d.onSource(s);
  };

  const playFile = async (song: Song, pos: number): Promise<void | 'manual'> => {
    const blob = song.fileId ? await d.getBlob(song.fileId) : undefined;
    if (!blob) {
      d.onNotice(`The music file for "${name(song)}" isn't on this computer — play it yourself (Spotify or any music app).`);
      use('manual');
      return 'manual';
    }
    try {
      if (active === 'spotify') d.spotify.pause().catch(() => {});
      if (volume !== null) await d.file.setVolume(volume);
      d.file.setTrimDb?.(song.fileId && d.getFileGain ? await d.getFileGain(song.fileId).catch(() => 0) : 0);
      await d.file.load(blob, pos, d.clipMs());
      use('file');
    } catch {
      d.onNotice(`Couldn't play the music file for "${name(song)}" — play it yourself (Spotify or any music app).`);
      use('manual');
      return 'manual';
    }
  };

  return {
    current: () => active,
    prime() { d.spotify.prime?.(); d.file.prime?.(); },
    async play(uri, pos) {
      const song = d.getSong(uri);
      if (!song) throw new Error('Unknown song');
      const src = pickSource(song, d.policy(), { online: d.online(), spotifyReady: d.spotifyReady() });
      if (src === 'manual') { use('manual'); return 'manual'; }
      if (src === 'file') return playFile(song, pos);
      if (src === 'youtube') {
        const vid = youtubeId(song);
        if (!d.youtube || !vid) { d.onNotice(`Play "${name(song)}" on YouTube yourself — the YouTube player is on the DJ screen.`); use('manual'); return 'manual'; }
        try {
          if (active === 'file') d.file.stop();
          if (active === 'spotify') d.spotify.pause().catch(() => {});
          use('youtube'); // shows the player first: YouTube requires it to be visible while it plays
          if (volume !== null) await d.youtube.setVolume(volume);
          await d.youtube.load(vid, pos);
          return;
        } catch (e) {
          if (isNetworkError(e)) d.onNetworkFailure();
          if (song.fileId) return playFile(song, pos);
          d.onNotice(`${e instanceof Error ? e.message : String(e)} — play "${name(song)}" another way, then press Played.`);
          use('manual');
          return 'manual';
        }
      }
      try {
        if (active === 'file') d.file.stop();
        await d.spotify.play(uri, pos);
        use('spotify');
      } catch (e) {
        const net = isNetworkError(e);
        if (net) d.onNetworkFailure();
        if (song.fileId && d.policy() !== 'manual') return playFile(song, pos);
        if (net) { use('manual'); return 'manual'; }
        throw e;
      }
    },
    pause: async () => { if (active === 'spotify') await d.spotify.pause(); else if (active === 'file') await d.file.pause(); else if (active === 'youtube') await d.youtube?.pause(); },
    resume: async () => { if (active === 'spotify') await d.spotify.resume(); else if (active === 'file') await d.file.resume(); else if (active === 'youtube') await d.youtube?.resume(); },
    seek: async (ms) => { if (active === 'spotify') await d.spotify.seek(ms); else if (active === 'file') await d.file.seek(ms); else if (active === 'youtube') await d.youtube?.seek(ms); },
    setVolume: async (v) => { volume = v; if (active === 'spotify') await d.spotify.setVolume(v); else if (active === 'file') await d.file.setVolume(v); else if (active === 'youtube') await d.youtube?.setVolume(v); },
  };
}
