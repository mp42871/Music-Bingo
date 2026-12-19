import { sendClaim } from './supabase';

type Res = { data: unknown; error: { code?: string; message: string } | null };
const args = { code: '1234', card: 5001, name: 'Jordan', device: 'd1', marks: [0, 6, 12] };

test('uses claim_bingo with the marks', async () => {
  const rpc = vi.fn(async (): Promise<Res> => ({ data: 'ok', error: null }));
  expect(await sendClaim(rpc, args)).toBe('ok');
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith('claim_bingo', { p_code: '1234', p_card: 5001, p_name: 'Jordan', p_device: 'd1', p_marks: [0, 6, 12] });
});

test('no marks to send goes as null, and no squares marked goes as an empty list', async () => {
  const rpc = vi.fn(async (): Promise<Res> => ({ data: 'ok', error: null }));
  await sendClaim(rpc, { ...args, marks: undefined });
  expect(rpc).toHaveBeenLastCalledWith('claim_bingo', expect.objectContaining({ p_marks: null }));
  await sendClaim(rpc, { ...args, marks: [] });
  expect(rpc).toHaveBeenLastCalledWith('claim_bingo', expect.objectContaining({ p_marks: [] }));
});

test('falls back to claim_card when claim_bingo is missing (an older live-play setup)', async () => {
  const rpc = vi.fn(async (fn: string): Promise<Res> => (fn === 'claim_bingo'
    ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.claim_bingo' } }
    : { data: 'ok', error: null }));
  expect(await sendClaim(rpc, args)).toBe('ok');
  expect(rpc).toHaveBeenLastCalledWith('claim_card', { p_code: '1234', p_card: 5001, p_name: 'Jordan', p_device: 'd1' });
});

test('other errors are thrown', async () => {
  const err = { code: '08006', message: 'connection failure' };
  const rpc = vi.fn(async (): Promise<Res> => ({ data: null, error: err }));
  await expect(sendClaim(rpc, args)).rejects.toBe(err);
  expect(rpc).toHaveBeenCalledTimes(1);
});
