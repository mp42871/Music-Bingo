/**
 * Host remote, DJ-screen side: listen for button presses from phones that know this game's
 * secret, do exactly what the DJ screen's own buttons do, and send back what to show.
 */
import { create } from 'zustand';
import { checkClaim, missingCount } from '../core/claim';
import { patternName } from '../core/patterns';
import { absoluteCall, liveCalls, nextPlanned } from '../core/rounds';
import { liveBackend } from '../live/config';
import { HEARTBEAT_MS, newRemoteKey, parseCmd, type RemoteCmd, type RemoteLink, type RemoteReply, type RemoteState } from '../live/remote';
import { currentRound, hintProgress, songLabel, useGame } from './store';

/** When a remote last checked in, and why remotes can't connect (if they can't). */
export const useRemote = create<{ lastSeen: number; error: string | null }>(() => ({ lastSeen: 0, error: null }));

const cardNo = (n: number) => `#${String(n).padStart(4, '0')}`;

/** What remotes show, worked out from the DJ screen's game. */
export function remoteState(): RemoteState | null {
  const { game, cs, ctrl, songs, revealed, hintLevel, live } = useGame.getState();
  if (!game || !cs || !ctrl) return null;
  const cur = cs.currentId ? songs.get(cs.currentId) : undefined;
  // Play-it-yourself: the song on deck only counts once it's marked played — still show it as this song's number.
  // Only songs since the latest clear-card round count, and song numbers are counted from there.
  const played = liveCalls(game);
  const waiting = !!cs.currentId && cs.phase === 'manual' && !played.some((c) => c.songId === cs.currentId);
  const round = currentRound(game);
  const upNext = nextPlanned(game);
  const clipMs = game.settings.clipSec * 1000;
  const inGap = cs.phase === 'gap' || (cs.phase === 'paused' && cs.pausedFrom === 'gap');
  const inClip = cs.phase === 'playing' || cs.phase === 'manual' || cs.phase === 'loading' || (cs.phase === 'paused' && cs.pausedFrom !== 'gap');
  // A break only has a countdown when the next song starts by itself.
  const leftMs = inGap ? (game.settings.autoAdvance && cs.gapRemainingMs > 0 ? cs.gapRemainingMs : null) : inClip ? Math.max(0, clipMs - cs.clipElapsedMs) : null;
  return {
    title: game.name,
    round: game.rounds.length || 1,
    pattern: round ? patternName(round.patternId) : 'Single line',
    callNumber: played.length + (waiting ? 1 : 0),
    total: played.length + ctrl.upcoming().length + (waiting ? 1 : 0),
    phase: cs.phase,
    song: cur && cs.phase !== 'idle' ? { title: songLabel(cur), artist: cur.artist } : null,
    hidden: !!game.settings.hideTitles && !revealed && cs.phase !== 'done',
    leftMs,
    inBreak: inGap,
    ticking: cs.phase === 'playing' || cs.phase === 'manual' || (cs.phase === 'gap' && game.settings.autoAdvance),
    volume: cs.volume, muted: cs.muted, ducked: cs.ducked,
    hints: cs.phase === 'done' ? { shown: 0, max: 0 } : hintProgress(game, cs, cur, hintLevel),
    claims: live.claims.map(({ id, cardNumber, name, valid, atCall, missing }) => ({ id, cardNumber, name, valid, atCall, missing })),
    winners: (round?.winners ?? []).map(({ cardNumber, name }) => (name ? { cardNumber, name } : { cardNumber })),
    ...(upNext ? { next: patternName(upNext.patternId) } : {}),
  };
}

function checkReply(id: string, card: number): RemoteReply {
  const { game, cardSet, songs } = useGame.getState();
  const r = game && cardSet ? checkClaim(cardSet, game, card) : null;
  if (!game || !r) return { id, kind: 'check', card, found: false };
  const atCall = r.result.firstValidAtCall;
  const s = atCall ? songs.get(liveCalls(game)[atCall - 1]?.songId) : undefined;
  return {
    id, kind: 'check', card, found: true, valid: r.result.valid, atCall,
    ...(r.result.valid && s ? { song: `${songLabel(s)} — ${s.artist}` } : {}),
    missing: missingCount(r.result.marked, r.masks),
  };
}

/** Do what a remote asked, exactly as the DJ screen's own button would. */
export async function runRemote(cmd: RemoteCmd): Promise<RemoteReply | null> {
  const st = useGame.getState();
  const c = st.ctrl;
  if (!c || !st.game || !st.cs) return null;
  switch (cmd.t) {
    case 'hello': return null;
    case 'toggle': await (c.state.phase === 'manual' ? c.markPlayed() : c.togglePause()); return null;
    case 'next': await c.next(); return null;
    case 'prev': await c.previous(); return null;
    case 'replay': await c.replayLast(); return null;
    case 'seek': await c.seekBy(cmd.ms); return null;
    case 'volume': await c.setVolume(c.state.volume + cmd.delta); return null;
    case 'mute': await c.toggleMute(); return null;
    case 'duck': await c.toggleDuck(); return null;
    case 'hint': {
      const cur = st.cs.currentId ? st.songs.get(st.cs.currentId) : undefined;
      const h = hintProgress(st.game, st.cs, cur, st.hintLevel);
      if (st.cs.phase !== 'done' && h.shown < h.max) st.giveHint();
      return null;
    }
    case 'check':
      // Checking a claim pauses the music (and the break countdown), like on the DJ screen.
      if (c.state.phase === 'playing' || c.state.phase === 'gap') await c.togglePause();
      return checkReply(cmd.id, cmd.card);
    case 'record': {
      const r = st.cardSet ? checkClaim(st.cardSet, st.game, cmd.card) : null;
      const no = (message: string): RemoteReply => ({ id: cmd.id, kind: 'record', card: cmd.card, ok: false, message });
      if (!r) return no(`Card ${cardNo(cmd.card)} isn’t in this game.`);
      if (!r.result.valid) return no(`Card ${cardNo(cmd.card)} doesn’t have bingo yet — nothing recorded.`);
      if (!st.game.rounds.length) return no('No round is running.');
      await st.recordWinner({ cardNumber: cmd.card, ...(cmd.name ? { name: cmd.name } : {}), atCall: r.result.firstValidAtCall !== null ? absoluteCall(st.game, r.result.firstValidAtCall) : st.game.calls.length });
      for (const claim of useGame.getState().live.claims) if (claim.cardNumber === cmd.card) useGame.getState().dismissClaim(claim.id);
      return { id: cmd.id, kind: 'record', card: cmd.card, ok: true, message: `Recorded ${cardNo(cmd.card)}${cmd.name ? ` (${cmd.name})` : ''} as a winner.` };
    }
    case 'dismiss': st.dismissClaim(cmd.claim); return null;
    case 'nextRound': await st.startNextRound(); return null;
  }
}

let current: { link: RemoteLink; stop(): void } | null = null;

/**
 * Listen for remotes on this game's link until the returned function is called, the game
 * finishes (remotes are told it ended) or a new link replaces this one.
 */
export async function listenRemote(secret: string): Promise<() => void> {
  const backend = await liveBackend();
  if (!backend) {
    useRemote.setState({ error: 'The remote uses live play’s internet service, which isn’t set up here — see Settings → Live play.' });
    return () => {};
  }
  const gameId = useGame.getState().game?.id;
  let closed = false, lastKey = '';
  let beat: ReturnType<typeof setInterval> | undefined;
  let unsub: () => void = () => {};
  const send = (force: boolean) => {
    if (closed) return;
    const state = remoteState();
    if (!state) return;
    // Time left changes every tick: send it only with the heartbeat (remotes count down themselves).
    const { leftMs: _left, ...rest } = state;
    const key = JSON.stringify(rest);
    if (!force && key === lastKey) return;
    lastKey = key;
    link.send({ k: 'state', state });
  };
  const link = backend.remote(secret, (m) => {
    if (closed || m?.k !== 'cmd') return;
    const cmd = parseCmd(m.cmd);
    if (!cmd) return;
    useRemote.setState({ lastSeen: Date.now() });
    void runRemote(cmd).catch(() => null).then((reply) => {
      if (reply && !closed) link.send({ k: 'reply', reply });
      send(true);
    });
  }, (ok) => useRemote.setState({ error: ok ? null : 'Can’t reach the live-play service — check this computer’s internet.' }));
  const stop = () => {
    if (closed) return;
    closed = true;
    unsub();
    clearInterval(beat);
    link.close();
    if (current?.link === link) current = null;
  };
  unsub = useGame.subscribe((st) => {
    if (st.game?.id === gameId && st.game?.status === 'finished') { link.send({ k: 'ended', why: 'finished' }); stop(); return; }
    send(false);
  });
  beat = setInterval(() => send(true), HEARTBEAT_MS);
  current?.stop();
  current = { link, stop };
  send(true);
  return stop;
}

/** “New link”: phones on the old link are told they were switched off, and the game gets a new secret. */
export async function renewRemote(): Promise<void> {
  current?.link.send({ k: 'ended', why: 'replaced' });
  current?.stop();
  useRemote.setState({ lastSeen: 0 });
  await useGame.getState().setRemoteKey(newRemoteKey());
}

/** Make sure this game has a remote link; returns its secret. */
export async function ensureRemoteKey(): Promise<string | null> {
  const g = useGame.getState().game;
  if (!g) return null;
  if (g.remoteKey) return g.remoteKey;
  const key = newRemoteKey();
  await useGame.getState().setRemoteKey(key);
  return key;
}
