import 'fake-indexeddb/auto';
import { getSetting } from '../db/repo';
import { availableSources, loadMusicFrom, resolveSource, useMusicFrom } from './musicFrom';

test('lists only the sources this host has, Spotify first and Play it yourself always', () => {
  expect(availableSources({ spotify: true, youtube: true })).toEqual(['spotify', 'youtube', 'yourself']);
  expect(availableSources({ spotify: false, youtube: true })).toEqual(['youtube', 'yourself']);
  expect(availableSources({ spotify: true, youtube: false })).toEqual(['spotify', 'yourself']);
  expect(availableSources({ spotify: false, youtube: false })).toEqual(['yourself']);
});

test('uses the remembered source when it is there, otherwise Spotify → YouTube → Play it yourself', () => {
  expect(resolveSource('yourself', ['spotify', 'youtube', 'yourself'])).toBe('yourself');
  expect(resolveSource('', ['spotify', 'youtube', 'yourself'])).toBe('spotify');
  // remembered YouTube, but the key was removed
  expect(resolveSource('youtube', ['spotify', 'yourself'])).toBe('spotify');
  expect(resolveSource('youtube', ['yourself'])).toBe('yourself');
  expect(resolveSource('spotify', ['youtube', 'yourself'])).toBe('youtube');
});

test('the choice is remembered in the musicFrom setting', async () => {
  await useMusicFrom.getState().set('youtube');
  expect(await getSetting('musicFrom', '')).toBe('youtube');
  useMusicFrom.setState({ saved: '' });
  await loadMusicFrom();
  expect(useMusicFrom.getState().saved).toBe('youtube');
});
