import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Api } from '../../core/api/api';
import { deleteComment } from '../../core/api/fn/titles/delete-comment';
import { editComment } from '../../core/api/fn/titles/edit-comment';
import { getComments } from '../../core/api/fn/titles/get-comments';
import { postComment } from '../../core/api/fn/titles/post-comment';
import { setCommentVisibility } from '../../core/api/fn/titles/set-comment-visibility';
import { Auth } from '../../core/auth/auth';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { SocialApi } from '../../social/data/social-api';
import type { ThreadComment } from '../../social/data/social-models';
import { Avatar } from '../ui/avatar';
import { RelativeTimePipe } from '../ui/relative-time.pipe';
import { Composer, type ComposerValue } from './composer';
import { MdText } from './md-text';
import { Reactions } from './reactions';

interface ThreadItem {
  comment: ThreadComment;
  replies: ThreadComment[];
}

/**
 * Every comment thread: a title's discussion (one level of answers), the replies on someone's
 * review (`onUser`, with `season` for a season review) or an episode's talk (`episodeId`).
 * Limited markdown, @mentions, reactions, edit ("bewerkt"), delete ("verwijderd" when it has
 * replies), spoiler and members-only comments, admin hide. `collapsed` starts as a
 * "n reacties" line (reviews, where most people never open it).
 */
@Component({
  selector: 'app-thread',
  imports: [
    NgTemplateOutlet,
    TranslocoDirective,
    Avatar,
    RelativeTimePipe,
    MdText,
    Reactions,
    Composer,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'thread'" class="space-y-3" data-testid="thread">
      @if (!open()) {
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground text-xs"
          data-testid="thread-open"
          (click)="open.set(true)"
        >
          {{ count() === 1 ? t('oneReply') : count() ? t('replies', { n: count() }) : t('reply') }}
        </button>
      } @else {
        @if (comments.isLoading() && !items().length) {
          <div class="skeleton h-10"></div>
        }
        @for (item of items(); track item.comment.id) {
          <div>
            <ng-container
              *ngTemplateOutlet="line; context: { $implicit: item.comment, top: true }"
            ></ng-container>
            @if (item.replies.length) {
              <div class="mt-2 ml-7 space-y-2 border-l-2 pl-3">
                @for (reply of item.replies; track reply.id) {
                  <ng-container
                    *ngTemplateOutlet="line; context: { $implicit: reply, top: false }"
                  ></ng-container>
                }
              </div>
            }
          </div>
        } @empty {
          @if (!comments.isLoading() && discussion()) {
            <p class="text-muted-foreground text-sm">{{ t('empty') }}</p>
          }
        }

        @if (canWrite()) {
          @if (replyTo(); as r) {
            <div class="text-muted-foreground -mb-2 flex justify-between text-xs">
              <span>{{ t('replyingTo', { name: r.author.displayName }) }}</span>
              <button type="button" (click)="replyTo.set(null)">{{ t('cancel') }}</button>
            </div>
          }
          <app-composer
            #composer
            [placeholder]="placeholder()"
            [rows]="discussion() ? 2 : 1"
            [busy]="sending()"
            (sent)="send($event)"
          />
        }
      }

      <ng-template #line let-c let-top="top">
        <div class="flex gap-2 text-sm" data-testid="comment">
          <app-avatar
            [initials]="c.author.initials"
            [seed]="c.author.id"
            [color]="c.author.color"
            [size]="20"
            [name]="c.author.displayName"
          />
          <div class="min-w-0 flex-1">
            <b>{{ c.author.id === meId() ? t('you') : c.author.displayName }}</b>
            <span class="text-muted-foreground text-xs">
              {{ c.createdAt | relativeTime: lang() }}
              @if (c.editedAt && !c.deleted) {
                · {{ t('edited') }}
              }
              @if (c.visibility === 'members') {
                · {{ t('membersOnlyTag') }}
              }
            </span>
            @if (c.deleted) {
              <p class="text-muted-foreground italic" data-testid="comment-deleted">
                {{ t('deleted') }}
              </p>
            } @else if (c.hidden && !c.bodyMd) {
              <p class="text-muted-foreground italic">{{ t('hidden') }}</p>
            } @else if (editing() === c.id) {
              <app-composer
                class="mt-1"
                [initial]="c.bodyMd ?? ''"
                [busy]="sending()"
                [label]="t('editLabel')"
                (sent)="saveEdit(c, $event)"
                (cancelled)="editing.set(null)"
              />
            } @else if (
              (c.spoiler || (gated() && !revealedAll())) &&
              !revealed().has(c.id) &&
              c.author.id !== meId()
            ) {
              <button
                type="button"
                class="text-muted-foreground block rounded-ui border border-dashed px-2 py-1 text-xs"
                (click)="reveal(c.id)"
              >
                {{ t('spoiler') }}
              </button>
            } @else {
              <app-md-text
                [text]="c.bodyMd ?? ''"
                [mentions]="c.mentions"
                data-testid="comment-body"
              />
              @if (c.hidden) {
                <p class="text-muted-foreground text-xs italic">{{ t('hiddenForOthers') }}</p>
              }
            }
            @if (!c.deleted && editing() !== c.id) {
              <div
                class="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
              >
                <app-reactions
                  target="comments"
                  [targetId]="c.id"
                  [reactions]="c.reactions"
                  [readOnly]="!canWrite()"
                />
                @if (canWrite()) {
                  <button type="button" class="hover:text-foreground" (click)="answer(c, top)">
                    {{ t('reply') }}
                  </button>
                }
                @if (c.author.id === meId()) {
                  <button type="button" class="hover:text-foreground" (click)="editing.set(c.id)">
                    {{ t('edit') }}
                  </button>
                  <button type="button" class="hover:text-foreground" (click)="remove(c)">
                    {{ t('delete') }}
                  </button>
                } @else if (canHide()) {
                  <button type="button" class="hover:text-foreground" (click)="hide(c)">
                    {{ c.hidden ? t('unhide') : t('hide') }}
                  </button>
                }
                @if (c.author.id === meId() || canHide()) {
                  <button
                    type="button"
                    class="hover:text-foreground"
                    (click)="toggleVisibility(c)"
                    data-testid="comment-visibility"
                  >
                    {{ c.visibility === 'members' ? t('makePublic') : t('makeMembersOnly') }}
                  </button>
                }
              </div>
            }
          </div>
        </div>
      </ng-template>
    </div>
  `,
})
export class Thread {
  readonly titleId = input.required<number>();
  readonly group = input.required<string>();
  /** Whose review; null with no episode = the discussion. */
  readonly onUser = input<number | null>(null);
  /** With `onUser`: their review of this season. */
  readonly season = input<number | null>(null);
  readonly episodeId = input<number | null>(null);
  readonly canWrite = input(true);
  /** Start as a "n reacties" line; `count` is what the review says it has. */
  readonly collapsed = input(false);
  readonly count = input(0);
  /** "Reageer op Fleur…" */
  readonly placeholder = input('');
  /** Beyond your progress (an episode you haven't seen): others' comments start hidden. */
  readonly gated = input(false);
  readonly countChange = output<number>();

  private readonly api = inject(Api);
  private readonly social = inject(SocialApi);
  private readonly auth = inject(Auth);
  protected readonly lang = inject(Language).current;
  protected readonly meId = computed(() => this.auth.me()?.id ?? null);
  protected readonly canHide = computed(() => this.auth.can('admin'));
  /** Top-level comments with answers under them; reviews and episodes are flat. */
  protected readonly discussion = computed(
    () => this.onUser() === null && this.episodeId() === null,
  );
  protected readonly open = linkedSignal(() => !this.collapsed());
  private readonly composer = viewChild<Composer>('composer');

  protected readonly comments = resource({
    params: () =>
      this.open()
        ? {
            id: this.titleId(),
            group: this.group(),
            on: this.onUser() ?? undefined,
            season: this.season() ?? undefined,
            episode: this.episodeId() ?? undefined,
          }
        : undefined,
    loader: ({ params }) => this.api.invoke(getComments, params) as Promise<ThreadComment[]>,
  });
  /** Local changes on top of the load: added, edited, deleted, hidden. */
  private readonly local = signal<ReadonlyMap<number, ThreadComment | null>>(new Map());

  protected readonly items = computed<ThreadItem[]>(() => {
    const local = this.local();
    const loaded = valueOr(this.comments, [] as ThreadComment[]);
    const ids = new Set(loaded.map((c) => c.id));
    const all = [
      ...loaded.map((c) => (local.has(c.id) ? local.get(c.id) : c)),
      ...[...local.entries()].filter(([id, c]) => !ids.has(id) && c).map(([, c]) => c),
    ].filter((c): c is ThreadComment => !!c);
    if (!this.discussion()) {
      return all.map((comment) => ({ comment, replies: [] }));
    }
    const tops = all.filter((c) => !c.parentId);
    return tops.map((comment) => ({
      comment,
      replies: all.filter((c) => c.parentId === comment.id),
    }));
  });
  private readonly total = computed(() =>
    this.items().reduce((n, i) => n + (i.comment.deleted ? 0 : 1) + i.replies.length, 0),
  );

  protected readonly sending = signal(false);
  protected readonly replyTo = signal<ThreadComment | null>(null);
  protected readonly editing = signal<number | null>(null);
  protected readonly revealed = signal<ReadonlySet<number>>(new Set());

  /** Reading one gated comment opens them all (you chose to read past your progress). */
  protected readonly revealedAll = signal(false);

  protected reveal(id: number): void {
    this.revealed.update((s) => new Set(s).add(id));
    if (this.gated()) this.revealedAll.set(true);
  }

  protected answer(c: ThreadComment, top: boolean): void {
    if (this.discussion()) {
      this.replyTo.set(top ? c : (this.items().find((i) => i.replies.includes(c))?.comment ?? c));
    }
    if (c.author.id !== this.meId()) this.composer()?.prefill(`@${c.author.username} `);
  }

  private put(c: ThreadComment | null, id: number): void {
    this.local.update((m) => new Map(m).set(id, c));
  }

  protected async send(value: ComposerValue): Promise<void> {
    this.sending.set(true);
    try {
      const comment = (await this.api.invoke(postComment, {
        id: this.titleId(),
        body: {
          ...value,
          onUser: this.onUser(),
          season: this.season(),
          episodeId: this.episodeId(),
          parentId: this.discussion() ? (this.replyTo()?.id ?? null) : null,
        },
      })) as ThreadComment;
      this.put(comment, comment.id);
      this.composer()?.reset();
      this.replyTo.set(null);
      this.countChange.emit(this.total());
    } finally {
      this.sending.set(false);
    }
  }

  protected async saveEdit(c: ThreadComment, value: ComposerValue): Promise<void> {
    this.sending.set(true);
    try {
      const saved = (await this.api.invoke(editComment, {
        id: c.id,
        body: { bodyMd: value.bodyMd, spoiler: c.spoiler },
      })) as ThreadComment;
      this.put({ ...c, ...saved }, c.id);
      this.editing.set(null);
    } finally {
      this.sending.set(false);
    }
  }

  protected async remove(c: ThreadComment): Promise<void> {
    await this.api.invoke(deleteComment, { id: c.id });
    const hasReplies = this.items().some((i) => i.comment.id === c.id && i.replies.length);
    this.put(hasReplies ? { ...c, deleted: true, bodyMd: null } : null, c.id);
    this.countChange.emit(this.total());
  }

  protected async hide(c: ThreadComment): Promise<void> {
    await this.social.hideComment(c.id, !c.hidden);
    this.put({ ...c, hidden: !c.hidden }, c.id);
  }

  protected async toggleVisibility(c: ThreadComment): Promise<void> {
    const visibility = c.visibility === 'members' ? 'public' : 'members';
    await this.api.invoke(setCommentVisibility, { id: c.id, body: { visibility } });
    this.put({ ...c, visibility }, c.id);
  }
}
