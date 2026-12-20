import { masksFor, PATTERNS } from './patterns';

test('line on 5x5 has 12 masks of 5', () => {
  const m = masksFor('line', 5);
  expect(m).toHaveLength(12);
  m.forEach((x) => expect(x).toHaveLength(5));
  expect(m).toContainEqual([0, 6, 12, 18, 24]);
  expect(m).toContainEqual([4, 8, 12, 16, 20]);
});
test('line on 3x3 has 8 masks', () => expect(masksFor('line', 3)).toHaveLength(8));
test('twoLines has C(12,2)=66 masks', () => expect(masksFor('twoLines', 5)).toHaveLength(66));
test('fourCorners', () => expect(masksFor('fourCorners', 5)).toEqual([[0, 4, 20, 24]]));
test('blackout', () => expect(masksFor('blackout', 5)[0]).toHaveLength(25));
test('x is both diagonals (9 cells)', () => expect(masksFor('x', 5)[0]).toHaveLength(9));
test('frame is 16 cells', () => expect(masksFor('frame', 5)[0]).toHaveLength(16));
test('custom uses given mask', () => expect(masksFor('custom', 5, [1, 2])).toEqual([[1, 2]]));
test('unknown id throws', () => expect(() => masksFor('nope', 5)).toThrow());
test('every listed pattern produces masks for every size', () => {
  for (const p of PATTERNS) for (const s of [3, 4, 5] as const) {
    const m = masksFor(p.id, s, [0]);
    expect(m.length).toBeGreaterThan(0);
    m.forEach((mask) => mask.forEach((i) => expect(i >= 0 && i < s * s).toBe(true)));
  }
});

test('patterns scale to 6×6 and 7×7', () => {
  const lines7 = masksFor('line', 7);
  expect(lines7).toHaveLength(16);
  for (const m of lines7) expect(m).toHaveLength(7);
  expect(masksFor('fourCorners', 7)).toEqual([[0, 6, 42, 48]]);
  expect(masksFor('blackout', 6)[0]).toHaveLength(36);
  const big = masksFor('largeDiamond', 7)[0];
  expect(big).toContain(3);
  expect(big).toContain(45);
  expect(big).not.toContain(24);
});

test('4×4 and 5×5 diamonds and plus signs are unchanged', () => {
  expect(masksFor('largeDiamond', 4)).toEqual([[1, 2, 4, 7, 8, 11, 13, 14]]);
  expect(masksFor('plus', 4)).toEqual([[1, 4, 5, 6, 7, 9, 13]]);
  expect(masksFor('smallDiamond', 4)).toEqual([[5, 6, 9, 10]]);
  expect(masksFor('largeDiamond', 5)).toEqual([[2, 6, 8, 10, 14, 16, 18, 22]]);
  expect(masksFor('plus', 5)).toEqual([[2, 7, 10, 11, 12, 13, 14, 17, 22]]);
  expect(masksFor('smallDiamond', 5)).toEqual([[7, 11, 12, 13, 17]]);
});

test('patternMade: marks make a shape, free squares count, and an unknown pattern never locks BINGO', async () => {
  const { patternMade } = await import('./patterns');
  const marked = (idx: number[], n = 25) => Array.from({ length: n }, (_, i) => idx.includes(i));
  expect(patternMade(marked([0, 4, 20]), 5, 'fourCorners')).toBe(false);
  expect(patternMade(marked([0, 4, 20, 24]), 5, 'fourCorners')).toBe(true);
  expect(patternMade(marked([0, 1, 2, 3, 4, 5], 36), 6, 'line')).toBe(true);
  expect(patternMade(marked([0, 6, 18, 24]), 5, 'custom', [0, 6, 18, 24])).toBe(true);
  expect(patternMade(marked([]), 5, 'somethingNew')).toBe(true);
});
