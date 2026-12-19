import { SETUP_SQL } from './sql';

test('the setup script grants table access (new Supabase projects need explicit grants)', () => {
  expect(SETUP_SQL).toMatch(/grant select on public\.live_games to anon, authenticated/);
  expect(SETUP_SQL).toMatch(/grant insert, update, delete on public\.live_games to authenticated/);
  expect(SETUP_SQL).toMatch(/grant select on public\.live_players to anon, authenticated/);
});

test('phones join, leave and claim only through the checking functions (one phone per card)', () => {
  expect(SETUP_SQL).toMatch(/revoke insert, update, delete on public\.live_players from anon, authenticated/);
  expect(SETUP_SQL).toMatch(/revoke insert, update, delete on public\.live_claims from anon, authenticated/);
  expect(SETUP_SQL).toMatch(/create unique index if not exists live_players_one_phone_per_card on live_players \(code, card_number\)/);
  for (const fn of ['join_card(text, int, text, text)', 'leave_card(text, int, text)', 'claim_card(text, int, text, text)']) {
    expect(SETUP_SQL).toContain(`grant execute on function ${fn} to anon, authenticated`);
  }
});

test('limits keep the free project from being filled (sizes, games per host, players, old games)', () => {
  expect(SETUP_SQL).toMatch(/check \(pg_column_size\(def\) <= 400000\)/);
  expect(SETUP_SQL).toMatch(/check \(char_length\(title\) <= 200\)/);
  expect(SETUP_SQL).toMatch(/delete from live_games where created_at < now\(\) - interval '2 days'/);
  expect(SETUP_SQL).toMatch(/raise exception 'too_many_games'/);
  expect(SETUP_SQL).toMatch(/>= 300 then return 'full'/);
  expect(SETUP_SQL).toMatch(/>= 8 then return 'too_many_cards'/);
});

test('Fastest Ear: races are private, daubs readable only by the host, phones daub only through the function', () => {
  expect(SETUP_SQL).toContain('create table if not exists live_races');
  expect(SETUP_SQL).toContain('revoke all on public.live_races from anon, authenticated');
  expect(SETUP_SQL).toContain('revoke insert, update, delete on public.live_daubs from anon, authenticated');
  expect(SETUP_SQL).toContain('grant execute on function daub_card(text, int, int, int, text, boolean, text) to anon, authenticated');
  expect(SETUP_SQL).toContain('grant execute on function race_step(text, int, text) to authenticated');
  expect(SETUP_SQL).toMatch(/>= 120 then return 'ok'/);
  expect(SETUP_SQL).toContain('create policy "host reads daubs" on live_daubs');
});

test('claims can carry the phone’s marks, through their own function', () => {
  expect(SETUP_SQL).toContain('alter table live_claims add column if not exists marks int[]');
  expect(SETUP_SQL).toContain('create or replace function claim_bingo(p_code text, p_card int, p_name text, p_device text, p_marks int[])');
  expect(SETUP_SQL).toContain('grant execute on function claim_bingo(text, int, text, text, int[]) to anon, authenticated');
  // A claim with no squares marked keeps an empty list (not "didn't send its marks").
  expect(SETUP_SQL).toContain("coalesce((select array_agg(distinct m order by m) from unnest(p_marks) m where m between 0 and 48), '{}')");
  expect(SETUP_SQL).toContain('where m between 0 and 48');
});

test('Table vs Table: phones change boards only through checking functions, with limits', () => {
  for (const t of ['live_tables', 'live_table_members', 'live_marks']) {
    expect(SETUP_SQL).toContain(`create table if not exists ${t}`);
    expect(SETUP_SQL).toContain(`revoke insert, update, delete on public.${t} from anon, authenticated`);
    expect(SETUP_SQL).toContain(`tablename = '${t}'`); // realtime
  }
  expect(SETUP_SQL).toContain('create unique index if not exists live_tables_name on live_tables (code, lower(name))');
  expect(SETUP_SQL).toContain("btrim(regexp_replace(coalesce(p_table, ''), '\\s+', ' ', 'g'))");
  expect(SETUP_SQL).toMatch(/>= 100 then return 'too_many_tables'/);
  expect(SETUP_SQL).toMatch(/>= 6 then return 'table_full'/);
  expect(SETUP_SQL).toMatch(/>= 120 then return 'slow'/);
  expect(SETUP_SQL).toContain("'table:' || p_table");
  for (const fn of ['start_table(text, text, text, text)', 'join_table(text, int, text, text)', 'leave_table(text, text)',
    'mark_table(text, int, int, boolean, int, text, text)', 'clear_table(text, int, text)', 'claim_table(text, int, text)'])
    expect(SETUP_SQL).toContain(`grant execute on function ${fn} to anon, authenticated`);
  expect(SETUP_SQL).toContain('grant execute on function clear_marks(text) to authenticated');
});
