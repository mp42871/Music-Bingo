import { applyUpdateNow, reloadNeedsAsking } from './updateStore';

test('new versions apply by themselves except on the DJ console (never cut off a song)', () => {
  expect(reloadNeedsAsking('#/console/g1')).toBe(true);
  expect(reloadNeedsAsking('#/join/4821')).toBe(false);
  expect(reloadNeedsAsking('#/audience')).toBe(false);
  expect(reloadNeedsAsking('')).toBe(false);
});

test('a refreshed DJ console takes the waiting update straight away; mid-game it asks', () => {
  const long = 10 * 60_000;
  expect(applyUpdateNow({ hash: '#/console/g1', msSinceOpen: 2_000, msSinceLastAuto: long })).toBe(true);
  expect(applyUpdateNow({ hash: '#/console/g1', msSinceOpen: 5 * 60_000, msSinceLastAuto: long })).toBe(false);
  expect(applyUpdateNow({ hash: '#/join/4821', msSinceOpen: 5 * 60_000, msSinceLastAuto: long })).toBe(true);
});

test('never reloads twice within a minute, so it can’t get stuck reloading', () => {
  expect(applyUpdateNow({ hash: '#/join/4821', msSinceOpen: 1_000, msSinceLastAuto: 5_000 })).toBe(false);
});
