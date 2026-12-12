import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ListMemory } from './list-memory';
import { VirtualList, VirtualRow } from './virtual-list';

@Component({ template: '' })
class Elsewhere {}

@Component({
  imports: [VirtualList, VirtualRow],
  template: `
    <app-virtual-list
      [count]="count()"
      [size]="size()"
      [key]="key"
      [stickyTop]="100"
      memoryId="films"
      viewKey="hybrid"
    >
      <ng-template appVirtualRow let-i
        ><div class="row">{{ i }}</div></ng-template
      >
    </app-virtual-list>
  `,
})
class Host {
  readonly count = signal(100);
  /** Alternating 100 / 50 px rows. */
  readonly size = signal((i: number) => (i % 2 ? 50 : 100));
  readonly key = (i: number) => `k${i}`;
  readonly list = viewChild.required(VirtualList);
}

describe('VirtualList', () => {
  let scrollY = 0;
  const scrolls: number[] = [];

  beforeEach(() => {
    // jsdom has no layout: a tall page, a scroll position we control, no resize observer
    scrollY = 0;
    scrolls.length = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollY });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 100_000,
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(((options: ScrollToOptions) => {
      scrollY = options.top ?? 0;
      scrolls.push(scrollY);
    }) as typeof window.scrollTo);
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: Elsewhere }])],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture;
  }

  it('renders a window of rows, not all of them', async () => {
    const fixture = await render();
    const rows = fixture.nativeElement.querySelectorAll('.row').length;
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(100);
    expect(fixture.componentInstance.list().rendered()).toBe(rows);
  });

  it('computes offsets from the sizes, without measuring', async () => {
    const list = (await render()).componentInstance.list();
    expect(list.offsetOf(0)).toBe(0);
    expect(list.offsetOf(4)).toBe(300);
    expect(list.offsetOf(100)).toBe(7500);
  });

  it('jumps so the row sits right under the sticky bars', async () => {
    const list = (await render()).componentInstance.list();
    list.jumpTo(4);
    expect(scrolls.at(-1)).toBe(200);
  });

  it('anchors on the row under the sticky bars', async () => {
    const list = (await render()).componentInstance.list();
    scrollY = 260;
    // the line is at 360: row 4 spans 300-400
    expect(list.anchor()).toEqual({ key: 'k4', index: 4, delta: 40 });
  });

  it('keeps the anchor row in place when the rows above change height', async () => {
    const fixture = await render();
    const list = fixture.componentInstance.list();
    scrollY = 260;

    list.keepAnchor(() => fixture.componentInstance.size.set(() => 100));
    await fixture.whenStable();

    // row 4 now starts at 400; it stays 40 px from the top
    expect(scrolls.at(-1)).toBe(360);
  });

  it('does nothing when nothing above the anchor moved', async () => {
    const fixture = await render();
    const list = fixture.componentInstance.list();
    scrollY = 260;
    const before = scrolls.length;

    list.keepAnchor(() => fixture.componentInstance.count.set(200));
    await fixture.whenStable();

    expect(scrolls.length).toBe(before);
  });

  it('remembers the place when navigating away', async () => {
    await render();
    scrollY = 260;

    await TestBed.inject(Router).navigateByUrl('/elsewhere');

    expect(TestBed.inject(ListMemory).take('films', 'hybrid')).toMatchObject({
      key: 'k4',
      delta: 40,
    });
  });
});
