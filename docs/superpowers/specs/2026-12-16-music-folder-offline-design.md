# Link a music folder, and get a game ready for offline — design

Played back to the host on 2026-12-16. The host's direction: "I'll link a music folder for
offline play and offline play will only involve physical bingo cards." The host then agreed
the order of the projects. They raised no objections to the playback.

## Why

Venues often have no internet. Spotify and YouTube can't play there and won't allow
downloads. So the only offline music is the host's own files, or songs the host plays
themselves.

The app can already copy files into the browser. That fills the browser's storage, is lost
when browsing data is cleared, and is slow for a big library. The host wants to point the app
at the music folder they already have, then press one button before the event so they know
the game will work with no internet.

## Goals

- **Link a folder** (Music files page):
  - Pick a folder once. The app lists every audio file in it and its subfolders, reading the
    title and artist from each file's tags.
  - Nothing is copied into the browser.
  - **Rescan** picks up added, changed, moved or deleted files. **Unlink** forgets the folder.
- Songs link to folder files exactly as they link to copied files today. The DJ screen plays
  them with every control: clip length, start points, fades, replay, talk over and volume
  levelling.
- **Get ready for offline** works on a card set. It is on the Play page next to the readiness
  line, and in the DJ screen's Offline panel. It:
  1. matches every song to a file, from the folder or from copied files, and saves those links
     in the playlist the songs came from;
  2. lists songs it couldn't match, or that match more than one file. The host picks a file or
     leaves it as "I'll play it myself";
  3. levels the volume of the matched files that haven't been measured yet;
  4. saves the album art, so the players' screen still shows it offline;
  5. checks that the app itself is saved on this computer;
  6. ends with a plain summary: "28 of 30 songs play from your music. 2 you'll play yourself:
     …", plus the heads-ups below.
- **At the venue, offline:**
  - Folder songs play.
  - If Chrome asks again for the folder, the DJ screen shows a bar: "Allow your music folder
    “Music”", with an **Allow** button. Allowing needs no internet.
  - The phone QR code and join details are left off the players' screen while this computer
    is offline. Offline play is paper cards only.
- **Backups:** a backup remembers which folder file each song is linked to: the path inside
  the folder, the title, artist and length, but no audio. After restoring on another computer,
  Music files says "Your backup lists N songs from a folder called “Music” — link that folder
  to reconnect them". Linking it reconnects the songs by path, or by file name and size if the
  file moved.

## Non-goals

- No downloading from Spotify or YouTube. Both forbid it.
- No more than one linked folder. Subfolders are included, so one top folder covers a library.
- Phones, the phone remote, Fastest Ear, Wrapped and Table vs Table stay online-only.
- Copied files ("Add files", "Add folder") stay as they are. They're still how Firefox and
  Safari play offline.

## Anti-goals

- Copying folder audio into the browser.
- Losing song links when a folder is temporarily unavailable. Links are only cleared when a
  rescan finds a file is really gone.
- Saying a game is ready when it isn't. The summary counts only songs whose file can be read
  right now.

## Approaches

1. **Chosen: the File System Access API (`showDirectoryPicker`).** This is in Chrome and Edge
   on computers. The folder handle is kept in IndexedDB, and files are read when played.
   - The only cost is that Chrome may ask again for the folder on a later visit. Installed
     apps can keep the permission.
   - **Get ready for offline** warns about this.
   - The DJ screen gives a one-click **Allow**.
2. Copy files into the browser (what exists today). This is limited by storage, and a big
   library is slow to copy. It stays as the fallback for other browsers.
3. A small local helper program serving the folder. This needs an install, and it's another
   thing to break at a venue. Rejected.

## Rules

- **Audio files** are found by extension: mp3, m4a, aac, wav, ogg, oga, flac, opus and webm.
  Folders starting with "." are skipped.
- **Folder files** are `AudioFile` rows with a `path`, relative to the folder and using "/",
  and a `modified` time. Their audio is never stored in the database.
- **Reading a song's audio:** use the bytes stored in the browser if there are any. Otherwise
  read the file at its path in the linked folder, if this tab has permission. Otherwise there
  is no audio, and the song becomes play-it-yourself, with the existing notice.
- **Rescan:**
  - Find a file by path first. If its size or modified time changed, read the tags again and
    keep the same id.
  - Otherwise find it by file name and size, as a moved file: update the path and keep the id.
  - Otherwise it's a new file.
  - A row whose file wasn't found is removed, and its links are cleared from playlists. Same
    as removing a copied file today.
- **Linking a folder** keeps the folder's name in the setting `musicFolderName`, which is
  backed up. The handle is kept in its own table, `folders`, which is never backed up.
- **Backup and restore:**
  - Backups gain a `files` list: folder rows only (rows with a `path`), metadata only.
  - **Restore, replace mode:** folder rows are replaced.
  - **Restore, merge mode:** folder rows that aren't here yet are added.
  - The backup summary mentions "N linked music files" when there are any.
- **Matching** uses the existing `matchFiles`, by title and artist.
  - A single match is linked automatically.
  - When several files match, the host picks one.
  - Links are saved in every playlist the card set was made from, and in the card set's own
    song list, for songs no longer in a playlist.
  - A song typed in by hand, with no length, takes its file's length.
- The players' screen gets `showQr: false` and no phone link while `navigator.onLine` is false,
  and is updated when the connection changes.

## Left to the builder

- Layout of the folder section and the dialog, using the existing styles.
- Progress text wording.

## Calls I made

- One folder, not several.
- Folder files can't be removed one by one from the list. The folder decides; use Rescan.
- Volume levelling for a folder runs only from **Get ready for offline**, for that game's
  files, or from the existing "Level volume" button. Linking a big folder stays quick.
- Album art is saved by asking the app's offline helper (its service worker) to cache each
  picture now. It already caches album art as it's seen.
