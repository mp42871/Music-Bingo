import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Remote from './Remote';
import { createFakeBackend } from '../../live/fake';
import { setLiveBackend } from '../../live/config';
import type { RemoteCmd, RemoteLink, RemoteMsg, RemoteState } from '../../live/remote';

const STATE: RemoteState = {
  title: 'Friday', round: 2, pattern: 'Four corners', callNumber: 12, total: 40, phase: 'playing',
  song: { title: 'Dancing Queen', artist: 'ABBA' }, hidden: false, leftMs: 23_000, ticking: true, inBreak: false,
  volume: 70, muted: false, ducked: false, hints: { shown: 1, max: 3 },
  claims: [{ id: 'c9', cardNumber: 7, name: 'Sam', valid: true, atCall: 11, missing: 0 }],
  winners: [{ cardNumber: 3, name: 'Ann' }],
};

let fake: ReturnType<typeof createFakeBackend>;
let dj: RemoteLink;
let cmds: RemoteCmd[];
let state: RemoteState;

beforeEach(() => {
  fake = createFakeBackend();
  setLiveBackend(fake);
  cmds = [];
  state = STATE;
  // A pretend DJ screen on the same link: answers hello with the state.
  dj = fake.remote('abc', (m: RemoteMsg) => {
    if (m.k !== 'cmd') return;
    cmds.push(m.cmd);
    if (m.cmd.t === 'hello') queueMicrotask(() => dj.send({ k: 'state', state }));
  });
});
afterEach(() => { dj.close(); setLiveBackend(undefined); vi.useRealTimers(); });

const open = () => render(<MemoryRouter initialEntries={['/remote/abc?p=x']}><Routes><Route path="/remote/:secret" element={<Remote />} /></Routes></MemoryRouter>);
const sent = () => cmds.filter((c) => c.t !== 'hello');

test('says hello and shows the game, the song and time left', async () => {
  open();
  expect(await screen.findByRole('heading', { name: 'Friday' })).toBeInTheDocument();
  expect(cmds[0]).toEqual({ t: 'hello' });
  expect(screen.getByText(/Round 2 · Four corners/)).toBeInTheDocument();
  expect(screen.getByText('Song 12 of 40')).toBeInTheDocument();
  expect(screen.getByText('Dancing Queen')).toBeInTheDocument();
  expect(screen.getByText('ABBA')).toBeInTheDocument();
  expect(screen.getByText('0:23')).toBeInTheDocument();
  expect(screen.getByText(/🏆 #0003 Ann/)).toBeInTheDocument();
});

test('every button sends its command to the DJ screen', async () => {
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  for (const name of ['Pause', 'Next song', 'Previous song', 'Back 10 seconds', 'Forward 10 seconds', 'Replay last song', 'Talk over', 'Mute', 'Volume down', 'Volume up', 'Give a hint (1/3)']) {
    await userEvent.click(screen.getByRole('button', { name }));
  }
  expect(sent()).toEqual([
    { t: 'toggle' }, { t: 'next' }, { t: 'prev' }, { t: 'seek', ms: -10000 }, { t: 'seek', ms: 10000 }, { t: 'replay' },
    { t: 'duck' }, { t: 'mute' }, { t: 'volume', delta: -5 }, { t: 'volume', delta: 5 }, { t: 'hint' },
  ]);
});

test('a hidden title stays covered until tapped', async () => {
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  act(() => dj.send({ k: 'state', state: { ...STATE, hidden: true } }));
  expect(screen.queryByText('Dancing Queen')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Tap to show the song' }));
  expect(screen.getByText('Dancing Queen')).toBeInTheDocument();
  // The next song starts covered again.
  act(() => dj.send({ k: 'state', state: { ...STATE, hidden: true, song: { title: 'Hey Ya', artist: 'OutKast' } } }));
  expect(screen.queryByText('Hey Ya')).toBeNull();
});

test('a song you play yourself gets a Played button instead of Pause', async () => {
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  act(() => dj.send({ k: 'state', state: { ...STATE, phase: 'manual' } }));
  await userEvent.click(screen.getByRole('button', { name: 'Played' }));
  expect(sent()).toEqual([{ t: 'toggle' }]);
});

test('checking a card shows the answer, and Record winner sends the name', async () => {
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  await userEvent.type(screen.getByLabelText('Card number'), '42');
  await userEvent.click(screen.getByRole('button', { name: 'Check' }));
  const check = sent()[0] as Extract<RemoteCmd, { t: 'check' }>;
  expect(check).toMatchObject({ t: 'check', card: 42 });
  act(() => dj.send({ k: 'reply', reply: { id: 'someone-else', kind: 'check', card: 42, found: false } }));
  expect(screen.queryByText(/isn’t in this game/)).toBeNull();
  act(() => dj.send({ k: 'reply', reply: { id: check.id, kind: 'check', card: 42, found: true, valid: true, atCall: 14, song: 'Hey Ya — OutKast', missing: 0 } }));
  const box = within(screen.getByRole('region', { name: 'Check a card' }));
  expect(box.getByText('VALID ✓')).toBeInTheDocument();
  expect(box.getByText(/on song 14: Hey Ya — OutKast/)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Winner’s name'), 'Lee');
  await userEvent.click(screen.getByRole('button', { name: 'Record winner' }));
  expect(sent()[1]).toMatchObject({ t: 'record', card: 42, name: 'Lee' });
  const rec = sent()[1] as Extract<RemoteCmd, { t: 'record' }>;
  act(() => dj.send({ k: 'reply', reply: { id: rec.id, kind: 'record', card: 42, ok: true, message: 'Recorded #0042 (Lee) as a winner.' } }));
  expect(screen.getByText('Recorded #0042 (Lee) as a winner.')).toBeInTheDocument();
});

test('a card without bingo says how many it still needs', async () => {
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  await userEvent.click(screen.getByRole('button', { name: 'Check card #0007' }));
  const check = sent()[0] as Extract<RemoteCmd, { t: 'check' }>;
  expect(check).toMatchObject({ t: 'check', card: 7 });
  act(() => dj.send({ k: 'reply', reply: { id: check.id, kind: 'check', card: 7, found: true, valid: false, atCall: null, missing: 2 } }));
  const box = within(screen.getByRole('region', { name: 'Check a card' }));
  expect(box.getByText('NOT YET')).toBeInTheDocument();
  expect(box.getByText(/needs 2 more/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Record winner' })).toBeNull();
});

test('warns when the DJ screen goes quiet, and stops when the game ends', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  expect(screen.queryByRole('alert')).toBeNull();
  await act(async () => { vi.advanceTimersByTime(11_000); });
  expect(screen.getByRole('alert')).toHaveTextContent(/No contact with the DJ screen/);
  act(() => dj.send({ k: 'ended', why: 'finished' }));
  expect(screen.getByText('This game has ended.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next song' })).toBeNull();
});

test('a link switched off on the DJ screen says so', async () => {
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  act(() => dj.send({ k: 'ended', why: 'replaced' }));
  expect(screen.getByText(/switched off on the DJ screen/)).toBeInTheDocument();
});

test('with a winner and a round planned, Start round N starts it', async () => {
  state = { ...STATE, round: 1, pattern: 'Single line', next: 'Four corners' };
  open();
  await userEvent.click(await screen.findByRole('button', { name: 'Start round 2: Four corners' }));
  expect(sent()).toEqual([{ t: 'nextRound' }]);
});

test('no Start round button without a winner or a planned round', async () => {
  state = { ...STATE, round: 1, winners: [], next: 'Four corners' };
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  expect(screen.queryByRole('button', { name: /Start round/ })).toBeNull();
  cleanup();
  state = { ...STATE, round: 1 };
  open();
  await screen.findByRole('heading', { name: 'Friday' });
  expect(screen.queryByRole('button', { name: /Start round/ })).toBeNull();
});
