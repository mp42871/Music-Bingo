# Music Folder and Offline Prep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Songs play from a linked folder on the computer, and one button gets a game ready to play with no internet.

**Architecture:**
- `src/audio/folder.ts` keeps one `FileSystemDirectoryHandle` in a new Dexie table, `folders`. It scans the folder into `AudioFile` rows that have a `path`, and reads files at play time.
- `getAudioBlob` falls back to the folder when a row has no stored bytes.
- `src/offline/prepare.ts` matches a card set's songs to files, saves the links, levels volume and caches album art. A dialog drives it from the Play page and the DJ screen.

**Tech Stack:** React 19, TypeScript, Dexie, music-metadata, vitest with fake-indexeddb, and Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-music-folder-offline-design.md`

## Global Constraints

- Audio extensions: `mp3|m4a|aac|wav|ogg|oga|flac|opus|webm`. Skip folders whose names start with ".".
- Never store folder audio in `audioData`. Never put the handle in a backup (it lives in the `folders` table, not `kv`).
- The setting `musicFolderName` holds the folder's name, and is backed up.
- Backups gain `files`: folder rows only.
- No new `localStorage` use.
- "Link a folder" shows only when `'showDirectoryPicker' in window`.

## Review Focus

1. **The folder is not allowed this visit:** the song becomes play-it-yourself (no crash), and the DJ screen shows **Allow**. → Tasks 1 and 4.
2. **A file moved to another subfolder:** a rescan keeps its id, so its links survive. → Task 1.
3. **A file was deleted:** a rescan removes the row and clears playlist links to it. → Task 1.
4. **A song in the card set that is no longer in its playlist:** its link is saved in the card set's own song list. → Task 3.
5. **Restoring a backup on a new computer, then linking the same folder:** the old ids are kept, so the songs reconnect. → Tasks 1 and 2.

---

### Task 1: Folder access and scanning

**Files:**
- Create: `src/audio/folder.ts` and `src/audio/folder.test.ts`
- Modify:
  - `src/db/db.ts`: version 3, `folders: 'id'`;
  - `src/core/types.ts`: `AudioFile.path?` and `modified?`;
  - `src/db/audio.ts`: `getAudioBlob` falls back to the folder;
  - `src/audio/ingest.ts`: a `readTags(file)` helper with no new id and no stored bytes.

**Interfaces (Produces):**
- `folderSupported(): boolean`
- `getFolder(): Promise<FolderRecord | undefined>`
- `folderAccess(): Promise<'none'|'granted'|'prompt'|'denied'>`
- `allowFolder(): Promise<boolean>`
- `linkFolder(handle): Promise<void>`
- `scanFolder(onProgress?): Promise<{ total; added; updated; removed }>`
- `readFolderFile(path): Promise<File | undefined>`
- `unlinkFolder(): Promise<void>`
- `folderFiles(): Promise<AudioFile[]>`
- `clearFileLinks(ids: Set<string>): Promise<void>` (in `src/db/repo.ts`), which removes `fileId` from playlist songs.

**Steps:**
- [ ] Write the tests, using fake directory handles and `vi.spyOn` on `db.folders` get and put (functions can't be cloned):
  - a scan finds audio files in subfolders and skips other files and hidden folders;
  - a rescan keeps the ids of unchanged and moved files, re-reads changed files and removes deleted ones, clearing their playlist links;
  - `getAudioBlob` reads a folder file while access is granted, and returns `undefined` while it isn't;
  - restored rows (with a path and no folder) are reused when the folder is linked.
- [ ] Implement, and run `npx vitest run src/audio src/db`. Expect PASS. Commit.

### Task 2: Backups remember folder links

**Files:** modify `src/db/repo.ts`, `src/db/backupContents.test.ts` and `src/db/audio.test.ts`.

**Steps:**
- [ ] Write the tests:
  - `exportBackup` includes `files` with folder rows only;
  - an import in replace mode replaces the folder rows, and an import in merge mode adds the missing ones;
  - `describeBackup` mentions "1 linked music file".
- [ ] Implement, and run the tests. Commit.

### Task 3: Getting a card set ready

**Files:**
- Create: `src/offline/prepare.ts` and `src/offline/prepare.test.ts`
- Modify: `src/core/offline.ts` (move `applyLinks(songs, links, files)` out of PoolEditor, and use it there).

**Interfaces (Produces):**
- `checkSet(set): Promise<{ songs: Song[]; files: AudioFile[]; ambiguous: {songId, fileIds}[]; unmatched: string[]; autoLinked: number }>`, which applies unique matches immediately.
- `saveLinks(set, links: Record<string,string|null>, files): Promise<void>`, which saves to the playlists and to the card set snapshot.
- `levelVolumes(fileIds, onProgress?): Promise<number>`
- `cacheArt(urls): Promise<number>`

**Steps:**
- [ ] Write the tests:
  - unique matches are saved to the playlist;
  - ambiguous and unmatched songs are reported;
  - a song that isn't in any playlist gets its link in the card set;
  - a hand-typed song takes the file's length;
  - `levelVolumes` skips files that already have a gain.
- [ ] Implement, and run the tests. Commit.

### Task 4: Screens, help and ship

**Files:**
- Create: `src/ui/components/OfflinePrepDialog.tsx`, `src/ui/components/FolderSection.tsx` and `src/ui/components/FolderAccessBar.tsx`
- Modify:
  - `src/ui/pages/Library.tsx`, `src/ui/pages/Home.tsx` and `src/ui/pages/Console.tsx`;
  - `src/game/store.ts`: `applyFileLinks(links)`, plus offline hides the QR (`showQr` and `phoneUrl`) and rebroadcasts when the connection changes;
  - the help topics `music-files` and `offline`, and `README.md`.

**Steps:**
- [ ] Write the tests:
  - Music files: Link a folder (a stubbed picker) lists the files; Rescan and Unlink work; the line about a restored folder appears;
  - the dialog shows "N of M songs play from your music" and lets you pick a file for an unmatched song;
  - the DJ screen shows **Allow** when the game uses folder files and access is `prompt`;
  - the players' screen message has `showQr: false` while offline.
- [ ] Implement, then run `npx tsc -b`, the full `npx vitest run` and `npx vite build`.
- [ ] Do a browser check of the Music files page and the dialog, then commit, push, merge to main and check the deploy.
