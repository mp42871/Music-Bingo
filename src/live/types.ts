import type { PhoneDef } from '../core/phone';
import type { RemoteLink, RemoteMsg } from './remote';
import type { RaceDaub } from '../core/ear';
import type { Award } from '../core/wrapped';

export interface LiveGame { code: string; title: string; def: PhoneDef; status: 'open' | 'closed'; extra?: LiveExtra }

/** What phones see besides their cards (Game extras; each part only when the host turned it on). */
export interface LiveExtra {
  hints?: string[];
  shown?: { title?: string; artist?: string };
  recent?: string[];
  /** Easy mode: songs played so far, as indexes into the game's song list. */
  called?: number[];
  /** Tonight's playlist link, at the end. */
  takeHome?: string;
  /** Fastest Ear is on (phones report daubs). `last`: the latest judged race, as [ms, rank] by card number. */
  ear?: { last?: { at: number; cards: Record<string, [ms: number, rank: number]> } };
  /** The round being played (always sent): its number, pattern name, and whether the cards started clear. */
  /** The round: its number and pattern, `fresh` in a clear-card round, and `cleared`, the latest round that cleared the cards. */
  round?: { n: number; name: string; fresh?: true; cleared?: number };
  /** Bingo Wrapped: the awards, at Game over. */
  wrapped?: Award[];
}
export interface LiveClaim {
  id: string; code: string; cardNumber: number; name: string; at: number;
  /** The squares the phone had marked when it claimed (cell indexes), or null when it didn't send them. */
  marks?: number[] | null;
}

/** Everything live play needs from a shared backend (Supabase in the app, in-memory in tests). */
export interface LiveBackend {
  // host
  publish(title: string, def: PhoneDef, reuseCode?: string): Promise<string>;
  close(code: string): Promise<void>;
  /** The host moved on to another game: phones still on `from` follow to `to`. */
  forward(from: string, to: string): Promise<void>;
  /** `players` gets the card numbers held on phones (one per phone card). */
  watch(code: string, on: { players(cards: number[]): void; claim(c: LiveClaim): void }): () => void;
  // players
  getGame(code: string): Promise<LiveGame | null>;
  /** Just whether the game is open and where it moved to — what phones check every few seconds (tiny). */
  gameStatus(code: string): Promise<{ status: LiveGame['status']; next?: string; extra?: LiveExtra } | null>;
  /** Host: update what phones see besides their cards (small; sent every few seconds at most). */
  setExtra(code: string, extra: LiveExtra): Promise<void>;
  takenNumbers(code: string): Promise<number[]>;
  /** Hold a card on this phone. One phone per card number; the same phone may rejoin. */
  join(code: string, cardNumber: number, name: string, device: string): Promise<void>;
  /** Give a card back so another phone can use it. */
  leave(code: string, cardNumber: number, device: string): Promise<void>;
  /** Only the phone holding the card can claim with it. */
  /** BINGO: `marks` are the squares the phone has marked (the host sees them against the right ones). */
  claim(code: string, cardNumber: number, name: string, device: string, marks?: number[]): Promise<void>;
  /** Fastest Ear, phones: a daub (on) or un-daub on a card this phone holds. Says nothing about whether it was right. */
  daub(code: string, cardNumber: number, cell: number, what: { song?: number; artist?: string }, on: boolean, device: string): Promise<void>;
  /** Fastest Ear, host: start, pause, resume or end the race for a song (its index in the phones' song list). */
  race(code: string, song: number, step: 'start' | 'pause' | 'resume' | 'end'): Promise<void>;
  /** Fastest Ear, host: the daubs that arrived during a race, oldest first. */
  raceDaubs(code: string, song: number): Promise<RaceDaub[]>;
  /** The name each phone gave, by card number (cards with no name left out). */
  playerNames(code: string): Promise<Record<number, string>>;
  /** Bingo Wrapped, host: every un-daub in this game (card and phone fingerprint), oldest first. */
  undaubs(code: string): Promise<{ card: number; device: string }[]>;
  /** Bingo Wrapped, host: the phone fingerprint holding each card (the same fingerprint daubs carry). */
  playerDevices(code: string): Promise<Record<number, string>>;
  /** Host remote: a relay between the DJ screen and the phones that know `secret` (never echoes to the sender). */
  remote(secret: string, onMsg: (m: RemoteMsg) => void, onStatus?: (ok: boolean) => void): RemoteLink;
}

const pad = (n: number) => `#${String(n).padStart(4, '0')}`;

/** What a player sees when the backend refuses (shared by every backend). */
export const LIVE_REFUSALS: Record<string, (n: number) => string> = {
  taken: (n) => `Card ${pad(n)} is already being played on another phone. Pick another number, or tap “Give me a random card”.`,
  closed: () => 'This game has ended.',
  not_printed: (n) => `Card ${pad(n)} isn’t in this game.`,
  not_joined: (n) => `Card ${pad(n)} isn’t on this phone any more — remove it and add it again.`,
  full: () => 'This game is full — play along on a paper card, or ask the host.',
  too_many_cards: () => 'That’s the most cards one phone can hold in this game.',
};

/** A random id for this phone, kept in the browser, so a player can come back to their cards. */
export function deviceId(): string {
  const key = 'mb.device';
  try {
    let id = localStorage.getItem(key);
    if (!id) { id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`; localStorage.setItem(key, id); }
    return id;
  } catch { return 'no-storage'; }
}

export const PHONE_MIN = 5000;
export const PHONE_MAX = 9999;

/** A random phone card number nobody in this game has yet. */
export function pickFreeNumber(taken: Iterable<number>, rand: () => number = Math.random): number {
  const used = new Set(taken);
  for (let i = 0; i < 200; i++) {
    const n = PHONE_MIN + Math.floor(rand() * (PHONE_MAX - PHONE_MIN + 1));
    if (!used.has(n)) return n;
  }
  for (let n = PHONE_MIN; n <= PHONE_MAX; n++) if (!used.has(n)) return n;
  throw new Error('All phone card numbers are taken.');
}

export const randomCode = (rand: () => number = Math.random) => String(1000 + Math.floor(rand() * 9000));
