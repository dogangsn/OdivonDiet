import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  Client,
  Consultation,
  ConsultationChannel,
  MealPlan,
  Measurement,
} from '../../domain/diet.models';
import type { CareTask, MemberRequest, Message, RequestType } from '../../domain/portal.models';
import { AuthStore } from '../auth/auth-store';
import { DietStore } from './diet-store';
import { PortalStore } from './portal-store';
import { memberWorkspaceKey } from './workspace';

/** MainAPI `/diet/portal/me` response. */
interface PortalMe {
  client: Client & { goalProgressPct: number | null };
  clinic: { name: string };
  dietitian: { id: string; name: string } | null;
  unreadMessages: number;
  conversation?: { memberReadAt: string | null; staffReadAt: string | null };
}

type ApiConsultation = Omit<Consultation, 'notes' | 'adherence'> & { notes?: string; adherence?: number | null };
type ApiMessage = Omit<Message, 'taskId' | 'requestId'> & { taskId: string | null; requestId: string | null };
type ApiRequest = Omit<MemberRequest, 'preferredDate' | 'preferredTime' | 'preferredChannel'> & {
  preferredDate: string | null;
  preferredTime: string | null;
  preferredChannel: ConsultationChannel | null;
};

interface Envelope<T> {
  success?: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

const POLL_MS = 30_000;

/**
 * The member portal's link to MainAPI for real (Firebase) client accounts. It loads the
 * client's own records from `/diet/portal/*` into the diet and portal stores, so every portal
 * screen keeps reading the same signals as in demo mode, and sends the member's actions back.
 * The member's workspace is a private cache (`member-<clientId>`) and is never pushed anywhere.
 */
@Injectable({ providedIn: 'root' })
export class PortalSync {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly base = `${environment.apiBaseUrl}/diet/portal`;
  private pending: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private loadedFor: string | null = null;

  /** True for a signed-in client whose data lives in MainAPI (not the local demo). */
  readonly live = computed(() => {
    const session = this.auth.session();
    return session?.role === 'member' && !session.demo && !!session.clientId;
  });
  readonly status = signal<'idle' | 'loading' | 'ready' | 'denied' | 'offline'>('idle');
  readonly dietitianName = signal<string | null>(null);
  readonly clinicName = signal('');

  constructor() {
    effect(() => {
      const active = this.live();
      const clientId = this.auth.session()?.clientId ?? null;
      untracked(() => {
        if (!active || (this.loadedFor && this.loadedFor !== clientId)) {
          this.stopPolling();
          this.loadedFor = null;
          this.pending = null;
          this.status.set('idle');
          this.dietitianName.set(null);
          this.clinicName.set('');
        }
      });
    });
    const off = this.portal.realtime.onPacket((packet) => {
      if (!this.live()) return;
      if (
        packet.type === 'message:new' ||
        packet.type === 'task:upsert' ||
        packet.type === 'request:upsert' ||
        packet.type === 'consultation:new'
      ) {
        void this.refresh();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      off();
      this.stopPolling();
    });
  }

  /** Loads the member's records once; resolves false when MainAPI refuses the account. */
  ensureLoaded(): Promise<boolean> {
    if (!this.live()) return Promise.resolve(false);
    if (this.status() === 'ready' && this.loadedFor === this.auth.session()?.clientId) return Promise.resolve(true);
    this.pending ??= this.load().finally(() => (this.pending = null));
    return this.pending;
  }

  async load(): Promise<boolean> {
    const clientId = this.auth.session()?.clientId;
    if (!this.live() || !clientId) return false;
    // Switch the stores to the member's cache first so a later workspace effect is a no-op.
    const key = memberWorkspaceKey(clientId);
    this.diet.useWorkspace(key);
    this.portal.useWorkspace(key);
    this.status.set('loading');
    try {
      const [me, plans, measurements, consultations, messages, tasks, requests] = await Promise.all([
        this.get<PortalMe>('/me'),
        this.get<MealPlan[]>('/plans'),
        this.get<Measurement[]>('/measurements'),
        this.get<ApiConsultation[]>('/consultations'),
        this.get<ApiMessage[]>('/messages?limit=200'),
        this.get<CareTask[]>('/tasks'),
        this.get<ApiRequest[]>('/requests'),
      ]);
      this.dietitianName.set(me.dietitian?.name ?? null);
      this.clinicName.set(me.clinic?.name ?? '');
      this.diet.clients.set([toClient(me.client)]);
      this.diet.measurements.set(measurements);
      this.diet.plans.set(plans);
      this.diet.consultations.set(consultations.map(toConsultation));
      this.portal.access.set([
        { clientId, status: 'active', invitedAt: me.client.createdAt, activatedAt: me.client.createdAt },
      ]);
      this.applyThread(clientId, messages, me.conversation);
      this.portal.tasks.set(tasks);
      this.portal.requests.set(requests.map(toRequest));
      this.loadedFor = clientId;
      this.status.set('ready');
      this.startPolling();
      return true;
    } catch (error) {
      const denied = error instanceof PortalApiError && (error.status === 401 || error.status === 403);
      this.status.set(denied ? 'denied' : 'offline');
      // Offline: keep showing the cached copy if there is one.
      return !denied && this.portal.canUsePortal(clientId);
    }
  }

  /** Messages, tasks and requests change on the dietitian's side; refresh them in place. */
  async refresh(): Promise<void> {
    const clientId = this.auth.session()?.clientId;
    if (!this.live() || !clientId || this.status() !== 'ready' || this.loadedFor !== clientId) return;
    try {
      const [me, messages, tasks, requests, plans, consultations, measurements] = await Promise.all([
        this.get<PortalMe>('/me'),
        this.get<ApiMessage[]>('/messages?limit=200'),
        this.get<CareTask[]>('/tasks'),
        this.get<ApiRequest[]>('/requests'),
        this.get<MealPlan[]>('/plans'),
        this.get<ApiConsultation[]>('/consultations').catch(() => null),
        this.get<Measurement[]>('/measurements').catch(() => null),
      ]);
      this.diet.clients.set([toClient(me.client)]);
      this.diet.plans.set(plans);
      if (consultations) this.diet.consultations.set(consultations.map(toConsultation));
      if (measurements) this.diet.measurements.set(measurements);
      this.applyThread(clientId, messages, me.conversation);
      this.portal.tasks.set(tasks);
      this.portal.requests.set(requests.map(toRequest));
    } catch (error) {
      if (error instanceof PortalApiError && (error.status === 401 || error.status === 403)) {
        this.status.set('denied');
        this.stopPolling();
      }
    }
  }

  async send(body: string): Promise<void> {
    await this.post('/messages', { body });
    await this.refresh();
  }

  async markRead(): Promise<void> {
    const clientId = this.auth.session()?.clientId;
    if (!clientId) return;
    const result = await this.post<{ memberReadAt: string | null }>('/messages/read');
    const memberReadAt = result.memberReadAt ?? new Date().toISOString();
    this.portal.readMarkers.update((markers) => {
      const others = markers.filter((m) => m.clientId !== clientId);
      const current = markers.find((m) => m.clientId === clientId);
      return [...others, { clientId, dietitianReadAt: current?.dietitianReadAt ?? null, memberReadAt }];
    });
  }

  async completeTask(taskId: string, note: string): Promise<void> {
    await this.post(`/tasks/${encodeURIComponent(taskId)}/complete`, { note });
    await this.refresh();
  }

  async createRequest(input: {
    type: RequestType;
    subject: string;
    detail: string;
    preferredDate?: string;
    preferredTime?: string;
    preferredChannel?: ConsultationChannel;
  }): Promise<void> {
    await this.post('/requests', input);
    await this.refresh();
  }

  async logWeight(weightKg: number, note: string): Promise<void> {
    const created = await this.post<Measurement>('/measurements', { weightKg, note });
    this.diet.measurements.update((items) => [...items, created]);
  }

  async giveConsent(): Promise<void> {
    const { consentAt } = await this.post<{ consentAt: string }>('/consent');
    this.diet.clients.update((clients) => clients.map((c) => ({ ...c, consentAt })));
  }

  stopPolling(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private startPolling(): void {
    if (this.timer || typeof setInterval === 'undefined') return;
    this.timer = setInterval(() => {
      if (!this.live()) {
        this.stopPolling();
        this.status.set('idle');
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void this.refresh();
    }, POLL_MS);
  }

  private applyThread(clientId: string, messages: ApiMessage[], conversation: PortalMe['conversation']): void {
    this.portal.messages.set(messages.map(toMessage));
    this.portal.readMarkers.set([
      {
        clientId,
        dietitianReadAt: conversation?.staffReadAt ?? null,
        memberReadAt: conversation?.memberReadAt ?? null,
      },
    ]);
  }

  private async get<T>(path: string): Promise<T> {
    return this.call<T>('GET', path);
  }

  private async post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.call<T>('POST', path, body);
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    if (!this.http) throw new PortalApiError(0, 'HTTP_UNAVAILABLE', 'Bağlantı kurulamadı.');
    try {
      const response = await firstValueFrom(
        method === 'GET'
          ? this.http.get<Envelope<T>>(`${this.base}${path}`)
          : this.http.post<Envelope<T>>(`${this.base}${path}`, body ?? {}),
      );
      return (response?.data ?? response) as T;
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        const payload = error.error as Envelope<unknown> | null;
        throw new PortalApiError(
          error.status,
          payload?.error?.code ?? 'HTTP_ERROR',
          payload?.error?.message ?? 'Sunucuya ulaşılamadı. Lütfen tekrar deneyin.',
        );
      }
      throw error;
    }
  }
}

export class PortalApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function toClient(client: PortalMe['client']): Client {
  const { goalProgressPct: _progress, ...rest } = client as PortalMe['client'] & Record<string, unknown>;
  return {
    ...(rest as unknown as Client),
    birthDate: client.birthDate ?? '',
    conditions: client.conditions ?? [],
    allergies: client.allergies ?? [],
  };
}

function toConsultation(item: ApiConsultation): Consultation {
  return { ...item, notes: '', adherence: item.adherence ?? null, nextAction: item.nextAction ?? '' };
}

function toMessage(item: ApiMessage): Message {
  const { taskId, requestId, ...rest } = item;
  return {
    ...rest,
    attachments: item.attachments ?? [],
    ...(taskId ? { taskId } : {}),
    ...(requestId ? { requestId } : {}),
  };
}

function toRequest(item: ApiRequest): MemberRequest {
  const { preferredDate, preferredTime, preferredChannel, ...rest } = item;
  return {
    ...rest,
    attachments: item.attachments ?? [],
    ...(preferredDate ? { preferredDate } : {}),
    ...(preferredTime ? { preferredTime } : {}),
    ...(preferredChannel ? { preferredChannel } : {}),
  };
}
