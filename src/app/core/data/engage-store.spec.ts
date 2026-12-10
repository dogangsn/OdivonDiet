import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EngageStore } from './engage-store';

const API = 'https://mainapi.odivon.com/api/v1';
const now = '2026-12-09T09:00:00.000Z';
const ok = <T>(data: T) => ({ success: true, data });

const localEntry = {
  id: 'wl-local',
  clientId: null,
  name: 'Ayşe Kaya',
  phone: '0532 111 22 33',
  preferredDays: [2],
  preferredTimes: 'Sabah',
  channel: 'clinic',
  note: '',
  status: 'waiting',
  createdAt: now,
};

describe('EngageStore front desk (real account)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'odivon:session',
      JSON.stringify({ name: 'Dyt. Deniz', email: 'dyt@ornek.com', demo: false, sample: false, role: 'dietitian' }),
    );
    localStorage.setItem(
      'odivon:ws:dyt@ornek.com:engage',
      JSON.stringify({ waitlist: [localEntry], branches: [], cashIgnored: ['k-1'] }),
    );
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => localStorage.clear());

  /** Answers every pending request; front-desk lists come back empty, the rest 404. */
  function answerLoads(): void {
    for (const req of http.match(() => true)) {
      const url = req.request.url;
      if (req.request.method !== 'GET') continue;
      if (url === `${API}/diet/waitlist` || url === `${API}/diet/branches`) req.flush(ok([]));
      else if (url === `${API}/diet/cash-check`) req.flush(ok({ ignored: [] }));
      else req.flush('', { status: 404, statusText: 'Not Found' });
    }
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  }

  it('uploads browser-only wait list and cash marks once, then uses the server', async () => {
    const store = TestBed.inject(EngageStore);
    TestBed.tick();
    expect(store.waitlist().map((w) => w.id)).toEqual(['wl-local']);
    answerLoads();
    await settle();

    const post: TestRequest = http.expectOne({ method: 'POST', url: `${API}/diet/waitlist` });
    expect(post.request.body).toMatchObject({ name: 'Ayşe Kaya', preferredDays: [2] });
    expect(post.request.body.id).toBeUndefined();
    post.flush(ok({ ...localEntry, id: 'srv-1' }));
    await settle();

    const put = http.expectOne({ method: 'PUT', url: `${API}/diet/cash-check/k-1` });
    expect(put.request.body).toEqual({ ignored: true });
    put.flush(ok({ ignored: ['k-1'] }));
    await settle();

    expect(store.waitlist().map((w) => w.id)).toEqual(['srv-1']);
    expect(store.cashIgnored()).toEqual(['k-1']);
    expect(localStorage.getItem('odivon:ws:dyt@ornek.com:engage-desk-synced')).toBe('true');

    const done = store.setWaitlistStatus('srv-1', 'booked');
    expect(store.waitlist()[0].status).toBe('booked');
    const patch = http.expectOne({ method: 'PATCH', url: `${API}/diet/waitlist/srv-1` });
    expect(patch.request.body).toEqual({ status: 'booked' });
    patch.flush(ok({ ...localEntry, id: 'srv-1', status: 'booked' }));
    await done;
  });

  it('saves the site with only the fields MainAPI accepts', async () => {
    const store = TestBed.inject(EngageStore);
    TestBed.tick();
    answerLoads();
    await settle();
    for (const req of http.match(() => true)) req.flush(ok({}));
    const serverCopy = { ...store.site(), id: 'site', createdAt: now, consentVersion: '3' };
    const saving = store.saveSite({ ...serverCopy, title: 'Arslan' } as never);
    const put = http.expectOne({ method: 'PUT', url: `${API}/diet/site` });
    expect(put.request.body.title).toBe('Arslan');
    expect(put.request.body.id).toBeUndefined();
    expect(put.request.body.createdAt).toBeUndefined();
    expect(put.request.body.consentVersion).toBeUndefined();
    expect('customDomain' in put.request.body).toBe(false);
    put.flush(ok({ ...serverCopy, title: 'Arslan' }));
    await saving;

    const withDomain = store.saveSite({ ...store.site(), customDomain: 'www.arslan.com' });
    const put2 = http.expectOne({ method: 'PUT', url: `${API}/diet/site` });
    expect(put2.request.body.customDomain).toBe('www.arslan.com');
    put2.flush(ok({ ...store.site(), customDomain: 'www.arslan.com' }));
    await withDomain;
  });
});
