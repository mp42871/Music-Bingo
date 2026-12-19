import { validatePool } from './cards';
import { setPool } from './claim';
import type { CardLayout, CardSet, Game } from './types';

/** Table vs Table: board sizes, and the most tables in a game and phones at a table. */
export const TABLE_SIZES = [6, 7] as const;
export const MAX_TABLES = 100;
export const TABLE_SEATS = 6;

/** A table's board: the card set's look at 6×6 or 7×7, drawing from the whole playlist (column headers don't carry over). */
export function tableLayout(layout: CardLayout, size: 6 | 7): CardLayout {
  return { ...layout, size, headerMode: 'theme', themeCategory: undefined, columnCategories: [] };
}

/** The card set a Table vs Table game plays with: the same songs and seed, boards of `size`, and no printed cards. */
export function tableSet(set: CardSet, size: 6 | 7): CardSet {
  return { ...set, layout: tableLayout(set.layout, size), cards: [] };
}

/** The card set a game plays with: the card set itself, or its table boards in a Table vs Table game. */
export function gameCardSet(set: CardSet, game: Pick<Game, 'tables'>): CardSet {
  return game.tables ? tableSet(set, game.tables.size) : set;
}

/** Why a card set can't fill boards of this size (null when it can). */
export function tableSizeProblem(set: CardSet, size: 6 | 7): string | null {
  const layout = tableLayout(set.layout, size);
  const { available, needed } = validatePool(setPool(set), layout).columns[0];
  if (available >= needed) return null;
  const unit = layout.cellContent === 'artistBingo' ? 'artists' : 'songs';
  return `${size}×${size} needs ${needed} ${unit} — this card set has ${available}.`;
}
