import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Home from './Home';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { DEFAULT_CLIP } from '../../core/clip';
import type { Game } from '../../core/types';
import { catPool } from '../../test/fixtures';

const game = (id: string, status: Game['status'] = 'live'): Game => ({
  id, name: `Game ${id}`, createdAt: Number(id.replace(/\D/g, '')) || 1, pool: catPool(1), cardSetId: 'cs', settings: DEFAULT_CLIP,
  callOrder: [], calls: [], rounds: [], status,
});

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('a game can be cleared from "Pick up where you left off" and stays in history as finished', async () => {
  await repo.saveGame(game('g1'));
  await repo.saveGame(game('g2'));
  render(<MemoryRouter><Home /></MemoryRouter>);
  const section = await screen.findByRole('region', { name: 'Pick up where you left off' });
  await userEvent.click(within(section).getByRole('button', { name: 'Clear Game g1' }));
  await waitFor(() => expect(within(section).queryByText('Game g1')).toBeNull());
  expect((await repo.getGame('g1'))!.status).toBe('finished');
  expect(within(section).getByText('Game g2')).toBeInTheDocument();
});

test('Clear all ends every unfinished game', async () => {
  await repo.saveGame(game('g1'));
  await repo.saveGame(game('g2'));
  window.confirm = () => true;
  render(<MemoryRouter><Home /></MemoryRouter>);
  const section = await screen.findByRole('region', { name: 'Pick up where you left off' });
  await userEvent.click(within(section).getByRole('button', { name: 'Clear all' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Pick up where you left off' })).toBeNull());
  expect((await repo.listGames()).every((g) => g.status === 'finished')).toBe(true);
});

test('without a Spotify Client ID, home points to setup', async () => {
  const { useSpotify } = await import('../../app/spotifyStore');
  useSpotify.setState({ clientId: '', connected: false });
  render(<MemoryRouter><Home /></MemoryRouter>);
  expect(await screen.findByText(/connect your own Spotify/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Set up music' })).toHaveAttribute('href', '/settings');
});

test('aiming for the first bingo when starting a game hands the target to the DJ screen’s Game plan', async () => {
  const { generateCardSet } = await import('../../core/cards');
  const { layout } = await import('../../test/fixtures');
  await repo.saveCardSet({ ...generateCardSet(catPool(), layout(), { seed: 2, count: 20, startNumber: 1 }).set, id: 'cs', name: 'Gala' });
  render(<MemoryRouter><Home /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('checkbox', { name: /Aim for the first bingo around song/ }));
  const n = screen.getByLabelText('First bingo around song');
  await userEvent.clear(n);
  await userEvent.type(n, '18');
  await userEvent.click(screen.getByRole('button', { name: 'Open the DJ console' }));
  await waitFor(async () => expect((await repo.listGames())[0]?.firstBingoAt).toBe(18));
});

async function withCardSet() {
  const { generateCardSet } = await import('../../core/cards');
  const { layout } = await import('../../test/fixtures');
  await repo.saveCardSet({ ...generateCardSet(catPool(), layout(), { seed: 2, count: 20, startNumber: 1 }).set, id: 'cs', name: 'Gala' });
}

test('plans the rounds and starts the game with them', async () => {
  await withCardSet();
  render(<MemoryRouter><Home /></MemoryRouter>);
  const rounds = await screen.findByRole('group', { name: 'Rounds' });
  expect(within(rounds).getByLabelText('Round 1 pattern')).toHaveDisplayValue('Single line');
  expect(within(rounds).queryByLabelText('Round 1 cards')).toBeNull();
  await userEvent.click(within(rounds).getByRole('button', { name: 'Add a round' }));
  await userEvent.click(within(rounds).getByRole('button', { name: 'Add a round' }));
  await userEvent.selectOptions(within(rounds).getByLabelText('Round 2 pattern'), 'Four corners');
  await userEvent.selectOptions(within(rounds).getByLabelText('Round 2 cards'), 'Clear cards');
  await userEvent.selectOptions(within(rounds).getByLabelText('Round 3 pattern'), 'Blackout (full card)');
  expect(within(rounds).getByLabelText('Round 3 cards')).toHaveDisplayValue('Keep marks');
  await userEvent.click(screen.getByRole('button', { name: 'Open the DJ console' }));
  const want = [{ patternId: 'line' }, { patternId: 'fourCorners', clear: true }, { patternId: 'blackout' }];
  await waitFor(async () => expect((await repo.listGames())[0]?.roundPlan).toEqual(want));
  const g = (await repo.listGames())[0];
  expect(g.rounds).toHaveLength(1);
  expect(g.rounds[0].patternId).toBe('line');
  expect(g.rounds[0].clear).toBeUndefined();
  expect(await repo.getSetting('roundPlan', [])).toEqual(want);
});

test('the last plan is the default', async () => {
  await withCardSet();
  await repo.setSetting('roundPlan', [{ patternId: 'x' }, { patternId: 'blackout', clear: true }]);
  render(<MemoryRouter><Home /></MemoryRouter>);
  const rounds = await screen.findByRole('group', { name: 'Rounds' });
  await waitFor(() => expect(within(rounds).getByLabelText('Round 1 pattern')).toHaveDisplayValue('Letter X'));
  expect(within(rounds).getByLabelText('Round 2 pattern')).toHaveDisplayValue('Blackout (full card)');
  expect(within(rounds).getByLabelText('Round 2 cards')).toHaveDisplayValue('Clear cards');
});

test('a custom first round keeps its squares', async () => {
  await withCardSet();
  render(<MemoryRouter><Home /></MemoryRouter>);
  const rounds = await screen.findByRole('group', { name: 'Rounds' });
  await userEvent.selectOptions(within(rounds).getByLabelText('Round 1 pattern'), 'Custom pattern');
  await userEvent.click(within(rounds).getByRole('button', { name: 'Cell 1' }));
  await userEvent.click(screen.getByRole('button', { name: 'Open the DJ console' }));
  await waitFor(async () => expect((await repo.listGames())[0]?.rounds[0]).toMatchObject({ patternId: 'custom', customMask: [0] }));
});
