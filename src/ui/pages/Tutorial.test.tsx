import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import Tutorial from './Tutorial';
import Home from './Home';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { useSpotify } from '../../app/spotifyStore';
import { useYouTubeKey } from '../../app/youtubeKey';
import { PRACTICE_NAME, STARTER_NAME } from '../../game/practiceGame';
import { catPool } from '../../test/fixtures';

function Where() { const p = useParams(); return <p>at {Object.values(p).join('/')}</p>; }
const renderTutorial = async () => {
  render(
    <MemoryRouter initialEntries={['/tutorial']}>
      <Routes>
        <Route path="/tutorial" element={<Tutorial />} />
        <Route path="/console/:gameId" element={<Where />} />
        <Route path="/pools/:id" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Tutorial: your first game' });
};
const step = (id: string) => screen.getByTestId(`step-${id}`);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  useSpotify.setState({ connected: false });
  useYouTubeKey.setState({ key: '' });
});

test('choosing how music plays tailors the steps and is remembered', async () => {
  await renderTutorial();
  expect(screen.getByText('0 of 7 done')).toBeInTheDocument();
  expect(step('music')).toHaveAttribute('aria-current', 'step');
  await userEvent.click(screen.getByRole('radio', { name: /YouTube or YouTube Music/ }));
  expect(within(step('music')).getByRole('link', { name: 'Set up YouTube' })).toHaveAttribute('href', '/settings');
  expect(within(step('playlist')).getByText(/Import from YouTube/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: /I’ll play songs myself/ }));
  expect(within(step('music')).getByText(/When each song comes up/)).toBeInTheDocument();
  expect(screen.getByText('1 of 7 done')).toBeInTheDocument();
  expect(step('playlist')).toHaveAttribute('aria-current', 'step');
  await waitFor(async () => expect((await repo.getSetting<{ path?: string }>('tutorial', {})).path).toBe('yourself'));
});

test('steps tick themselves off from what you have made, and the rest with Got it', async () => {
  await repo.setSetting('tutorial', { path: 'spotify', ticked: [] });
  useSpotify.setState({ connected: true });
  await repo.savePool(catPool());
  await renderTutorial();
  expect(screen.getByText('2 of 7 done')).toBeInTheDocument();
  expect(step('cards')).toHaveAttribute('aria-current', 'step');
  await userEvent.click(within(step('print')).getByLabelText('Got it'));
  expect(screen.getByText('3 of 7 done')).toBeInTheDocument();
  await waitFor(async () => expect((await repo.getSetting<{ ticked: string[] }>('tutorial', { ticked: [] })).ticked).toEqual(['print']));
});

test('the starter list makes a play-it-yourself playlist', async () => {
  await renderTutorial();
  await userEvent.click(screen.getByRole('button', { name: 'Use the starter list' }));
  expect(await screen.findByText(/^at /)).toBeInTheDocument();
  const [p] = await repo.listPools();
  expect(p.name).toBe(STARTER_NAME);
  expect(p.songs).toHaveLength(40);
  expect(p.songs.every((s) => s.uri.startsWith('manual:'))).toBe(true);
});

test('a practice game opens the DJ screen, and is reused while unfinished', async () => {
  await renderTutorial();
  await userEvent.click(screen.getByRole('button', { name: 'Make a practice game' }));
  const at = await screen.findByText(/^at /);
  const games = await repo.listGames();
  expect(games).toHaveLength(1);
  expect(games[0].name).toBe(PRACTICE_NAME);
  expect(at).toHaveTextContent(games[0].id);
  expect(games[0].pool.songs).toHaveLength(30);
  expect((await repo.getCardSet(games[0].cardSetId))!.cards).toHaveLength(10);
  // a second press goes back to the same game
  const { practiceGame } = await import('../../game/practiceGame');
  expect((await practiceGame()).id).toBe(games[0].id);
  expect(await repo.listGames()).toHaveLength(1);
});

test('the practice game doesn’t tick off your own playlist, cards or game', async () => {
  const { practiceGame } = await import('../../game/practiceGame');
  await practiceGame();
  await renderTutorial();
  expect(screen.getByText('0 of 7 done')).toBeInTheDocument();
});

test('the Play page invites new hosts to the tutorial', async () => {
  render(<MemoryRouter><Home /></MemoryRouter>);
  expect(await screen.findByTestId('tutorial-banner')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'New here? Take the tutorial →' })).toHaveAttribute('href', '/tutorial');
});
