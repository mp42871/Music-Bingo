import type { Game, Round, Winner } from './types';

/** Adds (or updates) a winner in the current round. */
export function withWinner(game: Game, w: Winner): Game {
  const last = game.rounds.length - 1;
  if (last < 0) return game;
  const rounds = game.rounds.map((r, i) => (i === last ? {
    ...r,
    winners: [...r.winners.filter((x) => x.cardNumber !== w.cardNumber), w],
    ...(r.removedWinners?.includes(w.cardNumber) ? { removedWinners: r.removedWinners.filter((n) => n !== w.cardNumber) } : {}),
  } : r));
  return { ...game, rounds };
}

/** Takes a winner off the current round (a wrong tap). Remembered, so another tab can't bring it back. */
export function withoutWinner(game: Game, cardNumber: number): Game {
  const last = game.rounds.length - 1;
  if (last < 0) return game;
  const rounds = game.rounds.map((r, i) => (i === last ? {
    ...r,
    winners: r.winners.filter((x) => x.cardNumber !== cardNumber),
    removedWinners: [...new Set([...(r.removedWinners ?? []), cardNumber])],
  } : r));
  return { ...game, rounds };
}

/**
 * Keeps winners recorded elsewhere (the Check page in another tab) when the DJ console saves its copy:
 * every round keeps its own winners plus the other copy's, minus any the console removed on purpose.
 */
export function mergeWinners(mine: Game, theirs: Game): Game {
  let changed = false;
  const rounds: Round[] = mine.rounds.map((r, i) => {
    const t = theirs.rounds[i];
    if (!t || t.patternId !== r.patternId || t.startCall !== r.startCall) return r;
    const removed = new Set(r.removedWinners ?? []);
    const have = new Set(r.winners.map((w) => w.cardNumber));
    const extra = t.winners.filter((w) => !have.has(w.cardNumber) && !removed.has(w.cardNumber));
    if (!extra.length) return r;
    changed = true;
    return { ...r, winners: [...r.winners, ...extra] };
  });
  return changed ? { ...mine, rounds } : mine;
}
