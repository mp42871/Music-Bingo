import { createYouTubePlayer, YT_HOST_ID } from './player';

type Events = { onReady(): void; onStateChange(e: { data: number }): void; onError(e: { data: number }): void };
let events: Events;
const fake = { loadVideoById: vi.fn(), pauseVideo: vi.fn(), playVideo: vi.fn(), seekTo: vi.fn(), setVolume: vi.fn(), stopVideo: vi.fn(), getIframe: vi.fn() };

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(fake).forEach((f) => f.mockReset());
  document.body.innerHTML = `<div id="${YT_HOST_ID}"></div>`;
  window.YT = { Player: vi.fn(function (this: unknown, el: HTMLElement, opts: { events: Events }) {
    events = opts.events;
    const iframe = document.createElement('iframe');
    el.replaceWith(iframe);
    fake.getIframe.mockReturnValue(iframe);
    queueMicrotask(() => events.onReady());
    return fake;
  }) };
});
afterEach(() => { vi.useRealTimers(); delete window.YT; });

test('load resolves once the video is playing; controls reach the player', async () => {
  const p = createYouTubePlayer();
  const loading = p.load('abc', 30_000);
  await vi.waitFor(() => expect(fake.loadVideoById).toHaveBeenCalledWith({ videoId: 'abc', startSeconds: 30 }));
  events.onStateChange({ data: 1 });
  await loading;
  await p.setVolume(140); await p.seek(5000); await p.pause(); await p.resume();
  expect(fake.setVolume).toHaveBeenCalledWith(100);
  expect(fake.seekTo).toHaveBeenCalledWith(5, true);
  expect(fake.pauseVideo).toHaveBeenCalled();
  expect(fake.playVideo).toHaveBeenCalled();
  // the second song reuses the same player
  const next = p.load('def', 0);
  await vi.waitFor(() => expect(fake.loadVideoById).toHaveBeenCalledTimes(2));
  events.onStateChange({ data: 1 });
  await next;
  expect(window.YT.Player).toHaveBeenCalledTimes(1);
});

test('videos that can’t be embedded reject with a friendly reason', async () => {
  const p = createYouTubePlayer();
  const loading = p.load('abc', 0);
  await vi.waitFor(() => expect(fake.loadVideoById).toHaveBeenCalled());
  events.onError({ data: 150 });
  await expect(loading).rejects.toThrow(/doesn’t allow it to play on other websites/);
});

test('a video that never starts times out and is stopped', async () => {
  const p = createYouTubePlayer(1000);
  const loading = p.load('abc', 0);
  const caught = loading.catch((e: Error) => e.message);
  await vi.waitFor(() => expect(fake.loadVideoById).toHaveBeenCalled());
  await vi.advanceTimersByTimeAsync(1001);
  expect(await caught).toMatch(/too long/);
  expect(fake.stopVideo).toHaveBeenCalled();
});

test('outside the DJ screen there is no player', async () => {
  document.body.innerHTML = '';
  await expect(createYouTubePlayer().load('abc', 0)).rejects.toThrow(/DJ screen/);
});
