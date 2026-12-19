import { act, cleanup, render, screen } from '@testing-library/react';
import Audience from './Audience';
import type { AudienceMessage } from '../../game/broadcast';

const msg = (over: Partial<AudienceMessage>): AudienceMessage => ({
  type: 'state', title: 'Party', callNumber: 3, total: 40, phase: 'playing', gapRemainingMs: 0, clipElapsedMs: 12000, clipMs: 30000,
  pattern: 'Single line', round: 1, revealed: null, showQr: false, winners: 0, ...over,
});

test('players see how much of the song is left', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({})); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-countdown')).toHaveTextContent('0:18');
  ch.close();
});

test('the countdown keeps moving between console updates (console tab in the background)', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ clipElapsedMs: 10000 })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-countdown')).toHaveTextContent('0:20');
  await act(async () => { await new Promise((r) => setTimeout(r, 1300)); });
  expect(screen.getByTestId('audience-countdown')).toHaveTextContent(/0:1[89]/);
  ch.close();
});

test('the players’ screen shows the artist/title the host chose, and hints', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ shown: { artist: 'ABBA' }, hints: ['Released in 1976', 'Title: D______ Q____  (2 words)'] })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-shown')).toHaveTextContent('ABBA');
  expect(screen.getByTestId('audience-hints')).toHaveTextContent('Released in 1976');
  expect(screen.getByTestId('audience-hints')).toHaveTextContent('D______ Q____');
  ch.close();
});

test('the players’ screen shows Game over when the host ends the game', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ ended: true, phase: 'done', callNumber: 31, totalWinners: 3 })); await new Promise((r) => setTimeout(r, 30)); });
  const over = await screen.findByTestId('audience-game-over');
  expect(over).toHaveTextContent('Game over!');
  expect(over).toHaveTextContent('31 songs played · 3 winners');
  expect(screen.queryByTestId('audience-countdown')).toBeNull();
  ch.close();
});

test('the players’ screen scales to fit the window instead of scrolling', async () => {
  Object.defineProperty(window, 'innerWidth', { value: 640, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 360, configurable: true });
  render(<Audience />);
  const box = screen.getByTestId('audience-fit');
  Object.defineProperty(box, 'offsetHeight', { value: 900, configurable: true });
  await act(async () => { window.dispatchEvent(new Event('resize')); });
  expect(box.style.transform).toMatch(/scale\(0\.38\d*\)/); // 360 × 0.96 / 900: limited by the height
  expect(document.querySelector('main')!.className).toMatch(/overflow-hidden/);
});

test('players’ screen extras: celebration, tie-breaker, prize, recently played, tonight’s playlist', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ prize: '$25 gift card', recent: ['Jolene — Dolly Parton'], celebrate: { card: 12, name: 'Sam', prize: '$25 gift card', at: Date.now() } })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-prize')).toHaveTextContent('$25 gift card');
  expect(screen.getByTestId('audience-recent')).toHaveTextContent('Jolene — Dolly Parton');
  expect(screen.getByTestId('audience-celebration')).toHaveTextContent('Card #0012 — Sam');
  await act(async () => { ch.postMessage(msg({ tieBreak: { cards: [3, 9], winner: 9, at: Date.now() } })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-tiebreak')).toHaveTextContent('Tie-breaker draw');
  await act(async () => { ch.postMessage(msg({ ended: true, phase: 'done', takeHome: 'https://open.spotify.com/playlist/abc' })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-take-home')).toHaveTextContent('Take the music home');
  ch.close();
});

test('the Fastest Ear banner shows the quickest player for 6 seconds', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ ear: { name: 'Jordan', ms: 1600, at: Date.now() } })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByTestId('audience-ear')).toHaveTextContent('⚡ Jordan spotted it in 1.6s!');
  // An old result (a reload, or the next message long after) doesn't show again.
  await act(async () => { ch.postMessage(msg({ ear: { name: 'Sam', ms: 2000, at: Date.now() - 6500 } })); await new Promise((r) => setTimeout(r, 30)); });
  expect(screen.queryByTestId('audience-ear')).not.toBeInTheDocument();
  ch.close();
});

test('the Fastest Ear banner goes after 6 seconds', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  try {
    render(<Audience />);
    const ch = new BroadcastChannel('music-bingo-audience');
    await act(async () => { ch.postMessage(msg({ ear: { name: 'Jordan', ms: 1600, at: Date.now() } })); await vi.advanceTimersByTimeAsync(50); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(screen.getByTestId('audience-ear')).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(screen.queryByTestId('audience-ear')).not.toBeInTheDocument();
    ch.close();
  } finally { vi.useRealTimers(); }
});

test('a clear-card round says the players are on a fresh card', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ round: 2, pattern: 'Four corners', fresh: true })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByText(/Playing for/)).toHaveTextContent('Round 2 · Playing for: Four corners · fresh card');
  ch.close();
});

test('a keep-marks round says nothing about the card', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ round: 2, pattern: 'Four corners' })); await new Promise((r) => setTimeout(r, 30)); });
  expect(await screen.findByText(/Playing for/)).toHaveTextContent('Round 2 · Playing for: Four corners');
  expect(screen.getByText(/Playing for/)).not.toHaveTextContent('fresh');
  ch.close();
});

describe('Bingo Wrapped', () => {
  const awards = [
    { id: 'ear' as const, emoji: '⚡', title: 'Fastest Ear', names: ['Jordan', 'Sam'], cards: [5001, 5002], detail: '2.4 s average over 7 songs' },
    { id: 'trigger' as const, emoji: '🚨', title: 'Trigger-Happy', names: ['Alex'], cards: [5003], detail: 'Called BINGO too soon 4 times' },
  ];
  async function show(at: number, list = awards) {
    render(<Audience />);
    const ch = new BroadcastChannel('music-bingo-audience');
    await act(async () => { ch.postMessage(msg({ ended: true, phase: 'idle', wrapped: { at, awards: list } })); await new Promise((r) => setTimeout(r, 30)); });
    return ch;
  }

  test('Game over starts with the Bingo Wrapped slides', async () => {
    const ch = await show(Date.now());
    expect(await screen.findByTestId('audience-wrapped')).toHaveTextContent('Bingo Wrapped');
    expect(screen.queryByTestId('audience-game-over')).not.toBeInTheDocument();
    ch.close();
  });

  test('a reload picks the slides up where they were', async () => {
    let ch = await show(Date.now() - 4500);
    const slide = await screen.findByTestId('audience-wrapped');
    expect(slide).toHaveTextContent('Fastest Ear');
    expect(slide).toHaveTextContent('Jordan & Sam');
    expect(slide).toHaveTextContent('2.4 s average over 7 songs');
    ch.close();
    cleanup();
    ch = await show(Date.now() - 10500);
    expect(await screen.findByTestId('audience-wrapped')).toHaveTextContent('Trigger-Happy');
    ch.close();
  });

  test('after the slides, the usual Game over', async () => {
    const ch = await show(Date.now() - 16100);
    expect(await screen.findByTestId('audience-game-over')).toBeInTheDocument();
    expect(screen.queryByTestId('audience-wrapped')).not.toBeInTheDocument();
    ch.close();
  });

  test('no awards, straight to Game over', async () => {
    const ch = await show(Date.now(), []);
    expect(await screen.findByTestId('audience-game-over')).toBeInTheDocument();
    ch.close();
  });
});

test('a table’s celebration shows the table’s name', async () => {
  render(<Audience />);
  const ch = new BroadcastChannel('music-bingo-audience');
  await act(async () => { ch.postMessage(msg({ tables: true, celebrate: { card: 5123, name: 'Ear Worms', at: Date.now() } })); await new Promise((r) => setTimeout(r, 30)); });
  const c = await screen.findByTestId('audience-celebration');
  expect(c).toHaveTextContent('BINGO!Ear Worms');
  expect(c).not.toHaveTextContent('Card #5123');
  ch.close();
});
