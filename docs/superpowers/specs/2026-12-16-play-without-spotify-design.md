# Play without Spotify — design

**Approved by the host on 2026-12-16** (second of seven projects). No Apple services anywhere.

## Intent and why
Quick game, Instant playlist and the 82 category buttons only work with Spotify connected today. Hosts without Spotify Premium (or without internet) should still be able to make a game from any category in a minute. Each host already brings their own Spotify Client ID, so the Spotify 5-user cap doesn't reach visitors; the gap is purely "no Spotify → no categories".

## What the host sees
A **Music from** choice (chips) in Quick game, Instant playlist and the playlist editor's Quick categories. It lists only what this host has:
- **Spotify** — exactly as today. Default whenever Spotify is connected.
- **YouTube** — only when the host saved their own YouTube key (Settings). A category, artist or typed request finds matching public YouTube playlists and imports their songs (titles/artists from video names, like today's YouTube import). About 1% of the key's daily allowance per request.
- **Play it yourself** — always there, needs no key and no internet. Categories use song lists built into the app; songs become play-it-yourself songs (the DJ screen says which to play; the host presses Played). With a linked music folder (project 3) they will match the host's own files.

The last choice is remembered (setting `musicFrom`, so it's in backups). If the remembered source isn't available, the default is Spotify → YouTube → Play it yourself, in that order.

Artist and "anything else" requests work with Spotify and YouTube. With Play it yourself they say: "Artist and keyword requests need Spotify or YouTube — pick a category instead."

Play it yourself works offline: Quick game no longer refuses to open offline when Play it yourself is chosen.

## Built-in song lists
- The 32 hand-picked lists (Occasions, Themes) are reused.
- New lists cover the 50 Decades and Genres categories, written as well-known songs, about 55–110 per list.
- Line format (backwards compatible): `Artist - Title`, optionally followed by ` | 1984` (release year) and/or ` | E` (explicit lyrics). Spotify lookups keep using only artist and title.
- Overlapping categories come from one list filtered by year: Early/Late 80s from the 80s list; Early/Late 90s from the 90s list; Y2K (1998–2003) from the 90s + 2000s lists; 2005–2015 from the 2000s + 2010s lists; 90s Country and New Country (2015+) from the country list; 80s Rock from the rock list; 90s Hip-Hop and 90s R&B from those lists. Lists used this way carry a year on every line.
- Songs with a year get `Song.year` (so Decade Dash works). Explicit-marked songs get `explicit: true`, the others `explicit: false`; **Clean songs only** leaves explicit ones out. Explicit marks are best-effort.
- Every category gives at least 30 songs, and at least 24 with Clean songs only (enough for a 5×5 card).

## YouTube categories
- Each category has YouTube search words (default: decades "<name> hits", genres "best <name> songs", others "<name> songs"; overridden where that reads badly).
- One playlist search (`search?type=playlist`, 100 units), then the playlists' songs (about 2 units per 50) — up to 3 playlists until enough songs are found.
- Videos shorter than 1 minute or longer than 10 minutes are skipped (mixes, compilations, shorts); videos that can't be embedded are skipped (as today); duplicates (same artist + title) are skipped.
- Nothing found → "YouTube didn't find a playlist for that — try another category or words."

## Approaches considered
1. **Playlist search on YouTube + built-in lists for no-key hosts (picked).** Cheap on the key; works for every category and request.
2. Look each built-in song up on YouTube one by one — about 100 units per song, so one game would use the key's whole day. Rejected.
3. Apple/iTunes previews — rejected by the host (no Apple).

## Non-goals
- Changing how Spotify categories work.
- A built-in shared YouTube key (host chose: each host's own key).
- Checking YouTube songs for explicit lyrics.

## Left to the builder
Exact YouTube search words per category, chip styling, wording of notes, list contents.
