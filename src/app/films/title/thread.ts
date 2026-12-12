import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { deleteComment } from '../../core/api/fn/titles/delete-comment';
import { getComments } from '../../core/api/fn/titles/get-comments';
import { postComment } from '../../core/api/fn/titles/post-comment';
import type { Comment } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { Language } from '../../core/i18n/i18n';
import { valueOr } from '../../core/resource';
import { Avatar } from '../../shared/ui/avatar';
import { RelativeTimePipe } from '../../shared/ui/relative-time.pipe';

interface ThreadItem {
  comment: Comment;
  replies: Comment[];
}

/**
 * Replies under someone's entry (`onUser`), or the title's discussion (no `onUser`, one level of
 * answers). Loads when shown; posting appends without a reload.
 */
@Component({
  selector: 'app-thread',
  imports: [NgTemplateOutlet, TranslocoDirective, HlmButtonImports, Avatar, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div *transloco="let t; prefix: 'films.thread'" class="space-y-3">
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

      <ng-template #line let-c let-top="top">
        <div class="flex gap-2 text-sm" data-testid="comment">
          <app-avatar
            [initials]="c.author.initials"
            [seed]="c.author.id"
            [size]="20"
            [name]="c.author.displayName"
          />
          <div class="min-w-0 flex-1">
            <b>{{ c.author.id === meId() ? t('you') : c.author.displayName }}</b>
            <span class="text-muted-foreground text-xs">
              {{ c.createdAt | relativeTime: lang() }}
              @if (c.editedAt) {
                · {{ t('edited') }}
              }
            </span>
            @if (c.deleted) {
              <p class="text-muted-foreground italic">{{ t('deleted') }}</p>
            } @else if (c.spoiler && !revealed().has(c.id)) {
              <button
                type="button"
                class="text-muted-foreground block rounded-ui border border-dashed px-2 py-1 text-xs"
                (click)="reveal(c.id)"
              >
                {{ t('spoiler') }}
              </button>
            } @else {
              <p class="break-words whitespace-pre-line">{{ c.bodyMd }}</p>
            }
            <div class="text-muted-foreground mt-0.5 flex gap-3 text-xs">
              @if (top && discussion() && canWrite()) {
                <button type="button" class="hover:text-foreground" (click)="replyTo.set(c)">
                  {{ t('reply') }}
                </button>
              }
              @if (c.author.id === meId() && !c.deleted) {
                <button type="button" class="hover:text-foreground" (click)="remove(c)">
                  {{ t('delete') }}
                </button>
              }
            </div>
          </div>
        </div>
      </ng-template>

      @if (canWrite()) {
        <form class="rounded-ui border p-2" (submit)="$event.preventDefault(); send()">
          @if (replyTo(); as r) {
            <div class="text-muted-foreground mb-1 flex justify-between text-xs">
              <span>{{ t('replyingTo', { name: r.author.displayName }) }}</span>
              <button type="button" (click)="replyTo.set(null)">{{ t('cancel') }}</button>
            </div>
          }
          <textarea
            #box
            rows="2"
            class="w-full resize-none bg-transparent text-sm outline-none"
            [placeholder]="t('placeholder')"
            [attr.aria-label]="t('placeholder')"
            [value]="draft()"
            (input)="draft.set(box.value)"
          ></textarea>
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              class="chip"
              [class.chip-on]="spoiler()"
              [attr.aria-pressed]="spoiler()"
              (click)="spoiler.set(!spoiler())"
            >
              {{ t('markSpoiler') }}
            </button>
            <button hlmBtn size="sm" type="submit" [disabled]="!draft().trim() || sending()">
              {{ t('send') }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
})
export class Thread {
  readonly titleId = input.required<number>();
  readonly group = input.required<string>();
  /** Whose entry; null = the discussion. */
  readonly onUser = input<number | null>(null);
  readonly canWrite = input(true);
  readonly countChange = output<number>();

  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly lang = inject(Language).current;
  protected readonly meId = computed(() => this.auth.me()?.id ?? null);
  protected readonly discussion = computed(() => this.onUser() === null);

  protected readonly comments = resource({
    params: () => ({ id: this.titleId(), group: this.group(), on: this.onUser() ?? undefined }),
    loader: ({ params }) => this.api.invoke(getComments, params),
  });
  private readonly added = signal<Comment[]>([]);
  private readonly removed = signal<ReadonlySet<number>>(new Set());

  protected readonly items = computed<ThreadItem[]>(() => {
    const removed = this.removed();
    const all = [...valueOr(this.comments, [] as Comment[]), ...this.added()].map((c) =>
      removed.has(c.id) ? { ...c, deleted: true, bodyMd: null } : c,
    );
    const tops = all.filter((c) => !c.parentId);
    return tops.map((comment) => ({
      comment,
      replies: all.filter((c) => c.parentId === comment.id),
    }));
  });

  protected readonly draft = signal('');
  protected readonly spoiler = signal(false);
  protected readonly sending = signal(false);
  protected readonly replyTo = signal<Comment | null>(null);
  protected readonly revealed = signal<ReadonlySet<number>>(new Set());

  protected reveal(id: number): void {
    this.revealed.update((s) => new Set(s).add(id));
  }

  protected async send(): Promise<void> {
    const bodyMd = this.draft().trim();
    if (!bodyMd) {
      return;
    }
    this.sending.set(true);
    try {
      const comment = await this.api.invoke(postComment, {
        id: this.titleId(),
        body: {
          bodyMd,
          spoiler: this.spoiler(),
          onUser: this.onUser(),
          parentId: this.replyTo()?.id ?? null,
        },
      });
      this.added.update((list) => [...list, comment]);
      this.draft.set('');
      this.spoiler.set(false);
      this.replyTo.set(null);
      this.countChange.emit(this.items().reduce((n, i) => n + 1 + i.replies.length, 0));
    } finally {
      this.sending.set(false);
    }
  }

  protected async remove(comment: Comment): Promise<void> {
    await this.api.invoke(deleteComment, { id: comment.id });
    this.removed.update((s) => new Set(s).add(comment.id));
  }
}
