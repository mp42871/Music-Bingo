import { reloadNeedsAsking } from './updateStore';

test('new versions apply by themselves except on the DJ console (never cut off a song)', () => {
  expect(reloadNeedsAsking('#/console/g1')).toBe(true);
  expect(reloadNeedsAsking('#/join/4821')).toBe(false);
  expect(reloadNeedsAsking('#/audience')).toBe(false);
  expect(reloadNeedsAsking('')).toBe(false);
});
