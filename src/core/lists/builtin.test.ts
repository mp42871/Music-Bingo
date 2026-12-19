import { PRESETS } from '../presets';
import { builtinLines, builtinSongs, youtubeWords } from './builtin';
import { LIST_SOURCES } from './builtin';
import { parseList } from './parse';

test.each(PRESETS.map((p) => [p.id, p] as const))('%s has at least 30 built-in songs, 24 with Clean songs only', (_id, p) => {
  expect(builtinLines(p).length).toBeGreaterThanOrEqual(30);
  expect(builtinSongs(p, { clean: true }).length).toBeGreaterThanOrEqual(24);
});

test('year-cut categories only hold songs from their years', () => {
  for (const p of PRESETS.filter((x) => x.list?.years)) {
    const [from, to] = p.list!.years!;
    for (const l of builtinLines(p)) expect(l.year, `${p.id}: ${l.artist} - ${l.title}`).toSatisfy((y: number) => y >= from && y <= to);
  }
  expect(builtinLines(PRESETS.find((p) => p.id === 'early80s')!).every((l) => l.year! >= 1980 && l.year! <= 1984)).toBe(true);
});

test('every line of a list that is cut by year has a year', () => {
  const cut = new Set(PRESETS.flatMap((p) => (p.list?.years ? p.list.from : [])));
  for (const id of cut) for (const l of parseList(LIST_SOURCES[id])) expect(l.year, `${id}: ${l.artist} - ${l.title}`).toBeTypeOf('number');
});

test('no song appears twice in a category', () => {
  for (const p of PRESETS) {
    const keys = builtinLines(p).map((l) => `${l.artist}|${l.title}`.toLowerCase());
    expect(new Set(keys).size, p.id).toBe(keys.length);
  }
});

test('songs keep their year and explicit mark; Clean songs only leaves explicit ones out', () => {
  const hiphop = PRESETS.find((p) => p.id === 'hiphop')!;
  const all = builtinSongs(hiphop, { clean: false });
  expect(all.some((s) => s.explicit)).toBe(true);
  expect(all.every((s) => typeof s.year === 'number')).toBe(true);
  expect(builtinSongs(hiphop, { clean: true }).some((s) => s.explicit)).toBe(false);
});

test('every category has YouTube search words', () => {
  for (const p of PRESETS) expect(youtubeWords(p).trim(), p.id).not.toBe('');
  expect(youtubeWords(PRESETS.find((p) => p.id === '80s')!)).toBe('80s hits');
  expect(youtubeWords(PRESETS.find((p) => p.id === 'christmas')!)).toBe('Christmas songs');
});
