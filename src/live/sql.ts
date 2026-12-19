/** Fastest Ear (also applied on its own to the built-in project). Safe to run again. */
export const FASTEST_EAR_SQL = `
-- Fastest Ear: the host times each song's race; phones report daubs, stamped with the race time.
create table if not exists live_races (
  code text not null references live_games(code) on delete cascade,
  song int not null,
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  paused_ms int not null default 0,
  ended_at timestamptz,
  primary key (code, song)
);
create table if not exists live_daubs (
  id bigint generated always as identity primary key,
  code text not null references live_games(code) on delete cascade,
  card_number int not null,
  cell int not null check (cell between 0 and 48),
  song int,
  artist text check (char_length(artist) <= 200),
  is_on boolean not null,
  device text not null,
  created_at timestamptz not null default now(),
  race int,
  race_ms int
);
create index if not exists live_daubs_race on live_daubs (code, race);
create index if not exists live_daubs_device on live_daubs (code, device, created_at);
-- Which song is racing stays private (phones could look it up instead of listening); only the host reads daubs.
revoke all on public.live_races from anon, authenticated;
revoke insert, update, delete on public.live_daubs from anon, authenticated;
grant select on public.live_daubs to authenticated;
alter table live_races enable row level security;
alter table live_daubs enable row level security;
drop policy if exists "host reads daubs" on live_daubs;
create policy "host reads daubs" on live_daubs for select to authenticated
  using (exists (select 1 from live_games g where g.code = live_daubs.code and g.host = auth.uid()));

-- The host starts, pauses, resumes and ends a song's race: 'ok' or 'not_host'. Starting one ends any other.
create or replace function race_step(p_code text, p_song int, p_step text) returns text
language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from live_games where code = p_code and host = auth.uid()) then return 'not_host'; end if;
  if p_step = 'start' then
    update live_races set ended_at = now() where code = p_code and ended_at is null;
    update live_daubs set race = null where code = p_code and race = p_song;
    insert into live_races (code, song) values (p_code, p_song)
      on conflict (code, song) do update set started_at = now(), paused_at = null, paused_ms = 0, ended_at = null;
  elsif p_step = 'pause' then
    update live_races set paused_at = now() where code = p_code and song = p_song and ended_at is null and paused_at is null;
  elsif p_step = 'resume' then
    update live_races set paused_ms = paused_ms + (extract(epoch from now() - paused_at) * 1000)::int, paused_at = null
      where code = p_code and song = p_song and ended_at is null and paused_at is not null;
  elsif p_step = 'end' then
    update live_races set ended_at = now() where code = p_code and song = p_song and ended_at is null;
  end if;
  return 'ok';
end $fn$;

-- A phone daubs (or un-daubs) a square on a card it holds. Always 'ok': it never says whether the daub was right.
-- More than 120 daubs a minute from one phone are ignored.
create or replace function daub_card(p_code text, p_card int, p_cell int, p_song int, p_artist text, p_on boolean, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
declare
  d text := md5(p_device);
  r record;
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'ok'; end if;
  if not exists (select 1 from live_players where code = p_code and card_number = p_card and device = d) then return 'ok'; end if;
  if (select count(*) from live_daubs where code = p_code and device = d and created_at > now() - interval '1 minute') >= 120 then return 'ok'; end if;
  select song, started_at, paused_at, paused_ms into r from live_races where code = p_code and ended_at is null limit 1;
  insert into live_daubs (code, card_number, cell, song, artist, is_on, device, race, race_ms)
  values (p_code, p_card, p_cell, p_song, left(p_artist, 200), p_on, d, r.song,
    case when r.song is null then null
      else greatest(0, (extract(epoch from coalesce(r.paused_at, now()) - r.started_at) * 1000)::int - r.paused_ms) end);
  return 'ok';
end $fn$;

revoke all on function race_step(text, int, text) from public;
revoke all on function daub_card(text, int, int, int, text, boolean, text) from public;
grant execute on function race_step(text, int, text) to authenticated;
grant execute on function daub_card(text, int, int, int, text, boolean, text) to anon, authenticated;
`;

/** Table vs Table: named tables of phones sharing one board each (also applied on its own to the built-in project). Safe to run again. */
export const TABLES_SQL = `
-- Table vs Table: phones sit at named tables; each table shares one board (a phone card number 5000–9999).
create table if not exists live_tables (
  code text not null references live_games(code) on delete cascade,
  card_number int not null check (card_number between 5000 and 9999),
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (code, card_number)
);
create unique index if not exists live_tables_name on live_tables (code, lower(name));
-- Each phone is at one table at a time (stored as a fingerprint of the phone's private id).
create table if not exists live_table_members (
  code text not null references live_games(code) on delete cascade,
  device text not null,
  card_number int not null,
  name text check (char_length(name) <= 40),
  joined_at timestamptz not null default now(),
  primary key (code, device)
);
create index if not exists live_table_members_table on live_table_members (code, card_number);
-- A table's marked squares. "board" ("<code>-<table>") lets a phone hear about its own table only.
create table if not exists live_marks (
  code text not null references live_games(code) on delete cascade,
  card_number int not null,
  cell int not null check (cell between 0 and 48),
  is_on boolean not null,
  device text,
  at timestamptz not null default now(),
  board text not null,
  primary key (code, card_number, cell)
);
-- Marks are reported like daubs (the table is the player); "phone" keeps the per-phone limit.
alter table live_daubs add column if not exists phone text;
create index if not exists live_daubs_phone on live_daubs (code, phone, created_at);

revoke insert, update, delete on public.live_tables from anon, authenticated;
revoke insert, update, delete on public.live_table_members from anon, authenticated;
revoke insert, update, delete on public.live_marks from anon, authenticated;
grant select on public.live_tables to anon, authenticated;
grant select on public.live_table_members to anon, authenticated;
grant select on public.live_marks to anon, authenticated;
alter table live_tables enable row level security;
alter table live_table_members enable row level security;
alter table live_marks enable row level security;
drop policy if exists "read tables" on live_tables;
drop policy if exists "read table members" on live_table_members;
drop policy if exists "read marks" on live_marks;
create policy "read tables" on live_tables for select using (true);
create policy "read table members" on live_table_members for select using (true);
create policy "read marks" on live_marks for select using (true);

-- A phone starts a table and sits at it: the table's number, or 'closed', 'not_tables', 'bad_name',
-- 'name_taken' (names are unique ignoring capitals) or 'too_many_tables' (100 in a game).
create or replace function start_table(p_code text, p_table text, p_name text, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
declare
  d text := md5(p_device);
  t text := btrim(regexp_replace(coalesce(p_table, ''), '\\s+', ' ', 'g'));
  n int;
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if not exists (select 1 from live_games where code = p_code and def ? 'tables') then return 'not_tables'; end if;
  if char_length(t) < 1 or char_length(t) > 40 then return 'bad_name'; end if;
  if exists (select 1 from live_tables where code = p_code and lower(name) = lower(t)) then return 'name_taken'; end if;
  if (select count(*) from live_tables where code = p_code) >= 100 then return 'too_many_tables'; end if;
  select x into n from generate_series(5000, 9999) x
    where not exists (select 1 from live_tables where code = p_code and card_number = x) order by random() limit 1;
  insert into live_tables (code, card_number, name) values (p_code, n, t);
  delete from live_table_members where code = p_code and device = d;
  insert into live_table_members (code, device, card_number, name) values (p_code, d, n, left(nullif(btrim(coalesce(p_name, '')), ''), 40));
  return n::text;
exception when unique_violation then return 'name_taken';
end $fn$;

-- A phone sits at a table (leaving any other): 'ok', 'closed', 'no_table' or 'table_full' (6 phones).
create or replace function join_table(p_code text, p_table int, p_name text, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
declare
  d text := md5(p_device);
  nm text := left(nullif(btrim(coalesce(p_name, '')), ''), 40);
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  perform 1 from live_tables where code = p_code and card_number = p_table for update;
  if not found then return 'no_table'; end if;
  if exists (select 1 from live_table_members where code = p_code and device = d and card_number = p_table) then
    update live_table_members set name = nm where code = p_code and device = d;
    return 'ok';
  end if;
  if (select count(*) from live_table_members where code = p_code and card_number = p_table) >= 6 then return 'table_full'; end if;
  delete from live_table_members where code = p_code and device = d;
  insert into live_table_members (code, device, card_number, name) values (p_code, d, p_table, nm);
  return 'ok';
end $fn$;

-- A phone leaves its table (the table stays, so it can be joined again).
create or replace function leave_table(p_code text, p_device text) returns void
language sql security definer set search_path = public as $fn$
  delete from live_table_members where code = p_code and device = md5(p_device);
$fn$;

-- A phone at the table marks or unmarks a square for everyone there: 'ok', 'closed', 'not_joined' or 'slow'
-- (120 a minute from one phone). Also kept as a daub, with the table as the player, for Fastest Ear and Bingo Wrapped.
create or replace function mark_table(p_code text, p_table int, p_cell int, p_on boolean, p_song int, p_artist text, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
declare
  d text := md5(p_device);
  r record;
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if not exists (select 1 from live_table_members where code = p_code and device = d and card_number = p_table) then return 'not_joined'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 48 then return 'ok'; end if;
  if (select count(*) from live_daubs where code = p_code and phone = d and created_at > now() - interval '1 minute') >= 120 then return 'slow'; end if;
  insert into live_marks (code, card_number, cell, is_on, device, board) values (p_code, p_table, p_cell, coalesce(p_on, false), d, p_code || '-' || p_table)
    on conflict (code, card_number, cell) do update set is_on = excluded.is_on, device = excluded.device, at = now();
  select song, started_at, paused_at, paused_ms into r from live_races where code = p_code and ended_at is null limit 1;
  insert into live_daubs (code, card_number, cell, song, artist, is_on, device, phone, race, race_ms)
  values (p_code, p_table, p_cell, p_song, left(p_artist, 200), coalesce(p_on, false), 'table:' || p_table, d, r.song,
    case when r.song is null then null
      else greatest(0, (extract(epoch from coalesce(r.paused_at, now()) - r.started_at) * 1000)::int - r.paused_ms) end);
  return 'ok';
end $fn$;

-- Clear card: a phone at the table clears the board for everyone there.
create or replace function clear_table(p_code text, p_table int, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if not exists (select 1 from live_table_members where code = p_code and device = md5(p_device) and card_number = p_table) then return 'not_joined'; end if;
  update live_marks set is_on = false, device = md5(p_device), at = now() where code = p_code and card_number = p_table and is_on;
  return 'ok';
end $fn$;

-- BINGO from any phone at the table, with the table's name and saved board. Same limits as claim_bingo.
create or replace function claim_table(p_code text, p_table int, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if not exists (select 1 from live_table_members where code = p_code and device = md5(p_device) and card_number = p_table) then return 'not_joined'; end if;
  if exists (select 1 from live_claims where code = p_code and card_number = p_table and created_at > now() - interval '10 seconds') then return 'ok'; end if;
  if (select count(*) from live_claims where code = p_code and created_at > now() - interval '1 minute') >= 60 then return 'ok'; end if;
  insert into live_claims (code, card_number, name, marks) values (p_code, p_table,
    (select name from live_tables where code = p_code and card_number = p_table),
    coalesce((select array_agg(cell order by cell) from live_marks where code = p_code and card_number = p_table and is_on), '{}'));
  return 'ok';
end $fn$;

-- The host clears every table's board (a "Clear cards" round): 'ok' or 'not_host'.
create or replace function clear_marks(p_code text) returns text
language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from live_games where code = p_code and host = auth.uid()) then return 'not_host'; end if;
  delete from live_marks where code = p_code;
  return 'ok';
end $fn$;

revoke all on function start_table(text, text, text, text) from public;
revoke all on function join_table(text, int, text, text) from public;
revoke all on function leave_table(text, text) from public;
revoke all on function mark_table(text, int, int, boolean, int, text, text) from public;
revoke all on function clear_table(text, int, text) from public;
revoke all on function claim_table(text, int, text) from public;
revoke all on function clear_marks(text) from public;
grant execute on function start_table(text, text, text, text) to anon, authenticated;
grant execute on function join_table(text, int, text, text) to anon, authenticated;
grant execute on function leave_table(text, text) to anon, authenticated;
grant execute on function mark_table(text, int, int, boolean, int, text, text) to anon, authenticated;
grant execute on function clear_table(text, int, text) to anon, authenticated;
grant execute on function claim_table(text, int, text) to anon, authenticated;
grant execute on function clear_marks(text) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'live_tables') then
    alter publication supabase_realtime add table live_tables;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'live_table_members') then
    alter publication supabase_realtime add table live_table_members;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'live_marks') then
    alter publication supabase_realtime add table live_marks;
  end if;
end $$;
`;

/** One-time setup script the host pastes into Supabase → SQL Editor. Safe to run again. */
/** BINGO claims carry the phone's marks (also applied on its own to the built-in project). Safe to run again. */
export const CLAIM_MARKS_SQL = `
-- BINGO with the phone's marks: the host sees them against the squares that should be marked.
alter table live_claims add column if not exists marks int[];
alter table live_claims drop constraint if exists live_claims_marks_size;
alter table live_claims add constraint live_claims_marks_size check (marks is null or cardinality(marks) <= 49) not valid;

-- Same checks as claim_card; the marks are kept as distinct square numbers 0–48.
create or replace function claim_bingo(p_code text, p_card int, p_name text, p_device text, p_marks int[]) returns text
language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if not exists (select 1 from live_players where code = p_code and card_number = p_card and device = md5(p_device)) then return 'not_joined'; end if;
  if exists (select 1 from live_claims where code = p_code and card_number = p_card and created_at > now() - interval '10 seconds') then return 'ok'; end if;
  if (select count(*) from live_claims where code = p_code and created_at > now() - interval '1 minute') >= 60 then return 'ok'; end if;
  insert into live_claims (code, card_number, name, marks) values (p_code, p_card, left(nullif(p_name, ''), 40),
    case when p_marks is null then null
      else coalesce((select array_agg(distinct m order by m) from unnest(p_marks) m where m between 0 and 48), '{}') end);
  return 'ok';
end $fn$;
revoke all on function claim_bingo(text, int, text, text, int[]) from public;
grant execute on function claim_bingo(text, int, text, text, int[]) to anon, authenticated;
`;

export const SETUP_SQL = `-- Music Bingo live play
create table if not exists live_games (
  code text primary key,
  host uuid not null default auth.uid(),
  title text not null,
  def jsonb not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
create table if not exists live_players (
  id bigint generated always as identity primary key,
  code text not null references live_games(code) on delete cascade,
  card_number int not null check (card_number between 1 and 9999),
  name text check (char_length(name) <= 40),
  joined_at timestamptz not null default now()
);
create table if not exists live_claims (
  id bigint generated always as identity primary key,
  code text not null references live_games(code) on delete cascade,
  card_number int not null check (card_number between 1 and 9999),
  name text check (char_length(name) <= 40),
  created_at timestamptz not null default now()
);
-- Each card is held by one phone (stored as a fingerprint of the phone's private id).
alter table live_players add column if not exists device text;
delete from live_players a using live_players b
  where a.code = b.code and a.card_number = b.card_number and a.id > b.id;
create unique index if not exists live_players_one_phone_per_card on live_players (code, card_number);

-- Game extras for phones (hints, recently played, easy mode…): small, updated by the host.
alter table live_games add column if not exists extra jsonb not null default '{}'::jsonb;
alter table live_games drop constraint if exists live_games_extra_size;
alter table live_games add constraint live_games_extra_size check (pg_column_size(extra) <= 20000) not valid;

-- Limits, so nobody can fill this free project: game sizes, games per host, old games cleared out.
alter table live_games drop constraint if exists live_games_title_size;
alter table live_games add constraint live_games_title_size check (char_length(title) <= 200) not valid;
alter table live_games drop constraint if exists live_games_def_size;
alter table live_games add constraint live_games_def_size check (pg_column_size(def) <= 400000) not valid;
alter table live_games drop constraint if exists live_games_status_ok;
alter table live_games add constraint live_games_status_ok check (status in ('open', 'closed')) not valid;

-- Every new game: remove anyone's games older than 2 days, and stop one host from opening too many.
create or replace function live_games_before_insert() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  delete from live_games where created_at < now() - interval '2 days';
  if (select count(*) from live_games where host = new.host) >= 40 then
    raise exception 'too_many_games' using hint = 'This host has started too many live games recently.';
  end if;
  return new;
end $fn$;
drop trigger if exists live_games_limits on live_games;
create trigger live_games_limits before insert on live_games for each row execute function live_games_before_insert();

-- New Supabase projects don't expose tables to apps automatically: grant exactly what the rules below allow.
-- Phones join, leave and claim only through the functions below.
grant usage on schema public to anon, authenticated;
grant select on public.live_games to anon, authenticated;
grant insert, update, delete on public.live_games to authenticated;
revoke insert, update, delete on public.live_players from anon, authenticated;
revoke insert, update, delete on public.live_claims from anon, authenticated;
grant select on public.live_players to anon, authenticated;
grant select on public.live_claims to anon, authenticated;

-- A phone takes a card: 'ok' (also when this phone already holds it), 'taken', 'closed', 'not_printed',
-- 'full' (300 phone cards in this game) or 'too_many_cards' (8 on this phone).
create or replace function join_card(p_code text, p_card int, p_name text, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
declare
  d text := md5(p_device);
  holder text;
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if p_card < 1 or p_card > 9999 then return 'not_printed'; end if;
  if p_card < 5000 and not exists (
    select 1 from live_games g, jsonb_array_elements(coalesce(g.def->'printed', '[]'::jsonb)) e
    where g.code = p_code and (e->>0)::int = p_card
  ) then return 'not_printed'; end if;
  select device into holder from live_players where code = p_code and card_number = p_card;
  if found then
    if holder is distinct from d then return 'taken'; end if;
    update live_players set name = left(nullif(p_name, ''), 40) where code = p_code and card_number = p_card;
    return 'ok';
  end if;
  if (select count(*) from live_players where code = p_code) >= 300 then return 'full'; end if;
  if (select count(*) from live_players where code = p_code and device = d) >= 8 then return 'too_many_cards'; end if;
  insert into live_players (code, card_number, name, device) values (p_code, p_card, left(nullif(p_name, ''), 40), d);
  return 'ok';
exception when unique_violation then return 'taken';
end $fn$;

-- A phone gives a card back.
create or replace function leave_card(p_code text, p_card int, p_device text) returns void
language sql security definer set search_path = public as $fn$
  delete from live_players where code = p_code and card_number = p_card and device = md5(p_device);
$fn$;

-- BINGO from the phone holding the card: 'ok', 'closed' or 'not_joined'. Repeats within 10 seconds are ignored.
create or replace function claim_card(p_code text, p_card int, p_name text, p_device text) returns text
language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from live_games where code = p_code and status = 'open') then return 'closed'; end if;
  if not exists (select 1 from live_players where code = p_code and card_number = p_card and device = md5(p_device)) then return 'not_joined'; end if;
  if exists (select 1 from live_claims where code = p_code and card_number = p_card and created_at > now() - interval '10 seconds') then return 'ok'; end if;
  -- A flood of claims (more than 60 a minute in one game) is ignored.
  if (select count(*) from live_claims where code = p_code and created_at > now() - interval '1 minute') >= 60 then return 'ok'; end if;
  insert into live_claims (code, card_number, name) values (p_code, p_card, left(nullif(p_name, ''), 40));
  return 'ok';
end $fn$;

revoke all on function join_card(text, int, text, text) from public;
revoke all on function leave_card(text, int, text) from public;
revoke all on function claim_card(text, int, text, text) from public;
grant execute on function join_card(text, int, text, text) to anon, authenticated;
grant execute on function leave_card(text, int, text) to anon, authenticated;
grant execute on function claim_card(text, int, text, text) to anon, authenticated;

alter table live_games enable row level security;
alter table live_players enable row level security;
alter table live_claims enable row level security;

drop policy if exists "anyone reads games" on live_games;
drop policy if exists "host creates game" on live_games;
drop policy if exists "host updates game" on live_games;
drop policy if exists "host deletes game" on live_games;
drop policy if exists "join open game" on live_players;
drop policy if exists "read players" on live_players;
drop policy if exists "claim in open game" on live_claims;
drop policy if exists "host reads claims" on live_claims;

create policy "anyone reads games" on live_games for select using (true);
create policy "host creates game" on live_games for insert to authenticated with check (host = auth.uid());
create policy "host updates game" on live_games for update to authenticated using (host = auth.uid());
create policy "host deletes game" on live_games for delete to authenticated using (host = auth.uid());
create policy "join open game" on live_players for insert
  with check (exists (select 1 from live_games g where g.code = live_players.code and g.status = 'open'));
create policy "read players" on live_players for select using (true);
create policy "claim in open game" on live_claims for insert
  with check (exists (select 1 from live_games g where g.code = live_claims.code and g.status = 'open'));
create policy "host reads claims" on live_claims for select to authenticated
  using (exists (select 1 from live_games g where g.code = live_claims.code and g.host = auth.uid()));

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'live_players') then
    alter publication supabase_realtime add table live_players;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'live_claims') then
    alter publication supabase_realtime add table live_claims;
  end if;
end $$;
` + FASTEST_EAR_SQL + CLAIM_MARKS_SQL + TABLES_SQL;
