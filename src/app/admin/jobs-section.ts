import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  resource,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlay } from '@ng-icons/lucide';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Api } from '../core/api/api';
import { adminJobs } from '../core/api/fn/admin/admin-jobs';
import { adminRunJob } from '../core/api/fn/admin/admin-run-job';
import type { JobRunView, JobView } from '../core/api/models';
import { apiContext } from '../core/http/api-context';
import { problemOf } from '../core/http/problem';
import { Language } from '../core/i18n/i18n';
import { Notifier } from '../core/notify/notifier';
import { Preload, preloadedFor } from '../core/preload';
import { valueOr } from '../core/resource';
import { RelativeTimePipe } from '../shared/ui/relative-time.pipe';

/** While a job runs, look again this often. */
const POLL_MS = 3000;

/** "2m 14s", "8s", "1h 3m" */
export function duration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** The platform jobs: schedule, last run, run one now. A failed last run shows its error. */
@Component({
  selector: 'app-jobs-section',
  imports: [TranslocoDirective, NgIcon, HlmButtonImports, RelativeTimePipe],
  providers: [provideIcons({ lucidePlay })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section *transloco="let t; prefix: 'admin.jobs'" data-testid="admin-jobs">
      <table class="hidden w-full text-sm md:table">
        <thead>
          <tr class="text-left">
            <th class="label py-2">{{ t('job') }}</th>
            <th class="label">{{ t('schedule') }}</th>
            <th class="label">{{ t('lastRun') }}</th>
            <th class="label">{{ t('duration') }}</th>
            <th class="label">{{ t('status') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (j of list(); track j.name) {
            @let last = j.last;
            <tr class="border-t" data-testid="job">
              <td class="py-2.5 font-mono text-xs font-semibold">{{ j.name }}</td>
              <td class="text-muted-foreground text-xs">{{ j.cron ?? t('byHand') }}</td>
              <td class="text-xs">
                {{ last ? (last.startedAt | relativeTime: lang()) : t('never') }}
              </td>
              <td class="num text-xs">{{ duration(last?.durationMs) }}</td>
              <td>
                <span class="chip" [class]="stateClass(j)">{{ t('state.' + state(j)) }}</span>
              </td>
              <td class="text-right">
                <button
                  hlmBtn
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="j.running"
                  [attr.aria-label]="t('runFor', { name: j.name })"
                  (click)="run(j)"
                >
                  {{ t('run') }}
                </button>
              </td>
            </tr>
            @if (last?.status === 'failed' && last?.error) {
              <tr>
                <td colspan="6" class="text-bad pb-2.5 font-mono text-xs break-words">
                  {{ last?.error }}
                </td>
              </tr>
            }
          }
        </tbody>
      </table>

      <div class="divide-y md:hidden">
        @for (j of list(); track j.name) {
          @let last = j.last;
          <div class="py-3">
            <div class="flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <div class="truncate font-mono text-xs font-semibold">{{ j.name }}</div>
                <div class="text-muted-foreground text-xs">
                  {{ j.cron ?? t('byHand') }} ·
                  {{ last ? (last.startedAt | relativeTime: lang()) : t('never') }}
                  @if (last?.durationMs) {
                    · {{ duration(last?.durationMs) }}
                  }
                </div>
              </div>
              <span class="chip shrink-0 py-0.5! text-[11px]!" [class]="stateClass(j)">
                {{ t('state.' + state(j)) }}
              </span>
              <button
                hlmBtn
                size="sm"
                variant="secondary"
                class="shrink-0"
                type="button"
                [disabled]="j.running"
                [attr.aria-label]="t('runFor', { name: j.name })"
                (click)="run(j)"
              >
                <ng-icon name="lucidePlay" size="12" />
              </button>
            </div>
            @if (last?.status === 'failed' && last?.error) {
              <div class="text-bad mt-1 font-mono text-xs break-words">{{ last?.error }}</div>
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class JobsSection {
  private readonly api = inject(Api);
  private readonly notifier = inject(Notifier);
  private readonly transloco = inject(TranslocoService);
  protected readonly lang = inject(Language).current;
  protected readonly duration = duration;

  private readonly preload = inject(Preload);
  protected readonly jobs = resource({ loader: () => this.preload.take(adminJobs, {}) });
  /** What the route preloaded (core/preload.ts), for the first render. */
  private readonly first = preloadedFor(() => [adminJobs, {}] as const);
  protected readonly list = computed(() => valueOr(this.jobs, null) ?? this.first() ?? []);
  private readonly anyRunning = computed(() => this.list().some((j) => j.running));

  constructor() {
    let timer: ReturnType<typeof setTimeout> | null = null;
    effect(() => {
      if (timer) clearTimeout(timer);
      timer = this.anyRunning() ? setTimeout(() => this.jobs.reload(), POLL_MS) : null;
    });
    inject(DestroyRef).onDestroy(() => timer && clearTimeout(timer));
  }

  protected state(job: JobView): string {
    if (job.running) return 'running';
    return (job.last as JobRunView | null | undefined)?.status ?? 'never';
  }

  protected stateClass(job: JobView): string {
    const s = this.state(job);
    return s === 'failed' ? 'text-bad!' : s === 'succeeded' ? 'text-good!' : '';
  }

  protected async run(job: JobView): Promise<void> {
    try {
      await this.api.invoke(adminRunJob, { name: job.name }, apiContext({ inline: ['conflict'] }));
      this.notifier.success(this.transloco.translate('admin.jobs.started', { name: job.name }));
    } catch (error) {
      if (problemOf(error)?.errorCode !== 'conflict') throw error;
      this.notifier.error(
        this.transloco.translate('admin.jobs.alreadyRunning', { name: job.name }),
      );
    }
    this.jobs.reload();
  }
}
