import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MEAL_SLOT_LABELS } from '../../domain/engage.models';
import { AuthStore } from '../auth/auth-store';
import { DietStore } from './diet-store';
import { EngageStore } from './engage-store';
import { PortalStore } from './portal-store';
import { onFocusAndInterval } from './remote-sync';

/** What a client did that the clinic hears about (mirrors MainAPI `DietNotificationKind`). */
export type ClientNotificationKind =
  | 'meal_log'
  | 'message'
  | 'measurement'
  | 'task_done'
  | 'request'
  | 'survey'
  | 'consent';

export interface ClientNotification {
  readonly id: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly kind: ClientNotificationKind;
  readonly title: string;
  readonly body: string;
  readonly refId: string | null;
  /** Signed image link (meal photo), if any. */
  readonly image: string | null;
  readonly count: number;
  readonly at: string;
  readonly read: boolean;
}

export interface NotificationSummaryRow {
  readonly clientId: string;
  readonly clientName: string;
  readonly unread: number;
  readonly lastAt: string;
  readonly kinds: readonly ClientNotificationKind[];
}

export const NOTIFICATION_KIND_META: Record<
  ClientNotificationKind,
  { label: string; icon: string; tone: string }
> = {
  meal_log: { label: 'Öğün', icon: 'photo_camera', tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300' },
  message: { label: 'Mesaj', icon: 'forum', tone: 'text-violet-600 bg-violet-50 dark:bg-violet-500/15 dark:text-violet-300' },
  measurement: { label: 'Ölçüm', icon: 'monitor_weight', tone: 'text-sky-600 bg-sky-50 dark:bg-sky-500/15 dark:text-sky-300' },
  task_done: { label: 'Görev', icon: 'task_alt', tone: 'text-teal-600 bg-teal-50 dark:bg-teal-500/15 dark:text-teal-300' },
  request: { label: 'Talep', icon: 'assignment', tone: 'text-amber-600 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300' },
  survey: { label: 'Anket', icon: 'star', tone: 'text-yellow-600 bg-yellow-50 dark:bg-yellow-500/15 dark:text-yellow-300' },
  consent: { label: 'Onam', icon: 'draw', tone: 'text-slate-600 bg-slate-100 dark:bg-slate-700/60 dark:text-slate-200' },
};

const POLL_MS = 60_000;

interface Envelope<T> {
  data?: T;
}

function unwrap<T>(value: T | Envelope<T>): T {
  return value && typeof value === 'object' && 'data' in (value as object) && (value as Envelope<T>).data !== undefined
    ? ((value as Envelope<T>).data as T)
    : (value as T);
}

/**
 * Client notification inbox for staff: "Elif sent a lunch photo", "Ahmet logged 79.4 kg", ...
 *
 * Real accounts read MainAPI `/diet/notifications` (read state per staff member, phones get a push).
 * Demo / sample workspaces, and real accounts while the API does not serve the inbox yet, derive the
 * list from local records (meal photos waiting for review, open requests, unread chats) and keep the
 * read marks in this browser.
 */
@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly engage = inject(EngageStore);
  private readonly portal = inject(PortalStore);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly base = environment.apiBaseUrl;
  private stopPolling: (() => void) | null = null;

  private readonly remoteItems = signal<ClientNotification[]>([]);
  private readonly remoteUnread = signal(0);
  private readonly remoteByClient = signal<NotificationSummaryRow[]>([]);
  /** MainAPI answered the inbox endpoints (false until it does, or when it does not serve them). */
  readonly serverInbox = signal(false);
  readonly loading = signal(false);
  private readonly localRead = signal<ReadonlySet<string>>(new Set());

  private readonly isStaff = computed(() => {
    const s = this.auth.session();
    return !!s && s.role !== 'member';
  });
  private readonly remote = computed(() => {
    const s = this.auth.session();
    return this.isStaff() && !s?.demo && !!this.http;
  });

  /** Derived from local records when the server inbox is not available. */
  private readonly localItems = computed<ClientNotification[]>(() => {
    const read = this.localRead();
    const name = (clientId: string) => this.diet.clientName(clientId) || 'Danışan';
    const items: ClientNotification[] = [];
    for (const log of this.engage.pendingMealLogs()) {
      const id = `meal-${log.id}`;
      items.push({
        id,
        clientId: log.clientId,
        clientName: name(log.clientId),
        kind: 'meal_log',
        title: `${MEAL_SLOT_LABELS[log.slot] ?? 'Öğün'} ${log.photo ? 'fotoğrafı gönderdi' : 'notu gönderdi'}`,
        body: [log.date, log.time, log.note].filter(Boolean).join(' · '),
        refId: log.id,
        image: log.photo,
        count: 1,
        at: log.createdAt,
        read: read.has(id),
      });
    }
    for (const r of this.portal.requests()) {
      if (r.status !== 'open') continue;
      const id = `request-${r.id}`;
      items.push({
        id,
        clientId: r.clientId,
        clientName: name(r.clientId),
        kind: 'request',
        title: 'Yeni talep',
        body: r.subject,
        refId: r.id,
        image: null,
        count: 1,
        at: r.createdAt,
        read: read.has(id),
      });
    }
    for (const c of this.portal.conversations()) {
      if (!c.unread || !c.lastMessage) continue;
      const id = `message-${c.clientId}-${c.lastMessage.at}`;
      items.push({
        id,
        clientId: c.clientId,
        clientName: name(c.clientId),
        kind: 'message',
        title: c.unread > 1 ? `${c.unread} yeni mesaj` : 'Yeni mesaj',
        body: c.lastMessage.body,
        refId: null,
        image: null,
        count: c.unread,
        at: c.lastMessage.at,
        read: read.has(id),
      });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100);
  });

  readonly items = computed(() => (this.serverInbox() ? this.remoteItems() : this.localItems()));

  readonly unreadCount = computed(() =>
    this.serverInbox()
      ? this.remoteUnread()
      : this.localItems().filter((n) => !n.read).reduce((sum, n) => sum + n.count, 0),
  );

  /** Unread per client, for badges next to client names. */
  readonly unreadByClient = computed<ReadonlyMap<string, number>>(() => {
    if (this.serverInbox()) return new Map(this.remoteByClient().map((r) => [r.clientId, r.unread]));
    const map = new Map<string, number>();
    for (const n of this.localItems()) if (!n.read) map.set(n.clientId, (map.get(n.clientId) ?? 0) + n.count);
    return map;
  });

  constructor() {
    effect(() => {
      const workspace = this.diet.workspace();
      const remote = this.remote();
      untracked(() => this.start(workspace, remote));
    });
  }

  unreadFor(clientId: string): number {
    return this.unreadByClient().get(clientId) ?? 0;
  }

  private start(workspace: string, remote: boolean): void {
    this.stopPolling?.();
    this.stopPolling = null;
    this.serverInbox.set(false);
    this.remoteItems.set([]);
    this.remoteUnread.set(0);
    this.remoteByClient.set([]);
    this.localRead.set(new Set(readLocalMarks(workspace)));
    if (!remote) return;
    void this.refresh();
    this.stopPolling = onFocusAndInterval(() => void this.refresh(), POLL_MS);
  }

  /** Reloads the inbox from MainAPI (no-op for demo / sample workspaces). */
  async refresh(): Promise<void> {
    if (!this.remote()) return;
    this.loading.set(true);
    try {
      const [list, summary] = await Promise.all([
        this.get<{ items: ClientNotification[]; unread: number }>('/diet/notifications?limit=60'),
        this.get<{ unread: number; byClient: NotificationSummaryRow[] }>('/diet/notifications/summary'),
      ]);
      this.remoteItems.set(list.items);
      this.remoteUnread.set(summary.unread);
      this.remoteByClient.set(summary.byClient);
      this.serverInbox.set(true);
    } catch {
      // Inbox not served (older API) or offline: keep the local view.
    } finally {
      this.loading.set(false);
    }
  }

  async markRead(item: ClientNotification): Promise<void> {
    if (item.read) return;
    if (!this.serverInbox()) {
      this.saveLocal([...this.localRead(), item.id]);
      return;
    }
    this.remoteItems.update((items) => items.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    this.remoteUnread.update((n) => Math.max(0, n - item.count));
    this.remoteByClient.update((rows) =>
      rows.map((r) => (r.clientId === item.clientId ? { ...r, unread: Math.max(0, r.unread - item.count) } : r)),
    );
    await this.post(`/diet/notifications/${encodeURIComponent(item.id)}/read`).catch(() => undefined);
  }

  async markAllRead(clientId?: string): Promise<void> {
    if (!this.serverInbox()) {
      const ids = this.localItems().filter((n) => !clientId || n.clientId === clientId).map((n) => n.id);
      this.saveLocal([...this.localRead(), ...ids]);
      return;
    }
    this.remoteItems.update((items) => items.map((n) => (!clientId || n.clientId === clientId ? { ...n, read: true } : n)));
    await this.post('/diet/notifications/read-all', clientId ? { clientId } : {}).catch(() => undefined);
    await this.refresh();
  }

  private saveLocal(ids: string[]): void {
    const current = new Set(this.localItems().map((n) => n.id));
    // Keep only marks of items that still exist, so the list never grows without bound.
    const next = new Set(ids.filter((id) => current.has(id)));
    this.localRead.set(next);
    writeLocalMarks(this.diet.workspace(), [...next]);
  }

  private get<T>(path: string): Promise<T> {
    return firstValueFrom(this.http!.get<T | Envelope<T>>(`${this.base}${path}`)).then(unwrap);
  }

  private post<T>(path: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(this.http!.post<T | Envelope<T>>(`${this.base}${path}`, body)).then(unwrap);
  }
}

function marksKey(workspace: string): string {
  return `odivon:notif-read:${workspace}`;
}

function readLocalMarks(workspace: string): string[] {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(marksKey(workspace));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeLocalMarks(workspace: string, ids: string[]): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(marksKey(workspace), JSON.stringify(ids));
  } catch {
    // Storage full or blocked: marks only last for this session.
  }
}
