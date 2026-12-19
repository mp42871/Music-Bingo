import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import History from './History';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { DEFAULT_CLIP } from '../../core/clip';
import type { Game } from '../../core/types';
import { catPool } from '../../test/fixtures';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

const pool = catPool();
const game = (over: Partial<Game> = {}): Game => ({
  id: 'g1', name: 'Friday', createdAt: 1, pool, cardSetId: 'cs1', settings: DEFAULT_CLIP,
  callOrder: pool.songs.map((s) => s.id), calls: [], rounds: [{ patternId: 'line', winners: [], startCall: 0, endCall: 0 }], status: 'finished', ...over,
});

test('a finished game shows its Bingo Wrapped awards', async () => {
  await repo.saveGame(game({ wrapped: { at: 1, awards: [{ id: 'trigger', emoji: '🚨', title: 'Trigger-Happy', names: ['Jordan', 'Sam'], cards: [5, 6], detail: 'Called BINGO too soon 2 times' }] } }));
  render(<MemoryRouter initialEntries={['/history?game=g1']}><History /></MemoryRouter>);
  expect(await screen.findByTestId('history-wrapped')).toHaveTextContent('🚨 Trigger-Happy — Jordan & Sam · Called BINGO too soon 2 times');
});

test('a game without awards shows no Bingo Wrapped section', async () => {
  await repo.saveGame(game());
  render(<MemoryRouter initialEntries={['/history?game=g1']}><History /></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Friday' })).toBeInTheDocument();
  expect(screen.queryByTestId('history-wrapped')).not.toBeInTheDocument();
});

test('table games show tables as winners', async () => {
  await repo.saveGame(game({ tables: { size: 7 }, rounds: [{ patternId: 'line', winners: [{ cardNumber: 5123, name: 'Ear Worms', atCall: 9 }], startCall: 0, endCall: 9 }] }));
  render(<MemoryRouter initialEntries={['/history?game=g1']}><History /></MemoryRouter>);
  const winner = await screen.findByText('Ear Worms');
  expect(winner.closest('li')).toHaveTextContent('Ear Worms (table #5123)');
  expect(screen.getByRole('button', { name: /Friday/ })).toHaveTextContent('Table vs Table');
});
