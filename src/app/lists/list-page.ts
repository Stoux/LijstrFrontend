import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  resource,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowDown,
  lucideArrowUp,
  lucideGripVertical,
  lucideLayoutGrid,
  lucideList,
  lucidePencil,
  lucidePlus,
  lucideShare2,
  lucideTrash2,
  lucideX,
} from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { search } from '../core/api/fn/films/search';
import { addListItem } from '../core/api/fn/lists/add-list-item';
import { deleteList } from '../core/api/fn/lists/delete-list';
import { getList } from '../core/api/fn/lists/get-list';
import { removeListItem } from '../core/api/fn/lists/remove-list-item';
import { reorderList } from '../core/api/fn/lists/reorder-list';
import { updateList } from '../core/api/fn/lists/update-list';
import { updateListItem } from '../core/api/fn/lists/update-list-item';
import type { ListDetail, ListItem, TitleHit } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { Notifier } from '../core/notify/notifier';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { listContext } from './lists.preload';
import { TitleHits, hitKey } from '../films/data/title-hits';
import { Avatar } from '../shared/ui/avatar';
import { TMDB } from '../shared/ui/tmdb';

const SEARCH_MIN = 2;
const DEBOUNCE_MS = 250;
/** Posters or rows, per device. */
const VIEW_KEY = 'lijstr:list-view';
type ListView = 'poster' | 'rows';

/**
 * One list: numbered posters (or rows) with notes, a share button. Who may edit (`canEdit`) gets
 * Bewerken (drag or ↑ ↓ to reorder, notes, remove, rename) and Toevoegen (search, add). Every
 * write answers the list.
 */
@Component({
  selector: 'app-list-page',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, Avatar],
  providers: [
    provideIcons({
      lucideArrowDown,
      lucideArrowUp,
      lucideGripVertical,
      lucideLayoutGrid,
      lucideList,
      lucidePencil,
      lucidePlus,
      lucideShare2,
      lucideTrash2,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './list-page.html',
})
export class ListPage {
  readonly id = input.required({ transform: numberAttribute });

  private readonly api = inject(Api);
  private readonly preload = inject(Preload);
  private readonly router = inject(Router);
  private readonly hits = inject(TitleHits);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly tmdb = TMDB;

  protected readonly loaded = resource({
    params: () => this.id(),
    loader: ({ params }) => this.preload.take(getList, { id: params }, listContext()),
  });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [getList, { id: this.id() }] as const);
  /** The list as shown: from the load, then every write's answer. */
  protected readonly detail = linkedSignal<ListDetail | null>(
    () => valueOr(this.loaded, null as ListDetail | null) ?? this.first() ?? null,
  );
  protected readonly items = computed(() => this.detail()?.items ?? []);
  protected readonly canEdit = computed(() => !!this.detail()?.canEdit);
  protected readonly notFound = computed(() => !!this.loaded.error());

  protected readonly editing = signal(false);
  protected readonly adding = signal(false);
  protected readonly view = signal<ListView>(
    localStorage.getItem(VIEW_KEY) === 'rows' ? 'rows' : 'poster',
  );
  protected readonly dragFrom = signal<number | null>(null);
  protected readonly confirmDelete = signal(false);

  protected readonly query = signal('');
  private readonly debounced = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;
  protected readonly results = resource({
    params: () => (this.debounced().length >= SEARCH_MIN ? this.debounced() : undefined),
    loader: ({ params }) => this.api.invoke(search, { q: params, kind: 'movie' }),
  });
  protected readonly found = computed(() => {
    const data = valueOr(this.results, null);
    return data ? [...data.local, ...data.tmdb] : [];
  });
  private readonly onList = computed(() => new Set(this.items().map((i) => i.id)));

  protected inList(hit: TitleHit): boolean {
    return !!hit.id && this.onList().has(hit.id);
  }

  protected keyOf(hit: TitleHit): string {
    return hitKey(hit);
  }

  protected type(value: string): void {
    this.query.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.debounced.set(value.trim()), DEBOUNCE_MS);
  }

  protected async add(hit: TitleHit): Promise<void> {
    const titleId = await this.hits.idOf(hit).catch(() => null);
    if (titleId === null) {
      this.notifier.error(this.transloco.translate('lists.failed'));
      return;
    }
    await this.write(() => this.api.invoke(addListItem, { id: this.id(), body: { titleId } }));
  }

  protected remove(item: ListItem): Promise<void> {
    return this.write(() => this.api.invoke(removeListItem, { id: this.id(), titleId: item.id }));
  }

  protected saveNote(item: ListItem, note: string): Promise<void> {
    const next = note.trim() || null;
    if (next === (item.note ?? null)) {
      return Promise.resolve();
    }
    return this.write(() =>
      this.api.invoke(updateListItem, { id: this.id(), titleId: item.id, body: { note: next } }),
    );
  }

  protected saveName(name: string): Promise<void> {
    const next = name.trim();
    if (!next || next === this.detail()?.list.name) {
      return Promise.resolve();
    }
    return this.write(() => this.api.invoke(updateList, { id: this.id(), body: { name: next } }));
  }

  protected saveDescription(description: string): Promise<void> {
    const next = description.trim() || null;
    if (next === (this.detail()?.list.description ?? null)) {
      return Promise.resolve();
    }
    return this.write(() =>
      this.api.invoke(updateList, { id: this.id(), body: { description: next } }),
    );
  }

  protected move(from: number, to: number): void {
    const items = this.items();
    if (to < 0 || to >= items.length || from === to) {
      return;
    }
    const next = items.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const before = this.detail();
    // optimistic: the row moves now, the server's order follows
    this.detail.update((d) => (d ? { ...d, items: next } : d));
    void this.api
      .invoke(
        reorderList,
        { id: this.id(), body: { titleIds: next.map((i) => i.id) } },
        apiContext({ quiet: true }),
      )
      .then(
        (detail) => this.detail.set(detail),
        () => {
          this.detail.set(before);
          this.notifier.error(this.transloco.translate('writes.failed'));
        },
      );
  }

  protected drop(to: number): void {
    const from = this.dragFrom();
    this.dragFrom.set(null);
    if (from !== null) {
      this.move(from, to);
    }
  }

  protected setView(view: ListView): void {
    this.view.set(view);
    localStorage.setItem(VIEW_KEY, view);
  }

  /** The phone's share sheet where there is one, else the link on the clipboard. */
  protected async share(name: string): Promise<void> {
    const url = location.href;
    if (typeof navigator.share === 'function') {
      // dismissing the sheet rejects: nothing to say about that
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this.notifier.success(this.transloco.translate('lists.linkCopied'));
    } catch {
      this.notifier.error(this.transloco.translate('lists.failed'));
    }
  }

  protected async destroy(): Promise<void> {
    await this.api.invoke(deleteList, { id: this.id() });
    void this.router.navigate(['/lijsten']);
  }

  private async write(call: () => Promise<ListDetail>): Promise<void> {
    this.detail.set(await call());
  }
}
