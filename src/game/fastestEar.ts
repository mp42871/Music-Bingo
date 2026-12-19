import { rebroadcast, songExtras, useGame } from './store';
import { useEar } from './earState';
import { liveDef } from './phoneLink';
import { useExtras } from '../app/extrasStore';
import { useNet } from '../app/online';
import { liveBackend } from '../live/config';
import { phoneCard } from '../core/phone';
import { judgeRace } from '../core/ear';
import type { CardSet } from '../core/types';

let judgeDelayMs = 1500;
/** Tests judge at once. */
export function setJudgeDelayMs(ms: number) { judgeDelayMs = ms; }

/** Whether songs race right now (Game extras → Fastest Ear or Bingo Wrapped, live play, online, nothing on screen gives songs away). */
export function earEnabled(): boolean {
  const s = useGame.getState();
  const ex = useExtras.getState().extras;
  return (!!ex.fastestEar || !!ex.wrapped) && !!s.live.code && useNet.getState().online
    && !!s.game && s.game.status !== 'finished' && (s.game.settings.screenShows ?? 'none') === 'none';
}

/** The song's index in the phones' song list (the card set's songs still in play), as on phone cards. */
function songIndex(set: CardSet, songId: string): number | undefined {
  const i = (set.songs ?? []).filter((s) => !s.excluded).findIndex((s) => s.id === songId);
  return i < 0 ? undefined : i;
}

/**
 * Fastest Ear on the DJ screen: start a race when a song first plays (for "play it yourself" songs, at Played),
 * pause it with the music, end it at the first hint, Reveal, the clip's end or the next song, then judge it.
 */
export function listenEar(): () => void {
  let gameId = useGame.getState().game?.id;
  let calls = useGame.getState().game?.calls.length ?? 0;
  let pending: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let alive = true;

  const fail = (e: unknown) => {
    if (!useEar.getState().error) useEar.setState({ error: e instanceof Error ? e.message : String(e) });
  };
  /** Race steps go out one after another, so they can't arrive in the wrong order. */
  const step = (code: string, song: number, what: 'start' | 'pause' | 'resume' | 'end') => {
    queue = queue.then(async () => (await liveBackend())?.race(code, song, what)).catch(fail);
    return queue;
  };

  const judge = async (code: string, set: CardSet, open: { songId: string; index: number }) => {
    await new Promise((r) => setTimeout(r, judgeDelayMs)); // let daubs still on their way arrive
    const backend = await liveBackend();
    if (!backend || !alive) return;
    try {
      const [daubs, names] = await Promise.all([backend.raceDaubs(code, open.index), backend.playerNames(code)]);
      const def = liveDef(set);
      const song = (set.songs ?? []).filter((s) => !s.excluded)[open.index];
      const results = judgeRace({ song: open.index, artist: song?.artist ?? '' }, daubs, (n) => phoneCard(def, n), (n) => names[n] ?? '');
      if (!alive) return;
      useEar.setState({ last: { songId: open.songId, results, at: Date.now() } });
      await useGame.getState().addEar({ songId: open.songId, results });
    } catch (e) { fail(e); }
    rebroadcast();
  };

  const end = () => {
    const open = useEar.getState().open;
    const { live, cardSet } = useGame.getState();
    if (!open) return;
    useEar.setState({ open: null });
    rebroadcast(); // Easy mode can light the song up now
    if (!live.code || !cardSet) return;
    const code = live.code;
    void step(code, open.index, 'end').then(() => judge(code, cardSet, open));
  };

  const check = () => {
    const s = useGame.getState();
    const { game, cs, cardSet } = s;
    if (game?.id !== gameId) { gameId = game?.id; calls = game?.calls.length ?? 0; pending = null; end(); }
    if (!game || !cs || !cardSet) return;
    const cur = cs.currentId ? s.songs.get(cs.currentId) : undefined;
    const hinting = !!songExtras(game, cs, cur, s.hintLevel).hints?.length;
    const open = useEar.getState().open;
    if (open) {
      const over = cs.currentId !== open.songId || (!open.manual && cs.phase === 'gap') || hinting || s.revealed
        || cs.phase === 'done' || cs.phase === 'idle' || !earEnabled();
      if (over) end();
      else if (cs.phase === 'paused' && !open.paused) { useEar.setState({ open: { ...open, paused: true } }); void step(s.live.code!, open.index, 'pause'); }
      else if (cs.phase !== 'paused' && open.paused) { useEar.setState({ open: { ...open, paused: false } }); void step(s.live.code!, open.index, 'resume'); }
    }
    // A song just recorded as played: it races once its music is going (a "play it yourself" song: once Played is pressed).
    if (game.calls.length > calls) {
      const last = game.calls.at(-1)!;
      pending = last.songId === cs.currentId ? last.songId : null;
    }
    calls = game.calls.length;
    if (pending && !useEar.getState().open) {
      if (cs.currentId !== pending) pending = null;
      else if (cs.phase === 'playing' || cs.phase === 'gap') {
        const songId = pending;
        pending = null;
        const index = songIndex(cardSet, songId);
        if (index !== undefined && earEnabled() && !hinting && !s.revealed) {
          useEar.setState({ open: { songId, index, manual: cs.phase === 'gap', paused: false } });
          void step(s.live.code!, index, 'start');
        }
      }
    }
  };

  const unGame = useGame.subscribe(check);
  const unNet = useNet.subscribe(check);
  const unExtras = useExtras.subscribe(check);
  check();
  return () => { alive = false; unGame(); unNet(); unExtras(); end(); };
}
