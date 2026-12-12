import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import Designer from './Designer';
import { db } from '../../db/db';
import { listCardSets, saveCardSet, savePool } from '../../db/repo';
import { generateCardSet } from '../../core/cards';
import { layout } from '../../test/fixtures';
import { catPool } from '../../test/fixtures';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('Save cards stores the set without going to print', async () => {
  await savePool(catPool());
  render(<MemoryRouter initialEntries={['/designer?pool=p1']}><Designer /></MemoryRouter>);
  const save = await screen.findByRole('button', { name: 'Save cards' });
  await waitFor(() => expect(save).toBeEnabled());
  await userEvent.click(save);
  await waitFor(async () => expect(await listCardSets()).toHaveLength(1));
  expect(await screen.findByText(/Saved 40 cards/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save cards' })).toBeInTheDocument();
});

test('several playlists: each becomes a column with one click and the set remembers them', async () => {
  const { song } = await import('../../test/fixtures');
  const mk = (id: string, name: string, base: number) => ({ id, name, songs: Array.from({ length: 6 }, (_, i) => song(base + i)), categories: [], createdAt: 0, updatedAt: 0 });
  for (const [i, n] of ['Rock', 'Pop', 'Country', 'Soul', 'Disco'].entries()) await savePool(mk(`p${i}`, n, i * 100));
  render(<MemoryRouter initialEntries={['/designer?pool=p0']}><Designer /></MemoryRouter>);
  for (const n of ['Pop', 'Country', 'Soul', 'Disco']) await userEvent.click(await screen.findByRole('checkbox', { name: new RegExp(`^${n}`) }));
  await userEvent.click(screen.getByRole('button', { name: 'One playlist per column' }));
  expect(screen.getByLabelText('Column 1 category')).toHaveValue('Rock');
  expect(screen.getByLabelText('Column 5 category')).toHaveValue('Disco');
  const save = screen.getByRole('button', { name: 'Save cards' });
  await waitFor(() => expect(save).toBeEnabled());
  await userEvent.click(save);
  await waitFor(async () => {
    const [set] = await listCardSets();
    expect(set.poolIds).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(set.layout.columnCategories).toEqual(['Rock', 'Pop', 'Country', 'Soul', 'Disco']);
  });
});

test('whole-card theme defaults to the whole playlist even if an empty category exists', async () => {
  const { flatPool } = await import('../../test/fixtures');
  await savePool({ ...flatPool(75), id: 'cr', name: 'Classic Rock', categories: ['Classic Rock'] });
  render(<MemoryRouter initialEntries={['/designer?pool=cr']}><Designer /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: /Whole-card theme/ }));
  const theme = screen.getByLabelText('Theme');
  expect(theme).toHaveDisplayValue('Whole playlist (75 songs)');
  expect(screen.getByRole('option', { name: 'Classic Rock (0 songs)' })).toBeInTheDocument();
  expect(screen.queryByText(/needs at least/)).toBeNull();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save cards' })).toBeEnabled());
});

test('change layout: designer opens filled in and rebuilds the same set', async () => {
  const { generateCardSet } = await import('../../core/cards');
  const { saveCardSet, getCardSet } = await import('../../db/repo');
  const { layout } = await import('../../test/fixtures');
  await savePool(catPool());
  const set = { ...generateCardSet(catPool(), layout(), { seed: 3, count: 12, startNumber: 1 }).set, id: 'cs', name: 'Gala' };
  await saveCardSet(set);
  render(<MemoryRouter initialEntries={['/designer?edit=cs']}><Designer /></MemoryRouter>);
  expect(await screen.findByText(/Changing the layout of “Gala”/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '3×3' }));
  const rebuild = screen.getByRole('button', { name: 'Rebuild cards' });
  await waitFor(() => expect(rebuild).toBeEnabled());
  window.confirm = () => true;
  await userEvent.click(rebuild);
  await waitFor(async () => {
    const s = (await getCardSet('cs'))!;
    expect(s.layout.size).toBe(3);
    expect(s.cards).toHaveLength(12);
    expect(s.name).toBe('Gala');
  });
  expect(await listCardSets()).toHaveLength(1);
});

test('changing the layout keeps songs that were removed from the set out', async () => {
  const { generateCardSet } = await import('../../core/cards');
  const { saveCardSet, getCardSet } = await import('../../db/repo');
  const { layout } = await import('../../test/fixtures');
  const pool = catPool();
  await savePool(pool);
  const made = generateCardSet(pool, layout(), { seed: 3, count: 12, startNumber: 1 }).set;
  const gone = pool.songs[0].id;
  await saveCardSet({ ...made, id: 'cs', name: 'Gala', songs: made.songs!.map((s) => (s.id === gone ? { ...s, excluded: true } : s)) });
  render(<MemoryRouter initialEntries={['/designer?edit=cs']}><Designer /></MemoryRouter>);
  const rebuild = await screen.findByRole('button', { name: 'Rebuild cards' });
  await waitFor(() => expect(rebuild).toBeEnabled());
  window.confirm = () => true;
  await userEvent.click(rebuild);
  await waitFor(async () => {
    const s = (await getCardSet('cs'))!;
    expect(s.cards.some((c) => c.cells.some((x) => x.kind === 'song' && x.songId === gone))).toBe(false);
    expect(s.songs!.find((x) => x.id === gone)!.excluded).toBe(true);
  });
});

test('with Clean songs only on, explicit songs stay off the cards', async () => {
  const { useClean } = await import('../../app/cleanStore');
  useClean.setState({ on: true });
  const p = catPool(20);
  p.songs = p.songs.map((s, i) => (i % 10 === 0 ? { ...s, explicit: true } : s));
  await savePool(p);
  render(<MemoryRouter initialEntries={['/designer?pool=p1']}><Designer /></MemoryRouter>);
  expect(await screen.findByText('Clean songs only: 10 explicit songs left off these cards.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Save cards' }));
  await waitFor(async () => expect(await listCardSets()).toHaveLength(1));
  const set = (await listCardSets())[0];
  const explicitIds = new Set(p.songs.filter((s) => s.explicit).map((s) => s.id));
  expect(set.cards.some((c) => c.cells.some((x) => x.kind === 'song' && explicitIds.has(x.songId)))).toBe(false);
  useClean.setState({ on: false });
});


test('leaving “Change layout” through the Cards menu starts a fresh page instead of staying in edit mode', async () => {
  await savePool(catPool());
  await saveCardSet({ ...generateCardSet(catPool(), layout(), { seed: 3, count: 10, startNumber: 1 }).set, id: 'cs', name: 'Gala' });
  render(<MemoryRouter initialEntries={['/designer?edit=cs']}><Link to="/designer">Cards</Link><Routes><Route path="/designer" element={<Designer />} /></Routes></MemoryRouter>);
  await screen.findByRole('button', { name: 'Rebuild cards' });
  await userEvent.click(screen.getByRole('link', { name: 'Cards' }));
  expect(await screen.findByRole('button', { name: 'Save cards' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Rebuild cards' })).toBeNull();
});

test('new card sets get a clear name you can change, and never the same name twice', async () => {
  await savePool(catPool());
  render(<MemoryRouter initialEntries={['/designer?pool=p1']}><Designer /></MemoryRouter>);
  const save = await screen.findByRole('button', { name: 'Save cards' });
  await waitFor(() => expect(save).toBeEnabled());
  expect(screen.getByLabelText('Card set name')).toHaveAttribute('placeholder', 'Test');
  await userEvent.click(save);
  await waitFor(async () => expect((await listCardSets()).map((s) => s.name)).toEqual(['Test']));
  await waitFor(() => expect(screen.getByLabelText('Card set name')).toHaveAttribute('placeholder', 'Test (2)'));
  await userEvent.type(screen.getByLabelText('Card set name'), 'Office party');
  await userEvent.click(screen.getByRole('button', { name: 'Save cards' }));
  await waitFor(async () => expect((await listCardSets()).map((s) => s.name).sort()).toEqual(['Office party', 'Test']));
});

test('unique set names', async () => {
  const { uniqueSetName } = await import('./Designer');
  expect(uniqueSetName('80s Hits', [])).toBe('80s Hits');
  expect(uniqueSetName('80s Hits', ['80s Hits', '80s Hits (2)'])).toBe('80s Hits (3)');
  expect(uniqueSetName('  ', [])).toBe('Bingo cards');
});

describe('deleting card sets', () => {
  const setup = async (status: 'live' | 'setup' | 'finished') => {
    const { saveGame } = await import('../../db/repo');
    const { DEFAULT_CLIP } = await import('../../core/clip');
    await savePool(catPool());
    await saveCardSet({ ...generateCardSet(catPool(), layout(), { seed: 3, count: 10, startNumber: 1 }).set, id: 'cs', name: 'Gala' });
    await saveGame({ id: 'g', name: 'Friday Bingo', createdAt: 1, pool: catPool(), cardSetId: 'cs', settings: DEFAULT_CLIP, callOrder: [], calls: [], rounds: [], status });
    render(<MemoryRouter initialEntries={['/designer?pool=p1']}><Designer /></MemoryRouter>);
  };

  test.each(['live', 'setup'] as const)('cards used by a %s game show a lock instead of delete', async (status) => {
    await setup(status);
    expect(await screen.findByLabelText('Gala can’t be deleted — in use by a game')).toHaveTextContent('In a game');
    expect(screen.queryByRole('button', { name: 'Delete Gala' })).toBeNull();
  });

  test('cards used only by finished games can still be deleted', async () => {
    window.confirm = () => true;
    await setup('finished');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Gala' }));
    await waitFor(async () => expect(await listCardSets()).toHaveLength(0));
  });

  test('the delete itself refuses while a game is unfinished, and says how to free the cards', async () => {
    const { deleteCardSet, CardSetInUseError } = await import('../../db/repo');
    await setup('live');
    const err = await deleteCardSet('cs').catch((e) => e);
    expect(err).toBeInstanceOf(CardSetInUseError);
    expect(err.message).toMatch(/in use by the game “Friday Bingo”.*Pick up where you left off/);
    expect(await listCardSets()).toHaveLength(1);
  });
});
