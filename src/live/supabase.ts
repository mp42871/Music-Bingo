import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PhoneDef } from '../core/phone';
import { LIVE_REFUSALS, randomCode, type LiveBackend, type LiveClaim, type LiveExtra, type LiveTable } from './types';
import type { RemoteMsg } from './remote';
import { readPages } from './pages';

export const friendly = (e: { message?: string } | null, fallback: string) =>
  new Error(
    /too_many_games/.test(e?.message ?? '') ? 'You’ve started a lot of live games in the last two days — they clear out after two days. Try again later.'
      : /join_card|claim_card|leave_card|daub_card|race_step|live_daubs|start_table|join_table|leave_table|mark_table|clear_table|claim_table|clear_marks|live_tables|live_table_members|live_marks|schema cache|column/.test(e?.message ?? '') ? 'Live play needs the newest setup script — copy it from Settings → Live play and run it again in Supabase → SQL Editor.'
      : e?.message?.includes('relation') ? 'Live play isn’t set up yet — run the setup script in Supabase (Settings → Live play).'
      : e?.message?.includes('permission denied') ? 'Supabase is blocking access — run the latest setup script again in Supabase → SQL Editor (Settings → Live play → Copy setup script).'
        : e?.message || fallback,
  );

/** start_table's answer: the new table's number, or why not (as the player should see it). */
export function tableNumber(data: unknown): number {
  if (typeof data === 'string' && /^\d+$/.test(data)) return Number(data);
  throw new Error(LIVE_REFUSALS[data as string]?.(0) ?? 'Couldn’t start a table — the game may have ended.');
}
/** A table function's answer: fine, or the refusal as the player should see it. */
function tableOk(data: unknown, fallback: string) {
  if (data === 'ok' || data === undefined || data === null) return;
  const why = data === 'not_joined' ? 'not_at_table' : (data as string);
  throw new Error(LIVE_REFUSALS[why]?.(0) ?? fallback);
}
type MemberRow = { card_number: number; name: string | null; joined_at: string };

/** Live play on the host's own free Supabase project. */
type ClaimRow = { id: number; code: string; card_number: number; name: string | null; created_at: string; marks?: number[] | null };
const claimRow = (r: ClaimRow): LiveClaim => ({
  id: String(r.id), code: r.code, cardNumber: r.card_number, name: r.name ?? '', at: Date.parse(r.created_at), marks: r.marks ?? null,
});

type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
/**
 * BINGO with the phone's marks (claim_bingo). A live-play setup from before marks has no claim_bingo:
 * then the claim goes through claim_card without them, so it still reaches the host.
 */
export async function sendClaim(rpc: Rpc, a: { code: string; card: number; name: string; device: string; marks?: number[] }): Promise<unknown> {
  const base = { p_code: a.code, p_card: a.card, p_name: a.name, p_device: a.device };
  let res = await rpc('claim_bingo', { ...base, p_marks: a.marks ?? null });
  if (res.error && (res.error.code === 'PGRST202' || /claim_bingo/.test(res.error.message))) res = await rpc('claim_card', base);
  if (res.error) throw res.error;
  return res.data;
}

export function createSupabaseBackend(url: string, key: string): LiveBackend {
  const sb: SupabaseClient = createClient(url, key, { auth: { persistSession: true, storageKey: 'mb.live.auth' } });

  const ensureHost = async () => {
    const { data } = await sb.auth.getSession();
    if (data.session) return data.session.user.id;
    const { data: d, error } = await sb.auth.signInAnonymously();
    if (error || !d.user) throw new Error('Couldn’t sign in to Supabase. In Supabase → Authentication → Sign In / Providers, turn on “Anonymous sign-ins”.');
    return d.user.id;
  };

  const readTables = async (code: string): Promise<LiveTable[]> => {
    const [t, m] = await Promise.all([
      sb.from('live_tables').select('card_number,name').eq('code', code).order('card_number'),
      sb.from('live_table_members').select('card_number,name,joined_at').eq('code', code).order('joined_at'),
    ]);
    if (t.error) throw friendly(t.error, 'Couldn’t read the tables.');
    const at = (m.data ?? []) as MemberRow[];
    return ((t.data ?? []) as { card_number: number; name: string }[]).map((r) => {
      const here = at.filter((x) => x.card_number === r.card_number);
      return { number: r.card_number, name: r.name, players: here.map((x) => x.name ?? ''), seats: here.length };
    });
  };
  const rpc = async (fn: string, args: Record<string, unknown>, fallback: string) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw friendly(error, fallback);
    return data as unknown;
  };

  return {
    async publish(title: string, def: PhoneDef, reuse?: string) {
      const uid = await ensureHost();
      if (reuse) {
        const { data } = await sb.from('live_games').update({ title, def, status: 'open' }).eq('code', reuse).eq('host', uid).select('code');
        if (data?.length) return reuse;
      }
      // Tidy up this host's old games, then claim a free 4-digit code.
      await sb.from('live_games').delete().eq('host', uid).lt('created_at', new Date(Date.now() - 48 * 3600_000).toISOString());
      for (let i = 0; i < 20; i++) {
        const code = randomCode();
        const { error } = await sb.from('live_games').insert({ code, title, def, status: 'open' });
        if (!error) return code;
        if (!/duplicate|unique/i.test(error.message)) throw friendly(error, 'Couldn’t start live play.');
      }
      throw new Error('Couldn’t find a free game code — try again.');
    },
    async close(code) {
      await ensureHost();
      await sb.from('live_games').update({ status: 'closed' }).eq('code', code);
    },
    async forward(from, to) {
      const uid = await ensureHost();
      const { data } = await sb.from('live_games').select('def').eq('code', from).eq('host', uid).maybeSingle();
      if (!data) return;
      await sb.from('live_games').update({ def: { ...(data.def as object), next: to }, status: 'closed' }).eq('code', from).eq('host', uid);
    },
    watch(code, on) {
      const count = async () => {
        const { data } = await sb.from('live_players').select('card_number').eq('code', code);
        on.players((data ?? []).map((r: { card_number: number }) => r.card_number));
      };
      void count();
      // After a refresh, bring back BINGO claims from the last couple of minutes.
      // Every column: an older setup has no `marks`, a newer one does.
      void sb.from('live_claims').select('*').eq('code', code)
        .gt('created_at', new Date(Date.now() - 120_000).toISOString())
        .then(({ data }) => { for (const r of data ?? []) on.claim(claimRow(r)); });
      // Table vs Table: the tables and who's at them, now and on every change (a burst of changes reads once).
      let tableTimer: ReturnType<typeof setTimeout> | null = null;
      const tablesNow = () => { if (on.tables) void readTables(code).then(on.tables).catch(() => {}); };
      const tablesSoon = () => { if (!on.tables || tableTimer) return; tableTimer = setTimeout(() => { tableTimer = null; tablesNow(); }, 300); };
      tablesNow();
      const ch = sb.channel(`live-${code}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_players', filter: `code=eq.${code}` }, () => void count())
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'live_players' }, () => void count())
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_claims', filter: `code=eq.${code}` }, (p) => {
          on.claim(claimRow(p.new as ClaimRow));
        });
      if (on.tables) {
        ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_tables', filter: `code=eq.${code}` }, tablesSoon)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_table_members', filter: `code=eq.${code}` }, tablesSoon)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_table_members', filter: `code=eq.${code}` }, tablesSoon)
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'live_table_members' }, tablesSoon);
      }
      ch.subscribe();
      // Realtime can miss a change (a phone count is cheap): read the tables again every 15 s too.
      const poll = on.tables ? setInterval(tablesNow, 15_000) : null;
      return () => { if (poll) clearInterval(poll); if (tableTimer) clearTimeout(tableTimer); void sb.removeChannel(ch); };
    },
    async getGame(code) {
      const { data, error } = await sb.from('live_games').select('code,title,def,status').eq('code', code).maybeSingle();
      if (error) throw friendly(error, 'Couldn’t reach the game.');
      return data as never;
    },
    async gameStatus(code) {
      let res = await sb.from('live_games').select('status,next:def->>next,extra').eq('code', code).maybeSingle();
      // Before the newest setup script there's no "extra" column: ask without it.
      if (res.error && /extra/.test(res.error.message)) res = await sb.from('live_games').select('status,next:def->>next').eq('code', code).maybeSingle();
      if (res.error) throw friendly(res.error, 'Couldn’t reach the game.');
      if (!res.data) return null;
      const r = res.data as { status: 'open' | 'closed'; next: string | null; extra?: LiveExtra | null };
      return { status: r.status, ...(r.next ? { next: r.next } : {}), ...(r.extra && Object.keys(r.extra).length ? { extra: r.extra } : {}) };
    },
    async setExtra(code, extra) {
      const uid = await ensureHost();
      await sb.from('live_games').update({ extra }).eq('code', code).eq('host', uid);
    },
    async takenNumbers(code) {
      const { data } = await sb.from('live_players').select('card_number').eq('code', code);
      return (data ?? []).map((r: { card_number: number }) => r.card_number);
    },
    async join(code, cardNumber, name, device) {
      const { data, error } = await sb.rpc('join_card', { p_code: code, p_card: cardNumber, p_name: name || '', p_device: device });
      if (error) throw friendly(error, 'Couldn’t join — the game may have ended.');
      if (data !== 'ok') throw new Error(LIVE_REFUSALS[data as string]?.(cardNumber) ?? 'Couldn’t join — the game may have ended.');
    },
    async leave(code, cardNumber, device) {
      await sb.rpc('leave_card', { p_code: code, p_card: cardNumber, p_device: device });
    },
    async claim(code, cardNumber, name, device, marks) {
      let data: unknown;
      try { data = await sendClaim((fn, args) => sb.rpc(fn, args), { code, card: cardNumber, name: name || '', device, marks }); }
      catch (e) { throw friendly(e as { message: string }, 'Couldn’t send your BINGO — check your connection and try again.'); }
      if (data !== 'ok') throw new Error(LIVE_REFUSALS[data as string]?.(cardNumber) ?? 'Couldn’t send your BINGO — try again.');
    },
    async daub(code, cardNumber, cell, what, on, device) {
      const { error } = await sb.rpc('daub_card', {
        p_code: code, p_card: cardNumber, p_cell: cell, p_song: what.song ?? null, p_artist: what.artist ?? null, p_on: on, p_device: device,
      });
      if (error) throw friendly(error, 'Couldn’t send that daub.');
    },
    async race(code, song, step) {
      await ensureHost();
      const { data, error } = await sb.rpc('race_step', { p_code: code, p_song: song, p_step: step });
      if (error) throw friendly(error, 'Fastest Ear couldn’t reach live play.');
      if (data !== 'ok') throw new Error('Only this game’s host can run Fastest Ear.');
    },
    async raceDaubs(code, song) {
      const { data, error } = await sb.from('live_daubs').select('id,card_number,cell,song,artist,is_on,device,race_ms').eq('code', code).eq('race', song).order('id');
      if (error) throw friendly(error, 'Fastest Ear couldn’t read the daubs.');
      return (data ?? []).map((r: { id: number; card_number: number; cell: number; song: number | null; artist: string | null; is_on: boolean; device: string; race_ms: number | null }) => ({
        id: r.id, card: r.card_number, cell: r.cell, song: r.song, artist: r.artist, on: r.is_on, device: r.device, ms: r.race_ms ?? 0,
      }));
    },
    async playerNames(code) {
      const [{ data }, t] = await Promise.all([
        sb.from('live_players').select('card_number,name').eq('code', code),
        // An older setup has no tables: then there are none to name.
        sb.from('live_tables').select('card_number,name').eq('code', code),
      ]);
      return {
        ...Object.fromEntries((data ?? []).filter((r: { name: string | null }) => r.name).map((r: { card_number: number; name: string }) => [r.card_number, r.name])),
        ...Object.fromEntries(((t.error ? [] : t.data) ?? []).map((r: { card_number: number; name: string }) => [r.card_number, r.name])),
      };
    },
    tables: readTables,
    async startTable(code, tableName, name, device) {
      return tableNumber(await rpc('start_table', { p_code: code, p_table: tableName, p_name: name || '', p_device: device }, 'Couldn’t start a table — the game may have ended.'));
    },
    async joinTable(code, table, name, device) {
      tableOk(await rpc('join_table', { p_code: code, p_table: table, p_name: name || '', p_device: device }, 'Couldn’t join the table — the game may have ended.'), 'Couldn’t join the table — the game may have ended.');
    },
    async leaveTable(code, device) {
      await sb.rpc('leave_table', { p_code: code, p_device: device });
    },
    async tableMarks(code, table) {
      const { data, error } = await sb.from('live_marks').select('cell').eq('code', code).eq('card_number', table).eq('is_on', true).order('cell');
      if (error) throw friendly(error, 'Couldn’t read the table’s board.');
      return (data ?? []).map((r: { cell: number }) => r.cell);
    },
    async markTable(code, table, cell, on, what, device) {
      tableOk(await rpc('mark_table', {
        p_code: code, p_table: table, p_cell: cell, p_on: on, p_song: what.song ?? null, p_artist: what.artist ?? null, p_device: device,
      }, 'Couldn’t save that square — check your connection.'), 'Couldn’t save that square — check your connection.');
    },
    async clearTable(code, table, device) {
      tableOk(await rpc('clear_table', { p_code: code, p_table: table, p_device: device }, 'Couldn’t clear the board — check your connection.'), 'Couldn’t clear the board — check your connection.');
    },
    async claimTable(code, table, device) {
      tableOk(await rpc('claim_table', { p_code: code, p_table: table, p_device: device }, 'Couldn’t send your BINGO — check your connection and try again.'), 'Couldn’t send your BINGO — try again.');
    },
    watchTable(code, table, onMark) {
      // Only this table's squares: "board" is "<code>-<table>".
      const ch = sb.channel(`table-${code}-${table}`);
      const take = (p: { new: unknown }) => { const r = p.new as { cell?: number; is_on?: boolean }; if (typeof r.cell === 'number') onMark(r.cell, !!r.is_on); };
      ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_marks', filter: `board=eq.${code}-${table}` }, take)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_marks', filter: `board=eq.${code}-${table}` }, take)
        .subscribe();
      return () => { void sb.removeChannel(ch); };
    },
    async clearTables(code) {
      await ensureHost();
      const data = await rpc('clear_marks', { p_code: code }, 'Couldn’t clear the tables’ boards.');
      if (data !== 'ok') throw new Error('Only this game’s host can clear the boards.');
    },
    async undaubs(code) {
      try {
        const rows = await readPages<{ card_number: number; device: string }>((from, to) =>
          sb.from('live_daubs').select('card_number,device').eq('code', code).eq('is_on', false).order('id').range(from, to));
        return rows.map((r) => ({ card: r.card_number, device: r.device }));
      } catch (e) { throw friendly(e as { message: string }, 'Bingo Wrapped couldn’t read the game.'); }
    },
    async playerDevices(code) {
      const { data, error } = await sb.from('live_players').select('card_number,device').eq('code', code);
      if (error) throw friendly(error, 'Bingo Wrapped couldn’t read the game.');
      return Object.fromEntries((data ?? []).filter((r: { device: string | null }) => r.device).map((r: { card_number: number; device: string }) => [r.card_number, r.device]));
    },
    remote(secret, onMsg, onStatus) {
      // A broadcast channel nobody can find without the secret. Nothing is stored in the database.
      let ready = false, closed = false;
      const pending: RemoteMsg[] = [];
      const ch = sb.channel(`remote-${secret}`, { config: { broadcast: { self: false } } });
      const push = (m: RemoteMsg) => void ch.send({ type: 'broadcast', event: 'm', payload: m });
      ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (!closed) onMsg(payload as RemoteMsg); })
        .subscribe((status) => {
          if (closed) return;
          if (status === 'SUBSCRIBED') { ready = true; onStatus?.(true); for (const m of pending.splice(0)) push(m); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { ready = false; onStatus?.(false); }
        });
      return {
        send(m) {
          if (closed) return;
          if (ready) push(m);
          else { pending.push(m); if (pending.length > 10) pending.shift(); }
        },
        close() {
          if (closed) return;
          closed = true;
          // Give a last message (e.g. “ended”) a moment to go out before leaving.
          setTimeout(() => void sb.removeChannel(ch), 1000);
        },
      };
    },
  };
}
