import { leaveOutExplicit } from './clean';
import { song } from '../test/fixtures';

test('explicit songs are left out unless the host chose to keep them', () => {
  const songs = [song(1, { explicit: true }), song(2, { explicit: false }), song(3), song(4, { explicit: true, excluded: false }), song(5, { explicit: true, excluded: true })];
  const r = leaveOutExplicit(songs);
  expect(r.leftOut).toBe(1);
  expect(r.songs.map((s) => s.excluded)).toEqual([true, undefined, undefined, false, true]);
  expect(leaveOutExplicit([song(9)]).songs).toEqual([song(9)]); // nothing to change: same list
});
