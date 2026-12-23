import { HttpErrorResponse } from '@angular/common/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENT_ERROR_URL, RemoteErrorHandler, shouldReport } from './remote-error-handler';

describe('RemoteErrorHandler', () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
  let originalHost: PropertyDescriptor | undefined;

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    originalHost = Object.getOwnPropertyDescriptor(globalThis, 'location');
    vi.stubGlobal('location', { hostname: 'diet.odivon.com', pathname: '/clients/42' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (originalHost) Object.defineProperty(globalThis, 'location', originalHost);
  });

  it('sends each distinct error once to MainAPI', () => {
    const handler = new RemoteErrorHandler();
    handler.handleError(new TypeError('x is undefined'));
    handler.handleError(new TypeError('x is undefined'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CLIENT_ERROR_URL);
    expect(JSON.parse(init.body as string)).toMatchObject({
      message: 'TypeError: x is undefined',
      path: '/clients/42',
      app: 'web',
    });
  });

  it('unwraps unhandled promise rejections', () => {
    new RemoteErrorHandler().handleError({ rejection: new Error('boom') });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).message).toBe('Error: boom');
  });

  it('does not report locally', () => {
    vi.stubGlobal('location', { hostname: 'localhost', pathname: '/' });
    new RemoteErrorHandler().handleError(new Error('dev'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips noise and failed HTTP requests', () => {
    expect(shouldReport(new HttpErrorResponse({ status: 500 }), 'Http failure', '')).toBe(false);
    expect(shouldReport(new Error(), 'ResizeObserver loop limit exceeded', '')).toBe(false);
    expect(shouldReport(new Error(), 'Error: x', 'at chrome-extension://abc/x.js')).toBe(false);
    expect(shouldReport(new Error(), 'Error: real', 'at main.js')).toBe(true);
  });
});
