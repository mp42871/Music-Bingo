import { friendly, tableNumber } from './supabase';

test('tableNumber reads the number or the refusal', () => {
  expect(tableNumber('5123')).toBe(5123);
  expect(() => tableNumber('name_taken')).toThrow('That name’s taken — join it, or pick another.');
});

test('an old setup without the table functions asks for the newest setup script', () => {
  expect(friendly({ message: 'Could not find the function public.start_table(p_code, p_device, p_name, p_table) in the schema cache' }, 'x').message)
    .toBe('Live play needs the newest setup script — copy it from Settings → Live play and run it again in Supabase → SQL Editor.');
});
