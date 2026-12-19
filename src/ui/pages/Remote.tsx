import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { joinBackendFor } from '../../live/config';
import { HELLO_MS, STALE_MS, type RemoteCmd, type RemoteLink, type RemoteReply, type RemoteState } from '../../live/remote';
import { formatTime } from '../../core/io';
import { Icon, P } from '../console/Transport';

const cardNo = (n: number) => `#${String(n).padStart(4, '0')}`;
const newId = () => Math.random().toString(36).slice(2, 10);

const PHASE: Record<RemoteState['phase'], string> = {
  idle: 'Ready — press Play to start', loading: 'Starting…', playing: 'Now playing', paused: 'Paused',
  manual: 'Play it yourself, then tap Played', gap: 'Break', done: 'All songs played',
};

/** Keep the phone awake while the remote is open, where the browser allows it. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const get = async () => { try { lock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { /* not allowed here */ } };
    void get();
    const onVis = () => { if (document.visibilityState === 'visible') void get(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); void lock?.release().catch(() => {}); };
  }, []);
}

/** The host's phone as a remote for the DJ screen (opened from the QR code on the DJ screen). */
export default function Remote() {
  const { secret = '' } = useParams();
  const [params] = useSearchParams();
  const p = params.get('p');
  const [state, setState] = useState<RemoteState | null>(null);
  const [gotAt, setGotAt] = useState(0);
  const [ended, setEnded] = useState<'finished' | 'replaced' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shownSong, setShownSong] = useState<string | null>(null);
  const [cardText, setCardText] = useState('');
  const [checking, setChecking] = useState<{ id: string; card: number } | null>(null);
  const [answer, setAnswer] = useState<Extract<RemoteReply, { kind: 'check' }> | null>(null);
  const [name, setName] = useState('');
  const [recorded, setRecorded] = useState<{ ok: boolean; text: string } | null>(null);
  const linkRef = useRef<RemoteLink | null>(null);
  const mine = useRef(new Set<string>());
  const openedAt = useRef(Date.now());
  useWakeLock();

  useEffect(() => {
    let dead = false;
    let link: RemoteLink | null = null;
    let hello: ReturnType<typeof setInterval> | undefined;
    void joinBackendFor(p).then((backend) => {
      if (dead) return;
      if (!backend) { setProblem('This remote link is incomplete — scan the QR code on the DJ screen again.'); return; }
      link = backend.remote(secret, (m) => {
        if (dead || !m) return;
        if (m.k === 'state') { setState(m.state); setGotAt(Date.now()); }
        else if (m.k === 'ended') { setEnded(m.why); setGotAt(Date.now()); }
        else if (m.k === 'reply' && mine.current.has(m.reply.id)) {
          const r = m.reply;
          if (r.kind === 'check') { setAnswer(r); setChecking(null); }
          else setRecorded({ ok: r.ok, text: r.message });
        }
      }, (ok) => setProblem(ok ? null : 'Can’t reach the live-play service. Check this phone’s internet.'));
      linkRef.current = link;
      const sayHello = () => link?.send({ k: 'cmd', cmd: { t: 'hello' } });
      sayHello();
      hello = setInterval(sayHello, HELLO_MS);
    });
    return () => { dead = true; clearInterval(hello); link?.close(); linkRef.current = null; };
  }, [secret, p]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);

  const send = (cmd: RemoteCmd) => linkRef.current?.send({ k: 'cmd', cmd });
  const check = (card: number, who = '') => {
    const id = newId();
    mine.current.add(id);
    setChecking({ id, card }); setAnswer(null); setRecorded(null); setName(who);
    send({ t: 'check', id, card });
  };
  const onCheck = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(cardText.replace(/\D/g, ''));
    if (cardText.trim() && Number.isInteger(n)) check(n);
  };
  const record = () => {
    if (!answer) return;
    const id = newId();
    mine.current.add(id);
    const who = name.trim();
    send({ t: 'record', id, card: answer.card, ...(who ? { name: who } : {}) });
  };

  if (ended) {
    return (
      <main className="mx-auto max-w-md p-6 text-lg">
        <div role="status" className="rounded-2xl border-2 border-peak bg-peak/10 p-4 text-center">
          {ended === 'finished'
            ? <><div className="font-display text-3xl">This game has ended.</div><p className="mt-1">Thanks for hosting! You can close this page.</p></>
            : <><div className="font-display text-2xl">Remote switched off</div><p className="mt-1">This remote was switched off on the DJ screen. Scan the new QR code there to carry on.</p></>}
        </div>
      </main>
    );
  }

  const quietMs = now - (gotAt || openedAt.current);
  const stale = quietMs > STALE_MS;
  const songKey = state?.song ? `${state.callNumber}|${state.song.title}|${state.song.artist}` : '';
  const covered = !!state?.hidden && shownSong !== songKey;
  const left = state && state.leftMs !== null ? Math.max(0, state.leftMs - (state.ticking ? Math.max(0, now - gotAt) : 0)) : null;
  const playing = state?.phase === 'playing' || state?.phase === 'loading';
  const manual = state?.phase === 'manual';
  const btn = 'grid size-12 shrink-0 place-items-center rounded-full border border-rail bg-booth-2 active:border-deck-a disabled:opacity-40';
  const wide = 'btn flex-1 justify-center py-3 disabled:opacity-40';

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-3 p-3 pb-8">
      <div className="flex items-center gap-2 px-1 pt-2 text-sm text-dim">
        <span>📱 DJ remote</span>
        <span className={`ml-auto flex items-center gap-1 ${state && !stale ? 'text-ok' : 'text-peak'}`}>
          <span aria-hidden className={`inline-block size-2 rounded-full ${state && !stale ? 'bg-ok' : 'bg-peak'}`} />
          {state && !stale ? 'Connected' : state ? 'No contact' : 'Connecting…'}
        </span>
      </div>
      {problem && <div role="alert" className="rounded-xl border border-deck-b/60 bg-deck-b/10 px-3 py-2">{problem}</div>}
      {!problem && stale && (
        <div role="alert" className="rounded-xl border border-peak/60 bg-peak/10 px-3 py-2">
          No contact with the DJ screen for {Math.round(quietMs / 1000)} s. Is it still open and online?
        </div>
      )}
      {!state ? (
        <p className="p-4 text-dim">Connecting to the DJ screen… Keep the game open on the computer.</p>
      ) : (
        <>
          <header className="px-1">
            <h1 className="font-display text-2xl leading-tight">{state.title}</h1>
            <div className="flex flex-wrap gap-x-3 text-sm text-dim">
              <span>Round {state.round} · {state.pattern}</span>
              <span>{`Song ${state.callNumber} of ${state.total}`}</span>
            </div>
          </header>

          <section className="panel p-4" aria-label="Now playing">
            <div className="text-xs uppercase tracking-wide text-dim">{state.phase === 'paused' && state.inBreak ? 'Paused during the break' : PHASE[state.phase]}</div>
            {state.song && (covered ? (
              <button type="button" aria-label="Tap to show the song" onClick={() => setShownSong(songKey)}
                className="mt-1 w-full rounded-lg border border-dashed border-rail px-3 py-3 text-left text-dim">🙈 Hidden on the DJ screen — tap to show</button>
            ) : (
              <div className="mt-1">
                <div className="text-xl font-semibold leading-snug">{state.song.title}</div>
                <div className="text-dim">{state.song.artist}</div>
              </div>
            ))}
            {left !== null && state.phase !== 'done' && state.phase !== 'idle' && (
              <div className="mt-2"><span className="font-display text-3xl tabular-nums text-deck-a">{formatTime(left)}</span> <span className="text-dim">{state.inBreak ? 'until the next song' : 'left'}</span></div>
            )}
          </section>

          <section aria-label="Music controls" className="panel flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <button type="button" className={btn} aria-label="Previous song" onClick={() => send({ t: 'prev' })}><Icon d={P.prev} label="Previous" /></button>
              <button type="button" className={btn} aria-label="Back 10 seconds" onClick={() => send({ t: 'seek', ms: -10000 })}><Icon d={P.back} label="Back 10 seconds" /></button>
              <button type="button" onClick={() => send({ t: 'toggle' })} aria-label={manual ? 'Played' : playing ? 'Pause' : 'Play'}
                className="grid size-16 shrink-0 place-items-center rounded-full bg-deck-b text-on-b shadow-[0_0_30px_-5px_var(--color-deck-b)]">
                {manual ? <span className="text-sm font-bold">✓ Played</span> : <Icon d={playing ? P.pause : P.play} label={playing ? 'Pause' : 'Play'} />}
              </button>
              <button type="button" className={btn} aria-label="Forward 10 seconds" onClick={() => send({ t: 'seek', ms: 10000 })}><Icon d={P.fwd} label="Forward 10 seconds" /></button>
              <button type="button" className={btn} aria-label="Next song" onClick={() => send({ t: 'next' })}><Icon d={P.next} label="Next" /></button>
            </div>
            <div className="flex gap-2">
              <button type="button" className={wide} onClick={() => send({ t: 'replay' })}><span aria-hidden>↺</span> Replay last song</button>
              <button type="button" className={`${wide} ${state.ducked ? 'border-peak text-peak' : ''}`} aria-pressed={state.ducked} onClick={() => send({ t: 'duck' })}><span aria-hidden>🎤</span> Talk over</button>
            </div>
            <button type="button" className={wide} disabled={!state.song || state.hints.shown >= state.hints.max} onClick={() => send({ t: 'hint' })}>
              <span aria-hidden>💡</span> {`Give a hint (${state.hints.shown}/${state.hints.max})`}
            </button>
            <div className="flex items-center gap-2">
              <button type="button" className={btn} aria-label="Volume down" onClick={() => send({ t: 'volume', delta: -5 })}><span aria-hidden className="text-2xl">−</span></button>
              <span className="w-16 text-center tabular-nums" aria-label="Volume">{state.muted ? 'Muted' : `${state.volume}%`}</span>
              <button type="button" className={btn} aria-label="Volume up" onClick={() => send({ t: 'volume', delta: 5 })}><span aria-hidden className="text-2xl">+</span></button>
              <button type="button" className={`${btn} ml-auto ${state.muted ? 'border-deck-b text-deck-b' : ''}`} aria-pressed={state.muted}
                aria-label={state.muted ? 'Unmute' : 'Mute'} onClick={() => send({ t: 'mute' })}><Icon d={state.muted ? P.mute : P.vol} label="Mute" /></button>
            </div>
          </section>

          {state.claims.length > 0 && (
            <section aria-label="BINGO calls" className="panel flex flex-col gap-2 p-4">
              <h2 className="font-bold">BINGO calls from phones</h2>
              {state.claims.map((c) => (
                <div key={c.id} className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2 ${c.valid ? 'border-ok bg-ok/10' : 'border-deck-b bg-deck-b/10'}`}>
                  <span className="flex-1 text-sm">{`${c.name || 'A player'} · ${cardNo(c.cardNumber)} — `}<strong className={c.valid ? 'text-ok' : 'text-deck-b'}>{c.valid ? 'VALID ✓' : 'NOT YET'}</strong></span>
                  <button type="button" className="btn text-sm" aria-label={`Check card ${cardNo(c.cardNumber)}`} onClick={() => check(c.cardNumber, c.name)}>Check</button>
                  <button type="button" className="btn text-sm" aria-label="Dismiss claim" onClick={() => send({ t: 'dismiss', claim: c.id })}>✕</button>
                </div>
              ))}
            </section>
          )}

          <section aria-label="Check a card" className="panel flex flex-col gap-3 p-4">
            <h2 className="font-bold">Check a card</h2>
            <form className="flex gap-2" onSubmit={onCheck}>
              <input aria-label="Card number" inputMode="numeric" pattern="[0-9#]*" placeholder="Card number" value={cardText}
                onChange={(e) => setCardText(e.target.value)} className="min-w-0 flex-1 text-lg" />
              <button type="submit" className="btn btn-b px-5">Check</button>
            </form>
            {checking && <p className="text-dim">Checking card {cardNo(checking.card)}… the music is paused.</p>}
            {answer && !answer.found && <p className="text-deck-b">Card {cardNo(answer.card)} isn’t in this game.</p>}
            {answer?.found && (
              <div className={`rounded-xl border-2 p-3 ${answer.valid ? 'border-ok bg-ok/10' : 'border-deck-b bg-deck-b/10'}`}>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-xl">{cardNo(answer.card)}</span>
                  <strong className={`text-xl ${answer.valid ? 'text-ok' : 'text-deck-b'}`}>{answer.valid ? 'VALID ✓' : 'NOT YET'}</strong>
                </div>
                {answer.valid
                  ? <p className="text-sm">{answer.atCall ? `Bingo on song ${answer.atCall}${answer.song ? `: ${answer.song}` : ''}` : 'Bingo before any songs were played'}</p>
                  : <p className="text-sm">This card needs {answer.missing} more.</p>}
                {answer.valid && (
                  <div className="mt-3 flex gap-2">
                    <input aria-label="Winner’s name" placeholder="Name (optional)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
                    <button type="button" className="btn btn-a" onClick={record}>Record winner</button>
                  </div>
                )}
              </div>
            )}
            {recorded && <p role="status" className={recorded.ok ? 'text-ok' : 'text-deck-b'}>{recorded.text}</p>}
            <p className="text-xs text-dim">Checking pauses the music. Press Play when you’re ready to carry on.</p>
          </section>

          {state.winners.length > 0 && (
            <section aria-label="Winners this round" className="flex flex-wrap gap-2 px-1">
              {state.winners.map((w) => <span key={w.cardNumber} className="chip text-peak">🏆 {cardNo(w.cardNumber)}{w.name ? ` ${w.name}` : ''}</span>)}
            </section>
          )}
          {state.winners.length > 0 && state.next && (
            <button type="button" className="btn btn-b w-full py-4 text-lg" onClick={() => send({ t: 'nextRound' })}>
              {`Start round ${state.round + 1}: ${state.next}`}
            </button>
          )}
        </>
      )}
    </main>
  );
}
