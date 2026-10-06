export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/**
 * Share the result text: the native share sheet when the browser has one,
 * otherwise the clipboard (async API, then the legacy execCommand path).
 * Never throws: every path fails gracefully to a reported outcome.
 */
export async function shareText(text: string): Promise<ShareOutcome> {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;

  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
      // Share is present but refused (permissions, unsupported data): fall back to copying.
    }
  }

  try {
    if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // Clipboard blocked (insecure context, permissions): try the legacy path.
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (ok) return 'copied';
  } catch {
    // Nothing else to try.
  }
  return 'failed';
}
