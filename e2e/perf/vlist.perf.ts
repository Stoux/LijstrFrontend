import { mkdirSync, writeFileSync } from 'node:fs';
import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from '../fixtures';

interface Probe {
  longTasks: { start: number; duration: number }[];
  events: { name: string; duration: number }[];
  frames: number[];
  blank: number;
  maxY: number;
  recording: boolean;
}

interface Visible {
  key: string;
  index: number;
  top: number;
}

declare global {
  interface Window {
    __probe: Probe;
  }
}

type Layout = 'hybrid' | 'grid' | 'matrix';

/** How far to scroll before the full list lands: inside the 60-row head, and past it. */
const SCROLL: Record<Layout, { inHead: number; pastHead: number }> = {
  hybrid: { inHead: 1200, pastHead: 9000 },
  grid: { inHead: 1200, pastHead: 8000 },
  matrix: { inHead: 600, pastHead: 3000 },
};
const FLING = 6000;
const OUT = 'test-results/vlist-perf';

/** Runs before the app: long tasks and slow input events from the very first moment. */
function installProbe(): void {
  const probe: Probe = {
    longTasks: [],
    events: [],
    frames: [],
    blank: 0,
    maxY: 0,
    recording: false,
  };
  window.__probe = probe;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        probe.longTasks.push({ start: e.startTime, duration: e.duration });
      }
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    // WebKit has no long task API
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        probe.events.push({ name: e.name, duration: e.duration });
      }
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  } catch {
    // no Event Timing API
  }
}

/** Per frame: is the viewport below the sticky bars covered by rendered rows? Read from styles, no layout. */
function startRecording(): void {
  const probe = window.__probe;
  const list = document.querySelector<HTMLElement>('app-virtual-list');
  const page = document.querySelector<HTMLElement>('app-vlist-spike-page');
  if (!list || !page) {
    throw new Error('no list');
  }
  const margin = list.getBoundingClientRect().top + window.scrollY;
  const sticky = Number(page.dataset['stickyTop']);
  probe.frames = [];
  probe.blank = 0;
  probe.maxY = 0;
  probe.recording = true;
  const loop = (time: number) => {
    probe.frames.push(time);
    probe.maxY = Math.max(probe.maxY, window.scrollY);
    const top = Math.max(0, window.scrollY - margin + sticky);
    const bottom = Math.min(parseFloat(list.style.height), window.scrollY - margin + innerHeight);
    let lo = Infinity;
    let hi = -Infinity;
    for (const row of list.querySelectorAll<HTMLElement>(':scope > [data-index]')) {
      const y = Number(/translateY\((.+)px\)/.exec(row.style.transform)?.[1] ?? NaN);
      const h = parseFloat(row.style.height);
      if (!Number.isNaN(y) && !Number.isNaN(h)) {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y + h);
      }
    }
    if (bottom > top && (lo > top + 1 || hi < bottom - 1)) {
      probe.blank++;
    }
    if (probe.recording) {
      requestAnimationFrame(loop);
    }
  };
  requestAnimationFrame(loop);
}

function firstVisible(page: Page): Promise<Visible> {
  return page.evaluate(() => {
    const sticky = Number(
      document.querySelector<HTMLElement>('app-vlist-spike-page')?.dataset['stickyTop'] ?? 0,
    );
    let best: Visible | undefined;
    for (const row of document.querySelectorAll<HTMLElement>('app-virtual-list > [data-key]')) {
      const rect = row.getBoundingClientRect();
      // a pixel of slack: scroll positions are whole (device) pixels
      if (rect.bottom > sticky + 1 && (!best || rect.top < best.top)) {
        best = {
          key: row.dataset['key'] ?? '',
          index: Number(row.dataset['index']),
          top: rect.top,
        };
      }
    }
    if (!best) {
      throw new Error('no rows');
    }
    return best;
  });
}

const frames = (page: Page, n = 2) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let left = count;
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    n,
  );

const markTime = (page: Page, name: string) =>
  page
    .waitForFunction((n) => performance.getEntriesByName(n)[0]?.startTime, name, {
      timeout: 60_000,
    })
    .then((handle) => handle.jsonValue() as Promise<number>);

const round = (value: number) => Math.round(value * 10) / 10;

function frameStats(times: number[]) {
  const intervals = times.slice(1).map((t, i) => t - times[i]);
  const sorted = [...intervals].sort((a, b) => a - b);
  const duration = times.at(-1)! - times[0];
  return {
    frames: times.length,
    fps: round(((times.length - 1) / duration) * 1000),
    p95FrameMs: round(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
    framesOver33ms: intervals.filter((i) => i > 33.4).length,
    worstFrameMs: round(sorted.at(-1) ?? 0),
  };
}

/** Load, scroll `distance` before the full list lands, and report how far the anchor row moved. */
async function swapJump(page: Page, layout: Layout, distance: number) {
  await page.goto(`/dev/lijst?layout=${layout}&headDelay=150&fullDelay=3000`);
  const headArrived = await markTime(page, 'vlist:head-arrived');
  const headRendered = await markTime(page, 'vlist:head-rendered');
  await frames(page);
  const firstPaint = await page.evaluate(
    () => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
  );
  await page.evaluate((dy) => window.scrollBy(0, dy), distance);
  await frames(page, 3);
  const before = await firstVisible(page);
  await markTime(page, 'vlist:full-rendered');
  await frames(page, 3);
  const after = await firstVisible(page);
  return {
    load: {
      fcpMs: firstPaint && round(firstPaint),
      headArrivedMs: round(headArrived),
      firstRowsMs: round(headRendered),
    },
    swap: {
      scrolled: distance,
      sameRow: before.index === after.index,
      jumpPx: round(after.top - before.top),
    },
  };
}

async function fling(page: Page, cdp: CDPSession | null, down: boolean): Promise<void> {
  if (cdp) {
    // a real touch fling through the compositor, momentum included
    await cdp.send('Input.synthesizeScrollGesture', {
      x: 195,
      y: 500,
      yDistance: down ? -FLING : FLING,
      speed: 4000,
      gestureSourceType: 'touch',
      repeatCount: down ? 3 : 1,
      repeatDelayMs: 50,
    });
  } else {
    // WebKit: no synthetic touch scrolling in Playwright; a long smooth scroll instead
    await page.evaluate(
      (dy) =>
        new Promise<void>((resolve) => {
          window.scrollBy({ top: dy, behavior: 'smooth' });
          let last = -1;
          const check = () => {
            if (window.scrollY === last) {
              resolve();
            } else {
              last = window.scrollY;
              setTimeout(check, 150);
            }
          };
          setTimeout(check, 150);
        }),
      down ? 3 * FLING : -FLING,
    );
  }
}

for (const layout of ['hybrid', 'grid', 'matrix'] as const) {
  test(layout, async ({ page, browserName }, info) => {
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    // a mid-range phone is about 4x slower than this machine; THROTTLE=1 for a baseline
    await cdp?.send('Emulation.setCPUThrottlingRate', {
      rate: Number(process.env['THROTTLE'] ?? 4),
    });
    await page.addInitScript(installProbe);

    const inHead = await swapJump(page, layout, SCROLL[layout].inHead);
    const pastHead = await swapJump(page, layout, SCROLL[layout].pastHead);

    // scrolling, on the full list
    await page.evaluate(() => window.scrollTo(0, 0));
    await frames(page, 5);
    await page.evaluate(() => (window.__probe.longTasks = []));
    await page.evaluate(startRecording);
    await fling(page, cdp, true);
    await fling(page, cdp, false);
    await frames(page, 10);
    const scroll = await page.evaluate(() => {
      const probe = window.__probe;
      probe.recording = false;
      return {
        times: probe.frames,
        blank: probe.blank,
        longTasks: probe.longTasks.map((t) => t.duration),
        maxY: probe.maxY,
        endY: window.scrollY,
      };
    });

    // a jump from the rail: exact, and how long the tap took (Event Timing)
    await page.evaluate(() => (window.__probe.events = []));
    const sticky = await page
      .locator('app-vlist-spike-page')
      .evaluate((el) => Number((el as HTMLElement).dataset['stickyTop']));
    const tappedAt = Date.now();
    await page.getByTestId('jumper').locator('[role=slider] span').nth(2).click();
    // until the target row sits under the sticky bars (TanStack may hold a write back on iOS);
    // a read between the scroll and the next render can find no rows, so tolerate that
    const read = () => firstVisible(page).catch(() => null);
    let landed = await read();
    while ((!landed || Math.abs(landed.top - sticky) >= 1.5) && Date.now() - tappedAt < 3000) {
      await frames(page, 1);
      landed = await read();
    }
    const settleMs = Date.now() - tappedAt;
    if (!landed) {
      throw new Error('no rows after the jump');
    }

    const page2 = await page.evaluate(() => ({
      domNodes: document.getElementsByTagName('*').length,
      rows: document.querySelectorAll('app-virtual-list > [data-index]').length,
      fullHydrateMs: performance.getEntriesByName('vlist:full-hydrate')[0]?.duration ?? null,
      sortMs: Math.max(...performance.getEntriesByName('vlist:sort').map((e) => e.duration)),
      slowestTapMs: Math.max(0, ...window.__probe.events.map((e) => e.duration)),
    }));

    const result = {
      project: info.project.name,
      layout,
      load: inHead.load,
      swapInHead: inHead.swap,
      swapPastHead: pastHead.swap,
      scroll: {
        travelledPx: Math.round(scroll.maxY + (scroll.maxY - scroll.endY)),
        ...frameStats(scroll.times),
        blankFrames: scroll.blank,
        longTasks: scroll.longTasks.length,
        longestTaskMs: round(Math.max(0, ...scroll.longTasks)),
      },
      jump: {
        offFromStickyPx: round(landed.top - sticky),
        // wall clock from Playwright, so it includes a round trip or two
        settleMs,
        slowestTapMs: round(page2.slowestTapMs),
      },
      dom: { nodes: page2.domNodes, rows: page2.rows },
      pipeline: {
        fullHydrateMs: page2.fullHydrateMs && round(page2.fullHydrateMs),
        sortMs: round(page2.sortMs),
      },
    };
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/${info.project.name}-${layout}.json`, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));

    // the hard requirements; everything else is reported
    expect(result.swapInHead).toEqual({
      scrolled: SCROLL[layout].inHead,
      sameRow: true,
      jumpPx: 0,
    });
    expect(Math.abs(result.swapPastHead.jumpPx)).toBeLessThan(1);
    // WebKit scrolls in whole pixels: up to one off
    expect(Math.abs(result.jump.offFromStickyPx)).toBeLessThan(1.5);
  });
}
