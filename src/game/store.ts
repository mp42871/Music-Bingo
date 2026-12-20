import { create } from 'zustand';
import { useExtras } from '../app/extrasStore';
import { savedThemeId } from '../app/themes';
import { useSpotify } from '../app/spotifyStore';
import { cleanTitle } from '../core/io';
import { hintCount, songHints } from '../core/hints';
import { masksFor, patternName } from '../core/patterns';
import { phoneUrl } from '../core/phone';
import { setPhoneDef } from './phoneLink';
import { useEar } from './earState';
import type { EarRecord } from '../core/ear';
import { computeAwards, type Wrapped } from '../core/wrapped';
import { createSpotifyPort } from './spotifyPort';
import { DEFAULT_STYLE } from '../core/style';
import type { Card, CardSet, CardSize, ClipSettings, Game, PlannedRound, Round, Song } from '../core/types';
import { liveCalls, nextPlanned, planned, segmentStart, withPlanned } from '../core/rounds';
import { mulberry32, randomSeed, shuffle } from '../core/rng';
import { planOrder } from '../core/plan';
import { parseCardRange } from '../core/cardEdit';
import { getCardSet, getGame, getSetting, saveGame, setSetting } from '../db/repo';
import { mergeWinners, withoutWinner, withWinner } from '../core/winners';
import { fileLinksFor, liveSongsFor } from './liveSongs';
import { withLatestFiles } from '../core/offline';
import { getAccessToken } from '../spotify/auth';
import { liveBackend, encodeProject, hostProject, siteProject } from '../live/config';
import type { LiveClaim, LiveExtra, LiveTable } from '../live/types';
import { gameCardSet } from '../core/tables';
import { liveDef } from './phoneLink';
import { checkClaim, findCard, missingCount } from '../core/claim';
import { loadPlayer } from '../spotify/sdk';
import { openChannel, type AudienceMessage } from './broadcast';
import { createHybridPort } from './hybridPort';
import { createFilePlayer } from '../audio/filePlayer';
import { createYouTubePlayer, type YouTubePlayer } from '../youtube/player';
import { getAudioBlob, getAudioGain } from '../db/audio';
import { reportNetworkFailure, useNet } from '../app/online';
import type { Source } from '../core/offline';
import { GameController, type ControllerState, type PlaybackPort } from './controller';

export type PortFactory = () => Promise<{ port: PlaybackPort; deviceName: string }>;

/** Playback goes through the Spotify Web API to the selected device (the in-browser SDK player or any Connect device). */
let currentDeviceId: string | null = null;
let sdkPlayer: Spotify.Player | null = null;
let sdkDeviceId: string | null = null;

export async function connectBrowserPlayer(onError: (m: string) => void): Promise<string> {
  if (sdkPlayer && sdkDeviceId) { currentDeviceId = sdkDeviceId; return sdkDeviceId; }
  const { clientId } = useSpotify.getState();
  const { deviceId, player } = await loadPlayer(() => getAccessToken(clientId), 'Music Bingo DJ', onError);
  sdkPlayer = player;
  sdkDeviceId = deviceId;
  currentDeviceId = deviceId;
  // Make the browser the active Spotify device now, so the first song doesn't start on a cold device.
  await useSpotify.getState().api.transfer(deviceId).catch(() => {});
  return deviceId;
}

export function setDevice(id: string) { currentDeviceId = id; }
export function getDevice() { return currentDeviceId; }
export function browserDeviceId() { return sdkDeviceId; }

export const spotifyPort = (): PlaybackPort => createSpotifyPort({
  api: () => useSpotify.getState().api,
  device: () => currentDeviceId,
  browserPlayer: () => (sdkPlayer && currentDeviceId && currentDeviceId === sdkDeviceId ? sdkPlayer : null),
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
});

let filePlayer: ReturnType<typeof createFilePlayer> | null = null;

/** Default port: per song, Spotify / music file / manual depending on the game's music source and the connection. */
let youtubePlayer: YouTubePlayer | null = null;
export const hybridPort = (): PlaybackPort => createHybridPort({
  spotify: spotifyPort(),
  file: (filePlayer ??= createFilePlayer()),
  youtube: (youtubePlayer ??= createYouTubePlayer()),
  getSong: (uri) => [...useGame.getState().songs.values()].find((s) => s.uri === uri),
  getBlob: getAudioBlob,
  getFileGain: getAudioGain,
  policy: () => useGame.getState().game?.settings.source ?? 'auto',
  clipMs: () => (useGame.getState().game?.settings.clipSec ?? 30) * 1000,
  online: () => useNet.getState().online,
  spotifyReady: () => useSpotify.getState().connected && !!getDevice(),
  onSource: (source) => useGame.setState({ source }),
  onNotice: (m) => useGame.setState((s) => ({ errors: [...s.errors.slice(-3), m] })),
  onNetworkFailure: reportNetworkFailure,
});

export interface LiveClaimView extends LiveClaim { valid: boolean; atCall: number | null; missing: number | null }
export interface LiveState {
  code: string | null; players: number; /** card numbers held on phones (in Table vs Table: every table's number) */ phoneCards: number[];
  claims: LiveClaimView[]; error: string | null; joinUrl: string | null; site: string; typed: boolean;
  /** Table vs Table: the game's tables and who's at them. */
  tables: LiveTable[];
}
const NO_LIVE: LiveState = { code: null, players: 0, phoneCards: [], claims: [], error: null, joinUrl: null, site: '', typed: false, tables: [] };
let unwatch: (() => void) | null = null;

interface GameStore {
  game: Game | null;
  cardSet: CardSet | null;
  songs: Map<string, Song>;
  ctrl: GameController | null;
  cs: ControllerState | null;
  revealed: boolean;
  /** Hints the host gave for the current song (resets each song). */
  hintLevel: number;
  hintSong: string | null;
  giveHint(): void;
  showQr: boolean;
  errors: string[];
  source: Source | null;
  live: LiveState;
  goLive(): Promise<void>;
  stopLive(): Promise<void>;
  dismissClaim(id: string): void;
  makePort: () => PlaybackPort;
  load(id: string): Promise<boolean>;
  unload(): void;
  dismissError(i: number): void;
  setReveal(v: boolean): void;
  setShowQr(v: boolean): void;
  updateSettings(p: Partial<ClipSettings>): void;
  endRound(winners: { cardNumber: number; name?: string; prize?: string }[]): Promise<void>;
  /** Start the next round. With `clear`, the cards start clear: every song comes back in a fresh shuffle. */
  startRound(patternId: string, customMask?: number[], clear?: boolean): Promise<void>;
  /** End this round and start the planned next one (false when nothing is planned). */
  startNextRound(): Promise<boolean>;
  /** Change the rounds still to come (rounds already played stay as played). */
  setRoundPlan(future: PlannedRound[]): Promise<void>;
  recordWinner(w: { cardNumber: number; name?: string; prize?: string; atCall: number }): Promise<void>;
  /** Take a winner off the current round (a wrong tap). */
  removeWinner(cardNumber: number): Promise<void>;
  /** Game extras: the winner being celebrated on the players' screen right now. */
  celebration: { card: number; name?: string; prize?: string; at: number } | null;
  /** Game extras: set this round's prize. */
  setPrize(prize: string): Promise<void>;
  /** Game extras: draw one of this round's winners at random. */
  tieBreak(): Promise<number | null>;
  finish(): Promise<void>;
  /** Fastest Ear: keep a raced song's results with the game. */
  addEar(rec: EarRecord): Promise<void>;
  /** Music files were linked (e.g. by Get ready for offline): pick the new links up without reloading. */
  reloadFileLinks(): Promise<void>;
  /** Host remote: the secret phones use to control this game (undefined switches remotes off). */
  setRemoteKey(key: string | undefined): Promise<void>;
  markOrderSaved(): Promise<void>;
  persist(): Promise<void>;
  /** The first-bingo plan for the current round, worked out from the cards in play. */
  plan: PlanState | null;
  setPlan(p: { inPlay?: string; firstBingoAt?: number }): Promise<void>;
  replan(): void;
}

export interface PlanState {
  /** Call number the host aimed for. */
  target: number;
  /** Call number of the first bingo with the current order (0 = a card already has it; null = never). */
  firstAt: number | null;
}

/** Printed cards handed out (all of them when not set) plus every card held on a phone. */
export function inPlayCards(set: CardSet, game: Game, phoneCards: number[]): Card[] {
  const only = game.inPlay?.trim() ? new Set(parseCardRange(game.inPlay)) : null;
  const printed = set.cards.filter((c) => !only || only.has(c.number));
  const have = new Set(printed.map((c) => c.number));
  const phones = phoneCards.filter((n) => !have.has(n)).map((n) => findCard(set, n)?.card).filter((c): c is Card => !!c);
  return [...printed, ...phones];
}

let channel: BroadcastChannel | null = null;

/**
 * Save the console's game without losing winners recorded meanwhile on the Check page in another tab:
 * those are merged in (and shown here) before writing.
 */
async function saveSafe(g: Game): Promise<void> {
  const cur = await getGame(g.id);
  const merged = cur ? mergeWinners(g, cur) : g;
  if (merged !== g && useGame.getState().game?.id === g.id) {
    useGame.setState((s) => ({ game: s.game ? mergeWinners(s.game, merged) : s.game }));
    broadcast();
  }
  await saveGame(merged);
}

/** Another tab (the Check page) changed this game: pick up its winners now. */
const DB_CHANNEL = 'music-bingo-games';
let dbChannel: BroadcastChannel | null = null;
export function announceGameChange(id: string) {
  try { const ch = new BroadcastChannel(DB_CHANNEL); ch.postMessage({ type: 'game-changed', id }); ch.close(); } catch { /* old browser */ }
}

export function currentRound(g: Game) {
  return g.rounds.length ? g.rounds[g.rounds.length - 1] : null;
}

export function songLabel(s: Song | undefined) {
  return s ? (s.displayTitle ?? cleanTitle(s.title)) : '';
}

export const useGame = create<GameStore>((set, get) => ({
  game: null, cardSet: null, songs: new Map(), ctrl: null, cs: null, revealed: false, hintLevel: 0, hintSong: null, showQr: false, errors: [], source: null, live: NO_LIVE,
  makePort: hybridPort,
  plan: null,
  celebration: null,
  async setPrize(prize) {
    const g = get().game;
    if (!g || !g.rounds.length) return;
    const p = prize.trim().slice(0, 80);
    const next = { ...g, rounds: g.rounds.map((r, i) => (i === g.rounds.length - 1 ? { ...r, ...(p ? { prize: p } : { prize: undefined }) } : r)) };
    set({ game: next });
    broadcast();
    await saveSafe(next);
  },
  async tieBreak() {
    const g = get().game;
    const round = g ? currentRound(g) : null;
    if (!g || !round || round.winners.length < 2) return null;
    const cards = round.winners.map((w) => w.cardNumber);
    const winner = cards[Math.floor(Math.random() * cards.length)];
    const next = { ...g, rounds: g.rounds.map((r, i) => (i === g.rounds.length - 1 ? { ...r, tieBreak: { cards, winner, at: Date.now() } } : r)) };
    set({ game: next });
    broadcast();
    await saveSafe(next);
    return winner;
  },
  async setPlan(p) {
    const g = get().game;
    if (!g) return;
    const next: Game = { ...g, ...p };
    if (!next.inPlay?.trim()) delete next.inPlay;
    if (!next.firstBingoAt || next.firstBingoAt < 1) delete next.firstBingoAt;
    set({ game: next });
    await saveSafe(next);
    get().replan();
  },
  replan() {
    const { game, cardSet, ctrl, songs, live } = get();
    if (!game || !cardSet || !ctrl || !game.firstBingoAt || game.status === 'finished') { set({ plan: null }); return; }
    const round = currentRound(game);
    const target = (round?.startCall ?? 0) - segmentStart(game) + game.firstBingoAt;
    const cards = inPlayCards(cardSet, game, live.phoneCards);
    const masks = roundMasks(game, cardSet.layout.size);
    const called = liveCalls(game).map((c) => c.songId);
    const upcoming = ctrl.upcoming();
    if (round?.winners.length) { set({ plan: { target, firstAt: 0 } }); return; }
    const r = planOrder({ cards, masks, songsById: songs, called, upcoming, target });
    if (r.order.some((id, i) => id !== upcoming[i])) ctrl.reorder(r.order);
    set({ plan: { target, firstAt: r.firstAt } });
  },

  async load(id) {
    get().ctrl?.detach();
    resetLiveExtra(); // a newly opened game sends phones fresh extras
    set({ hintLevel: 0, hintSong: null, celebration: null }); // …and starts with no hints or celebration from the last one
    set({ source: null });
    const stored = await getGame(id);
    if (!stored) return false;
    const printed = (await getCardSet(stored.cardSetId)) ?? null;
    // A Table vs Table game plays on its table boards (same songs, 6×6 or 7×7, no printed cards).
    const cardSet = printed ? gameCardSet(printed, stored) : null;
    // Pick up music files linked in the playlist(s) since the cards were made.
    const live = cardSet ? await fileLinksFor(cardSet) : await liveSongsFor({ poolId: stored.pool.id });
    const game = { ...stored, pool: { ...stored.pool, songs: withLatestFiles(stored.pool.songs, live) } };
    const songs = new Map(game.pool.songs.map((s) => [s.id, s]));
    set({ songs });
    const ctrl = makeController(game, songs);
    if (!dbChannel) {
      try {
        dbChannel = new BroadcastChannel(DB_CHANNEL);
        dbChannel.onmessage = async (e) => {
          const g = useGame.getState().game;
          if (e.data?.type !== 'game-changed' || !g || e.data.id !== g.id) return;
          const cur = await getGame(g.id);
          if (!cur) return;
          const merged = mergeWinners(useGame.getState().game!, cur);
          if (merged !== useGame.getState().game) { useGame.setState({ game: merged }); broadcast(); useGame.getState().replan(); }
        };
      } catch { /* old browser */ }
    }
    if (!channel) {
      channel = openChannel();
      // A players' screen opened later asks for the current state.
      if (channel) channel.onmessage = (e) => { if (e.data?.type === 'hello') broadcast(); };
    }
    unwatch?.(); unwatch = null;
    // Show how to join from the start, so players can connect before the first song.
    set({ game, cardSet, songs, ctrl, cs: ctrl.state, errors: [], revealed: false, source: null, live: NO_LIVE, showQr: true, plan: null });
    get().replan();
    broadcast();
    if (game.status !== 'finished') void get().goLive();
    return true;
  },
  unload() {
    unwatch?.(); unwatch = null;
    get().ctrl?.detach();
    set({ game: null, cardSet: null, ctrl: null, cs: null, source: null, live: NO_LIVE });
  },
  dismissError(i) { set((s) => ({ errors: s.errors.filter((_, j) => j !== i) })); },
  setReveal(v) { set({ revealed: v }); broadcast(); },
  giveHint() { set((s) => ({ hintLevel: s.hintLevel + 1 })); broadcast(); },
  setShowQr(v) { set({ showQr: v }); broadcast(); },
  updateSettings(p) {
    const { ctrl, game } = get();
    ctrl?.updateSettings(p);
    if (game) { const next = { ...game, settings: { ...game.settings, ...p } }; set({ game: next }); void saveSafe(next); }
  },
  async recordWinner(w) {
    const g = get().game;
    if (!g || !g.rounds.length) return;
    const ex = useExtras.getState().extras;
    const roundPrize = ex.prizes ? currentRound(g)?.prize : undefined;
    const won = roundPrize && !w.prize ? { ...w, prize: roundPrize } : w;
    const next = withWinner(g, won);
    const isNew = !currentRound(g)?.winners.some((x) => x.cardNumber === w.cardNumber);
    if (isNew && ex.celebrate) set({ celebration: { card: won.cardNumber, ...(won.name ? { name: won.name } : {}), ...(won.prize ? { prize: won.prize } : {}), at: Date.now() } });
    if (isNew && ex.fanfare) playFanfare();
    set({ game: next });
    broadcast();
    get().replan();
    await saveSafe(next);
  },
  async removeWinner(cardNumber) {
    const g = get().game;
    if (!g || !g.rounds.length) return;
    const next = withoutWinner(g, cardNumber);
    set({ game: next });
    broadcast();
    get().replan();
    await saveSafe(next);
  },
  async endRound() {
    const g = get().game;
    if (!g) return;
    const rounds = g.rounds.map((r, i) => (i === g.rounds.length - 1 ? { ...r, endCall: g.calls.length } : r));
    const next = { ...g, rounds };
    set({ game: next });
    await saveSafe(next);
    broadcast();
  },
  async startRound(patternId, customMask, clear) {
    const g = get().game;
    if (!g) return;
    const round: Round = { patternId, customMask, winners: [], startCall: g.calls.length, ...(clear ? { clear: true } : {}) };
    let next: Game = { ...g, rounds: [...g.rounds, round], roundPlan: withPlanned(g.roundPlan, g.rounds, g.rounds.length, planned(round)) };
    if (clear && g.tables && get().live.code) {
      // Table vs Table: every table's board is cleared on the live-play server too.
      const code = get().live.code!;
      void liveBackend().then((b) => b?.clearTables(code)).catch((e) => set((st) => ({ errors: [...st.errors.slice(-3), e instanceof Error ? e.message : String(e)] })));
    }
    if (clear) {
      // Clear cards: every song in the game comes back (songs the host took out stay out), in a fresh shuffle.
      const old = get().ctrl;
      const songsIn = [...new Set(old?.fullOrder() ?? g.callOrder)];
      next = { ...next, callOrder: shuffle(songsIn, mulberry32(randomSeed())), resumeAt: undefined };
      const volume = old?.state.volume, muted = old?.state.muted;
      old?.detach(); // pauses the music: the host presses Play to start the round
      const ctrl = makeController(next, get().songs);
      if (volume !== undefined) ctrl.setVolume(volume);
      if (muted) ctrl.toggleMute();
      set({ ctrl, cs: ctrl.state, hintLevel: 0, hintSong: null, revealed: false });
    }
    set({ game: next });
    await saveSafe(next);
    get().replan();
    broadcast();
  },
  async startNextRound() {
    const g = get().game;
    const p = g ? nextPlanned(g) : null;
    // A double tap (on the DJ screen or a remote) starts the round once.
    if (!p || startingNext) return false;
    startingNext = true;
    try {
      await get().endRound([]);
      await get().startRound(p.patternId, p.customMask, p.clear);
    } finally { startingNext = false; }
    return true;
  },
  async setRoundPlan(future) {
    const g = get().game;
    if (!g) return;
    const next = { ...g, roundPlan: [...g.rounds.map(planned), ...future] };
    set({ game: next });
    await saveSafe(next);
    broadcast();
  },
  async addEar(rec) {
    const g = get().game;
    if (!g) return;
    const next = { ...g, ears: [...(g.ears ?? []), rec] };
    set({ game: next });
    await saveSafe(next);
  },
  async finish() {
    const first = get().game;
    if (!first) return;
    // Bingo Wrapped: work out the awards while live play is still open (a quick read; the game ends right after).
    const wrapped = await wrappedAwards(first);
    const g = get().game;
    if (!g || g.id !== first.id) return;
    const rounds = g.rounds.map((r, i) => (i === g.rounds.length - 1 && r.endCall === undefined ? { ...r, endCall: g.calls.length } : r));
    const next = { ...g, rounds, status: 'finished' as const, callOrder: get().ctrl?.fullOrder() ?? g.callOrder, ...(wrapped ? { wrapped } : {}) };
    set({ game: next });
    await saveSafe(next);
    // Game extras: tonight's playlist, saved to the host's Spotify and offered to guests.
    if (useExtras.getState().extras.takeHome) {
      const url = await saveTakeHome(next).catch((e) => { set((s) => ({ errors: [...s.errors.slice(-3), `Couldn’t save tonight’s playlist: ${e instanceof Error ? e.message : String(e)}`] })); return null; });
      if (url && get().game?.id === next.id) {
        const done = { ...get().game!, takeHomeUrl: url };
        set({ game: done });
        broadcast();
        await saveSafe(done);
      }
    }
    // Phones see the awards and tonight's playlist on their Game over screen.
    const code = get().live.code;
    const ended = get().game;
    if (code && ended?.id === first.id && (ended.wrapped || ended.takeHomeUrl)) await (await liveBackend())?.setExtra(code, liveExtra()).catch(() => {});
    await get().stopLive();
  },
  async goLive() {
    const { game, cardSet } = get();
    if (!game || !cardSet) return;
    const backend = await liveBackend();
    if (!backend) return;
    set((st) => ({ live: { ...st.live, error: null } }));
    try {
      const def = game.tables ? { ...liveDef(cardSet), tables: true as const } : liveDef(cardSet);
      const code = await backend.publish(game.name, def, game.liveCode);
      if (get().game?.id !== game.id) return;
      if (game.liveCode !== code) { const next = { ...get().game!, liveCode: code }; set({ game: next }); await saveSafe(next); }
      // Players still on the previous game's page follow to this one — no new QR code needed.
      const last = await getSetting('liveLastCode', '');
      if (last && last !== code) await backend.forward(last, code).catch(() => {});
      await setSetting('liveLastCode', code);
      const proj = await hostProject();
      const url = proj?.url ?? '', key = proj?.key ?? '';
      const base = window.location.href.split('#')[0].split('?')[0];
      const joinUrl = `${base}#/join/${code}${url && key ? `?p=${encodeProject(url, key)}` : ''}`;
      const site = `${window.location.host}${window.location.pathname}`.replace(/\/$/, '');
      const sp = await siteProject();
      set({ live: { ...NO_LIVE, code, joinUrl, site, typed: !!sp && sp.url === url } });
      unwatch?.();
      unwatch = backend.watch(code, {
        players: (cards) => {
          if (game.tables) return; // phones play at tables in this game
          const phoneCards = [...new Set(cards)].sort((a, b) => a - b);
          const changed = phoneCards.join() !== get().live.phoneCards.join();
          set((st) => ({ live: { ...st.live, players: cards.length, phoneCards } }));
          if (changed && get().game?.firstBingoAt) get().replan();
        },
        claim: (c) => {
          const st = get();
          if (!st.game || !st.cardSet) return;
          const r = checkClaim(st.cardSet, st.game, c.cardNumber);
          const view: LiveClaimView = {
            ...c, valid: !!r?.result.valid, atCall: r?.result.firstValidAtCall ?? null,
            missing: r ? missingCount(r.result.marked, r.masks) : null,
          };
          // One claim per card: a newer BINGO from the same card replaces the older one, so Check card shows its latest marks.
          if (st.live.claims.some((x) => x.cardNumber === c.cardNumber && x.id !== c.id && x.at > c.at)) return;
          set((s2) => ({ live: { ...s2.live, claims: [...s2.live.claims.filter((x) => x.id !== c.id && x.cardNumber !== c.cardNumber), view] } }));
          // Bingo Wrapped: each claim that came back NOT YET counts once for Trigger-Happy.
          const g = get().game;
          if (r && !r.result.valid && useExtras.getState().extras.wrapped && g && !g.notYet?.some((x) => x.id === c.id)) {
            const next = { ...g, notYet: [...(g.notYet ?? []), { id: c.id, card: c.cardNumber }] };
            set({ game: next });
            void saveSafe(next);
          }
          broadcast();
        },
        ...(game.tables ? {
          tables: (tables: LiveTable[]) => {
            // Every table counts as a card in play (an empty table can be joined again).
            const phoneCards = tables.map((t) => t.number).sort((a, b) => a - b);
            const changed = phoneCards.join() !== get().live.phoneCards.join();
            set((st) => ({ live: { ...st.live, tables, phoneCards, players: tables.reduce((n, t) => n + t.seats, 0) } }));
            if (changed && get().game?.firstBingoAt) get().replan();
          },
        } : {}),
      });
      broadcast();
    } catch (e) {
      set((st) => ({ live: { ...st.live, error: e instanceof Error ? e.message : String(e) } }));
    }
  },
  async stopLive() {
    const code = get().live.code ?? get().game?.liveCode;
    unwatch?.(); unwatch = null;
    set({ live: NO_LIVE });
    broadcast();
    if (!code) return;
    const backend = await liveBackend();
    await backend?.close(code).catch(() => {});
  },
  dismissClaim(id) { set((st) => ({ live: { ...st.live, claims: st.live.claims.filter((c) => c.id !== id) } })); },
  async reloadFileLinks() {
    const { game, songs } = get();
    if (!game) return;
    const cardSet = await getCardSet(game.cardSetId);
    const live = cardSet ? await fileLinksFor(cardSet) : await liveSongsFor({ poolId: game.pool.id });
    const latest = withLatestFiles(game.pool.songs, live);
    // Update in place too: the controller shares this map.
    for (const s of latest) songs.set(s.id, s);
    const cur = get().game;
    if (cur?.id !== game.id) return;
    set({ game: { ...cur, pool: { ...cur.pool, songs: latest } }, songs: new Map(songs) });
  },
  async setRemoteKey(key) {
    const g = get().game;
    if (!g) return;
    const next = { ...g, remoteKey: key };
    if (!key) delete next.remoteKey;
    set({ game: next });
    await saveSafe(next);
  },
  async markOrderSaved() {
    const g = get().game;
    if (!g) return;
    const next = { ...g, orderSavedAt: Date.now() };
    set({ game: next });
    await saveSafe(next);
  },
  async persist() {
    const { game, ctrl } = get();
    if (!game || !ctrl) return;
    const next = { ...game, callOrder: ctrl.fullOrder(), resumeAt: ctrl.resumePoint() ?? undefined };
    set({ game: next });
    await saveSafe(next);
  },
}));

/** The music controller for a game: plays its song list, skipping songs that already count (since the latest clear-card round). */
/** Start next round is under way (so a second tap does nothing). */
let startingNext = false;

function makeController(game: Game, songs: Map<string, Song>): GameController {
  const get = useGame.getState, set = useGame.setState;
  return new GameController(get().makePort(), [...game.callOrder], songs, game.settings, {
    onState: (cs) => {
      if ((cs.currentId ?? null) !== get().hintSong) set({ hintSong: cs.currentId ?? null, hintLevel: 0 });
      set({ cs }); broadcast();
    },
    onCall: (c) => {
      const g = get().game;
      if (!g) return;
      const next = { ...g, status: 'live' as const, calls: [...g.calls, c], callOrder: get().ctrl?.fullOrder() ?? g.callOrder, resumeAt: undefined };
      set({ game: next, revealed: false });
      void saveSafe(next);
    },
    onError: (m) => set((s) => ({ errors: [...s.errors.slice(-3), m] })),
    onOrder: (order) => {
      const g = get().game;
      if (!g) return;
      const next = { ...g, callOrder: order };
      set({ game: next });
      void saveSafe(next);
    },
  }, Date.now, Math.random, liveCalls(game).map((c) => c.songId), game.status === 'finished' ? undefined : game.resumeAt);
}

export function roundMasks(g: Game, size: CardSize) {
  const r = currentRound(g);
  return r ? masksFor(r.patternId, size, r.customMask) : masksFor('line', size);
}

function broadcast() {
  const { game, cs, songs, revealed, showQr, cardSet, hintLevel } = useGame.getState();
  if (!channel || !game || !cs) return;
  const online = useNet.getState().online;
  const r = currentRound(game);
  const cur = cs.currentId ? songs.get(cs.currentId) : undefined;
  const style = { ...DEFAULT_STYLE, ...cardSet?.style };
  const msg: AudienceMessage = {
    type: 'state', title: game.tables ? 'Table vs Table' : style.title || game.name, ...(game.tables ? { tables: true } : {}),
    // At Game over: every song in the game, not only those since the last clear-card round.
    callNumber: game.status === 'finished' ? game.calls.length : liveCalls(game).length + (cs.phase === 'manual' && cs.currentId && !liveCalls(game).some((c) => c.songId === cs.currentId) ? 1 : 0),
    total: game.callOrder.length,
    phase: cs.phase, gapRemainingMs: cs.gapRemainingMs, clipElapsedMs: cs.clipElapsedMs, clipMs: game.settings.clipSec * 1000,
    pattern: r ? patternName(r.patternId) : '', round: game.rounds.length, ...(r?.clear ? { fresh: true } : {}),
    revealed: revealed && cur ? { title: songLabel(cur), artist: cur.artist, art: cur.artUrl } : null,
    ...songExtras(game, cs, cur, hintLevel),
    // Offline play is paper cards only: no phone QR or join details while this computer is offline.
    // Table vs Table has no phone cards on their own: phones join tables through live play.
    phoneUrl: showQr && online && cardSet && !game.tables ? cachedPhoneUrl(cardSet) : undefined,
    showQr: showQr && online, winners: r?.winners.length ?? 0,
    ended: game.status === 'finished', ...(game.status === 'finished' && game.wrapped ? { wrapped: game.wrapped } : {}), totalWinners: game.rounds.reduce((n, x) => n + x.winners.length, 0),
    ...extrasForScreen(game, cs, songs),
    live: online && useGame.getState().live.code ? { code: useGame.getState().live.code!, joinUrl: useGame.getState().live.joinUrl!, site: useGame.getState().live.typed ? useGame.getState().live.site : '' } : undefined,
  };
  try { channel.postMessage(msg); } catch { /* window closed */ }
  pushLiveExtra();
}

export function rebroadcast() { broadcast(); }

let wrappedWaitMs = 5000;
/** Tests wait less for live play that doesn't answer. */
export function setWrappedWaitMs(ms: number) { wrappedWaitMs = ms; }

/** A live-play read for Bingo Wrapped: if it fails or takes too long, carry on without it. */
function quick<T>(p: Promise<T> | undefined, fallback: T): Promise<T> {
  if (!p) return Promise.resolve(fallback);
  return Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), wrappedWaitMs))]);
}

/** Bingo Wrapped: the awards for a game ending now — only when it's on and the game is being played on phones. */
async function wrappedAwards(g: Game): Promise<Wrapped | null> {
  const ex = useExtras.getState().extras;
  const { code, phoneCards, tables } = useGame.getState().live;
  if (!ex.wrapped || !code) return null;
  const backend = await liveBackend();
  const [undaubs, devices, names] = await Promise.all([
    quick(backend?.undaubs(code), [] as { card: number; device: string }[]),
    quick(backend?.playerDevices(code), {} as Record<number, string>),
    quick(backend?.playerNames(code), {} as Record<number, string>),
  ]);
  // Table vs Table: each table is one player, whoever at it tapped.
  const tableDevices = g.tables ? Object.fromEntries(tables.map((t) => [t.number, `table:${t.number}`])) : null;
  const awards = computeAwards({
    ears: g.ears ?? [], undaubs, notYet: (g.notYet ?? []).map((x) => x.card), devices: tableDevices ?? devices, names, phoneCards: phoneCards.length, off: ex.wrappedOff,
  });
  return awards.length ? { awards, at: Date.now() } : null;
}

/** Game extras for phones in live play (each only when the host turned it on). */
export function liveExtra(): LiveExtra {
  const { game, cs, songs, cardSet, hintLevel } = useGame.getState();
  const ex = useExtras.getState().extras;
  if (!game || !cs || !cardSet) return {};
  const r = currentRound(game);
  // Phones always know the round: its number, pattern, and whether the cards started clear.
  // Phones that missed a clear-card round (put away, or offline) still clear when they see a later one.
  const cleared = game.rounds.findLastIndex((x) => x.clear) + 1;
  const pattern = r?.patternId ?? 'line';
  const out: LiveExtra = { round: {
    n: game.rounds.length || 1, name: patternName(pattern), pattern, ...(pattern === 'custom' && r?.customMask ? { custom: r.customMask } : {}),
    ...(r?.clear ? { fresh: true as const } : {}), ...(cleared ? { cleared } : {}),
  } };
  if (ex.phoneInfo) {
    const cur = cs.currentId ? songs.get(cs.currentId) : undefined;
    const se = songExtras(game, cs, cur, hintLevel);
    if (se.hints?.length) out.hints = se.hints;
    if (se.shown) out.shown = se.shown;
    const recent = recentTitles(game, cs, songs);
    if (recent.length) out.recent = recent;
  }
  if (ex.easyMode) {
    // Same order as the phones' song list (the card set's songs still in play).
    const index = new Map((cardSet.songs ?? []).filter((s) => !s.excluded).map((s, i) => [s.id, i]));
    // Fastest Ear: the song racing now would give itself away, so it lights up once its race ends.
    const racing = useEar.getState().open?.songId;
    out.called = liveCalls(game).filter((c) => c.songId !== racing).map((c) => index.get(c.songId)).filter((i): i is number => i !== undefined);
  }
  if (ex.fastestEar) {
    const last = useEar.getState().last;
    out.ear = last ? { last: { at: last.at, cards: Object.fromEntries(last.results.map((r, i) => [String(r.card), [r.ms, i + 1] as [number, number]])) } } : {};
  } else if (ex.wrapped) {
    out.ear = {}; // Bingo Wrapped: phones report their taps, but show no times
  }
  if (game.takeHomeUrl) out.takeHome = game.takeHomeUrl;
  if (game.wrapped?.awards.length) out.wrapped = game.wrapped.awards;
  return out;
}

/** Send phones the latest extras when they change — at most every 2 seconds. */
let extraSent = '';
let extraTimer: ReturnType<typeof setTimeout> | null = null;
function resetLiveExtra() { extraSent = ''; if (extraTimer) clearTimeout(extraTimer); extraTimer = null; }
function pushLiveExtra() {
  const code = useGame.getState().live.code;
  if (!code) return;
  const extra = liveExtra();
  const json = JSON.stringify(extra);
  if (json === extraSent || extraTimer) return;
  extraTimer = setTimeout(async () => {
    extraTimer = null;
    const now = liveExtra(), nowJson = JSON.stringify(now);
    const c = useGame.getState().live.code;
    if (!c || nowJson === extraSent) return;
    extraSent = nowJson;
    await (await liveBackend())?.setExtra(c, now).catch(() => { extraSent = ''; });
  }, 2000);
}

/** Game extras shown on the players' screen (each only when the host turned it on). */
function extrasForScreen(game: Game, cs: ControllerState, songs: Map<string, Song>): Partial<AudienceMessage> {
  const ex = useExtras.getState().extras;
  const r = currentRound(game);
  const out: Partial<AudienceMessage> = {};
  const c = useGame.getState().celebration;
  if (ex.celebrate && c) out.celebrate = c;
  if (ex.prizes && r?.prize) out.prize = r.prize;
  if (ex.tieBreaker && r?.tieBreak) out.tieBreak = r.tieBreak;
  if (ex.recentScreen) out.recent = recentTitles(game, cs, songs);
  const ear = useEar.getState().last;
  if (ex.fastestEar && ear?.results.length) out.ear = { name: ear.results[0].name, ms: ear.results[0].ms, at: ear.at };
  if (game.takeHomeUrl) out.takeHome = game.takeHomeUrl;
  return out;
}

/** The last few songs played before the one on now, newest first. */
export function recentTitles(game: Game, cs: ControllerState | null, songs: Map<string, Song>, n = 5): string[] {
  const ids = game.calls.map((x) => x.songId).filter((id) => id !== cs?.currentId);
  return ids.slice(-n).reverse().map((id) => { const s = songs.get(id); return s ? `${songLabel(s)} — ${s.artist}` : ''; }).filter(Boolean);
}

/** Tonight's playlist: the songs played, in order, as a public playlist in the host's Spotify. */
async function saveTakeHome(game: Game): Promise<string | null> {
  const sp = useSpotify.getState();
  if (!sp.connected || !navigator.onLine) throw new Error('connect Spotify (and be online) to save it');
  const songs = new Map(game.pool.songs.map((s) => [s.id, s]));
  const uris = game.calls.map((c) => songs.get(c.songId)?.uri ?? '').filter((u) => u.startsWith('spotify:track:'));
  if (!uris.length) return null;
  return sp.api.createPlaylist(`${game.name} — tonight’s songs`, uris, true);
}

/** A short rising fanfare (made in the browser — no sound file needed). */
function playFanfare() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.14;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + (i === 3 ? 0.7 : 0.3));
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.8);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch { /* no audio here */ }
}

/** The phone-card link only changes with the cards (or theme): build it once, not on every clock tick. */
const phoneUrls = new WeakMap<CardSet, { theme: string; url: string }>();
function cachedPhoneUrl(set: CardSet): string {
  const theme = savedThemeId();
  const hit = phoneUrls.get(set);
  if (hit && hit.theme === theme) return hit.url;
  const url = phoneUrl(setPhoneDef(set));
  phoneUrls.set(set, { theme, url });
  return url;
}

/** Hints given for the current song so far, and how many it has (leaving out what's already on screen). */
export function hintProgress(game: Game, cs: ControllerState, cur: Song | undefined, hintLevel: number): { shown: number; max: number } {
  if (!cur) return { shown: 0, max: 0 };
  const show = game.settings.screenShows ?? 'none';
  const max = songHints(cur).filter((h) => !((show === 'artist' || show === 'both') && /^Artist/.test(h)) && !((show === 'title' || show === 'both') && /^Title/.test(h))).length;
  return { shown: songExtras(game, cs, cur, hintLevel).hints?.length ?? 0, max };
}

/** What the players' screen shows about the current song: the host's choice, and hints so far. */
export function songExtras(game: Game, cs: ControllerState, cur: Song | undefined, hintLevel: number): Pick<AudienceMessage, 'shown' | 'hints'> {
  const active = !!cur && cs.phase !== 'idle' && cs.phase !== 'done';
  if (!active || !cur) return {};
  const show = game.settings.screenShows ?? 'none';
  const shown = show === 'none' ? undefined : {
    ...(show === 'title' || show === 'both' ? { title: songLabel(cur) } : {}),
    ...(show === 'artist' || show === 'both' ? { artist: cur.artist } : {}),
  };
  // No point hinting at what's already on screen.
  const all = songHints(cur).filter((h) => !(shown?.artist && /^Artist/.test(h)) && !(shown?.title && /^Title/.test(h)));
  const n = hintCount(hintLevel, game.settings.hintEverySec ?? 0, cs.clipElapsedMs, all.length);
  return { shown, hints: n ? all.slice(0, n) : undefined };
}

// Going offline (or back online) changes what the players' screen shows.
useNet.subscribe((s, prev) => { if (s.online !== prev.online) broadcast(); });
