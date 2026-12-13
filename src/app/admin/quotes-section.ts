import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePencil, lucideTrash2 } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminAddMeme } from '../core/api/fn/admin/admin-add-meme';
import { adminAddQuote } from '../core/api/fn/admin/admin-add-quote';
import { adminDeleteMeme } from '../core/api/fn/admin/admin-delete-meme';
import { adminDeleteQuote } from '../core/api/fn/admin/admin-delete-quote';
import { adminEditQuote } from '../core/api/fn/admin/admin-edit-quote';
import { adminMemes } from '../core/api/fn/admin/admin-memes';
import { adminQuotes } from '../core/api/fn/admin/admin-quotes';
import type { Quote } from '../core/api/models';
import { Notifier } from '../core/notify/notifier';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';

/** An image's real size, which the meme rows store (for layout without reflow). */
function measure(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = src;
  });
}

/** Our own MemeQuotes and meme images (social shows them in the digest and empty states). */
@Component({
  selector: 'app-quotes-section',
  imports: [TranslocoDirective, NgIcon, HlmButtonImports],
  providers: [provideIcons({ lucidePencil, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'admin.quotes'"
      class="grid gap-8 lg:grid-cols-[1fr_320px]"
      data-testid="admin-quotes"
    >
      <div>
        <h2 class="label mb-2">{{ t('quotes') }}</h2>
        @for (q of quoteList(); track q.id) {
          <div class="flex items-start gap-3 border-b py-2.5 text-sm" data-testid="quote">
            @if (editing() === q.id) {
              <input
                class="input flex-1 py-1! text-sm!"
                [attr.aria-label]="t('edit')"
                [value]="draft()"
                (input)="draft.set($any($event.target).value)"
                (keydown.enter)="saveEdit(q)"
              />
              <button hlmBtn size="sm" type="button" (click)="saveEdit(q)">{{ t('save') }}</button>
              <button hlmBtn size="sm" variant="ghost" type="button" (click)="editing.set(null)">
                {{ t('cancel') }}
              </button>
            } @else {
              <div class="min-w-0 flex-1">“{{ q.quote }}”</div>
              <button
                type="button"
                class="text-muted-foreground"
                [attr.aria-label]="t('edit')"
                (click)="startEdit(q)"
              >
                <ng-icon name="lucidePencil" size="14" />
              </button>
              <button
                type="button"
                class="text-muted-foreground"
                [attr.aria-label]="t('delete')"
                (click)="removeQuote(q)"
              >
                <ng-icon name="lucideTrash2" size="14" />
              </button>
            }
          </div>
        } @empty {
          <p class="text-muted-foreground text-sm">{{ t('noQuotes') }}</p>
        }
        <form class="mt-3 flex gap-2" (submit)="$event.preventDefault(); addQuote()">
          <input
            class="input flex-1"
            [placeholder]="t('newQuote')"
            [attr.aria-label]="t('newQuote')"
            [value]="newQuote()"
            (input)="newQuote.set($any($event.target).value)"
          />
          <button hlmBtn type="submit" [disabled]="!newQuote().trim()">{{ t('add') }}</button>
        </form>
      </div>

      <div>
        <h2 class="label mb-2">{{ t('memes') }}</h2>
        <div class="grid grid-cols-2 gap-2">
          @for (m of memeList(); track m.id) {
            <figure class="card relative overflow-hidden" data-testid="meme">
              <img class="w-full" [src]="m.src" [width]="m.width" [height]="m.height" alt="" />
              @if (m.subtitle) {
                <figcaption class="p-1.5 text-[11px]">{{ m.subtitle }}</figcaption>
              }
              <button
                type="button"
                class="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/70 text-white"
                [attr.aria-label]="t('delete')"
                (click)="removeMeme(m.id)"
              >
                <ng-icon name="lucideTrash2" size="13" />
              </button>
            </figure>
          } @empty {
            <p class="text-muted-foreground col-span-2 text-sm">{{ t('noMemes') }}</p>
          }
        </div>
        <form class="mt-3 space-y-2" (submit)="$event.preventDefault(); addMeme()">
          <input
            class="input"
            type="url"
            [placeholder]="t('memeUrl')"
            [attr.aria-label]="t('memeUrl')"
            [value]="memeSrc()"
            (input)="memeSrc.set($any($event.target).value)"
          />
          <input
            class="input"
            [placeholder]="t('memeSubtitle')"
            [attr.aria-label]="t('memeSubtitle')"
            [value]="memeSubtitle()"
            (input)="memeSubtitle.set($any($event.target).value)"
          />
          <button hlmBtn type="submit" class="w-full" [disabled]="!memeSrc().trim() || busy()">
            {{ t('add') }}
          </button>
        </form>
      </div>
    </section>
  `,
})
export class QuotesSection {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);

  private readonly preload = inject(Preload);
  private readonly quotes = resource({ loader: () => this.preload.take(adminQuotes, {}) });
  private readonly memes = resource({ loader: () => this.preload.take(adminMemes, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly firstQuotes = preloadedFor(() => [adminQuotes, {}] as const);
  private readonly firstMemes = preloadedFor(() => [adminMemes, {}] as const);
  protected readonly quoteList = computed(
    () => valueOr(this.quotes, null) ?? this.firstQuotes() ?? [],
  );
  protected readonly memeList = computed(
    () => valueOr(this.memes, null) ?? this.firstMemes() ?? [],
  );

  protected readonly newQuote = signal('');
  protected readonly editing = signal<number | null>(null);
  protected readonly draft = signal('');
  protected readonly memeSrc = signal('');
  protected readonly memeSubtitle = signal('');
  protected readonly busy = signal(false);

  protected async addQuote(): Promise<void> {
    const quote = await this.api.invoke(adminAddQuote, { body: { quote: this.newQuote().trim() } });
    this.quotes.update((list) => [...(list ?? []), quote]);
    this.newQuote.set('');
  }

  protected startEdit(quote: Quote): void {
    this.editing.set(quote.id);
    this.draft.set(quote.quote);
  }

  protected async saveEdit(quote: Quote): Promise<void> {
    const text = this.draft().trim();
    if (!text) return;
    const updated = await this.api.invoke(adminEditQuote, { id: quote.id, body: { quote: text } });
    this.quotes.update((list) => list?.map((q) => (q.id === updated.id ? updated : q)));
    this.editing.set(null);
  }

  protected async removeQuote(quote: Quote): Promise<void> {
    await this.api.invoke(adminDeleteQuote, { id: quote.id });
    this.quotes.update((list) => list?.filter((q) => q.id !== quote.id));
  }

  protected async addMeme(): Promise<void> {
    const src = this.memeSrc().trim();
    this.busy.set(true);
    try {
      const size = await measure(src).catch(() => null);
      if (!size) {
        this.notifier.error(this.transloco.translate('admin.quotes.badImage'));
        return;
      }
      const subtitle = this.memeSubtitle().trim() || null;
      const meme = await this.api.invoke(adminAddMeme, { body: { src, subtitle, ...size } });
      this.memes.update((list) => [...(list ?? []), meme]);
      this.memeSrc.set('');
      this.memeSubtitle.set('');
    } finally {
      this.busy.set(false);
    }
  }

  protected async removeMeme(id: number): Promise<void> {
    await this.api.invoke(adminDeleteMeme, { id });
    this.memes.update((list) => list?.filter((m) => m.id !== id));
  }
}
