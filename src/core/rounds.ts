import type { Call, Game, PlannedRound, Round } from './types';

/**
 * Where the songs that count start: the latest clear-card round brought every song back,
 * so only calls from its start count (0 when no round cleared the cards).
 */
export function segmentStart(g: Pick<Game, 'rounds'>): number {
  for (let i = g.rounds.length - 1; i >= 0; i--) if (g.rounds[i].clear) return g.rounds[i].startCall;
  return 0;
}

/** The songs played that count now (since the latest clear-card round). */
export function liveCalls(g: Pick<Game, 'rounds' | 'calls'>): Call[] {
  return g.calls.slice(segmentStart(g));
}

/** A song number counted within the current rounds, as a number from the start of the game. */
export function absoluteCall(g: Pick<Game, 'rounds'>, rel: number): number {
  return segmentStart(g) + rel;
}

/** The planned round that comes next, if any. */
export function nextPlanned(g: Game): PlannedRound | null {
  return g.roundPlan?.[g.rounds.length] ?? null;
}

/** A played round as a plan entry. */
export function planned(r: Round): PlannedRound {
  return { patternId: r.patternId, ...(r.customMask ? { customMask: r.customMask } : {}), ...(r.clear ? { clear: true } : {}) };
}

/** The plan with rounds already played as played, `index` set to `entry`, and later entries kept. */
export function withPlanned(plan: PlannedRound[] | undefined, rounds: Round[], index: number, entry: PlannedRound): PlannedRound[] {
  const out = [...rounds.map(planned), ...(plan ?? []).slice(rounds.length)];
  out[index] = entry;
  return out.filter(Boolean);
}
