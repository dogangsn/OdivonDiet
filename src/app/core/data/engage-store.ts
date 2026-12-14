import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Booking,
  BookingStatus,
  Branch,
  ClinicSite,
  ConsentForm,
  ConsentFormView,
  LoyaltyCard,
  LoyaltyRules,
  MealLog,
  MealRating,
  MealSlot,
  Order,
  OrderStatus,
  SitePost,
  Survey,
  SurveySummary,
  Voucher,
  WaitlistEntry,
  defaultSite,
} from '../../domain/engage.models';
import { Client, ProgramType, Sex } from '../../domain/diet.models';
import { AuthStore } from '../auth/auth-store';
import { DietStore } from './diet-store';
import { PortalStore } from './portal-store';
import { SAMPLE_WORKSPACE, loadWorkspacePart, saveWorkspacePart } from './workspace';

export interface BookingNewClient {
  sex: Sex;
  heightCm: number;
  startWeightKg: number;
  targetWeightKg: number;
  program?: ProgramType;
}

interface EngageData {
  mealLogs: MealLog[];
  surveys: Survey[];
  consentForms: ConsentForm[];
  loyalty: LoyaltyCard[];
  site: ClinicSite;
  posts: SitePost[];
  bookings: Booking[];
  orders: Order[];
  vouchers: Voucher[];
  /** Front desk (MainAPI `/diet/waitlist|branches|cash-check` for real accounts). */
  waitlist: WaitlistEntry[];
  branches: Branch[];
  /** Kasa kontrolü: consultation ids the dietitian marked as "no payment expected". */
  cashIgnored: string[];
}

function emptyData(): EngageData {
  return {
    mealLogs: [],
    surveys: [],
    consentForms: [],
    loyalty: [],
    site: defaultSite(),
    posts: [],
    bookings: [],
    orders: [],
    vouchers: [],
    waitlist: [],
    branches: [],
    cashIgnored: [],
  };
}

interface Envelope<T> {
  data?: T;
}

function unwrap<T>(value: T | Envelope<T>): T {
  return value &&
    typeof value === 'object' &&
    'data' in (value as object) &&
    (value as Envelope<T>).data !== undefined
    ? ((value as Envelope<T>).data as T)
    : (value as T);
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function code(prefix: string): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const buf = new Uint32Array(8);
  crypto.getRandomValues(buf);
  const chars = [...buf].map((n) => alphabet[n % alphabet.length]);
  return `${prefix}-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

/**
 * Engagement & growth features (photo meal diary, surveys, signed consent, loyalty, clinic
 * website with bookings and online sales, wait list, branches, cash check).
 *
 * Real accounts read and write MainAPI (`/diet/*`, `/diet/portal/*`); the demo and sample
 * workspaces keep the same records locally so every screen works without a backend. Wait
 * list, branches and cash-check marks saved in the browser before they moved to MainAPI are
 * uploaded once on the first remote load.
 */
@Injectable({ providedIn: 'root' })
export class EngageStore {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly base = environment.apiBaseUrl;
  private loaded: string | null = null;
  private reloadGeneration = 0;

  readonly data = signal<EngageData>(emptyData());
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly surveySummaryRemote = signal<SurveySummary | null>(null);
  /** MainAPI serves the front-desk endpoints (until it does, they stay in this browser). */
  private readonly deskRemote = signal(false);

  /** Real (Firebase) account: data lives in MainAPI. */
  readonly remote = computed(() => {
    const s = this.auth.session();
    return !!s && !s.demo && !!this.http;
  });
  readonly isMember = computed(() => this.auth.session()?.role === 'member');
  readonly memberClientId = computed(() =>
    this.isMember() ? (this.auth.session()?.clientId ?? null) : null,
  );

  readonly mealLogs = computed(() => this.data().mealLogs);
  readonly surveys = computed(() => this.data().surveys);
  readonly consentForms = computed(() => this.data().consentForms);
  readonly loyaltyCards = computed(() => this.data().loyalty);
  readonly site = computed(() => this.data().site);
  readonly posts = computed(() => this.data().posts);
  readonly bookings = computed(() => this.data().bookings);
  readonly orders = computed(() => this.data().orders);
  readonly vouchers = computed(() => this.data().vouchers);
  readonly waitlist = computed(() => this.data().waitlist);
  readonly branches = computed(() => this.data().branches);
  readonly cashIgnored = computed(() => this.data().cashIgnored);

  readonly pendingMealLogs = computed(() => this.mealLogs().filter((l) => !l.rating));
  readonly pendingBookings = computed(() => this.bookings().filter((b) => b.status === 'pending'));
  readonly openOrders = computed(() =>
    this.orders().filter((o) => o.status === 'awaiting_payment'),
  );

  readonly surveySummary = computed<SurveySummary>(() => {
    const remote = this.surveySummaryRemote();
    if (this.remote() && remote) return remote;
    const items = this.surveys();
    const avg = items.length ? items.reduce((s, i) => s + i.score, 0) / items.length : null;
    const promoters = items.filter((s) => s.score >= 5).length;
    const detractors = items.filter((s) => s.score <= 3).length;
    return {
      count: items.length,
      average: avg === null ? null : Math.round(avg * 10) / 10,
      nps: items.length ? Math.round(((promoters - detractors) / items.length) * 100) : null,
      reviewOffers: items.filter((s) => s.reviewOffered).length,
    };
  });

  constructor() {
    effect(() => {
      const key = this.diet.workspace();
      untracked(() => this.useWorkspace(key));
    });
  }

  private useWorkspace(key: string): void {
    if (key === this.loaded) return;
    this.loaded = key;
    this.reloadGeneration++;
    this.surveySummaryRemote.set(null);
    this.deskRemote.set(false);
    const saved = loadWorkspacePart<Partial<EngageData>>(key, 'engage');
    const base = emptyData();
    const data = { ...base, ...(saved ?? {}), site: { ...base.site, ...(saved?.site ?? {}) } };
    if (key === SAMPLE_WORKSPACE)
      Object.assign(data, sampleData(this.diet.clients().map((c) => c.id)));
    this.data.set(data);
    if (this.remote()) void this.reload();
  }

  private update(fn: (d: EngageData) => EngageData): void {
    this.data.update(fn);
    if (this.loaded) saveWorkspacePart(this.loaded, 'engage', this.data());
  }

  private get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http!.get<T | Envelope<T>>(`${this.base}${path}`)).then(unwrap);
  }

  private send<T>(
    method: 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.base}${path}`;
    const req =
      method === 'delete'
        ? this.http!.delete<T | Envelope<T>>(url)
        : this.http![method]<T | Envelope<T>>(url, body ?? {});
    return firstValueFrom(req).then(unwrap);
  }

  /** Loads what the signed-in user may see from MainAPI. */
  async reload(): Promise<void> {
    if (!this.remote()) return;
    const gen = ++this.reloadGeneration;
    this.loading.set(true);
    this.error.set(null);
    try {
      if (this.isMember()) {
        const [mealLogs, loyalty] = await Promise.all([
          this.get<MealLog[]>('/diet/portal/meal-logs'),
          this.get<{ rules: LoyaltyRules; card: LoyaltyCard }>('/diet/portal/loyalty').catch(
            () => null,
          ),
        ]);
        if (gen !== this.reloadGeneration) return;
        this.data.update((d) => ({
          ...d,
          mealLogs,
          loyalty: loyalty ? [loyalty.card] : [],
          site: loyalty ? { ...d.site, loyalty: loyalty.rules } : d.site,
        }));
      } else {
        const settled = await Promise.allSettled([
          this.get<MealLog[]>('/diet/meal-logs'),
          this.get<{ items: Survey[]; summary: SurveySummary }>('/diet/surveys'),
          this.get<ConsentForm[]>('/diet/consent-forms'),
          this.get<{ rules: LoyaltyRules; cards: LoyaltyCard[] }>('/diet/loyalty'),
          this.get<ClinicSite>('/diet/site'),
          this.get<SitePost[]>('/diet/posts'),
          this.get<Booking[]>('/diet/bookings'),
          this.get<Order[]>('/diet/orders'),
          this.get<Voucher[]>('/diet/vouchers'),
          this.get<WaitlistEntry[]>('/diet/waitlist'),
          this.get<Branch[]>('/diet/branches'),
          this.get<{ ignored: string[] }>('/diet/cash-check'),
        ]);
        if (gen !== this.reloadGeneration) return;
        const v = <T>(i: number): T | undefined =>
          settled[i].status === 'fulfilled'
            ? (settled[i] as PromiseFulfilledResult<T>).value
            : undefined;
        const surveys = v<{ items: Survey[]; summary: SurveySummary }>(1);
        if (surveys) this.surveySummaryRemote.set(surveys.summary);
        this.data.update((d) => ({
          ...d,
          mealLogs: v<MealLog[]>(0) ?? d.mealLogs,
          surveys: surveys?.items ?? d.surveys,
          consentForms: v<ConsentForm[]>(2) ?? d.consentForms,
          loyalty: v<{ cards: LoyaltyCard[] }>(3)?.cards ?? d.loyalty,
          site: v<ClinicSite>(4) ?? d.site,
          posts: v<SitePost[]>(5) ?? d.posts,
          bookings: v<Booking[]>(6) ?? d.bookings,
          orders: v<Order[]>(7) ?? d.orders,
          vouchers: v<Voucher[]>(8) ?? d.vouchers,
        }));
        const desk = {
          waitlist: v<WaitlistEntry[]>(9),
          branches: v<Branch[]>(10),
          cashIgnored: v<{ ignored: string[] }>(11)?.ignored,
        };
        if (desk.waitlist && desk.branches && desk.cashIgnored) {
          this.deskRemote.set(true);
          await this.syncDesk(desk.waitlist, desk.branches, desk.cashIgnored);
        }
        if (settled.every((s) => s.status === 'rejected')) this.error.set('Sunucuya ulaşılamadı.');
      }
    } catch {
      if (gen === this.reloadGeneration) this.error.set('Sunucuya ulaşılamadı.');
    } finally {
      if (gen === this.reloadGeneration) this.loading.set(false);
    }
  }

  // ---------- meal diary ----------

  async addMealLog(input: {
    date: string;
    slot: MealSlot;
    time?: string;
    note?: string;
    photo?: string;
  }): Promise<void> {
    const clientId = this.memberClientId();
    if (!clientId) throw new Error('Yalnızca danışan hesabı öğün ekleyebilir.');
    if (this.remote()) {
      const log = await this.send<MealLog>('post', '/diet/portal/meal-logs', input);
      this.data.update((d) => ({ ...d, mealLogs: [log, ...d.mealLogs] }));
      return;
    }
    const log: MealLog = {
      id: id('meal'),
      clientId,
      date: input.date,
      slot: input.slot,
      time: input.time ?? null,
      note: input.note?.trim() ?? '',
      photo: input.photo ?? null,
      rating: null,
      comment: '',
      reviewedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.update((d) => ({ ...d, mealLogs: [log, ...d.mealLogs] }));
    this.portal.sendMessage(
      clientId,
      'member',
      this.diet.clientName(clientId),
      `📸 Öğün günlüğü: ${log.note || 'yeni fotoğraf'}`,
    );
  }

  mealLogsFor(clientId: string): MealLog[] {
    return this.mealLogs().filter((l) => l.clientId === clientId);
  }

  async reviewMealLog(logId: string, rating: MealRating, comment: string): Promise<void> {
    if (this.remote()) {
      const saved = await this.send<MealLog>('patch', `/diet/meal-logs/${logId}/review`, {
        rating,
        comment,
      });
      this.data.update((d) => ({
        ...d,
        mealLogs: d.mealLogs.map((l) => (l.id === logId ? saved : l)),
      }));
      return;
    }
    const log = this.mealLogs().find((l) => l.id === logId);
    this.update((d) => ({
      ...d,
      mealLogs: d.mealLogs.map((l) =>
        l.id === logId
          ? { ...l, rating, comment: comment.trim(), reviewedAt: new Date().toISOString() }
          : l,
      ),
    }));
    if (log) {
      const label = { great: 'Harika 👏', ok: 'İdare eder 👍', attention: 'Dikkat ⚠️' }[rating];
      this.portal.sendMessage(
        log.clientId,
        'dietitian',
        this.auth.session()?.name ?? 'Diyetisyen',
        `🍽️ Öğününüz: ${label}${comment ? ` · "${comment}"` : ''}`,
      );
    }
  }

  // ---------- surveys ----------

  async pendingSurvey(): Promise<{ consultationId: string; at: string } | null> {
    const clientId = this.memberClientId();
    if (!clientId) return null;
    if (this.remote())
      return this.get<{ consultationId: string; at: string } | null>('/diet/portal/survey').catch(
        () => null,
      );
    const answered = new Set(
      this.surveys()
        .filter((s) => s.clientId === clientId)
        .map((s) => s.consultationId),
    );
    const last = this.diet
      .consultations()
      .filter((c) => c.clientId === clientId && c.status === 'done' && !answered.has(c.id))
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    return last ? { consultationId: last.id, at: last.at } : null;
  }

  async submitSurvey(
    score: number,
    comment: string,
    consultationId: string | null,
  ): Promise<string | null> {
    const clientId = this.memberClientId();
    if (!clientId) throw new Error('Yalnızca danışan hesabı değerlendirme yapabilir.');
    if (this.remote()) {
      const res = await this.send<{ googleReviewUrl: string | null }>(
        'post',
        '/diet/portal/survey',
        {
          score,
          comment,
          consultationId: consultationId ?? undefined,
        },
      );
      void this.reload();
      return res.googleReviewUrl;
    }
    const site = this.site();
    const reviewOffered = score >= 4 && !!site.googleReviewUrl;
    const survey: Survey = {
      id: id('srv'),
      clientId,
      clientName: this.diet.clientName(clientId),
      consultationId,
      score,
      comment: comment.trim(),
      reviewOffered,
      createdAt: new Date().toISOString(),
    };
    this.update((d) => ({ ...d, surveys: [survey, ...d.surveys] }));
    if (site.loyalty.enabled && site.loyalty.pointsPerSurvey)
      this.addLoyaltyLocal(clientId, site.loyalty.pointsPerSurvey, 0, 'Memnuniyet anketi');
    return reviewOffered ? site.googleReviewUrl : null;
  }

  // ---------- consent ----------

  async consentForm(): Promise<ConsentFormView> {
    const clientId = this.memberClientId();
    if (this.remote() && clientId) return this.get<ConsentFormView>('/diet/portal/consent-form');
    const site = this.site();
    const signed = this.consentForms().find(
      (f) => f.clientId === clientId && f.formVersion === site.consentVersion,
    );
    return {
      title: site.consentTitle,
      text: site.consentText,
      version: site.consentVersion,
      signed: signed
        ? {
            id: signed.id,
            fullName: signed.fullName,
            signedAt: signed.signedAt,
            formVersion: signed.formVersion,
          }
        : null,
    };
  }

  async signConsent(fullName: string, signature: string, formVersion: string): Promise<void> {
    const clientId = this.memberClientId();
    if (!clientId) throw new Error('Yalnızca danışan hesabı imzalayabilir.');
    if (this.remote()) {
      await this.send('post', '/diet/portal/consent-form', {
        fullName,
        signature,
        formVersion,
        accepted: true,
      });
      return;
    }
    const site = this.site();
    const form: ConsentForm = {
      id: id('onam'),
      clientId,
      fullName: fullName.trim(),
      formTitle: site.consentTitle,
      formText: site.consentText,
      formVersion,
      signature,
      signedAt: new Date().toISOString(),
    };
    this.update((d) => ({ ...d, consentForms: [form, ...d.consentForms] }));
    this.diet.recordConsent(clientId);
  }

  consentFormsFor(clientId: string): ConsentForm[] {
    return this.consentForms().filter((f) => f.clientId === clientId);
  }

  // ---------- loyalty ----------

  loyaltyFor(clientId: string): LoyaltyCard {
    return (
      this.loyaltyCards().find((c) => c.clientId === clientId) ?? {
        clientId,
        points: 0,
        stamps: 0,
        rewardsEarned: 0,
        history: [],
      }
    );
  }

  async adjustLoyalty(
    clientId: string,
    points: number,
    stamps: number,
    reason: string,
  ): Promise<void> {
    if (this.remote()) {
      const card = await this.send<LoyaltyCard>('post', `/diet/loyalty/${encodeURIComponent(clientId)}`, {
        points,
        stamps,
        reason,
      });
      this.data.update((d) => ({
        ...d,
        loyalty: [card, ...d.loyalty.filter((c) => c.clientId !== clientId)],
      }));
      return;
    }
    this.addLoyaltyLocal(clientId, points, stamps, reason);
  }

  private addLoyaltyLocal(clientId: string, points: number, stamps: number, reason: string): void {
    const rules = this.site().loyalty;
    const card = this.loyaltyFor(clientId);
    let total = Math.max(0, card.stamps + stamps);
    let rewards = card.rewardsEarned;
    if (rules.stampsForReward > 0) {
      const earned = Math.floor(total / rules.stampsForReward);
      if (earned > 0) {
        total -= earned * rules.stampsForReward;
        rewards += earned;
      }
    }
    const next: LoyaltyCard = {
      clientId,
      points: Math.max(0, card.points + points),
      stamps: total,
      rewardsEarned: rewards,
      history: [{ at: new Date().toISOString(), points, stamps, reason }, ...card.history].slice(
        0,
        100,
      ),
    };
    this.update((d) => ({
      ...d,
      loyalty: [next, ...d.loyalty.filter((c) => c.clientId !== clientId)],
    }));
    if (rewards > card.rewardsEarned) {
      this.portal.sendMessage(
        clientId,
        'dietitian',
        'Odivon',
        `🎁 Tebrikler! Sadakat kartınız doldu: ${rules.rewardText}.`,
      );
    }
  }

  // ---------- site & posts ----------

  async saveSite(patch: Partial<ClinicSite>): Promise<void> {
    if (this.remote()) {
      const saved = await this.send<ClinicSite>('put', '/diet/site', this.siteBody(patch));
      this.data.update((d) => ({ ...d, site: saved }));
      return;
    }
    this.update((d) => {
      const next = { ...d.site, ...patch };
      if (
        patch.consentText !== undefined &&
        patch.consentText.trim() !== d.site.consentText.trim()
      ) {
        next.consentVersion = String((Number(d.site.consentVersion) || 1) + 1);
      }
      return { ...d, site: next };
    });
  }

  /**
   * Only the fields MainAPI accepts (it rejects unknown ones): the panel's copy of the site also
   * carries server fields (id, timestamps, consentVersion). The domain is sent only when it
   * changes, so saving keeps working on a server without custom-domain support.
   */
  private siteBody(patch: Partial<ClinicSite>): Partial<ClinicSite> {
    const keys = Object.keys(defaultSite()).filter(
      (k) => k !== 'consentVersion' && k !== 'customDomain',
    ) as (keyof ClinicSite)[];
    const body: Record<string, unknown> = {};
    for (const k of keys) if (patch[k] !== undefined) body[k] = patch[k];
    if (patch.customDomain !== undefined && patch.customDomain !== (this.site().customDomain ?? '')) {
      body['customDomain'] = patch.customDomain;
    }
    return body as Partial<ClinicSite>;
  }

  async savePost(post: Omit<SitePost, 'id' | 'publishedAt'> & { id?: string }): Promise<void> {
    if (this.remote()) {
      const { id: postId, ...body } = post;
      const saved = postId
        ? await this.send<SitePost>('patch', `/diet/posts/${postId}`, body)
        : await this.send<SitePost>('post', '/diet/posts', body);
      this.data.update((d) => ({
        ...d,
        posts: [saved, ...d.posts.filter((p) => p.id !== saved.id)],
      }));
      return;
    }
    const now = new Date().toISOString();
    const existing = post.id ? this.posts().find((p) => p.id === post.id) : undefined;
    const saved: SitePost = {
      ...post,
      id: post.id ?? id('post'),
      publishedAt: post.published ? (existing?.publishedAt ?? now) : null,
    };
    this.update((d) => ({ ...d, posts: [saved, ...d.posts.filter((p) => p.id !== saved.id)] }));
  }

  async deletePost(postId: string): Promise<void> {
    if (this.remote()) await this.send('delete', `/diet/posts/${postId}`);
    this.update((d) => ({ ...d, posts: d.posts.filter((p) => p.id !== postId) }));
  }

  // ---------- bookings ----------

  /** The panel client with the booking's phone (last 10 digits) or e-mail, if any. */
  clientForBooking(booking: Booking): Client | null {
    const phone = booking.phone.replace(/\D/g, '').slice(-10);
    const email = booking.email.trim().toLowerCase();
    return (
      this.diet
        .clients()
        .find((c) => phone.length === 10 && c.phone.replace(/\D/g, '').slice(-10) === phone) ??
      this.diet.clients().find((c) => !!email && c.email.toLowerCase() === email) ??
      null
    );
  }

  /**
   * Confirms or rejects an online booking. A confirmed booking goes into the calendar: for a
   * known client directly, for someone new after a client record is opened from `newClient`.
   * MainAPI does the same on its side and e-mails the visitor.
   */
  async setBookingStatus(
    bookingId: string,
    status: BookingStatus,
    newClient?: BookingNewClient,
  ): Promise<void> {
    const booking = this.bookings().find((b) => b.id === bookingId);
    if (this.remote()) {
      const saved = await this.send<Booking>('patch', `/diet/bookings/${encodeURIComponent(bookingId)}`, {
        status,
        ...(newClient ? { newClient } : {}),
      });
      this.data.update((d) => ({
        ...d,
        bookings: d.bookings.map((b) => (b.id === bookingId ? saved : b)),
      }));
      if (status === 'confirmed') await this.diet.refresh();
      return;
    }
    this.update((d) => ({
      ...d,
      bookings: d.bookings.map((b) => (b.id === bookingId ? { ...b, status } : b)),
    }));
    if (status !== 'confirmed' || !booking) return;
    let client = this.clientForBooking(booking);
    if (!client && newClient) {
      const words = booking.name.trim().split(/\s+/);
      const lastName = words.length > 1 ? words.pop()! : '';
      client = this.diet.saveClient({
        firstName: words.join(' '),
        lastName,
        email: booking.email,
        phone: booking.phone,
        birthDate: '',
        sex: newClient.sex,
        heightCm: newClient.heightCm,
        startWeightKg: newClient.startWeightKg,
        targetWeightKg: newClient.targetWeightKg,
        activity: 'light',
        program: newClient.program ?? 'healthy',
        conditions: [],
        allergies: [],
        consentAt: null,
        status: 'active',
        clinicalNotes: booking.note ? `Online randevu notu: ${booking.note}` : '',
      });
    }
    if (client) {
      this.diet.addConsultation({
        clientId: client.id,
        at: new Date(`${booking.date}T${booking.time}:00+03:00`).toISOString(),
        durationMin: booking.durationMin,
        channel: booking.channel,
        status: 'scheduled',
        adherence: null,
        notes: `Online randevu${booking.serviceTitle ? ` · ${booking.serviceTitle}` : ''}${booking.note ? ` · ${booking.note}` : ''}`,
        nextAction: '',
      } as never);
    }
  }

  /** Demo only: a sample booking so the screen can be tried without the public site. */
  addLocalBooking(b: Omit<Booking, 'id' | 'status' | 'createdAt'>): void {
    this.update((d) => ({
      ...d,
      bookings: [
        { ...b, id: id('bk'), status: 'pending', createdAt: new Date().toISOString() },
        ...d.bookings,
      ],
    }));
  }

  // ---------- orders & vouchers ----------

  async setOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    if (this.remote()) {
      const saved = await this.send<Order>('patch', `/diet/orders/${orderId}`, { status });
      this.data.update((d) => ({
        ...d,
        orders: d.orders.map((o) => (o.id === orderId ? saved : o)),
      }));
      if (saved.voucherCode) await this.reload();
      return;
    }
    const order = this.orders().find((o) => o.id === orderId);
    if (!order) return;
    let voucherCode = order.voucherCode;
    if (status === 'paid' && order.kind === 'voucher' && !voucherCode) {
      voucherCode = this.issueLocalVoucher(order.amountTl, order.title, order.recipientName).code;
    }
    this.update((d) => ({
      ...d,
      orders: d.orders.map((o) => (o.id === orderId ? { ...o, status, voucherCode } : o)),
    }));
  }

  addLocalOrder(o: Omit<Order, 'id' | 'code' | 'status' | 'voucherCode' | 'createdAt'>): Order {
    const order: Order = {
      ...o,
      id: id('ord'),
      code: code('SIP'),
      status: 'awaiting_payment',
      voucherCode: null,
      createdAt: new Date().toISOString(),
    };
    this.update((d) => ({ ...d, orders: [order, ...d.orders] }));
    return order;
  }

  async createVoucher(amountTl: number, title: string, recipientName: string): Promise<Voucher> {
    if (this.remote()) {
      const v = await this.send<Voucher>('post', '/diet/vouchers', {
        amountTl,
        title,
        recipientName,
      });
      this.data.update((d) => ({ ...d, vouchers: [v, ...d.vouchers] }));
      return v;
    }
    return this.issueLocalVoucher(amountTl, title, recipientName);
  }

  async redeemVoucher(voucherCode: string, clientId?: string): Promise<void> {
    const clean = voucherCode.trim().toUpperCase();
    if (this.remote()) {
      const v = await this.send<Voucher>(
        'post',
        `/diet/vouchers/${encodeURIComponent(clean)}/redeem`,
        { clientId },
      );
      this.data.update((d) => ({ ...d, vouchers: d.vouchers.map((x) => (x.id === v.id ? v : x)) }));
      return;
    }
    const v = this.vouchers().find((x) => x.code === clean);
    if (!v) throw new Error('Hediye çeki bulunamadı.');
    if (v.status !== 'active') throw new Error('Bu hediye çeki kullanılmış ya da iptal edilmiş.');
    this.update((d) => ({
      ...d,
      vouchers: d.vouchers.map((x) =>
        x.id === v.id ? { ...x, status: 'redeemed', redeemedAt: new Date().toISOString() } : x,
      ),
    }));
  }

  private issueLocalVoucher(amountTl: number, title: string, recipientName: string): Voucher {
    const v: Voucher = {
      id: id('hdy'),
      code: code('HDY'),
      amountTl,
      title: title || 'Hediye çeki',
      recipientName,
      status: 'active',
      redeemedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.update((d) => ({ ...d, vouchers: [v, ...d.vouchers] }));
    return v;
  }

  // ---------- front desk: wait list, branches, cash check ----------

  /**
   * Takes the server's wait list, branches and cash-check marks. The first time, records that
   * were kept only in this browser are uploaded so nothing is lost in the move to MainAPI.
   */
  private async syncDesk(
    waitlist: WaitlistEntry[],
    branches: Branch[],
    cashIgnored: string[],
  ): Promise<void> {
    const key = this.loaded;
    const synced = key ? loadWorkspacePart<boolean>(key, 'engage-desk-synced') : true;
    if (!synced) {
      const local = this.data();
      const known = new Set(waitlist.map((w) => `${w.name}|${w.phone}`));
      for (const w of local.waitlist) {
        if (known.has(`${w.name}|${w.phone}`)) continue;
        const { id: _id, createdAt: _at, ...body } = w;
        waitlist = [...waitlist, await this.send<WaitlistEntry>('post', '/diet/waitlist', body)];
      }
      const names = new Set(branches.map((b) => b.name));
      for (const b of local.branches) {
        if (names.has(b.name)) continue;
        const { id: _id, ...body } = b;
        branches = [...branches, await this.send<Branch>('post', '/diet/branches', body)];
      }
      for (const c of local.cashIgnored) {
        if (cashIgnored.includes(c)) continue;
        cashIgnored = (
          await this.send<{ ignored: string[] }>('put', `/diet/cash-check/${c}`, { ignored: true })
        ).ignored;
      }
      if (key) saveWorkspacePart(key, 'engage-desk-synced', true);
    }
    this.update((d) => ({ ...d, waitlist, branches, cashIgnored }));
  }

  /** Applies a change locally right away, then on the server; reloads if the server refuses. */
  private async deskCall(apply: () => void, request: () => Promise<void>): Promise<void> {
    apply();
    if (!this.remote() || !this.deskRemote()) return;
    try {
      await request();
    } catch {
      this.error.set('Değişiklik sunucuya kaydedilemedi, liste yenilendi.');
      await this.reload();
    }
  }

  addWaitlist(entry: Omit<WaitlistEntry, 'id' | 'status' | 'createdAt'>): Promise<void> {
    const temp: WaitlistEntry = {
      ...entry,
      id: id('wl'),
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };
    return this.deskCall(
      () => this.update((d) => ({ ...d, waitlist: [...d.waitlist, temp] })),
      async () => {
        const saved = await this.send<WaitlistEntry>('post', '/diet/waitlist', entry);
        this.update((d) => ({
          ...d,
          waitlist: d.waitlist.map((w) => (w.id === temp.id ? saved : w)),
        }));
      },
    );
  }

  setWaitlistStatus(entryId: string, status: WaitlistEntry['status']): Promise<void> {
    return this.deskCall(
      () =>
        this.update((d) => ({
          ...d,
          waitlist: d.waitlist.map((w) => (w.id === entryId ? { ...w, status } : w)),
        })),
      () => this.send('patch', `/diet/waitlist/${entryId}`, { status }),
    );
  }

  removeWaitlist(entryId: string): Promise<void> {
    return this.deskCall(
      () => this.update((d) => ({ ...d, waitlist: d.waitlist.filter((w) => w.id !== entryId) })),
      () => this.send('delete', `/diet/waitlist/${entryId}`),
    );
  }

  /** Waiting entries that fit a freed slot (weekday, then oldest first). */
  waitlistMatches(at: string): WaitlistEntry[] {
    const day = new Date(at).getDay();
    return this.waitlist()
      .filter(
        (w) =>
          w.status === 'waiting' && (w.preferredDays.length === 0 || w.preferredDays.includes(day)),
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  saveBranch(branch: Omit<Branch, 'id'> & { id?: string }): Promise<void> {
    const saved: Branch = { ...branch, id: branch.id ?? id('sube') };
    const { id: branchId, ...body } = branch;
    return this.deskCall(
      () =>
        this.update((d) => ({
          ...d,
          branches: [...d.branches.filter((b) => b.id !== saved.id), saved],
        })),
      async () => {
        const server = branchId
          ? await this.send<Branch>('patch', `/diet/branches/${branchId}`, body)
          : await this.send<Branch>('post', '/diet/branches', body);
        this.update((d) => ({
          ...d,
          branches: d.branches.map((b) => (b.id === saved.id ? server : b)),
        }));
      },
    );
  }

  removeBranch(branchId: string): Promise<void> {
    return this.deskCall(
      () => this.update((d) => ({ ...d, branches: d.branches.filter((b) => b.id !== branchId) })),
      () => this.send('delete', `/diet/branches/${branchId}`),
    );
  }

  toggleCashIgnored(consultationId: string): Promise<void> {
    const ignored = !this.cashIgnored().includes(consultationId);
    return this.deskCall(
      () =>
        this.update((d) => ({
          ...d,
          cashIgnored: ignored
            ? [...d.cashIgnored, consultationId]
            : d.cashIgnored.filter((x) => x !== consultationId),
        })),
      () => this.send('put', `/diet/cash-check/${consultationId}`, { ignored }),
    );
  }
}

/** The sample clinic shown on `/k/demo-klinik` and in the demo workspace. */
export function demoClinicSite(): ClinicSite {
  return {
    ...defaultSite(),
    slug: 'demo-klinik',
    enabled: true,
    title: 'Arslan Beslenme Kliniği',
    dietitianName: 'Uzm. Dyt. Deniz Arslan',
    credentials: 'Hacettepe Üniversitesi Beslenme ve Diyetetik · Obezite & Metabolik Beslenme',
    about:
      'Kişiye özel, bilimsel ve sürdürülebilir beslenme programlarıyla kilo yönetimi, sporcu beslenmesi ve metabolik sağlık danışmanlığı.',
    phone: '0532 000 00 00',
    whatsapp: '905320000000',
    city: 'İstanbul',
    address: 'Bağdat Cad. No: 1, Kadıköy',
    googleReviewUrl: 'https://g.page/r/demo/review',
    salesEnabled: true,
    iban: 'TR00 0000 0000 0000 0000 0000 00',
    bankName: 'Demo Bank',
    accountHolder: 'Deniz Arslan',
    services: defaultSite().services.map((s, i) => ({
      ...s,
      priceTl: i === 0 ? 1500 : 750,
      sellOnline: true,
    })),
  };
}

export function demoPosts(now = new Date().toISOString()): SitePost[] {
  return [
    {
      id: 'post-demo-1',
      type: 'recipe',
      title: 'Yulaflı muzlu pankek',
      summary: 'Kahvaltıya 2 ekmek + 1 meyve değişimi.',
      body: '40 g yulaf, 1 muz, 1 yumurta ve tarçını karıştırın; yapışmaz tavada iki yüzünü pişirin.',
      image: null,
      beforeImage: null,
      afterImage: null,
      kcal: 320,
      prepMinutes: 15,
      published: true,
      publishedAt: now,
    },
    {
      id: 'post-demo-2',
      type: 'blog',
      title: 'İnsülin direncinde tabak düzeni',
      summary: 'Yarım tabak sebze, çeyrek protein, çeyrek tam tahıl.',
      body: 'Kan şekerini dengelemek için öğünlere sebze ve proteinle başlayın, tam tahılları sona bırakın.',
      image: null,
      beforeImage: null,
      afterImage: null,
      kcal: null,
      prepMinutes: null,
      published: true,
      publishedAt: now,
    },
  ];
}

/** A few records so the demo account shows every screen filled in. */
function sampleData(clientIds: string[]): Partial<EngageData> {
  const [a, b, c] = clientIds;
  const today = new Date();
  const day = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const now = today.toISOString();
  const out: Partial<EngageData> = {
    site: demoClinicSite(),
    bookings: [
      {
        id: 'bk-demo-1',
        name: 'Selin Aydın',
        phone: '0533 111 22 33',
        email: '',
        date: day(2),
        time: '10:30',
        durationMin: 60,
        channel: 'clinic',
        serviceTitle: 'İlk görüşme ve vücut analizi',
        note: 'Tiroid hastalığım var.',
        status: 'pending',
        createdAt: now,
      },
    ],
    orders: [
      {
        id: 'ord-demo-1',
        code: 'SIP-7K3Q-M9TX',
        kind: 'voucher',
        title: '1000 ₺ hediye çeki',
        amountTl: 1000,
        buyerName: 'Can Yılmaz',
        phone: '0535 000 11 22',
        email: '',
        recipientName: 'Ece Yılmaz',
        message: 'Doğum günün kutlu olsun!',
        status: 'awaiting_payment',
        voucherCode: null,
        createdAt: now,
      },
    ],
    posts: demoPosts(now),
  };
  if (a) {
    out.mealLogs = [
      {
        id: 'meal-demo-1',
        clientId: a,
        date: day(0),
        slot: 'breakfast',
        time: '08:10',
        note: 'Porsiyon tam',
        photo: null,
        rating: 'great',
        comment: 'Çok güzel',
        reviewedAt: now,
        createdAt: now,
      },
      {
        id: 'meal-demo-2',
        clientId: a,
        date: day(0),
        slot: 'lunch',
        time: '13:05',
        note: 'Izgara tavuk, bulgur pilavı',
        photo: null,
        rating: null,
        comment: '',
        reviewedAt: null,
        createdAt: now,
      },
    ];
    out.loyalty = [
      {
        clientId: a,
        points: 45,
        stamps: 4,
        rewardsEarned: 0,
        history: [{ at: now, points: 10, stamps: 1, reason: 'Kontrol seansı' }],
      },
    ];
    out.surveys = [
      {
        id: 'srv-demo-1',
        clientId: a,
        clientName: 'Demo danışan',
        consultationId: null,
        score: 5,
        comment: 'Çok memnunum, motivasyonum arttı.',
        reviewOffered: true,
        createdAt: now,
      },
    ];
  }
  if (b)
    out.waitlist = [
      {
        id: 'wl-demo-1',
        clientId: b,
        name: 'Bekleyen danışan',
        phone: '0532 222 33 44',
        preferredDays: [2, 4],
        preferredTimes: 'Öğleden sonra',
        channel: 'video',
        note: '',
        status: 'waiting',
        createdAt: now,
      },
    ];
  if (c)
    out.surveys = [
      ...(out.surveys ?? []),
      {
        id: 'srv-demo-2',
        clientId: c,
        clientName: 'Demo danışan 2',
        consultationId: null,
        score: 3,
        comment: 'Randevu saatleri esnek olabilir.',
        reviewOffered: false,
        createdAt: now,
      },
    ];
  return out;
}
