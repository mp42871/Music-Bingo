import type { EarRecord } from './ear';
import type { Wrapped } from './wrapped';
export interface Song {
  id: string; uri: string; title: string; artist: string; album: string;
  year?: number; durationMs: number; artUrl?: string; displayTitle?: string;
  startMs?: number; categories: string[]; excluded?: boolean;
  /** Linked music file in this browser's library (offline playback). */
  fileId?: string;
  /** Spotify playlists this song was imported from (songs added by hand have none). */
  sourceIds?: string[];
  /** Host's volume adjustment for this song in dB (−9…+9). */
  volumeDb?: number;
  /** Spotify marks the lyrics explicit (undefined = not checked yet). */
  explicit?: boolean;
}
export interface Pool {
  id: string; name: string; songs: Song[]; categories: string[];
  createdAt: number; updatedAt: number;
  /** Spotify playlists this bingo playlist was imported from (for "Update from Spotify"). */
  sources?: { id: string; name: string }[];
}
export type HeaderMode = 'categories' | 'theme' | 'letters';
export type CellContent = 'title' | 'artist' | 'both' | 'artistBingo';
/** Cards are 3×3 to 5×5; Table vs Table boards are 6×6 or 7×7. */
export type CardSize = 3 | 4 | 5 | 6 | 7;
export interface CardLayout {
  size: CardSize; freeCenter: boolean; freeText: string;
  headerMode: HeaderMode; columnCategories: string[];
  /** Theme category; empty = the whole playlist. */
  themeCategory?: string;
  /** Banner text for a whole-playlist theme (the playlist name). */
  themeLabel?: string;
  letters: string; cellContent: CellContent;
}
export type Cell =
  | { kind: 'song'; songId: string }
  | { kind: 'artist'; artist: string }
  | { kind: 'free' };
/** Cells are row-major, length size*size. */
export interface Card { number: number; cells: Cell[] }
export interface CardSet {
  id: string; name: string; poolId: string; seed: number; layout: CardLayout;
  cards: Card[]; createdAt: number;
  /** Snapshot of the pool's songs when the cards were made (so reprints/checks never drift). */
  songs?: Song[];
  style?: PrintStyle;
  /** All playlists the cards were made from (when more than one). */
  poolIds?: string[];
}
export interface PatternDef { id: string; name: string }
export interface Call { songId: string; at: number }
export interface Winner { cardNumber: number; name?: string; prize?: string; atCall: number }
export interface Round {
  patternId: string; customMask?: number[]; winners: Winner[];
  startCall: number; endCall?: number;
  /** Card numbers the host took off the winners list (a wrong tap). */
  removedWinners?: number[];
  /** What this round's winners get (Game extras → Prizes per round). */
  prize?: string;
  /** Tie-breaker draw among this round's winners. */
  tieBreak?: { cards: number[]; winner: number; at: number };
  /** The round started with clear cards: every song came back and only this round's songs count. */
  clear?: boolean;
}
/** A round in the game's plan (set on the start page, changed on the DJ screen). */
export interface PlannedRound { patternId: string; customMask?: number[]; clear?: boolean }
export interface ClipSettings {
  clipSec: number; gapSec: number;
  startMode: 'beginning' | 'fixed' | 'random' | 'marker';
  fixedStartSec: number; randomMinSec: number; randomMaxSec: number;
  autoAdvance: boolean; fadeSec: number; hideTitles: boolean;
  /** Where music comes from: Spotify when possible, your files first, or you play it yourself. */
  source: 'auto' | 'files' | 'manual';
  /** What the players' screen shows about the song while it plays (default: nothing). */
  screenShows?: 'none' | 'artist' | 'title' | 'both';
  /** Automatic hints: one more every N seconds of the clip (0/undefined = only when the host taps Hint). */
  hintEverySec?: number;
}
export type PrintTheme = 'neon' | 'vinyl' | 'minimal' | 'cassette' | 'festival' | 'holiday';
export interface PrintStyle {
  theme: PrintTheme; accent: string; background: string; inkSaver: boolean;
  paper: 'letter' | 'a4'; perPage: 1 | 2 | 4 | 6;
  title: string; subtitle: string; logoDataUrl?: string; cutLines: boolean;
  showArt: boolean; bonusCorners: boolean; mysteryColumn: number | null;
  /** Leave the card number off printed cards. */
  hideNumber?: boolean;
  /** Leave the small QR code (card number) off printed cards. */
  hideQr?: boolean;
}
export interface Game {
  id: string; name: string; createdAt: number; pool: Pool; cardSetId: string;
  settings: ClipSettings; callOrder: string[]; calls: Call[]; rounds: Round[];
  status: 'setup' | 'live' | 'finished';
  /** When the call order was last saved as a Spotify playlist (for manual offline play). */
  orderSavedAt?: number;
  /** Live play join code while phones can join. */
  liveCode?: string;
  /** Where the current song was when the host left the console, so it picks up there. */
  resumeAt?: ResumePoint;
  /** Printed cards actually handed out, e.g. "1-35" (empty = every printed card). Phone cards always count. */
  inPlay?: string;
  /** Aim for each round's first bingo around this many songs into the round (empty = songs in random order). */
  firstBingoAt?: number;
  /** "Tonight's playlist": the songs played, saved to the host's Spotify at the end. */
  takeHomeUrl?: string;
  /** Host remote: the secret in the remote link (phones that know it can control this game). */
  remoteKey?: string;
  /** Fastest Ear: each raced song's results, fastest first (for Bingo Wrapped). */
  ears?: EarRecord[];
  /** The rounds planned for this game; index 0 is round 1. */
  roundPlan?: PlannedRound[];
  /** Bingo Wrapped: each phone claim that came back NOT YET (by claim id). */
  notYet?: { id: string; card: number }[];
  /** Bingo Wrapped: the awards made when the game ended. */
  wrapped?: Wrapped;
  /** Table vs Table: phones play in teams, one shared board of this size per table (no paper cards). */
  tables?: { size: 6 | 7 };
}
export interface ResumePoint { songId: string; positionMs: number; clipElapsedMs: number; clipStartMs: number }
export interface AudioFile {
  id: string; name: string; title: string; artist: string; album?: string;
  durationMs: number; size: number; type: string; addedAt: number;
  /** Levelling gain measured from the audio (dB). */
  gainDb?: number;
  /** A file in the linked music folder (path inside it, "/"-separated): its audio is read from there, never stored. */
  path?: string;
  /** The folder file's last-modified time when it was last read. */
  modified?: number;
}

/** The parts of a folder handle (File System Access API) the app uses. */
export interface FolderHandle {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<FolderHandle | FolderFileHandle>;
  getDirectoryHandle(name: string): Promise<FolderHandle>;
  getFileHandle(name: string): Promise<FolderFileHandle>;
  queryPermission?(d: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(d: { mode: 'read' }): Promise<PermissionState>;
}
export interface FolderFileHandle { kind: 'file'; name: string; getFile(): Promise<File> }
