/** Help pages, written in the small format Rich understands. Link to a topic with [label](?t=topic-id). */
export interface HelpTopic { id: string; group: string; title: string; body: string }

export const HELP_GROUPS = [
  'Getting started', 'Music', 'Playlists', 'Cards', 'Running a game', 'Winners', 'Phones (live play)', 'After the game', 'Troubleshooting',
] as const;

export const HELP_TOPICS: HelpTopic[] = [
  // ───────────── Getting started
  {
    id: 'what', group: 'Getting started', title: 'What Music Bingo is',
    body: `
Music bingo is bingo with songs instead of numbers. Each player has a card of song titles (or artists). You play a short clip of each song; players mark it when they recognise it, and the first to complete the pattern shouts BINGO.

This app runs the whole night: it builds the song list, makes and prints the cards, plays the clips, shows a screen for the room, checks winning cards and keeps a history of every game.

- No account needed. Everything is saved in this browser on this computer — use [backups](?t=backups) to keep it safe or move it to another computer.
- Players can use printed cards, their phones, or a mix.

> New here? The [tutorial](/tutorial) walks you through your first game in about 10 minutes — or makes a practice game in one click.
`,
  },
  {
    id: 'steps', group: 'Getting started', title: 'The four steps',
    body: `
1. **Playlist** — the songs your cards are made from. [Playlists](/pools)
2. **Cards** — pick a layout and style, save them, and print. [Cards](/designer)
3. **Game** — on [Play](/), choose the card set and the first pattern, then **Open the DJ console**.
4. **Winners** — when someone shouts, press **Check a card** and type their card number.

Each step has its own help below. Unfinished games appear on the Play page under **Pick up where you left off**.
`,
  },
  {
    id: 'quick-game', group: 'Getting started', title: 'Quick game (crowd requests)',
    body: `
**⚡ Quick game** on the Play page (and on the DJ screen) makes a playlist, cards and a game from one request — a theme like “80s” or “Wedding”, an artist, or any search — in under a minute. Choose how many songs, how many cards and the card size.

- **Music from** picks where the songs come from: **Spotify**, **YouTube** (with your own key — it imports matching public playlists, about 1% of the key’s daily allowance each time) or **Play it yourself** (lists of well-known songs built into the app — no account and no internet needed). Only what you have set up is shown, and your last choice is remembered. [More](?t=play-yourself)
- Artist and keyword requests need Spotify or YouTube; with Play it yourself, pick a category.
- The cards are saved like any other set, so you can print them or let players use phones.
`,
  },
  {
    id: 'install', group: 'Getting started', title: 'Install the app, offline use and updates',
    body: `
Open the site once while online and it saves itself for offline use. Chrome and Edge also offer **Install** (in the address bar or menu) so it opens like a normal app.

When a new version is out, a bar says **An update is ready**. Press **Update now** — on the DJ screen, do it between songs; the game picks up where it was.

The **Online / Offline** badge at the top right shows the connection. Offline, your playlists, cards, history and music files all still work. See [Playing offline](?t=offline).
`,
  },

  // ───────────── Music
  {
    id: 'music-sources', group: 'Music', title: 'Choosing how the music plays',
    body: `
Each song plays from the best source it has. You can mix sources in one playlist.

- **Spotify** — needs Spotify Premium and a one-time setup. Clips play automatically with every control. [Set up Spotify](?t=spotify)
- **YouTube / YouTube Music** — free; needs a free key for importing and searching. Videos play in a YouTube player on the DJ screen. [Set up YouTube](?t=youtube)
- **Music files you own** — saved in this browser; play with no internet. [Music files](?t=music-files)
- **Play it yourself** — no service needed. The DJ screen tells you which song is next; play it from any app (Apple Music, Amazon Music, a CD…) and press **Played**. [How it works](?t=play-yourself)

In a game’s clip settings, **Music source** chooses: **Automatic** (the best source each song has), **Prefer my files**, or **Manual only** (you play every song yourself).
`,
  },
  {
    id: 'spotify', group: 'Music', title: 'Setting up Spotify',
    body: `
You need Spotify **Premium**. Each host connects their own free Spotify developer app — nothing is shared between visitors to this site.

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard), sign in, and press **Create app** (any name and description).
2. Under **APIs used**, tick **Web API** and **Web Playback SDK**.
3. Add the **Redirect URI** shown in [Settings](/settings) → Spotify (it’s this site’s address, exactly as shown).
4. Copy the app’s **Client ID** into Settings, press **Save Client ID**, then **Connect Spotify** and agree.

This browser remembers it. Spotify asks you to connect again every 6 months; the Play page warns you two weeks ahead.

On the DJ screen, **Play on** picks where the music plays: **This browser**, or any device with Spotify open (a smart speaker, your phone, the Spotify app).

> Spotify’s developer apps allow 5 signed-in people, which is plenty for a host. Spotify’s own editorial playlists may not import; your own playlists do.
`,
  },
  {
    id: 'youtube', group: 'Music', title: 'YouTube and YouTube Music',
    body: `
For hosts without Spotify: import a YouTube or YouTube Music playlist (or search YouTube), and the DJ screen plays the videos.

1. In [Settings](/settings) → **YouTube & YouTube Music**, open **Get a free key** and follow the steps (about 5 minutes, in Google’s Cloud console).
2. Paste the key, press **Save key**, then **Test key**.
3. On [Playlists](/pools), press **Import from YouTube** and paste a playlist link. In YouTube Music: open the playlist → **Share** → **Copy link**. The playlist must be public or unlisted.
4. Check the titles and artists — they’re worked out from the video names.

Good to know:
- The video shows on the DJ screen while it plays (YouTube’s rule). The players’ screen never shows it, but keep the DJ screen out of sight if the titles are a secret.
- Ads may play unless that browser is signed in to YouTube Premium. The clip starts after any ad.
- Some videos (often from record labels) don’t allow playing on other websites. They’re skipped when importing; if one fails mid-game, its music file plays instead, or the DJ screen asks you to play it yourself.
- The key is only used to read playlists and search. Importing a 100-song playlist uses well under 1% of the free daily allowance; each search uses about 1%.
- YouTube needs internet. Offline, YouTube songs become play-it-yourself songs.
- **Quick game, Instant playlist and quick categories** can use YouTube too: choose **YouTube** under **Music from**. Each request finds matching public playlists (about 1% of the daily allowance) and takes songs from up to three of them, skipping videos under a minute or over ten minutes.
`,
  },
  {
    id: 'play-yourself', group: 'Music', title: 'Play it yourself (no music service, Apple Music…)',
    body: `
No Spotify or YouTube? Type or paste your songs and play them from whatever you have — Apple Music, Amazon Music, YouTube Music, a CD, or a phone plugged into a speaker.

- **A whole list:** open a playlist, press **Import** → **Paste a list** (one “Artist - Title” per line), then **Add without looking them up**.
- **One song:** under **Find songs**, use **Add a song you’ll play yourself**.
- **A whole category:** in **Quick game**, **Instant playlist** or a playlist’s quick categories, choose **Play it yourself** under **Music from**. Every category (80s, Top Country, Wedding…) has a list of well-known songs built into the app, with years where it matters, and it works offline. If you link a music folder, **Get ready for offline** matches these songs to your files so they play by themselves.

During the game the DJ screen shows **Play it now in your music app** with the title and artist, and counts down the clip. Play the song; when the countdown runs out, fade it out and press **Played** (or Space). The song counts as called when you press Played, and then the next one comes up.

> Tip: the DJ screen’s **Up next** list shows the order, so you can line up the next song in your music app while the current one plays.
`,
  },
  {
    id: 'music-files', group: 'Music', title: 'Music files you own',
    body: `
[Music files](/library) plays MP3, M4A, WAV, OGG or FLAC files you own, so songs play with no internet. Two ways in:

- **Link a folder** (Chrome or Edge on a computer): pick the folder where you keep your music. Songs play straight from it — nothing is copied into the browser, and subfolders are included. Added or moved songs? Press **Rescan folder**. Chrome may ask on a later visit to read the folder again: press **Allow** (no internet needed).
- **Add files** (any browser): copies files into this browser. They use the browser’s storage and are lost if you clear its data.

Then:
- **Link them to songs:** in a playlist press **Link music files**, or on a game use **Get ready for offline**. Each file is matched by title and artist.
- **Make a playlist from files:** on the Music files page, pick files and make a playlist straight from them.
- Older or quiet recordings can be evened out with **Level volume of older files**.

Backups remember which file in your folder each song uses (not the music itself). On another computer, link the same folder and the songs reconnect. Copied files aren’t in backups.
`,
  },
  {
    id: 'offline', group: 'Music', title: 'Playing offline (no internet at the venue)',
    body: `
Spotify and YouTube can’t stream without internet, so offline games use **your music files**, **songs you play yourself**, or both.

Before the event, at home with the internet on, on the laptop you’ll take:
1. Open the app (it saves itself), or **Install** it.
2. On [Music files](/library), **Link a folder** with your music (Chrome or Edge), or **Add files**.
3. On the Play page (after picking the cards) or in the DJ screen’s **Offline** panel, press **Get ready for offline**. It links every song it can to your files, lets you pick a file for the rest (or leave them for you to play yourself), evens out the volume, saves the album art and checks the app is saved. It ends with how many songs will play by themselves.
4. Optional, for songs without a file: on the DJ screen, press **Save call order to Spotify**, then download that playlist in the Spotify app with shuffle off and step through it in time with the game.

No playlist yet? **Quick game** and **Instant playlist** still work offline with **Play it yourself** — they use the song lists built into the app.

At the venue, songs with a file play with every control; the others show which song to play and wait for **Played**. If Chrome asks to read your music folder again, press **Allow** at the top of the DJ screen. Offline play is paper cards only: the phone QR code is hidden on the players’ screen while the laptop is offline. The players’ screen still works (it’s a second window on the laptop), and cards are checked by number or with the laptop’s camera.
`,
  },
  {
    id: 'volume', group: 'Music', title: 'Even volume between songs',
    body: `
Music files are levelled automatically. For Spotify, turn on **Normalize volume** in the Spotify app (Settings → Audio quality / Playback).

Still one too loud or quiet? In the playlist, use that song’s **Vol** adjustment (−9 to +9). It applies to music files; for Spotify it adjusts the volume while that song plays.
`,
  },

  // ───────────── Playlists
  {
    id: 'playlists', group: 'Playlists', title: 'Making a playlist',
    body: `
A playlist is the pool of songs your cards are made from. A 5×5 card needs 24 songs (the centre is free); 40–75 songs give a better game.

On [Playlists](/pools):
- **Import from Spotify** — one or several of your Spotify playlists (each becomes a category), or paste a playlist link.
- **Import from YouTube** — a YouTube or YouTube Music playlist link. [More](?t=youtube)
- **Instant playlist** — pick quick categories (decades, genres, themes) and it fills itself from Spotify, YouTube or the app’s own song lists (**Music from**).
- **Start empty** — then add songs with **Find songs** or **Import**.
- **Import file** — a bingo playlist file (.json) someone exported.

Inside a playlist, **Find songs** has quick categories, a Spotify search (open **More search options** for title, artist, album, genre and years), a YouTube search when YouTube is set up, and a box to add a song you’ll play yourself. **Import** adds songs from a file, a pasted list, a Spotify or YouTube playlist, or another of your playlists.
`,
  },
  {
    id: 'categories', group: 'Playlists', title: 'Categories and card columns',
    body: `
Categories let each card column have its own kind of song — like 70s | 80s | 90s | Country | Rock.

- Tag songs as you add them with **Tag added songs as**, or tick categories on each song.
- Importing several Spotify playlists makes each playlist a category.
- In [Cards](/designer), **Decade Dash** tags songs by release year and makes each column a decade.
- Each column needs at least 5 songs on 5×5 cards; 15 or more gives more variety.
`,
  },
  {
    id: 'song-options', group: 'Playlists', title: 'Start points, short titles and leaving songs out',
    body: `
Each song in a playlist can be tuned:
- **Title** — shorten a long title for the cards (the full title still plays).
- **Start point** — where the clip begins (the chorus, say). Use the preview button to find it.
- **Vol** — make one song louder or softer.
- **Use** — untick to keep the song in the playlist but leave it off new cards.
- **✕** removes it.

The preview button plays 20 seconds (Spotify or a music file). YouTube songs open on YouTube instead; songs you play yourself have no preview.
`,
  },
  {
    id: 'clean', group: 'Playlists', title: 'Clean songs only',
    body: `
Turn on **Clean songs only** in [Settings](/settings) for work events, schools and family parties.

- Searches, instant playlists and quick games skip songs Spotify marks explicit, and pick the clean version of hand-picked songs.
- Explicit songs already in a playlist are marked **E** and left off new cards (tick **Use** to keep one anyway). **Leave out explicit songs** does the same for a whole playlist.
- Cards you already made and games already started don’t change.
- Songs from the app’s own lists that are marked explicit are left out too (the marks are a best guess).
- YouTube songs and songs you add yourself can’t be checked — look over those yourself.
`,
  },
  {
    id: 'export', group: 'Playlists', title: 'Exporting and sharing a playlist',
    body: `
In a playlist, **Export** offers:
- **Bingo playlist (.json)** — the whole playlist with your settings; another host can use **Import file** on the Playlists page.
- **Spreadsheet (.csv)** — for Excel or Google Sheets.
- **Save to Spotify** — a private Spotify playlist of the Spotify songs.
- **Print song list**.

A playlist imported from Spotify has **Update from Spotify** to bring in songs you’ve added to it since.
`,
  },

  // ───────────── Cards
  {
    id: 'design', group: 'Cards', title: 'Designing cards',
    body: `
On [Cards](/designer):
- **Playlists** — pick one, or several to give each column its own playlist (**One playlist per column**).
- **Card size** — 3×3, 4×4 or 5×5.
- **Across the top** — **Category columns** (each column a category), **Whole-card theme** (every square from one category), or **Letters** (a word like BINGO, with songs from the whole playlist).
- **Squares show** — the song title, the artist (artist bingo), or both.
- **Free center square** — on 3×3 and 5×5, with your own text.
- **Look** — six styles (Neon club, Retro vinyl, Clean minimal, Cassette, Festival, Holiday), your own colours, title and subtitle, a logo, **Ink saver**, **Cut lines**, **Album art squares**, **Bonus corners ★**, a **Mystery column**, and whether each card shows its **Card number** and **QR code**.

The **Forecast** shows roughly when the first bingo will come and how many people may win at once for the pattern you pick.
`,
  },
  {
    id: 'print', group: 'Cards', title: 'Saving and printing cards',
    body: `
Choose **Number of cards** and **First card number**, then **Make … cards & print** (or **Save cards** to print later). Printed cards are numbered up to 4999; numbers 5000 and up are phone cards.

In the print view, pick what to print:
- **Cards** — 1, 2, 4 or 6 per page on Letter or A4.
- **Host call sheet** — every song, to tick off as it plays.
- **Phone QR poster** — for players without a paper card.

> In your browser’s print dialog, turn on **Background graphics** and set **Margins** to **None** so the cards look right.

Every card is different. Each card’s number (and QR code) is how you check a winner, so keep them on unless you’ll only check by eye.
`,
  },
  {
    id: 'edit-cards', group: 'Cards', title: 'Changing saved cards',
    body: `
Under **Saved card sets** on the Cards page you can print a set again, edit it, or delete it.

When editing a set you can:
- **Add cards** — new cards continue the numbering; **Print only the new cards**.
- Pick a song on the cards and **Remove from cards** (each card gets another song that fits) or **Replace** it with one you choose; **Print only changed cards**.
- **Change layout…** — rebuilds every card with the same numbers, so reprint them all.

Cards you already printed don’t change unless you rebuild the layout.

A card set used by an unfinished game can’t be deleted; finish or clear the game first.
`,
  },

  // ───────────── Running a game
  {
    id: 'start-game', group: 'Running a game', title: 'Starting a game',
    body: `
On [Play](/), under **Start a game**:
- **Game name** and **Card set**.
- **Rounds** — plan the whole game up front. Each round has a pattern: Single line, Two lines, Four corners, Letters X / T / L, Plus sign, Picture frame, Small or Large diamond, Blackout (full card), or a **Custom pattern** you draw. From round 2, choose **Keep marks** or **Clear cards** (see [Rounds and patterns](?t=rounds)). **Add a round** adds another; ✕ removes one. The next game starts with the same plan.
- **Aim for the first bingo around song …** — arranges the order so the first card completes around that song (optional).
- **How people play** — **Cards** (printed cards and phone cards, as usual) or **Table vs Table**, where teams share one big board on their phones. See [Table vs Table](?t=tables).
- **Clip and break settings** — clip length, break between songs, where each clip starts (**Random spot**, **Fixed time** or **Song start**), fades, **Music source**, **Play next song automatically**, and **Hide song titles on my screen until revealed**. Save your usual choice in Settings → **Game defaults**.

Then **Open the DJ console**.
`,
  },
  {
    id: 'dj-screen', group: 'Running a game', title: 'The DJ screen',
    body: `
Press **Play** to start. Each clip plays for the clip length, then a short break, then the next song.

- **Transport** — previous, back 10 s, play/pause, forward 10 s, next, **Replay last song**, **Talk over** (lowers the music while you speak), mute and volume.
- **Song position** slider jumps within the song.
- **Up next** — drag to reorder; take a song out and **Put back** later.
- **Players’ screen shows** — nothing (guess!), the artist, the title, or both, after each song.
- **💡 Give a hint** shows hints on the players’ screen one at a time (the release year, the artist’s first letter, the title with letters hidden, then the artist), or set **Automatic hints**.
- **Live settings** change clip length, breaks and start points mid-game.
- **Play on** picks the Spotify device (only for games with Spotify songs). YouTube songs play in the player that appears under the song.
- **📱 Remote** turns your phone into a remote for the music and for checking cards — see [Phone remote](?t=remote).

Leaving the DJ screen keeps the game: reopen it from **Pick up where you left off** and it resumes mid-song.
`,
  },
  {
    id: 'remote', group: 'Running a game', title: 'Phone remote (run the music from your phone)',
    body: `
Walk the room and still run the game: your phone becomes a remote for the DJ screen.

1. On the DJ screen, press **📱 Remote** and scan the QR code with your phone’s camera.
2. The phone shows the song number, what’s playing (covered if you hide titles — tap to see it) and the time left.
3. Use **previous / back 10 s / play-pause / forward 10 s / next**, **Replay last song**, **Talk over**, **Give a hint**, **volume − / +** and **Mute**. For songs you play yourself, play-pause becomes **Played**.
4. **Check a card**: type the card number and press **Check**. The music pauses, and the phone shows **VALID ✓** with the song that completed it, or **NOT YET** with how many more it needs. Type a name and press **Record winner**.
5. BINGO calls from phones show on the remote too, each with a **Check** button.
6. Once a round has a winner and another round is planned, **Start round 2: …** starts it from the phone.

The DJ screen stays in charge: keep it open — the music plays there and it does every check. Both the computer and the phone need the internet. You can use more than one phone. **New link** switches off every phone using the old code, and the link stops working when the game ends.

Keep the QR code to yourself — anyone with it can control the music. It’s never shown on the players’ screen.
`,
  },
  {
    id: 'shortcuts', group: 'Running a game', title: 'Keyboard shortcuts',
    body: `
On the DJ screen (not while typing in a box):
- \`Space\` play / pause (or **Played** when you’re playing songs yourself)
- \`→\` next song · \`←\` previous song
- \`R\` replay the last song
- \`M\` mute · \`T\` talk over
- \`↑\` \`↓\` volume
`,
  },
  {
    id: 'players-screen', group: 'Running a game', title: 'The players’ screen (TV or projector)',
    body: `
On the DJ screen press **Open screen for players**, drag the new window to the TV or projector, and make it full screen (F11, or ⌃⌘F on a Mac). It resizes itself to fit.

It shows the song number, a countdown, the current pattern, the phone QR code and game code, hints, and — if you choose — the artist and title after each song. **Reveal this song on the players’ screen now** shows the current song straight away. When the game ends it shows **Game over**.

Optional extras add confetti for winners, prizes, recently played songs and a tie-breaker draw. [Game extras](?t=extras)
`,
  },
  {
    id: 'rounds', group: 'Running a game', title: 'Rounds and patterns',
    body: `
Play several rounds in one game — say a single line, then four corners, then a full card — and go straight from one to the next.

**Plan the rounds** when you start the game (see [Starting a game](?t=start-game)). From round 2, each round either:
- **Keep marks** — everyone keeps their cards and marks, and the music carries on; songs already played still count.
- **Clear cards** — everyone starts a fresh card. Phones clear their marks by themselves; tell paper players to start a new card (or clear theirs). Every song can play again, in a new order, and only songs from this round count. The music pauses — press Play to start the round.

On the DJ screen the round bar shows **Round 1 of 3 · Single line** and **Next: Four corners · clear cards**. **Change** edits the rounds still to come (pattern, keep or clear, add and remove). To change the round being played, use **End round**.

Once a round has a winner, a big **Start round 2: Four corners** button appears — one tap and round 2 begins. With no more rounds planned, the bar offers **End game** (finishes the night and saves it to [History](/history)) and **Add a round**.

**End round** still works any time: its dialog starts on the next planned round, and you can pick another pattern and **Keep marks** or **Clear cards**.

Each round has its own winners. Song numbers on the DJ screen, the remote and the players’ screen count from the start of the latest clear-card round.
`,
  },
  {
    id: 'game-plan', group: 'Running a game', title: 'Game plan: paper cards handed out and first bingo',
    body: `
The DJ screen’s **Game plan** box makes the game fit your crowd:
- **Paper cards handed out** — say which printed cards are actually in play (for example 1-35, or 1-20, 41-50). The winner tracker and plan then ignore cards left in the box. Phone cards are always counted.
- **Aim for the first bingo around song** — the songs still to come are arranged so the first card in play completes the pattern around that song. It re-plans each round and when phones join. It never shows anyone which card.

Press **Save plan**, or **Turn off** to go back to a shuffled order.
`,
  },
  {
    id: 'extras', group: 'Running a game', title: 'Game extras (optional)',
    body: `
All off until you turn them on in [Settings](/settings) → **Game extras**:
- **Celebrate winners** — confetti and “BINGO! Card #0012 — Sam” on the players’ screen.
- **Winner fanfare** — a short fanfare from this computer.
- **Prizes per round** — a prize box for each round; it shows on the players’ screen.
- **Recently played** — the last 5 songs on the players’ screen.
- **Tie-breaker draw** — with several winners, draws one at random on the players’ screen.
- **Info on phones** — hints, the artist/title you show, and recent songs on players’ phones.
- **Easy mode** — phones highlight squares for songs already played (players still tap to daub).
- **Fastest Ear** — phones time how fast players daub each song. Between songs the players’ screen shows who spotted it first (“⚡ Jordan spotted it in 1.6s!”) and each phone shows its own time and place. It only times while nothing gives the song away: the race ends at the first hint or **Reveal**, and doesn’t run while the players’ screen shows the title or artist. Pausing stops the clock. A phone that taps 3 wrong squares sits that song out. It needs live play, so it doesn’t run offline. If you use your own live-play server, run its setup script again first. Its times also feed the [Bingo Wrapped](?t=wrapped) awards.
- **Bingo Wrapped** — end-of-night awards for phone players when you end the game. See [Bingo Wrapped](?t=wrapped).
- **Tonight’s playlist** — when you end a game, the songs played are saved as a Spotify playlist with a QR code guests can scan (Spotify songs only).
`,
  },
  {
    id: 'wrapped', group: 'Running a game', title: 'Bingo Wrapped (end-of-night awards)',
    body: `
Turn it on in [Settings](/settings) → **Game extras** → **At the end** → **Bingo Wrapped**. When you press **End game**, the players’ screen shows about 30 seconds of award slides, then Game over. Phones list the awards on their Game over screen, and a player who won one sees “You won …!”. The awards are kept with the game in [History](/history).

The awards (each has its own switch under Bingo Wrapped):
- **⚡ Fastest Ear** — the quickest average time from a song starting to daubing the right square, over 3 songs or more.
- **🤔 The Overthinker** — the most marks taken back off (3 or more).
- **💿 Deep Cuts Legend** — the most songs that only one player spotted before any hint (or while the song played, if there was no hint). It needs 3 phone cards or more. A tie goes to whoever was quicker on those songs.
- **🚨 Trigger-Happy** — the most BINGO calls that came back NOT YET.

Good to know:
- It’s for phone players in live play; paper cards aren’t included. Several cards on one phone count as one player, named by the first name they gave when joining (or their card number).
- While it’s on, phones send every tap to this computer and songs are timed like Fastest Ear — but nothing shows during the game unless you turn on Fastest Ear too.
- An award nobody qualifies for is skipped. Ties share the award (up to 3 names); with more ties than that, nobody stands out and it’s skipped.
- If live play can’t be reached when you end the game, the awards that need it are skipped.
- Nothing new to set up on your own live-play server.
`,
  },

  // ───────────── Winners
  {
    id: 'tracker', group: 'Winners', title: 'Cards with bingo (winner tracker)',
    body: `
The DJ screen’s **Cards with bingo** box lists every card number that has the pattern right now — before anyone shouts. It counts printed cards (only those handed out, if you set the [Game plan](?t=game-plan)) and every phone card in play.

Press a number to open that card’s check. A card on the list might be sitting unused on a table, so wait for a shout.
`,
  },
  {
    id: 'check', group: 'Winners', title: 'Checking a card and recording winners',
    body: `
When someone shouts BINGO, press **Check a card** (the music pauses) and type their card number, or press **📷 Scan card QR** and hold their card up to the camera.

- **VALID** shows the winning line and which song completed it.
- **NOT YET** shows what’s missing.

On a valid card, add their name (optional) and press **Record winner**. Recorded a winner by mistake? Press the ✕ on their winner chip. Press play to carry on.

The [Check](/check) page does the same for any game, without the DJ screen — handy on a second device.

Phone players press BINGO themselves: the claim appears on the DJ screen already checked, with **Check card** and **Record winner** buttons. **Check card** on a phone claim shows the card as it looks on the player’s phone — the squares they marked glow — and compares them with what has played:
- **✓** marked and played;
- **✗** marked but not played;
- **○** played but not marked.

A line under the card counts them, e.g. “Marked 6 · 1 not played · 2 missed”. If the same card calls BINGO again, the newer claim replaces the older one, so you always check its latest marks. A phone on an older version (or your own live-play server before you re-run its setup script) doesn’t send its marks, and the check says so.
`,
  },

  // ───────────── Phones
  {
    id: 'phones', group: 'Phones (live play)', title: 'Playing on phones',
    body: `
Players can play on their phones — alongside printed cards or instead of them. Nothing to set up: games go live when the DJ screen opens.

1. Players scan the QR code on the players’ screen (or the **Phone QR** on the DJ screen, or the printed **Phone QR poster**), or go to this site → **Join a game** and type the game code.
2. They get a random card or type the number of their paper card, and can add their first name.
3. They tap squares to daub, and press **BINGO** — the claim pops up on your DJ screen already checked, along with the squares they marked. **BINGO** unlocks once their marks make this round’s pattern (the free square counts). Pressed it too soon? **BINGO** works again after 10 seconds.

Phones show the round above the card (“Round 2 · Four corners”). When a **Clear cards** round starts, every phone clears its marks and says so.

Phones keep working through short connection drops, follow you to the next game automatically, and show **Game over** at the end.

With [Fastest Ear](?t=extras) on, phones also race to daub each song — the quickest is shown on the players’ screen between songs.

For teams sharing one big board, start the game as [Table vs Table](?t=tables).

Limits: one phone per card, up to 8 cards per phone and 300 players per game. Live games are removed after 2 days.
`,
  },
  {
    id: 'tables', group: 'Phones (live play)', title: 'Table vs Table (teams on phones)',
    body: `
Teams play together: everyone at a table joins one name on their phones and shares one big board. Anyone at the table can daub a square, and every phone at that table sees it straight away — so the arguing about who sang that one-hit wonder happens out loud.

**Starting one.** On [Play](/), under **Start a game**, set **How people play** to **Table vs Table**, then pick a **Board size**:
- **6×6** needs 36 songs in the card set.
- **7×7** needs 48 songs with a free middle square, or 49 without.

Sizes the card set can’t fill are greyed out, with how many songs it’s short. Boards draw from the whole playlist (column headers don’t carry over). There’s nothing to print. Table vs Table needs the internet; offline games are paper cards only.

**At the tables.** Players join the game as usual (QR code or game code). The first phone at each table types a name and presses **Start a table**; teammates pick that name from the list and join it — up to 6 phones per table, and up to 100 tables per game. A name that’s already taken says so: join that table, or pick another name.

On the phone:
- Tap a square to daub it for the whole table. **Undo** takes back that phone’s own last taps.
- **Clear card** asks “Clear the board for everyone at this table?” first.
- **BINGO!** unlocks once the board makes this round’s pattern, and sends the table’s board to you, already checked. It works again after 10 seconds.
- **Leave table** goes back to the list. A phone that’s closed or reloaded goes back to its table.

**On your DJ screen.** The live chip counts tables and phones (“Live: 4821 · 6 tables · 23 phones”), and **Tables** lists who’s at each. Claims read “BINGO! The Ear Worms — table #5123”, **Tables with bingo** lists tables by name, and **Record winner** records the table’s name. Each round uses its pattern, scaled up to the big board; **Clear cards** rounds clear every table’s board.

[Fastest Ear](?t=extras) and [Bingo Wrapped](?t=wrapped) treat each table as one player.
`,
  },
  {
    id: 'own-supabase', group: 'Phones (live play)', title: 'Using your own live-play server (advanced)',
    body: `
Live play uses a shared free service built in to the site. If you’d rather use your own, create a free Supabase project and follow **Settings → Live play (phones) → Advanced: use your own Supabase project**: run the setup script, turn on **Anonymous sign-ins**, paste the project URL and publishable key, then **Test connection**.

When an update adds live-play features (such as [Fastest Ear](?t=extras), or the marks sent with each BINGO), copy the setup script again and run it in your project — it’s safe to run more than once.

Never paste a “secret” or “service_role” key — only the publishable (anon) key.
`,
  },

  // ───────────── After the game
  {
    id: 'history', group: 'After the game', title: 'History',
    body: `
[History](/history) keeps every game: the songs called with times, each round’s winners and prizes.

From a game you can **Resume** it (if unfinished), **Reprint cards**, print the **Call sheet**, or **Export CSV** / **Export JSON**.
`,
  },
  {
    id: 'backups', group: 'After the game', title: 'Backups and moving to another computer',
    body: `
Everything lives in this browser, so back up now and then — especially before clearing browser data or changing computers.

- **Backup file** — Settings → **Download backup**, and restore it on any computer with **Restore from backup file** (replace everything, or merge with what’s there).
- **Google Drive backup** — sign in with Google in Settings to save backups to a “Music Bingo Backups” folder in your Drive, and tick **Back up automatically when a game ends**. **Restore from Drive** brings one back. To remove a backup you don’t need, press **Delete** next to it there — it goes to your Drive trash, where you can get it back for 30 days.

A backup holds everything: playlists, card sets, games (finished and in progress) and every setting — the app theme, Spotify Client ID, YouTube key, game extras, clean songs, game defaults, card styles, live play and Drive settings, and your tutorial progress. **Back up now** tells you what went in.

Not included: music files (they stay on this computer) and your Spotify sign-in — after restoring on another computer, press **Connect Spotify** once.

When restoring, **Replace** brings back everything including settings. **Merge** adds the playlists, cards and games that are missing and keeps this computer’s own settings. Either way the app restarts so everything restored is in use straight away.
`,
  },
  {
    id: 'themes', group: 'After the game', title: 'App themes',
    body: `
Settings → **App theme** changes the look of the whole app and the players’ screen — including one for each decade. It doesn’t change printed cards; those have their own styles on the Cards page.
`,
  },

  // ───────────── Troubleshooting
  {
    id: 'trouble-spotify', group: 'Troubleshooting', title: 'Spotify won’t play',
    body: `
- **No sound / “no device”** — on the DJ screen, set **Play on** to **This browser**, or open the Spotify app on the device you want and pick it.
- **“Premium is required”** — the connected Spotify account needs Premium.
- **“This Spotify account isn’t allowed to use your Spotify app”** — in your Spotify developer app → **User Management**, add the account signed in here, or sign in with the app owner’s account.
- **“Spotify was blocked (403)”** — some work and school networks block Spotify; try another network or a phone hotspot.
- **“Invalid redirect URI”** — the Redirect URI in your Spotify app must match the one in Settings exactly.
- **Asked to connect again** — Spotify sign-ins last 6 months; press **Connect Spotify** in Settings.
- Songs that won’t play still show the title with **Played**, so the game can carry on.
`,
  },
  {
    id: 'trouble-youtube', group: 'Troubleshooting', title: 'YouTube problems',
    body: `
- **“That YouTube API key isn’t valid”** — copy the key again; make sure the YouTube Data API v3 is enabled and the key’s website restriction includes this site’s address followed by /*.
- **“Daily allowance is used up”** — it resets at midnight Pacific time. Import playlists by link rather than searching.
- **“Playlist wasn’t found”** — make the playlist public or unlisted.
- **A video won’t play** — its owner blocks other websites. Link a music file, or play it yourself and press **Played**.
- **Nothing plays at all** — an ad blocker or school/office network may block YouTube’s player.
`,
  },
  {
    id: 'trouble-phones', group: 'Troubleshooting', title: 'Phones can’t join',
    body: `
- Phones need their own internet (Wi-Fi or data); the host computer needs internet too.
- Check the game code on the players’ screen; codes change for each game.
- **“Card … is already being played on another phone”** — each card can be on one phone only. Remove it on that phone, or pick another number.
- The DJ screen shows a message with **Try again** if live play can’t connect.
`,
  },
  {
    id: 'trouble-other', group: 'Troubleshooting', title: 'Other questions',
    body: `
- **Lost my playlists** — they live in one browser on one computer. Restore a [backup](?t=backups), or open the same browser profile you used.
- **Cards print without colour** — turn on **Background graphics** in the print dialog.
- **The players’ screen is blank** — open it from the same browser as the DJ screen (it’s fed directly by the DJ screen).
- **Too many winners at once** — use a harder pattern, fewer cards, or the [Game plan](?t=game-plan). The forecast on the Cards page shows what to expect.
`,
  },
];
