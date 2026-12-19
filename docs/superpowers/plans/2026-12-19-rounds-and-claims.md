# Planned Rounds, Clear-Card Rounds, Claim Marks and BINGO Again — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The host plans a game's rounds up front and starts the next one in one tap. Each round keeps marks or clears the cards. Phone claims show the player's marks against the right ones, and BINGO can be pressed again.

**Architecture:**
- A new core module (`src/core/rounds.ts`) defines the "segment": the calls since the latest clear-card round. Everything that asks "what's been played" uses it.
- The game store rebuilds the music controller on a fresh song list when a clear-card round starts, and adds plan and next-round actions.
- Live play sends the phone's marks with a claim through a new RPC, falling back to the old one.
- The DJ, phone, remote and players' screens show the round and the marks.

**Tech Stack:** React 19, TypeScript, zustand, Dexie, Supabase RPC, vitest with Testing Library, Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-19-rounds-and-claims-design.md`

## Global Constraints

- BINGO is re-enabled `10_000` ms after a claim.
- Copy uses typographic apostrophes (’), like the rest of the app.
- Old games (no `roundPlan`, no `clear`) behave exactly as today.
- Phones must never learn unplayed songs.
- Claims must still arrive from old phones, and from host projects without `claim_bingo`.
- No Apple services. No secret keys in the app. No model IDs in commits.
- Commit trailer:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Ju2imAjZ582LZBTUWcqvY4
  ```
- Any new localStorage key goes on the DEVICE_ONLY list in `src/db/backupContents.test.ts`. The phone's `mb.join.*` key already exists; a new field inside it is fine.

## Review Focus

1. **Reloading the DJ screen mid clear-card round.** The rebuilt controller must not replay this round's songs, but songs from earlier rounds are available. Test in Task 2.
2. **A phone reloading after a clear-card round cleared it.** It must not clear again. A phone with no stored round must not clear its daubs. Test in Task 4.
3. **A host project without `claim_bingo`.** The claim still goes through `claim_card`. Test in Task 3.
4. **A game saved before this change** (or a quick game). No "of N" in the round bar. After a winner, the bar shows **End game** and **Add a round**. **End round** still works. Test in Task 6.
5. **Recording a winner in a clear-card round.** `atCall` is stored absolute (segment start + relative). Test in Task 5.

---

### Task 1: Core round helpers and claim comparison

**Files:**
- Modify: `src/core/types.ts`, `src/core/claim.ts`
- Create: `src/core/rounds.ts`, `src/core/rounds.test.ts`
- Test: `src/core/claim.test.ts`

**Interfaces — Produces:**
- `Round.clear?: boolean`
- `export interface PlannedRound { patternId: string; customMask?: number[]; clear?: boolean }`
- `Game.roundPlan?: PlannedRound[]`
- In `src/core/rounds.ts`:
  - `segmentStart(g: Pick<Game, 'rounds'>): number` — the last clear round's `startCall`, else 0.
  - `liveCalls(g: Pick<Game, 'rounds' | 'calls'>): Call[]`
  - `absoluteCall(g: Pick<Game, 'rounds'>, rel: number): number` — `segmentStart + rel`.
  - `nextPlanned(g: Game): PlannedRound | null` — `roundPlan?.[rounds.length] ?? null`.
  - `planned(r: Round): PlannedRound` — the round as a plan entry (`clear` only when true).
  - `withPlanned(plan: PlannedRound[] | undefined, rounds: Round[], index: number, entry: PlannedRound): PlannedRound[]` — entries below `rounds.length` come from `rounds`, `index` gets `entry`, later entries are kept.
- `checkClaim(...)` additionally returns `offset: number`. Its `result` is computed on `liveCalls(game)`, so `firstValidAtCall` is relative to the segment.
- In `src/core/claim.ts`:
  - `export type CompareMark = 'ok' | 'wrong' | 'missed' | null`
  - `compareMarks(card: Card, shouldBe: boolean[], marks: number[]): { cells: CompareMark[]; marked: number; wrong: number; missed: number }`
  - Rules: free cells are `null`, and so are cells that are neither marked nor played.
  - `marked` counts the player's non-free marks.

- [ ] **Step 1: Write failing tests**
  - `rounds.test.ts`:
    - `segmentStart` is 0 with no clear round, and is the latest clear round's `startCall` with two clear rounds (e.g. rounds starting 0, 3 clear, 7 keep, 9 clear → 9).
    - `liveCalls` returns `calls.slice(9)`.
    - `absoluteCall(g, 2)` is 11.
    - `nextPlanned`:
      - `null` with no plan;
      - with plan `[line, fourCorners·clear, blackout]` and 1 round, it returns the four-corners entry;
      - with 3 rounds, it returns `null`.
    - `withPlanned(undefined, [round line], 1, {patternId:'x'})` equals `[{patternId:'line'},{patternId:'x'}]`.
  - `claim.test.ts`:
    - In a game whose round 2 is `clear` with `startCall = 4`, a card only made valid by calls 1–4 is NOT YET.
    - With calls after 4 completing a line, the result is valid, `firstValidAtCall` is relative, and `offset` is 4.
    - `compareMarks`: a 3×3 card, played cells {0,1}, marks [1,2] gives cells[0] `'missed'`, cells[1] `'ok'`, cells[2] `'wrong'`, with counts `{marked:2, wrong:1, missed:1}`. The free cell is `null`.
- [ ] **Step 2: Run** `npx vitest run src/core/rounds.test.ts src/core/claim.test.ts`. Expected: FAIL (module/exports missing).
- [ ] **Step 3: Implement** the types, `rounds.ts`, the `checkClaim` segment change and `compareMarks`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Also run `npx tsc -b`. Expected: no errors (the new fields are optional).
- [ ] **Step 5: Commit** "Rounds: segment helpers, round plan types, claim mark comparison".

### Task 2: Game store — clear-card rounds, plan, segment everywhere

**Files:**
- Modify: `src/game/store.ts`, `src/game/broadcast.ts`, `src/live/types.ts` (`LiveExtra.round`)
- Create: `src/game/rounds.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers.
- Produces:
  - `startRound(patternId: string, customMask?: number[], clear?: boolean): Promise<void>`. It stores `clear: true` only when true, and records the round in `roundPlan` via `withPlanned` at the new round's index.

    When `clear` is true it does all of the following:
    - sets `callOrder = makeCallOrder(game.pool, randomSeed())`;
    - detaches the old controller (which pauses the music);
    - builds a new one with `alreadyCalled = []`;
    - carries over `volume` and `muted` (`setVolume`, then `toggleMute` if it was muted);
    - resets `hintLevel` to 0, then calls `replan()` and `broadcast()`.
  - `startNextRound(): Promise<boolean>` — `endRound([])`, then `startRound` from `nextPlanned`. It returns false when nothing is planned.
  - `setRoundPlan(future: PlannedRound[]): Promise<void>` — `roundPlan = [...rounds.map(planned), ...future]`, then save and broadcast.
  - The controller construction in `load` moves into a helper `makeController(game, songs)` used by both `load` and `startRound`. The helper passes `liveCalls(game).map(c => c.songId)` as already called.
  - `replan`: `called` comes from `liveCalls`, and `target = (round.startCall - segmentStart) + firstBingoAt`.
  - Easy mode `called` uses `liveCalls`.
  - `LiveExtra.round?: { n: number; name: string; fresh?: true }` is always set by `liveExtra()` once a game is loaded.
  - The broadcast's `callNumber` counts `liveCalls`, and its `waiting` check looks in `liveCalls`.
  - `AudienceMessage.fresh?: boolean` is true when the current round is `clear`.
  - `LiveClaimView` gains `marks?: number[] | null` (copied from the claim). Its `atCall` stays relative.

- [ ] **Step 1: Write failing tests** in `src/game/rounds.test.ts`. Set up a game in the store with a fake port, as `src/game/fastestEar.test.ts` does.
  - `'a clear-card round brings every song back and counts only its own songs'`: after 2 calls, run `startRound('line', undefined, true)`. Then:
    - `rounds[1].clear` is true;
    - `ctrl.upcoming()` contains both called songs;
    - `liveCalls(game)` is empty;
    - `liveExtra().round` equals `{ n: 2, name: 'Single line', fresh: true }`.
  - `'the volume and mute carry over to the new round'`: run `setVolume(40)` and `toggleMute()`, then a clear round. Expect volume 40 and muted true.
  - `'a keep-marks round keeps the song list going'`: `callOrder` is unchanged, and `ctrl` is the same object.
  - `'starting a round that differs from the plan updates the plan'`: plan `[line, fourCorners·clear]`, then `startRound('x')`. `roundPlan[1]` equals `{ patternId: 'x' }`.
  - `'Start next round follows the plan'`: plan `[line, fourCorners·clear]`. `startNextRound()` resolves true, and the round is fourCorners with `clear`. A second call resolves false.
  - `'reloading mid clear-card round resumes inside the round'` (Review Focus 1): save a game whose round 2 is clear at `startCall` 2, with calls [a,b,c,d], where c and d are in the new `callOrder`. Then `load`. Expect `ctrl.upcoming()` to exclude c and d and include a and b (unless they come before c and d in the order).
  - `'Easy mode lights only the clear round's songs'`: with `easyMode` on, after the clear round and one call, `liveExtra().called` has length 1.
- [ ] **Step 2: Run** `npx vitest run src/game/rounds.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the store changes above.
- [ ] **Step 4: Run** `npx vitest run src/game src/ui/pages/Console.test.tsx`. Expected: PASS (the existing round tests are unchanged).
- [ ] **Step 5: Commit** "Rounds: clear-card rounds, round plan and next round in the game store".

### Task 3: Live play — claims carry marks

**Files:**
- Modify: `src/live/types.ts`, `src/live/fake.ts`, `src/live/supabase.ts`, `src/live/sql.ts`
- Test: `src/live/fake.test.ts`, `src/live/sql.test.ts`, `src/live/claimSend.test.ts`

**Interfaces — Produces:**
- `LiveBackend.claim(code, cardNumber, name, device, marks?: number[]): Promise<void>`
- `LiveClaim.marks?: number[] | null`
- `export async function sendClaim(rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, args: { code: string; card: number; name: string; device: string; marks?: number[] }): Promise<unknown>` in `src/live/supabase.ts`. It works like this:
  - It calls `claim_bingo` with `p_marks`.
  - If the error has code `PGRST202`, or a message matching `/claim_bingo/`, it calls `claim_card` without marks.
  - It returns `data` or throws the error.
- `export const CLAIM_MARKS_SQL` is appended to `SETUP_SQL` and contains:
  - the `marks int[]` column, with the check `marks is null or cardinality(marks) <= 49`;
  - `claim_bingo`, the same checks as `claim_card`, storing the marks as `(select array_agg(distinct m order by m) from unnest(p_marks) m where m between 0 and 48)`;
  - revoke from public, grant to anon and authenticated.
- `watch` selects `*` and maps `marks`.

- [ ] **Step 1: Write failing tests:**
  - `fake.test.ts` — `'a claim carries the phone's marks to the host'`: the watcher's claim has `marks: [0, 6, 12]`.
  - `sql.test.ts`: `SETUP_SQL` contains `claim_bingo` and `marks int[]`.
  - `claimSend.test.ts`:
    - `'uses claim_bingo with the marks'`;
    - `'falls back to claim_card when claim_bingo is missing'` (an rpc stub returns `{ error: { code: 'PGRST202', message: '…' } }` for `claim_bingo`). This is Review Focus 3.
    - `'other errors are thrown'`.
- [ ] **Step 2: Run** `npx vitest run src/live`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/live`. Expected: PASS.
- [ ] **Step 5: Commit** "Live play: BINGO claims carry the phone's marks".

### Task 4: Phone — round line, clear-card rounds, marks with claims, BINGO again

**Files:**
- Modify: `src/ui/components/PlayerCards.tsx`, `src/ui/pages/Join.tsx`
- Test: `src/ui/pages/Join.test.tsx`

**Interfaces:**
- Consumes: `LiveExtra.round` (Task 2), and `claim(..., marks)` (Task 3).
- Produces:
  - The `live.claim(n: number, name: string, marks: number[])` prop.
  - `Saved.round?: number`.

- [ ] **Step 1: Write failing tests** in `Join.test.tsx`, using the fake backend, `setJoinPollMs` and fake timers as the Fastest Ear tests do:
  - `'shows the round and pattern'`: with `extra.round = {n:2,name:'Four corners'}`, `phone-round` reads `Round 2 · Four corners`.
  - `'a clear-card round clears the cards once'` (Review Focus 2):
    - Daub two squares. Move the round to `{n:2, name:'Four corners', fresh:true}`. Only free squares are still marked, and the status reads `Round 2 · Four corners — your cards have been cleared.`
    - Daub one square, then re-render from storage: it stays daubed.
  - `'a phone with no stored round keeps its daubs'`: saved state with no `round` and two marks. The extra round is `{n:2, fresh:true}`. The marks are kept.
  - `'BINGO sends the marks'`: the fake backend's claim has the phone's marks.
  - `'BINGO can be pressed again after 10 seconds'`: after a claim it's disabled; advance 10 s; it's enabled.
- [ ] **Step 2: Run** `npx vitest run src/ui/pages/Join.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement:**
  - The round line, `data-testid="phone-round"`, above the card.
  - On a new `extra.round.n`:
    - with no `saved.round`, store it without clearing;
    - if it's greater and `fresh`, clear every card to its free squares, empty the history and show the note;
    - in all cases, store `round`.
  - The note hides on the next tap or after 10 s.
  - `bingo()` passes `mine.marks`. A `useEffect` re-renders when the 10 s cooldown ends.
  - `Join` passes marks through to `backend.claim`.
- [ ] **Step 4: Run** `npx vitest run src/ui/pages/Join.test.tsx src/ui/pages/Phone.test.tsx`. Expected: PASS.
- [ ] **Step 5: Commit** "Phones: round line, clear-card rounds, marks with BINGO, BINGO again".

### Task 5: DJ claim check — the player's marks against the right ones

**Files:**
- Modify: `src/ui/components/CardGrid.tsx`, `src/ui/card.css`, `src/ui/components/ClaimChecker.tsx`, `src/ui/pages/Console.tsx`, `src/game/remoteHost.ts`
- Test: `src/ui/components/CardGrid.test.tsx`, `src/ui/pages/Console.test.tsx`, `src/game/remoteHost.test.ts`

**Interfaces:**
- Consumes: `compareMarks`, `absoluteCall`, `liveCalls` (Task 1), and `LiveClaimView.marks` (Task 2).
- Produces:
  - `CardGrid` prop `compare?: CompareMark[]`, rendered as `data-compare="ok|wrong|missed"` with a corner badge ✓ / ✗ / ○ (CSS in `card.css`).
  - `ClaimChecker` prop `marks?: number[] | null`. When this is `undefined` (a typed card), nothing changes.
  - The Console's check state becomes `{ card: number | 'open'; marks?: number[] | null }`.

- [ ] **Step 1: Write failing tests:**
  - `CardGrid.test.tsx`: `compare` sets `data-compare` on the cells.
  - `Console.test.tsx`, using a fake backend claim from a phone card:
    - `'Check card on a phone claim shows the player's marks against the played songs'`: the checker shows the legend `✓ marked and played`, `✗ marked but not played` and `○ played but not marked`, plus a summary line `Marked N · W not played · M missed`. The cells have `data-compare`.
    - `'a claim without marks says so'`: `This phone didn’t send its marks.`
    - `'recording a winner in a clear-card round stores the song number from the start of the game'` (Review Focus 5): a clear round at `startCall` 3; after Record winner, `rounds[1].winners[0].atCall` is greater than 3.
  - `remoteHost.test.ts`: the remote's `record` stores an absolute `atCall` in a clear round, and the state's `callNumber` counts only the round's songs.
- [ ] **Step 2: Run** those three files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Wire the claim card's **Check card** to pass `c.marks ?? null`.
  - The claim's **Record winner** and every `recordWinner` call use `absoluteCall`.
  - The ClaimChecker summary shows `Bingo on song {rel} of {liveCalls.length}`.
  - Console and `remoteHost` use `liveCalls` for these:
    - the Deck numbers;
    - `waitingToCount`;
    - the winner tracker;
    - the Queue's played list.
  - Home's game list shows `{liveCalls.length} of {callOrder.length} songs played`.
- [ ] **Step 4: Run** `npx vitest run src/ui src/game`. Expected: PASS.
- [ ] **Step 5: Commit** "DJ screen: check a phone claim against the player's marks".

### Task 6: Round bar, next round in one tap, change the plan, remote, players' screen

**Files:**
- Create: `src/ui/components/RoundPlanEditor.tsx`
- Modify: `src/ui/console/RoundDialog.tsx`, `src/ui/pages/Console.tsx`, `src/live/remote.ts`, `src/game/remoteHost.ts`, `src/ui/pages/Remote.tsx`, `src/ui/pages/Audience.tsx`
- Test: `src/ui/pages/Console.test.tsx`, `src/ui/pages/Remote.test.tsx`, `src/ui/pages/Audience.test.tsx`

**Interfaces:**
- Consumes: `startNextRound`, `setRoundPlan`, `startRound(p, m, clear)` and `nextPlanned` (Tasks 1–2), and `AudienceMessage.fresh`.
- Produces:
  - `RoundPlanEditor({ plan, onChange, size, from }: { plan: PlannedRound[]; onChange(p: PlannedRound[]): void; size: 3 | 4 | 5; from: number })`. It shows rows `plan[from..]`. Each row has:
    - a select `Round ${n} pattern`;
    - for n ≥ 2, a select `Round ${n} cards` with options `Keep marks` and `Clear cards`;
    - a `PatternPicker` when the pattern is custom;
    - a button `Remove round ${n}` (not shown for round 1).

    An `Add a round` button adds `{ patternId: 'twoLines' }`.
  - `RemoteCmd` gains `{ t: 'nextRound' }`, and `RemoteState` gains `next?: string` (the next planned pattern's name).
  - `RoundDialog` props add `initial?: PlannedRound`, and `onStart(patternId, mask?, clear?)`. It has a select `Cards` with `Keep marks` and `Clear cards`.

- [ ] **Step 1: Write failing tests:**
  - `Console.test.tsx`:
    - `'the round bar shows the plan and the next round'`: plan `[line, fourCorners·clear, blackout]` gives `Round 1 of 3`, `Next: Four corners · clear cards`.
    - `'after a winner, Start round 2 starts the planned round'`: record a winner. The button `Start round 2: Four corners` appears; click it. Round 2 is fourCorners with `clear`, and the button is gone.
    - `'Change edits the rounds to come'`: in the dialog `Rounds to come`, set `Round 2 pattern` to `Letter X` and Save. `roundPlan[1].patternId` is `'x'`.
    - `'an old game shows End game and Add a round after a winner'` (Review Focus 4): with no `roundPlan` and a winner recorded, there's no ` of ` in the round label, and the bar has `End game` and `Add a round`. `Add a round` opens `Next round`.
    - `'End round starts on the planned round'`: the dialog's `Pattern` is `fourCorners` and `Cards` is `Clear cards`.
  - `Remote.test.tsx`: when the state has winners and `next: 'Four corners'`, the button `Start round 2: Four corners` sends `{ t: 'nextRound' }`.
  - `Audience.test.tsx`: a message with `fresh: true` shows `fresh card` after the pattern.
- [ ] **Step 2: Run** those files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Round label: `Round {n} of {total}` when `roundPlan.length > n`, else `Round {n}`.
  - Next line: `Next: {name} · {clear ? 'clear cards' : 'keep marks'}`, plus a **Change** button that opens a dialog `Rounds to come` (RoundPlanEditor with `from = rounds.length`, and **Cancel** / **Save**).
  - When the current round has a winner:
    - with something planned, show the button `Start round {n+1}: {name}`;
    - otherwise, show `End game` (the same finish as the dialog's) and `Add a round` (opens RoundDialog).
  - The remote command `nextRound` calls `startNextRound`.
  - The players' screen shows `Round 2 · Playing for: Four corners · fresh card`.
- [ ] **Step 4: Run** `npx vitest run src/ui`. Expected: PASS.
- [ ] **Step 5: Commit** "Rounds: next round in one tap, change the plan, remote and players' screen".

### Task 7: Start page — plan the rounds

**Files:**
- Modify: `src/ui/pages/Home.tsx`
- Test: `src/ui/pages/Home.test.tsx`

**Interfaces:**
- Consumes: `RoundPlanEditor` (Task 6) and `PlannedRound`.
- Produces: setting `roundPlan` (a `PlannedRound[]`), written when a game starts and read as the default.

- [ ] **Step 1: Write failing tests:**
  - `'plans the rounds and starts the game with them'`: Add a round twice. Set `Round 2 pattern` = `Four corners`, `Round 2 cards` = `Clear cards`, `Round 3 pattern` = `Blackout (full card)`, then open the DJ console. The saved game has `roundPlan` with 3 entries, `rounds[0].patternId` is `'line'`, and setting `roundPlan` equals the game's.
  - `'the last plan is the default'`: setting `roundPlan` = `[x, blackout·clear]` gives `Round 1 pattern` = `Letter X` and `Round 2 cards` = `Clear cards`.
- [ ] **Step 2: Run** `npx vitest run src/ui/pages/Home.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** Replace the `First round pattern` field with a `Rounds` field holding `RoundPlanEditor` (`from = 0`). Round 1's select is labelled `Round 1 pattern`. Update existing tests that used `First round pattern`.
- [ ] **Step 4: Run** `npx vitest run src/ui/pages/Home.test.tsx src/ui/pages/Tutorial.test.tsx`. Expected: PASS.
- [ ] **Step 5: Commit** "Start page: plan the game's rounds".

### Task 8: Database, help, checks and release

**Files:**
- Modify: `src/help/topics.ts` (`start-game`, `rounds`, `check`, `phones`), `src/ui/pages/Tutorial.tsx` (the start-a-game step), `README.md`
- Database: the built-in project `phmefsjdhxchntbfezqn`

- [ ] **Step 1: Apply `CLAIM_MARKS_SQL`** with `mcp__Supabase__apply_migration` (name `claim_marks`). Check that `select proname from pg_proc where proname = 'claim_bingo'` returns 1 row and that the `live_claims.marks` column exists. Run the security advisors and expect only the existing kinds of warnings.
- [ ] **Step 2: Update help, tutorial and README.** Cover the round plan, keep/clear, Start round N, Change, the claim's ✓/✗/○ marks, and BINGO again after 10 s. Hosts with their own server should re-run the setup script.
- [ ] **Step 3: Run** `npx tsc -b && npx vitest run && npx vite build`. Expected: tsc silent, all tests pass, and the build ends with `precache`.
- [ ] **Step 4: Browser check** with Playwright, the fake backend in the DJ page and a forwarding phone (as in the Fastest Ear check):
  1. Plan Single line → Four corners (clear).
  2. A phone joins and daubs.
  3. The phone presses BINGO. The DJ's Check card shows ✓/✗/○.
  4. Record winner, then **Start round 2: Four corners**.
  5. The phone's cards clear, and it shows `Round 2 · Four corners`.
  6. BINGO works again after 10 s.
  7. Expect no page errors.
- [ ] **Step 5: Commit, push, merge to `main`** (standing instruction), schedule the deploy check, and report.
