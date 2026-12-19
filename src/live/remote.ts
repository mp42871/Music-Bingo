/**
 * Host remote: a phone that knows a game's secret sends button presses to the DJ screen,
 * and the DJ screen sends back what to show. The DJ screen stays in charge of everything.
 */
import type { Phase } from '../game/controller';

export type RemoteCmd =
  | { t: 'hello' } | { t: 'toggle' } | { t: 'next' } | { t: 'prev' } | { t: 'replay' }
  | { t: 'mute' } | { t: 'duck' } | { t: 'hint' } | { t: 'nextRound' }
  | { t: 'seek'; ms: -10000 | 10000 }
  | { t: 'volume'; delta: -5 | 5 }
  | { t: 'check'; id: string; card: number }
  | { t: 'record'; id: string; card: number; name?: string }
  | { t: 'dismiss'; claim: string };

export interface RemoteClaim { id: string; cardNumber: number; name: string; valid: boolean; atCall: number | null; missing: number | null }

/** What a remote shows: a small snapshot sent by the DJ screen. */
export interface RemoteState {
  title: string;
  round: number;
  pattern: string;
  callNumber: number;
  total: number;
  phase: Phase;
  song: { title: string; artist: string } | null;
  /** Titles are hidden on the DJ screen: cover them until the host taps. */
  hidden: boolean;
  /** Time left in the clip (or the break), when the snapshot was sent. */
  leftMs: number | null;
  /** Whether that time is counting down right now. */
  ticking: boolean;
  /** The time left is the break before the next song (not the clip). */
  inBreak: boolean;
  volume: number;
  muted: boolean;
  ducked: boolean;
  hints: { shown: number; max: number };
  claims: RemoteClaim[];
  winners: { cardNumber: number; name?: string }[];
  /** The next planned round's pattern, when one is planned. */
  next?: string;
}

export type RemoteReply =
  | { id: string; kind: 'check'; card: number; found: false }
  | { id: string; kind: 'check'; card: number; found: true; valid: boolean; atCall: number | null; song?: string; missing: number }
  | { id: string; kind: 'record'; card: number; ok: boolean; message: string };

export type RemoteMsg =
  | { k: 'cmd'; cmd: RemoteCmd }
  | { k: 'state'; state: RemoteState }
  | { k: 'reply'; reply: RemoteReply }
  | { k: 'ended'; why: 'finished' | 'replaced' };

export interface RemoteLink { send(m: RemoteMsg): void; close(): void }

const SIMPLE = new Set(['hello', 'toggle', 'next', 'prev', 'replay', 'mute', 'duck', 'hint', 'nextRound']);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;
const isCard = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 99999;

/** Only well-formed commands get through; anything else on the channel is ignored. */
export function parseCmd(x: unknown): RemoteCmd | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const t = o.t;
  if (typeof t !== 'string') return null;
  if (SIMPLE.has(t)) return { t } as RemoteCmd;
  if (t === 'seek') return o.ms === 10000 || o.ms === -10000 ? { t, ms: o.ms } : null;
  if (t === 'volume') return o.delta === 5 || o.delta === -5 ? { t, delta: o.delta } : null;
  if (t === 'check') return isId(o.id) && isCard(o.card) ? { t, id: o.id, card: o.card } : null;
  if (t === 'record') {
    if (!isId(o.id) || !isCard(o.card)) return null;
    if (o.name === undefined) return { t, id: o.id, card: o.card };
    if (typeof o.name !== 'string') return null;
    const name = o.name.trim().slice(0, 40);
    return name ? { t, id: o.id, card: o.card, name } : { t, id: o.id, card: o.card };
  }
  if (t === 'dismiss') return isId(o.claim) ? { t, claim: o.claim } : null;
  return null;
}

/** 128 random bits, base64url (22 characters). */
export function newRemoteKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function remoteLink(base: string, secret: string, p: string): string {
  return `${base}#/remote/${secret}?p=${p}`;
}

/** The DJ screen sends a heartbeat this often; remotes say hello this often. */
export const HEARTBEAT_MS = 4000;
export const HELLO_MS = 15_000;
/** A remote warns after this long without hearing from the DJ screen. */
export const STALE_MS = 10_000;
/** The DJ screen shows "Remote connected" for this long after a hello. */
export const CONNECTED_MS = 40_000;
