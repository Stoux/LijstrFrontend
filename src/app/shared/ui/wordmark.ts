import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-wordmark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block leading-none whitespace-nowrap' },
  template: `<span class="font-display tracking-[0.08em]" aria-label="Lijstr"
    ><span class="text-primary" aria-hidden="true">▌</span>LIJSTR</span
  >`,
})
export class Wordmark {}
