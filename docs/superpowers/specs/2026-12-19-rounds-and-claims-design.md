# Planned rounds, clear-card rounds, claim marks and BINGO again — design

## Why

The host runs several rounds in one game: e.g. Single line, then Four corners, then Blackout. After a round's winner they want to go straight into the next round. Their words: "after a round 1 winner we can just continue right into round 2 and so on."

When a phone player claims BINGO, the host wants to see, on the DJ screen, "which squares they have marked along with which squares should actually be marked".

Players must be able to press BINGO again without reloading the page.

## Decided by the host

- Rounds can be played **either way**: keep the squares already marked, or clear the cards. This is chosen per round.
- Rounds are **set up front** at the start of the game, and can be **changed on the fly**.
- The next round starts with **one tap** once a winner is recorded. It never starts automatically.
- The design below was approved as written ("looks good").

## How it works today (what this builds on)

- `Game.rounds[]` holds each round's pattern, winners and `startCall`.
- The start page picks only the first pattern. **End round** opens a dialog to pick the next pattern (`RoundDialog`). Songs already played keep counting.
- One shuffled song list (`callOrder`) runs through the whole game, and each song is played once. The music controller is built from that list and the songs already played.
- Phone claims go through `claim_card` with the card number and name only. The DJ screen checks the claim against the songs played (`checkClaim`). **Check card** shows the squares that should be marked.
- The phone's BINGO button is disabled for 15 s after a claim. Nothing re-renders it when that time is up (`recentlySent` in `PlayerCards`), so it stays disabled until something else re-renders.

## Goals

1. **Round plan.**
   - The start page lists the rounds: round 1 has a pattern; round 2 onward has a pattern plus **Keep marks / Clear cards**. There are **Add a round** and remove buttons, and a custom-pattern grid when Custom is picked.
   - A new game starts with the last plan used (saved as a setting). With no saved plan, it starts with one round of Single line.
2. **DJ screen.**
   - The round bar shows "Round 1 of 3 · Single line". "Of 3" appears only when the plan has more rounds than have been played.
   - It also shows "Next: Four corners · clear cards" with a **Change** button.
   - **Change** edits the rounds still to come: pattern, keep/clear, add and remove.
   - Once the current round has a recorded winner, a big **Start round 2: Four corners** button appears.
   - With no planned round left, the bar shows **End game** and **Add a round** instead. **Add a round** opens the existing round dialog.
   - **End round** stays. Its dialog starts on the next planned round's pattern and keep/clear, and now has the keep/clear choice too.
   - Starting a round that differs from the plan updates the plan's entry for that round.
3. **Clear-card rounds.**
   - Every song is available again: the game gets a freshly shuffled song list, and the music controller is rebuilt from it, keeping the host's volume and mute.
   - The music is paused, and the host presses Play to start the round.
   - Only songs played since the round started count. This applies to:
     - the winner check;
     - the cards-with-bingo tracker;
     - the game plan's first-bingo target;
     - Easy mode on phones;
     - the queue of played songs;
     - the "Song N of M" numbers on the DJ screen, the phone remote and the start page's game list.

   Keep-marks rounds work as today: the music carries on, and songs played since the last clear-card round (or the start) count.
4. **Phones.**
   - Phones always get the round: number, pattern name and whether it's a fresh card. They show "Round 2 · Four corners" above the card.
   - When a clear-card round begins, the phone clears every card's daubs (free squares stay) and its Undo history. It remembers the round number it last saw, so a reload doesn't clear again. It says: "Round 2 · Four corners — your cards have been cleared."
5. **Players' screen.** It shows "Round 2 · Playing for: Four corners · fresh card" in a clear-card round.
6. **BINGO again.** BINGO becomes pressable again 10 s after a claim; the server already ignores repeats within 10 s. A timer re-renders the button.
7. **Claim marks.**
   - The phone sends the squares it has marked (cell indexes) with each claim.
   - The DJ's **Check card** for that claim shows one card, with each square marked as:
     - **✓** marked and played;
     - **✗** marked but not played;
     - **○** played but not marked.
   - A legend sits under the card, with a one-line count, e.g. "Marked 6 · 1 not played · 2 missed".
   - A claim that came without marks (an older phone, or a host's own server without the update) says: "This phone didn't send its marks."
   - Paper cards, and typed card numbers, check as today.
8. **Phone remote.**
   - The remote gets the same one-tap **Start round N: pattern** button when the round has a winner and a next round is planned.
   - The remote's state carries the segment-relative song numbers.
9. **Help, tutorial and README** describe the plan, keep/clear, the claim marks and BINGO again.

## Non-goals

- Seeing marks on paper cards. The app can't know them.
- Telling the phone player which of their marks were wrong.
- Editing rounds that have finished.
- Prizes inside the plan. The existing per-round prize box stays.
- Showing the ✓/✗/○ card on the phone remote. Its check answer stays text.

## Anti-goals

- A claim, or a clear-card round, must never let a phone learn songs it hasn't heard.
- Old phones, and hosts whose own live-play server lacks the update, must keep working: claims still arrive.
- Nothing stored in a game from before this change may break: games with no `roundPlan` and no `clear` flags behave exactly as today.

## Approaches considered

**Marks on claims**

- **Picked:** send the marks with the claim. This needs a new RPC `claim_bingo(p_code, p_card, p_name, p_device, p_marks int[])` and a new column `live_claims.marks int[]`. The phone falls back to `claim_card` when `claim_bingo` doesn't exist.

  A new name is needed because an overload of `claim_card` with a defaulted fifth argument would make the old 4-argument call ambiguous for PostgREST, which would break old phones.
- **Rejected:** rebuilding marks from the Fastest Ear tap log. The log only exists when Fastest Ear is on, and it's fragile.
- **Rejected:** asking the phone for its marks over a relay. It needs a second channel and fails when the phone is gone.

**Clear-card rounds**

- **Picked:** a fresh shuffled list plus a rebuilt controller, with "played" meaning played since the latest clear-card round.
- **Rejected:** carrying on with the same list. Songs from earlier rounds could never come back, so a Blackout could be impossible.
- **Rejected:** appending a second copy of the songs to one list. Every part of the app assumes each song appears once in the list.

## Data

- `Round.clear?: boolean`: the round started with clear cards. Never set on round 1.
- `Game.roundPlan?: PlannedRound[]`, where `PlannedRound = { patternId: string; customMask?: number[]; clear?: boolean }`. Index 0 is round 1. Missing on old games and quick games.
- Setting `roundPlan`: the last plan used on the start page.
- Core helpers:
  - `segmentStart(game)` is the `startCall` of the last round with `clear`, or 0.
  - `liveCalls(game)` is `game.calls.slice(segmentStart(game))`.
  - `nextPlanned(game)` is `roundPlan[rounds.length]`, or null.
- Song numbers in claims and on screens are counted within the segment. A recorded winner's `atCall` stays absolute (segment start plus the relative number), so History's "Songs 31–45" and the call list stay right.
- `LiveExtra.round = { n: number; name: string; fresh?: true }`, sent whether or not any game extras are on.
- `LiveClaim.marks?: number[] | null`.
- `AudienceMessage.fresh?: boolean`.

## Database (built-in project, and `SETUP_SQL` for hosts' own projects)

- `alter table live_claims add column if not exists marks int[]`, with a check that it holds at most 49 entries.
- `claim_bingo` does the same checks as `claim_card`:
  - the game is open;
  - this phone holds the card (md5 device);
  - repeats within 10 s and a flood over 60 a minute are ignored.

  It stores the marks after keeping only values from 0 to 48, distinct and sorted. It returns the same words as `claim_card`.
- Grant execute to `anon` and `authenticated`; revoke from `public`.
- The host reads claims with `select('*')`, so an old schema without `marks` still works.

## Builder's calls

These are the builder's own calls, not things the host decided:

- **Change** can't alter the current round. **End round** covers that.
- New rows added on the start page default to Two lines · Keep marks.
- The phone's cleared note stays until the player taps a square, or for 10 s.
- The remote's one-tap button sends a new remote command, `nextRound`.
- The ✓/✗/○ marks are drawn by `CardGrid` from a new `compare` prop (`data-compare` attribute plus CSS). The existing `marked` and `uncalled` styling stays.
