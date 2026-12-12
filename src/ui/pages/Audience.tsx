import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { openChannel, type AudienceMessage } from '../../game/broadcast';
import { QR } from '../components/QR';
import { formatTime } from '../../core/io';
import { MAX_PHONE_URL } from '../components/JoinQr';

/** Width the players' screen is laid out at; it is then scaled to fill any window without scrolling. */
const DESIGN_WIDTH = 1280;

/** Lays its content out at a fixed width, then scales it to fit the window exactly (no scrollbars). */
function FitToWindow({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const h = el.offsetHeight;
      if (!h) return;
      const margin = 0.96; // a little breathing room at the edges
      setScale(Math.min((window.innerWidth * margin) / DESIGN_WIDTH, (window.innerHeight * margin) / h));
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro?.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  return (
    <div ref={box} data-testid="audience-fit" className="absolute left-1/2 top-1/2 flex flex-col items-center"
      style={{ width: DESIGN_WIDTH, transform: `translate(-50%, -50%) scale(${scale})`, transformOrigin: 'center center' }}>
      {children}
    </div>
  );
}

export default function Audience() {
  const [m, setM] = useState<AudienceMessage | null>(null);
  const [got, setGot] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const ch = openChannel();
    if (!ch) return;
    ch.onmessage = (e) => { if (e.data?.type === 'state') { setM(e.data); setGot(Date.now()); setNow(Date.now()); } };
    ch.postMessage({ type: 'hello' }); // ask the console for the current state
    return () => ch.close();
  }, []);

  // Count down here between the console's updates, so the clock keeps moving even if they come slowly.
  const ticking = m?.phase === 'playing' || m?.phase === 'gap';
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [ticking]);
  const since = Math.max(0, now - got);
  const playing = m?.phase === 'playing';
  const clipLeft = m ? Math.max(0, m.clipMs - m.clipElapsedMs - (playing ? since : 0)) : 0;
  const gapLeft = m?.phase === 'gap' ? Math.max(0, m.gapRemainingMs - since) : 0;
  const gap = m?.phase === 'gap' && m.gapRemainingMs > 0;
  return (
    <main className="fixed inset-0 overflow-hidden text-center">
      <div className="pointer-events-none absolute inset-0 opacity-60" style={{ background: 'radial-gradient(60% 50% at 50% 110%, rgb(255 62 165 / .35), transparent), radial-gradient(50% 40% at 50% -10%, rgb(45 226 255 / .25), transparent)' }} />
      <FitToWindow>
      {!m ? (
        <div className="relative">
          <div className="font-display text-6xl"><span className="text-deck-a glow-a">Music</span> <span className="text-deck-b glow-b">Bingo</span></div>
          <p className="mt-4 text-xl text-dim">Waiting for the DJ…</p>
        </div>
      ) : m.ended ? (
        <div data-testid="audience-game-over" className="relative flex flex-col items-center gap-6">
          <div className="font-display text-[6rem] leading-none md:text-[9rem]"><span className="text-deck-a glow-a">Game</span> <span className="text-deck-b glow-b">over!</span></div>
          <div className="text-4xl">Thanks for playing {m.title}</div>
          <div className="text-2xl text-dim">{m.callNumber} songs played{m.totalWinners ? ` · ${m.totalWinners} winner${m.totalWinners === 1 ? '' : 's'}` : ''}</div>
          <div className="mt-6 text-2xl text-dim">Stay tuned — the next game’s join code will appear here.</div>
        </div>
      ) : (
        <div className="relative flex w-full max-w-6xl flex-col items-center gap-8">
          <div className="font-display text-4xl md:text-5xl">{m.title}</div>
          {m.pattern && <div className="chip px-5 py-2 text-xl">Round {m.round || 1} · Playing for: <strong className="ml-1 text-deck-a">{m.pattern}</strong></div>}
          <div className="flex items-end justify-center gap-2" aria-hidden style={{ height: '7rem' }}>
            {Array.from({ length: 24 }, (_, i) => (
              <span key={i} className="w-3 rounded-t bg-gradient-to-t from-deck-b to-deck-a"
                style={{ height: playing ? undefined : '0.5rem', animation: playing ? `eq 0.${5 + (i % 5)}s ease-in-out ${(i % 7) / 10}s infinite alternate` : 'none' }} />
            ))}
          </div>
          <div className={`font-display leading-none tabular-nums ${m.hints?.length || m.shown ? 'text-[6rem] md:text-[8rem]' : 'text-[9rem] md:text-[12rem]'}`}>{m.callNumber || '–'}</div>
          <div className="text-2xl text-dim">song {m.callNumber} of {m.total}</div>
          {playing && (
            <div data-testid="audience-countdown" className="flex items-baseline gap-3">
              <span className="font-display text-6xl tabular-nums text-deck-a">{formatTime(clipLeft)}</span>
              <span className="text-2xl text-dim">left in this song</span>
            </div>
          )}
          {!m.revealed && m.shown && (m.shown.title || m.shown.artist) && (
            <div data-testid="audience-shown" className="rounded-2xl border border-rail bg-booth/80 px-8 py-5 text-center">
              {m.shown.title && <div className="text-5xl font-bold">{m.shown.title}</div>}
              {m.shown.artist && <div className={m.shown.title ? 'text-3xl text-dim' : 'text-5xl font-bold'}>{m.shown.artist}</div>}
            </div>
          )}
          {!m.revealed && m.hints && m.hints.length > 0 && (
            <div data-testid="audience-hints" className="flex flex-col items-center gap-2">
              <div className="chip px-4 py-1 text-lg text-peak">💡 Hint{m.hints.length > 1 ? 's' : ''}</div>
              {m.hints.map((h, i) => <div key={i} className="font-mono text-3xl md:text-4xl" style={{ letterSpacing: '0.06em' }}>{h}</div>)}
            </div>
          )}
          {gap && <div className="font-display text-4xl text-peak">Next song in {Math.max(1, Math.ceil(gapLeft / 1000))}</div>}
          {m.revealed && (
            <div className="flex items-center gap-6 rounded-2xl border border-rail bg-booth/80 px-8 py-5">
              {m.revealed.art && <img src={m.revealed.art} alt="" className="size-28 rounded-xl" />}
              <div className="text-left"><div className="text-4xl font-bold">{m.revealed.title}</div><div className="text-2xl text-dim">{m.revealed.artist}</div></div>
            </div>
          )}
          {m.showQr && m.live && (
            <div className="flex flex-wrap items-center justify-center gap-6 rounded-2xl bg-white p-5 text-[#111]">
              <QR text={m.live.joinUrl} size={500} className="size-48" />
              <div className="text-left">
                <div className="text-2xl font-bold">Play on your phone</div>
                <div className="text-xl">{m.live.site ? <>Scan, or type <strong>{`${m.live.site}/join`}</strong></> : 'Scan the code with your phone camera'}</div>
                <div className="mt-1 text-lg">Game code</div>
                <div className="font-display text-6xl tracking-widest">{m.live.code}</div>
              </div>
            </div>
          )}
          {m.showQr && !m.live && m.phoneUrl && m.phoneUrl.length <= MAX_PHONE_URL && (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-4 text-[#111]">
              <QR text={m.phoneUrl} size={1200} className="aspect-square h-auto w-[620px] [image-rendering:pixelated]" />
              <div className="text-3xl font-bold">Scan to get your card</div>
            </div>
          )}
        </div>
      )}
      </FitToWindow>
      <style>{'@keyframes eq { from { height: .6rem } to { height: 7rem } }'}</style>
    </main>
  );
}
