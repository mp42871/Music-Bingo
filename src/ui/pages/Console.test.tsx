import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Console from './Console';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { hybridPort, useGame } from '../../game/store';
import { generateCardSet } from '../../core/cards';
import { DEFAULT_CLIP } from '../../core/clip';
import type { Game } from '../../core/types';
import { catPool, layout } from '../../test/fixtures';
import type { PlaybackPort } from '../../game/controller';

const autoBackup = vi.fn((prepare: () => Promise<void>) => ({ saved: prepare(), result: new Promise<string>(() => {}) }));
vi.mock('../../drive/backup', () => ({ autoBackupOnClick: (p: () => Promise<void>) => autoBackup(p) }));
vi.mock('../../drive/service', () => ({ driveService: () => ({}), preloadGoogle: () => {}, refreshGoogleClientId: async () => '' }));

const pool = catPool();
let port: PlaybackPort & Record<string, ReturnType<typeof vi.fn>>;

async function setup(calls: string[] = [], over: Partial<Game> = {}) {
  const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
  await repo.saveCardSet({ ...set, id: 'cs1' });
  const order = [...calls, ...pool.songs.map((s) => s.id).filter((id) => !calls.includes(id))];
  const game: Game = {
    id: 'g1', name: 'Friday', createdAt: 1, pool, cardSetId: 'cs1', settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0 },
    callOrder: order, calls: calls.map((songId, i) => ({ songId, at: i })), rounds: [{ patternId: 'line', winners: [], startCall: 0 }], status: 'live', ...over,
  };
  await repo.saveGame(game);
  port = {
    play: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}),
    seek: vi.fn(async () => {}), setVolume: vi.fn(async () => {}),
  } as never;
  useGame.setState({ makePort: () => port });
  render(<MemoryRouter initialEntries={['/console/g1']}><Routes><Route path="/console/:gameId" element={<Console />} /></Routes></MemoryRouter>);
  await screen.findByText('Friday');
  return { set, game };
}

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('keyboard: space starts/pauses, arrow next, r replay, m mute', async () => {
  await setup();
  await userEvent.keyboard(' ');
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(1));
  await userEvent.keyboard(' ');
  await waitFor(() => expect(port.pause).toHaveBeenCalled());
  await userEvent.keyboard('{ArrowRight}');
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(2));
  await userEvent.keyboard('r');
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(3));
  await userEvent.keyboard('m');
  await waitFor(() => expect(useGame.getState().cs?.muted).toBe(true));
  await waitFor(async () => expect((await repo.getGame('g1'))!.calls).toHaveLength(2));
});

test('changing the break while live updates the game settings', async () => {
  await setup();
  const gap = screen.getByLabelText('Break between songs (seconds)');
  await userEvent.clear(gap);
  await userEvent.type(gap, '12');
  await waitFor(() => expect(useGame.getState().game!.settings.gapSec).toBe(12));
  expect(useGame.getState().ctrl!.clipSettings.gapSec).toBe(12);
});

test('winner tracker lists cards that have bingo', async () => {
  const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
  const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
  await setup(row);
  const tracker = screen.getByTestId('winner-tracker');
  expect(within(tracker).getByText('#0001')).toBeInTheDocument();
});

test('ending a round and starting the next with a new pattern', async () => {
  await setup();
  await userEvent.click(screen.getByRole('button', { name: 'End round' }));
  const dlg = await screen.findByRole('dialog', { name: 'Next round' });
  await userEvent.selectOptions(within(dlg).getByLabelText('Pattern'), 'blackout');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Start round 2' }));
  await waitFor(() => {
    const g = useGame.getState().game!;
    expect(g.rounds).toHaveLength(2);
    expect(g.rounds[0].endCall).toBe(0);
    expect(g.rounds[1].patternId).toBe('blackout');
  });
  await act(async () => {});
});

test('queue changes are saved right away so a reload resumes correctly', async () => {
  await setup();
  await userEvent.keyboard(' ');
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(1));
  const target = useGame.getState().ctrl!.upcoming()[10];
  const label = useGame.getState().songs.get(target)!.title;
  await userEvent.click(screen.getByRole('button', { name: `Play ${label} now` }));
  await waitFor(async () => {
    const saved = await repo.getGame('g1');
    expect(saved!.callOrder[1]).toBe(target);
    expect(saved!.calls.map((c) => c.songId)).toContain(target);
  });
});

test('leaving the console pauses playback and detaches the game', async () => {
  await setup();
  await userEvent.keyboard(' ');
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(1));
  const ctrl = useGame.getState().ctrl!;
  cleanup();
  await waitFor(() => expect(port.pause).toHaveBeenCalled());
  await ctrl.next();
  expect(port.play).toHaveBeenCalledTimes(1);
});

test('manual songs show a play-it-yourself prompt and Played records the call', async () => {
  await setup();
  vi.mocked(port.play).mockImplementation(async () => 'manual');
  await userEvent.keyboard(' ');
  expect(await screen.findByText(/Play now in Spotify/)).toBeInTheDocument();
  const first = useGame.getState().songs.get(useGame.getState().cs!.currentId!)!;
  expect(screen.getAllByText(first.title).length).toBeGreaterThan(0);
  expect(useGame.getState().game!.calls).toHaveLength(0);
  await userEvent.click(screen.getByRole('button', { name: 'Played' }));
  expect(useGame.getState().game!.calls.map((c) => c.songId)).toEqual([first.id]);
});

test('space marks a manual song as played', async () => {
  await setup();
  vi.mocked(port.play).mockImplementation(async () => 'manual');
  await userEvent.keyboard(' ');
  await screen.findByText(/Play now in Spotify/);
  await userEvent.keyboard(' ');
  expect(useGame.getState().game!.calls).toHaveLength(1);
});

test('music source can be switched live', async () => {
  await setup();
  await userEvent.click(screen.getByRole('radio', { name: 'Manual only' }));
  expect(useGame.getState().game!.settings.source).toBe('manual');
});

test('opening a game clears the previous game\'s source badge', async () => {
  useGame.setState({ source: 'spotify' });
  await setup();
  expect(useGame.getState().source).toBeNull();
});

test('opening Check a card pauses the game', async () => {
  await setup();
  await userEvent.keyboard(' ');
  await waitFor(() => expect(useGame.getState().cs?.phase).toBe('playing'));
  await userEvent.click(screen.getByRole('button', { name: 'Check a card' }));
  await waitFor(() => expect(useGame.getState().cs?.phase).toBe('paused'));
  expect(port.pause).toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: 'Check a card' })).toBeInTheDocument();
});

test('ending the game finishes it and leaves even while the Drive backup is still running', async () => {
  await setup();
  await userEvent.click(screen.getByRole('button', { name: 'End round' }));
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'Next round' })).getByRole('button', { name: 'End game' }));
  await waitFor(() => expect(autoBackup).toHaveBeenCalled());
  await waitFor(async () => expect((await repo.getGame('g1'))!.status).toBe('finished'));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Next round' })).toBeNull());
});

test('a quick game opens with the phone QR on and a print link ready', async () => {
  const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
  await repo.saveCardSet({ ...set, id: 'cs' });
  await repo.saveGame({ id: 'gq', name: 'Quick', createdAt: 1, pool, cardSetId: 'cs', settings: { ...DEFAULT_CLIP, startMode: 'beginning', fadeSec: 0 }, callOrder: pool.songs.map((s) => s.id), calls: [], rounds: [{ patternId: 'line', winners: [], startCall: 0 }], status: 'setup' });
  useGame.setState({ makePort: () => ({ play: vi.fn(async () => {}), pause: vi.fn(async () => {}), resume: vi.fn(async () => {}), seek: vi.fn(async () => {}), setVolume: vi.fn(async () => {}) }) });
  render(<MemoryRouter initialEntries={['/console/gq?new=1']}><Routes><Route path="/console/:gameId" element={<Console />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole('link', { name: 'Print cards' })).toHaveAttribute('target', '_blank');
  await waitFor(() => expect(useGame.getState().showQr).toBe(true));
});

const PLAN = [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }, { patternId: 'blackout' }];
const roundBar = () => screen.getByTestId('round-bar');

test('the round bar shows the plan and the next round', async () => {
  await setup([], { roundPlan: PLAN });
  expect(within(roundBar()).getByText('Round 1 of 3')).toBeInTheDocument();
  expect(within(roundBar()).getByText('Next: Four corners · clear cards')).toBeInTheDocument();
  expect(within(roundBar()).queryByRole('button', { name: /Start round 2/ })).toBeNull();
});

test('after a winner, Start round 2 starts the planned round', async () => {
  await setup([], { roundPlan: PLAN });
  await act(async () => { await useGame.getState().recordWinner({ cardNumber: 1, atCall: 0 }); });
  await userEvent.click(await within(roundBar()).findByRole('button', { name: 'Start round 2: Four corners' }));
  await waitFor(() => expect(useGame.getState().game!.rounds).toHaveLength(2));
  expect(useGame.getState().game!.rounds[1]).toMatchObject({ patternId: 'fourCorners', clear: true });
  expect(within(roundBar()).getByText('Round 2 of 3')).toBeInTheDocument();
  expect(within(roundBar()).queryByRole('button', { name: /Start round/ })).toBeNull();
  expect(within(roundBar()).getByText('Next: Blackout (full card) · keep marks')).toBeInTheDocument();
});

test('Change edits the rounds to come', async () => {
  await setup([], { roundPlan: PLAN });
  await userEvent.click(within(roundBar()).getByRole('button', { name: 'Change' }));
  const dlg = await screen.findByRole('dialog', { name: 'Rounds to come' });
  expect(within(dlg).queryByLabelText('Round 1 pattern')).toBeNull();
  await userEvent.selectOptions(within(dlg).getByLabelText('Round 2 pattern'), 'x');
  await userEvent.selectOptions(within(dlg).getByLabelText('Round 2 cards'), 'Keep marks');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Remove round 3' }));
  await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(useGame.getState().game!.roundPlan).toEqual([{ patternId: 'line' }, { patternId: 'x' }]));
  // The dialog closes once the plan is saved.
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Rounds to come' })).toBeNull());
  expect(within(roundBar()).getByText('Next: Letter X · keep marks')).toBeInTheDocument();
});

test('an old game shows End game and Add a round after a winner', async () => {
  await setup();
  expect(within(roundBar()).queryByRole('button', { name: 'End game' })).toBeNull();
  await act(async () => { await useGame.getState().recordWinner({ cardNumber: 1, atCall: 0 }); });
  expect(await within(roundBar()).findByRole('button', { name: 'End game' })).toBeInTheDocument();
  expect(within(roundBar()).getByText('Round 1')).toBeInTheDocument();
  expect(within(roundBar()).queryByText(/ of /)).toBeNull();
  expect(within(roundBar()).getByRole('button', { name: 'End round' })).toBeInTheDocument();
  await userEvent.click(within(roundBar()).getByRole('button', { name: 'Add a round' }));
  expect(await screen.findByRole('dialog', { name: 'Next round' })).toBeInTheDocument();
});

test('End round starts on the planned round', async () => {
  await setup([], { roundPlan: PLAN });
  await userEvent.click(within(roundBar()).getByRole('button', { name: 'End round' }));
  const dlg = await screen.findByRole('dialog', { name: 'Next round' });
  expect(within(dlg).getByLabelText('Pattern')).toHaveValue('fourCorners');
  expect(within(dlg).getByLabelText('Cards')).toHaveDisplayValue('Clear cards');
  await userEvent.selectOptions(within(dlg).getByLabelText('Cards'), 'Keep marks');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Start round 2' }));
  await waitFor(() => expect(useGame.getState().game!.rounds).toHaveLength(2));
  expect(useGame.getState().game!.rounds[1].clear).toBeUndefined();
  expect(useGame.getState().game!.roundPlan![1]).toEqual({ patternId: 'fourCorners' });
});

/** Three songs in round 1, then a clear-card round 2 in which card #0001's top row has played. */
function clearRound(row: string[]): Partial<Game> {
  const others = pool.songs.map((s) => s.id).filter((id) => !row.includes(id));
  return {
    calls: [...others.slice(0, 3), ...row].map((songId, i) => ({ songId, at: i })),
    callOrder: [...row, ...others],
    rounds: [{ patternId: 'line', winners: [], startCall: 0, endCall: 3 }, { patternId: 'line', winners: [], startCall: 3, clear: true }],
  };
}

test('checking a card in a clear-card round counts songs from the round’s start, and records from the game’s start', async () => {
  const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
  const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
  await setup([], clearRound(row));
  await userEvent.click(screen.getByRole('button', { name: 'Check a card' }));
  const dlg = await screen.findByRole('dialog', { name: 'Check a card' });
  await userEvent.type(within(dlg).getByLabelText('Card number'), '1');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Check' }));
  expect(await within(dlg).findByText('Bingo on song 5 of 5')).toBeInTheDocument();
  expect(within(dlg).queryByText(/Marked \d/)).toBeNull();
  await userEvent.click(within(dlg).getByRole('button', { name: 'Record winner' }));
  await waitFor(() => expect(useGame.getState().game!.rounds[1].winners[0]?.atCall).toBe(8));
});

describe('live play', () => {
  afterEach(async () => { (await import('../../live/config')).setLiveBackend(undefined); });

  test('the game goes live, counts phones, and shows checked BINGO claims', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
    await setup(row); // card #0001 already has a full top row
    const chip = await screen.findByText(/Live: \d{4}/);
    const code = chip.textContent!.match(/\d{4}/)![0];
    await act(async () => { await fake.join(code, 5001, 'Ann', 'phoneA'); });
    expect(await screen.findByText(/1 phone/)).toBeInTheDocument();
    await act(async () => { await fake.join(code, 1, 'Sam', 'phoneS'); await fake.join(code, 2, 'Lee', 'phoneL'); await fake.claim(code, 1, 'Sam', 'phoneS'); });
    const pop = await screen.findByRole('alert', { name: /BINGO claim/ });
    expect(pop).toHaveTextContent(/Sam · card #0001/);
    expect(pop).toHaveTextContent(/VALID/);
    await act(async () => { await fake.claim(code, 2, 'Lee', 'phoneL'); });
    expect(await screen.findByText(/Lee · card #0002/)).toBeInTheDocument();
    expect(screen.getAllByText(/NOT YET/).length).toBeGreaterThan(0);
  });

  test('Check card on a phone claim shows the player’s marks against the played songs', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
    await setup(row); // card #0001's top row has played
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    // Squares 0–3 marked and played, square 5 marked but not played, square 4 played but not marked.
    await act(async () => { await fake.join(code, 1, 'Sam', 'phoneS'); await fake.claim(code, 1, 'Sam', 'phoneS', [0, 1, 2, 3, 5]); });
    const pop = await screen.findByRole('alert', { name: /BINGO claim/ });
    await userEvent.click(within(pop).getByRole('button', { name: 'Check card' }));
    const dlg = await screen.findByRole('dialog', { name: 'Check a card' });
    expect(await within(dlg).findByText('Marked 5 · 1 not played · 1 missed')).toBeInTheDocument();
    for (const t of ['✓ marked and played', '✗ marked but not played', '○ played but not marked']) expect(within(dlg).getByText(t)).toBeInTheDocument();
    const cells = within(dlg).getAllByRole('gridcell');
    expect(cells.slice(0, 4).map((c) => c.getAttribute('data-compare'))).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(cells[4]).toHaveAttribute('data-compare', 'missed');
    expect(cells[5]).toHaveAttribute('data-compare', 'wrong');
    expect(cells[6]).not.toHaveAttribute('data-compare');
    // The card looks like the player's phone: the squares they marked glow, and only those.
    expect(cells.map((c) => c.getAttribute('data-marked') === 'true').slice(0, 7)).toEqual([true, true, true, true, false, true, false]);
    expect(cells[5]).not.toHaveAttribute('data-uncalled'); // marked but not played: not faded
    expect(cells[12]).toHaveAttribute('data-marked', 'true'); // the free middle
    expect(within(dlg).getByText('Glowing squares are the ones the player marked, as on their phone.')).toBeInTheDocument();
  });

  test('a newer BINGO from the same card replaces the older one, with its marks', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    await setup();
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    await act(async () => { await fake.join(code, 1, 'Sam', 'phoneS'); await fake.claim(code, 1, 'Sam', 'phoneS', [0]); });
    await screen.findByRole('alert', { name: /BINGO claim/ });
    await act(async () => { await fake.claim(code, 1, 'Sam', 'phoneS', [0, 1, 2]); });
    await waitFor(() => expect(useGame.getState().live.claims.map((c) => c.marks)).toEqual([[0, 1, 2]]));
    expect(screen.getAllByRole('alert', { name: /BINGO claim/ })).toHaveLength(1);
  });

  test('a claim without marks says so', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
    await setup(row);
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    await act(async () => { await fake.join(code, 1, 'Sam', 'phoneS'); await fake.claim(code, 1, 'Sam', 'phoneS'); });
    await userEvent.click(within(await screen.findByRole('alert', { name: /BINGO claim/ })).getByRole('button', { name: 'Check card' }));
    const dlg = await screen.findByRole('dialog', { name: 'Check a card' });
    expect(await within(dlg).findByText('This phone didn’t send its marks.')).toBeInTheDocument();
    expect(within(dlg).getByText('VALID')).toBeInTheDocument();
    expect(within(dlg).getAllByRole('gridcell').some((c) => c.hasAttribute('data-compare'))).toBe(false);
  });

  test('recording a winner in a clear-card round stores the song number from the start of the game', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
    await setup([], clearRound(row));
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    await act(async () => { await fake.join(code, 1, 'Sam', 'phoneS'); await fake.claim(code, 1, 'Sam', 'phoneS', [0, 1, 2, 3, 4]); });
    const pop = await screen.findByRole('alert', { name: /BINGO claim/ });
    expect(pop).toHaveTextContent('(on song 5)');
    await userEvent.click(within(pop).getByRole('button', { name: 'Record winner' }));
    await waitFor(() => expect(useGame.getState().game!.rounds[1].winners[0]?.atCall).toBe(8));
    expect(useGame.getState().game!.rounds[1].winners[0].atCall).toBeGreaterThan(3);
  });

  test('phone cards with bingo show in "Cards with bingo", marked as on a phone', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const { findCard } = await import('../../core/claim');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const phone = findCard(set, 7777)!.card;
    const row = phone.cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
    await setup(row); // phone card #7777 has a full top row
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    const tracker = screen.getByTestId('winner-tracker');
    expect(within(tracker).queryByText('#7777')).toBeNull();
    await act(async () => { await fake.join(code, 7777, 'Ann', 'phoneA'); });
    expect(await within(tracker).findByRole('button', { name: '#7777 (on a phone)' })).toBeInTheDocument();
  });

  test('a new game sends phones from the previous game over to it', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const old = await fake.publish('Last game', { v: 2, seed: 1, layout: set.layout, title: 'x', cats: [], s: [] });
    await repo.setSetting('liveLastCode', old);
    await setup();
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    await waitFor(async () => expect((await fake.getGame(old))!.def.next).toBe(code));
    expect((await fake.getGame(old))!.status).toBe('closed');
    expect(await repo.getSetting('liveLastCode', '')).toBe(code);
  });

  test('ending the game closes it for phones', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    await setup();
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    await userEvent.click(screen.getByRole('button', { name: 'End round' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Next round' })).getByRole('button', { name: 'End game' }));
    await waitFor(async () => expect((await fake.getGame(code))!.status).toBe('closed'));
  });
});

test('when live play fails, the console explains why and can try again', async () => {
  const { createFakeBackend } = await import('../../live/fake');
  const { setLiveBackend } = await import('../../live/config');
  const fake = createFakeBackend();
  const realPublish = fake.publish;
  let fail = true;
  fake.publish = async (...a) => { if (fail) throw new Error('Supabase is blocking access — run the latest setup script'); return realPublish(...a); };
  setLiveBackend(fake);
  await setup();
  const banner = await screen.findByRole('alert', { name: 'Live play problem' });
  expect(banner).toHaveTextContent(/Supabase is blocking access/);
  // Offline, games are paper cards only, so the phone warning steps aside.
  const { useNet } = await import('../../app/online');
  act(() => useNet.setState({ online: false }));
  expect(screen.queryByRole('alert', { name: 'Live play problem' })).not.toBeInTheDocument();
  act(() => useNet.setState({ online: true }));
  const again = await screen.findByRole('alert', { name: 'Live play problem' });
  fail = false;
  await userEvent.click(within(again).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/Live: \d{4}/)).toBeInTheDocument();
  setLiveBackend(undefined);
});

test('without live play, the console can show the phone QR full screen', async () => {
  await setup();
  await userEvent.click(screen.getByRole('button', { name: 'Phone QR' }));
  const dlg = await screen.findByRole('dialog', { name: 'Join on your phone' });
  expect(within(dlg).getByText(/Scan to get your card/)).toBeInTheDocument();
});

test('with live play, the full-screen QR also shows the address to type', async () => {
  const { createFakeBackend } = await import('../../live/fake');
  const { setLiveBackend } = await import('../../live/config');
  setLiveBackend(createFakeBackend());
  await setup();
  await screen.findByText(/Live: \d{4}/);
  useGame.setState((st) => ({ live: { ...st.live, typed: true, site: 'example.test/Music-Bingo' } }));
  await userEvent.click(screen.getByRole('button', { name: 'Phone QR' }));
  const dlg = await screen.findByRole('dialog', { name: 'Join on your phone' });
  expect(within(dlg).getByText('example.test/Music-Bingo/join')).toBeInTheDocument();
  setLiveBackend(undefined);
});

test('the players’ screen shows the join QR before the game starts, even if opened after the console', async () => {
  const Audience = (await import('./Audience')).default;
  await setup();
  expect(useGame.getState().showQr).toBe(true);
  render(<Audience />);
  expect(await screen.findByText(/Scan to get your card|Play on your phone/)).toBeInTheDocument();
});

test('leaving the console mid-song and coming back picks up that song where it was', async () => {
  await setup();
  await userEvent.keyboard(' '); // start the first song
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(1));
  const [uri] = (port.play as ReturnType<typeof vi.fn>).mock.calls[0];
  await new Promise((r) => setTimeout(r, 800));
  cleanup(); // leave the DJ screen
  await waitFor(async () => expect((await repo.getGame('g1'))!.resumeAt?.songId).toBeTruthy());
  render(<MemoryRouter initialEntries={['/console/g1']}><Routes><Route path="/console/:gameId" element={<Console />} /></Routes></MemoryRouter>);
  await screen.findByText('Friday');
  (port.play as ReturnType<typeof vi.fn>).mockClear();
  await userEvent.keyboard(' '); // play again
  await waitFor(() => expect(port.play).toHaveBeenCalledTimes(1));
  const [again, pos] = (port.play as ReturnType<typeof vi.fn>).mock.calls[0];
  expect(again).toBe(uri);
  expect(pos).toBeGreaterThanOrEqual(500);
  expect((await repo.getGame('g1'))!.calls).toHaveLength(1);
});

test('phones: the bingo count sits in a bar at the top of the console', async () => {
  const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
  const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
  await setup(row);
  const bar = screen.getByTestId('bingo-bar');
  expect(bar).toHaveTextContent(/card(s)? ha(s|ve) bingo/);
  expect(within(bar).getByRole('button', { name: 'Check #0001' })).toBeInTheDocument();
  // it comes before the song deck in the page
  expect(bar.compareDocumentPosition(screen.getByRole('button', { name: 'End round' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('players’ screen can show the artist or title, and the host can give hints', async () => {
  await setup();
  await userEvent.keyboard(' ');
  await waitFor(() => expect(useGame.getState().cs?.phase).toBe('playing'));
  const cur = useGame.getState().songs.get(useGame.getState().cs!.currentId!)!;
  await userEvent.selectOptions(screen.getByLabelText('Players’ screen shows'), 'artist');
  expect(useGame.getState().game!.settings.screenShows).toBe('artist');
  const { songExtras } = await import('../../game/store');
  const s = useGame.getState();
  expect(songExtras(s.game!, s.cs!, cur, s.hintLevel).shown).toEqual({ artist: cur.artist });
  await userEvent.click(screen.getByRole('button', { name: /Give a hint/ }));
  expect(await screen.findByText(/On screen:/)).toHaveTextContent(cur.year ? `Released in ${cur.year}` : /Title:/);
  expect(screen.getByText(/On screen:/)).not.toHaveTextContent(/Artist/); // the artist is already on screen
  await userEvent.selectOptions(screen.getByLabelText('Automatic hints'), '12');
  expect(useGame.getState().game!.settings.hintEverySec).toBe(12);
});

test('an accidental refresh mid-game asks first', async () => {
  await setup();
  const idle = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(idle);
  expect(idle.defaultPrevented).toBe(false); // nothing playing yet
  await userEvent.keyboard(' ');
  await waitFor(() => expect(useGame.getState().cs?.phase).toBe('playing'));
  const playing = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(playing);
  expect(playing.defaultPrevented).toBe(true);
});

test('after the host refreshes, recent BINGO claims come back', async () => {
  const { createFakeBackend } = await import('../../live/fake');
  const { setLiveBackend } = await import('../../live/config');
  const fake = createFakeBackend();
  setLiveBackend(fake);
  await setup();
  const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
  await act(async () => { await fake.join(code, 2, 'Lee', 'phoneL'); await fake.claim(code, 2, 'Lee', 'phoneL'); });
  expect(await screen.findByText(/Lee · card #0002/)).toBeInTheDocument();
  cleanup(); // the host refreshes
  useGame.getState().unload();
  render(<MemoryRouter initialEntries={['/console/g1']}><Routes><Route path="/console/:gameId" element={<Console />} /></Routes></MemoryRouter>);
  expect(await screen.findByText(/Lee · card #0002/)).toBeInTheDocument();
  setLiveBackend(undefined);
});

test('ending the game tells the players’ screen', async () => {
  await setup();
  const ch = new BroadcastChannel('music-bingo-audience');
  const got: { ended?: boolean }[] = [];
  ch.onmessage = (e) => { if (e.data?.type === 'state') got.push(e.data); };
  await userEvent.click(screen.getByRole('button', { name: 'End round' }));
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'Next round' })).getByRole('button', { name: 'End game' }));
  await waitFor(() => expect(got.some((m) => m.ended)).toBe(true));
  ch.close();
});

test('a new version waits for the host on the DJ console: Update now saves the spot, then reloads', async () => {
  const { useUpdate } = await import('../../app/updateStore');
  const apply = vi.fn();
  await setup();
  act(() => useUpdate.setState({ ready: true, apply }));
  await userEvent.click(await screen.findByRole('button', { name: 'Update now' }));
  await waitFor(() => expect(apply).toHaveBeenCalled());
  act(() => useUpdate.setState({ ready: false, apply: () => {} }));
});

describe('game plan: cards in play and a first-bingo target', () => {
  const firstAt = async () => {
    const { firstBingoAt } = await import('../../core/plan');
    const { inPlayCards } = await import('../../game/store');
    const s = useGame.getState();
    const { masksFor } = await import('../../core/patterns');
    const r = s.game!.rounds.at(-1)!;
    return firstBingoAt(inPlayCards(s.cardSet!, s.game!, s.live.phoneCards), masksFor(r.patternId, 5), s.songs, s.game!.calls.map((c) => c.songId), s.ctrl!.upcoming());
  };

  test('aiming for song 12 arranges the songs so the first bingo comes on song 12', async () => {
    await setup();
    await userEvent.type(screen.getByLabelText('First bingo around song'), '12');
    await userEvent.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByText('Set: the first bingo should come on song 12.')).toBeInTheDocument();
    expect(await firstAt()).toBe(12);
    expect((await repo.getGame('g1'))!.firstBingoAt).toBe(12);
  });

  test('only the paper cards handed out count — for the plan and for Cards with bingo', async () => {
    const { set } = generateCardSet(pool, layout(), { seed: 1, count: 10, startNumber: 1 });
    const row = set.cards[0].cells.slice(0, 5).map((c) => (c.kind === 'song' ? c.songId : ''));
    await setup(row); // card #0001 already has a line
    const tracker = screen.getByTestId('winner-tracker');
    expect(within(tracker).getByText('#0001')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Paper cards handed out'), '2-10');
    await userEvent.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(within(screen.getByTestId('winner-tracker')).queryByText('#0001')).toBeNull());
    expect(screen.getByText(/9 paper cards in play/)).toBeInTheDocument();
  });

  test('a new round is planned from where it starts', async () => {
    await setup();
    await act(async () => { await useGame.getState().setPlan({ firstBingoAt: 10 }); });
    await userEvent.keyboard(' ');
    await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(1));
    await act(async () => { await useGame.getState().endRound([]); await useGame.getState().startRound('fourCorners'); });
    expect(useGame.getState().plan).toEqual({ target: 11, firstAt: 11 }); // round 2 starts after song 1
    expect(await firstAt()).toBe(11);
  });

  test('when a phone joins, the plan is checked again with that card too', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    await setup();
    const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
    await act(async () => { await useGame.getState().setPlan({ firstBingoAt: 14 }); });
    for (const n of [5001, 5002, 5003, 5004]) await act(async () => { await fake.join(code, n, '', `p${n}`); });
    await waitFor(() => expect(useGame.getState().live.phoneCards).toHaveLength(4));
    expect(await firstAt()).toBe(14);
    setLiveBackend(undefined);
  });
});

test('from round 2 on, the plan is described in songs of that round', async () => {
  await setup();
  await act(async () => { await useGame.getState().setPlan({ firstBingoAt: 10 }); });
  await userEvent.keyboard(' ');
  await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(1));
  await act(async () => { await useGame.getState().endRound([]); await useGame.getState().startRound('fourCorners'); });
  expect(await screen.findByText('Set: the first bingo should come on song 10 of this round (song 11 overall).')).toBeInTheDocument();
});

describe('recorded winners', () => {
  test('a wrong winner can be taken off the round', async () => {
    window.confirm = () => true;
    await setup();
    await act(async () => { await useGame.getState().recordWinner({ cardNumber: 4, name: 'Sam', atCall: 1 }); });
    await userEvent.click(await screen.findByRole('button', { name: 'Remove winner #0004' }));
    await waitFor(async () => expect((await repo.getGame('g1'))!.rounds[0].winners).toEqual([]));
  });

  test('a winner recorded on the Check page in another tab shows up here and isn’t overwritten', async () => {
    const { withWinner } = await import('../../core/winners');
    const { announceGameChange } = await import('../../game/store');
    await setup();
    const saved = (await repo.getGame('g1'))!;
    await repo.saveGame(withWinner(saved, { cardNumber: 9, name: 'Lee', atCall: 0 })); // the other tab
    announceGameChange('g1');
    expect(await screen.findByRole('button', { name: 'Remove winner #0009' })).toBeInTheDocument();
    await userEvent.keyboard(' '); // play a song: the console saves its copy
    await waitFor(async () => expect((await repo.getGame('g1'))!.calls).toHaveLength(1));
    expect((await repo.getGame('g1'))!.rounds[0].winners.map((w) => w.cardNumber)).toEqual([9]);
  });

  test('recording a winner tells the players’ screen straight away', async () => {
    await setup();
    const ch = new BroadcastChannel('music-bingo-audience');
    const got: { winners?: number }[] = [];
    ch.onmessage = (e) => { if (e.data?.type === 'state') got.push(e.data); };
    await act(async () => { await useGame.getState().recordWinner({ cardNumber: 4, atCall: 0 }); });
    await waitFor(() => expect(got.some((m) => m.winners === 1)).toBe(true));
    ch.close();
  });
});

test('playing it yourself: the deck counts the song on deck before you press Played', async () => {
  await setup();
  port.play = vi.fn(async () => 'manual' as const) as never; // the controller uses this same port
  await userEvent.keyboard(' ');
  expect(await screen.findByRole('button', { name: 'Played' })).toBeInTheDocument();
  expect(useGame.getState().game!.calls).toHaveLength(0); // not counted until Played
  expect(screen.getByText(/Song 1 of \d+/)).toBeInTheDocument();
});

describe('game extras (all off unless turned on)', () => {
  const listen = () => {
    const ch = new BroadcastChannel('music-bingo-audience');
    const got: Record<string, unknown>[] = [];
    ch.onmessage = (e) => { if (e.data?.type === 'state') got.push(e.data); };
    return { got, close: () => ch.close(), last: () => got.at(-1) ?? {} };
  };
  afterEach(async () => { const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore'); useExtras.setState({ extras: NO_EXTRAS }); });
  const turnOn = async (p: Record<string, boolean>) => { const { useExtras } = await import('../../app/extrasStore'); await act(async () => { await useExtras.getState().set(p); }); };

  test('off: recording a winner sends no celebration, and there is no prize box or tie-breaker', async () => {
    await setup();
    const a = listen();
    await act(async () => { await useGame.getState().recordWinner({ cardNumber: 4, atCall: 0 }); await useGame.getState().recordWinner({ cardNumber: 5, atCall: 0 }); });
    await waitFor(() => expect(a.got.length).toBeGreaterThan(0));
    expect(a.last()).not.toHaveProperty('celebrate');
    expect(screen.queryByLabelText('Prize for this round')).toBeNull();
    expect(screen.queryByRole('button', { name: '🎲 Tie-breaker draw' })).toBeNull();
    a.close();
  });

  test('celebrate + prizes: the winner is celebrated with this round’s prize', async () => {
    await setup();
    await turnOn({ celebrate: true, prizes: true });
    const prize = await screen.findByLabelText('Prize for this round');
    await userEvent.type(prize, '$25 gift card{Enter}');
    await waitFor(() => expect(useGame.getState().game!.rounds[0].prize).toBe('$25 gift card'));
    const a = listen();
    await act(async () => { await useGame.getState().recordWinner({ cardNumber: 4, name: 'Sam', atCall: 0 }); });
    await waitFor(() => expect(a.last()).toMatchObject({ prize: '$25 gift card', celebrate: { card: 4, name: 'Sam', prize: '$25 gift card' } }));
    expect(useGame.getState().game!.rounds[0].winners[0].prize).toBe('$25 gift card');
    a.close();
  });

  test('tie-breaker draws one of the round’s winners', async () => {
    await setup();
    await turnOn({ tieBreaker: true });
    await act(async () => { await useGame.getState().recordWinner({ cardNumber: 4, atCall: 0 }); await useGame.getState().recordWinner({ cardNumber: 7, atCall: 0 }); });
    const a = listen();
    await userEvent.click(await screen.findByRole('button', { name: '🎲 Tie-breaker draw' }));
    await waitFor(() => expect([4, 7]).toContain(useGame.getState().game!.rounds[0].tieBreak?.winner));
    await waitFor(() => expect(a.last()).toHaveProperty('tieBreak'));
    expect(screen.getByText(/Drawn:/)).toBeInTheDocument();
    a.close();
  });

  test('recently played goes to the players’ screen only when turned on', async () => {
    await setup();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(1));
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(2));
    const a = listen();
    await turnOn({ recentScreen: true });
    act(() => useGame.getState().setReveal(false));
    await waitFor(() => expect((a.last().recent as string[] | undefined)?.length).toBe(1));
    a.close();
  });

  test('tonight’s playlist: ending the game saves the songs to Spotify and offers the link', async () => {
    const { useSpotify } = await import('../../app/spotifyStore');
    const createPlaylist = vi.fn(async () => 'https://open.spotify.com/playlist/abc');
    useSpotify.setState({ connected: true, api: { ...useSpotify.getState().api, createPlaylist } as never });
    await setup();
    await turnOn({ takeHome: true });
    await userEvent.keyboard(' ');
    await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(1));
    const a = listen();
    await userEvent.click(screen.getByRole('button', { name: 'End round' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Next round' })).getByRole('button', { name: 'End game' }));
    await waitFor(async () => expect((await repo.getGame('g1'))!.takeHomeUrl).toBe('https://open.spotify.com/playlist/abc'));
    expect(createPlaylist).toHaveBeenCalledWith('Friday — tonight’s songs', [expect.stringMatching(/^spotify:track:/)], true);
    await waitFor(() => expect(a.got.some((m) => m.takeHome === 'https://open.spotify.com/playlist/abc')).toBe(true));
    a.close();
  });

  test('phones get hints, recent songs and easy-mode info only when those are on', async () => {
    const { liveExtra } = await import('../../game/store');
    await setup();
    await userEvent.keyboard(' ');
    await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(1));
    act(() => useGame.getState().giveHint());
    expect(liveExtra()).toEqual({ round: { n: 1, name: 'Single line', pattern: 'line' } }); // only the round, which phones always get
    await turnOn({ phoneInfo: true, easyMode: true });
    const ex = liveExtra();
    expect(ex.hints?.length).toBe(1);
    expect(ex.called).toHaveLength(1);
  });
});

test('with Info on phones on, the DJ screen sends hints to phones in live play (a moment later)', async () => {
  const { createFakeBackend } = await import('../../live/fake');
  const { setLiveBackend } = await import('../../live/config');
  const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
  const fake = createFakeBackend();
  setLiveBackend(fake);
  await setup();
  const code = (await screen.findByText(/Live: \d{4}/)).textContent!.match(/\d{4}/)![0];
  await act(async () => { await useExtras.getState().set({ phoneInfo: true }); });
  await userEvent.keyboard(' ');
  await waitFor(() => expect(useGame.getState().game!.calls).toHaveLength(1));
  act(() => useGame.getState().giveHint());
  await waitFor(async () => expect((await fake.gameStatus(code))?.extra?.hints?.length).toBe(1), { timeout: 6000 });
  useExtras.setState({ extras: NO_EXTRAS });
  setLiveBackend(undefined);
}, 15_000);

test('the YouTube player panel shows only while a YouTube song plays', async () => {
  await setup();
  const panel = screen.getByTestId('youtube-panel');
  expect(panel).toHaveClass('hidden');
  expect(panel.querySelector('#yt-player-host')).not.toBeNull();
  act(() => useGame.setState({ source: 'youtube' }));
  expect(panel).not.toHaveClass('hidden');
  expect(within(panel).getByText(/Playing from YouTube/)).toBeInTheDocument();
  act(() => useGame.setState({ source: 'spotify' }));
  expect(panel).toHaveClass('hidden');
});

test('a game with no Spotify songs doesn’t ask for a Spotify device', async () => {
  const { useSpotify } = await import('../../app/spotifyStore');
  useSpotify.setState({ connected: false });
  const show = async () => {
    useGame.setState({ makePort: hybridPort });
    render(<MemoryRouter initialEntries={['/console/g1']}><Routes><Route path="/console/:gameId" element={<Console />} /></Routes></MemoryRouter>);
    await screen.findByText('Friday');
  };
  await setup();
  cleanup();
  await show();
  expect(screen.getByText(/Spotify not connected/)).toBeInTheDocument();
  cleanup();
  const g = (await repo.getGame('g1'))!;
  await repo.saveGame({ ...g, pool: { ...g.pool, songs: g.pool.songs.map((s) => ({ ...s, uri: `youtube:${s.id}` })) } });
  await show();
  expect(screen.queryByText(/Spotify not connected/)).not.toBeInTheDocument();
});

describe('host remote', () => {
  afterEach(async () => { (await import('../../live/config')).setLiveBackend(undefined); });

  test('the Remote button shows a link for a phone; the phone controls the music; New link cuts it off', async () => {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    await repo.setSetting('supabaseUrl', 'https://abc.supabase.co');
    await repo.setSetting('supabaseKey', 'pk_test');
    await setup();
    await userEvent.click(screen.getByRole('button', { name: /Remote/ }));
    const box = await screen.findByLabelText('Remote link') as HTMLInputElement;
    expect(box.value).toMatch(/#\/remote\/[A-Za-z0-9_-]{22}\?p=/);
    const secret = box.value.match(/#\/remote\/([^?]+)/)![1];
    await waitFor(async () => expect((await repo.getGame('g1'))!.remoteKey).toBe(secret));
    const got: { k: string; why?: string }[] = [];
    const phone = fake.remote(secret, (m) => got.push(m));
    await waitFor(() => { phone.send({ k: 'cmd', cmd: { t: 'hello' } }); expect(got.some((m) => m.k === 'state')).toBe(true); });
    expect(await screen.findByText('✓ Remote connected')).toBeInTheDocument();
    act(() => phone.send({ k: 'cmd', cmd: { t: 'toggle' } }));
    await waitFor(() => expect(port.play).toHaveBeenCalledTimes(1));
    window.confirm = () => true;
    await userEvent.click(screen.getByRole('button', { name: 'New link' }));
    await waitFor(() => expect(got.at(-1)).toEqual({ k: 'ended', why: 'replaced' }));
    await waitFor(() => expect((screen.getByLabelText('Remote link') as HTMLInputElement).value).not.toContain(secret));
    phone.close();
  });

  test('without live play the dialog says what is needed', async () => {
    const { setLiveBackend } = await import('../../live/config');
    setLiveBackend(null);
    await setup();
    await userEvent.click(screen.getByRole('button', { name: /Remote/ }));
    expect(await screen.findByText(/isn’t set up here/)).toBeInTheDocument();
  });
});

describe('offline', () => {
  afterEach(() => vi.restoreAllMocks());

  test('a game using the music folder asks to allow it when Chrome wants the OK again', async () => {
    const { memoryFolderTable, fakeFolder, mp3 } = await import('../../test/fakeFolder');
    const { linkFolder } = await import('../../audio/folder');
    memoryFolderTable();
    await linkFolder(fakeFolder('Music', { 'x.mp3': mp3('x.mp3') }, { state: 'prompt' }));
    await db.audio.put({ id: 'ff', name: 'x.mp3', path: 'x.mp3', title: 'X', artist: '', durationMs: 1, size: 3, type: 'audio/mpeg', addedAt: 1 });
    await repo.savePool({ ...pool, songs: pool.songs.map((s, i) => (i === 0 ? { ...s, fileId: 'ff' } : s)) });
    await setup();
    const bar = await screen.findByRole('alert', { name: 'Music folder' });
    expect(bar).toHaveTextContent('Allow your music folder “Music”.');
    await userEvent.click(within(bar).getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(screen.queryByRole('alert', { name: 'Music folder' })).toBeNull());
  });

  test('the players’ screen hides the phone QR while this computer is offline', async () => {
    const { useNet } = await import('../../app/online');
    const msgs: { showQr?: boolean; phoneUrl?: string }[] = [];
    const ch = new BroadcastChannel('music-bingo-audience');
    ch.onmessage = (e) => msgs.push(e.data);
    try {
      await setup();
      await waitFor(() => expect(msgs.at(-1)?.showQr).toBe(true));
      act(() => useNet.setState({ online: false }));
      await waitFor(() => expect(msgs.at(-1)?.showQr).toBe(false));
      expect(msgs.at(-1)?.phoneUrl).toBeUndefined();
      act(() => useNet.setState({ online: true }));
      await waitFor(() => expect(msgs.at(-1)?.showQr).toBe(true));
    } finally { ch.close(); useNet.setState({ online: true }); }
  });

  test('Get ready for offline opens from the DJ screen', async () => {
    await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Get ready for offline' }));
    const dlg = await screen.findByRole('dialog', { name: 'Get ready for offline' });
    expect(await within(dlg).findByText(/^\d+ of \d+ songs play from your music\.$/)).toBeInTheDocument();
  });
});

describe('Fastest Ear', () => {
  afterEach(async () => {
    const { useEar } = await import('../../game/earState');
    const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
    useEar.setState({ open: null, last: null, error: null });
    useExtras.setState({ extras: NO_EXTRAS });
  });

  test('the DJ screen shows the latest result, and a problem once', async () => {
    const { useEar } = await import('../../game/earState');
    const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
    useExtras.setState({ extras: { ...NO_EXTRAS, fastestEar: true } });
    await setup();
    act(() => useEar.setState({ last: { songId: 's0', at: Date.now(), results: [{ card: 5001, name: 'Jordan', device: 'a', ms: 1600 }, { card: 7, name: 'Sam', device: 'b', ms: 2000 }] } }));
    expect(await screen.findByText('⚡ Fastest Ear: Jordan 1.6s · 2 spotted it')).toBeInTheDocument();
    act(() => useEar.setState({ error: 'Live play needs the newest setup script — copy it from Settings → Live play and run it again in Supabase → SQL Editor.' }));
    expect(await screen.findByText(/Fastest Ear: Live play needs the newest setup script/)).toBeInTheDocument();
  });

  test('the Fastest Ear line shows only with Fastest Ear on', async () => {
    const { useEar } = await import('../../game/earState');
    const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
    const last = { songId: 's0', at: Date.now(), results: [{ card: 1, name: 'Jordan', device: 'd', ms: 1600 }] };
    useExtras.setState({ extras: { ...NO_EXTRAS, wrapped: true } });
    await setup();
    act(() => useEar.setState({ last }));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByText(/⚡ Fastest Ear: Jordan 1.6s/)).not.toBeInTheDocument();
    act(() => useEar.setState({ error: 'Couldn’t reach live play.' }));
    expect(await screen.findByText('Bingo Wrapped: Couldn’t reach live play.')).toBeInTheDocument();
    act(() => useExtras.setState({ extras: { ...NO_EXTRAS, fastestEar: true } }));
    expect(await screen.findByText('⚡ Fastest Ear: Jordan 1.6s · 1 spotted it')).toBeInTheDocument();
    expect(screen.getByText('Fastest Ear: Couldn’t reach live play.')).toBeInTheDocument();
  });

  test('with the song on the players’ screen, the DJ screen says Fastest Ear is waiting', async () => {
    const { useExtras, NO_EXTRAS } = await import('../../app/extrasStore');
    useExtras.setState({ extras: { ...NO_EXTRAS, fastestEar: true } });
    await setup();
    expect(screen.queryByText('Fastest Ear waits while the players’ screen shows the song.')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Players’ screen shows'), 'title');
    expect(await screen.findByText('Fastest Ear waits while the players’ screen shows the song.')).toBeInTheDocument();
  });
});

describe('Table vs Table', () => {
  afterEach(async () => { (await import('../../live/config')).setLiveBackend(undefined); });

  async function tableGame() {
    const { createFakeBackend } = await import('../../live/fake');
    const { setLiveBackend } = await import('../../live/config');
    const fake = createFakeBackend();
    setLiveBackend(fake);
    const { set } = await setup([], { tables: { size: 6 } });
    const chip = await screen.findByText(/Live: \d{4}/);
    const code = chip.textContent!.match(/\d{4}/)![0];
    let n = 0;
    await act(async () => { n = await fake.startTable(code, 'Ear Worms', 'Sam', 'd1'); await fake.joinTable(code, n, 'Alex', 'd2'); });
    return { fake, code, n, set };
  }
  /** Play the table's top row, so it has a line. */
  async function playTopRow(set: Parameters<typeof import('../../core/tables').tableSet>[0], n: number) {
    const { tableSet } = await import('../../core/tables');
    const { findCard } = await import('../../core/claim');
    const row = findCard(tableSet({ ...set, id: 'cs1' }, 6), n)!.card.cells.slice(0, 6).map((c) => (c.kind === 'song' ? c.songId : ''));
    const g = useGame.getState().game!;
    act(() => { useGame.setState({ game: { ...g, calls: row.map((songId, i) => ({ songId, at: i })) } }); });
  }

  test('the DJ screen counts tables and phones, and lists who’s at each', async () => {
    await tableGame();
    expect(await screen.findByText(/1 table · 2 phones/)).toBeInTheDocument();
    const panel = await screen.findByTestId('tables-panel');
    expect(panel).toHaveTextContent('Ear Worms');
    expect(panel).toHaveTextContent('Sam, Alex');
  });

  test('a table’s BINGO reads with its name, and Record winner records it', async () => {
    const { fake, code, n, set } = await tableGame();
    await playTopRow(set, n);
    await act(async () => { await fake.claimTable(code, n, 'd1'); });
    const pop = await screen.findByRole('alert', { name: /BINGO claim/ });
    expect(pop).toHaveTextContent(`BINGO!Ear Worms — table #${n}`);
    expect(pop).toHaveTextContent(/VALID/);
    await userEvent.click(within(pop).getByRole('button', { name: 'Record winner' }));
    await waitFor(() => expect(useGame.getState().game!.rounds[0].winners).toEqual([expect.objectContaining({ cardNumber: n, name: 'Ear Worms' })]));
  });

  test('the winner tracker lists tables by name', async () => {
    const { n, set } = await tableGame();
    await playTopRow(set, n);
    const tracker = await screen.findByTestId('winner-tracker');
    expect(within(tracker).getByRole('heading', { name: 'Tables with bingo' })).toBeInTheDocument();
    expect(await within(tracker).findByRole('button', { name: `Ear Worms (table #${n})` })).toBeInTheDocument();
  });

  test('Check card prefills the table’s name', async () => {
    const { fake, code, n, set } = await tableGame();
    await playTopRow(set, n);
    await act(async () => { await fake.claimTable(code, n, 'd1'); });
    const pop = await screen.findByRole('alert', { name: /BINGO claim/ });
    await userEvent.click(within(pop).getByRole('button', { name: 'Check card' }));
    const dlg = await screen.findByRole('dialog', { name: 'Check a card' });
    expect(await within(dlg).findByLabelText('Winner name')).toHaveValue('Ear Worms');
    expect(within(dlg).getByText(`Table #${n}`)).toBeInTheDocument();
  });
});
