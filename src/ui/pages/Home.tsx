import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DEFAULT_CLIP } from '../../core/clip';
import { makeCallOrder } from '../../core/forecast';
import { PATTERNS } from '../../core/patterns';
import { randomSeed, uid } from '../../core/rng';
import { liveCalls } from '../../core/rounds';
import type { CardSet, ClipSettings, Game, PlannedRound, Song } from '../../core/types';
import { getSetting, listCardSets, listGames, saveGame, setSetting } from '../../db/repo';
import { fileLinksFor } from '../../game/liveSongs';
import { OfflinePrepDialog } from '../components/OfflinePrepDialog';
import { withLatestFiles } from '../../core/offline';
import { ClipSettingsPanel } from '../components/ClipSettingsPanel';
import { Field } from '../components/Field';
import { daysUntilReconnect } from '../../spotify/auth';
import { useSpotify } from '../../app/spotifyStore';
import { ReconnectNote } from './Settings';
import { NumberInput } from '../components/NumberInput';
import { RoundPlanEditor } from '../components/RoundPlanEditor';
import { Readiness } from '../components/Readiness';
import { QuickGame } from '../components/QuickGame';
import { listAudio } from '../../db/audio';
import { useOnline } from '../../app/online';
import { TABLE_SIZES, tableSizeProblem } from '../../core/tables';

const ONE_ROUND: PlannedRound[] = [{ patternId: 'line' }];
const PATTERN_IDS = new Set(PATTERNS.map((p) => p.id));

/** A saved round plan, keeping only rounds with a pattern this app knows; round 1 never clears the cards. */
function cleanPlan(p: unknown): PlannedRound[] {
  const ok = Array.isArray(p) ? p.filter((x): x is PlannedRound => !!x && typeof x === 'object' && PATTERN_IDS.has((x as PlannedRound).patternId)) : [];
  const out = ok.map((x, i): PlannedRound => ({
    patternId: x.patternId,
    ...(x.patternId === 'custom' && Array.isArray(x.customMask) ? { customMask: x.customMask.filter((n) => Number.isInteger(n)) } : {}),
    ...(i > 0 && x.clear ? { clear: true } : {}),
  }));
  return out.length ? out : ONE_ROUND;
}

export default function Home() {
  const nav = useNavigate();
  const [sets, setSets] = useState<CardSet[] | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [setId, setSetId] = useState('');
  const [name, setName] = useState(`Music Bingo · ${new Date().toLocaleDateString()}`);
  const [plan, setPlan] = useState<PlannedRound[]>(ONE_ROUND);
  const [tune, setTune] = useState(false);
  const [aim, setAim] = useState(15);
  const [clip, setClip] = useState<ClipSettings>(DEFAULT_CLIP);
  const [showClip, setShowClip] = useState(false);
  const [quick, setQuick] = useState(false);
  const [fileIds, setFileIds] = useState<Set<string>>(new Set());
  const online = useOnline();
  const [liveSongs, setLiveSongs] = useState<Song[] | undefined>();
  const [prep, setPrep] = useState(false);
  const [how, setHow] = useState<'cards' | 'tables'>('cards');
  const [boardSize, setBoardSize] = useState<6 | 7>(6);

  useEffect(() => {
    listCardSets().then((s) => { setSets(s); if (s[0]) setSetId(s[0].id); });
    listGames().then((g) => setGames(g.filter((x) => x.status !== 'finished')));
    getSetting('clip', DEFAULT_CLIP).then((c) => setClip({ ...DEFAULT_CLIP, ...c }));
    getSetting<unknown>('roundPlan', null).then((p) => setPlan(cleanPlan(p)));
    listAudio().then((fs) => setFileIds(new Set(fs.map((f) => f.id)))).catch(() => {});
  }, []);

  const set = sets?.find((s) => s.id === setId);
  useEffect(() => { if (set) fileLinksFor(set).then(setLiveSongs).catch(() => setLiveSongs(undefined)); }, [set]);
  // After Get ready for offline: the cards and playlists may have new music-file links.
  const reloadLinks = async () => {
    const [all, fs] = await Promise.all([listCardSets(), listAudio()]);
    setSets(all);
    setFileIds(new Set(fs.map((f) => f.id)));
  };
  const songCount = set?.songs?.length ?? 0;
  // Table vs Table: phones in teams on 6×6 or 7×7 boards (live play, so online only).
  const sizeProblems = Object.fromEntries(TABLE_SIZES.map((n) => [n, set ? tableSizeProblem(set, n) : null])) as Record<6 | 7, string | null>;
  const fits = TABLE_SIZES.filter((n) => !sizeProblems[n]);
  const tablesOn = how === 'tables' && online;
  const tableSize: 6 | 7 | null = sizeProblems[boardSize] ? fits[0] ?? null : boardSize;
  const size = tablesOn && tableSize ? tableSize : set?.layout.size ?? 5;

  const start = () => {
    if (!set?.songs) return;
    const pool = { id: set.poolId, name: set.name, songs: set.songs, categories: [...new Set(set.songs.flatMap((s) => s.categories))], createdAt: set.createdAt, updatedAt: set.createdAt };
    const order = makeCallOrder(pool, randomSeed());
    // The DJ console arranges the songs for the first-bingo target (its Game plan), counting the cards in play.
    const rounds = cleanPlan(plan);
    const first = rounds[0];
    const game: Game = {
      id: uid(), name, createdAt: Date.now(), pool, cardSetId: set.id, settings: clip, callOrder: order, calls: [],
      rounds: [{ patternId: first.patternId, customMask: first.patternId === 'custom' ? first.customMask ?? [] : undefined, winners: [], startCall: 0 }],
      roundPlan: rounds, status: 'setup',
      ...(tablesOn && tableSize ? { tables: { size: tableSize } } : {}),
      ...(tune && aim > 0 ? { firstBingoAt: aim } : {}),
    };
    // The next game starts with the same plan.
    void Promise.all([saveGame(game), setSetting('roundPlan', rounds)]).then(() => nav(`/console/${game.id}`));
  };

  const connected = useSpotify((s) => s.connected);
  const hasClientId = useSpotify((s) => !!s.clientId);
  const reconnectSoon = connected && (daysUntilReconnect() ?? 999) <= 14;
  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      {reconnectSoon && <ReconnectNote />}
      {!connected && !hasClientId && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-deck-a/40 bg-deck-a/10 px-4 py-3">
          <p className="flex-1">To play music automatically, connect your own Spotify Premium account — it takes about 5 minutes the first time, then this browser remembers it. No Spotify? Use YouTube / YouTube Music, or play songs yourself from any app.</p>
          <Link to="/settings" className="btn btn-a">Set up music</Link>
        </div>
      )}
      {sets && sets.length === 0 && games.length === 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-deck-b/50 bg-deck-b/10 px-4 py-3" data-testid="tutorial-banner">
          <p className="flex-1"><strong>New to Music Bingo?</strong> The tutorial gets your first game ready in about 10 minutes — or try a practice game first.</p>
          <Link to="/tutorial" className="btn btn-b">Start the tutorial</Link>
        </div>
      )}
      <section className="relative mb-8 overflow-hidden rounded-3xl border border-rail p-8 md:p-12">
        <div className="pointer-events-none absolute -right-20 -top-28 size-96 rounded-full" style={{ background: 'repeating-radial-gradient(circle, #1a1238 0 3px, #120b2a 3px 6px)', boxShadow: '0 0 120px -20px var(--color-deck-b)' }} />
        <h1 className="relative font-display text-5xl leading-none md:text-7xl"><span className="text-deck-a glow-a">Drop</span><br /><span className="text-deck-b glow-b">the beat.</span></h1>
        <p className="relative mt-4 max-w-md text-lg text-dim">Build a playlist, print the cards, and run the game from one screen.</p>
        <button type="button" className="btn btn-b relative mt-6 px-5 py-2.5 text-lg" onClick={() => setQuick(true)}>⚡ Quick game</button>
        <p className="relative mt-1 text-sm text-dim">Crowd request? Pick a theme or artist and play in under a minute.</p>
        <div className="relative mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link to="/join" className="text-deck-a underline">Playing along? Join a game →</Link>
          <Link to="/tutorial" className="text-deck-a underline">New here? Take the tutorial →</Link>
        </div>
        <div className="relative mt-6 flex flex-wrap gap-2 text-sm">
          <Link to="/pools" className="chip">1 · Make a playlist</Link>
          <Link to="/designer" className="chip">2 · Print cards</Link>
          <span className="chip border-deck-b text-deck-b">3 · Start a game</span>
        </div>
      </section>

      {games.length > 0 && (
        <section className="mb-8" aria-labelledby="resume-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="resume-heading" className="text-lg font-bold">Pick up where you left off</h2>
            <button type="button" className="btn text-sm"
              onClick={async () => {
                if (!confirm(`End all ${games.length} unfinished games? They stay in History.`)) return;
                await Promise.all(games.map((g) => saveGame({ ...g, status: 'finished' })));
                setGames([]);
              }}>Clear all</button>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <li key={g.id} className="relative">
                <Link to={`/console/${g.id}`} className="panel block p-4 pr-12 hover:border-deck-a">
                  <div className="font-semibold">{g.name}</div>
                  <div className="text-sm text-dim">{liveCalls(g).length} of {g.callOrder.length} songs played · round {g.rounds.length}</div>
                </Link>
                <button type="button" aria-label={`Clear ${g.name}`} title="End this game (it stays in History)"
                  className="absolute right-2 top-2 rounded px-2 py-1 text-dim hover:text-deck-b"
                  onClick={async () => { await saveGame({ ...g, status: 'finished' }); setGames((gs) => gs.filter((x) => x.id !== g.id)); }}>✕</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel p-5 md:p-6">
        <h2 className="mb-4 text-xl font-bold">Start a game</h2>
        {sets && sets.length === 0 ? (
          <p className="text-dim">You need printed cards first. <Link to="/designer" className="text-deck-a underline">Make cards</Link></p>
        ) : (
          <div className="grid gap-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Game name"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label="Card set" hint={set ? `${set.cards.length} cards · ${songCount} songs` : undefined}>
                <select value={setId} onChange={(e) => setSetId(e.target.value)}>
                  {sets?.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.cards.length} cards)</option>)}
                </select>
              </Field>
            </div>
            <fieldset className="grid max-w-2xl gap-2">
              <legend className="label mb-1">How people play</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <label className="flex items-start gap-2"><input type="radio" name="how" className="mt-1" checked={!tablesOn} onChange={() => setHow('cards')} />
                  <span><strong>Cards</strong> <span className="text-sm text-dim">— paper cards and phones</span></span></label>
                <label className="flex items-start gap-2"><input type="radio" name="how" className="mt-1" checked={tablesOn} disabled={!online} onChange={() => setHow('tables')} />
                  <span><strong>Table vs Table</strong> <span className="text-sm text-dim">— phones in teams of up to 6, one shared board per table</span></span></label>
              </div>
              {!online && <span className="text-xs text-dim">Table vs Table needs the internet — phones play over live play.</span>}
              {tablesOn && (
                <fieldset className="mt-1 grid gap-1">
                  <legend className="label mb-1">Board size</legend>
                  <div className="flex flex-wrap gap-4">
                    {TABLE_SIZES.map((n) => (
                      <label key={n} className="flex items-center gap-2"><input type="radio" name="board" checked={tableSize === n} disabled={!!sizeProblems[n]} onChange={() => setBoardSize(n)} />{`${n}×${n}`}</label>
                    ))}
                  </div>
                  {TABLE_SIZES.map((n) => sizeProblems[n] && <span key={n} className="text-xs text-dim">{sizeProblems[n]}</span>)}
                  <span className="text-xs text-dim">Every table shares one board drawn from the whole playlist. No paper cards — phones join with the QR code.</span>
                </fieldset>
              )}
            </fieldset>
            <fieldset className="grid max-w-2xl gap-2">
              <legend className="label mb-1">Rounds</legend>
              <RoundPlanEditor plan={plan} onChange={setPlan} size={size} from={0} />
              <span className="text-xs text-dim">From round 2, <em>Keep marks</em> carries on with the same cards; <em>Clear cards</em> gives everyone a fresh card and every song can play again. You can change the rounds to come on the DJ screen.</span>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2"><input type="checkbox" checked={tune} onChange={(e) => setTune(e.target.checked)} /> Aim for the first bingo around song</label>
              <NumberInput aria-label="First bingo around song" value={aim} min={1} max={songCount || 999} onChange={setAim} />
              <span className="text-xs text-dim">{tablesOn ? 'You can change this in the DJ screen’s Game plan.' : 'You can change this, and say which paper cards are handed out, in the DJ screen’s Game plan.'}</span>
            </div>
            <div>
              <button type="button" className="text-sm text-dim underline" onClick={() => setShowClip(!showClip)} aria-expanded={showClip}>Clip and break settings ({clip.clipSec}s clips, {clip.gapSec}s breaks)</button>
              {showClip && <div className="mt-3"><ClipSettingsPanel value={clip} onChange={setClip} /></div>}
            </div>
            {set?.songs && (
              <div className="rounded-xl border border-rail p-3">
                <Readiness songs={withLatestFiles(set.songs, liveSongs)} fileIds={fileIds} online={online} />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button type="button" className="btn" onClick={() => setPrep(true)}>Get ready for offline</button>
                  <p className="flex-1 text-xs text-dim">No internet at the venue? This links every song to your music, evens out the volume and saves the album art.</p>
                </div>
              </div>
            )}
            <div><button type="button" className="btn btn-b px-6 py-3 text-lg" disabled={!set?.songs || (tablesOn && !tableSize)} onClick={start}>Open the DJ console</button></div>
          </div>
        )}
      </section>
      {quick && <QuickGame onClose={() => setQuick(false)} />}
      {prep && set && <OfflinePrepDialog set={set} onLinked={() => void reloadLinks()} onClose={() => { setPrep(false); void reloadLinks(); }} />}
    </main>
  );
}
