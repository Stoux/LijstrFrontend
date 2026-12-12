import { Injectable } from '@angular/core';

export type ListKey = number | string | bigint;

/** Where the list was: the first visible row and how far its top sat from the viewport top. */
export interface ListAnchor {
  key: ListKey;
  index: number;
  delta: number;
}

export interface ListPlace extends ListAnchor {
  /** Layout + sort + filters + pins: a different view starts at the top. */
  viewKey: string;
  scrollLeft: number;
}

/** Scroll places of lists the user navigated away from, for the way back. */
@Injectable({ providedIn: 'root' })
export class ListMemory {
  private readonly places = new Map<string, ListPlace>();

  save(id: string, place: ListPlace): void {
    this.places.set(id, place);
  }

  take(id: string, viewKey: string): ListPlace | undefined {
    const place = this.places.get(id);
    this.places.delete(id);
    return place?.viewKey === viewKey ? place : undefined;
  }
}
