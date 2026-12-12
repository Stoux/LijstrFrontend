import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { confirmPlaybackSuggestions } from '../core/api/fn/integrations/confirm-playback-suggestions';
import { dismissPlaybackSuggestion } from '../core/api/fn/integrations/dismiss-playback-suggestion';
import { listPlaybackSuggestions } from '../core/api/fn/integrations/list-playback-suggestions';
import type { PlaybackSuggestionView } from '../core/api/models';
import { Language } from '../core/i18n/i18n';
import { Notifier } from '../core/notify/notifier';
import { FilmStore } from '../films/data/film-store';
import { ShowStore } from '../series/data/show-store';
import { ShortDatePipe } from '../shared/ui/short-date.pipe';
import { TITLE_PATH } from '../shared/titles/title-path';
import { TMDB } from '../shared/ui/tmdb';
import { integrationsScope } from './integrations-scope';

/**
 * "Gezien op de server?": finished playback from a linked server account, all ticked, one tap
 * logs them. ✕ = not me / don't log. Lives in the inbox; `teaser` is the one-line pointer to it
 * on the dashboard.
 */
@Component({
  selector: 'app-suggestions-card',
  imports: [RouterLink, NgIcon, TranslocoDirective, HlmButtonImports, ShortDatePipe],
  providers: [integrationsScope, provideIcons({ lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (teaser() && items().length) {
      <a
        *transloco="let t; prefix: 'integrations.suggestions'"
        routerLink="/inbox"
        [queryParams]="{ sectie: 'playback' }"
        class="bg-card flex items-center gap-3 rounded-card border p-4"
        data-testid="suggestions-teaser"
      >
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">{{ t('title') }}</span>
          <span class="text-muted-foreground block truncate text-xs">{{
            t('teaser', { n: items().length })
          }}</span>
        </span>
        <span class="chip chip-on tabular-nums">{{ items().length }}</span>
      </a>
    } @else if (items().length) {
      <section
        *transloco="let t; prefix: 'integrations.suggestions'"
        class="bg-card rounded-card border p-4"
        data-testid="suggestions"
      >
        <div class="flex items-center gap-2">
          <h2 class="h-display flex-1 text-2xl">{{ t('title') }}</h2>
          <span class="chip chip-on tabular-nums">{{ items().length }}</span>
        </div>
        <p class="text-muted-foreground text-xs">{{ t('text') }}</p>
        <ul class="mt-2 divide-y">
          @for (s of items(); track s.id) {
            <li class="flex items-center gap-3 py-2" data-testid="suggestion">
              <input
                type="checkbox"
                class="size-4 shrink-0"
                [checked]="picked().has(s.id)"
                [attr.aria-label]="t('pick', { title: s.title.displayTitle })"
                (change)="toggle(s.id)"
              />
              @if (s.title.posterPath; as p) {
                <img class="w-8 shrink-0 rounded" [src]="tmdb + 'w92' + p" alt="" />
              } @else {
                <span class="bg-secondary aspect-[2/3] w-8 shrink-0 rounded"></span>
              }
              <a [routerLink]="[path(s), s.title.id]" class="min-w-0 flex-1">
                <span class="block truncate text-sm font-semibold">{{ s.title.displayTitle }}</span>
                <span class="text-muted-foreground block truncate text-xs">
                  @if (s.episodes.length) {
                    {{ episodes(s) }} ·
                  }
                  {{ s.connectionName }}
                  @if (s.playedAt[0]; as at) {
                    · {{ at | shortDate: language.current() }}
                  }
                </span>
              </a>
              <button
                type="button"
                class="text-muted-foreground grid size-8 shrink-0 place-items-center"
                [attr.aria-label]="t('dismiss', { title: s.title.displayTitle })"
                (click)="dismiss(s)"
              >
                <ng-icon name="lucideX" size="14" />
              </button>
            </li>
          }
        </ul>
        <button
          hlmBtn
          type="button"
          class="mt-3 w-full"
          [disabled]="!picked().size || busy()"
          (click)="confirm()"
          data-testid="suggestions-confirm"
        >
          {{ t('confirm', { n: picked().size }) }}
        </button>
      </section>
    }
  `,
})
export class SuggestionsCard {
  readonly teaser = input(false);

  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  private readonly films = inject(FilmStore);
  private readonly shows = inject(ShowStore);
  protected readonly language = inject(Language);
  protected readonly tmdb = TMDB;

  private readonly loaded = resource({
    loader: () => this.api.invoke(listPlaybackSuggestions, { lang: this.language.current() }),
  });
  protected readonly items = linkedSignal<PlaybackSuggestionView[]>(() =>
    this.loaded.hasValue() ? (this.loaded.value() ?? []) : [],
  );
  /** Everything is ticked: the server only suggests finished playback. */
  protected readonly picked = linkedSignal<ReadonlySet<number>>(
    () => new Set(this.items().map((s) => s.id)),
  );
  protected readonly busy = signal(false);
  protected readonly count = computed(() => this.picked().size);

  protected path(s: PlaybackSuggestionView): string {
    return TITLE_PATH[s.title.kind];
  }

  protected episodes(s: PlaybackSuggestionView): string {
    return s.episodes.map((e) => `S${e.season}E${e.number}`).join(', ');
  }

  protected toggle(id: number): void {
    this.picked.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected async confirm(): Promise<void> {
    const ids = [...this.picked()];
    this.busy.set(true);
    try {
      const result = await this.api.invoke(confirmPlaybackSuggestions, { body: { ids } });
      this.items.update((list) => list.filter((s) => !ids.includes(s.id)));
      this.films.stale();
      this.shows.stale();
      this.notifier.success(
        this.transloco.translate('integrations.suggestions.logged', { n: result.watches }),
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async dismiss(s: PlaybackSuggestionView): Promise<void> {
    await this.api.invoke(dismissPlaybackSuggestion, { id: s.id });
    this.items.update((list) => list.filter((x) => x.id !== s.id));
  }
}
