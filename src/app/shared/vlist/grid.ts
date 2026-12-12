/** How many cards of at least `minCard` px fit next to each other. */
export function gridColumns(width: number, minCard: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap) / (minCard + gap)));
}

export function cardWidth(width: number, columns: number, gap: number): number {
  return (width - gap * (columns - 1)) / columns;
}

/** Grid rows are chunks of `columns` titles: one virtual item per row, not lanes. */
export function rowSlice<T>(items: readonly T[], row: number, columns: number): T[] {
  return items.slice(row * columns, row * columns + columns);
}
