# Music Bingo DJ

A web app for hosting music bingo at parties, charity events and work gatherings. It covers the whole game: building playlists, printing cards, playing clips (through Spotify, YouTube, your own music files, or any music app you play yourself), checking claims and keeping a history of every game.

New hosts can open **Help → Start the tutorial** in the app for a guided first game, or make a one-click practice game. The **Help** page covers every feature and common problems.

## What it does

- **Music sources.** Spotify Premium, YouTube / YouTube Music (with a free API key), music files you own, or "play it yourself" songs you play from any app (Apple Music, a CD…) and mark as played. One playlist can mix them.
- **Playlists.** Search Spotify by keyword, decade or genre, use one-click categories (80s, 90s, Top Country, Yacht Rock and more), search YouTube, or type songs in. You can tag songs with categories, mark where each song should start, and shorten long titles for the cards.
- **Import and export playlists.** Bingo playlist files (.json), spreadsheets (.csv), pasted "Artist – Title" lists, Spotify playlists and YouTube / YouTube Music playlists.
- **Card layouts.** Cards come in 3×3, 4×4 or 5×5. The headers can be category columns (like 80s | 90s | Country), one theme for the whole card, or a custom word. Squares can show titles, artists, both, or use "artist bingo".
- **Fun variants.** Decade Dash, album-art squares, bonus corners, and a mystery column.
- **Printing.** Six styles (Neon club, Retro vinyl, Clean minimal, Cassette, Festival, Holiday), custom colors, ink saver, your logo, and 1, 2, 4 or 6 cards per page on Letter or A4. Every card has a number and a QR code. You can also print a host call sheet and a QR poster for phone cards.
- **Winner forecast.** Shows roughly when the first bingo will happen and how many people will win at once. You can also aim the call order so the first bingo lands between, say, songs 12 and 20.
- **DJ console.** Play, pause, seek, ±10 seconds, next, previous, replay the last song, volume, mute, and a talk-over button that lowers the music while you speak. You can change clip length, break length and start point mid-game, and drag the queue to reorder it. Keyboard shortcuts are listed on screen.
- **Rounds.** Plan the game's rounds up front (say one line, then four corners, then a full card) and start the next one in one tap once a round has a winner. Each round keeps everyone's marks or clears the cards for a fresh start, and the plan can be changed mid-game. There are 11 built-in patterns, plus a custom pattern you draw yourself.
- **Live winner tracker.** Shows which card numbers have bingo right now, before anyone shouts.
- **Claim check.** Type or scan the card number to get a VALID or NOT YET result, including which song completed the bingo. You can record winners and prizes.
- **Players' screen.** A second window to put on a TV or projector. It shows the song count, a countdown, the current pattern, an optional reveal of each song, and the phone-card QR code.
- **Phone cards (live play).** Players scan a QR code or type a game code, get a card (or enter their paper card's number), tap to daub and press BINGO once their marks make the round's pattern — the claim appears on the DJ screen already checked, and **Check card** shows the card as it looks on their phone, with their marks compared against the songs played (✓ / ✗ / ○). BINGO can be pressed again after 10 seconds. Built in, no setup; you can use your own Supabase project instead (re-run its setup script after updates).
- **Table vs Table.** Teams of up to 6 phones share one 6×6 or 7×7 board under a table name; any teammate can daub, and the table calls BINGO together. See below.
- **Phone remote.** Press **📱 Remote** on the DJ screen and scan the code: your phone plays, pauses, skips, seeks 10 s, changes the volume, mutes, talks over, gives hints, and checks and records winning cards while the DJ screen keeps playing the music. Needs internet on both.
- **Optional extras.** Winner confetti and fanfare, prizes per round, recently played songs, a tie-breaker draw, info and easy mode on phones, Fastest Ear races on phones (the quickest daub of each song shown between songs), Bingo Wrapped end-of-night awards for phone players (Fastest Ear, The Overthinker, Deep Cuts Legend and Trigger-Happy, as slides on the players' screen and a list on phones), and a "tonight's playlist" QR at the end. All off until turned on in Settings.
- **App themes.** 17 looks for the app and players' screen, including one per decade.
- **History.** Every game is saved with each song called, timestamps and winners. You can reprint cards, export CSV or JSON, and back up or restore everything.

All data stays in your browser. Use **Settings → Backup** now and then.

## Table vs Table

A team game for phones. When you start a game, set **How people play** to **Table vs Table** and pick a **6×6** or **7×7** board (6×6 needs 36 songs; 7×7 needs 48 with a free middle, 49 without). The first phone at each table names it with **Start a table**; teammates join it from the list — up to 6 phones a table and 100 tables a game. The table shares one board: any teammate can daub a square and everyone at the table sees it, **Clear card** clears it for the whole table, and **BINGO!** sends the table's claim to the DJ screen ("BINGO! The Ear Worms — table #5123"). The DJ screen counts tables and phones and lists who's at each table; rounds use their pattern scaled to the big board, and Fastest Ear and Bingo Wrapped count each table as one player. Needs the internet; nothing to print. Boards are saved on the live-play server, so if you use your own Supabase project, re-run its setup script.

## Playing without Spotify

- **YouTube / YouTube Music:** add a free YouTube Data API key in **Settings → YouTube & YouTube Music** (the steps are on that page), then **Playlists → Import from YouTube** and paste a playlist link. Videos play in YouTube's player on the DJ screen; ads may play without YouTube Premium.
- **Play it yourself:** in a playlist, **Import → Paste a list → Add without looking them up**. During the game the DJ screen shows which song to play; play it from any app and press **Played**.
- **Quick game, Instant playlist and quick categories** have a **Music from** choice: Spotify, YouTube (your own key; it imports matching public playlists) or **Play it yourself**, which uses lists of well-known songs built into the app for every category and works offline. Artist and keyword requests need Spotify or YouTube.

## Playing offline

Spotify and YouTube can't stream without internet, so offline games use **your own music files**, **manual play** (you play the song yourself), or a mix of both. Each song uses the best source it has.

**Before the event, while you're online:**
1. Open the app once on the laptop you'll use. It saves itself for offline use, and Chrome and Edge also offer to **Install** it.
2. **Music files:** on the Music files page, **Link a folder** (Chrome or Edge on a computer) to play straight from where you keep your music, with nothing copied into the browser. **Rescan folder** picks up added or moved songs. In any browser you can instead **Add files** (MP3, M4A, WAV, OGG or FLAC), which copies them into the browser. You can also make a playlist straight from your files.
3. **Get ready for offline:** on the Play page (after picking the cards) or in the console's **Offline** panel. It links every song it can to your files, lets you pick a file for the rest or leave them for you to play yourself, evens out the volume, saves the album art and checks the app is saved. It tells you how many songs will play by themselves.
4. **Optional, for songs without a file:** open the game's console and press **Save call order to Spotify**. Download that playlist in the Spotify app with shuffle off.

**At the venue:** the Online/Offline badge shows the connection.
- Songs with a file play with every console control: clip length, start point, fades, seek, replay, volume and talk-over.
- Songs without a file show **Play now in Spotify: Title — Artist**. Play it in the Spotify app, then press **Played** or Space.
- **Music source** in Live settings can be switched mid-game: *Automatic*, *Prefer my files* or *Manual only*.
- If Chrome asks to read your music folder again, press **Allow** in the bar at the top of the console. No internet is needed.
- Offline play is **paper cards only**. While the laptop is offline the players' screen hides the phone QR code; the players' screen itself still works, and cards are checked by number or with the laptop's camera.

Backups remember which file in your linked folder each song uses, but not the music itself: on another computer, link the same folder and the songs reconnect. Files copied into the browser are not in backups.

## One-time Spotify setup

You need Spotify **Premium**.

1. Go to <https://developer.spotify.com/dashboard> and create an app.
2. Under **APIs used**, tick **Web API** and **Web Playback SDK**.
3. Add these **Redirect URIs**:
   - `https://mp42871.github.io/Music-Bingo/`, for the hosted app
   - `http://127.0.0.1:5173/`, for running it on your own computer
4. Copy your app's **Client ID**, open **Settings** in Music Bingo, paste it, press **Save**, then **Connect Spotify**.

Each person who uses this site connects their own Spotify developer app. Nothing is shared between visitors. Your browser remembers your Client ID and sign-in, and Spotify asks you to sign in again every 6 months. Google Drive backups include your Client IDs, so restoring on a new computer only needs one press of **Connect Spotify**.

Spotify development-mode apps allow up to 5 signed-in users, which is fine for a host-only tool. Spotify's own editorial playlists may not import, but your own playlists do.

## Running it

```bash
npm install
npm run dev     # http://127.0.0.1:5173/
npm test        # unit and UI tests
npm run build   # production build in dist/
```

### Publishing on GitHub Pages

1. In the repo, go to **Settings → Pages → Source** and choose **GitHub Actions**.
2. Merge to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes the app.

## Running a game

1. **Playlists:** make a playlist and tag songs with categories. You need at least 5 per column for 5×5 cards; 15 or more gives more variety.
2. **Cards:** pick a layout and style, check the forecast, then **Make cards & print**. In the print dialog, turn on "Background graphics" and set margins to "None".
3. **Play:** choose the card set and plan the rounds, then open the DJ console. Use **Open screen for players** for the TV.
4. When someone shouts, use **Check a card** and enter their card number — or check it from your phone with **📱 Remote**.
