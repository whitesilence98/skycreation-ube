import type { PortraitCaptureOptions } from '@/lib/portrait/offscreenCapture';

type PortraitCaptureHandler = (opts?: PortraitCaptureOptions) => Promise<string | null>;

let handler: PortraitCaptureHandler | undefined;

export function registerPortraitCapture(fn: PortraitCaptureHandler) {
  handler = fn;
}

export function unregisterPortraitCapture(fn: PortraitCaptureHandler) {
  if (handler === fn) handler = undefined;
}

export async function requestPortraitCapture(opts?: PortraitCaptureOptions): Promise<string | null> {
  if (!handler) return null;
  try {
    return await handler(opts);
  } catch {
    return null;
  }
}
