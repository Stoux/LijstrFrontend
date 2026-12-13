import {
  ChangeDetectionStrategy,
  Component,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell, lucideCheck } from '@ng-icons/lucide';
import { TranslocoDirective } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { preloadedFor } from '../../core/preload';
import { valueOr } from '../../core/resource';
import { PushDevice } from '../data/push-device';
import { SocialApi } from '../data/social-api';
import {
  CHANNELS,
  type Channel,
  type DigestInterval,
  type NotificationSettings,
  type Trigger,
} from '../data/social-models';
import { socialScope } from '../social-scope';

const GROUPS: { key: string; rows: Trigger[] }[] = [
  { key: 'yours', rows: ['reply', 'reaction', 'mention'] },
  {
    key: 'watching',
    rows: ['watched_with', 'new_episode', 'new_season', 'reminder', 'behind', 'playback'],
  },
  { key: 'group', rows: ['group_activity', 'yir'] },
];
const SUBS = new Set<Trigger>([
  'reaction',
  'watched_with',
  'reminder',
  'behind',
  'group_activity',
  'yir',
]);
const INTERVALS: DigestInterval[] = ['weekly', 'fortnightly', 'monthly', 'off'];

/**
 * Settings › Meldingen (prototype settings.html): per trigger inbox / digest / push (table on
 * desktop, chips on mobile), the digest interval and day, and push on this device. Saves on
 * every change.
 */
@Component({
  selector: 'app-notification-settings',
  imports: [NgIcon, TranslocoDirective, HlmButtonImports],
  providers: [socialScope, provideIcons({ lucideBell, lucideCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      *transloco="let t; prefix: 'social.settings.notifications'"
      class="card max-w-2xl p-5"
      data-testid="notification-settings"
    >
      <p class="text-muted-foreground mb-4 text-sm">{{ t('intro') }}</p>
      @if (value(); as v) {
        @for (g of groups; track g.key; let first = $first) {
          <div class="mb-4">
            <div class="label mb-1">{{ t('groups.' + g.key) }}</div>
            <table class="hidden w-full text-sm sm:table">
              @if (first) {
                <thead>
                  <tr>
                    <th></th>
                    @for (c of channels; track c) {
                      <th class="label w-20 pb-2">{{ t('channels.' + c) }}</th>
                    }
                  </tr>
                </thead>
              }
              <tbody>
                @for (trigger of g.rows; track trigger) {
                  <tr class="border-t">
                    <td class="py-2.5">
                      {{ t('triggers.' + trigger) }}
                      @if (subs.has(trigger)) {
                        <span class="text-muted-foreground block text-xs">{{
                          t('triggers.' + trigger + 'Sub')
                        }}</span>
                      }
                    </td>
                    @for (c of channels; track c) {
                      <td class="w-20 text-center">
                        <button
                          type="button"
                          role="switch"
                          class="toggle mx-auto"
                          [attr.aria-checked]="v.matrix[trigger][c]"
                          [attr.aria-label]="t('triggers.' + trigger) + ': ' + t('channels.' + c)"
                          (click)="flip(trigger, c)"
                        ></button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
            <div class="divide-y sm:hidden">
              @for (trigger of g.rows; track trigger) {
                <div class="py-3">
                  <div class="text-sm">{{ t('triggers.' + trigger) }}</div>
                  @if (subs.has(trigger)) {
                    <div class="text-muted-foreground text-xs">
                      {{ t('triggers.' + trigger + 'Sub') }}
                    </div>
                  }
                  <div class="mt-2 flex gap-1.5">
                    @for (c of channels; track c) {
                      <button
                        type="button"
                        class="chip flex-1 justify-center py-1!"
                        [class.chip-on]="v.matrix[trigger][c]"
                        [attr.aria-pressed]="v.matrix[trigger][c]"
                        [attr.aria-label]="t('triggers.' + trigger) + ': ' + t('channels.' + c)"
                        (click)="flip(trigger, c)"
                      >
                        @if (v.matrix[trigger][c]) {
                          <ng-icon name="lucideCheck" size="11" />
                        }
                        {{ t('channels.' + c) }}
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <div class="border-t pt-4">
          <div class="label mb-2">{{ t('digest') }}</div>
          <div class="flex flex-wrap gap-2" role="radiogroup" [attr.aria-label]="t('digest')">
            @for (i of intervals; track i) {
              <button
                type="button"
                role="radio"
                class="chip py-1.5!"
                [class.chip-on]="v.digest.interval === i"
                [attr.aria-checked]="v.digest.interval === i"
                (click)="setDigest({ interval: i, day: dayFor(i, v.digest.day) })"
              >
                {{ t('interval.' + i) }}
              </button>
            }
          </div>
          @if (v.digest.interval !== 'off') {
            <div class="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <label class="text-muted-foreground" for="digest-day">
                {{ v.digest.interval === 'monthly' ? t('monthDay') : t('day') }}
              </label>
              <select
                id="digest-day"
                class="input w-auto!"
                [value]="v.digest.day"
                (change)="
                  setDigest({ interval: v.digest.interval, day: +$any($event.target).value })
                "
              >
                @if (v.digest.interval === 'monthly') {
                  @for (d of monthDays; track d) {
                    <option [value]="d" [selected]="d === v.digest.day">{{ d }}</option>
                  }
                } @else {
                  @for (name of weekdays(t); track $index) {
                    <option [value]="$index + 1" [selected]="$index + 1 === v.digest.day">
                      {{ name }}
                    </option>
                  }
                }
              </select>
              <span class="text-muted-foreground text-xs">{{ t('digestAt') }}</span>
              <button type="button" class="link ml-auto text-xs" (click)="preview()">
                {{ t('preview') }}
              </button>
            </div>
          }

          @if (push.available()) {
            <div class="mt-4 flex flex-wrap items-center gap-3" data-testid="push-row">
              <span class="label">{{ t('push') }}</span>
              @switch (push.state()) {
                @case ('on') {
                  <span class="text-good text-sm">{{ t('pushOn') }}</span>
                  <button
                    hlmBtn
                    variant="secondary"
                    size="sm"
                    type="button"
                    [disabled]="push.busy()"
                    (click)="push.disable()"
                  >
                    {{ t('pushOff') }}
                  </button>
                }
                @case ('denied') {
                  <span class="text-muted-foreground text-xs" data-testid="push-denied">{{
                    t('pushDenied')
                  }}</span>
                }
                @default {
                  <button
                    hlmBtn
                    variant="secondary"
                    size="sm"
                    type="button"
                    [disabled]="push.busy()"
                    data-testid="push-allow"
                    (click)="push.enable()"
                  >
                    <ng-icon name="lucideBell" size="14" /> {{ t('pushAllow') }}
                  </button>
                }
              }
              <span class="text-muted-foreground w-full text-xs">{{ t('pushNeedsDevice') }}</span>
            </div>
          } @else if (ios) {
            <p class="text-muted-foreground mt-4 text-xs">{{ t('pushIos') }}</p>
          }
        </div>
      } @else {
        <div class="skeleton h-64"></div>
      }
    </section>

    @if (previewHtml(); as html) {
      <button
        type="button"
        tabindex="-1"
        class="fixed inset-0 z-50 cursor-default bg-black/60"
        aria-label="OK"
        (click)="previewHtml.set(null)"
      ></button>
      <div
        class="bg-card fixed inset-x-4 top-[8vh] bottom-[8vh] z-50 flex flex-col overflow-hidden rounded-2xl lg:inset-x-auto lg:left-1/2 lg:w-[640px] lg:-translate-x-1/2"
        role="dialog"
        aria-modal="true"
      >
        <iframe class="flex-1 bg-white" sandbox="" [srcdoc]="html" title="Digest"></iframe>
        <button
          hlmBtn
          variant="secondary"
          type="button"
          class="m-3"
          (click)="previewHtml.set(null)"
        >
          OK
        </button>
      </div>
    }
  `,
})
export class NotificationSettingsSection {
  private readonly api = inject(SocialApi);
  protected readonly push = inject(PushDevice);
  protected readonly groups = GROUPS;
  protected readonly subs = SUBS;
  protected readonly channels = CHANNELS;
  protected readonly intervals = INTERVALS;
  protected readonly monthDays = Array.from({ length: 28 }, (_, i) => i + 1);
  /** Safari on iOS has push only for home-screen apps; say how instead of hiding silently. */
  protected readonly ios = /iPhone|iPad/.test(navigator.userAgent);

  private readonly res = resource({ loader: () => this.api.notifications() });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => this.api.notificationsCall());
  protected readonly value = linkedSignal<NotificationSettings | null>(
    () => valueOr(this.res, null) ?? this.first() ?? null,
  );
  protected readonly previewHtml = signal<string | null>(null);

  constructor() {
    void this.push.check();
  }

  protected weekdays(t: (key: string) => unknown): string[] {
    const days = t('weekdays');
    return Array.isArray(days) ? (days as string[]) : [];
  }

  protected dayFor(interval: DigestInterval, day: number | null | undefined): number {
    const d = day ?? 1;
    return interval === 'monthly' ? Math.min(Math.max(d, 1), 28) : Math.min(Math.max(d, 1), 7);
  }

  protected flip(trigger: Trigger, channel: Channel): void {
    const v = this.value();
    if (!v) return;
    const row = v.matrix[trigger];
    void this.save({
      ...v,
      matrix: { ...v.matrix, [trigger]: { ...row, [channel]: !row[channel] } },
    });
  }

  protected setDigest(digest: NotificationSettings['digest']): void {
    const v = this.value();
    if (v) void this.save({ ...v, digest });
  }

  protected async preview(): Promise<void> {
    this.previewHtml.set((await this.api.digestPreview()).html);
  }

  private async save(next: NotificationSettings): Promise<void> {
    const before = this.value();
    this.value.set(next);
    try {
      this.value.set(await this.api.saveNotifications(next));
    } catch (error) {
      this.value.set(before);
      throw error;
    }
  }
}
