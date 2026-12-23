import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { BUILD_INFO } from '../version/build-info';

/** MainAPI endpoint; entries appear in the platform panel's error logs (module diet). */
export const CLIENT_ERROR_URL = `${environment.apiBaseUrl}/diet/public/client-error`;
const MAX_REPORTS_PER_PAGE = 15;

/** Errors we can't act on: browser extensions, benign layout warnings, failed requests (the API logs those). */
export function shouldReport(error: unknown, message: string, stack: string): boolean {
  if (!message) return false;
  if (error instanceof HttpErrorResponse) return false;
  if (/ResizeObserver loop|Script error\.?$|Non-Error promise rejection/i.test(message)) return false;
  if (/(chrome|moz|safari(-web)?)-extension:\/\//.test(stack)) return false;
  return true;
}

function describe(error: unknown): { message: string; stack: string } {
  const value = (error as { rejection?: unknown })?.rejection ?? error;
  if (value instanceof Error) return { message: `${value.name}: ${value.message}`, stack: value.stack ?? '' };
  if (typeof value === 'string') return { message: value, stack: '' };
  try {
    return { message: JSON.stringify(value)?.slice(0, 500) ?? String(value), stack: '' };
  } catch {
    return { message: String(value), stack: '' };
  }
}

/**
 * Keeps Angular's console logging and also sends each distinct uncaught error once to MainAPI,
 * so problems customers hit in production are visible without them having to report them.
 */
@Injectable()
export class RemoteErrorHandler extends ErrorHandler {
  private readonly seen = new Set<string>();

  override handleError(error: unknown): void {
    super.handleError(error);
    try {
      this.report(error);
    } catch {
      // Reporting must never throw from the error handler.
    }
  }

  private report(error: unknown): void {
    const { message, stack } = describe(error);
    if (!shouldReport(error, message, stack)) return;
    const key = message.slice(0, 200);
    if (this.seen.has(key) || this.seen.size >= MAX_REPORTS_PER_PAGE) return;
    this.seen.add(key);
    if (typeof fetch !== 'function' || typeof location === 'undefined') return;
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;
    void fetch(CLIENT_ERROR_URL, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: message.slice(0, 1000),
        stack: stack.slice(0, 4000) || undefined,
        path: location.pathname.slice(0, 300),
        version: BUILD_INFO.buildId.slice(0, 60),
        app: 'web',
      }),
    }).catch(() => undefined);
  }
}
