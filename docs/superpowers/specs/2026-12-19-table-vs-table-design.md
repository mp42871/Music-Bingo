# Table vs Table — design

## Intent

The host asked for:

> Co-op "Table vs. Table" Mega-Cards: Let 2–6 players join under one Table Name and share a synced 6×6 or 7×7 mega-board where any teammate can daub a square. It flips Music Bingo from heads-down solo tapping into loud table arguments over who actually sang that 1984 one-hit wonder.

It's for parties, charity nights and work gatherings where people already sit in groups. The point is talk: a table argues over a square, and anyone at the table can settle it with a tap.

## Decisions the host made

- **Its own kind of game.** When starting a game the host picks Table vs Table. Every phone plays in a table. There are no paper cards and no solo phones in that game, and normal games don't change.
- **The host picks the board size per game:** 6×6 or 7×7, the same for every table.
- **The first phone at a table names it.** Teammates pick it from that game's list of tables. Up to 6 phones per table.
- **The round's pattern scales to the board.** A line is a full row, column or diagonal of 6 or 7, four corners stay four corners, and Blackout is the whole board. Any teammate can press BINGO.
- **Boards are saved on the live-play server.** Teammates see each other's taps within about a second, and a phone that reloads, sleeps or joins late gets the board back.

## Goals

1. **Starting a game.**
   - The start page gets a choice, "How people play":
     - **Cards** (paper and phones, as today, the default);
     - **Table vs Table** (phones in teams).
   - With Table vs Table: a board size choice, **6×6** or **7×7**.
     - A size the playlist can't fill is disabled, with a note. 6×6 needs 36 songs. 7×7 needs 48 with a free middle square, or 49 without.
     - "Paper cards handed out" is hidden.
     - Table vs Table needs live play, so it is disabled offline, with a note.
   - Boards draw songs from the whole playlist. Column headers such as a decade per column don't carry over to 6 or 7 columns. The card set's title shows on top, and its free-middle setting applies to 7×7.
2. **Phones joining.**
   - The join page asks for a first name (optional, as today). It then offers either **Start a table** (type a table name) or the game's tables to pick from.
   - Each table in the list shows its name, who's at it (first names) and how many seats are taken out of 6. Full tables can't be picked.
   - Table names are unique per game, ignoring capitals. A taken name gets "That name’s taken — join it, or pick another."
   - A phone is at one table at a time. **Leave table** goes back to the list.
3. **Playing at a table.**
   - The phone shows the table's board (6×6 or 7×7), the table name, and teammates' first names.
   - A tap marks or unmarks a square for the whole table. Teammates see it within about a second.
   - **Undo** takes back this phone's last tap. **Clear card** asks "Clear the board for everyone at this table?".
   - **BINGO!** works from any teammate's phone, with the same 10-second wait before another BINGO for that table.
   - Info on phones, Easy mode, the round line and the host remote work as today.
4. **The DJ screen.**
   - It shows tables instead of phone cards: "6 tables · 23 phones", plus a list of tables with who's at each.
   - A claim reads "BINGO! The Ear Worms — table #5123". **Check card** shows the table's board with the ✓/✗/○ marks.
   - **Record winner** records the table's name. The winner tracker, the round plan and "Aim for the first bingo around song" all count tables.
   - Custom patterns are drawn on a board of the game's size.
5. **Rounds.** "Clear cards" rounds clear every table's board. "Keep marks" keeps them.
6. **The players' screen.**
   - The title shows "Table vs Table".
   - Celebrations show the table name ("BINGO! The Ear Worms").
   - Joining works as today (QR and code).
7. **Game extras work per table:**
   - a table counts as one player for Fastest Ear ("⚡ The Ear Worms spotted it in 1.6s!") and for Bingo Wrapped awards;
   - prizes, the tie-breaker and tonight's playlist work as today.
8. **History** shows tables as winners.
9. **Help, tutorial note and README** describe Table vs Table.

## Non-goals

- Paper mega-cards, or printing tables' boards.
- Tables in normal games, or solo phones in a Table vs Table game.
- The host placing players at tables; scores for players within a table; chat.
- Offline Table vs Table.

## Anti-goals

- A phone must never change another table's board.
- Phones must never learn songs that haven't played (same as phone cards today).
- Normal games must look and work exactly as they do now.
- A table's board must never silently drift: what a phone shows must catch up with the saved board, even after sleeping.

## Constraints

- The live-play server needs an update: new tables for tables and their marks, plus functions to start, join and leave a table, mark a square, and clear the boards.
  - I'll apply it to the built-in server.
  - Hosts on their own server re-run the setup script. The existing "needs the newest setup script" message covers this.
- BINGO claims already allow up to 49 squares, so 7×7 fits.
- Online only, like all phone play.

## Approaches

1. **Saved on the live-play server (chosen).** Each tap is saved, and phones get changes pushed to them as they happen, with a regular check to catch up. Teammates see taps within about a second, late joiners and reloads get the board, and the DJ checks exactly what the table marked. Cost: a database update.
2. **Passed phone to phone, nothing saved.** No database change, but a phone that slept or reloaded can fall out of step, and the board is lost if the whole table reloads.
3. **Through the DJ screen.** No new tables, but taps reach teammates 2–5 seconds late, and it stops if the DJ laptop sleeps.

## Builder's calls

- **A table is a card.** It gets a free number from 5000–9999 like a phone card, so claims, checks, winners, the winner tracker and planning reuse the phone-card path. Its board is generated from the game's card set at the chosen size.
- **The game records its kind and size.** Every board in that game is generated at that size; the DJ screen and phones work from the game's own card details.
- **Limits.** Up to 100 tables per game and 6 phones per table. Marking is limited per phone per minute, as daubs are today.
- **Empty tables.** A table everyone has left stays in the list until the game ends, so it can be rejoined.
- **Fastest Ear and Wrapped.** Marks at a table are reported like a phone's daubs, with the table as the "player". An un-mark by anyone at the table counts toward the table's Overthinker total.
- **Catching up.** Besides the pushed changes, each phone re-reads its table's board every few seconds and when it wakes up.
- **Start page only.** Quick game and Instant playlist stay Cards-only.
