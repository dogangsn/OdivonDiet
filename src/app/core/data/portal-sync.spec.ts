import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MemberPortal } from './member-portal';
import { PortalSync } from './portal-sync';

const BASE = 'https://mainapi.odivon.com/api/v1/diet/portal';
const now = '2026-11-20T09:00:00.000Z';

const client = {
  id: 'c-9',
  firstName: 'Elif',
  lastName: 'Kaya',
  email: 'elif@ornek.com',
  phone: '',
  birthDate: null,
  sex: 'female',
  heightCm: 165,
  startWeightKg: 82,
  targetWeightKg: 68,
  currentWeightKg: 78,
  activity: 'light',
  program: 'weight_loss',
  conditions: [],
  allergies: ['Fıstık'],
  consentAt: null,
  status: 'active',
  createdAt: now,
  goalProgressPct: 29,
};

const ok = <T>(data: T) => ({ success: true, data });

describe('PortalSync (real client account)', () => {
  let http: HttpTestingController;
  let sync: PortalSync;
  let member: MemberPortal;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'odivon:session',
      JSON.stringify({ name: 'Elif Kaya', email: 'elif@ornek.com', demo: false, sample: false, role: 'member', clientId: 'c-9' }),
    );
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    sync = TestBed.inject(PortalSync);
    member = TestBed.inject(MemberPortal);
  });

  afterEach(() => {
    sync.stopPolling();
    localStorage.clear();
  });

  function flushLoad(): void {
    http.expectOne(`${BASE}/me`).flush(
      ok({
        client,
        clinic: { name: 'Arslan Beslenme' },
        dietitian: { id: 'd-1', name: 'Dyt. Deniz Arslan' },
        unreadMessages: 1,
        conversation: { memberReadAt: null, staffReadAt: now },
      }),
    );
    http.expectOne(`${BASE}/plans`).flush(ok([]));
    http.expectOne(`${BASE}/measurements`).flush(
      ok([{ id: 'm-1', clientId: 'c-9', date: now, weightKg: 78, waistCm: null, hipCm: null, bodyFatPct: null, note: '', source: 'dietitian' }]),
    );
    http.expectOne(`${BASE}/consultations`).flush(ok([{ id: 'k-1', clientId: 'c-9', at: '2030-01-01T10:00:00Z', channel: 'video', status: 'scheduled', nextAction: '' }]));
    http.expectOne(`${BASE}/messages?limit=200`).flush(
      ok([{ id: 'msg-1', clientId: 'c-9', author: 'dietitian', authorName: 'Dyt. Deniz Arslan', body: 'Merhaba', at: now, attachments: [], taskId: null, requestId: null }]),
    );
    http.expectOne(`${BASE}/tasks`).flush(ok([]));
    http.expectOne(`${BASE}/requests`).flush(ok([]));
  }

  it("loads the client's own records from MainAPI into the portal", async () => {
    expect(member.live()).toBe(true);
    const loaded = sync.ensureLoaded();
    await Promise.resolve();
    flushLoad();
    expect(await loaded).toBe(true);
    expect(member.view()?.client.firstName).toBe('Elif');
    expect(member.view()?.currentWeightKg).toBe(78);
    expect(member.messages()).toHaveLength(1);
    expect(member.unread()).toBe(1);
    expect(member.upcoming()).toHaveLength(1);
    expect(member.consultations().some((c) => 'notes' in c)).toBe(false);
    expect(sync.dietitianName()).toBe('Dyt. Deniz Arslan');
  });

  it('sends messages to MainAPI instead of the local store', async () => {
    const loaded = sync.ensureLoaded();
    await Promise.resolve();
    flushLoad();
    await loaded;
    member.send('Teşekkürler');
    const post = http.expectOne(`${BASE}/messages`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ body: 'Teşekkürler' });
    post.flush(ok({ id: 'msg-2' }));
  });

  it('reports a closed portal as denied', async () => {
    const loaded = sync.ensureLoaded();
    await Promise.resolve();
    http
      .expectOne(`${BASE}/me`)
      .flush({ success: false, error: { code: 'DIET_PORTAL_FORBIDDEN', message: 'kapalı' } }, { status: 403, statusText: 'Forbidden' });
    for (const path of ['/plans', '/measurements', '/consultations', '/messages?limit=200', '/tasks', '/requests'])
      http.expectOne(`${BASE}${path}`).flush(ok([]));
    expect(await loaded).toBe(false);
    expect(sync.status()).toBe('denied');
  });
});
