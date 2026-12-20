import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Join from './Join';
import { createFakeBackend } from '../../live/fake';
import { setLiveBackend } from '../../live/config';
import { liveDef } from '../../game/phoneLink';
import { generateCardSet } from '../../core/cards';
import { catPool, layout } from '../../test/fixtures';

let fake: ReturnType<typeof createFakeBackend>;
let code: string;

beforeEach(async () => {
  localStorage.clear();
  fake = createFakeBackend();
  setLiveBackend(fake);
  const set = generateCardSet(catPool(), layout(), { seed: 4, count: 10, startNumber: 1 }).set;
  code = await fake.publish('Party Bingo', liveDef({ ...set, style: undefined }));
});
afterEach(() => setLiveBackend(undefined));

const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}><Routes><Route path="/join" element={<Join />} /><Route path="/join/:code" element={<Join />} /></Routes></MemoryRouter>,
);

test('typing the code opens the game', async () => {
  open('/join');
  await userEvent.type(screen.getByLabelText('Game code'), code);
  await userEvent.click(screen.getByRole('button', { name: 'Join' }));
  expect(await screen.findByText('Party Bingo')).toBeInTheDocument();
});

test('a random card gets an unused phone number and is registered', async () => {
  open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  const n = Number((await screen.findByTestId('card-number')).textContent!.replace(/\D/g, ''));
  expect(n).toBeGreaterThanOrEqual(5000);
  expect(fake.players).toEqual([expect.objectContaining({ code, cardNumber: n })]);
});

test('picking a paper card number shows that card', async () => {
  open(`/join/${code}`);
  await userEvent.type(await screen.findByLabelText('Card number'), '7');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  expect(await screen.findByTestId('card-number')).toHaveTextContent('#0007');
});

test('daub, undo and clear', async () => {
  open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  const cells = await screen.findAllByRole('gridcell');
  await userEvent.click(cells[0]);
  await userEvent.click(cells[1]);
  expect(cells[0]).toHaveAttribute('data-marked', 'true');
  expect(cells[1]).toHaveAttribute('data-marked', 'true');
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getAllByRole('gridcell')[1]).toHaveAttribute('data-marked', 'false');
  expect(screen.getAllByRole('gridcell')[0]).toHaveAttribute('data-marked', 'true');
  window.confirm = () => true;
  await userEvent.click(screen.getByRole('button', { name: 'Clear card' }));
  expect(screen.getAllByRole('gridcell')[0]).toHaveAttribute('data-marked', 'false');
  expect(screen.getAllByRole('gridcell')[12]).toHaveAttribute('data-marked', 'true'); // free square stays
});

test('several cards in tabs, and daubs survive a reload', async () => {
  const { unmount } = open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  await userEvent.click((await screen.findAllByRole('gridcell'))[0]);
  await userEvent.click(screen.getByRole('button', { name: '+ Add a card' }));
  await userEvent.type(await screen.findByLabelText('Card number'), '3');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  const tabs = within(screen.getByRole('tablist', { name: 'Your cards' })).getAllByRole('tab');
  expect(tabs).toHaveLength(2);
  unmount();
  open(`/join/${code}`);
  const again = within(await screen.findByRole('tablist', { name: 'Your cards' })).getAllByRole('tab');
  await userEvent.click(again[0]);
  expect((await screen.findAllByRole('gridcell'))[0]).toHaveAttribute('data-marked', 'true');
});

test('BINGO sends a claim for the shown card', async () => {
  open(`/join/${code}`);
  await userEvent.type(await screen.findByLabelText('Your first name (optional)'), 'Sam');
  await userEvent.click(screen.getByRole('button', { name: 'Give me a random card' }));
  const n = Number((await screen.findByTestId('card-number')).textContent!.replace(/\D/g, ''));
  await userEvent.click(screen.getByRole('button', { name: 'BINGO!' }));
  await waitFor(() => expect(fake.claims).toEqual([expect.objectContaining({ cardNumber: n, name: 'Sam' })]));
  expect(screen.getByText(/the host is checking card/i)).toBeInTheDocument();
});

test('an unknown code says so', async () => {
  open('/join/0000');
  expect(await screen.findByText(/No game with code 0000/)).toBeInTheDocument();
});

test('a number outside the printed cards is refused with the real range', async () => {
  open(`/join/${code}`);
  await userEvent.type(await screen.findByLabelText('Card number'), '42');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Card #0042 isn’t in this game. The paper cards are #0001–#0010.');
  expect(fake.players).toEqual([]);
  await userEvent.clear(screen.getByLabelText('Card number'));
  await userEvent.type(screen.getByLabelText('Card number'), '6000');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/phone cards/);
});

test('a card another phone already holds is refused; the same phone can come back to it', async () => {
  await fake.join(code, 3, 'Ann', 'someone-else');
  open(`/join/${code}`);
  await userEvent.type(await screen.findByLabelText('Card number'), '3');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Card #0003 is already being played on another phone.');
  await userEvent.clear(screen.getByLabelText('Card number'));
  await userEvent.type(screen.getByLabelText('Card number'), '4');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  expect(await screen.findByTestId('card-number')).toHaveTextContent('#0004');
  localStorage.removeItem(`mb.join.${code}`); // cards forgotten, but the phone is the same
  cleanup();
  open(`/join/${code}`);
  await userEvent.type(await screen.findByLabelText('Card number'), '4');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  expect(await screen.findByTestId('card-number')).toHaveTextContent('#0004');
});

test('remove a card frees it; start over clears this phone and goes back to picking', async () => {
  window.confirm = () => true;
  open(`/join/${code}`);
  await userEvent.type(await screen.findByLabelText('Card number'), '5');
  await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
  await userEvent.click(screen.getByRole('button', { name: '+ Add a card' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  expect(fake.players).toHaveLength(2);
  await userEvent.click(screen.getByRole('button', { name: 'Remove this card' }));
  await waitFor(() => expect(fake.players.map((p) => p.cardNumber)).toEqual([5]));
  expect(within(screen.getByRole('tablist', { name: 'Your cards' })).getAllByRole('tab')).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
  expect(await screen.findByRole('button', { name: 'Give me a random card' })).toBeInTheDocument();
  await waitFor(() => expect(fake.players).toEqual([]));
  cleanup();
  open(`/join/${code}`); // scanning the QR again starts fresh
  expect(await screen.findByRole('button', { name: 'Give me a random card' })).toBeInTheDocument();
});

test('only the phone holding a card can claim BINGO with it', async () => {
  await fake.join(code, 8, 'Ann', 'phone-a');
  await expect(fake.claim(code, 8, 'Bob', 'phone-b')).rejects.toThrow(/isn’t on this phone/);
  await fake.claim(code, 8, 'Ann', 'phone-a');
  expect(fake.claims).toHaveLength(1);
});

describe('following the host into the next game', () => {
  beforeEach(async () => { (await import('./Join')).setJoinPollMs(40); });

  test('players move to the next game by themselves, keeping their name and cards that still fit', async () => {
    const set = generateCardSet(catPool(), layout(), { seed: 4, count: 10, startNumber: 1 }).set;
    const sameSet = await fake.publish('Party Bingo', liveDef({ ...set, id: 'set-A', style: undefined }));
    open(`/join/${sameSet}`);
    await userEvent.type(await screen.findByLabelText('Your first name (optional)'), 'Ann');
    await userEvent.type(screen.getByLabelText('Card number'), '3');
    await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
    await screen.findByTestId('card-number');
    await userEvent.click(screen.getByRole('button', { name: '+ Add a card' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    const phoneNo = Math.max(...fake.players.map((x) => x.cardNumber));
    // host starts round two with the same paper cards
    const next = await fake.publish('Round Two', liveDef({ ...set, id: 'set-A', style: undefined }));
    await fake.forward(sameSet, next);
    expect(await screen.findByText('Round Two')).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent(`You’re in with card #0003, #${phoneNo}`);
    expect(fake.players.filter((x) => x.code === next).map((x) => [x.cardNumber, x.name])).toEqual([[3, 'Ann'], [phoneNo, 'Ann']]);
  });

  test('a paper-card number from different printed cards is dropped, with a note', async () => {
    const setA = generateCardSet(catPool(), layout(), { seed: 4, count: 10, startNumber: 1 }).set;
    const a = await fake.publish('Game A', liveDef({ ...setA, id: 'A', style: undefined }));
    open(`/join/${a}`);
    await userEvent.type(await screen.findByLabelText('Card number'), '3');
    await userEvent.click(screen.getByRole('button', { name: 'Use this card' }));
    await screen.findByTestId('card-number');
    const setB = generateCardSet(catPool(), layout(), { seed: 9, count: 10, startNumber: 1 }).set;
    const b = await fake.publish('Game B', liveDef({ ...setB, id: 'B', style: undefined }));
    await fake.forward(a, b);
    expect(await screen.findByText(/Card #0003 isn’t in this game — pick a card/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Give me a random card' })).toBeInTheDocument();
  });

  test('an ended game keeps waiting for the next one', async () => {
    open(`/join/${code}`);
    await screen.findByRole('button', { name: 'Give me a random card' });
    await fake.close(code);
    expect(await screen.findByText(/you’ll be moved there automatically/)).toBeInTheDocument();
    const set = generateCardSet(catPool(), layout(), { seed: 4, count: 10, startNumber: 1 }).set;
    const next = await fake.publish('Next One', liveDef({ ...set, style: undefined }));
    await fake.forward(code, next);
    expect(await screen.findByText('Next One')).toBeInTheDocument();
  });
});

test('a refresh on weak Wi-Fi keeps the player’s cards on screen while it reconnects', async () => {
  const first = open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  const label = (await screen.findByTestId('card-number')).textContent;
  first.unmount();
  const getGame = vi.spyOn(fake, 'getGame').mockRejectedValue(new Error('Failed to fetch'));
  open(`/join/${code}`); // the refresh, with no connection
  expect(await screen.findByText(/Connection lost — reconnecting/)).toBeInTheDocument();
  expect(screen.getByTestId('card-number').textContent).toBe(label);
  getGame.mockRestore();
});

test('when the host ends the game, the phone says so and offers to scan or type the next game', async () => {
  (await import('./Join')).setJoinPollMs(40);
  const vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  open(`/join/${code}`);
  await screen.findByRole('button', { name: 'Give me a random card' });
  await fake.close(code);
  expect(await screen.findByText('Game over!')).toBeInTheDocument();
  expect(screen.getByText(/The host ended “Party Bingo”/)).toBeInTheDocument();
  expect(vibrate).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: '📷 Scan the QR code' })).toBeInTheDocument();
  // typing another game's code goes there
  const set = generateCardSet(catPool(), layout(), { seed: 4, count: 10, startNumber: 1 }).set;
  const other = await fake.publish('Another Bingo', liveDef({ ...set, style: undefined }));
  await userEvent.type(screen.getByLabelText('Game code'), other);
  await userEvent.click(screen.getByRole('button', { name: 'Join' }));
  expect(await screen.findByText('Another Bingo')).toBeInTheDocument();
});

test('phones only ask for the game’s status every few seconds, not the whole game', async () => {
  (await import('./Join')).setJoinPollMs(30);
  const whole = vi.spyOn(fake, 'getGame');
  const status = vi.spyOn(fake, 'gameStatus');
  open(`/join/${code}`);
  await screen.findByRole('button', { name: 'Give me a random card' });
  const loads = whole.mock.calls.length;
  await waitFor(() => expect(status.mock.calls.length).toBeGreaterThan(3));
  expect(whole.mock.calls.length).toBe(loads);
});

test('phones show the host’s extras: info, easy-mode glow, and tonight’s playlist at the end', async () => {
  (await import('./Join')).setJoinPollMs(30);
  open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  await screen.findByTestId('card-number');
  await fake.setExtra(code, { hints: ['Released in 1985'], recent: ['Take On Me — a-ha'], called: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] });
  expect(await screen.findByTestId('phone-info')).toHaveTextContent('Released in 1985');
  expect(screen.getByText(/Easy mode: glowing squares/)).toBeInTheDocument();
  await waitFor(() => expect(document.querySelectorAll('[data-played="true"]').length).toBeGreaterThan(0));
  await fake.setExtra(code, { takeHome: 'https://open.spotify.com/playlist/abc' });
  await fake.close(code);
  expect(await screen.findByRole('link', { name: '🎵 Save tonight’s songs on Spotify' })).toHaveAttribute('href', 'https://open.spotify.com/playlist/abc');
});

test('Game over lists the Bingo Wrapped awards, and says which this phone won', async () => {
  open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  const n = Number((await screen.findByTestId('card-number')).textContent!.replace(/\D/g, ''));
  await fake.setExtra(code, { wrapped: [
    { id: 'ear', emoji: '⚡', title: 'Fastest Ear', names: ['Jordan'], cards: [4999], detail: '2.4 s average over 7 songs' },
    { id: 'overthinker', emoji: '🤔', title: 'The Overthinker', names: ['Sam'], cards: [n], detail: 'Took 4 marks back off' },
  ] });
  await fake.close(code);
  const list = await screen.findByTestId('phone-wrapped');
  expect(list).toHaveTextContent('Bingo Wrapped');
  expect(list).toHaveTextContent('The Overthinker');
  expect(list).toHaveTextContent('Took 4 marks back off');
  expect(list).toHaveTextContent('Fastest Ear');
  expect(screen.getByTestId('phone-you-won')).toHaveTextContent('You won The Overthinker!');
});

test('Game over without awards shows no Bingo Wrapped', async () => {
  open(`/join/${code}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
  await screen.findByTestId('card-number');
  await fake.close(code);
  expect(await screen.findByText('Game over!')).toBeInTheDocument();
  expect(screen.queryByTestId('phone-wrapped')).not.toBeInTheDocument();
  expect(screen.queryByTestId('phone-you-won')).not.toBeInTheDocument();
});

describe('Fastest Ear', () => {
  beforeEach(async () => { (await import('./Join')).setJoinPollMs(30); });
  const cardNumber = async () => Number((await screen.findByTestId('card-number')).textContent!.replace(/\D/g, ''));

  test('with Fastest Ear on, each daub and un-daub goes to the host; off, nothing does', async () => {
    const daub = vi.spyOn(fake, 'daub');
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    const n = await cardNumber();
    await userEvent.click((await screen.findAllByRole('gridcell'))[0]);
    expect(daub).not.toHaveBeenCalled();
    await fake.setExtra(code, { ear: {} });
    await waitFor(async () => {
      await userEvent.click(screen.getAllByRole('gridcell')[1]);
      expect(daub).toHaveBeenCalled();
    });
    daub.mockClear();
    await userEvent.click(screen.getAllByRole('gridcell')[3]);
    await userEvent.click(screen.getAllByRole('gridcell')[3]);
    expect(daub.mock.calls.map((c) => [c[0], c[1], c[2], c[4]])).toEqual([[code, n, 3, true], [code, n, 3, false]]);
    expect(daub.mock.calls[0][3]).toEqual(expect.objectContaining({ song: expect.any(Number) }));
    expect(daub.mock.calls[0][5]).toBe(localStorage.getItem('mb.device'));
  });

  test('the phone shows its own result', async () => {
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    const n = await cardNumber();
    await fake.setExtra(code, { ear: { last: { at: Date.now(), cards: { [String(n)]: [2400, 3], 1: [1600, 1] } } } });
    expect(await screen.findByText('⚡ You spotted it in 2.4s — 3rd fastest')).toBeInTheDocument();
    await fake.setExtra(code, { ear: { last: { at: Date.now(), cards: { [String(n)]: [1600, 1] } } } });
    expect(await screen.findByText('⚡ Fastest! You spotted it in 1.6s')).toBeInTheDocument();
    await fake.setExtra(code, { ear: { last: { at: Date.now(), cards: { 1: [1600, 1] } } } });
    await waitFor(() => expect(screen.queryByText(/You spotted it/)).not.toBeInTheDocument());
  });

  test('a failing daub doesn’t bother the player', async () => {
    fake.daub = vi.fn(async () => { throw new Error('Live play needs the newest setup script'); });
    await fake.setExtra(code, { ear: {} });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    await cardNumber();
    await waitFor(() => expect(screen.getByTestId('card-number')).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 80));
    await userEvent.click(screen.getAllByRole('gridcell')[0]);
    expect(screen.getAllByRole('gridcell')[0]).toHaveAttribute('data-marked', 'true');
    expect(fake.daub).toHaveBeenCalled();
    expect(screen.queryByText(/setup script/)).not.toBeInTheDocument();
  });
});

describe('rounds and BINGO', () => {
  beforeEach(async () => { (await import('./Join')).setJoinPollMs(30); });
  const marked = () => screen.getAllByRole('gridcell').map((c) => c.getAttribute('data-marked') === 'true');

  test('shows the round and pattern', async () => {
    await fake.setExtra(code, { round: { n: 2, name: 'Four corners' } });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    expect(await screen.findByTestId('phone-round')).toHaveTextContent('Round 2 · Four corners');
  });

  test('a clear-card round clears the cards once', async () => {
    await fake.setExtra(code, { round: { n: 1, name: 'Single line' } });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    await screen.findByText('Round 1 · Single line');
    await userEvent.click(screen.getAllByRole('gridcell')[0]);
    await userEvent.click(screen.getAllByRole('gridcell')[1]);
    expect(marked().slice(0, 2)).toEqual([true, true]);
    await fake.setExtra(code, { round: { n: 2, name: 'Four corners', fresh: true } });
    expect(await screen.findByText('Round 2 · Four corners — your cards have been cleared.')).toBeInTheDocument();
    expect(marked().slice(0, 2)).toEqual([false, false]);
    await userEvent.click(screen.getAllByRole('gridcell')[0]);
    cleanup();
    open(`/join/${code}`);
    await screen.findByText('Round 2 · Four corners');
    await new Promise((r) => setTimeout(r, 100)); // a few polls
    expect(marked()[0]).toBe(true);
  });

  test('a phone that missed a clear-card round still clears when it comes back', async () => {
    await fake.setExtra(code, { round: { n: 1, name: 'Single line' } });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    await screen.findByText('Round 1 · Single line');
    await userEvent.click(screen.getAllByRole('gridcell')[0]);
    expect(marked()[0]).toBe(true);
    cleanup(); // the phone is put away during round 2 (clear cards) …
    await fake.setExtra(code, { round: { n: 3, name: 'Two lines', cleared: 2 } });
    open(`/join/${code}`); // … and comes back in round 3 (keep marks)
    expect(await screen.findByText('Round 3 · Two lines — your cards have been cleared.')).toBeInTheDocument();
    expect(marked()[0]).toBe(false);
  });

  test('a phone with no stored round keeps its daubs', async () => {
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    await userEvent.click((await screen.findAllByRole('gridcell'))[0]);
    await userEvent.click(screen.getAllByRole('gridcell')[1]);
    await fake.setExtra(code, { round: { n: 2, name: 'Four corners', fresh: true } });
    await screen.findByText('Round 2 · Four corners');
    expect(marked().slice(0, 2)).toEqual([true, true]);
    expect(screen.queryByText(/your cards have been cleared/)).not.toBeInTheDocument();
  });

  test('BINGO sends the squares the phone has marked', async () => {
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    await userEvent.click((await screen.findAllByRole('gridcell'))[0]);
    await userEvent.click(screen.getAllByRole('gridcell')[1]);
    await userEvent.click(screen.getByRole('button', { name: 'BINGO!' }));
    await waitFor(() => expect(fake.claims).toHaveLength(1));
    expect(fake.claims[0].marks).toEqual(expect.arrayContaining([0, 1]));
  });

  test('BINGO waits until the marks make the round’s pattern', async () => {
    await fake.setExtra(code, { round: { n: 1, name: 'Four corners', pattern: 'fourCorners' } });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    const bingo = await screen.findByRole('button', { name: 'BINGO!' });
    await waitFor(() => expect(bingo).toBeDisabled());
    expect(screen.getByText('Mark this round’s pattern (Four corners) to call BINGO.')).toBeInTheDocument();
    for (const i of [0, 4, 20]) await userEvent.click(screen.getAllByRole('gridcell')[i]);
    expect(bingo).toBeDisabled();
    await userEvent.click(screen.getAllByRole('gridcell')[24]);
    expect(bingo).toBeEnabled();
    expect(screen.queryByText(/to call BINGO/)).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('gridcell')[24]); // taken back off
    expect(bingo).toBeDisabled();
  });

  test('the free middle square counts towards the pattern', async () => {
    await fake.setExtra(code, { round: { n: 1, name: 'Single line', pattern: 'line' } });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    const bingo = await screen.findByRole('button', { name: 'BINGO!' });
    for (const i of [10, 11, 13]) await userEvent.click(screen.getAllByRole('gridcell')[i]);
    expect(bingo).toBeDisabled();
    await userEvent.click(screen.getAllByRole('gridcell')[14]); // the middle row, through FREE
    expect(bingo).toBeEnabled();
  });

  test('a custom pattern unlocks BINGO once its squares are marked', async () => {
    await fake.setExtra(code, { round: { n: 1, name: 'Custom pattern', pattern: 'custom', custom: [0, 6, 18, 24] } });
    open(`/join/${code}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Give me a random card' }));
    const bingo = await screen.findByRole('button', { name: 'BINGO!' });
    for (const i of [0, 6, 18]) await userEvent.click(screen.getAllByRole('gridcell')[i]);
    expect(bingo).toBeDisabled();
    await userEvent.click(screen.getAllByRole('gridcell')[24]);
    expect(bingo).toBeEnabled();
  });

  test('BINGO can be pressed again after 10 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      open(`/join/${code}`);
      await user.click(await screen.findByRole('button', { name: 'Give me a random card' }));
      await user.click(await screen.findByRole('button', { name: 'BINGO!' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'BINGO!' })).toBeDisabled());
      await act(async () => { vi.advanceTimersByTime(9_000); });
      expect(screen.getByRole('button', { name: 'BINGO!' })).toBeDisabled();
      await act(async () => { vi.advanceTimersByTime(1_100); });
      expect(screen.getByRole('button', { name: 'BINGO!' })).toBeEnabled();
    } finally { vi.useRealTimers(); }
  });
});

test('a Table vs Table game asks phones to start or pick a table', async () => {
  const { tableSet } = await import('../../core/tables');
  const set = generateCardSet(catPool(), layout(), { seed: 4, count: 3, startNumber: 1 }).set;
  const tcode = await fake.publish('Team Night', { ...liveDef(tableSet({ ...set, style: undefined }, 7)), tables: true });
  open(`/join/${tcode}`);
  expect(await screen.findByRole('button', { name: 'Start a table' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Give me a random card' })).toBeNull();
});
