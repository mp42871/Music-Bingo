import { joinRoute } from './joinLink';

test('scanned Music Bingo codes take the player to the right game', () => {
  expect(joinRoute('https://mp42871.github.io/Music-Bingo/#/join/4821?p=abc')).toBe('/join/4821?p=abc');
  expect(joinRoute('https://mp42871.github.io/Music-Bingo/#/phone?d=xyz')).toBe('/phone?d=xyz');
  expect(joinRoute(' 4821 ')).toBe('/join/4821');
  expect(joinRoute('https://example.com/menu')).toBeNull();
  expect(joinRoute('5123')).toBe('/join/5123');
});
