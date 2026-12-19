import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchPanel } from './SearchPanel';
import { useNet } from '../../app/online';
import { useSpotify } from '../../app/spotifyStore';

test('offline: search explains and is disabled', () => {
  useNet.setState({ online: false });
  useSpotify.setState({ connected: true });
  render(<SearchPanel inPool={new Set()} onAdd={() => {}} onAddMany={() => {}} onPreset={() => {}} />);
  expect(screen.getByText(/You're offline — Spotify search needs internet/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Search Spotify/ })).toBeDisabled();
  useNet.setState({ online: true });
});

test('Quick categories add built-in songs when Spotify isn’t connected', async () => {
  const { useYouTubeKey } = await import('../../app/youtubeKey');
  useYouTubeKey.setState({ key: '' });
  const searchTracks = vi.fn();
  useSpotify.setState({ connected: false, api: { searchTracks } as never });
  const onAddMany = vi.fn();
  render(<SearchPanel inPool={new Set()} onAdd={() => {}} onAddMany={onAddMany} onPreset={() => {}} />);
  expect(screen.getByRole('button', { name: 'Play it yourself' })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('button', { name: '80s' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Add all shown' }));
  const added = onAddMany.mock.calls[0][0];
  expect(added.length).toBeGreaterThanOrEqual(30);
  expect(added.every((s: { id: string; year?: number }) => s.id.startsWith('manual:') && s.year! >= 1980)).toBe(true);
  expect(searchTracks).not.toHaveBeenCalled();
});
