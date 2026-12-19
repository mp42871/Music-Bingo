import { readPages } from './pages';

test('reads page after page until a short one', async () => {
  const rows = Array.from({ length: 2500 }, (_, i) => i);
  const calls: [number, number][] = [];
  const got = await readPages<number>(async (from, to) => { calls.push([from, to]); return { data: rows.slice(from, to + 1), error: null }; });
  expect(got).toHaveLength(2500);
  expect(got.at(-1)).toBe(2499);
  expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
});

test('an error stops and throws', async () => {
  let n = 0;
  await expect(readPages<number>(async () => (++n === 1 ? { data: Array(1000).fill(0), error: null } : { data: null, error: { message: 'offline' } })))
    .rejects.toThrow('offline');
  expect(n).toBe(2);
});
