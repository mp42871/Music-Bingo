import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SetEditor from './SetEditor';
import Print from './Print';
import { db } from '../../db/db';
import { getCardSet, listCardSets, saveCardSet, saveGame } from '../../db/repo';
import { generateCardSet } from '../../core/cards';
import { DEFAULT_CLIP } from '../../core/clip';
import { DEFAULT_STYLE } from '../../core/style';
import { catPool, layout } from '../../test/fixtures';

const base = () => ({ ...generateCardSet(catPool(), layout(), { seed: 3, count: 10, startNumber: 1 }).set, id: 'cs', name: 'Gala', style: DEFAULT_STYLE });
const open = (path = '/sets/cs') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/sets/:id" element={<SetEditor />} /><Route path="/print/:setId" element={<Print />} /></Routes>
  </MemoryRouter>,
);

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

test('saving the look renames and restyles without touching the cards', async () => {
  const set = base();
  await saveCardSet(set);
  open();
  const name = await screen.findByLabelText('Set name');
  await userEvent.clear(name);
  await userEvent.type(name, 'Gala Night');
  await userEvent.clear(screen.getByLabelText('Title'));
  await userEvent.type(screen.getByLabelText('Title'), 'Charity Bingo');
  // no Save button needed: it saves a moment after you stop typing
  await waitFor(async () => {
    const s = (await getCardSet('cs'))!;
    expect(s.name).toBe('Gala Night');
    expect(s.style!.title).toBe('Charity Bingo');
    expect(s.cards).toEqual(set.cards);
  });
});

test('adding cards continues numbering and offers to print just those', async () => {
  await saveCardSet(base());
  open();
  const n = await screen.findByLabelText('How many cards to add');
  await userEvent.clear(n);
  await userEvent.type(n, '5');
  await userEvent.click(screen.getByRole('button', { name: 'Add cards' }));
  expect(await screen.findByText(/Added cards #0011–#0015/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Print only the new cards' })).toHaveAttribute('href', '/print/cs?cards=11-15');
  expect((await getCardSet('cs'))!.cards).toHaveLength(15);
});

test('removing a song reports changed cards', async () => {
  const set = base();
  await saveCardSet(set);
  open();
  const id = (set.cards[0].cells[0] as { songId: string }).songId;
  const title = set.songs!.find((s) => s.id === id)!.title;
  await userEvent.selectOptions(await screen.findByLabelText('Song to swap'), id);
  await userEvent.click(screen.getByRole('button', { name: 'Remove from cards' }));
  expect(await screen.findByText(new RegExp(`“${title}” is off the cards — \\d+ cards? changed`))).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Print only changed cards' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Reprint the phone QR poster' })).toHaveAttribute('href', '/print/cs?mode=poster');
});

test('swap buttons wait until it is known whether the set was used in a game', async () => {
  const repo = await import('../../db/repo');
  const spy = vi.spyOn(repo, 'listGames').mockReturnValue(new Promise(() => {}) as never);
  const set = base();
  await saveCardSet(set);
  open();
  await userEvent.selectOptions(await screen.findByLabelText('Song to swap'), (set.cards[0].cells[0] as { songId: string }).songId);
  expect(screen.getByRole('button', { name: 'Remove from cards' })).toBeDisabled();
  spy.mockRestore();
});

test('a set used in a game saves swaps as a new version', async () => {
  const set = base();
  await saveCardSet(set);
  await saveGame({ id: 'g', name: 'G', createdAt: 1, pool: catPool(), cardSetId: 'cs', settings: DEFAULT_CLIP, callOrder: [], calls: [], rounds: [], status: 'finished' });
  open();
  expect(await screen.findByText(/already been used in a game/)).toBeInTheDocument();
  const id = (set.cards[0].cells[0] as { songId: string }).songId;
  await userEvent.selectOptions(screen.getByLabelText('Song to swap'), id);
  await userEvent.click(screen.getByRole('button', { name: 'Remove from cards' }));
  await waitFor(async () => expect((await listCardSets()).map((s) => s.name).sort()).toEqual(['Gala', 'Gala v2']));
  expect((await getCardSet('cs'))!.cards).toEqual(set.cards);
});

test('print can show only some cards', async () => {
  await saveCardSet(base());
  render(<MemoryRouter initialEntries={['/print/cs?cards=2,4']}><Routes><Route path="/print/:setId" element={<Print />} /></Routes></MemoryRouter>);
  await screen.findByText(/Gala/);
  expect(document.querySelectorAll('[data-card]')).toHaveLength(2);
});

test('the "left out of future games" note only shows when it is true', async () => {
  const set = base();
  await saveCardSet({ ...set, songs: undefined });
  open();
  await screen.findByLabelText('Song to swap');
  expect(screen.queryByText(/left out of future games/)).toBeNull();
});

test('the song checklist leaves out removed songs', async () => {
  const set = base();
  const gone = set.songs![0];
  await saveCardSet({ ...set, songs: set.songs!.map((s) => (s.id === gone.id ? { ...s, excluded: true } : s)) });
  render(<MemoryRouter initialEntries={['/print/cs?mode=master']}><Routes><Route path="/print/:setId" element={<Print />} /></Routes></MemoryRouter>);
  await screen.findAllByText(/Song checklist/);
  expect(screen.queryByText(gone.title)).toBeNull();
  expect(screen.getByText(set.songs![1].title)).toBeInTheDocument();
});

test('theme buttons say which one is selected', async () => {
  await saveCardSet(base());
  open();
  expect(await screen.findByRole('button', { name: /Neon club/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /Retro vinyl/ })).toHaveAttribute('aria-pressed', 'false');
});

test('cut lines run only between cards, never along the paper edge', async () => {
  await saveCardSet({ ...base(), style: { ...DEFAULT_STYLE, perPage: 4, cutLines: true } });
  render(<MemoryRouter initialEntries={['/print/cs?cards=1-7']}><Routes><Route path="/print/:setId" element={<Print />} /></Routes></MemoryRouter>);
  await screen.findByText(/Gala/);
  const slots = [...document.querySelectorAll('.slot')];
  const lines = slots.map((s) => `${s.hasAttribute('data-cut-right') ? 'R' : '-'}${s.hasAttribute('data-cut-below') ? 'B' : '-'}`);
  // page 1: 2×2 full; page 2: three cards (top row full, one below-left)
  expect(lines).toEqual(['RB', '-B', 'R-', '--', 'RB', '--', '--']);
});

test('printed cards can leave off the card number and the QR code', async () => {
  await saveCardSet({ ...base(), style: { ...DEFAULT_STYLE, hideNumber: true, hideQr: true } });
  render(<MemoryRouter initialEntries={['/print/cs?cards=1-2']}><Routes><Route path="/print/:setId" element={<Print />} /></Routes></MemoryRouter>);
  await screen.findByText(/Gala/);
  expect(document.querySelectorAll('.bc-num')).toHaveLength(0);
  expect(document.querySelectorAll('.bc-qr')).toHaveLength(0);
});

test('by default printed cards show the number and QR code', async () => {
  await saveCardSet(base());
  render(<MemoryRouter initialEntries={['/print/cs?cards=1-2']}><Routes><Route path="/print/:setId" element={<Print />} /></Routes></MemoryRouter>);
  await screen.findByText(/Gala/);
  expect(document.querySelectorAll('.bc-num')).toHaveLength(2);
  await waitFor(() => expect(document.querySelectorAll('.bc-qr')).toHaveLength(2));
});

test('the look settings have Card number and QR code switches', async () => {
  await saveCardSet(base());
  open();
  const num = await screen.findByRole('checkbox', { name: 'Card number' });
  expect(num).toBeChecked();
  await userEvent.click(num);
  expect(await screen.findByText(/Without card numbers you can’t check a claim by number/)).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'QR code' })).toBeChecked();
});


test('changing the look is saved by itself, so Print shows what the preview shows', async () => {
  await saveCardSet(base());
  open();
  await userEvent.clear(await screen.findByLabelText('Title'));
  await userEvent.type(screen.getByLabelText('Title'), 'Spring Fling');
  expect(await screen.findByText(/Saved ✓/, undefined, { timeout: 3000 })).toBeInTheDocument();
  expect((await getCardSet('cs'))!.style!.title).toBe('Spring Fling');
});

test('swapping songs on a set used in a game moves you to the new version, so a second swap builds on the first', async () => {
  const set = base();
  await saveCardSet(set);
  await saveGame({ id: 'g', name: 'G', createdAt: 1, pool: catPool(), cardSetId: 'cs', settings: DEFAULT_CLIP, callOrder: [], calls: [], rounds: [], status: 'finished' });
  render(
    <MemoryRouter initialEntries={['/sets/cs']}>
      <Routes><Route path="/sets/:id" element={<SetEditor />} /></Routes>
    </MemoryRouter>,
  );
  const pick = async () => {
    const sel = await screen.findByLabelText('Song to swap');
    await waitFor(() => expect(sel.querySelectorAll('option').length).toBeGreaterThan(2));
    const opt = sel.querySelectorAll('option')[1] as HTMLOptionElement;
    await userEvent.selectOptions(sel, opt.value);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove from cards' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Remove from cards' }));
    return opt.value;
  };
  const first = await pick();
  expect(await screen.findByText(/saved as a new set “Gala v2” \(you’re now editing it\)/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText(/^Gala v2 ·/)).toBeInTheDocument());
  const second = await pick();
  await waitFor(async () => expect((await listCardSets()).map((s) => s.name).sort()).toEqual(['Gala', 'Gala v2']));
  const v2 = (await listCardSets()).find((s) => s.name === 'Gala v2')!;
  const onCards = new Set(v2.cards.flatMap((c) => c.cells.flatMap((x) => (x.kind === 'song' ? [x.songId] : []))));
  expect(onCards.has(first)).toBe(false); // the first swap is still there
  expect(onCards.has(second)).toBe(false);
  expect((await getCardSet('cs'))!.cards).toEqual(set.cards); // the played set never changes
});

test('Back on the print page returns to where you came from', async () => {
  await saveCardSet(base());
  open();
  await userEvent.click(await screen.findByRole('link', { name: 'Print all' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
  expect(await screen.findByLabelText('Set name')).toBeInTheDocument(); // back on the card editor, not the designer
});
