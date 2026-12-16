# Fastest Ear Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In live play, time each phone player's daub of the playing song, then show "⚡ Jordan spotted it in 1.6s!" on the players' screen and each player's own time on their phone.

**Architecture:**
- The DJ screen tells the live-play service when a song's race starts, pauses, resumes and ends.
- Phones send every daub and un-daub; the service stamps each one with the race time.
- When a race ends, the DJ screen fetches its daubs, judges them against the cards it can rebuild, and sends the results to the players' screen (BroadcastChannel) and to the phones (game extras).

**Tech Stack:** React 19, TypeScript, zustand, Supabase (Postgres functions and row rules), vitest with the in-memory live backend.

**Spec:** `docs/superpowers/specs/2026-12-16-fastest-ear-design.md`

## Global Constraints

- **Off by default:** a new Game extras key `fastestEar` (in `NO_EXTRAS`, false).
- **A race only runs** while:
  - `fastestEar` is on;
  - live play has a code;
  - the computer is online;
  - the game isn't finished;
  - `settings.screenShows` is `'none'` (or unset);
  - no hint is showing;
  - the song isn't revealed;
  - the song is in the phones' song list.
- **Wrong-daub limit:** 3 (a phone with 3 or more wrong daubs before its first hit is out for that song).
- **Timing:** the judge waits 1.5 s after a race ends; the players' screen banner shows for 6 s.
- **Phone daub limit:** 120 a minute per phone, enforced by the service.
- **Copy, exactly:**
  - Banner: `⚡ ${name} spotted it in ${t}!`
  - Phone, fastest: `⚡ Fastest! You spotted it in ${t}`
  - Phone, other places: `⚡ You spotted it in ${t} — ${ordinal(rank)} fastest`
  - DJ screen: `⚡ Fastest Ear: ${name} ${t} · ${n} spotted it`
  - No-name player: `Card #0123` (4-digit pad).
  - Time `t`: one decimal place plus `s` (`0.8s`, `12.4s`).
- **Song index:** the song's position among the card set's songs that aren't excluded. This is the same index `liveDef` and Easy mode use, and phones see it as song id `p${i}`.
- **Fair play:** the service never tells a phone whether a daub was right; races aren't readable by phones; daubs are readable only by the game's host.
- **Errors:** a phone ignores daub errors. The DJ screen shows the first race error once, as `Fastest Ear needs the newest setup script — copy it from Settings → Live play and run it again in Supabase → SQL Editor.` (the existing `friendly()` wording).
- **Ship it:**
  - Apply the database change to the built-in project `phmefsjdhxchntbfezqn` and add the same change to `SETUP_SQL`.
  - Commit trailer:
    ```
    Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
    Claude-Session: https://claude.ai/code/session_01Ju2imAjZ582LZBTUWcqvY4
    ```
  - No model IDs in commits.

## Review Focus

1. **A phone pausing mid-race** (Check a card pauses the music): race time excludes the paused stretch. Test in Task 2 (fake backend) and Task 3.
2. **"Play it yourself" song:** the race starts at **Played** (not when the prompt appears) and ends at Next (not at the gap after Played). Test in Task 3.
3. **Older live-play setup without the new functions:** the phone keeps working silently; the DJ screen shows one Fastest Ear line and the game carries on. Tests in Task 3 (race throws) and Task 4 (daub throws).
4. **Easy mode during a race:** phones must not see the playing song lit up until the race ends. Test in Task 3.
5. **A phone holding several cards** daubs the song on two cards: it counts once, with its quicker daub. Test in Task 1.

---

### Task 1: Judging and wording (pure)

**Files:**
- Create: `src/core/ear.ts`
- Test: `src/core/ear.test.ts`

**Interfaces:**
- Produces:
  - `interface RaceDaub { id: number; card: number; cell: number; song: number | null; artist: string | null; on: boolean; device: string; ms: number }`
  - `interface EarResult { card: number; name: string; device: string; ms: number }`
  - `interface EarRecord { songId: string; results: EarResult[] }`
  - `judgeRace(race: { song: number; artist: string }, daubs: RaceDaub[], cardAt: (n: number) => Card | null, nameOf: (n: number) => string): EarResult[]` returns results fastest first.
  - `earTime(ms: number): string`
  - `ordinal(n: number): string`
  - `cardLabel(n: number): string` returns `Card #0123`.
  - `badgeText(name: string, ms: number): string`
  - `phoneLine(rank: number, ms: number): string`
  - `djLine(r: EarResult[]): string`
  - `WRONG_LIMIT = 3`

- [ ] **Step 1: Write the failing tests** in `src/core/ear.test.ts`. Build cards by hand: `{ number, cells: [{kind:'song',songId:'p4'}, {kind:'artist',artist:'ABBA'}, {kind:'free'}, …] }`.
  - `a hit is the playing song's square or its artist's square`: song 4 on cell 0 hits; artist 'ABBA' on cell 1 hits when `race.artist === 'ABBA'`.
  - `a daub that doesn't match the card is thrown away`: the daub says song 4 but cell 0 holds `p7`, so there's no result, and it doesn't count as wrong either.
  - `un-daubs never count`
  - `one phone counts once, with its first hit`: one device, cards 5001 at 2100 ms and 5002 at 1800 ms (ids in arrival order 1 then 2). Expect a single result `{card: 5001, ms: 2100}`, because the first hit in arrival order counts. Arrival order matches ms order in practice, so the earlier arrival is the quicker one.
  - `two late daubs are fine, three wrong daubs put a phone out`: device A has 2 wrong then a hit, so A is in; device B has 3 wrong then a hit, so B is out.
  - `results are fastest first; a tie goes to the earlier arrival`
  - `wording`:
    - `earTime(1640) === '1.6s'`
    - `earTime(12_400) === '12.4s'`
    - `badgeText('Jordan', 1600) === '⚡ Jordan spotted it in 1.6s!'`
    - `phoneLine(1, 1600) === '⚡ Fastest! You spotted it in 1.6s'`
    - `phoneLine(3, 2400) === '⚡ You spotted it in 2.4s — 3rd fastest'`
    - `ordinal` is right for 1, 2, 3, 4, 11, 12, 13, 21 and 22.
    - `cardLabel(123) === 'Card #0123'`
    - `djLine` for two results gives `⚡ Fastest Ear: Jordan 1.6s · 2 spotted it`.

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/core/ear.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `src/core/ear.ts`.** Algorithm for `judgeRace`:
  1. Sort by `id`.
  2. Skip `on === false`.
  3. Look up `cardAt(card)?.cells[cell]`. If it's a song cell, it must equal `p${song}`; if it's an artist cell, it must equal `artist`; otherwise throw the daub away.
  4. A daub is a hit when the song index equals `race.song`, or when it's an artist cell and the artist equals `race.artist`.
  5. Per device: once it's resolved (in or out), ignore further daubs. On a hit: if `wrong >= WRONG_LIMIT` the device is out; otherwise push `{card, name: nameOf(card), device, ms}`. On a miss: `wrong++`.
  6. Stable sort by `ms`.

- [ ] **Step 4: Run them and check they pass.** Run `npx vitest run src/core/ear.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add src/core/ear.ts src/core/ear.test.ts && git commit -m "Fastest Ear: judging and wording"`

### Task 2: Live-play service: races and daubs

**Files:**
- Modify: `src/live/types.ts`, `src/live/fake.ts`, `src/live/supabase.ts`, `src/live/sql.ts`
- Test: `src/live/fake.test.ts` (create), `src/live/sql.test.ts`

**Interfaces:**
- Consumes: `RaceDaub` from Task 1.
- Produces on `LiveBackend`:
  - `daub(code: string, cardNumber: number, cell: number, what: { song?: number; artist?: string }, on: boolean, device: string): Promise<void>` resolves the same whether or not the daub was right.
  - `race(code: string, song: number, step: 'start' | 'pause' | 'resume' | 'end'): Promise<void>` is host only.
  - `raceDaubs(code: string, song: number): Promise<RaceDaub[]>` returns the daubs stamped during that race, oldest first. `device` is a fingerprint, never the raw id.
  - `playerNames(code: string): Promise<Record<number, string>>` returns the name each phone gave, by card number (blank names left out).
- `LiveExtra.ear?: { last?: { at: number; cards: Record<string, [ms: number, rank: number]> } }`. Its presence means Fastest Ear is on and phones report daubs.
- Fake backend: a `now?: () => number` option on `createFakeBackend` for tests (default `Date.now`).

- [ ] **Step 1: Write the failing tests** in `src/live/fake.test.ts`, using `createFakeBackend({ now: () => t })` with a mutable `t`.
  - `daubs during a race carry the race time; pauses don't count`:
    1. publish, join card 5001 with device 'd1', then `race(code, 4, 'start')` at t=1000;
    2. `t = 2000`, then pause; `t = 9000`, then resume; `t = 9500`, then daub;
    3. expect `raceDaubs(code, 4)` to give one daub with `ms === 1500` and `device !== 'd1'`.
  - `a daub while paused counts at the moment the clock stopped`
  - `only the phone holding the card can daub; outsiders are ignored silently`: `daub` with device 'd2' resolves and records nothing.
  - `daubs after the race ends, or with no race, are kept but not in raceDaubs`
  - `starting a race ends the open one`
  - `player names by card`: join with a name and with no name; only the named card is listed.

  In `src/live/sql.test.ts`, add `test('Fastest Ear: races are private, daubs readable only by the host, phones daub only through the function')`:
  - `SETUP_SQL` contains `create table if not exists live_races`;
  - `revoke all on public.live_races from anon, authenticated`;
  - `grant execute on function daub_card(text, int, int, int, text, boolean, text) to anon, authenticated`;
  - `grant execute on function race_step(text, int, text) to authenticated`;
  - `>= 120 then return 'ok'`;
  - `create policy "host reads daubs" on live_daubs`.

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/live`. Expected: FAIL, because `race` and `daub` don't exist.

- [ ] **Step 3: Implement the change.**
  - Add the three methods and the `LiveExtra.ear` doc comment to `types.ts`.
  - **Fake backend:** keep `races: Map<code, {song, start, pausedAt?, pausedMs, ended}>` and `daubs[]`. The fingerprint is `'#' + device`.
  - **`SETUP_SQL`:** append this section, safe to run again:
    - **Tables:**
      - `live_races` (code references `live_games` on delete cascade, song int, started_at, paused_at, paused_ms int default 0, ended_at; primary key (code, song));
      - `live_daubs` (id identity, code references `live_games` on delete cascade, card_number int, cell int check 0–48, song int, artist text ≤200, is_on boolean, device text, created_at, race int, race_ms int);
      - an index on `live_daubs (code, race)` and one on `(code, device, created_at)`.
    - **Access rules:**
      - `revoke all on public.live_races from anon, authenticated`;
      - `revoke insert, update, delete on public.live_daubs from anon, authenticated`;
      - `grant select on public.live_daubs to authenticated`;
      - turn on row-level security for both tables;
      - policy `"host reads daubs"` for select to authenticated, using the game's `host = auth.uid()`.
    - **`race_step(p_code, p_song, p_step) returns text`** (security definer):
      - if the caller isn't the game's host, return `'not_host'`;
      - `start` ends any open race, clears `race` on old daubs for this song, then upserts a fresh row;
      - `pause` sets `paused_at` if it isn't already set;
      - `resume` adds the paused milliseconds to `paused_ms` and clears `paused_at`;
      - `end` sets `ended_at`.
    - **`daub_card(p_code, p_card, p_cell, p_song, p_artist, p_on, p_device) returns text`** (security definer). It always returns `'ok'`. It records a row only when:
      - the game is open;
      - `md5(p_device)` holds the card;
      - fewer than 120 daubs came from that device in the last minute.

      It stamps `race` and `race_ms = greatest(0, ms(coalesce(paused_at, now()) - started_at) - paused_ms)` from the open race, if there is one.
    - **Grants:** `revoke all … from public`, then the execute grants exactly as the test expects.
  - **`supabase.ts`:**
    - `daub` calls `sb.rpc('daub_card', …)` and throws `friendly(error)` on error.
    - `race` calls `sb.rpc('race_step', …)`. It throws `friendly(error)` on an error, and `Error('Only this game’s host can run Fastest Ear.')` when the result isn't `'ok'`.
    - `raceDaubs` selects `id,card_number,cell,song,artist,is_on,device,race_ms` where `code` and `race` match, ordered by id, and maps the rows.
    - `playerNames` selects `card_number,name` from `live_players` for the code.
    - Add `daub_card|race_step` to `friendly()`'s "newest setup script" pattern.

- [ ] **Step 4: Run them and check they pass.** Run `npx vitest run src/live`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add src/live && git commit -m "Fastest Ear: races and daubs in live play"`

### Task 3: Running races from the DJ screen

**Files:**
- Create: `src/game/earState.ts`, `src/game/fastestEar.ts`
- Modify: `src/app/extrasStore.ts`, `src/core/types.ts`, `src/game/store.ts`, `src/game/broadcast.ts`
- Test: `src/game/fastestEar.test.ts` (set up like `src/game/remoteHost.test.ts`, with the fake backend and fake port)

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  - **`Extras.fastestEar: boolean`.**
  - **`Game.ears?: EarRecord[]`.**
  - **`AudienceMessage.ear?: { name: string; ms: number; at: number }`.**
  - **`src/game/earState.ts`** (no imports from the store): `useEar` (zustand) with state `{ open: { songId: string; index: number; manual: boolean; paused: boolean } | null; last: { songId: string; results: EarResult[]; at: number } | null; error: string | null }`.
  - **`src/game/fastestEar.ts`:**
    - `listenEar(): () => void` subscribes to `useGame` and `useNet`;
    - `earEnabled(): boolean`;
    - `setJudgeDelayMs(ms: number)` for tests (default 1500).
  - **Store additions:**
    - `addEar(rec: EarRecord): Promise<void>`, which appends to `game.ears` and saves;
    - `liveExtra()` adds `ear: { last }` when `fastestEar` is on. `last.cards` maps the card number to `[ms, rank]` for every result.
    - Easy mode's `called` leaves out `useEar.getState().open?.songId`.
    - `extrasForScreen` adds `ear: { name, ms, at }` from `useEar.last.results[0]` and `useEar.last.at` when `fastestEar` is on and there's a result.

- [ ] **Step 1: Write the failing tests** in `src/game/fastestEar.test.ts`.
  - **Setup:** turn on `fastestEar`, start live play, have a phone (device 'd1', named 'Jordan') join a card that holds the next song, and use `setJudgeDelayMs(0)`.
  - `a song that plays starts a race; the clip ending judges it`: play, then daub that cell with `fake.daub`. The clip ends (advance the controller's clock past `clipSec`, as the controller tests do). Then:
    - expect `useEar.getState().last.results[0].name === 'Jordan'`;
    - expect the game's `ears` to have one record;
    - expect the broadcast message to carry `ear.name === 'Jordan'`;
    - expect the extras `ear.last.cards['<card>'][1] === 1`.
  - `off by default: no race, no extras`
  - `no race while the players' screen shows the title`: set `screenShows: 'title'`, so no race starts.
  - `a hint ends the race`: daubs after `giveHint()` aren't in the results.
  - `Reveal ends the race`
  - `play-it-yourself: the race starts at Played and ends at Next`: use a port whose `play` resolves `'manual'`.
    - a daub before Played isn't timed;
    - a daub after Played is timed;
    - the race is still open in the gap after Played;
    - `next()` judges it.
  - `pausing stops the clock`: use the fake backend's `now`.
  - `replaying a song doesn't race again`
  - `Easy mode leaves out the playing song while it races`
  - `an old setup: the race fails, the DJ screen gets one error, the game carries on`: `fake.race` rejects. Expect `useEar.getState().error` to match `/newest setup script/`, and playback to continue.

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/game/fastestEar.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement the change.** `listenEar` runs on every store change.
  - **Start a race** when a new call was recorded (`game.calls` grew), its `songId === cs.currentId`, `earEnabled()` is true, no hint is showing (`songExtras(...).hints` is empty), the song isn't revealed, and the song has an index. Record `manual: cs.phase !== 'playing'`.
  - **End the race** when any of these happens: the current song changes; `!manual && cs.phase === 'gap'`; a hint shows; `revealed`; phase is `'done'` or `'idle'`; or `earEnabled()` becomes false.
  - **Pause and resume:** send `pause` on entering `'paused'` while open, and `resume` on leaving it.
  - **On end:**
    1. Send `race(…,'end')`, then wait for the judge delay.
    2. Get the daubs with `raceDaubs` and the names with `playerNames`, then judge them. Build cards with `phoneCard(liveDef(cardSet), n)`; a card with no name gets `cardLabel(n)`.
    3. Set `useEar.last`, call `addEar`, then `rebroadcast()`.
  - **Errors:** catch every backend call. Keep only the first message in `useEar.error`.
  - Every `race` call must go after the previous one (a small promise chain), so the steps can't swap order.

- [ ] **Step 4: Run them and check they pass.** Run `npx vitest run src/game src/live`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add src/game src/app/extrasStore.ts src/core/types.ts && git commit -m "Fastest Ear: races on the DJ screen"`

### Task 4: Screens: switch, DJ line, players' screen banner, phones

**Files:**
- Modify:
  - `src/ui/components/ExtrasSection.tsx`
  - `src/ui/pages/Console.tsx`
  - `src/ui/pages/Audience.tsx`
  - `src/ui/components/PlayerCards.tsx`
  - `src/ui/pages/Join.tsx`
- Test:
  - `src/ui/pages/Audience.test.tsx`
  - `src/ui/pages/Join.test.tsx` (or the PlayerCards test, if one exists)
  - `src/ui/pages/Console.test.tsx`
  - `src/ui/pages/Settings.test.tsx`

**Interfaces:**
- Consumes: `listenEar`, `useEar` (Task 3); `badgeText`, `phoneLine`, `djLine` (Task 1); `LiveBackend.daub` (Task 2).
- Produces: the `PlayerCards` `live` prop gains `daub?(n: number, cell: number, what: { song?: number; artist?: string }, on: boolean): void`.

- [ ] **Step 1: Write the failing tests.**
  - Settings: `Fastest Ear is a Game extra, off to start`. Expect a switch labelled "Fastest Ear" that isn't pressed.
  - Audience: `the Fastest Ear banner shows for 6 seconds`. Post a message with `ear: { name: 'Jordan', ms: 1600, at: Date.now() }`. Expect the text `⚡ Jordan spotted it in 1.6s!`, then expect it gone after advancing fake timers by 6 s.
  - Join (phone): `with Fastest Ear on, each daub and un-daub goes to the host; off, nothing does`. Set the fake backend's extra to `{ ear: {} }`, tap a square twice, and expect `fake.daub` called with `on: true` and then `on: false`.
  - Join: `the phone shows its own result`. Set the extra to `ear.last.cards = { '5001': [2400, 3] }` and expect the text `⚡ You spotted it in 2.4s — 3rd fastest`.
  - Join: `a failing daub doesn't bother the player`. `fake.daub` rejects; tapping still daubs and shows no error.
  - Console: `the DJ screen shows the latest result`. Set `useEar.setState({ last: {…two results} })` and expect `⚡ Fastest Ear: Jordan 1.6s · 2 spotted it`. With `useEar.error` set, expect the error text.

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/ui`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement the change.**
  - **ExtrasSection:** add the item in the `Phones (live play)` group with key `fastestEar`, title `Fastest Ear`, and this text: `Phones time how fast players daub each song. Between songs the players’ screen shows who spotted it first (“⚡ Jordan spotted it in 1.6s!”) and each phone shows its own time. Only while nothing gives the song away: not after a hint, and not while the players’ screen shows the title or artist.`
  - **Console:**
    - add an effect `useEffect(() => (g.live.code ? listenEar() : undefined), [g.live.code])`;
    - in the "Players’ screen shows" panel, add a line: the `djLine` of `useEar.last` (if any), then `useEar.error` (if any);
    - when `fastestEar` is on and `screenShows !== 'none'`, add a small note: `Fastest Ear waits while the players’ screen shows the song.`
  - **Audience:** add an `EarBanner` for the latest result. It's a top-centred bold banner, z-30, on top of the usual screen, and is hidden 6 s after `at` (same pattern as `Celebration`).
  - **PlayerCards:**
    - `toggle` and `undo` call `live?.daub?.(mine.number, i, what, on)` when `extra?.ear`;
    - `what` comes from the cell: song `p${i}` gives `{song: i}`, and an artist cell gives `{artist}`;
    - show `phoneLine` for this phone's best `[ms, rank]` across its cards, above the card.
  - **Join:** pass `daub: (n, cell, what, on) => void backend!.daub(code, n, cell, what, on, deviceId()).catch(() => {})`.

- [ ] **Step 4: Run them and check they pass.** Run `npx vitest run src/ui`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add src/ui && git commit -m "Fastest Ear: switch, DJ line, players’ screen banner, phones"`

### Task 5: Database, help, checks and release

**Files:**
- Modify: `src/help/topics.ts` (the `extras` topic, plus one line in the live-play topic), `README.md` (the Game extras list)
- Database: the built-in project `phmefsjdhxchntbfezqn`

- [ ] **Step 1: Apply the database change.** Use `mcp__Supabase__apply_migration` with name `fastest_ear` and the exact Fastest Ear section from `SETUP_SQL`. Then check it with `mcp__Supabase__execute_sql`: `select proname from pg_proc where proname in ('daub_card','race_step')` should return 2 rows. Also run `mcp__Supabase__get_advisors` (security) and expect no new warnings about `live_races` or `live_daubs`.
- [ ] **Step 2: Help and README.** Add a "Fastest Ear" item to the extras topic, using the switch's text plus: it needs live play, it doesn't run offline, and hosts who set up their own live play must re-run the setup script.
- [ ] **Step 3: Run the full checks.** Run `npx tsc -b && npx vitest run && npx vite build`. Expected: tsc prints nothing, every test passes, and the build ends with `precache`.
- [ ] **Step 4: Browser check** with Playwright against the dev server and the fake backend (`setLiveBackend` through a page script, as in earlier checks):
  - turn on Fastest Ear;
  - a phone page joins;
  - play a song and daub its square;
  - expect the banner on the players' screen and the phone's own line;
  - expect no page errors.
- [ ] **Step 5: Commit, push and release.** Commit, push the branch, merge to `main` (standing instruction), schedule the deploy check, and report to the host.
