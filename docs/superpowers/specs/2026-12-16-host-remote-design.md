# Host remote on a second device — design

Approved in conversation on 2026-12-16 ("Yes. Add media controls such as volume, mute, back, and forward.").

## Why

The host is often away from the laptop running the DJ screen: walking the room, checking a
paper card at a table, talking on the mic. They want to run the music and check claims from
their own phone.

## Goals

- A phone becomes a remote for one game by scanning a QR code shown on the DJ screen.
- The remote drives the music and checks cards. The DJ screen stays in charge: it plays the
  music, keeps the game and does every check. The phone only sends button presses and shows
  what the DJ screen tells it.
- Several phones can be remotes for the same game.

## Non-goals

- No pairing over Wi-Fi or Bluetooth, and no use without internet. A web page can't set up a
  direct link between devices, so both devices need internet.
- The remote doesn't edit the queue, start rounds, or change settings.
- No new database tables or setup-script changes.

## Anti-goals

- Players must never be able to take control. The QR code appears only on the DJ screen,
  never on the players' screen. The link carries an unguessable secret.
- A remote must never show a song title that the DJ screen is hiding, unless the host taps to
  show it.

## Approaches

1. **Chosen: relay through the live-play internet service (Supabase Realtime broadcast).**
   The DJ screen and the phones join a private-by-secret channel `remote-<secret>` on the same
   project live play uses (the host's own project from Settings, or the site's `live.json`).
   Button presses reach the DJ screen in well under a second. No database change.
2. A database table plus polling. This adds 1–3 seconds of lag and needs a setup-script change.
   Rejected.
3. A direct Wi-Fi link. A web page can't set this up, and it would still need internet to find
   the other device. Rejected.

## What the host sees

**On the DJ screen:** a **📱 Remote** button in the top bar. It opens a dialog with a QR code
and the link, a line saying "Scan with your phone's camera. Anyone with this code can control
the music, so don't show it on the players' screen." and two buttons, **New link** and
**Close**.
- **New link** makes a new secret and cuts off every phone using the old one. Those phones show
  "This remote was switched off on the DJ screen."
- The dialog and the button show "Remote connected" when a phone has checked in during the
  last 40 seconds.
- Without internet, or when live play isn't available, the dialog explains: "The remote needs
  the internet on this computer and on the phone."

**On the phone (`#/remote/<secret>?p=<project>`)**, a page with no app menu:
- The game title, "Round N · pattern", "Song N of M", and a connection dot.
- **Now playing**: title and artist plus time left in the clip (or the break countdown).
  - When titles are hidden on the DJ screen, the title is covered with "Tap to show".
  - Phase words: "Paused", "Break", "Waiting for you to play it" for play-yourself songs, and
    "Game over".
- **Transport**:
  - Row 1: ⏮ Previous song · ⏪ 10 s · ⏯ Play/Pause · ⏩ 10 s · ⏭ Next.
  - Row 2: ↺ Replay last · 🎤 Talk over (lit when on) · 💡 Give a hint (n/max).
  - Row 3: Volume − · the volume % · Volume + · 🔇 Mute (lit when on).
  - For play-yourself songs the Play/Pause button becomes **✓ Played**.
- **BINGO calls** from phones: name, card number, VALID / NOT YET. Each has a **Check**
  button, which runs a check of that card.
- **Check a card**: a number box and a **Check** button. Pressing Check pauses the music, as
  on the DJ screen, and shows the answer from the DJ screen:
  - **VALID ✓**, with the song that completed it ("on song 14: Title — Artist"), a Name box
    and **Record winner**;
  - **NOT YET**, with how many squares it still needs;
  - "Card #0042 isn't in this game."
- **Winners this round**, as chips.
- When nothing has arrived from the DJ screen for 10 seconds: a warning bar, "No contact with
  the DJ screen for N s. Is it still open and online?"
- When the game finishes, the page shows "This game has ended." and the controls go away.
- The page keeps the screen awake while it is open, where the browser allows it.

## Rules

- The secret is 128 random bits, base64url-encoded, and kept on the game (`Game.remoteKey`).
  Reloading the DJ screen keeps the same link. The DJ screen starts listening again when the
  game loads, if the game has a key and isn't finished.
- The link stops working when the game ends. Finishing the game sends "ended" to remotes and
  stops listening.
- Each command does exactly what the matching DJ-screen button does:

  | Command | DJ-screen action |
  |---|---|
  | toggle | `markPlayed()` if the phase is manual, else `togglePause()` |
  | next | `next()` |
  | prev | `previous()` |
  | replay | `replayLast()` |
  | seek ±10 s | `seekBy(±10 000)` |
  | volume ±5 | `setVolume(volume ± 5)` |
  | mute | `toggleMute()` |
  | duck (talk over) | `toggleDuck()` |
  | hint | `giveHint()`, only while hints remain |

- Check runs `checkClaim` on the DJ screen and pauses the music if it is playing or in a break.
- Record winner only records a card the DJ screen finds valid. It uses the song number where
  the card first became valid. It also clears that card's phone claim.
- **Messages:**
  - The DJ screen sends state when something visible changes, and a heartbeat every 4 seconds.
  - The phone counts time left down by itself between messages.
  - The phone says hello when it connects and every 15 seconds.
  - The DJ screen answers a hello with the state at once.

## Left to the builder

- Layout details, using the app's existing styles (`btn`, `panel`, `chip`, deck colours).
- Message field names.

## Calls I made

These are mine, not discussed with the host:
- The secret is kept on the game rather than only in memory, so a reload doesn't break the
  link.
- The "Remote connected" indicator.
- The screen stays awake on the phone.
- Phone claims can be dismissed from the remote (✕), as on the DJ screen.
