# Play Without Spotify Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quick game, Instant playlist and Quick categories work from Spotify, the host's own YouTube key, or built-in song lists played by the host.

**Architecture:** Built-in lists (`src/core/lists/*`) give manual songs per category; `src/youtube/categories.ts` imports matching public playlists; `src/game/findSongs.ts` picks the source; a `MusicFromPicker` chip row and `useMusicFrom` store drive the three screens.

**Tech Stack:** React 19, TypeScript, zustand, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-play-without-spotify-design.md`

## Global Constraints
- Sources: `type MusicFrom = 'spotify' | 'youtube' | 'yourself'`; setting key `musicFrom`; fallback order spotify → youtube → yourself.
- List line: `Artist - Title[ | YYYY][ | E]`.
- Every category ≥ 30 songs from its built-in list, ≥ 24 with Clean songs only.
- YouTube: ≤ 3 playlists per request; skip videos < 60 000 ms or > 600 000 ms; dedupe by lower-cased `artist|title`.
- Copy: “Artist and keyword requests need Spotify or YouTube — pick a category instead.” / “YouTube didn’t find a playlist for that — try another category or words.”
- No Apple services.

## Review Focus
1. Spotify connected but host picks Play it yourself → no Spotify calls at all (Task 5 test).
2. Remembered `musicFrom: 'youtube'` but key removed → falls back (Task 4 test).
3. Offline + Play it yourself → Quick game opens and builds (Task 5 test).
4. Clean songs only + a hip-hop list → explicit songs left out, still ≥ 24 (Task 2 test).
5. YouTube quota error mid-request → readable message, nothing saved (Task 3 test).

---

### Task 1: List line format
**Files:** Create `src/core/lists/parse.ts`; modify `src/spotify/curated.ts` (`parseCurated` ignores ` | …` suffixes). Test: `src/core/lists/parse.test.ts`.
**Produces:** `interface ListLine { artist: string; title: string; year?: number; explicit?: boolean }`, `parseList(text: string): ListLine[]`, `listSong(l: ListLine): Song` (= `manualSong` + `year` + `explicit: !!l.explicit`).
- [ ] Tests: `parseList('Queen - Bohemian Rhapsody | 1975\nEminem - Lose Yourself | 2002 | E\nA - B')` → years/explicit as given, third has neither; `parseCurated` on the same text returns artist/title only; `listSong` sets `year`, `explicit`, id equals `manualSong` id.
- [ ] Implement; run `npx vitest run src/core/lists src/spotify` → PASS; commit.

### Task 2: Built-in lists for every category
**Files:** Create `src/core/lists/decades.ts`, `src/core/lists/genres.ts`, `src/core/lists/builtin.ts`; modify `src/core/presets.ts` (`Preset.list?: { from: string[]; years?: [number, number] }`, `Preset.yt?: string`). Test: `src/core/lists/builtin.test.ts`.
**Produces:** `builtinLines(p: Preset): ListLine[]`, `builtinSongs(p: Preset, opts: { clean: boolean }): Song[]`, `youtubeWords(p: Preset): string`.
- [ ] Tests: for every `PRESETS` entry `builtinLines(p).length >= 30` and clean-filtered `>= 24`; year-derived presets only contain years in range (e.g. `early80s` all 1980–1984); no duplicate `artist|title` within a category; every line of a year-derived source list has a year; `youtubeWords` non-empty for all.
- [ ] Write the lists; implement; run → PASS; commit.

### Task 3: YouTube category search
**Files:** Create `src/youtube/categories.ts`. Test: `src/youtube/categories.test.ts`.
**Consumes:** `youtubePlaylist`-style internals from `src/youtube/api.ts` (export `get`/`videos` as needed).
**Produces:** `youtubeFind(key: string, words: string, want: number, seen?: Set<string>): Promise<Song[]>`.
- [ ] Tests (mocked fetch): search call has `type=playlist`, `q=<words>`; songs from first playlist; 45-s and 61-min videos skipped; second playlist read when first is short; stops after 3; duplicate artist+title skipped; empty search → throws the “didn’t find” copy; quota error → `YouTubeError` quota text.
- [ ] Implement; run → PASS; commit.

### Task 4: Source choice
**Files:** Create `src/app/musicFrom.ts`, `src/game/findSongs.ts`. Tests: `src/app/musicFrom.test.ts`, `src/game/findSongs.test.ts`.
**Produces:** `availableSources(s: { spotify: boolean; youtube: boolean }): MusicFrom[]`; `resolveSource(saved: MusicFrom | '', avail: MusicFrom[]): MusicFrom`; zustand `useMusicFrom` `{ saved, set(m) }` + `loadMusicFrom()` (setting `musicFrom`); `findCategorySongs(source, preset, want, seen, deps: { spotify: Pick<SpotifyApi,'searchTracks'>; youtubeKey: string; clean: boolean }): Promise<Song[]>` and `findRequestSongs(source, req: { kind: 'artist'; name: string } | { kind: 'text'; text: string }, want, deps): Promise<Song[]>` (yourself → throws the “Artist and keyword…” copy).
- [ ] Tests: availability/resolution order incl. removed-key fallback; yourself never calls `searchTracks`; spotify path unchanged (curated vs queries); youtube path calls `youtubeFind` with `youtubeWords` / `"<artist> greatest hits"` / text.
- [ ] Implement; run → PASS; commit.

### Task 5: Screens
**Files:** Create `src/ui/components/MusicFromPicker.tsx`; modify `src/game/quickGame.ts` (`buildQuickGame(source, deps, req, opts, onStep)`), `src/ui/components/QuickGame.tsx`, `InstantPlaylist.tsx`, `SearchPanel.tsx`, `PresetPicker.tsx` (counts per source), `src/App.tsx` (load `musicFrom`). Tests: existing component tests + new cases.
- [ ] Tests: Quick game with no Spotify and no key shows only “Play it yourself”, builds a 5×5 game from “80s” without fetch; offline still builds; artist tab shows the copy; Instant playlist builds 2 categories from built-in lists with category tags; Quick categories in playlist editor add built-in songs when Spotify isn’t connected; with Spotify connected and “Play it yourself” picked, `searchTracks` not called.
- [ ] Implement; full `npx tsc -b`, `npx vitest run`, `npx vite build`; commit.

### Task 6: Words, help, ship
**Files:** `src/help/topics.ts` (quick-game, playlists, play-yourself, youtube), `README.md`, Tutorial hints if they say Spotify is required.
- [ ] Update copy; browser check (Quick game with no Spotify → console shows “Play it now”); merge to main; check deploy.
