import { useEffect, useMemo, useState } from 'react';
import { YT_HOST_ID } from '../../youtube/player';
import { useExtras } from '../../app/extrasStore';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { QuickGame } from '../components/QuickGame';
import { JoinQr } from '../components/JoinQr';
import { phoneUrl } from '../../core/phone';
import { setPhoneDef } from '../../game/phoneLink';
import { liveWinners } from '../../core/check';
import { patternName } from '../../core/patterns';
import { absoluteCall, liveCalls, nextPlanned, planned } from '../../core/rounds';
import type { PlannedRound } from '../../core/types';
import { currentRound, hintProgress, hybridPort, inPlayCards, roundMasks, songExtras, useGame } from '../../game/store';
import { GamePlan } from '../console/GamePlan';
import { ClipSettingsPanel } from '../components/ClipSettingsPanel';
import { Deck } from '../console/Deck';
import { DevicePicker } from '../console/DevicePicker';
import { Queue } from '../console/Queue';
import { RoundDialog } from '../console/RoundDialog';
import { RoundPlanEditor } from '../components/RoundPlanEditor';
import { Transport } from '../console/Transport';
import { BingoBar, WinnerTracker } from '../console/WinnerTracker';
import { ClaimPanel } from '../console/ClaimPanel';
import { TablesPanel } from '../console/TablesPanel';
import { cardNo } from '../components/CardGrid';
import { autoBackupOnClick } from '../../drive/backup';
import { startTicker } from '../../game/ticker';
import { useUpdate } from '../../app/updateStore';
import { driveService } from '../../drive/service';
import { Readiness } from '../components/Readiness';
import { useOnline } from '../../app/online';
import { useSpotify } from '../../app/spotifyStore';
import { listAudio } from '../../db/audio';
import { OfflinePrepDialog } from '../components/OfflinePrepDialog';
import { FolderAccessBar } from '../components/FolderAccessBar';
import { RemoteDialog, useRemoteConnected } from '../console/RemoteDialog';
import { listenRemote } from '../../game/remoteHost';
import { listenEar } from '../../game/fastestEar';
import { useEar } from '../../game/earState';
import { djLine } from '../../core/ear';

export default function Console() {
  const extras = useExtras((x) => x.extras);
  const update = useUpdate();
  const { gameId } = useParams();
  const nav = useNavigate();
  const g = useGame();
  const [missing, setMissing] = useState(false);
  const [roundDlg, setRoundDlg] = useState(false);
  /** The rounds to come, while the host changes them (null when the dialog is shut). */
  const [planDraft, setPlanDraft] = useState<PlannedRound[] | null>(null);
  const [checking, setChecking] = useState<{ card: number | 'open'; marks?: number[] | null } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [params] = useSearchParams();
  const fresh = params.get('new') === '1';
  const [quick, setQuick] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [showRemote, setShowRemote] = useState(false);
  const remoteConnected = useRemoteConnected();
  const ear = useEar();
  const [fileIds, setFileIds] = useState<Set<string>>(new Set());
  const [folderIds, setFolderIds] = useState<Set<string>>(new Set());
  const [prep, setPrep] = useState(false);
  const loadFiles = () => listAudio().then((fs) => { setFileIds(new Set(fs.map((f) => f.id))); setFolderIds(new Set(fs.filter((f) => f.path).map((f) => f.id))); }).catch(() => {});
  const online = useOnline();
  useEffect(() => { void loadFiles(); }, []);

  useEffect(() => {
    let alive = true;
    useGame.getState().load(gameId!).then((ok) => {
      if (!alive) return;
      if (!ok) return setMissing(true);
      if (fresh) useGame.getState().setShowQr(true); // quick game: phone cards straight away
    });
    // Closing or reloading the tab: remember the spot in the current song too.
    const onHide = () => { void useGame.getState().persist(); };
    window.addEventListener('pagehide', onHide);
    return () => {
      alive = false;
      window.removeEventListener('pagehide', onHide);
      // Save, stop the music and drop this controller — but only if a newer console hasn't loaded one already.
      const st = useGame.getState();
      const mine = st.ctrl;
      void st.persist();
      if (mine && useGame.getState().ctrl === mine) useGame.getState().unload();
    };
  }, [gameId]);

  // An accidental refresh or close mid-game: ask first (the spot in the song is saved either way).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const { game, cs } = useGame.getState();
      if (!game || game.status === 'finished' || !cs || cs.phase === 'idle' || cs.phase === 'done') return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Drive clip timing (keeps running when this tab is in the background).
  useEffect(() => startTicker(() => useGame.getState().ctrl?.tick(), 250), []);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const c = useGame.getState().ctrl;
      if (!c) return;
      const k = e.key;
      const map: Record<string, () => unknown> = {
        ' ': () => (c.state.phase === 'manual' ? c.markPlayed() : c.togglePause()), ArrowRight: () => c.next(), ArrowLeft: () => c.previous(),
        r: () => c.replayLast(), R: () => c.replayLast(), m: () => c.toggleMute(), M: () => c.toggleMute(),
        t: () => c.toggleDuck(), T: () => c.toggleDuck(),
        ArrowUp: () => c.setVolume(c.state.volume + 5), ArrowDown: () => c.setVolume(c.state.volume - 5),
      };
      if (map[k]) { e.preventDefault(); void map[k](); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Host remote: while this game is open (and not over), phones with its link can control it.
  const remoteKey = g.game?.remoteKey;
  const finished = g.game?.status === 'finished';
  useEffect(() => {
    if (!remoteKey || finished) return;
    let dead = false;
    let stop: (() => void) | null = null;
    void listenRemote(remoteKey).then((s) => { if (dead) s(); else stop = s; });
    return () => { dead = true; stop?.(); };
  }, [remoteKey, finished]);

  // Fastest Ear: races run while phones can join (it checks the Game extras switch itself).
  const liveCode = g.live.code;
  useEffect(() => (liveCode ? listenEar() : undefined), [liveCode]);
  useEffect(() => () => useEar.setState({ open: null, last: null, error: null }), []);

  const { game, cs, ctrl, songs, cardSet } = g;
  const size = cardSet?.layout.size ?? 5;
  const masks = useMemo(() => (game ? roundMasks(game, size) : []), [game, size]);
  const phoneCards = g.live.phoneCards;
  // Table vs Table: each table's name by its number.
  const liveTables = g.live.tables;
  const names = useMemo(() => (game?.tables ? Object.fromEntries(liveTables.map((t) => [t.number, t.name])) as Record<number, string> : undefined), [game?.tables, liveTables]);
  // Printed cards plus every phone card in play (live play tells us which numbers phones hold).
  const live = useMemo(() => {
    if (!game || !cardSet) return [];
    return liveWinners(inPlayCards(cardSet, game, phoneCards), liveCalls(game), masks, songs).sort((a, b) => a - b);
  }, [game, cardSet, masks, songs, phoneCards]);

  if (missing) return <main className="mx-auto max-w-7xl px-4 py-6">Game not found. <Link className="text-deck-a underline" to="/">Back</Link></main>;
  if (!game || !cs || !ctrl) return <main className="mx-auto max-w-7xl px-4 py-6 text-dim">Loading…</main>;

  // Checking a claim pauses the music (and the break countdown); press play to carry on.
  const openCheck = (card: number | 'open', marks?: number[] | null) => {
    if (cs.phase === 'playing' || cs.phase === 'gap') void ctrl.togglePause();
    setChecking({ card, ...(marks !== undefined ? { marks } : {}) });
  };
  const round = currentRound(game);
  const cur = cs.currentId ? songs.get(cs.currentId) : undefined;
  const hidden = game.settings.hideTitles && !g.revealed && cs.phase !== 'done';
  const upcoming = ctrl.upcoming();
  const inOrder = new Set(ctrl.fullOrder());
  const removed = game.pool.songs.filter((s) => !s.excluded && !inOrder.has(s.id)).map((s) => s.id);
  const recorded = round?.winners.map((w) => w.cardNumber) ?? [];
  const roundNo = game.rounds.length || 1;
  const planLength = game.roundPlan?.length ?? 0;
  const upNext = nextPlanned(game);
  const hasWinner = (round?.winners.length ?? 0) > 0;
  const finishGame = async () => {
    // Save the finished game; the Google Drive backup (if on) starts inside this click and finishes in the background.
    const { saved } = autoBackupOnClick(() => g.finish(), driveService);
    await saved;
    setRoundDlg(false);
    nav(`/history?game=${game.id}`);
  };
  // Play-it-yourself: the song on deck is only counted once you press Played — still show it as this song's number.
  // Only songs since the latest clear-card round count, and song numbers are counted from there.
  const played = liveCalls(game);
  const waitingToCount = !!cs.currentId && cs.phase === 'manual' && !played.some((c) => c.songId === cs.currentId);
  const { shown: hintsShown, max: hintsMax } = hintProgress(game, cs, cur, g.hintLevel);
  const currentHints = songExtras(game, cs, cur, g.hintLevel).hints ?? [];
  // Games made only of YouTube songs or songs you play yourself don't need a Spotify device.
  const usesSpotify = game.pool.songs.some((s) => !s.excluded && s.uri.startsWith('spotify:'));

  return (
    <main className="mx-auto max-w-7xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-2xl md:text-3xl">{game.name}</h1>
        {g.makePort === hybridPort && usesSpotify && <DevicePicker onError={(m) => useGame.setState((s) => ({ errors: [...s.errors.slice(-3), m] }))} />}
        <button type="button" className="btn" onClick={() => window.open(`${window.location.pathname}#/audience`, 'mb-audience', 'width=1280,height=720')}>Open screen for players</button>
        {g.live.code && (
          <span className="chip border-ok text-ok" title="Phones join with this code">
            Live: {g.live.code} · {game.tables && `${liveTables.length} table${liveTables.length === 1 ? '' : 's'} · `}{g.live.players} phone{g.live.players === 1 ? '' : 's'}
            <button type="button" className="ml-1 text-dim underline" onClick={() => { if (confirm('Stop live play? Phones can no longer join or call BINGO.')) void g.stopLive(); }}>Stop</button>
          </span>
        )}
        <button type="button" className="btn" onClick={() => setShowJoin(true)} title="Show the join code full screen on this computer">Phone QR</button>
        <button type="button" className={`btn ${remoteConnected ? 'border-ok text-ok' : ''}`} onClick={() => setShowRemote(true)} title="Control the music and check cards from your phone">
          📱 Remote{remoteConnected ? ' ✓' : ''}
        </button>
        <button type="button" className="btn" onClick={() => { if (cs.phase === 'playing' || cs.phase === 'gap') void ctrl.togglePause(); setQuick(true); }}>⚡ Quick game</button>
        <button type="button" className="btn btn-b" onClick={() => openCheck('open')}>Check a card</button>
      </div>
      {update.ready && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-deck-a/60 bg-deck-a/10 px-4 py-3">
          <p className="flex-1"><strong>An update is ready.</strong> Reload between songs — the game picks up where it is.</p>
          <button type="button" className="btn btn-a" onClick={async () => { await useGame.getState().persist(); update.apply(); }}>Update now</button>
        </div>
      )}
      <FolderAccessBar needed={[...songs.values()].some((s) => !!s.fileId && folderIds.has(s.fileId))} />
      {/* Offline games are paper cards only, so a phone problem isn't worth a warning then. */}
      {online && !g.live.code && g.live.error && (
        <div role="alert" aria-label="Live play problem" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-peak/60 bg-peak/10 px-4 py-3">
          <p className="flex-1"><strong>Phones can’t join yet.</strong> {g.live.error}</p>
          <button type="button" className="btn btn-a" onClick={() => void g.goLive()}>Try again</button>
        </div>
      )}
      {g.live.claims.length > 0 && (
        <div className="mb-4 grid gap-2">
          {g.live.claims.map((c) => (
            <div key={c.id} role="alert" aria-label="BINGO claim" className={`flex flex-wrap items-center gap-3 rounded-xl border-2 px-4 py-3 ${c.valid ? 'border-ok bg-ok/10' : 'border-deck-b bg-deck-b/10'}`}>
              <span className="font-display text-xl">BINGO!</span>
              <span className="flex-1">
                {names ? `${c.name || names[c.cardNumber] || 'A table'} — table ${cardNo(c.cardNumber)} — ` : `${c.name || 'A player'} · card ${cardNo(c.cardNumber)} — `}
                <strong className={c.valid ? 'text-ok' : 'text-deck-b'}>{c.valid ? 'VALID ✓' : 'NOT YET'}</strong>
                <span className="text-dim">{c.valid ? ` (on song ${c.atCall})` : c.missing !== null ? ` (needs ${c.missing} more)` : ' (card not found)'}</span>
              </span>
              <button type="button" className="btn text-sm" onClick={() => openCheck(c.cardNumber, c.marks ?? null)}>Check card</button>
              {c.valid && <button type="button" className="btn btn-a text-sm" onClick={async () => { await g.recordWinner({ cardNumber: c.cardNumber, name: c.name || names?.[c.cardNumber] || undefined, atCall: c.atCall !== null ? absoluteCall(game, c.atCall) : game.calls.length }); g.dismissClaim(c.id); }}>Record winner</button>}
              <button type="button" className="btn text-sm" aria-label="Dismiss claim" onClick={() => g.dismissClaim(c.id)}>✕</button>
            </div>
          ))}
        </div>
      )}
      {fresh && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-ok/40 bg-ok/10 px-4 py-3">
          <p className="flex-1">Cards are ready. Phone-card QR is on the players’ screen — or print a stack.</p>
          <a href={`#/print/${game.cardSetId}`} target="_blank" rel="noreferrer" className="btn btn-a">Print cards</a>
        </div>
      )}

      {g.errors.length > 0 && (
        <div className="mb-4 grid gap-2" role="alert">
          {g.errors.map((e, i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border border-deck-b/50 bg-deck-b/10 px-3 py-2 text-sm">
              <span className="flex-1">{e}</span><button type="button" aria-label="Dismiss" onClick={() => g.dismissError(i)}>✕</button>
            </div>
          ))}
        </div>
      )}

      <BingoBar live={live} recorded={recorded} onPhone={phoneCards} onCheck={(n) => openCheck(n)} names={names} />
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-5 lg:mt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex flex-col gap-5">
          <div className="panel flex flex-wrap items-center gap-3 px-4 py-3" data-testid="round-bar">
            <span className="font-display text-deck-a">{planLength > roundNo ? `Round ${roundNo} of ${planLength}` : `Round ${roundNo}`}</span>
            <span className="text-lg font-semibold">{round ? patternName(round.patternId) : 'Single line'}</span>
            {round?.winners.map((w) => (
              <span key={w.cardNumber} className="chip text-peak">
                🏆 {cardNo(w.cardNumber)}{w.name ? ` ${w.name}` : ''}
                <button type="button" className="ml-1 text-dim hover:text-deck-b" aria-label={`Remove winner ${cardNo(w.cardNumber)}`}
                  onClick={() => { if (confirm(`Take ${cardNo(w.cardNumber)}${w.name ? ` (${w.name})` : ''} off this round’s winners?`)) void g.removeWinner(w.cardNumber); }}>✕</button>
              </span>
            ))}
            <button type="button" className="btn ml-auto" onClick={() => setRoundDlg(true)}>End round</button>
            {hasWinner && upNext && (
              <button type="button" className="btn btn-b w-full py-3 text-lg" onClick={() => void g.startNextRound()}>
                {`Start round ${roundNo + 1}: ${patternName(upNext.patternId)}`}
              </button>
            )}
            {hasWinner && !upNext && (
              <div className="flex w-full flex-wrap gap-2">
                <button type="button" className="btn btn-b" onClick={() => { if (confirm('End the game? You’ll see its results next.')) void finishGame(); }}>End game</button>
                <button type="button" className="btn" onClick={() => setRoundDlg(true)}>Add a round</button>
              </div>
            )}
            <div className="flex w-full flex-wrap items-center gap-2 text-sm text-dim">
              {upNext
                ? <span>{`Next: ${patternName(upNext.patternId)} · ${upNext.clear ? 'clear cards' : 'keep marks'}`}</span>
                : <span>No more rounds planned.</span>}
              <button type="button" className="btn px-2 py-0.5 text-xs" onClick={() => setPlanDraft(game.roundPlan ?? game.rounds.map(planned))}>{upNext ? 'Change' : 'Plan rounds'}</button>
            </div>
            {extras.prizes && round && (
              <label className="flex w-full items-center gap-2 text-sm">🎁 Prize
                <input aria-label="Prize for this round" key={g.game?.rounds.length} defaultValue={round.prize ?? ''} maxLength={80}
                  placeholder="e.g. $25 gift card (optional)" className="min-w-0 flex-1"
                  onBlur={(e) => { if (e.target.value.trim() !== (round.prize ?? '')) void g.setPrize(e.target.value); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
              </label>
            )}
            {extras.tieBreaker && round && round.winners.length >= 2 && (
              <div className="flex w-full flex-wrap items-center gap-2 text-sm">
                <button type="button" className="btn btn-a" onClick={() => void g.tieBreak()}>🎲 Tie-breaker draw</button>
                {round.tieBreak && <span>Drawn: <strong className="text-ok">{cardNo(round.tieBreak.winner)}</strong>{(() => { const w = round.winners.find((x) => x.cardNumber === round.tieBreak!.winner); return w?.name ? ` (${w.name})` : ''; })()}</span>}
              </div>
            )}
          </div>
          <Deck cs={cs} song={cur} callNumber={played.length + (waitingToCount ? 1 : 0)} total={played.length + upcoming.length + (waitingToCount ? 1 : 0)} hidden={hidden}
            onReveal={() => g.setReveal(true)} onSeek={(ms) => ctrl.seekTo(ms)} clipMs={game.settings.clipSec * 1000}
            onPlayed={() => ctrl.markPlayed()} source={g.source} />
          {/* YouTube's own player: it has to stay visible (at least 200×200) while it plays. */}
          <div className={g.source === 'youtube' ? 'panel flex flex-col items-center gap-1 p-2' : 'hidden'} data-testid="youtube-panel">
            <div id={YT_HOST_ID} className="h-[220px] w-full max-w-[400px] overflow-hidden rounded-lg bg-black" />
            <span className="text-xs text-dim">Playing from YouTube · ads may play unless you have YouTube Premium in this browser</span>
          </div>
          <Transport cs={cs} onPrev={() => ctrl.previous()} onReplay={() => ctrl.replayLast()} onToggle={() => ctrl.togglePause()}
            onNext={() => ctrl.next()} onBack={() => ctrl.seekBy(-10_000)} onFwd={() => ctrl.seekBy(10_000)}
            onVolume={(v) => ctrl.setVolume(v)} onMute={() => ctrl.toggleMute()} onDuck={() => ctrl.toggleDuck()} />
          <div className="panel flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <label className="flex items-center gap-2">Players’ screen shows
              <select aria-label="Players’ screen shows" value={game.settings.screenShows ?? 'none'}
                onChange={(e) => { g.updateSettings({ screenShows: e.target.value as 'none' }); }}>
                <option value="none">Nothing (guess!)</option>
                <option value="artist">The artist</option>
                <option value="title">The song title</option>
                <option value="both">Artist and title</option>
              </select>
            </label>
            <button type="button" className="btn" disabled={!cur || cs.phase === 'done' || hintsShown >= hintsMax}
              onClick={() => g.giveHint()}>💡 Give a hint {cur ? `(${hintsShown}/${hintsMax})` : ''}</button>
            <label className="flex items-center gap-2">Automatic hints
              <select aria-label="Automatic hints" value={String(game.settings.hintEverySec ?? 0)}
                onChange={(e) => g.updateSettings({ hintEverySec: Number(e.target.value) })}>
                <option value="0">Off</option>
                <option value="8">Every 8 s</option>
                <option value="12">Every 12 s</option>
                <option value="20">Every 20 s</option>
              </select>
            </label>
            {currentHints.length > 0 && <p className="w-full text-dim">On screen: {currentHints.join(' · ')}</p>}
            {extras.fastestEar && (game.settings.screenShows ?? 'none') !== 'none' && <p className="w-full text-dim">Fastest Ear waits while the players’ screen shows the song.</p>}
            {extras.fastestEar && ear.last && <p className="w-full font-semibold text-deck-a">{djLine(ear.last.results)}</p>}
            {ear.error && <p role="alert" className="w-full text-peak">{extras.fastestEar ? 'Fastest Ear' : 'Bingo Wrapped'}: {ear.error}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-dim">
            <span>Space play/pause</span><span>→ next</span><span>← previous</span><span>R replay</span><span>M mute</span><span>T talk over</span><span>↑↓ volume</span>
            <a href="#/help?t=dj-screen" target="_blank" rel="noopener" className="text-deck-a underline">Help ↗</a>
            <label className="ml-auto flex items-center gap-2"><input type="checkbox" checked={g.revealed} onChange={(e) => g.setReveal(e.target.checked)} /> Reveal this song on the players’ screen now</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={g.showQr} onChange={(e) => g.setShowQr(e.target.checked)} /> Show how to join on the players’ screen</label>
          </div>
          <Queue upcoming={upcoming} removed={removed} calls={played} songs={songs}
            onReorder={(ids) => ctrl.reorder(ids)} onPlayNow={(id) => ctrl.jumpTo(id)} onRemove={(id) => ctrl.remove(id)}
            onRestore={(id) => ctrl.insert(id, upcoming.length)} onReplayCalled={(id) => ctrl.jumpTo(id)} />
        </div>
        <div className="flex flex-col gap-5">
          <WinnerTracker live={live} recorded={recorded} onPhone={phoneCards} onCheck={(n) => openCheck(n)} inPlay={game.inPlay} names={names} />
          {game.tables && <TablesPanel tables={liveTables} />}
          <GamePlan tables={!!game.tables} printed={cardSet?.cards.map((c) => c.number) ?? []} inPlay={game.inPlay} firstBingoAt={game.firstBingoAt}
            plan={g.plan} callsSoFar={played.length} onSave={(p) => void g.setPlan(p)} />
          <div className="panel p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-bold">Offline</h2>
              {cardSet && <button type="button" className="btn text-sm" onClick={() => setPrep(true)}>Get ready for offline</button>}
            </div>
            <Readiness compact songs={[...(cur && cs.phase !== 'done' ? [cur] : []), ...upcoming.map((id) => songs.get(id)!).filter(Boolean)]}
              fileIds={fileIds} online={online}
              appCached={typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller}
              orderSaved={!!game.orderSavedAt}
              onSaveOrder={async (uris) => {
                const url = await useSpotify.getState().api.createPlaylist(`${game.name} — call order`, uris);
                await g.markOrderSaved();
                return url;
              }} />
          </div>
          <div className="panel p-4">
            <button type="button" className="mb-2 flex w-full items-center justify-between font-bold" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
              Live settings <span className="text-dim">{settingsOpen ? '−' : '+'}</span>
            </button>
            {settingsOpen && <ClipSettingsPanel compact value={game.settings} onChange={(v) => g.updateSettings(v)} />}
          </div>
        </div>
      </div>

      {roundDlg && (
        <RoundDialog round={roundNo} size={size} initial={upNext ?? undefined} onClose={() => setRoundDlg(false)}
          onStart={async (p, m, clear) => { await g.endRound([]); await g.startRound(p, m, clear); setRoundDlg(false); }}
          onFinish={finishGame} />
      )}
      {planDraft && (
        <div role="dialog" aria-modal="true" aria-label="Rounds to come" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <div className="panel max-h-full w-full max-w-lg overflow-auto p-5">
            <h2 className="mb-1 text-xl font-bold">Rounds to come</h2>
            <p className="mb-4 text-sm text-dim">Round {roundNo} is under way — use End round to change it.</p>
            <RoundPlanEditor plan={planDraft} onChange={setPlanDraft} size={size} from={game.rounds.length} />
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setPlanDraft(null)}>Cancel</button>
              <button type="button" className="btn btn-b" onClick={async () => { await g.setRoundPlan(planDraft.slice(game.rounds.length)); setPlanDraft(null); }}>Save</button>
            </div>
          </div>
        </div>
      )}
      {quick && <QuickGame onClose={() => setQuick(false)} />}
      {showJoin && (
        <JoinQr onClose={() => setShowJoin(false)}
          live={g.live.code ? { code: g.live.code, joinUrl: g.live.joinUrl!, site: g.live.typed ? g.live.site : '' } : null}
          phoneUrl={g.cardSet && !game.tables ? phoneUrl(setPhoneDef(g.cardSet)) : null} />
      )}
      {prep && cardSet && (
        <OfflinePrepDialog set={cardSet} onLinked={() => { void g.reloadFileLinks(); void loadFiles(); }} onClose={() => { setPrep(false); void g.reloadFileLinks(); void loadFiles(); }} />
      )}
      {showRemote && <RemoteDialog onClose={() => setShowRemote(false)} />}
      {checking !== null && <ClaimPanel initial={checking.card === 'open' ? null : checking.card} marks={checking.marks} names={names} onClose={() => setChecking(null)} />}
    </main>
  );
}
