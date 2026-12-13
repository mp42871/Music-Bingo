import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DriveSection } from './DriveSection';
import { db } from '../../db/db';
import * as repo from '../../db/repo';

const fake = {
  upload: vi.fn(async () => 'id'), prune: vi.fn(async () => {}),
  list: vi.fn(async () => [{ id: 'b2', name: 'Music Bingo backup 2026-11-26 21-05.json', createdTime: '2026-11-26T21:05:00Z', size: 2048 }]),
  download: vi.fn(async () => '{"format":"music-bingo-backup","pools":[],"cardSets":[],"games":[],"kv":[]}'),
};
vi.mock('../../drive/service', () => ({ driveService: () => fake, refreshGoogleClientId: async () => (await import('../../db/repo')).getSetting('googleClientId', ''), preloadGoogle: () => {} }));
vi.mock('../../drive/google', () => ({ googleConnected: () => true, disconnectGoogle: () => {} }));
const finishRestore = vi.fn(async (_note: string) => {});
vi.mock('../../app/restore', () => ({ finishRestore: (note: string) => finishRestore(note) }));

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); await repo.setSetting('googleClientId', 'cid'); vi.clearAllMocks(); });

test('Back up now uploads and shows the time', async () => {
  render(<DriveSection />);
  await userEvent.click(await screen.findByRole('button', { name: 'Back up now' }));
  expect(await screen.findByText(/Last backup:/)).toBeInTheDocument();
  expect(fake.upload).toHaveBeenCalled();
});

test('restore lists backups and merges the chosen one', async () => {
  const spy = vi.spyOn(repo, 'importBackup');
  render(<DriveSection />);
  await userEvent.click(await screen.findByRole('button', { name: 'Restore from Drive' }));
  await userEvent.click(await screen.findByRole('button', { name: /Merge Music Bingo backup 2026-11-26 21-05/ }));
  await waitFor(() => expect(spy).toHaveBeenCalledWith(expect.stringContaining('music-bingo-backup'), 'merge'));
  // the app restarts with the restored settings, then shows this note
  await waitFor(() => expect(finishRestore).toHaveBeenCalledWith(expect.stringMatching(/^Restored “Music Bingo backup 2026-11-26 21-05.json” — merged/)));
});

test('replacing from Drive asks first, then restarts with everything from the backup', async () => {
  const spy = vi.spyOn(repo, 'importBackup');
  window.confirm = () => true;
  render(<DriveSection />);
  await userEvent.click(await screen.findByRole('button', { name: 'Restore from Drive' }));
  await userEvent.click(await screen.findByRole('button', { name: /Replace with Music Bingo backup/ }));
  await waitFor(() => expect(spy).toHaveBeenCalledWith(expect.any(String), 'replace'));
  await waitFor(() => expect(finishRestore).toHaveBeenCalledWith(expect.stringMatching(/including all settings/)));
});

test('Back up now says what went into the backup', async () => {
  await repo.savePool({ id: 'p', name: 'P', songs: [], categories: [], createdAt: 1, updatedAt: 1 });
  render(<DriveSection />);
  await userEvent.click(await screen.findByRole('button', { name: 'Back up now' }));
  expect(await screen.findByText(/Backed up to Google Drive: 1 playlist, 0 card sets, 0 games and \d+ settings?\./)).toBeInTheDocument();
});

test('auto backup toggle saves the setting', async () => {
  render(<DriveSection />);
  const box = await screen.findByRole('checkbox', { name: /Back up automatically when a game ends/ });
  await userEvent.click(box);
  await waitFor(async () => expect(await repo.getSetting('driveAutoBackup', true)).toBe(false));
});

test('setup steps stay available for using your own Client ID', async () => {
  render(<DriveSection />);
  expect(await screen.findByText(/Google Cloud console/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Back up now' })).toBeEnabled());
});

test('works with no Client ID entered: the built-in one is used', async () => {
  await repo.setSetting('googleClientId', '');
  render(<DriveSection />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Back up now' })).toBeEnabled());
  expect(screen.getByLabelText('Google Client ID')).toHaveValue('');
});

test('opening Restore also turns automatic backup on the first time', async () => {
  render(<DriveSection />);
  await userEvent.click(await screen.findByRole('button', { name: 'Restore from Drive' }));
  await screen.findByRole('button', { name: /Merge/ });
  expect(await repo.getSetting('driveAutoBackup', null)).toBe(true);
});

test('disconnecting Google asks first', async () => {
  const ask = vi.fn(() => false);
  window.confirm = ask;
  render(<DriveSection />);
  await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Google' }));
  expect(ask).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Disconnect Google' })).toBeInTheDocument();
});
