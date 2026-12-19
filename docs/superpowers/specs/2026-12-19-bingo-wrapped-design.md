# Bingo Wrapped — design

## Intent

The host asked for an end-of-night awards slideshow built from what the app already logs:

> End-of-Night "Bingo Wrapped" Awards: … Turn that data into an automatic 30-second awards slideshow on the Game Over screen:
> - Fastest Ear: Quickest average reaction time.
> - The Overthinker: Most times daubing and un-daubing squares.
> - Deep Cuts Legend: The only person to recognize an obscure track before hints appeared.
> - Trigger-Happy: Most premature BINGO button taps.

It gives phone players a fun send-off and a reason to stay engaged on every song, at parties, charity events and work gatherings.

## Decisions the host made

- **Deep cuts are decided by the crowd.** A deep cut is a song that exactly one phone player daubed correctly before its first hint, or while it played if there was no hint.
- **The awards show on the TV and on phones.** The players' screen plays about 30 seconds of award slides, then Game over. Each phone's Game over lists the awards and highlights any its player won.
- **Each award has its own switch.** Settings → Game extras → Bingo Wrapped is off by default. When it is on, four switches (one per award) appear, all on.
- The host approved the design as proposed ("looks good").

## Goals

1. **Setting.** Game extras gets **Bingo Wrapped** (group "At the end"), off by default. When it is on, four switches show under it, all on by default: Fastest Ear, The Overthinker, Deep Cuts Legend and Trigger-Happy.
2. **Collecting while Wrapped is on.**
   - Phones report every tap (daub and un-daub), as they do for Fastest Ear.
   - Songs are timed exactly as Fastest Ear times them: same start, pause and end, and the same "nothing gives the song away" rule.
   - The Fastest Ear banner, the DJ line and the phones' own time line appear only when **Fastest Ear** itself is on.
   - The DJ screen keeps a list of BINGO claims that came back NOT YET.
3. **The awards** go to phone players only. An award nobody qualifies for is skipped.
   - **⚡ Fastest Ear:** the quickest average time from a song starting to a correct daub, over at least 3 songs. Detail: "2.4 s average over 7 songs".
   - **🤔 The Overthinker:** the most un-daubs (a mark taken back off), at least 3. Detail: "Took 9 marks back off".
   - **💿 Deep Cuts Legend:** the most deep cuts. The game needs at least 3 phone cards. A tie goes to the lower total time on those songs. Detail: "The only one to spot 3 songs".
   - **🚨 Trigger-Happy:** the most NOT YET claims, at least 1. Detail: "Called BINGO too soon 4 times".
   - **Names.** A player is a phone: daubs carry its device. The name is the first name given when joining, or "Card #1234".
   - **Ties.** Except where a tie-break is stated above, ties share the award ("Jordan & Sam"), up to 3 names.
4. **End game.**
   - The DJ screen works out the awards from:
     - the game's Fastest Ear records;
     - the un-daubs read from live play;
     - the NOT YET list;
     - player names.
   - It saves them with the game, sends them to phones (the live extra) before closing the game, and to the players' screen.
5. **Players' screen.**
   - On game end with awards: a "Bingo Wrapped" title slide, then one slide per award, about 30 seconds in all.
   - Then the usual Game over screen, with tonight's playlist QR if any.
   - A reload doesn't restart the slides; they're timed from when the awards were made.
6. **Phones.** Game over shows "Bingo Wrapped" with each award (title, name, detail). A player who won one sees "You won The Overthinker!" at the top.
7. **History** shows a finished game's awards.
8. **Help and README** describe Wrapped.

## Non-goals

- Paper players; awards across several games; sharing images of awards.
- New database tables or functions. Everything uses what live play already stores, so hosts on their own server need nothing new.

## Anti-goals

- Wrapped must not give songs away or change how Fastest Ear looks when Fastest Ear is off.
- Phones must not learn unplayed songs.
- An award must never name a player for something they didn't do. Wrong daubs never count as a correct daub; NOT YET counts only checked claims for a card in the game.

## Approaches

1. **The DJ screen counts (chosen).** It already has the Fastest Ear records, sees every claim, and can read the game's daubs. No database change. The awards are ready at End game, before live play closes.
2. **The server counts** with SQL over the daubs and claims. This needs a new database function, and hosts on their own server would have to re-run the setup script. It adds nothing the DJ screen can't do.
3. **Phones count their own** and report at the end. That isn't trustworthy, and phones that left early would be missing.

## Builder's calls

- A player is a device. Several cards on one phone are one player. NOT YET claims map to a device through the card's daubs when known, otherwise they count per card.
- "Phone cards in the game" uses the cards the DJ screen sees on phones.
- The un-daubs are read in pages of 1,000 rows. The live service returns at most 1,000 rows per request.
- The Game over screen's "N songs played" counts every song in the game, not only those since the latest clear-card round.
- Award order on screen: Fastest Ear, The Overthinker, Deep Cuts Legend, Trigger-Happy.
- Slide timing: 4 s title, 6 s per award.
