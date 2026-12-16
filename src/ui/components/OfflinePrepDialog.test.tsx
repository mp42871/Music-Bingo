import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/db';
import * as repo from '../../db/repo';
import { generateCardSet } from '../../core/cards';
import { catPool, layout } from '../../test/fixtures';
import type { AudioFile, CardSet } from '../../core/types';
import { OfflinePrepDialog } from './OfflinePrepDialog';
import { fakeFolder, memoryFolderTable, mp3 } from '../../test/fakeFolder';

vi.mock('../../audio/loudness', () => ({ measureGainDb: async () => -1 }));
vi.mock('../../audio/ingest', () => ({ readTags: async (f: File) => ({ title: f.name.replace('.mp3', ''), artist: '', durationMs: 1000 }) }));

let set: CardSet;
const file = (id: string, title: string, artist: string): AudioFile => ({ id, name: `${id}.mp3`, title, artist, durationMs: 200_000, size: 3, type: 'audio/mpeg', addedAt: 1 });
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  memoryFolderTable();
  const pool = catPool(5);
  await repo.savePool(pool);
  set = { ...generateCardSet(pool, layout(), { seed: 1, count: 3, startNumber: 1 }).set, id: 'cs' };
  await repo.saveCardSet(set);
});
afterEach(() => { delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker; vi.restoreAllMocks(); });

test('links what matches, lets the host pick a file for the rest, and says what plays offline', async () => {
  const [a, b] = set.songs!;
  for (const f of [file('fa', a.title, a.artist), file('other', 'Something else', 'Nobody')]) {
    await db.audio.put(f);
    await db.audioData.put({ id: f.id, data: new ArrayBuffer(3), type: 'audio/mpeg' });
  }
  const linked = vi.fn();
  render(<OfflinePrepDialog set={set} onClose={() => {}} onLinked={linked} />);
  const total = set.songs!.length;
  expect(await screen.findByText(`1 of ${total} songs play from your music.`)).toBeInTheDocument();
  expect(screen.getByText(/Just linked 1 song/)).toBeInTheDocument();
  expect(linked).toHaveBeenCalled();
  expect(await screen.findByText(/Volume levelled for 1 new song/)).toBeInTheDocument();
  expect(screen.getByText(/Use paper cards/)).toBeInTheDocument();
  const search = screen.getByLabelText(`File for ${b.title}`);
  await userEvent.type(search, 'Something');
  expect(screen.getByText(/Pick a file from the list/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Link 0 songs' })).toBeDisabled();
  await userEvent.type(search, ' else — Nobody (other.mp3)');
  await userEvent.click(screen.getByRole('button', { name: 'Link 1 song' }));
  expect(await screen.findByText(`2 of ${total} songs play from your music.`)).toBeInTheDocument();
  expect((await repo.getPool(set.poolId))!.songs.find((s) => s.id === b.id)!.fileId).toBe('other');
});

test('with no music yet it offers to link a folder, then matches songs from it', async () => {
  const a = set.songs![0];
  (window as unknown as { showDirectoryPicker: () => unknown }).showDirectoryPicker = async () => fakeFolder('Music', { [`${a.title}.mp3`]: mp3(`${a.title}.mp3`) });
  render(<OfflinePrepDialog set={set} onClose={() => {}} />);
  expect(await screen.findByText(`0 of ${set.songs!.length} songs play from your music.`)).toBeInTheDocument();
  expect(screen.queryByText(/Songs to sort out/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Link a folder' }));
  expect(await screen.findByText(`1 of ${set.songs!.length} songs play from your music.`)).toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).getByText(/Chrome may ask to read your music folder again/)).toBeInTheDocument();
});
