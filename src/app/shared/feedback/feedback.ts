import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** The API takes png/jpeg/webp up to 3 MB; a JPEG of the page at this width stays well under. */
const SHOT_WIDTH = 1280;
const SHOT_MAX_HEIGHT = 4000;
const SHOT_QUALITY = 0.8;

/**
 * The in-app feedback form (menu, about page, crash screen): text, the page URL, and optionally
 * a screenshot of the page behind it. Lands in the admin's feedback list.
 */
@Injectable({ providedIn: 'root' })
export class Feedback {
  private readonly http = inject(HttpClient);

  /** The page URL the form is about; null = closed. */
  readonly openFor = signal<string | null>(null);

  open(pageUrl = location.pathname + location.search): void {
    this.openFor.set(pageUrl);
  }

  close(): void {
    this.openFor.set(null);
  }

  /**
   * Everything as multipart fields: the generated `sendFeedback` puts `text` in the query string,
   * too short for 4000 characters (Spring reads `@RequestParam` from either).
   */
  async send(text: string, pageUrl: string, screenshot: Blob | null): Promise<void> {
    const form = new FormData();
    form.set('text', text);
    form.set('pageUrl', pageUrl);
    if (screenshot) form.set('screenshot', screenshot, 'screenshot.jpg');
    await firstValueFrom(this.http.post<{ id: number }>('/api/v1/feedback', form));
  }

  /** The page content (not the dialog, which lives outside `<main>`) as a JPEG. */
  async screenshot(): Promise<Blob | null> {
    const node = document.querySelector('main') ?? document.body;
    const { toCanvas } = await import('html-to-image');
    const width = node.scrollWidth;
    const height = Math.min(node.scrollHeight, SHOT_MAX_HEIGHT);
    const canvas = await toCanvas(node as HTMLElement, {
      width,
      height,
      pixelRatio: Math.min(1, SHOT_WIDTH / width),
      cacheBust: false,
      // posters without CORS headers would fail the whole shot
      imagePlaceholder:
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      backgroundColor: getComputedStyle(document.body).backgroundColor,
    });
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', SHOT_QUALITY));
  }
}
