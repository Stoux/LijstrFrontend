import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { UserRef } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { Avatar } from '../ui/avatar';
import { GroupMembers } from './group-members';
import { mentionQuery } from './markdown';

export interface ComposerValue {
  bodyMd: string;
  spoiler: boolean;
  visibility: 'public' | 'members';
}

/**
 * Writing a comment: limited markdown, `@` opens the member picker (arrows + enter, or tap),
 * "spoiler" marks the whole comment, "alleen leden" hides it on public pages. Also the edit box
 * (`initial`, without the toggles).
 */
@Component({
  selector: 'app-composer',
  imports: [TranslocoDirective, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form
      *transloco="let t; prefix: 'thread'"
      class="relative rounded-ui border p-2"
      (submit)="$event.preventDefault(); submit()"
    >
      <textarea
        #box
        [rows]="rows()"
        class="w-full resize-none bg-transparent text-sm outline-none"
        [placeholder]="placeholder() || t('placeholder')"
        [attr.aria-label]="label() || placeholder() || t('placeholder')"
        [value]="draft()"
        (input)="onInput()"
        (click)="onInput()"
        (keydown)="onKey($event)"
        data-testid="composer-input"
      ></textarea>
      @if (matches().length) {
        <ul
          class="bg-popover absolute bottom-full left-2 z-30 mb-1 w-56 rounded-card border p-1 shadow-lg"
          role="listbox"
          [attr.aria-label]="t('mentionPick')"
          data-testid="mention-list"
        >
          @for (u of matches(); track u.id; let i = $index) {
            <li
              role="option"
              class="flex cursor-pointer items-center gap-2 rounded-ui px-2 py-1.5 text-sm"
              [class.bg-secondary]="i === active()"
              [attr.aria-selected]="i === active()"
              (mousedown)="$event.preventDefault(); insert(u)"
            >
              <app-avatar [initials]="u.initials" [seed]="u.id" [color]="u.color" [size]="20" />
              <span class="min-w-0 flex-1 truncate">{{ u.displayName }}</span>
              <span class="text-muted-foreground text-xs">&#64;{{ u.username }}</span>
            </li>
          }
        </ul>
      }
      <div class="flex flex-wrap items-center gap-2">
        @if (!editing()) {
          <button
            type="button"
            class="chip"
            [class.chip-on]="spoiler()"
            [attr.aria-pressed]="spoiler()"
            (click)="spoiler.set(!spoiler())"
          >
            {{ t('markSpoiler') }}
          </button>
          @if (allowMembersOnly()) {
            <button
              type="button"
              class="chip"
              [class.chip-on]="membersOnly()"
              [attr.aria-pressed]="membersOnly()"
              data-testid="members-only"
              (click)="membersOnly.set(!membersOnly())"
            >
              {{ t('membersOnly') }}
            </button>
          }
        }
        <span class="text-muted-foreground hidden text-[11px] sm:inline">{{ t('mdHint') }}</span>
        <span class="ml-auto flex gap-2">
          @if (editing()) {
            <button hlmBtn variant="ghost" size="sm" type="button" (click)="cancelled.emit()">
              {{ t('cancel') }}
            </button>
          }
          <button
            hlmBtn
            size="sm"
            type="submit"
            [disabled]="!draft().trim() || busy()"
            data-testid="composer-send"
          >
            {{ editing() ? t('save') : t('send') }}
          </button>
        </span>
      </div>
    </form>
  `,
})
export class Composer {
  readonly placeholder = input('');
  readonly label = input('');
  readonly rows = input(2);
  /** Edit mode: the current text, no spoiler / members toggles. */
  readonly initial = input<string | null>(null);
  readonly allowMembersOnly = input(true);
  readonly busy = input(false);
  readonly sent = output<ComposerValue>();
  readonly cancelled = output<void>();

  private readonly members = inject(GroupMembers);
  private readonly auth = inject(Auth);
  private readonly box = viewChild.required<ElementRef<HTMLTextAreaElement>>('box');

  protected readonly editing = computed(() => this.initial() !== null);
  protected readonly draft = linkedSignal(() => this.initial() ?? '');
  protected readonly spoiler = signal(false);
  protected readonly membersOnly = signal(false);
  private readonly query = signal<{ start: number; query: string } | null>(null);
  protected readonly active = signal(0);
  protected readonly matches = computed<UserRef[]>(() => {
    const q = this.query();
    return q ? this.members.search(q.query, this.auth.me()?.id ?? null) : [];
  });

  /** Puts text in (a reply's "@name "), caret at the end. */
  prefill(text: string): void {
    this.draft.set(text);
    queueMicrotask(() => {
      const el = this.box().nativeElement;
      el.focus();
      el.setSelectionRange(text.length, text.length);
    });
  }

  protected onInput(): void {
    const el = this.box().nativeElement;
    this.draft.set(el.value);
    this.query.set(mentionQuery(el.value, el.selectionStart ?? el.value.length));
    this.active.set(0);
  }

  protected onKey(event: KeyboardEvent): void {
    const list = this.matches();
    if (list.length) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.active.set((this.active() + step + list.length) % list.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        this.insert(list[this.active()]);
        return;
      }
      if (event.key === 'Escape') {
        this.query.set(null);
        return;
      }
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      this.submit();
    }
  }

  protected insert(user: UserRef): void {
    const q = this.query();
    if (!q) return;
    const el = this.box().nativeElement;
    const caret = el.selectionStart ?? el.value.length;
    const text = `${el.value.slice(0, q.start)}@${user.username} ${el.value.slice(caret)}`;
    const at = q.start + user.username.length + 2;
    this.draft.set(text);
    el.value = text;
    el.focus();
    el.setSelectionRange(at, at);
    this.query.set(null);
  }

  protected submit(): void {
    const bodyMd = this.draft().trim();
    if (!bodyMd || this.busy()) return;
    this.sent.emit({
      bodyMd,
      spoiler: this.spoiler(),
      visibility: this.membersOnly() ? 'members' : 'public',
    });
  }

  /** After a successful send. */
  reset(): void {
    this.draft.set('');
    this.spoiler.set(false);
    this.membersOnly.set(false);
    this.query.set(null);
  }
}
