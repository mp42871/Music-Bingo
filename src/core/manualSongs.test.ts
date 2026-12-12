import { manualSong } from './manualSongs';

test('manualSong makes a play-it-yourself song with a stable id', () => {
  const a = manualSong({ title: ' Africa ', artist: 'Toto', categories: ['80s'] });
  expect(a).toMatchObject({ title: 'Africa', artist: 'Toto', album: '', durationMs: 0, categories: ['80s'] });
  expect(a.id).toMatch(/^manual:/);
  expect(a.uri).toBe(a.id);
  expect(manualSong({ title: 'africa', artist: 'TOTO' }).id).toBe(a.id);
  expect(manualSong({ title: 'Rosanna', artist: 'Toto' }).id).not.toBe(a.id);
  expect(manualSong({ title: 'X', artist: 'Y', startMs: 5000 }).startMs).toBe(5000);
});
