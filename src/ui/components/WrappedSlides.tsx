import { awardNames, type Wrapped } from '../../core/wrapped';

/** Bingo Wrapped on the players' screen: a title slide, then one slide per award. */
export const TITLE_MS = 4000;
export const AWARD_MS = 6000;

/** How long the slides still have to run (0 when they're over, or there are no awards). */
export function wrappedLeft(w: Wrapped, now: number): number {
  if (!w.awards.length) return 0;
  return Math.max(0, w.at + TITLE_MS + AWARD_MS * w.awards.length - now);
}

export function WrappedSlides({ wrapped, now }: { wrapped: Wrapped; now: number }) {
  const elapsed = Math.max(0, now - wrapped.at);
  const i = elapsed < TITLE_MS ? -1 : Math.min(wrapped.awards.length - 1, Math.floor((elapsed - TITLE_MS) / AWARD_MS));
  const a = i >= 0 ? wrapped.awards[i] : null;
  return (
    <div data-testid="audience-wrapped" className="relative flex flex-col items-center gap-6">
      <style>{'@keyframes wrapped-in { from { opacity: 0; transform: translateY(1.5rem) scale(.96) } to { opacity: 1; transform: none } }'}</style>
      {/* A new key on each slide replays the entrance. */}
      <div key={i} className="flex flex-col items-center gap-6" style={{ animation: 'wrapped-in .6s ease-out both' }}>
        {!a ? (
          <>
            <div className="font-display text-[7rem] leading-none md:text-[10rem]"><span className="text-deck-a glow-a">Bingo</span> <span className="text-deck-b glow-b">Wrapped</span></div>
            <div className="text-4xl text-dim">Tonight’s awards</div>
          </>
        ) : (
          <>
            <div className="text-[8rem] leading-none" aria-hidden>{a.emoji}</div>
            <div className="chip px-6 py-2 text-3xl font-semibold">{a.title}</div>
            <div className="font-display text-[5.5rem] leading-tight text-deck-a glow-a">{awardNames(a)}</div>
            <div className="text-4xl">{a.detail}</div>
          </>
        )}
      </div>
      <div className="mt-4 flex gap-3" aria-hidden>
        {[-1, ...wrapped.awards.map((_, n) => n)].map((n) => (
          <span key={n} className={`size-3 rounded-full ${n === i ? 'bg-deck-a' : 'bg-rail'}`} />
        ))}
      </div>
    </div>
  );
}
