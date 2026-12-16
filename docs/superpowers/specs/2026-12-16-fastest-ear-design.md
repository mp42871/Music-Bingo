# Fastest Ear — design

## Intent

In live play, time how quickly each phone player daubs the song that's playing, measured from when the song starts. Between songs, the players' screen flashes "⚡ Jordan spotted it in 1.6s!". The point (the host's words): "Even players with cold bingo cards stay locked in on every single track."

It is a test of ears, so it only runs while nothing gives the song away.

## Decided with the host

- **Off by default.** A "Fastest Ear" switch under Settings → Game extras → Phones (live play), like the other extras.
- **No Fastest Ear after a hint.** A song's race ends at its first hint, whether the host taps Hint or an automatic hint arrives. It also ends when "Reveal this song on the players' screen now" is pressed.
- **Listening only.** While the players' screen shows the title, the artist or both (Players' screen shows ≠ "Nothing"), songs don't race.
- **Daubing on the phone is unchanged.** Players tap squares exactly as now.
- **A daub counts** when it's on the playing song's square: a song square for that song, or an artist square naming its artist. A phone that daubs several wrong squares during a race is out for that song, so tapping everything doesn't win. One or two late daubs for songs already played are fine.
- **Per person, not per card.** A phone with several cards counts once, with its quickest.
- **The badge.** When a race ends, the players' screen shows "⚡ Jordan spotted it in 1.6s!" for about 6 seconds.
  - A player with no name shows as "Card #5123".
  - If nobody spotted the song, nothing shows.
- **The player's own result.** Within a few seconds the player's phone shows their result under the card: "⚡ You spotted it in 2.4s — 3rd fastest" (or "⚡ Fastest! You spotted it in 1.6s").
- **Kept for Bingo Wrapped.** The times are kept with the game so Bingo Wrapped can use them. Un-daubs are logged too, for The Overthinker award.
- **Offline:** off. Offline play is paper cards only.
- **Paper cards** can't take part.

## Constraints

- **Phones don't report daubs today.** They send only joining, leaving and BINGO.
  - Phones check the game every 6 seconds, so a phone can't know when a song started.
  - The live-play service must stamp the times.
- **Database change.** Live play runs on Supabase. The built-in project (`phmefsjdhxchntbfezqn`) gets the database change directly. Hosts with their own Supabase project re-run the setup script (Settings → Live play), and `SETUP_SQL` must carry the same change.
  - An older setup must fail quietly: the phone ignores errors from reporting daubs, and the DJ screen shows one line, "Fastest Ear needs the newest setup script".
- **Fair play.** Anyone can read the game's public rows. The playing song must never be readable by phones, or a phone could look it up instead of listening.
- **Limits.** The free Supabase plan allows 200 Realtime connections for the whole project, and the built-in project is shared by every host. Phones must keep using plain requests, not live connections.
- **Clean-up.** Everything is deleted with the game; games are cleared after 2 days already.

## Approaches

1. **The live-play service stamps the times, and the DJ screen judges.** (Picked.)
   - The DJ screen tells the service when a song's race starts, pauses, resumes and ends.
   - Each phone daub goes to the service, which stamps how far into the race it arrived.
   - When the race ends, the DJ screen fetches that race's daubs and checks each one against the card it knows. It then picks the fastest and sends the results to the players' screen and the phones.
   - Plain requests only; the playing song stays private.
   - Accuracy is about ±0.3 s: network delay on the way up.
2. **Phones broadcast daubs live to the DJ screen.** Rejected:
   - every phone would hold a live connection, hitting the shared 200-connection limit;
   - anyone who knows the game code could send fake daubs.
3. **Phones time themselves.** Rejected:
   - phones don't know when a song starts (they check in only every 6 seconds);
   - the time is easy to fake.

## How it works

### Races

- **When a race starts.** It starts when a song begins playing for the first time in this game (the moment it's recorded as played):
  - for songs the app plays (Spotify, YouTube, music files), when the music starts;
  - for "play it yourself" songs, when the host presses **Played**. The host is told to start the song first, so that's when it begins.
- **No new races.** Replays, Back and going to a song played earlier don't start a race.
- **Only one race at a time.** Starting a race ends any open one.
- **What ends a race:** the first hint for the song, Reveal, the clip ending, Next (or any move to another song), the host changing "Players' screen shows" away from Nothing, or the game ending.
- **When no race starts:**
  - Fastest Ear is off;
  - live play isn't on, or the computer is offline;
  - the players' screen shows the title or artist;
  - a hint is already showing when the song starts. This can happen with "play it yourself" songs and automatic hints, because the hint clock runs while the DJ screen waits for Played;
  - the song isn't in the phones' song list (for example, a song added to the playlist after the cards were made).
- **A reloaded DJ screen** drops any race that was open; the next race to start ends it on the service.
- **Pausing stops the clock.** If the host pauses mid-race (for example, Check a card pauses the music), paused time doesn't count. A daub made while paused counts at the moment the clock stopped.
- **Easy mode.** Easy mode would light up the playing song's square on phones and give it away. While a race is open, Easy mode leaves the playing song out; it lights up once the race ends.
- **Phone info.** "Info on phones" already shows hints and what the players' screen shows. Neither can happen during a race, by the rules above.

### Phones

- When live play has Fastest Ear on (the phones learn this from the game's extras), each daub and un-daub is sent to the service in the background. It carries the card number, the square's position, what the square holds (song index or artist) and whether it's a daub or an un-daub.
- Nothing waits on it, it is never retried, and errors are ignored.
- When Fastest Ear is off, phones send nothing new.
- **The player's own result** comes from the game's extras (the next 6-second check after the race is judged):
  - "⚡ Fastest! You spotted it in 1.6s"
  - "⚡ You spotted it in 2.4s — 3rd fastest"

  It shows for this phone's quickest card, until the next race's result replaces it. Phones that didn't spot it see nothing.

### Judging (on the DJ screen)

- **After a race ends, wait 1.5 s** so daubs still in flight arrive. Then fetch the race's daubs.
- **For each daub**, the DJ screen rebuilds the card (it can make every card, paper and phone) and checks that the square really holds what the phone said. Anything that doesn't match is thrown away.
- **Daubs that hit** are on the race's song (song square) or its artist (artist square). Un-daubs never count.
- **Per phone:**
  - its first hit counts;
  - if the phone made 3 or more wrong daubs in the race before its first hit, it's out for this song.

  A phone is identified by the service's fingerprint of its private id, the same one used for holding cards.
- **Results** are each phone's time, fastest first. A tie goes to the daub that arrived first. The player's name is the name on that card (from joining), or "Card #NNNN".
- **The badge** shows the fastest phone's result on the players' screen for 6 seconds. It may overlap the next song if there's no break.
- **The DJ screen** shows "⚡ Fastest Ear: Jordan 1.6s · 7 spotted it" under the now-playing area, so the host can shout it out.
- **The results are saved** with the game: for each raced song, the song id and every phone's card, name, fingerprint and time. Bingo Wrapped uses them.

### Database (Supabase)

- **Races table.** One row per race: the game code, the song index (its position in the phones' song list, the same index Easy mode uses), when it started, the paused time so far, whether it's paused (and since when), and when it ended.
  - No one but the host can read it.
- **Daubs table.** One row per daub or un-daub: the game code, the card number, the square's position, the song index or artist name, daub or un-daub, the phone's fingerprint, when it arrived, and (if a race was open) the race's song index and the race time in milliseconds.
  - Only the game's host can read it.
- **Phone function.** Takes the code, card, square, what it holds, daub or un-daub, and the phone's private id. It accepts only from the phone holding that card in an open game, and stamps the time against the open race.
  - It answers the same way whether or not the daub was right, so it can't be used to find the playing song.
  - **Limits:** at most 120 daubs a minute per phone; whatever comes past that is ignored.
- **Host function.** Takes the code, the song index and start / pause / resume / end. Only the game's host can use it.
- **Clean-up.** Both tables are deleted with their game.
- **Same everywhere.** The same change goes in the setup script for hosts' own projects. Tests use the in-memory backend.

### Players' screen

A new optional field on the players' screen message: the latest result, `{ name, ms, at }`.

- It shows as a bold banner on top of the usual screen for 6 seconds after `at`, worded "⚡ Jordan spotted it in 1.6s!".
- **Times:** one decimal place, always in seconds ("0.8s", "12.4s").

## Not in this

- Awards, averages or a leaderboard across the night: that's Bingo Wrapped, next.
- Sounds for the badge.
- Paper players.
- Anything offline.
- Racing on replays.

## Left to the builder

Exact names, the shape of the rows and functions, the banner's look (it should match the players' screen's style), and how the DJ screen keeps the race lifecycle tidy.

## Calls I made (not discussed with the host)

- A daub counts as wrong after **3** wrong daubs in a race.
- The banner shows for **6 s**; judging waits **1.5 s** for daubs in flight.
- **Pausing stops the clock.**
- **Easy mode** hides the playing song while a race is open.
- **"Play it yourself" songs** race from when the host presses Played.
- The DJ screen shows a **"Fastest Ear: …" line**.
- **Phones send up to 120 daubs a minute**; more than that is ignored.
