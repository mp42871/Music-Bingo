import { create } from 'zustand';
import { savedThemeId } from '../app/themes';
import { useSpotify } from '../app/spotifyStore';
import { cleanTitle } from '../core/io';
import { hintCount, songHints } from '../core/hints';
import { masksFor, patternName } from '../core/patterns';
import { phoneUrl } from '../core/phone';
import { setPhoneDef } from './phoneLink';
import { createSpotifyPort } from './spotifyPort';
import { DEFAULT_STYLE } from '../core/style';
import type { Card, CardSet, ClipSettings, Game, Song } from '../core/types';
import { planOrder } from '../core/plan';
import { parseCardRange } from '../core/cardEdit';
import { getCardSet, getGame, getSetting, saveGame, setSetting } from '../db/repo';
import { mergeWinners, withoutWinner, withWinner } from '../core/winners';
import { liveSongsFor } from './liveSongs';
import { withLatestFiles } from '../core/offline';
import { getAccessToken } from '../spotify/auth';
import { liveBackend, encodeProject, hostProject, siteProject } from '../live/config';
import type { LiveClaim } from '../live/types';
import { liveDef } from './phoneLink';
import { checkClaim, findCard, missingCount } from '../core/claim';
import { loadPlayer } from '../spotify/sdk';
import { openChannel, type AudienceMessage } from './broadcast';
import { createHybridPort } from './hybridPort';
import { createFilePlayer } from '../audio/filePlayer';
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
export const hybridPort = (): PlaybackPort => createHybridPort({
  spotify: spotifyPort(),
  file: (filePlayer ??= createFilePlayer()),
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
export interface LiveState { code: string | null; players: number; /** card numbers held on phones */ phoneCards: number[]; claims: LiveClaimView[]; error: string | null; joinUrl: string | null; site: string; typed: boolean }
const NO_LIVE: LiveState = { code: null, players: 0, phoneCards: [], claims: [], error: null, joinUrl: null, site: '', typed: false };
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
  startRound(patternId: string, customMask?: number[]): Promise<void>;
  recordWinner(w: { cardNumber: number; name?: string; prize?: string; atCall: number }): Promise<void>;
  /** Take a winner off the current round (a wrong tap). */
  removeWinner(cardNumber: number): Promise<void>;
  finish(): Promise<void>;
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
    const target = (round?.startCall ?? 0) + game.firstBingoAt;
    const cards = inPlayCards(cardSet, game, live.phoneCards);
    const masks = roundMasks(game, cardSet.layout.size);
    const called = game.calls.map((c) => c.songId);
    const upcoming = ctrl.upcoming();
    if (round?.winners.length) { set({ plan: { target, firstAt: 0 } }); return; }
    const r = planOrder({ cards, masks, songsById: songs, called, upcoming, target });
    if (r.order.some((id, i) => id !== upcoming[i])) ctrl.reorder(r.order);
    set({ plan: { target, firstAt: r.firstAt } });
  },

  async load(id) {
    get().ctrl?.detach();
    set({ source: null });
    const stored = await getGame(id);
    if (!stored) return false;
    const cardSet = (await getCardSet(stored.cardSetId)) ?? null;
    // Pick up music files linked in the playlist(s) since the cards were made.
    const live = await liveSongsFor(cardSet ?? { poolId: stored.pool.id });
    const game = { ...stored, pool: { ...stored.pool, songs: withLatestFiles(stored.pool.songs, live) } };
    const songs = new Map(game.pool.songs.map((s) => [s.id, s]));
    set({ songs });
    const ctrl = new GameController(get().makePort(), [...game.callOrder], songs, game.settings, {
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
    }, Date.now, Math.random, game.calls.map((c) => c.songId), game.status === 'finished' ? undefined : game.resumeAt);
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
    const next = withWinner(g, w);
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
  async startRound(patternId, customMask) {
    const g = get().game;
    if (!g) return;
    const next = { ...g, rounds: [...g.rounds, { patternId, customMask, winners: [], startCall: g.calls.length }] };
    set({ game: next });
    await saveSafe(next);
    get().replan();
    broadcast();
  },
  async finish() {
    const g = get().game;
    if (!g) return;
    const rounds = g.rounds.map((r, i) => (i === g.rounds.length - 1 && r.endCall === undefined ? { ...r, endCall: g.calls.length } : r));
    const next = { ...g, rounds, status: 'finished' as const, callOrder: get().ctrl?.fullOrder() ?? g.callOrder };
    set({ game: next });
    await saveSafe(next);
    await get().stopLive();
  },
  async goLive() {
    const { game, cardSet } = get();
    if (!game || !cardSet) return;
    const backend = await liveBackend();
    if (!backend) return;
    set((st) => ({ live: { ...st.live, error: null } }));
    try {
      const code = await backend.publish(game.name, liveDef(cardSet), game.liveCode);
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
          set((s2) => ({ live: { ...s2.live, claims: [...s2.live.claims.filter((x) => x.id !== c.id), view] } }));
          broadcast();
        },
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

export function roundMasks(g: Game, size: 3 | 4 | 5) {
  const r = currentRound(g);
  return r ? masksFor(r.patternId, size, r.customMask) : masksFor('line', size);
}

function broadcast() {
  const { game, cs, songs, revealed, showQr, cardSet, hintLevel } = useGame.getState();
  if (!channel || !game || !cs) return;
  const r = currentRound(game);
  const cur = cs.currentId ? songs.get(cs.currentId) : undefined;
  const style = { ...DEFAULT_STYLE, ...cardSet?.style };
  const msg: AudienceMessage = {
    type: 'state', title: style.title || game.name,
    callNumber: game.calls.length + (cs.phase === 'manual' && cs.currentId && !game.calls.some((c) => c.songId === cs.currentId) ? 1 : 0),
    total: game.callOrder.length,
    phase: cs.phase, gapRemainingMs: cs.gapRemainingMs, clipElapsedMs: cs.clipElapsedMs, clipMs: game.settings.clipSec * 1000,
    pattern: r ? patternName(r.patternId) : '', round: game.rounds.length,
    revealed: revealed && cur ? { title: songLabel(cur), artist: cur.artist, art: cur.artUrl } : null,
    ...songExtras(game, cs, cur, hintLevel),
    phoneUrl: showQr && cardSet ? cachedPhoneUrl(cardSet) : undefined,
    showQr, winners: r?.winners.length ?? 0,
    ended: game.status === 'finished', totalWinners: game.rounds.reduce((n, x) => n + x.winners.length, 0),
    live: useGame.getState().live.code ? { code: useGame.getState().live.code!, joinUrl: useGame.getState().live.joinUrl!, site: useGame.getState().live.typed ? useGame.getState().live.site : '' } : undefined,
  };
  try { channel.postMessage(msg); } catch { /* window closed */ }
}

export function rebroadcast() { broadcast(); }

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
