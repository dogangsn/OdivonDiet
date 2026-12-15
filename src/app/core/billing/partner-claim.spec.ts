import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthStore } from '../auth/auth-store';
import { PENDING_PARTNER_KEY, PartnerClaim, capturePartnerFromUrl, pendingPartner, setPendingPartner } from './partner-claim';

describe('PartnerClaim', () => {
  let http: HttpTestingController;
  let claim: PartnerClaim;
  let session: Record<string, unknown> | null;

  beforeEach(() => {
    localStorage.clear();
    session = { name: 'D', email: 'd@x.com', demo: false, role: 'dietitian' };
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthStore, useValue: { session: () => session } }],
    });
    http = TestBed.inject(HttpTestingController);
    claim = TestBed.inject(PartnerClaim);
  });

  it('keeps the first partner link and lets a typed code replace only a typed one', () => {
    expect(capturePartnerFromUrl('?partner=pk7m-2qxa')).toBe('PK7M2QXA');
    expect(pendingPartner()).toEqual({ code: 'PK7M2QXA', source: 'link' });
    expect(capturePartnerFromUrl('?partner=PZZZZZZZ')).toBe('PK7M2QXA');
    expect(capturePartnerFromUrl('?ref=K7M2QX')).toBe('PK7M2QXA');
    localStorage.clear();
    setPendingPartner('pab', 'code');
    expect(pendingPartner()).toBeNull();
  });

  it('claims the saved code once for the clinic owner (enveloped response)', async () => {
    setPendingPartner('PK7M2QXA', 'link');
    const done = claim.claimPending();
    const req = http.expectOne(r => r.url.endsWith('/partners/attribution/claim'));
    expect(req.request.body).toEqual({ code: 'PK7M2QXA', source: 'link' });
    req.flush({ success: true, data: { claimed: true } });
    expect(await done).toBe(true);
    expect(localStorage.getItem(PENDING_PARTNER_KEY)).toBeNull();
  });

  it('drops a code MainAPI rejects and keeps it when the endpoint is missing', async () => {
    setPendingPartner('PK7M2QXA', 'code');
    let done = claim.claimPending();
    http.expectOne(r => r.url.endsWith('/claim')).flush({ message: 'Cannot POST' }, { status: 404, statusText: 'Not Found' });
    expect(await done).toBe(false);
    expect(pendingPartner()?.code).toBe('PK7M2QXA');

    done = claim.claimPending();
    http
      .expectOne(r => r.url.endsWith('/claim'))
      .flush({ success: false, error: { code: 'PARTNER_INVALID', message: 'Geçersiz kod' } }, { status: 400, statusText: 'Bad Request' });
    expect(await done).toBe(false);
    expect(pendingPartner()).toBeNull();
  });

  it('does nothing for demo sessions and clinic members', async () => {
    setPendingPartner('PK7M2QXA', 'code');
    session = { name: 'D', email: 'd@x.com', demo: true };
    expect(await claim.claimPending()).toBe(false);
    session = { name: 'D', email: 'd@x.com', demo: false, role: 'member' };
    expect(await claim.claimPending()).toBe(false);
    http.expectNone(() => true);
    expect(pendingPartner()?.code).toBe('PK7M2QXA');
  });
});
