import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { FieldErrors } from '../../shared/ui/form-errors';

/** The token from a pasted invite link or a bare token. */
export function inviteToken(value: string): string | null {
  const trimmed = value.trim();
  const match = /\/uitnodiging\/([^/?#\s]+)/.exec(trimmed);
  if (match) {
    return match[1];
  }
  return /^[A-Za-z0-9_-]{6,}$/.test(trimmed) ? trimmed : null;
}

/** "Ik heb een uitnodiging" without a link in hand. */
@Component({
  selector: 'app-invite-entry-page',
  imports: [FormRoot, FormField, RouterLink, TranslocoDirective, HlmButtonImports, FieldErrors],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form *transloco="let t; prefix: 'account.invite'" [formRoot]="f" class="mt-8 space-y-4">
      <h1 class="h-display text-3xl">{{ t('entryTitle') }}</h1>
      <p class="text-muted-foreground text-sm">{{ t('entryText') }}</p>
      <label class="block">
        <span class="label">{{ t('link') }}</span>
        <input
          class="input mt-1"
          [formField]="f.link"
          placeholder="https://lijstr.nl/uitnodiging/…"
        />
        <app-field-errors [state]="f.link()" />
      </label>
      <button hlmBtn size="lg" class="w-full" type="submit">{{ t('open') }}</button>
      <a routerLink="/login" class="text-muted-foreground block text-center text-sm">
        {{ t('haveAccount') }}
      </a>
    </form>
  `,
})
export class InviteEntryPage {
  private readonly router = inject(Router);
  private readonly model = signal({ link: '' });

  protected readonly f = form(
    this.model,
    (p) => {
      required(p.link);
      validate(p.link, ({ value }) =>
        value() && !inviteToken(value()) ? { kind: 'invite_link' } : undefined,
      );
    },
    {
      submission: {
        action: async () => {
          await this.router.navigate(['/uitnodiging', inviteToken(this.model().link)]);
          return undefined;
        },
      },
    },
  );
}
