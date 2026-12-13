import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../../core/api/api';
import { getGroup } from '../../core/api/fn/groups/get-group';
import type { UserRef } from '../../core/api/models';
import { Auth } from '../../core/auth/auth';
import { apiContext } from '../../core/http/api-context';
import { Notifier } from '../../core/notify/notifier';
import { Avatar } from '../../shared/ui/avatar';

/** Up to three letters or digits, as the backend allows. */
const INITIALS = /^[\p{L}\p{N}]{0,3}$/u;

/** A handful that read well on both themes, white initials on top. */
export const SWATCHES = [
  '#e11d48',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0d9488',
  '#0284c7',
  '#4f46e5',
  '#9333ea',
  '#c026d3',
  '#57534e',
];

/**
 * Settings › Account: your avatar. Initials (up to 3, a warning when someone in your groups has
 * them too; the backend keeps both) and a colour; empty goes back to the automatic ones. The
 * preview follows what you type, Opslaan sends `PATCH /me {initials, color}`.
 */
@Component({
  selector: 'app-avatar-editor',
  imports: [TranslocoDirective, HlmButtonImports, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.me(); as me) {
      <div
        *transloco="let t; prefix: 'account.settings.avatar'"
        class="flex items-start gap-4"
        data-testid="avatar-editor"
      >
        <app-avatar
          [initials]="preview() || '?'"
          [seed]="me.id"
          [color]="color()"
          [size]="56"
          data-testid="avatar-preview"
        />
        <div class="min-w-0 flex-1 space-y-3">
          <div class="truncate font-semibold">{{ me.displayName }}</div>
          <label class="block">
            <span class="label">{{ t('initials') }}</span>
            <span class="mt-1 flex flex-wrap items-center gap-2">
              <input
                class="input w-24! font-semibold uppercase"
                maxlength="3"
                [value]="initials()"
                [attr.aria-invalid]="!valid() || null"
                (input)="initials.set($any($event.target).value.toUpperCase())"
                data-testid="initials-input"
              />
              <button
                type="button"
                class="text-muted-foreground text-xs underline-offset-2 hover:underline"
                (click)="initials.set('')"
              >
                {{ t('automatic') }}
              </button>
            </span>
          </label>
          <p
            class="text-xs"
            [class.text-bad]="!valid() || takenBy()"
            [class.text-muted-foreground]="valid() && !takenBy()"
            data-testid="initials-help"
          >
            @if (!valid()) {
              {{ t('invalid') }}
            } @else if (takenBy(); as other) {
              {{ t('taken', { name: other.displayName }) }}
            } @else if (!initials()) {
              {{ t('auto') }}
            } @else {
              {{ t('help') }}
            }
          </p>

          <div>
            <span class="label">{{ t('color') }}</span>
            <div
              class="mt-1 flex flex-wrap items-center gap-2"
              role="radiogroup"
              [attr.aria-label]="t('color')"
            >
              @for (c of swatches; track c) {
                <button
                  type="button"
                  role="radio"
                  class="size-7 rounded-full ring-offset-2 ring-offset-[var(--background)]"
                  [class.ring-2]="color() === c"
                  [class.ring-foreground]="color() === c"
                  [style.background]="c"
                  [attr.aria-checked]="color() === c"
                  [attr.aria-label]="c"
                  (click)="color.set(c)"
                ></button>
              }
              <label
                class="relative grid size-7 cursor-pointer place-items-center rounded-full border text-xs"
                [attr.title]="t('custom')"
              >
                <span aria-hidden="true">+</span>
                <input
                  type="color"
                  class="absolute inset-0 cursor-pointer opacity-0"
                  [value]="color() || defaultColor()"
                  [attr.aria-label]="t('custom')"
                  (input)="color.set($any($event.target).value)"
                />
              </label>
              <button
                type="button"
                class="text-muted-foreground text-xs underline-offset-2 hover:underline"
                (click)="color.set('')"
              >
                {{ t('automatic') }}
              </button>
            </div>
          </div>

          <button
            hlmBtn
            size="sm"
            type="button"
            [disabled]="!dirty() || !valid() || saving()"
            (click)="save()"
            data-testid="avatar-save"
          >
            {{ t('save') }}
          </button>
        </div>
      </div>
    }
  `,
})
export class AvatarEditor {
  protected readonly auth = inject(Auth);
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly swatches = SWATCHES;

  /** What you type; '' = the automatic initials. Starts at what everyone sees now. */
  protected readonly initials = linkedSignal(() => this.auth.me()?.initials ?? '');
  /** '#rrggbb' or '' = the automatic colour. */
  protected readonly color = linkedSignal(() => this.auth.me()?.color ?? '');
  protected readonly saving = signal(false);

  protected readonly valid = computed(() => INITIALS.test(this.initials()));
  protected readonly preview = computed(() => this.initials() || this.auth.me()?.initials || '');
  /** The native picker wants hex and the automatic colour is oklch: it opens on a swatch. */
  protected readonly defaultColor = computed(
    () => SWATCHES[(this.auth.me()?.id ?? 0) % SWATCHES.length],
  );
  protected readonly dirty = computed(() => {
    const me = this.auth.me();
    return !!me && (this.initials() !== me.initials || this.color() !== (me.color ?? ''));
  });

  /** Everyone you share a group with: initials are meant to be unique among them. */
  private readonly people = resource({
    params: () => this.auth.me()?.groups.map((g) => g.slug),
    loader: async ({ params }) => {
      const groups = await Promise.all(
        params.map((slug) =>
          this.api.invoke(getGroup, { slug }, apiContext({ quiet: true })).catch(() => null),
        ),
      );
      return groups.flatMap((g) => g?.members ?? []);
    },
  });
  protected readonly takenBy = computed<UserRef | null>(() => {
    const typed = this.initials();
    const me = this.auth.me();
    if (!typed || !me || typed === me.initials) return null;
    const others = this.people.hasValue() ? this.people.value() : [];
    return others.find((u) => u.id !== me.id && u.initials.toUpperCase() === typed) ?? null;
  });

  protected async save(): Promise<void> {
    const me = this.auth.me();
    if (!me) return;
    this.saving.set(true);
    try {
      await this.auth.update(
        {
          ...(this.initials() !== me.initials ? { initials: this.initials() } : {}),
          ...(this.color() !== (me.color ?? '') ? { color: this.color() } : {}),
        },
        ['validation_failed'],
      );
      this.notifier.success(this.transloco.translate('account.settings.avatar.saved'));
    } catch {
      this.notifier.error(this.transloco.translate('account.settings.avatar.failed'));
    } finally {
      this.saving.set(false);
    }
  }
}
