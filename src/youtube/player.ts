/** Plays YouTube videos with YouTube's own embedded player (the official way for websites). */

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }

/** The DJ screen shows the player inside this element (YouTube requires it to be visible, at least 200×200). */
export const YT_HOST_ID = 'yt-player-host';

export interface YouTubePlayer {
  load(videoId: string, positionMs: number): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(ms: number): Promise<void>;
  setVolume(pct: number): Promise<void>;
  stop(): void;
}

let apiReady: Promise<void> | null = null;
function loadApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  apiReady ??= new Promise<void>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { apiReady = null; reject(new Error('Couldn’t load YouTube’s player — check the internet connection.')); };
    document.head.appendChild(s);
  });
  return apiReady;
}

const ERRORS: Record<number, string> = {
  2: 'That YouTube video link is broken.',
  5: 'This YouTube video can’t play in a web page.',
  100: 'This YouTube video was removed or made private.',
  101: 'The video’s owner doesn’t allow it to play on other websites.',
  150: 'The video’s owner doesn’t allow it to play on other websites.',
};

/** Rejects if the promise takes longer than ms. */
function within<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** timeoutMs is generous: an ad (up to about 30 seconds) can play before the song starts. */
export function createYouTubePlayer(timeoutMs = 60_000): YouTubePlayer {
  let player: any = null;
  let waiting: { resolve(): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> } | null = null;
  const settle = (err?: Error) => {
    if (!waiting) return;
    clearTimeout(waiting.timer);
    const w = waiting; waiting = null;
    if (err) w.reject(err); else w.resolve();
  };

  const ensure = async (): Promise<any> => {
    const host = document.getElementById(YT_HOST_ID);
    if (!host) throw new Error('The YouTube player is only on the DJ screen.');
    if (player && host.contains(player.getIframe?.())) return player;
    await loadApi();
    const target = document.createElement('div');
    host.replaceChildren(target);
    return new Promise((resolve) => {
      player = new window.YT.Player(target, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => resolve(player),
          onStateChange: (e: { data: number }) => { if (e.data === 1) settle(); },
          onError: (e: { data: number }) => settle(new Error(ERRORS[e.data] ?? 'This YouTube video couldn’t play.')),
        },
      });
    });
  };

  return {
    async load(videoId, positionMs) {
      const p = await within(ensure(), 20_000, 'YouTube’s player didn’t start — check the internet connection, or turn off an ad blocker for this site.')
        .catch((e) => { if (!window.YT?.Player) apiReady = null; throw e; });
      settle(new Error('Replaced by another song.'));
      await new Promise<void>((resolve, reject) => {
        waiting = { resolve, reject, timer: setTimeout(() => { p.stopVideo?.(); settle(new Error('YouTube took too long to start this video.')); }, timeoutMs) };
        p.loadVideoById({ videoId, startSeconds: Math.max(0, positionMs / 1000) });
      });
    },
    async pause() { player?.pauseVideo?.(); },
    async resume() { player?.playVideo?.(); },
    async seek(ms) { player?.seekTo?.(Math.max(0, ms / 1000), true); },
    async setVolume(pct) { player?.setVolume?.(Math.max(0, Math.min(100, Math.round(pct)))); },
    stop() { settle(new Error('Stopped.')); player?.stopVideo?.(); },
  };
}
