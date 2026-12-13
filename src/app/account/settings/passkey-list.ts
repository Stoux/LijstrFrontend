import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { deletePasskey } from '../../core/api/fn/me/delete-passkey';
import { listPasskeys } from '../../core/api/fn/me/list-passkeys';
import { renamePasskey } from '../../core/api/fn/me/rename-passkey';
import type { Passkey } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { PasskeyCancelled, WebAuthn } from '../../core/auth/webauthn';
import { Language } from '../../core/i18n/i18n';
import { Notifier } from '../../core/notify/notifier';
import { Preload, preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { ConfirmButton } from '../../shared/ui/confirm-button';
import { ShortDatePipe } from '../../shared/ui/short-date.pipe';

@Component({
  selector: 'app-passkey-list',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports, ShortDatePipe, ConfirmButton],
  providers: [provideIcons({ lucidePlus })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      *transloco="let t; prefix: 'account.settings.passkeys'"
      class="text-sm"
      data-testid="passkeys"
    >
      <div class="label mb-2">{{ t('title') }}</div>
      @for (passkey of items(); track passkey.id) {
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1">
          @if (editing() === passkey.id) {
            <input
              class="input py-1! text-sm!"
              [value]="passkey.name"
              [attr.aria-label]="t('name')"
              (keydown.enter)="rename(passkey, $any($event.target).value)"
              (keydown.escape)="editing.set(null)"
              (blur)="rename(passkey, $any($event.target).value)"
            />
          } @else {
            <span class="min-w-0">
              <span class="font-medium">{{ passkey.name }}</span>
              <span class="text-muted-foreground">
                · {{ t('added', { date: passkey.createdAt | shortDate: language.current() }) }}
                @if (passkey.lastUsedAt) {
                  ·
                  {{ t('lastUsed', { date: passkey.lastUsedAt | shortDate: language.current() }) }}
                }
              </span>
            </span>
            <span class="flex min-w-0 flex-wrap gap-3 text-xs">
              <button type="button" class="text-muted-foreground" (click)="editing.set(passkey.id)">
                {{ t('rename') }}
              </button>
              <app-confirm-button
                linkClass="text-bad"
                [question]="t('removeConfirm', { name: passkey.name })"
                [action]="t('removeYes')"
                (confirmed)="remove(passkey)"
              >
                {{ t('remove') }}
              </app-confirm-button>
            </span>
          }
        </div>
      } @empty {
        @if (!pending()) {
          <p class="text-muted-foreground">{{ t('none') }}</p>
        }
      }
      @if (webauthn.supported) {
        <button
          hlmBtn
          size="sm"
          variant="secondary"
          type="button"
          class="mt-2"
          [disabled]="adding()"
          (click)="add()"
        >
          <ng-icon name="lucidePlus" size="12" />{{ t('add') }}
        </button>
      }
    </div>
  `,
})
export class PasskeyList {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly webauthn = inject(WebAuthn);
  protected readonly language = inject(Language);

  private readonly preload = inject(Preload);
  protected readonly passkeys = resource({ loader: () => this.preload.take(listPasskeys, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [listPasskeys, {}] as const);
  protected readonly items = computed(
    () => valueOr(this.passkeys, null as Passkey[] | null) ?? this.first() ?? [],
  );
  protected readonly pending = computed(() => this.passkeys.isLoading() && !this.first());
  protected readonly editing = signal<number | null>(null);
  protected readonly adding = signal(false);

  protected async rename(passkey: Passkey, name: string): Promise<void> {
    if (this.editing() !== passkey.id) {
      return;
    }
    this.editing.set(null);
    const trimmed = name.trim();
    if (!trimmed || trimmed === passkey.name) {
      return;
    }
    const updated = await this.api.invoke(renamePasskey, {
      id: passkey.id,
      body: { name: trimmed },
    });
    this.passkeys.update((list) => list?.map((p) => (p.id === updated.id ? updated : p)));
  }

  protected async remove(passkey: Passkey): Promise<void> {
    await this.api.invoke(deletePasskey, { id: passkey.id });
    this.passkeys.update((list) => list?.filter((p) => p.id !== passkey.id));
    void this.auth.load();
  }

  protected async add(): Promise<void> {
    this.adding.set(true);
    try {
      await this.webauthn.register(
        this.transloco.translate('account.settings.passkeys.defaultName'),
      );
      this.passkeys.reload();
      void this.auth.load();
      this.notifier.success(this.transloco.translate('account.settings.passkeys.addedToast'));
    } catch (error) {
      if (!(error instanceof PasskeyCancelled) && !(error instanceof HttpErrorResponse)) {
        throw error;
      }
    } finally {
      this.adding.set(false);
    }
  }
}
