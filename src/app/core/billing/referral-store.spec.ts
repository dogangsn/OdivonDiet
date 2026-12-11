import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthStore } from '../auth/auth-store';
import { PENDING_REF_KEY, ReferralStore, capturePendingRef, normalizeRef } from './referral-store';
import { SubscriptionStore } from './subscription-store';

describe('ReferralStore', () => {
  let http: HttpTestingController;
  let store: ReferralStore;
  let reloads = 0;

  beforeEach(() => {
    localStorage.clear();
    reloads = 0;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthStore,
          useValue: {
            session: () => ({ name: 'D', email: 'd@x.com', demo: false, role: 'dietitian' }),
          },
        },
        { provide: SubscriptionStore, useValue: { reload: async () => void reloads++ } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ReferralStore);
  });

  it('keeps only real-looking codes from the link', () => {
    expect(normalizeRef(' k7m-2qx ')).toBe('K7M2QX');
    expect(capturePendingRef('ab')).toBe('');
    expect(localStorage.getItem(PENDING_REF_KEY)).toBeNull();
    expect(capturePendingRef('k7m2qx')).toBe('K7M2QX');
    expect(localStorage.getItem(PENDING_REF_KEY)).toBe('K7M2QX');
  });

  it('claims a saved code once and refreshes the trial', async () => {
    capturePendingRef('K7M2QX');
    const done = store.claimPending();
    const req = http.expectOne((r) => r.url.endsWith('/diet/referral/claim'));
    expect(req.request.body).toEqual({ code: 'K7M2QX' });
    req.flush({ claimed: true });
    expect(await done).toBe(true);
    expect(reloads).toBe(1);
    expect(localStorage.getItem(PENDING_REF_KEY)).toBeNull();
  });

  it('keeps the code while the server has no referral program yet', async () => {
    capturePendingRef('K7M2QX');
    const done = store.claimPending();
    http
      .expectOne((r) => r.url.endsWith('/claim'))
      .flush({ message: 'Cannot POST' }, { status: 404, statusText: 'Not Found' });
    expect(await done).toBe(false);
    expect(localStorage.getItem(PENDING_REF_KEY)).toBe('K7M2QX');
  });

  it('drops a code the server rejects', async () => {
    capturePendingRef('NOPE99');
    const done = store.claimPending();
    http
      .expectOne((r) => r.url.endsWith('/claim'))
      .flush(
        { error: { code: 'DIET_RECORD_NOT_FOUND' } },
        { status: 404, statusText: 'Not Found' },
      );
    expect(await done).toBe(false);
    expect(localStorage.getItem(PENDING_REF_KEY)).toBeNull();
  });
});
