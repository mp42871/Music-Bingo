import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { FolderSection } from './FolderSection';
import { fakeFolder, memoryFolderTable, mp3, type Tree } from '../../test/fakeFolder';

vi.mock('../../audio/ingest', () => ({ readTags: async (f: File) => ({ title: f.name, artist: 'A', durationMs: 1000 }) }));

let tree: Tree;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  memoryFolderTable();
  tree = { 'a.mp3': mp3('a.mp3'), sub: { 'b.mp3': mp3('b.mp3') } };
  (window as unknown as { showDirectoryPicker: () => unknown }).showDirectoryPicker = async () => fakeFolder('Music', tree);
});
afterEach(() => { delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker; vi.restoreAllMocks(); });

test('link a folder, rescan it, unlink it', async () => {
  const changed = vi.fn();
  render(<FolderSection onChanged={changed} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Link a folder' }));
  expect(await screen.findByText('Linked “Music”: 2 songs.')).toBeInTheDocument();
  expect(screen.getByText(/“Music”/, { selector: 'strong' })).toBeInTheDocument();
  expect(changed).toHaveBeenCalled();
  tree['c.mp3'] = mp3('c.mp3');
  await userEvent.click(screen.getByRole('button', { name: 'Rescan folder' }));
  expect(await screen.findByText('Rescanned “Music”: 3 songs — 1 new.')).toBeInTheDocument();
  window.confirm = () => true;
  await userEvent.click(screen.getByRole('button', { name: 'Unlink' }));
  expect(await screen.findByRole('button', { name: 'Link a folder' })).toBeInTheDocument();
  expect(await db.audio.count()).toBe(0);
});

test('after restoring a backup on a new computer it says to link the same folder', async () => {
  await db.audio.put({ id: 'x', name: 'a.mp3', path: 'a.mp3', title: 'A', artist: '', durationMs: 1, size: 3, type: 'audio/mpeg', addedAt: 1 });
  await repo.setSetting('musicFolderName', 'My Tunes');
  render(<FolderSection onChanged={() => {}} />);
  expect(await screen.findByText(/Your backup lists 1 song from a folder called “My Tunes”. Link that folder to reconnect them./)).toBeInTheDocument();
});

test('browsers that cannot link folders say so', async () => {
  delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  render(<FolderSection onChanged={() => {}} />);
  expect(await screen.findByText(/works in Chrome or Edge on a computer/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Link a folder' })).toBeNull();
});
