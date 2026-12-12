import { toBlob } from 'html-to-image';

/** A transparent pixel for images html-to-image can't fetch (a poster without CORS, offline). */
const PLACEHOLDER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** The card's DOM as a PNG, at `width` real pixels. */
export async function cardImage(node: HTMLElement, width: number): Promise<Blob> {
  const blob = await toBlob(node, {
    pixelRatio: width / node.offsetWidth,
    cacheBust: false,
    imagePlaceholder: PLACEHOLDER,
  });
  if (!blob) {
    throw new Error('No image');
  }
  return blob;
}

/**
 * The native share sheet when the device can share files (phones), else a download. Returns how
 * it went; a dismissed share sheet counts as done.
 */
export async function shareOrDownload(
  blob: Blob,
  fileName: string,
  prefer: 'share' | 'download',
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], fileName, { type: 'image/png' });
  if (prefer === 'share' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        throw error;
      }
    }
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
