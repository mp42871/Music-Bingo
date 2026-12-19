import type { Wrapped } from '../core/wrapped';

export interface AudienceMessage {
  type: 'state';
  title: string;
  /** Table vs Table: winners are tables (celebrations show the table's name). */
  tables?: true;
  callNumber: number;
  total: number;
  phase: string;
  gapRemainingMs: number;
  clipElapsedMs: number;
  clipMs: number;
  pattern: string;
  round: number;
  /** This round started with clear cards (paper players take a fresh card). */
  fresh?: boolean;
  revealed: { title: string; artist: string; art?: string } | null;
  phoneUrl?: string;
  showQr: boolean;
  /** Live play: how phones join. */
  live?: { code: string; joinUrl: string; site: string };
  winners: number;
  /** Shown while the song plays, per the host's "players' screen shows" choice. */
  shown?: { title?: string; artist?: string };
  /** Game extras: a winner to celebrate (a new `at` starts the confetti). */
  celebrate?: { card: number; name?: string; prize?: string; at: number };
  /** Game extras: this round's prize. */
  prize?: string;
  /** Game extras: songs played just before this one, newest first. */
  recent?: string[];
  /** Game extras: a tie-breaker draw (a new `at` starts it). */
  tieBreak?: { cards: number[]; winner: number; at: number };
  /** Game extras: tonight's playlist link, offered at Game over. */
  takeHome?: string;
  /** The host ended the game. */
  ended?: boolean;
  /** Winners recorded across all rounds (for the game-over screen). */
  totalWinners?: number;
  /** Hints given so far for this song. */
  hints?: string[];
  /** Game extras: the latest Fastest Ear winner (a new `at` shows the banner). */
  ear?: { name: string; ms: number; at: number };
  /** Bingo Wrapped: the awards, shown as slides when the game ends (timed from `at`). */
  wrapped?: Wrapped;
}

const NAME = 'music-bingo-audience';

export function openChannel(): BroadcastChannel | null {
  try { return new BroadcastChannel(NAME); } catch { return null; }
}
