import { create } from 'zustand';
import { getSetting, setSetting } from '../db/repo';
import type { AwardId } from '../core/wrapped';

/** Optional game extras — every one starts off; the host turns on the ones they want in Settings. */
export interface Extras {
  /** Confetti and "BINGO! Card #… — name" on the players' screen when a winner is recorded. */
  celebrate: boolean;
  /** A short fanfare from the DJ screen when a winner is recorded. */
  fanfare: boolean;
  /** A prize for each round, shown on the players' screen and given to its winners. */
  prizes: boolean;
  /** The last few songs on the players' screen. */
  recentScreen: boolean;
  /** Live play: phones show hints, what the players' screen shows, and recently played songs. */
  phoneInfo: boolean;
  /** Live play: phones highlight squares for songs already played (players still tap to daub). */
  easyMode: boolean;
  /** At the end: save the songs played to the host's Spotify and offer them to guests with a QR. */
  takeHome: boolean;
  /** When a round has several winners: a random draw on the players' screen. */
  tieBreaker: boolean;
  /** Live play: time how fast phones daub each song; the quickest shows on the players' screen. */
  fastestEar: boolean;
  /** At the end: awards from what the phones did (Bingo Wrapped), on the players’ screen and phones. */
  wrapped: boolean;
  /** Bingo Wrapped awards the host switched off (all on to start). */
  wrappedOff: AwardId[];
}

export const NO_EXTRAS: Extras = {
  celebrate: false, fanfare: false, prizes: false, recentScreen: false, phoneInfo: false, easyMode: false, takeHome: false, tieBreaker: false, fastestEar: false, wrapped: false, wrappedOff: [],
};

export const useExtras = create<{ extras: Extras; set(p: Partial<Extras>): Promise<void> }>((set, get) => ({
  extras: NO_EXTRAS,
  async set(p) {
    const extras = { ...get().extras, ...p };
    set({ extras });
    await setSetting('extras', extras);
  },
}));

export async function loadExtras() { useExtras.setState({ extras: { ...NO_EXTRAS, ...(await getSetting<Partial<Extras>>('extras', {})) } }); }
