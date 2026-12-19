# Bingo Wrapped Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a live game ends, work out four fun awards from what the phones did, play them as slides on the players' screen, list them on phones and keep them in History.

**Architecture:** A pure `computeAwards` in `src/core/wrapped.ts` turns the game's Fastest Ear records, the un-daubs, the NOT YET claims and player names into awards. The DJ screen collects (races run when Wrapped is on, NOT YET claims are logged on the game), and at End game reads un-daubs and card owners from live play, computes, saves `game.wrapped`, sends it to phones in the live extra before closing, and broadcasts it to the players' screen.

**Tech Stack:** React 19, TypeScript, zustand, Dexie, vitest + Testing Library, Supabase (no schema change).

**Spec:** `docs/superpowers/specs/2026-12-19-bingo-wrapped-design.md`

## Global Constraints

- No database change: no new tables, functions or setup-script edits. Reads only what live play already stores (`live_daubs`, `live_players`).
- Wrapped is off by default. Its four award switches are all on by default.
- With Fastest Ear off, nothing new shows during the game: no players'-screen banner, no DJ "⚡ Fastest Ear" line, no time line on phones.
- Award order: Fastest Ear, The Overthinker, Deep Cuts Legend, Trigger-Happy. Emojis ⚡ 🤔 💿 🚨.
- Slide timing: 4 s title slide, then 6 s per award.
- Ties share an award, names joined with " & ", at most 3 names. Builder's call: more than 3 tied → the award is skipped (nobody stands out).
- Copy uses typographic apostrophes (’). No model IDs in commits. Commit trailer as in earlier plans.
- Any new localStorage/sessionStorage key goes on the DEVICE_ONLY allowlist in `src/db/backupContents.test.ts` (this plan adds none).

## Review Focus

1. **End game while live play can't be reached** (offline, a read fails, an old setup script without `live_daubs`): the game still ends at once; awards that need the failed read are skipped; End game never shows an error for Wrapped. Pinned in Task 4.
2. **Wrapped on, Fastest Ear off:** songs still race and are recorded, phones still report taps, but the DJ line, players'-screen banner and phone time line stay hidden. Pinned in Task 2.
3. **Players' screen reloaded mid-slideshow:** it picks up at the right slide, timed from `wrapped.at`, and goes to Game over when the time is up. Pinned in Task 5.
4. **The same claim delivered twice** (the watch re-sends recent claims after a refresh): counted once for Trigger-Happy. Pinned in Task 2.
5. **Wrapped on but nobody qualifies, or the game never went live:** no empty "Bingo Wrapped" slide or phone section; the usual Game over. Pinned in Tasks 4 and 5.

---

### Task 1: Awards from the game's data

**Files:**
- Create: `src/core/wrapped.ts`
- Test: `src/core/wrapped.test.ts`

**Interfaces:**
- Consumes: `EarRecord`, `cardLabel` from `src/core/ear.ts`.
- Produces:
  ```ts
  export type AwardId = 'ear' | 'overthinker' | 'deepCuts' | 'trigger';
  export const AWARD_ORDER: AwardId[];                       // ['ear','overthinker','deepCuts','trigger']
  export const AWARDS: Record<AwardId, { emoji: string; title: string }>;
  // ear: ⚡ Fastest Ear · overthinker: 🤔 The Overthinker · deepCuts: 💿 Deep Cuts Legend · trigger: 🚨 Trigger-Happy
  export interface Award { id: AwardId; emoji: string; title: string; names: string[]; cards: number[]; detail: string }
  export interface Wrapped { awards: Award[]; at: number }
  export interface WrappedInput {
    ears: EarRecord[];
    undaubs: { card: number; device: string }[];
    notYet: number[];                 // the card number of each NOT YET claim
    devices: Record<number, string>;  // card → phone fingerprint, from live play
    names: Record<number, string>;    // card → first name given when joining
    phoneCards: number;               // phone cards in the game
    off: AwardId[];
  }
  export function computeAwards(input: WrappedInput): Award[];
  export const awardNames: (a: Award) => string;  // names joined with ' & '
  ```

Rules `computeAwards` implements:
- A player is a device. A card's device is `devices[card]`, else any device seen with that card in `ears` results or `undaubs`, else the key `card:<n>` (that card alone).
- A player's cards: every card seen with its device (in `devices`, `ears`, `undaubs`, `notYet`), sorted. Its name: the first non-empty `names[card]` over its cards in card order, else the first ear result name that isn't a card label, else `cardLabel(lowest card)`.
- Fastest Ear: per player, songs where it appears in a record's results (once per record) and their average `ms`; at least 3 songs; lowest average wins. Detail `` `${(avg / 1000).toFixed(1)} s average over ${n} songs` `` using the first winner's figures.
- The Overthinker: un-daub count per player, at least 3, highest wins. Detail `` `Took ${n} marks back off` ``.
- Deep Cuts Legend: only when `phoneCards >= 3`. A record with exactly one result is a deep cut for that player; most deep cuts wins; ties go to the lower total `ms` over those songs; still tied → shared. Detail `` `The only one to spot ${n} song${n === 1 ? '' : 's'}` ``.
- Trigger-Happy: NOT YET count per player, at least 1. Detail `` `Called BINGO too soon ${n === 1 ? 'once' : `${n} times`}` ``.
- Winners in card order; more than 3 tied → no award. Awards in `off` are left out. Output in `AWARD_ORDER`.

- [ ] **Step 1: Write the failing tests** in `src/core/wrapped.test.ts`. A helper `input(over: Partial<WrappedInput>): WrappedInput` with empty defaults, `phoneCards: 10`, `off: []`. A helper `rec(...results: [card, device, ms][])` builds an `EarRecord` (`name` = `cardLabel(card)`).

```ts
test('Fastest Ear goes to the lowest average over at least 3 songs', () => {
  const ears = [rec([5001, 'a', 2000], [5002, 'b', 1000], [5003, 'c', 3000]), rec([5001, 'a', 3000], [5002, 'b', 1000], [5003, 'c', 3000]), rec([5001, 'a', 2200], [5003, 'c', 3000])];
  const [ear] = computeAwards(input({ ears, names: { 5001: 'Jordan' } }));
  expect(ear).toMatchObject({ id: 'ear', emoji: '⚡', title: 'Fastest Ear', names: ['Jordan'], cards: [5001], detail: '2.4 s average over 3 songs' });
});
test('The Overthinker needs at least 3 un-daubs', () => {
  const u = (card: number, device: string, n: number) => Array.from({ length: n }, () => ({ card, device }));
  expect(computeAwards(input({ undaubs: u(5001, 'a', 2) }))).toEqual([]);
  expect(computeAwards(input({ undaubs: [...u(5001, 'a', 2), ...u(5002, 'b', 4)] }))[0]).toMatchObject({ id: 'overthinker', names: ['Card #5002'], detail: 'Took 4 marks back off' });
});
test('Deep Cuts counts songs only one player spotted; a tie goes to the lower total time', () => {
  const ears = [rec([5001, 'a', 5000]), rec([5002, 'b', 3000]), rec([5001, 'a', 2000], [5002, 'b', 2500])];
  expect(computeAwards(input({ ears })).find((a) => a.id === 'deepCuts')).toMatchObject({ names: ['Card #5002'], detail: 'The only one to spot 1 song' });
});
test('Deep Cuts needs at least 3 phone cards', () => {
  expect(computeAwards(input({ ears: [rec([5001, 'a', 5000])], phoneCards: 2 })).find((a) => a.id === 'deepCuts')).toBeUndefined();
});
test('Trigger-Happy counts NOT YET claims per phone, across its cards', () => {
  const a = computeAwards(input({ notYet: [5001, 5002, 5003], devices: { 5001: 'x', 5002: 'x', 5003: 'y' }, names: { 5002: 'Sam' } }));
  expect(a).toEqual([expect.objectContaining({ id: 'trigger', names: ['Sam'], cards: [5001, 5002], detail: 'Called BINGO too soon 2 times' })]);
});
test('a NOT YET claim for a card with no known phone counts for that card alone', () => {
  expect(computeAwards(input({ notYet: [7] }))[0]).toMatchObject({ names: ['Card #0007'], cards: [7], detail: 'Called BINGO too soon once' });
});
test('ties share the award, up to 3 names', () => {
  expect(computeAwards(input({ notYet: [5002, 5001], names: { 5001: 'Jordan', 5002: 'Sam' } }))[0].names).toEqual(['Jordan', 'Sam']);
  expect(computeAwards(input({ notYet: [1, 2, 3, 4] }))).toEqual([]);
});
test('switched-off awards are left out, and the rest come in order', () => {
  // build an input where all four qualify; then:
  expect(computeAwards(all).map((a) => a.id)).toEqual(['ear', 'overthinker', 'deepCuts', 'trigger']);
  expect(computeAwards({ ...all, off: ['ear', 'trigger'] }).map((a) => a.id)).toEqual(['overthinker', 'deepCuts']);
});
```

- [ ] **Step 2: Run and see them fail**
Run: `npx vitest run src/core/wrapped.test.ts`
Expected: FAIL — cannot find module `./wrapped`.

- [ ] **Step 3: Implement `src/core/wrapped.ts`** to the interfaces and rules above. `awardNames = (a) => a.names.join(' & ')`.

- [ ] **Step 4: Run and see them pass**
Run: `npx vitest run src/core/wrapped.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**
```bash
git add src/core/wrapped.ts src/core/wrapped.test.ts
git commit -m "Bingo Wrapped: work out the awards"
```

### Task 2: The Wrapped setting, and collecting while it's on

**Files:**
- Modify: `src/app/extrasStore.ts`, `src/ui/components/ExtrasSection.tsx`, `src/game/fastestEar.ts` (`earEnabled`), `src/game/store.ts` (`liveExtra`, claim handler), `src/core/types.ts` (Game), `src/ui/pages/Console.tsx` (DJ line)
- Test: `src/ui/pages/Settings.test.tsx`, `src/game/fastestEar.test.ts`, `src/ui/pages/Console.test.tsx`, `src/game/wrapped.test.ts` (new; set up like `fastestEar.test.ts`: fake backend, card set, `load('g1')`, wait for a live code)

**Interfaces:**
- Consumes: `AwardId`, `AWARDS`, `AWARD_ORDER`, `Wrapped` (Task 1).
- Produces:
  - `Extras.wrapped: boolean` (default false) and `Extras.wrappedOff: AwardId[]` (default `[]`).
  - `Game.notYet?: { id: string; card: number }[]` (one per NOT YET claim, by claim id) and `Game.wrapped?: Wrapped`.
  - `earEnabled()` is true with `fastestEar || wrapped` (other conditions unchanged).
  - `liveExtra().ear` is `{}` (no `last`) when only Wrapped is on; unchanged when Fastest Ear is on.

- [ ] **Step 1: Write the failing tests**
  - Settings.test: `'Bingo Wrapped is off to start; turning it on shows its four awards, all on'`. The switch "Bingo Wrapped" is off. Clicking it shows switches "Fastest Ear award", "The Overthinker", "Deep Cuts Legend", "Trigger-Happy", all on. Turning off "Deep Cuts Legend" stores `wrappedOff: ['deepCuts']` in `useExtras`.
  - fastestEar.test: `'with only Bingo Wrapped on, songs race and are kept, but nothing shows'`. `setup({ wrapped: true })`, a phone daubs the playing song, the race is judged. Then `useGame.getState().game!.ears` has 1 record, `liveExtra().ear` equals `{}`, and the broadcast message has no `ear`.
  - Console.test: `'the Fastest Ear line shows only with Fastest Ear on'`. With `useEar.setState({ last: { songId, results: [{ card: 1, name: 'Jordan', device: 'd', ms: 1600 }], at: 1 } })`, the DJ screen shows `⚡ Fastest Ear: Jordan 1.6s` with `{ fastestEar: true }` and doesn't with `{ wrapped: true }`.
  - wrapped.test: `'with Wrapped on, NOT YET claims are kept with the game, once each'`. A phone joins and claims at once (not valid); `goLive()` runs again (like after a refresh), and the fake's `watch` re-delivers the same claim. Then `game.notYet` equals `[{ id: '1', card: n }]`, and it is saved (`repo.getGame('g1')`). With Wrapped off, a claim leaves `notYet` undefined.

- [ ] **Step 2: Run and see them fail**
Run: `npx vitest run src/ui/pages/Settings.test.tsx src/game/fastestEar.test.ts src/ui/pages/Console.test.tsx src/game/wrapped.test.ts`
Expected: the 4 new tests FAIL (no Bingo Wrapped switch; no race with only `wrapped`; DJ line shown; `notYet` undefined).

- [ ] **Step 3: Implement**
  - `extrasStore.ts`: add the two fields with the doc comment "At the end: awards from what the phones did, on the players' screen and phones."
  - `ExtrasSection.tsx`: type ITEMS' `key` as the boolean keys of `Extras`. Add `{ group: 'At the end', key: 'wrapped', title: 'Bingo Wrapped', text: 'When you end a game played on phones, the players’ screen shows about 30 seconds of awards, and phones list them. Phones send every tap to this computer while it’s on; nothing extra shows during the game.' }`. When `extras.wrapped` is on, render under it one Switch per `AWARD_ORDER` entry with label `AWARDS[id].title`, except `'Fastest Ear award'` for `ear` (so it doesn't clash with the Fastest Ear extra). Each has a one-line text:
    - ear: "Quickest average time to daub the right square, over 3 songs or more."
    - overthinker: "Most marks taken back off (3 or more)."
    - deepCuts: "Most songs only one player spotted before any hint (needs 3 phone cards or more)."
    - trigger: "Most BINGO calls that came back NOT YET."
    `on = !extras.wrappedOff.includes(id)`.
  - `fastestEar.ts`: `earEnabled` uses `(ex.fastestEar || ex.wrapped)`.
  - `store.ts` `liveExtra`: keep the `ex.fastestEar` branch; add `else if (ex.wrapped) out.ear = {}`.
  - `store.ts` claim handler: when `useExtras.getState().extras.wrapped`, `r` exists, `!r.result.valid` and the game's `notYet` lacks `c.id`, append `{ id: c.id, card: c.cardNumber }` and `saveSafe` the game.
  - `Console.tsx`: gate the `djLine` paragraph on `extras.fastestEar`.

- [ ] **Step 4: Run and see them pass**
Run: the Step 2 command.
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/app/extrasStore.ts src/ui/components/ExtrasSection.tsx src/game/fastestEar.ts src/game/store.ts src/core/types.ts src/ui/pages/Console.tsx src/ui/pages/Settings.test.tsx src/game/fastestEar.test.ts src/ui/pages/Console.test.tsx src/game/wrapped.test.ts
git commit -m "Bingo Wrapped: the setting, and collecting while it's on"
```

### Task 3: Reading un-daubs and card owners from live play

**Files:**
- Create: `src/live/pages.ts`, `src/live/pages.test.ts`
- Modify: `src/live/types.ts` (LiveBackend), `src/live/fake.ts`, `src/live/supabase.ts`
- Test: `src/live/fake.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // src/live/pages.ts — the live service returns at most 1,000 rows per request
  export async function readPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, size?: number /* 1000 */): Promise<T[]>;
  // LiveBackend
  /** Bingo Wrapped, host: every un-daub in this game (card and phone fingerprint), oldest first. */
  undaubs(code: string): Promise<{ card: number; device: string }[]>;
  /** Bingo Wrapped, host: the phone fingerprint holding each card (the same fingerprint daubs carry). */
  playerDevices(code: string): Promise<Record<number, string>>;
  ```
- Fake: `undaubs` returns the `on: false` daubs for the code. `playerDevices` returns `#${device}` per held card, matching the fingerprint the fake puts on daubs.
- Supabase: `undaubs` uses `readPages` over `live_daubs.select('card_number,device').eq('code', code).eq('is_on', false).order('id').range(from, to)`. `playerDevices` uses `live_players.select('card_number,device').eq('code', code)`. Errors throw via `friendly(error, 'Bingo Wrapped couldn’t read the game.')`.

- [ ] **Step 1: Write the failing tests**
  - pages.test: `'reads page after page until a short one'`. A pager over 2,500 rows returns slices. Expect 2,500 rows back and calls `[[0, 999], [1000, 1999], [2000, 2999]]`. Also: `'an error stops and throws'`.
  - fake.test: `'Wrapped reads: un-daubs and who holds each card'`. Join card 5001 on device 'd1'; daub it on, off, on, off. Then `undaubs(code)` equals two `{ card: 5001, device: '#d1' }`, and `playerDevices(code)` equals `{ 5001: '#d1' }`.

- [ ] **Step 2: Run and see them fail**
Run: `npx vitest run src/live/pages.test.ts src/live/fake.test.ts`
Expected: FAIL (no module; `undaubs` is not a function).

- [ ] **Step 3: Implement** the three files to the interfaces above.

- [ ] **Step 4: Run and see them pass, and type-check**
Run: `npx vitest run src/live && npx tsc -b --noEmit`
Expected: PASS; tsc prints nothing.

- [ ] **Step 5: Commit**
```bash
git add src/live/pages.ts src/live/pages.test.ts src/live/types.ts src/live/fake.ts src/live/supabase.ts src/live/fake.test.ts
git commit -m "Live play: read a game's un-daubs and card owners"
```

### Task 4: End game works out the awards and sends them

**Files:**
- Modify: `src/game/store.ts` (`finish`, `liveExtra`, `broadcast`), `src/game/broadcast.ts` (AudienceMessage), `src/live/types.ts` (LiveExtra)
- Test: `src/game/wrapped.test.ts`

**Interfaces:**
- Consumes: `computeAwards`, `Wrapped` (Task 1); `backend.undaubs`, `backend.playerDevices`, `backend.playerNames` (Task 3); `game.notYet`, `extras.wrapped`, `extras.wrappedOff` (Task 2).
- Produces:
  - `LiveExtra.wrapped?: Award[]` (sent only when the game has awards).
  - `AudienceMessage.wrapped?: Wrapped` (sent when the game is finished and has awards).
  - `game.wrapped` saved on a finished game when Wrapped was on, the game was live, and at least one award was made.
  - When the game is finished, `AudienceMessage.callNumber` counts every call in the game (`game.calls.length`), not only those since the last clear-card round.

`finish()` order:
1. If `extras.wrapped` and a live code exists, read `undaubs`, `playerDevices` and `playerNames` in parallel. A failed read gives empty data (`[]` / `{}`).
2. `computeAwards` with `ears: game.ears ?? []`, `notYet: (game.notYet ?? []).map((x) => x.card)`, `phoneCards: live.phoneCards.length`, `off: extras.wrappedOff`.
3. Set the finished game with `wrapped: { awards, at: Date.now() }` when there are awards (one `set` + save, as now).
4. Tonight's playlist as now.
5. If a live code exists and the game has awards or a playlist, `setExtra(code, liveExtra())` once, before `stopLive()`. `liveExtra` adds `wrapped` from `game.wrapped.awards`.

- [ ] **Step 1: Write the failing tests** in `src/game/wrapped.test.ts`
  - `'End game works out the awards, keeps them with the game, and tells phones before closing'`. Wrapped on. Two phones join (one named 'Sam'). 'Sam' daubs a square on, off, on, off, on, off (3 un-daubs). Its card claims too early once. Then `finish()`. Expect `game.wrapped.awards.map((a) => a.id)` to equal `['overthinker', 'trigger']`, both naming 'Sam'. It is saved. The fake's game is closed and its `extra.wrapped` equals the awards (read with `fake.gameStatus(code)`). The last broadcast message has `ended: true` and `wrapped.awards` of length 2.
  - `'End game still ends when live play can't be read; awards from the game's own records still come'`. `vi.spyOn(fake, 'undaubs').mockRejectedValue(new Error('offline'))`. With NOT YET recorded, `finish()` resolves, status is 'finished', and the awards are `['trigger']`.
  - `'no awards, no Wrapped: nobody qualified, or Wrapped is off'`. With Wrapped on but no taps or claims, `finish()` leaves `game.wrapped` undefined and the extra has no `wrapped`. Same with Wrapped off.
  - `'Game over counts every song in the game'`. Two calls, then a clear-card round, one more call, then `finish()`. The broadcast has `callNumber: 3`.

- [ ] **Step 2: Run and see them fail**
Run: `npx vitest run src/game/wrapped.test.ts`
Expected: the 4 new tests FAIL (`game.wrapped` undefined; callNumber 1).

- [ ] **Step 3: Implement** `finish()` as ordered above. In `broadcast()`, when `game.status === 'finished'`: `callNumber: game.calls.length`, and `...(game.wrapped ? { wrapped: game.wrapped } : {})`. Add `wrapped` to `liveExtra` when the game has it.

- [ ] **Step 4: Run and see them pass**
Run: `npx vitest run src/game`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/game/store.ts src/game/broadcast.ts src/live/types.ts src/game/wrapped.test.ts
git commit -m "Bingo Wrapped: End game works out the awards and sends them"
```

### Task 5: The awards slideshow on the players' screen

**Files:**
- Create: `src/ui/components/WrappedSlides.tsx`
- Modify: `src/ui/pages/Audience.tsx`
- Test: `src/ui/pages/Audience.test.tsx`

**Interfaces:**
- Consumes: `AudienceMessage.wrapped` (Task 4); `Award`, `awardNames` (Task 1).
- Produces: `export const TITLE_MS = 4000, AWARD_MS = 6000; export function wrappedLeft(w: Wrapped, now: number): number` (ms of slides left; 0 when done or no awards); `<WrappedSlides wrapped={w} now={now} />`.

Display: while `m.ended && m.wrapped && wrappedLeft(m.wrapped, now) > 0`, the screen shows `<WrappedSlides>` (`data-testid="audience-wrapped"`) instead of Game over. The title slide (first 4 s) shows "Bingo Wrapped" and "Tonight’s awards". Then each award slide (6 s each, in order) shows the emoji, the title, `awardNames(a)` large, and the detail. Audience ticks `now` every 250 ms while slides remain (as it does while playing). After that it shows the usual Game over.

- [ ] **Step 1: Write the failing tests** in Audience.test.tsx. Each posts `msg({ ended: true, wrapped: { at, awards: [ear, trigger] } })`, where the awards come from a small helper.
  - `'Game over starts with the Bingo Wrapped slides'`: `at: Date.now()` → `audience-wrapped` has text 'Bingo Wrapped'; `audience-game-over` absent.
  - `'a reload picks the slides up where they were'`: `at: Date.now() - 4500` → shows the first award: 'Fastest Ear', 'Jordan & Sam', '2.4 s average over 7 songs'. `at: Date.now() - 10500` → shows 'Trigger-Happy'.
  - `'after the slides, the usual Game over'`: `at: Date.now() - 16100` → `audience-game-over` shown, no `audience-wrapped`.
  - `'no awards, straight to Game over'`: `wrapped: { at: Date.now(), awards: [] }` → `audience-game-over`.

- [ ] **Step 2: Run and see them fail**
Run: `npx vitest run src/ui/pages/Audience.test.tsx`
Expected: the 4 new tests FAIL (no `audience-wrapped`), except 'after the slides' and 'no awards', which may already pass. That's fine: they guard the timing end.

- [ ] **Step 3: Implement** `WrappedSlides.tsx` and the Audience branch.

- [ ] **Step 4: Run and see them pass**
Run: `npx vitest run src/ui/pages/Audience.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/ui/components/WrappedSlides.tsx src/ui/pages/Audience.tsx src/ui/pages/Audience.test.tsx
git commit -m "Bingo Wrapped: awards slideshow on the players' screen"
```

### Task 6: Awards on phones and in History

**Files:**
- Modify: `src/ui/pages/Join.tsx` (game-over branch), `src/ui/pages/History.tsx` (GameDetail)
- Test: `src/ui/pages/Join.test.tsx`, `src/ui/pages/History.test.tsx` (new)

**Interfaces:**
- Consumes: `LiveExtra.wrapped` and `game.wrapped` (Task 4); `Award`, `awardNames` (Task 1).
- Produces: phone section `data-testid="phone-wrapped"` and History section `data-testid="history-wrapped"`.

Phone: after "Game over!", if `extra?.wrapped?.length`, show `<section data-testid="phone-wrapped">` with heading "Bingo Wrapped" and one row per award: `{emoji} {title}`, then `awardNames(a)` and the detail. Above it, when any award's `cards` holds one of this phone's card numbers (from `mb.join.${code}` saved cards), show `You won {titles joined with ' and '}!` in the alert box (`data-testid="phone-you-won"`).

History: in GameDetail after the rounds grid, when `game.wrapped?.awards.length`, show `<h3>Bingo Wrapped</h3>` and a list of `{emoji} {title} — {awardNames(a)} · {detail}`.

- [ ] **Step 1: Write the failing tests**
  - Join.test: `'Game over lists the Bingo Wrapped awards, and says which this phone won'`. Take a random card (number n). Then `fake.setExtra(code, { wrapped: [award('overthinker', ['Sam'], [n], 'Took 4 marks back off'), award('ear', ['Jordan'], [9999], '2.4 s average over 7 songs')] })` and `fake.close(code)`. Expect `phone-wrapped` to contain 'The Overthinker', 'Took 4 marks back off' and 'Fastest Ear'. Expect `phone-you-won` to have text 'You won The Overthinker!'.
  - History.test: `'a finished game shows its Bingo Wrapped awards'`. Save a finished game with `wrapped: { at: 1, awards: [award('trigger', ['Jordan', 'Sam'], [5, 6], 'Called BINGO too soon 2 times')] }`. Open `/history?game=<id>`. Expect `history-wrapped` to contain '🚨 Trigger-Happy — Jordan & Sam · Called BINGO too soon 2 times'. Mount the way other page tests do (MemoryRouter/HashRouter as in Home.test).

- [ ] **Step 2: Run and see them fail**
Run: `npx vitest run src/ui/pages/Join.test.tsx src/ui/pages/History.test.tsx`
Expected: the 2 new tests FAIL (test ids missing).

- [ ] **Step 3: Implement** both views.

- [ ] **Step 4: Run and see them pass**
Run: the Step 2 command.
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/ui/pages/Join.tsx src/ui/pages/History.tsx src/ui/pages/Join.test.tsx src/ui/pages/History.test.tsx
git commit -m "Bingo Wrapped: awards on phones and in History"
```

### Task 7: Help and README

**Files:**
- Modify: `src/help/topics.ts`, `README.md`
- Test: `src/help/topics.test.ts`

Help gets a topic `wrapped` titled "Bingo Wrapped (end-of-night awards)". It covers:
- turning it on in Settings → Game extras → At the end;
- the four awards and how each is decided, with the thresholds;
- that it needs live play on phones, and paper players aren't included;
- that phones send every tap while it's on, but nothing shows during the game unless Fastest Ear is on;
- what the players' screen, phones and History show;
- that an award nobody qualifies for is skipped.

The Fastest Ear topic gets one line pointing to it. README's Game extras list gets a Bingo Wrapped bullet.

- [ ] **Step 1: Write the failing test** in topics.test: `'Bingo Wrapped has a help topic naming its four awards'`. The topic id `wrapped` exists, and its text contains 'Fastest Ear', 'The Overthinker', 'Deep Cuts Legend', 'Trigger-Happy' and 'NOT YET'.
- [ ] **Step 2: Run and see it fail.** Run: `npx vitest run src/help`. Expected: FAIL (no topic).
- [ ] **Step 3: Write the topic and README text.**
- [ ] **Step 4: Run and see it pass.** Run: `npx vitest run src/help`. Expected: PASS.
- [ ] **Step 5: Commit**
```bash
git add src/help/topics.ts src/help/topics.test.ts README.md
git commit -m "Help and README: Bingo Wrapped"
```

## Release checks

1. `npx tsc -b --noEmit` → no output.
2. `npx vitest run > <workspace>/full.log 2>&1; tail -5 <workspace>/full.log` → all files and tests pass.
3. `npm run build` → succeeds, prints "precache".
4. Browser check (`scratchpad/wrapped-check.cjs`, same pattern as `rounds-check.cjs`):
   - Turn on Wrapped (Fastest Ear off) and start a practice game live with the fake backend.
   - A phone joins as 'Sam', un-daubs 3 times and claims too early once.
   - End the game.
   - Expect:
     - the players' screen shows "Bingo Wrapped" and then 'The Overthinker' / 'Sam';
     - the phone shows `phone-wrapped` and "You won";
     - History shows `history-wrapped`;
     - no page errors.
5. Push the branch, then merge to main (the user's standing "push to live after each new feature update") and check the deploy run succeeds.
