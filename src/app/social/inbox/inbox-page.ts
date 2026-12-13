import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { postComment } from '../../core/api/fn/titles/post-comment';
import { Language } from '../../core/i18n/i18n';
import { LiveStream } from '../../core/live/live-stream';
import { Notifier } from '../../core/notify/notifier';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { SuggestionsCard } from '../../integrations/suggestions-card';
import { Checkin } from '../../series/checkin/checkin';
import { CheckinSheet } from '../../series/checkin/checkin-sheet';
import { Composer, type ComposerValue } from '../../shared/thread/composer';
import { plainText } from '../../shared/thread/markdown';
import { MdText } from '../../shared/thread/md-text';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';
import { TMDB } from '../../shared/ui/tmdb';
import { SocialApi } from '../data/social-api';
import {
  INBOX_SECTIONS,
  type InboxItem,
  type InboxPage as InboxData,
  type InboxSection,
} from '../data/social-models';
import { epCodeOf, titleLink } from '../feed/feed-item';
import { watchDate } from './watch-date';

type Section = Exclude<InboxSection, 'all'>;
const ORDER: Section[] = ['playback', 'with', 'yours', 'reminders', 'episodes', 'group'];

/**
 * The inbox (prototype inbox.html): what needs you or is about you. Playback suggestions with
 * batch confirm, "Met jou gezien" (Nee / Klopt), "Op jouw dingen" (replies, reactions, mentions;
 * unread has an accent edge, reply inline), reminders, new episodes, group news. Mobile = tabs,
 * desktop = sections as navigation beside the list. `?sectie=` opens one.
 */
@Component({
  selector: 'app-inbox-page',
  imports: [
    RouterLink,
    TranslocoDirective,
    HlmButtonImports,
    Avatar,
    RelativeTimePipe,
    MdText,
    Composer,
    SuggestionsCard,
    CheckinSheet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div *transloco="let t; prefix: 'social.inbox'" class="max-w-6xl px-4 py-6 lg:px-8">
      <div class="flex items-end gap-3">
        <h1 class="h-display min-w-0 flex-1 text-4xl break-words lg:text-5xl">{{ t('title') }}</h1>
        <button
          hlmBtn
          variant="secondary"
          size="sm"
          type="button"
          class="shrink-0"
          (click)="readAll()"
        >
          {{ t('readAll') }}
        </button>
      </div>

      <div class="mt-3 flex gap-4 overflow-x-auto border-b lg:hidden" role="tablist">
        @for (s of sections; track s) {
          <button
            type="button"
            role="tab"
            class="tab whitespace-nowrap"
            [class.tab-on]="tab() === s"
            [attr.aria-selected]="tab() === s"
            (click)="tab.set(s)"
          >
            {{ t('sections.' + s) }}
            @if (count(s); as n) {
              <span class="num text-primary ml-1 text-xs">{{ n }}</span>
            }
          </button>
        }
      </div>

      <div class="mt-5 lg:mt-6 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav class="hidden lg:block" [attr.aria-label]="t('title')">
          <div class="sticky top-6 space-y-0.5">
            @for (s of sections; track s) {
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-ui px-3 py-2 text-left text-sm"
                [class.bg-secondary]="tab() === s"
                [class.font-semibold]="tab() === s"
                [class.text-muted-foreground]="tab() !== s"
                [attr.aria-current]="tab() === s ? 'true' : null"
                (click)="tab.set(s)"
              >
                <span class="flex-1">{{ t('sections.' + s) }}</span>
                @if (count(s); as n) {
                  <span class="num text-xs">{{ n }}</span>
                }
              </button>
            }
          </div>
        </nav>

        <div class="min-w-0 max-w-3xl space-y-8" data-testid="inbox">
          @if (show('playback')) {
            <app-suggestions-card />
          }
          @if (res.isLoading() && !preloaded() && !items().length) {
            <div class="space-y-2" aria-busy="true">
              <div class="skeleton h-16"></div>
              <div class="skeleton h-16"></div>
            </div>
          }
          @if (rateAfter(); as r) {
            <div class="card text-muted-foreground p-3 text-xs" data-testid="rate-after">
              {{ t('loggedNoScore') }}
              <a class="link" [routerLink]="[...titleLink(r), 'loggen']">{{ t('addScore') }}</a>
            </div>
          }
          @for (s of visible(); track s.section) {
            <section [attr.data-testid]="'inbox-' + s.section">
              <h2 class="h-display mb-2 text-xl">{{ t('sections.' + s.section) }}</h2>
              <div class="space-y-2">
                @for (item of s.items; track item.id) {
                  <article
                    class="card flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap"
                    [class.border-l-2]="!item.read && s.section === 'yours'"
                    [class.border-l-primary]="!item.read && s.section === 'yours'"
                    [attr.data-kind]="item.kind"
                    data-testid="inbox-item"
                  >
                    @if (item.actors[0]; as a) {
                      <app-avatar
                        class="shrink-0 self-start"
                        [initials]="a.initials"
                        [seed]="a.id"
                        [color]="a.color"
                        [size]="28"
                      />
                    } @else if (item.title?.poster; as p) {
                      <img
                        class="aspect-[2/3] w-9 shrink-0 rounded object-cover"
                        [src]="tmdb + 'w92' + p"
                        alt=""
                      />
                    }
                    <div class="min-w-0 flex-1 text-sm">
                      <div>
                        @if (item.actors.length) {
                          <b>{{ names(item) }}</b>
                        }
                        <span class="text-muted-foreground">
                          {{
                            t('kind.' + item.kind, {
                              title: item.title?.title ?? '',
                              code: code(item),
                              n: item.ref.season ?? item.ref.open ?? item.ref.year ?? '',
                              emoji: item.ref.emoji ?? '',
                            })
                          }}&nbsp;</span
                        >
                        @if (
                          item.title &&
                          ![
                            'new_episode',
                            'new_season',
                            'reminder_quiet',
                            'reminder_season',
                          ].includes(item.kind)
                        ) {
                          <a
                            class="font-semibold"
                            [routerLink]="titleLink(item.title)"
                            (click)="markRead(item)"
                            >{{ item.title.title }}</a
                          >
                        }
                      </div>
                      @if (quote(item); as body) {
                        <app-md-text
                          class="mt-1.5 line-clamp-3 border-l-2 border-primary pl-2 text-sm"
                          data-testid="inbox-quote"
                          [text]="body"
                        />
                        @if (answered(item); as mine) {
                          <div
                            class="text-muted-foreground mt-1 truncate text-xs"
                            data-testid="inbox-answered"
                          >
                            {{ t('mine', { text: mine }) }}
                          </div>
                        }
                      }
                      @if (watchedLine(item, t); as line) {
                        <div
                          class="text-muted-foreground mt-0.5 text-xs"
                          data-testid="inbox-watched"
                        >
                          {{ line }}
                        </div>
                      }
                      <div class="text-muted-foreground mt-1 flex items-center gap-3 text-[11px]">
                        <span>{{ item.at | relativeTime: lang() }}</span>
                        @if (canReply(item)) {
                          <button
                            type="button"
                            class="hover:text-foreground"
                            (click)="
                              markRead(item); replying.set(replying() === item.id ? null : item.id)
                            "
                          >
                            {{ t('reply') }}
                          </button>
                        }
                      </div>
                      @if (replying() === item.id) {
                        <app-composer
                          class="mt-2"
                          [rows]="1"
                          [allowMembersOnly]="false"
                          [placeholder]="t('replyTo', { name: first(item) })"
                          (sent)="reply(item, $event)"
                        />
                      }
                    </div>
                    <div class="flex w-full shrink-0 justify-end gap-1.5 sm:w-auto">
                      @switch (item.kind) {
                        @case ('watched_with') {
                          <button
                            hlmBtn
                            variant="secondary"
                            size="sm"
                            type="button"
                            (click)="seenWith(item, false)"
                          >
                            {{ t('act.no') }}
                          </button>
                          <button hlmBtn size="sm" type="button" (click)="seenWith(item, true)">
                            {{ t('act.yes') }}
                          </button>
                        }
                        @case ('reminder_quiet') {
                          <button
                            hlmBtn
                            variant="secondary"
                            size="sm"
                            type="button"
                            (click)="done(item)"
                          >
                            {{ t('act.stillWatching') }}
                          </button>
                          <button hlmBtn size="sm" type="button" (click)="go(item, { stop: 1 })">
                            {{ t('act.stopped') }}
                          </button>
                        }
                        @case ('reminder_season') {
                          <button
                            hlmBtn
                            variant="secondary"
                            size="sm"
                            type="button"
                            (click)="done(item)"
                          >
                            {{ t('act.later') }}
                          </button>
                          <button
                            hlmBtn
                            size="sm"
                            type="button"
                            (click)="go(item, { s: item.ref.season })"
                          >
                            {{ t('act.rate') }}
                          </button>
                        }
                        @case ('new_episode') {
                          @if (item.episode && item.title) {
                            <button
                              hlmBtn
                              size="sm"
                              type="button"
                              data-testid="inbox-checkin"
                              (click)="checkin(item)"
                            >
                              {{ t('act.seen') }}
                            </button>
                          }
                        }
                        @case ('new_season') {
                          @if (item.title; as title) {
                            <a
                              hlmBtn
                              variant="secondary"
                              size="sm"
                              [routerLink]="titleLink(title)"
                              (click)="done(item)"
                            >
                              {{ t('act.open') }}
                            </a>
                          }
                        }
                        @case ('behind') {
                          <a hlmBtn size="sm" routerLink="/openstaand" (click)="done(item)">
                            {{ t('act.fillIn') }}
                          </a>
                        }
                        @case ('yir_ready') {
                          <a hlmBtn size="sm" routerLink="/jaar" (click)="done(item)">
                            {{ t('act.open') }}
                          </a>
                        }
                      }
                    </div>
                  </article>
                }
              </div>
            </section>
          }
          @if (!res.isLoading() && !visible().length && !(show('playback') && hasPlayback())) {
            <div class="py-16 text-center" data-testid="inbox-empty">
              <div class="text-4xl">📭</div>
              <h2 class="h-display mt-2 text-2xl">{{ t('empty.title') }}</h2>
              <p class="text-muted-foreground mx-auto mt-1 max-w-sm text-sm">
                {{ t('empty.text') }}
              </p>
            </div>
          }
        </div>
      </div>
    </div>
    <app-checkin-sheet />
  `,
})
export class InboxPage {
  private readonly api = inject(SocialApi);
  private readonly core = inject(Api);
  private readonly live = inject(LiveStream);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  private readonly checkins = inject(Checkin);
  protected readonly lang = inject(Language).current;
  protected readonly tmdb = TMDB;
  protected readonly titleLink = titleLink;
  protected readonly sections = INBOX_SECTIONS;

  protected readonly tab = signal<InboxSection>(this.initialTab());
  protected readonly res = resource({ loader: () => this.api.inbox('all') });
  /** What the route preloaded (core/preload.ts), for the first render. */
  protected readonly preloaded = preloadedFor(() => this.api.inboxCall('all'));
  private readonly data = linkedSignal<InboxData | null>(
    () => valueOr(this.res, null) ?? (this.preloaded() as InboxData | undefined) ?? null,
  );
  protected readonly items = computed(() => this.data()?.items ?? []);
  protected readonly replying = signal<number | null>(null);
  protected readonly rateAfter = signal<InboxItem['title']>(null);
  /** Playback lives in its own card; the inbox only counts it. */
  protected readonly hasPlayback = computed(() => (this.count('playback') ?? 0) > 0);

  protected readonly visible = computed(() => {
    const items = this.items().filter((i) => !i.done && i.section !== 'playback');
    return ORDER.filter((s) => s !== 'playback' && this.show(s))
      .map((section) => ({ section, items: items.filter((i) => i.section === section) }))
      .filter((s) => s.items.length);
  });

  constructor() {
    // a new badge from the stream (someone replied): pick up the new items
    let last: number | null = null;
    effect(() => {
      const n = this.live.badge()?.inbox ?? null;
      if (last !== null && n !== null && n > last) this.res.reload();
      last = n;
    });
  }

  private initialTab(): InboxSection {
    const raw = inject(ActivatedRoute).snapshot.queryParamMap.get('sectie');
    return (INBOX_SECTIONS as readonly string[]).includes(raw ?? '')
      ? (raw as InboxSection)
      : 'all';
  }

  protected show(section: Section): boolean {
    return this.tab() === 'all' || this.tab() === section;
  }

  protected count(section: InboxSection): number | null {
    const counts = this.live.badge()?.sections ?? this.data()?.counts ?? {};
    if (section === 'all') {
      return Object.values(counts).reduce<number>((n, c) => n + (c ?? 0), 0) || null;
    }
    return counts[section] || null;
  }

  protected names(item: InboxItem): string {
    const first = item.actors.slice(0, 2).map((a) => a.displayName.split(' ')[0]);
    const rest = item.actors.length - first.length + item.more;
    return this.transloco.translate(
      rest > 0
        ? 'social.inbox.namesMore'
        : first.length > 1
          ? 'social.inbox.namesTwo'
          : 'social.inbox.namesOne',
      { a: first[0], b: first[1], n: rest },
    );
  }

  protected first(item: InboxItem): string {
    return item.actors[0]?.displayName.split(' ')[0] ?? '';
  }

  protected code(item: InboxItem): string {
    return epCodeOf(item.episode);
  }

  private patch(item: InboxItem, change: Partial<InboxItem>): void {
    this.data.update((d) =>
      d ? { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, ...change } : i)) } : d,
    );
  }

  private settle(): void {
    const open = this.items().filter((i) => !i.read && !i.done);
    const sections: Record<string, number> = {};
    for (const i of open) sections[i.section] = (sections[i.section] ?? 0) + 1;
    this.live.setInbox(open.length, sections);
  }

  protected async markRead(item: InboxItem): Promise<void> {
    if (item.read) return;
    this.patch(item, { read: true });
    this.settle();
    await this.api.markRead([item.id]);
  }

  protected async readAll(): Promise<void> {
    this.data.update((d) => (d ? { ...d, items: d.items.map((i) => ({ ...i, read: true })) } : d));
    this.settle();
    await this.api.markRead();
  }

  protected async done(item: InboxItem): Promise<void> {
    this.patch(item, { done: true });
    this.settle();
    await this.api.markDone(item.id);
  }

  protected async go(item: InboxItem, query: Record<string, unknown>): Promise<void> {
    await this.done(item);
    if (item.title)
      await this.router.navigate([...titleLink(item.title), 'loggen'], { queryParams: query });
  }

  /** "Gezien" on a new episode: the same check-in (and sheet) as everywhere else. */
  protected async checkin(item: InboxItem): Promise<void> {
    if (!item.title || !item.episode) return;
    const { id, title, poster } = item.title;
    await this.checkins.open({ show: { id, title, poster }, ep: item.episode });
    await this.done(item);
  }

  protected async seenWith(item: InboxItem, yes: boolean): Promise<void> {
    const id = item.ref.suggestionId;
    if (id == null) return;
    this.patch(item, { done: true });
    this.settle();
    if (yes) {
      await this.api.confirmSeen(id);
      this.rateAfter.set(item.title ?? null);
      this.notifier.success(this.transloco.translate('social.inbox.logged'));
    } else {
      await this.api.dismissSeen(id);
    }
  }

  /** What they wrote, on replies and mentions (gone once deleted or hidden). */
  protected quote(item: InboxItem): string | null {
    return item.kind === 'reply' || item.kind === 'mention' ? (item.ref.bodyMd ?? null) : null;
  }

  /** Yours that they answered, one line of plain text. */
  protected answered(item: InboxItem): string | null {
    const md = item.ref.answeredMd;
    return md ? plainText(md) : null;
  }

  /** "za 14 nov · Bioscoop": their watch, only as precise as they logged it. */
  protected watchedLine(item: InboxItem, t: (key: string) => string): string | null {
    if (item.kind !== 'watched_with') return null;
    const { at, precision, whereKind, reason } = item.ref;
    const parts: string[] = [];
    const when = at ? watchDate(at, precision ?? 'day', this.lang()) : null;
    if (when) parts.push(when);
    if (whereKind) parts.push(t('where.' + whereKind));
    if (reason && reason !== 'watched_with') parts.push(t('reason.' + reason));
    return parts.length ? parts.join(' · ') : null;
  }

  /** Replies and mentions point at a comment; answer in the same thread. */
  protected canReply(item: InboxItem): boolean {
    return (
      (item.kind === 'reply' || item.kind === 'mention') && !!item.title && !!item.ref.commentId
    );
  }

  protected async reply(item: InboxItem, value: ComposerValue): Promise<void> {
    if (!item.title) return;
    // a review's thread is flat (onUser); the discussion and episodes answer the comment
    const onUser = item.ref.onUserId ?? null;
    await this.core.invoke(postComment, {
      id: item.title.id,
      body: {
        bodyMd: value.bodyMd,
        spoiler: value.spoiler,
        onUser,
        episodeId: item.ref.episodeId ?? null,
        parentId: onUser === null ? (item.ref.commentId ?? null) : null,
      },
    });
    this.replying.set(null);
    this.notifier.success(this.transloco.translate('social.inbox.replied'));
    void this.markRead(item);
  }
}
