import { act, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TablePlay, setTablePollMs, tableApi, type TableApi } from './TablePlay';
import { createFakeBackend } from '../../live/fake';
import { liveDef } from '../../game/phoneLink';
import { generateCardSet } from '../../core/cards';
import { tableSet } from '../../core/tables';
import type { PhoneDef } from '../../core/phone';
import { catPool, layout } from '../../test/fixtures';

let fake: ReturnType<typeof createFakeBackend>;
let code: string;
let def: PhoneDef;

beforeEach(async () => {
  localStorage.clear();
  setTablePollMs(50);
  fake = createFakeBackend();
  const set = generateCardSet(catPool(), layout(), { seed: 4, count: 3, startNumber: 1 }).set;
  def = { ...liveDef(tableSet({ ...set, style: undefined }, 6)), tables: true };
  code = await fake.publish('Party Bingo', def);
});
afterEach(() => setTablePollMs(5000));

const api = (device: string, over: Partial<TableApi> = {}): TableApi => ({ ...tableApi(fake, code, device), ...over });
/** A phone: its own screen area and saved state. */
function phone(device: string, over: Partial<TableApi> = {}) {
  const { container, unmount } = render(<TablePlay def={def} storageKey={`mb.join.${code}.${device}`} api={api(device, over)} />);
  return { ui: within(container as HTMLElement), unmount };
}
async function startTable(ui: ReturnType<typeof within>, table = 'Ear Worms') {
  await userEvent.type(ui.getByLabelText('Table name'), table);
  await userEvent.click(ui.getByRole('button', { name: 'Start a table' }));
  await ui.findByRole('grid');
}
const cell = (ui: ReturnType<typeof within>, i: number) => ui.getAllByRole('gridcell')[i];

test('the lobby lists tables with who’s at them and full tables can’t be picked', async () => {
  const a = await fake.startTable(code, 'Ear Worms', 'Sam', 'x1');
  await fake.joinTable(code, a, 'Alex', 'x2');
  const b = await fake.startTable(code, 'Full House', '', 'y1');
  for (let i = 2; i <= 6; i++) await fake.joinTable(code, b, '', `y${i}`);
  const { ui } = phone('d1');
  const list = await ui.findByRole('list', { name: 'Tables' });
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
  const [ear, full] = within(list).getAllByRole('listitem');
  expect(ear).toHaveTextContent('Ear Worms');
  expect(ear).toHaveTextContent('Sam, Alex');
  expect(ear).toHaveTextContent('2 of 6');
  expect(within(ear).getByRole('button', { name: 'Join Ear Worms' })).toBeEnabled();
  expect(within(full).getByRole('button', { name: 'Join Full House' })).toBeDisabled();
});

test('starting a table shows its board', async () => {
  const { ui } = phone('d1');
  await startTable(ui);
  expect(ui.getAllByRole('gridcell')).toHaveLength(36);
  expect(ui.getByRole('heading', { name: 'Ear Worms' })).toBeInTheDocument();
  expect(ui.getByTestId('table-number').textContent).toMatch(/^#\d{4}$/);
});

test('a taken name says so', async () => {
  await fake.startTable(code, 'Ear Worms', '', 'x1');
  const { ui } = phone('d1');
  await userEvent.type(ui.getByLabelText('Table name'), 'ear worms');
  await userEvent.click(ui.getByRole('button', { name: 'Start a table' }));
  expect(await ui.findByText('That name’s taken — join it, or pick another.')).toBeInTheDocument();
});

test('a tap shows on a teammate’s phone', async () => {
  const p1 = phone('d1');
  await startTable(p1.ui);
  const p2 = phone('d2');
  await userEvent.click(await p2.ui.findByRole('button', { name: 'Join Ear Worms' }));
  await p2.ui.findByRole('grid');
  await userEvent.click(cell(p1.ui, 4));
  await waitFor(() => expect(cell(p2.ui, 4)).toHaveAttribute('data-marked', 'true'));
});

test('Undo takes back this phone’s last tap only', async () => {
  const p1 = phone('d1');
  await startTable(p1.ui);
  const p2 = phone('d2');
  await userEvent.click(await p2.ui.findByRole('button', { name: 'Join Ear Worms' }));
  await p2.ui.findByRole('grid');
  await userEvent.click(cell(p2.ui, 1));
  await waitFor(() => expect(cell(p1.ui, 1)).toHaveAttribute('data-marked', 'true'));
  await userEvent.click(cell(p1.ui, 2));
  await userEvent.click(p1.ui.getByRole('button', { name: 'Undo' }));
  expect(cell(p1.ui, 2)).toHaveAttribute('data-marked', 'false');
  expect(cell(p1.ui, 1)).toHaveAttribute('data-marked', 'true');
  await waitFor(async () => expect(await fake.tableMarks(code, (await fake.tables(code))[0].number)).toEqual([1]));
});

test('Clear card clears the board for everyone at the table', async () => {
  const p1 = phone('d1');
  await startTable(p1.ui);
  const p2 = phone('d2');
  await userEvent.click(await p2.ui.findByRole('button', { name: 'Join Ear Worms' }));
  await p2.ui.findByRole('grid');
  await userEvent.click(cell(p1.ui, 0));
  await waitFor(() => expect(cell(p2.ui, 0)).toHaveAttribute('data-marked', 'true'));
  const asked: string[] = [];
  window.confirm = (m?: string) => { asked.push(m ?? ''); return true; };
  await userEvent.click(p2.ui.getByRole('button', { name: 'Clear card' }));
  expect(asked).toEqual(['Clear the board for everyone at this table?']);
  await waitFor(() => expect(cell(p1.ui, 0)).toHaveAttribute('data-marked', 'false'));
});

test('BINGO sends the table’s claim and waits 10 seconds', async () => {
  const { ui } = phone('d1');
  await startTable(ui);
  await userEvent.click(cell(ui, 3));
  await userEvent.click(ui.getByRole('button', { name: 'BINGO!' }));
  const n = (await fake.tables(code))[0].number;
  await waitFor(() => expect(fake.claims).toEqual([expect.objectContaining({ cardNumber: n, name: 'Ear Worms', marks: [3] })]));
  expect(ui.getByRole('button', { name: 'BINGO!' })).toBeDisabled();
  expect(ui.getByText(`Sent! The host is checking table #${n}.`)).toBeInTheDocument();
});

test('Leave table goes back to the list', async () => {
  const { ui } = phone('d1');
  await startTable(ui);
  await userEvent.click(ui.getByRole('button', { name: 'Leave table' }));
  expect(await ui.findByRole('button', { name: 'Start a table' })).toBeInTheDocument();
  await waitFor(async () => expect((await fake.tables(code))[0].seats).toBe(0));
});

test('a re-read replaces the phone’s board with the saved one', async () => {
  // No pushed changes, and this phone's taps never reach the server: only the re-read can put it right.
  // Reads wait until the tap has been seen on screen, so a quick re-read can't replace it before the first check.
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const { ui } = phone('d1', { watch: () => () => {}, mark: async () => {}, marks: async (n) => { await gate; return fake.tableMarks(code, n); } });
  await startTable(ui);
  await userEvent.click(cell(ui, 7));
  expect(cell(ui, 7)).toHaveAttribute('data-marked', 'true');
  const n = (await fake.tables(code))[0].number;
  await fake.joinTable(code, n, '', 'd2');
  await fake.markTable(code, n, 9, true, {}, 'd2');
  release();
  await waitFor(() => expect(cell(ui, 9)).toHaveAttribute('data-marked', 'true'));
  expect(cell(ui, 7)).toHaveAttribute('data-marked', 'false');
});

test('waking up re-reads the board', async () => {
  setTablePollMs(100_000);
  const { ui } = phone('d1', { watch: () => () => {} });
  await startTable(ui);
  const n = (await fake.tables(code))[0].number;
  await fake.joinTable(code, n, '', 'd2');
  await fake.markTable(code, n, 11, true, {}, 'd2');
  expect(cell(ui, 11)).toHaveAttribute('data-marked', 'false');
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await waitFor(() => expect(cell(ui, 11)).toHaveAttribute('data-marked', 'true'));
});

test('a reload goes straight back to the table', async () => {
  const first = phone('d1');
  await startTable(first.ui);
  await userEvent.click(cell(first.ui, 5));
  first.unmount();
  const again = phone('d1');
  await again.ui.findByRole('grid');
  await waitFor(() => expect(cell(again.ui, 5)).toHaveAttribute('data-marked', 'true'));
  expect(again.ui.getByRole('heading', { name: 'Ear Worms' })).toBeInTheDocument();
});

test('BINGO waits until the table’s board makes the round’s pattern', async () => {
  const { container } = render(<TablePlay def={def} extra={{ round: { n: 1, name: 'Single line', pattern: 'line' } }} storageKey={`mb.join.${code}.d1`} api={api('d1')} />);
  const ui = within(container as HTMLElement);
  await startTable(ui);
  const bingo = ui.getByRole('button', { name: 'BINGO!' });
  expect(bingo).toBeDisabled();
  expect(ui.getByText('Mark this round’s pattern (Single line) to call BINGO.')).toBeInTheDocument();
  for (const i of [0, 1, 2, 3, 4]) await userEvent.click(cell(ui, i));
  expect(bingo).toBeDisabled(); // 6×6: a line is six squares
  // A teammate marks the last square of the top row.
  const n = (await fake.tables(code))[0].number;
  await fake.joinTable(code, n, '', 'd2');
  await act(async () => { await fake.markTable(code, n, 5, true, {}, 'd2'); });
  await waitFor(() => expect(bingo).toBeEnabled());
});
