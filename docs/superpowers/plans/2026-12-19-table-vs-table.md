# Table vs Table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new kind of game where phones join named tables of up to 6 and share one synced 6×6 or 7×7 board per table, saved on the live-play server.

**Architecture:** A table is a phone card: it gets a free number 5000–9999 and its board is `generateCard` of a *derived card set* (`tableSet`) at the game's size. The DJ store swaps in that derived set when the game has `tables`, so claims, checks, the winner tracker, planning and round masks keep working unchanged. Boards live in new Supabase tables; phones change them only through checking functions, get changes pushed (realtime filtered to their own board) and re-read every few seconds.

**Tech Stack:** React 19, TypeScript, zustand, Dexie, Supabase (Postgres functions + realtime), vitest + Testing Library, Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-19-table-vs-table-design.md`

## Global Constraints

- Normal (“Cards”) games must look and work exactly as now: no `tables` field, 3×3/4×4/5×5 patterns unchanged.
- Up to **100 tables** per game, **6 phones** per table, marking limited to **120 per phone per minute**.
- Table names: 1–40 characters after trimming and collapsing spaces, unique per game ignoring capitals.
- Board sizes: 6×6 needs 36 songs; 7×7 needs 48 with a free middle (index 24), 49 without. Column headers don’t carry over; boards draw from the whole playlist.
- BINGO: same 10-second wait per table as phone cards.
- Copy (typographic apostrophes): “How people play”, “Cards”, “Table vs Table”, “Start a table”, “Leave table”, “That name’s taken — join it, or pick another.”, “Clear the board for everyone at this table?”, “BINGO! The Ear Worms — table #5123”, “6 tables · 23 phones”.
- Online only. Quick game and Instant playlist stay Cards-only.
- Never put the Supabase secret key in the app; any new localStorage key goes on `DEVICE_ONLY` in `src/db/backupContents.test.ts`.
- No model IDs in commits; commit trailer as in earlier plans.

## Review Focus

- Two teammates tap the same square at once: every phone ends on the saved state after the next re-read (Task 6 test “a re-read replaces the phone’s board with the saved one”).
- A phone that slept through taps or a clear-card round shows the saved board on waking (Task 6 test “waking up re-reads the board”).
- Table names with only spaces, doubled spaces or different capitals: rejected, tidied, or counted as taken (Task 3 fake test + Task 2 SQL test).
- A normal game is untouched: 4×4/5×5 diamonds unchanged, the join page still offers cards (Task 1 pattern test; existing Join tests stay green).
- An old live-play setup without the table functions: starting a table says to run the newest setup script (Task 3 test on the Supabase error mapping).

---

### Task 1: Boards of 6 and 7 squares, and the table card set

**Files:**
- Modify: `src/core/types.ts`, `src/core/patterns.ts`, `src/ui/components/CardGrid.tsx`, `src/ui/components/PatternPicker.tsx`, `src/ui/components/RoundPlanEditor.tsx`, `src/ui/console/RoundDialog.tsx`, `src/game/store.ts` (only the `roundMasks` signature)
- Create: `src/core/tables.ts`, `src/core/tables.test.ts`
- Test: `src/core/patterns.test.ts`, `src/ui/components/CardGrid.test.tsx`

**Interfaces:**
- Produces:
  - `type CardSize = 3 | 4 | 5 | 6 | 7` in `types.ts`; `CardLayout.size: CardSize`; `Game.tables?: { size: 6 | 7 }`.
  - `masksFor(patternId, size: CardSize, customMask?)`, `roundMasks(g, size: CardSize)`; PatternPicker/RoundPlanEditor/RoundDialog `size: CardSize`.
  - `src/core/tables.ts`:
    - `TABLE_SIZES = [6, 7] as const`; `MAX_TABLES = 100`; `TABLE_SEATS = 6`.
    - `tableLayout(layout: CardLayout, size: 6 | 7): CardLayout` — `{ ...layout, size, headerMode: 'theme', themeCategory: undefined, columnCategories: [] }`.
    - `tableSet(set: CardSet, size: 6 | 7): CardSet` — same id/songs/seed/style, `layout: tableLayout(...)`, `cards: []`.
    - `gameCardSet(set: CardSet, game: Pick<Game, 'tables'>): CardSet` — `set` itself when no `tables`.
    - `tableSizeProblem(set: CardSet, size: 6 | 7): string | null`.

- [ ] **Step 1: Write the failing tests**

`src/core/tables.test.ts` (fixtures `catPool`, `layout` from `src/test/fixtures`; a set from `generateCardSet(catPool(), layout(), { seed: 1, count: 5, startNumber: 1 })`):
- `tableLayout turns a 5×5 category layout into a whole-playlist board` — size 7, `headerMode 'theme'`, `themeCategory` undefined, `columnCategories` `[]`, `cellContent` kept.
- `7×7 keeps the free middle; 6×6 has none` — `freeIndex(tableLayout(l, 7)) === 24`; with `freeCenter: false` → `null`; size 6 → `null`.
- `tableSet keeps the songs, seed and id, with no printed cards` — `cards` `[]`.
- `a phone’s board is the same as the host’s` — `phoneCard(liveDef(ts), 5123).cells` maps (via `p<i>` → `ts.songs` active index) to the same song ids as `findCard(ts, 5123)!.card.cells`, for `ts = tableSet(set, 7)`; 48 songs + 1 free.
- `tableSizeProblem` — a 35-song set → `'6×6 needs 36 songs — this card set has 35.'`; 36 → `null`; 7×7 with free middle on 47 songs → `'7×7 needs 48 songs — this card set has 47.'`; free middle off needs 49; an `artistBingo` set counts artists (`'… needs 36 artists — this card set has N.'`).
- `gameCardSet` — returns the same object without `tables`; with `{ tables: { size: 6 } }` returns a set whose `layout.size` is 6.

`src/core/patterns.test.ts`, add:
- `patterns scale to 6×6 and 7×7` — `masksFor('line', 7)` has 16 masks of 7; `masksFor('fourCorners', 7)` is `[[0, 6, 42, 48]]`; `masksFor('blackout', 6)[0]` has 36 cells; `masksFor('largeDiamond', 7)[0]` contains 3 and 45 (radius 3) and not 24.
- `4×4 and 5×5 diamonds are unchanged` — snapshot the current `masksFor('largeDiamond', 4|5)` and `masksFor('plus', 4|5)` as literal arrays (write them from the current output before changing code).

`src/ui/components/CardGrid.test.tsx`, add: `fitSize works for 6 and 7 columns` — `fitSize('Song', 6)` and `fitSize('Song', 7)` match `/^\d+(\.\d+)?cqmin$/` and the 7 value is smaller than the 5 value.

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run src/core/tables.test.ts src/core/patterns.test.ts src/ui/components/CardGrid.test.tsx`
Expected: FAIL — `tables.ts` missing, `fitSize(…, 7)` gives `NaNcqmin`, largeDiamond 7 wrong.

- [ ] **Step 3: Implement**

- `types.ts`: `CardSize`, widen `CardLayout.size`, add `Game.tables`.
- `patterns.ts`: `size: CardSize`; `largeDiamond` radius `n === 3 ? 1 : n === 7 ? 3 : 2` (others unchanged).
- `CardGrid.tsx`: `fitSize` base adds `6: 2.9, 7: 2.5`; `headSize` adds `6: 2.8, 7: 2.4`.
- Widen the `3 | 4 | 5` props listed above to `CardSize` (QuickGame and `quickGame.ts` keep `3 | 4 | 5`).
- `tables.ts` as in Interfaces; `tableSizeProblem` uses `validatePool(setPool(set), tableLayout(set.layout, size)).columns[0]` for `available`/`needed`, unit `artists` for `artistBingo`.

- [ ] **Step 4: Run to see them pass, plus type-check**

Run: `npx vitest run src/core src/ui/components/CardGrid.test.tsx && npx tsc -b --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/core src/ui/components src/ui/console/RoundDialog.tsx src/game/store.ts
git commit -m "Table vs Table: 6×6 and 7×7 boards and the table card set"
```

---

### Task 2: Live-play server — tables, members, marks and table claims

**Files:**
- Modify: `src/live/sql.ts`, `src/live/sql.test.ts`
- Apply: migration `table_vs_table` on Supabase project `phmefsjdhxchntbfezqn`

**Interfaces:**
- Produces `TABLES_SQL` (exported, appended to `SETUP_SQL`) with:
  - tables `live_tables (code, card_number 5000–9999, name 1–40, created_at, pk (code, card_number))` + unique index `live_tables_name on live_tables (code, lower(name))`;
    `live_table_members (code, device, card_number, name ≤40, joined_at, pk (code, device))`;
    `live_marks (code, card_number, cell 0–48, is_on, device, at, board text generated always as (code || ':' || card_number) stored, pk (code, card_number, cell))`;
    `live_daubs.phone text` + index `(code, phone, created_at)`.
  - Functions (all `security definer`, `md5(p_device)` as the phone’s fingerprint):
    - `start_table(p_code text, p_table text, p_name text, p_device text) returns text` — the new number as text, or `closed` / `not_tables` (def has no `tables`) / `bad_name` / `name_taken` / `too_many_tables` (≥100). Name tidied with `btrim(regexp_replace(p_table, '\s+', ' ', 'g'))`. Moves the phone from any other table.
    - `join_table(p_code text, p_table int, p_name text, p_device text) returns text` — `ok` / `closed` / `no_table` / `table_full` (≥6); locks the table row `for update`; same phone again just updates its name; moves the phone from any other table.
    - `leave_table(p_code text, p_device text) returns void`.
    - `mark_table(p_code text, p_table int, p_cell int, p_on boolean, p_song int, p_artist text, p_device text) returns text` — `ok` / `closed` / `not_joined` / `slow` (≥120 daub rows with this `phone` in the last minute); upserts `live_marks`; inserts a `live_daubs` row with `device = 'table:' || p_table`, `phone = md5(p_device)` and the open race’s time (same formula as `daub_card`).
    - `clear_table(p_code text, p_table int, p_device text) returns text` — member only; `update live_marks set is_on = false … where is_on`.
    - `claim_table(p_code text, p_table int, p_device text) returns text` — `ok` / `closed` / `not_joined`; 10-second and 60-a-minute rules as `claim_bingo`; inserts `live_claims` with the table’s name and `marks` = the board’s marked cells (`'{}'` when none).
    - `clear_marks(p_code text) returns text` — host only (`not_host`), deletes the game’s marks.
  - Grants: `revoke insert, update, delete` on the three tables from anon/authenticated; `grant select` to anon/authenticated; RLS on with `using (true)` select policies; execute on the phone functions to anon/authenticated, `clear_marks` to authenticated; the three tables added to `supabase_realtime`.

- [ ] **Step 1: Write the failing test** — `src/live/sql.test.ts`:

```ts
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
```

- [ ] **Step 2: Run** `npx vitest run src/live/sql.test.ts` — Expected: FAIL (no `live_tables`).
- [ ] **Step 3: Write `TABLES_SQL`** as in Interfaces, idempotent like the other blocks; append to `SETUP_SQL`.
- [ ] **Step 4: Run** `npx vitest run src/live/sql.test.ts` — Expected: PASS.
- [ ] **Step 5: Apply to the built-in project** — wake it (curl `rpc/game_status`), apply `TABLES_SQL` with `mcp__Supabase__apply_migration` name `table_vs_table`, then `execute_sql`: `select count(*) from pg_proc where proname in ('start_table','join_table','leave_table','mark_table','clear_table','claim_table','clear_marks')` → Expected `7`; and curl `rpc/start_table` with `{"p_code":"0000","p_table":"x","p_name":"","p_device":"d"}` and the publishable key → Expected `"closed"`.
- [ ] **Step 6: Commit** `git commit -m "Table vs Table: live-play server tables and functions"` (sql.ts, sql.test.ts).

---

### Task 3: Live backends — table methods (types, fake, Supabase)

**Files:**
- Modify: `src/live/types.ts`, `src/live/fake.ts`, `src/live/supabase.ts`, `src/core/phone.ts`
- Test: `src/live/fake.test.ts`, create `src/live/tables.test.ts`

**Interfaces:**
- Consumes: Task 2 function names and refusal codes.
- Produces (in `types.ts`):
  - `PhoneDef.tables?: true` (in `phone.ts`).
  - `interface LiveTable { number: number; name: string; players: string[]; seats: number }` (`players`: first names given, `''` for none, oldest first; `seats` = phones at it).
  - `LiveBackend` additions:
    - `watch(code, on: { players(cards: number[]): void; claim(c: LiveClaim): void; tables?(t: LiveTable[]): void })` — `tables` gets the list now and on every change.
    - `tables(code): Promise<LiveTable[]>` (by number)
    - `startTable(code, tableName, name, device): Promise<number>`
    - `joinTable(code, table, name, device): Promise<void>`
    - `leaveTable(code, device): Promise<void>`
    - `tableMarks(code, table): Promise<number[]>` (sorted)
    - `markTable(code, table, cell, on, what: { song?: number; artist?: string }, device): Promise<void>`
    - `clearTable(code, table, device): Promise<void>`
    - `claimTable(code, table, device): Promise<void>`
    - `watchTable(code, table, onMark: (cell: number, on: boolean) => void): () => void`
    - `clearTables(code): Promise<void>` (host)
    - `playerNames` also returns table names by table number.
  - `LIVE_REFUSALS` additions: `name_taken: () => 'That name’s taken — join it, or pick another.'`, `table_full: () => 'That table is full (6 phones). Pick another, or start a new table.'`, `too_many_tables: () => 'This game has 100 tables already — join one of them.'`, `no_table: () => 'That table isn’t in this game any more — pick another.'`, `not_at_table: () => 'You’re not at this table any more — pick it again from the list.'`, `bad_name: () => 'Give your table a name (up to 40 letters).'`, `not_tables: () => 'This game isn’t a Table vs Table game.'`, `slow: () => 'Slow down — too many taps in a minute.'`.
  - `supabase.ts`: `export function tableNumber(data: unknown): number` (`'5123'` → 5123, a refusal code → throws its `LIVE_REFUSALS` copy); `friendly()` also maps messages naming `start_table|join_table|leave_table|mark_table|clear_table|claim_table|clear_marks|live_tables|live_marks|live_table_members` to the “needs the newest setup script” copy (export `friendly` for the test).

- [ ] **Step 1: Write the failing tests**

`src/live/fake.test.ts` (game published with a def carrying `tables: true`):
- `a phone starts a table and sits at it` — number in 5000–9999; `tables(code)` → `[{ number, name: 'The Ear Worms', players: ['Sam'], seats: 1 }]`.
- `table names are tidied and unique ignoring capitals` — `'  The   Ear Worms '` stored as `'The Ear Worms'`; then `'the ear worms'` rejects with the `name_taken` copy; `'   '` rejects with `bad_name`.
- `a seventh phone can’t join a table; a phone is at one table at a time` — 7th `joinTable` rejects with `table_full`; a member joining another table leaves the first (`seats` drop).
- `only phones at the table can mark it; teammates get the change` — non-member `markTable` rejects with `not_at_table`; a member’s mark shows in `tableMarks`; `watchTable` for that table gets `(cell, true)`, a watcher on another table gets nothing.
- `a table’s BINGO carries its name and its board` — `claimTable` → host watch gets a claim with `name 'The Ear Worms'` and `marks` = the board’s cells.
- `marks are reported like daubs, with the table as the player` — during a `race(code, 3, 'start')`, a mark with `{ song: 3 }` shows in `raceDaubs(code, 3)` with `device 'table:<n>'`; an un-mark shows in `undaubs` with `card <n>`.
- `clearTable clears one board; clearTables clears all` .
- `100 tables at most` — the 101st `startTable` rejects with `too_many_tables`.
- `watch reports tables` — `tables` callback receives the list after a start and a leave.
- `playerNames includes tables`.
- `startTable refuses in a normal game` — `not_tables`.

`src/live/tables.test.ts`:
- `tableNumber reads the number or the refusal` — `tableNumber('5123') === 5123`; `tableNumber('name_taken')` throws the copy.
- `an old setup without the table functions asks for the newest setup script` — `friendly({ message: 'Could not find the function public.start_table' }, 'x').message` is the newest-setup copy.

- [ ] **Step 2: Run** `npx vitest run src/live` — Expected: FAIL (methods missing).
- [ ] **Step 3: Implement** the types, then the fake (in-memory, same rules and messages; `watchTable` listeners per `code:table`), then Supabase:
  - RPC calls to Task 2’s functions; `not_joined` → `not_at_table` copy.
  - `tables(code)`: read `live_tables` and `live_table_members` (name, card_number, joined_at) and merge.
  - `watchTable`: channel `table-${code}-${table}` on `live_marks` INSERT/UPDATE with `filter: board=eq.${code}:${table}`, calling `onMark(row.cell, row.is_on)`.
  - `watch` with `tables`: also subscribe to `live_tables` INSERT (filter code), `live_table_members` INSERT/UPDATE (filter code) and DELETE (no filter), each re-reading `tables(code)`.
  - `clearTables`: `rpc('clear_marks')`; `playerNames`: also read `live_tables` (ignore an error from an old setup).
- [ ] **Step 4: Run** `npx vitest run src/live && npx tsc -b --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Table vs Table: live backends for tables"`.

---

### Task 4: The DJ store runs table games

**Files:**
- Modify: `src/game/store.ts`, `src/ui/pages/Check.tsx`
- Create: `src/game/tables.test.ts`

**Interfaces:**
- Consumes: `gameCardSet` (Task 1), backend table methods (Task 3).
- Produces:
  - `LiveState.tables: LiveTable[]` (`NO_LIVE.tables = []`).
  - In a table game: `cardSet` in the store is `gameCardSet(stored, game)`; the published def is `{ ...liveDef(cardSet), tables: true }`; `live.phoneCards` = every table’s number; `live.players` = phones at tables; `players()` from the watch is ignored.
  - `startRound(…, clear = true)` in a table game also calls `backend.clearTables(code)`.
  - Wrapped in a table game: `devices` = `{ [n]: 'table:' + n }` for every table, `phoneCards` = number of tables.
  - `AudienceMessage.tables?: true`; title `'Table vs Table'`; no `phoneUrl` in a table game.
  - Check page uses `gameCardSet`.

- [ ] **Step 1: Write the failing tests** — `src/game/tables.test.ts` (setup like `wrapped.test.ts`, game saved with `tables: { size: 7 }`):
- `a table game plays on 7×7 boards and tells phones it’s Table vs Table` — `useGame.getState().cardSet!.layout.size === 7`; `(await fake.getGame(code))!.def` has `tables: true` and `layout.size === 7`.
- `tables at the game are counted as cards in play` — after `fake.startTable(code, 'Ear Worms', 'Sam', 'd1')` and a teammate join: `live.tables` has it, `live.phoneCards` `[n]`, `live.players === 2`.
- `a table’s BINGO is checked on its 7×7 board` — after calling the board’s top row songs (record calls for the 7 songs of `findCard(cardSet, n)` row 0 via the controller or `game.calls`), `fake.claimTable` → `live.claims[0]` `valid: true`; with no songs played, `missing` is 6 or 7 (a 7×7 line).
- `a clear-card round clears every table’s board` — mark a cell, `startRound('line', undefined, true)` → `fake.tableMarks(code, n)` → `[]`.
- `Wrapped counts a table as one player` — three un-marks by two teammates → `computeAwards`’ Overthinker names `['Ear Worms']` (finish the game with Wrapped on and read `game.wrapped`).
- `a normal game still sends no tables flag` — default game: def has no `tables`, `cardSet.layout.size === 5`.
- `the players’ screen says Table vs Table` — last screen message `title === 'Table vs Table'`, `tables === true`, `phoneUrl` undefined.

- [ ] **Step 2: Run** `npx vitest run src/game/tables.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** in `store.ts` (load, `goLive` watch with `tables`, `startRound`, `wrappedAwards`, `broadcast`) and `Check.tsx`.
- [ ] **Step 4: Run** `npx vitest run src/game src/ui/pages/Check.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Table vs Table: the DJ store runs table games"`.

---

### Task 5: Start page — “How people play”

**Files:**
- Modify: `src/ui/pages/Home.tsx`
- Test: `src/ui/pages/Home.test.tsx`

**Interfaces:**
- Consumes: `TABLE_SIZES`, `tableSizeProblem` (Task 1), `useOnline`.
- Produces: games started with Table vs Table carry `tables: { size }`.

- [ ] **Step 1: Write the failing tests** (`Home.test.tsx`):
- `Cards is the default and starts a normal game` — the “How people play” group has “Cards” checked; Open the DJ console saves a game without `tables`.
- `Table vs Table with 7×7 starts a table game` — pick “Table vs Table”, then “7×7”; the saved game has `tables: { size: 7 }`; “Paper cards handed out” text isn’t shown.
- `a board size the card set can’t fill is disabled, with a note` — a 40-song set: “7×7” radio disabled and the page shows `'7×7 needs 48 songs — this card set has 40.'`; 6×6 enabled.
- `Table vs Table is off while offline` — with `useNet` offline, the radio is disabled and the page shows `'Table vs Table needs the internet — phones play over live play.'`.

- [ ] **Step 2: Run** `npx vitest run src/ui/pages/Home.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement**: a `fieldset` “How people play” with radios Cards / Table vs Table (+ one-line descriptions “Paper cards and phones” / “Phones in teams of up to 6, one shared board per table”); when tables: “Board size” radios 6×6 / 7×7 (first size that fits picked by default; disabled ones show their `tableSizeProblem`); `RoundPlanEditor size` = table size; the aim-for note drops “and say which paper cards are handed out”; `start()` adds `tables`. Falls back to Cards when offline.
- [ ] **Step 4: Run** `npx vitest run src/ui/pages/Home.test.tsx` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Table vs Table: choose it on the start page"`.

---

### Task 6: Phones — join a table and play on the shared board

**Files:**
- Create: `src/ui/components/TablePlay.tsx`, `src/ui/components/TablePlay.test.tsx`
- Modify: `src/ui/pages/Join.tsx`, `src/ui/pages/Join.test.tsx`, `src/db/backupContents.test.ts`

**Interfaces:**
- Consumes: Task 3 backend methods, `phoneCard`, `CardGrid`, `phoneLine`.
- Produces:
  - `export interface TableApi { tables(): Promise<LiveTable[]>; start(tableName: string, name: string): Promise<number>; join(n: number, name: string): Promise<void>; leave(): Promise<void>; marks(n: number): Promise<number[]>; mark(n: number, cell: number, on: boolean, what: { song?: number; artist?: string }): Promise<void>; clear(n: number): Promise<void>; claim(n: number): Promise<void>; watch(n: number, onMark: (cell: number, on: boolean) => void): () => void }`
  - `export function TablePlay({ def, extra, storageKey, api }: { def: PhoneDef; extra?: LiveExtra; storageKey: string; api: TableApi })`
  - `export function setTablePollMs(ms: number)` (default 5000).
  - Saved shape at `storageKey` (shared with Join’s `mb.join.<code>`): `{ name: string; cards: []; active: 0; table?: number; taps?: { cell: number; on: boolean }[] }`.

Behaviour (spec §2–3): lobby = name field (“Your first name (optional)”), “Start a table” (input “Table name” + button), list of tables polled every `pollMs` (name, first names, “3 of 6”, Join disabled when full). At a table: table name + `#5123`, teammates’ names, round line, info panel, Fastest Ear line for the table number, Easy mode, board (banner shows the table name), Undo (this phone’s last tap), Clear card (confirm “Clear the board for everyone at this table?”), BINGO! (disabled 10 s, “Sent! The host is checking table #5123.”), “Leave table”. Taps update the board at once, then `api.mark`; `slow`/refusals show the message and re-read. The board re-reads every `pollMs`, on `visibilitychange` to visible, on `online`, and when `extra.round.n` changes; a re-read started before the latest local tap is ignored. A `not_at_table` refusal returns to the lobby with its message.

- [ ] **Step 1: Write the failing tests** (`TablePlay.test.tsx`, fake backend, `setTablePollMs(50)`, two phones = two `TableApi`s with devices `d1`/`d2`):
- `the lobby lists tables with who’s at them and full tables can’t be picked` — “Ear Worms · Sam, Alex · 2 of 6”; a 6-phone table’s Join button disabled.
- `starting a table shows its board` — 36 gridcells for a 6×6 def; heading shows the name.
- `a taken name says so` — `'That name’s taken — join it, or pick another.'` for `'ear worms'`.
- `a tap shows on a teammate’s phone` — phone 1 taps a square; phone 2’s same gridcell becomes `data-marked="true"`.
- `Undo takes back this phone’s last tap only` — phone 2 taps A, phone 1 taps B, phone 1 Undo → B off, A on.
- `Clear card clears the board for everyone` — confirm text matched; phone 2’s marks clear.
- `BINGO sends the table’s claim and waits 10 seconds` — `fake.claims[0]` has the table number and name; button disabled.
- `Leave table goes back to the list`.
- `a re-read replaces the phone’s board with the saved one` — a mark written straight to the fake (no push) appears after the poll; a stale local mark the server doesn’t have disappears.
- `waking up re-reads the board` — with a long poll, `document.dispatchEvent(new Event('visibilitychange'))` (visibilityState visible) shows a mark made meanwhile.
- `a reload goes straight back to the table` — unmount, render again with the same `storageKey` → board shown.

`Join.test.tsx`, add: `a Table vs Table game asks phones to start or pick a table` — “Start a table” shown, “Give me a random card” not.
`backupContents.test.ts`: add `'ui/components/TablePlay.tsx': 'a player’s own phone: their table and taps'`.

- [ ] **Step 2: Run** `npx vitest run src/ui/components/TablePlay.test.tsx src/ui/pages/Join.test.tsx src/db/backupContents.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `TablePlay.tsx`; in `Join.tsx` render it when `game.def.tables` (api bound to `deviceId()`), skip card joins in `carryInto` for table games (keep the name), and include the saved `table` in the Game over “You won” check.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Table vs Table: phones join tables and share a board"`.

---

### Task 7: DJ screen, players’ screen and History show tables

**Files:**
- Modify: `src/ui/pages/Console.tsx`, `src/ui/console/WinnerTracker.tsx`, `src/ui/console/GamePlan.tsx`, `src/ui/console/ClaimPanel.tsx`, `src/ui/components/ClaimChecker.tsx`, `src/ui/pages/Audience.tsx`, `src/game/broadcast.ts`, `src/ui/pages/History.tsx`
- Create: `src/ui/console/TablesPanel.tsx`
- Test: `src/ui/pages/Console.test.tsx`, `src/ui/pages/Audience.test.tsx`, `src/ui/pages/History.test.tsx`

**Interfaces:**
- Consumes: `LiveState.tables`, `AudienceMessage.tables` (Task 4).
- Produces: `WinnerTracker`/`BingoBar` optional `names?: Record<number, string>` (tables mode); `GamePlan` optional `tables?: boolean` (hides paper cards); `ClaimChecker`/`ClaimPanel` optional `names?: Record<number, string>` (prefills Winner name, labels “Table #5123”); `TablesPanel({ tables }: { tables: LiveTable[] })`.

- [ ] **Step 1: Write the failing tests**
- Console (table game, fake backend): `the DJ screen counts tables and phones` — chip text contains `'1 table · 2 phones'`; TablesPanel lists “Ear Worms” with “Sam, Alex”.
- Console: `a table’s BINGO reads with its name and records it` — alert contains `'BINGO! Ear Worms — table #'`; Record winner → current round winner `name 'Ear Worms'`.
- Console: `the winner tracker lists tables by name` — heading “Tables with bingo”.
- Audience: `a table’s celebration shows the table name` — message `{ tables: true, celebrate: { card: 5123, name: 'Ear Worms', at: now } }` → celebration text `'Ear Worms'` and no `'Card #5123'`.
- History: `table games show tables as winners` — a game with `tables` and a winner `{ cardNumber: 5123, name: 'Ear Worms' }` shows `'Ear Worms'` and `'table #5123'`, and the list item says `'Table vs Table'`.

- [ ] **Step 2: Run** `npx vitest run src/ui/pages/Console.test.tsx src/ui/pages/Audience.test.tsx src/ui/pages/History.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** as in Interfaces; Console passes `names` from `g.live.tables`, hides the Phone-card URL in table games, and the custom-pattern picker uses `cardSet.layout.size` (already 6/7 via Task 4).
- [ ] **Step 4: Run** the same command plus `npx vitest run src/ui/console` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Table vs Table: DJ screen, players’ screen and History"`.

---

### Task 8: Help, tutorial note, README, browser check

**Files:**
- Modify: `src/help/topics.ts`, `src/help/topics.test.ts`, `src/ui/pages/Tutorial.tsx`, `README.md`

- [ ] **Step 1: Write the failing test** (`topics.test.ts`): `Table vs Table has a help topic` — topic `tables` in group `'Phones (live play)'`, title `'Table vs Table (teams on phones)'`, body contains `'How people play'`, `'6×6'`, `'7×7'`, `'Start a table'`, `'up to 6 phones'`, `'Clear the board for everyone at this table?'`; `start-game` body links `?t=tables`.
- [ ] **Step 2: Run** `npx vitest run src/help` — Expected: FAIL.
- [ ] **Step 3: Write** the topic, the `start-game` link, a one-line Tutorial note on the print step (“Teams? Pick **Table vs Table** when you start the game — no printing at all.”), and a README section “Table vs Table”.
- [ ] **Step 4: Run** `npx vitest run && npm run build` — Expected: all tests pass; build OK.
- [ ] **Step 5: Browser check** (scratchpad Playwright script, dev server on 127.0.0.1:5173, fake backend as in earlier checks): start a Table vs Table 6×6 game; two phone pages join “Ear Worms”; a tap on one shows on the other; BINGO shows “BINGO! Ear Worms — table #…” on the DJ screen; no console errors.
- [ ] **Step 6: Commit** `git commit -m "Table vs Table: help, tutorial and README"`.

## Finishing

Push the branch, merge to main (“push to live after each new feature update”), and check the deploy reaches “completed success” for the new head.
