import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../auth/auth-store';
import { RealtimePacket, RealtimeSocketService } from '../realtime/realtime-socket.service';
import { partitionAttachments } from '../../domain/attachment-rules';
import { isoDate } from '../../domain/diet-calc';
import { CHANNEL_LABELS, Client, ConsultationChannel } from '../../domain/diet.models';
import {
  Attachment,
  CareTask,
  MemberRequest,
  Message,
  MessageAuthor,
  PortalAccess,
  ReadMarker,
  RequestStatus,
  RequestType,
  TaskCategory,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  UserRole,
  defaultPortalPasswordFor,
  generatePortalPassword,
} from '../../domain/portal.models';
import { DietStore } from './diet-store';
import { createPortalSeed } from './portal-seed';
import { onFocusAndInterval, RemoteWorkspaceSync, SyncData, SyncKeys } from './remote-sync';
import { SAMPLE_WORKSPACE, loadWorkspacePart, saveWorkspacePart } from './workspace';

export interface PortalData {
  readonly access: PortalAccess[];
  readonly messages: Message[];
  readonly tasks: CareTask[];
  readonly requests: MemberRequest[];
  readonly readMarkers: ReadMarker[];
}

/** Record keys of the collections synced with MainAPI `/diet/workspace/portal` (logins are not). */
export const PORTAL_SYNC_KEYS: SyncKeys = {
  messages: (record) => String(record['id'] ?? ''),
  tasks: (record) => String(record['id'] ?? ''),
  requests: (record) => String(record['id'] ?? ''),
  readMarkers: (record) => String(record['clientId'] ?? ''),
};

export function emptyPortalData(): PortalData {
  return { access: [], messages: [], tasks: [], requests: [], readMarkers: [] };
}

/** Login lookup without Firebase: an invited or active client whose e-mail matches. */
export function memberClientId(
  email: string,
  clients: readonly Client[],
  access: readonly PortalAccess[],
): string | undefined {
  const normalized = email.trim().toLocaleLowerCase('tr');
  const client = clients.find(
    (c) => c.email.toLocaleLowerCase('tr') === normalized && c.status !== 'archived',
  );
  if (!client) return undefined;
  const status = access.find((a) => a.clientId === client.id)?.status;
  return status === 'active' || status === 'invited' ? client.id : undefined;
}

export interface ConversationSummary {
  readonly clientId: string;
  readonly name: string;
  readonly access: PortalAccess;
  readonly lastMessage: Message | null;
  readonly unread: number;
  readonly openRequests: number;
  readonly openTasks: number;
}

export interface NewTask {
  readonly clientId: string;
  readonly title: string;
  readonly description: string;
  readonly category: TaskCategory;
  readonly dueDate: string | null;
}

export interface NewRequest {
  readonly clientId: string;
  readonly type: RequestType;
  readonly subject: string;
  readonly detail: string;
  readonly preferredDate?: string;
  readonly preferredTime?: string;
  readonly preferredChannel?: ConsultationChannel;
}

/**
 * Messages, tasks, requests and portal logins shared by the dietitian workspace and the
 * member portal. Like `DietStore`, data is in memory and the mutation methods are the seam
 * for MainAPI calls (see `portal-contract.ts`).
 *
 * This store is not scoped to a user. Members must go through `MemberPortal`, which only
 * ever passes the signed-in member's own `clientId`.
 */
@Injectable({ providedIn: 'root' })
export class PortalStore {
  private readonly diet = inject(DietStore);
  private readonly auth = inject(AuthStore);
  readonly realtime = inject(RealtimeSocketService);
  private readonly http = inject(HttpClient, { optional: true });
  private loadedWorkspace: string | null = null;
  private remote: RemoteWorkspaceSync<PortalData & SyncData> | null = null;
  private stopPolling: (() => void) | null = null;
  /** Server time of the last read, for reading only newer conversations next time. */
  private serverTime: string | null = null;
  private hydratingFromRemote = false;
  readonly access = signal<PortalAccess[]>([]);
  readonly messages = signal<Message[]>([]);
  readonly tasks = signal<CareTask[]>([]);
  readonly requests = signal<MemberRequest[]>([]);
  readonly readMarkers = signal<ReadMarker[]>([]);

  constructor() {
    this.useWorkspace(untracked(this.diet.workspace));
    this.realtime.onPacket((packet) => this.applyRealtimePacket(packet));
    effect(() => {
      const key = this.diet.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const data = this.snapshot();
      const key = this.loadedWorkspace;
      if (key) {
        saveWorkspacePart(key, 'portal', data);
        this.remote?.schedulePush();
      }
    });
  }

  /** Loads a workspace's portal records (no-op when it is already loaded). */
  useWorkspace(key: string): void {
    if (key === this.loadedWorkspace) return;
    this.loadedWorkspace = key;
    this.realtime.setWorkspace(key);
    const data =
      key === SAMPLE_WORKSPACE
        ? createPortalSeed(new Date())
        : (loadWorkspacePart<PortalData>(key, 'portal') ?? emptyPortalData());
    this.applyPortalData(data);
    this.serverTime = null;
    const target = this.syncTarget(key);
    if (target) this.remoteSync()?.start(target);
    else this.remote?.start(null);
  }

  private applyPortalData(data: PortalData): void {
    const empty = emptyPortalData();
    this.access.set(data.access ?? empty.access);
    this.messages.set(data.messages ?? empty.messages);
    this.tasks.set(data.tasks ?? empty.tasks);
    this.requests.set(data.requests ?? empty.requests);
    this.readMarkers.set(data.readMarkers ?? empty.readMarkers);
  }

  /** Real (Firebase) staff sessions read and write MainAPI; demo and member sessions stay local. */
  private syncTarget(key: string): string | null {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) return null;
    return key;
  }

  private remoteSync(): RemoteWorkspaceSync<PortalData & SyncData> | null {
    if (!this.http) return null;
    this.remote ??= new RemoteWorkspaceSync<PortalData & SyncData>({
      http: this.http,
      part: 'portal',
      keys: PORTAL_SYNC_KEYS,
      // After the first full read, only conversations with new messages are fetched.
      readUrl: () =>
        `${environment.apiBaseUrl}/diet/workspace/portal${
          this.serverTime ? `?since=${encodeURIComponent(this.serverTime)}` : ''
        }`,
      writeUrl: `${environment.apiBaseUrl}/diet/workspace/portal/changes`,
      fromServer: (remote) => this.fromServer(remote, null),
      mergePartial: (base, remote) => this.fromServer(remote, base),
      isPartial: (remote) => remote['partial'] === true,
      current: () => this.snapshot() as PortalData & SyncData,
      hydrate: (data) => {
        this.applyPortalData(data);
        if (this.loadedWorkspace) saveWorkspacePart(this.loadedWorkspace, 'portal', data);
      },
    });
    if (!this.stopPolling && typeof window !== 'undefined') {
      this.stopPolling = onFocusAndInterval(() => {
        if (this.remote?.active) void this.remote.pull();
      }, 45_000);
    }
    return this.remote;
  }

  /** Reads new messages, tasks and requests from MainAPI now. */
  refresh(): Promise<void> {
    return this.remote?.active ? this.remote.pull() : Promise.resolve();
  }

  private fromServer(remote: Record<string, unknown>, base: PortalData | null): PortalData & SyncData {
    const list = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
    const at = typeof remote['serverTime'] === 'string' ? Date.parse(remote['serverTime']) : NaN;
    // Two minutes of overlap against clock differences between requests.
    if (!Number.isNaN(at)) this.serverTime = new Date(at - 120_000).toISOString();
    const incoming = list<Message>(remote['messages']);
    let messages = incoming;
    if (base) {
      const fresh = new Map(incoming.map((m) => [m.id, m]));
      messages = [...base.messages.filter((m) => !fresh.has(m.id)), ...incoming];
    }
    // Portal logins come from MainAPI; locally generated demo passwords are kept for display.
    const localAccess = new Map(this.access().map((a) => [a.clientId, a]));
    const access = list<PortalAccess>(remote['access']).map((a) => ({
      ...a,
      portalPassword: localAccess.get(a.clientId)?.portalPassword,
    }));
    const serverIds = new Set(access.map((a) => a.clientId));
    return {
      access: [...access, ...this.access().filter((a) => !serverIds.has(a.clientId))],
      messages,
      tasks: list<CareTask>(remote['tasks']),
      requests: list<MemberRequest>(remote['requests']),
      readMarkers: list<ReadMarker>(remote['readMarkers']),
    } as PortalData & SyncData;
  }

  private snapshot(): PortalData {
    return {
      access: this.access(),
      messages: this.messages(),
      tasks: this.tasks(),
      requests: this.requests(),
      readMarkers: this.readMarkers(),
    };
  }

  /** Every client the dietitian can chat with, newest conversation first. */
  readonly conversations = computed<ConversationSummary[]>(() => {
    const messages = this.messages();
    const tasks = this.tasks();
    const requests = this.requests();
    return this.diet
      .clients()
      .filter((c) => c.status !== 'archived')
      .map((client) => {
        const own = messages.filter((m) => m.clientId === client.id);
        return {
          clientId: client.id,
          name: `${client.firstName} ${client.lastName}`,
          access: this.accessFor(client.id),
          lastMessage: own.reduce<Message | null>(
            (latest, m) => (!latest || m.at > latest.at ? m : latest),
            null,
          ),
          unread: this.unreadCount(client.id, 'dietitian'),
          openRequests: requests.filter(
            (r) => r.clientId === client.id && (r.status === 'open' || r.status === 'in_progress'),
          ).length,
          openTasks: tasks.filter((t) => t.clientId === client.id && t.status === 'open').length,
        };
      })
      .sort((a, b) => (b.lastMessage?.at ?? '').localeCompare(a.lastMessage?.at ?? ''));
  });

  readonly dietitianUnread = computed(() =>
    this.conversations().reduce((sum, c) => sum + c.unread, 0),
  );

  readonly openRequestCount = computed(
    () => this.requests().filter((r) => r.status === 'open').length,
  );

  readonly overdueTaskCount = computed(() => {
    const today = isoDate(new Date());
    return this.tasks().filter((t) => t.status === 'open' && t.dueDate && t.dueDate < today)
      .length;
  });

  // ---- Portal access -------------------------------------------------------------------

  accessFor(clientId: string): PortalAccess {
    const found = this.access().find((a) => a.clientId === clientId);
    if (found) {
      return {
        ...found,
        portalPassword: found.portalPassword || defaultPortalPasswordFor(clientId),
      };
    }
    return {
      clientId,
      status: 'none',
      invitedAt: null,
      activatedAt: null,
      portalPassword: defaultPortalPasswordFor(clientId),
    };
  }

  /** Sends (or re-sends) the portal invitation and provisions a portal login password. */
  invite(clientId: string, customPassword?: string): PortalAccess {
    const now = new Date().toISOString();
    const current = this.accessFor(clientId);
    const portalPassword =
      customPassword?.trim() || current.portalPassword || generatePortalPassword();
    const next: PortalAccess = {
      clientId,
      status: current.activatedAt ? 'active' : 'invited',
      invitedAt: now,
      activatedAt: current.activatedAt,
      portalPassword,
    };
    this.upsertAccess(next);
    this.diet.log('mail', 'primary', 'Portal daveti gönderildi', this.diet.clientName(clientId));
    const session = untracked(this.auth.session);
    const client = this.diet.clients().find((c) => c.id === clientId);
    if (this.http && session && !session.demo && client?.email) {
      this.http
        .post(`${environment.apiBaseUrl}/diet/clients/${clientId}/portal/invite`, {
          email: client.email,
          portalPassword,
        })
        .subscribe({ error: () => {} });
    }
    return next;
  }

  /** Generates a brand-new portal login password for the client and enables portal access. */
  regeneratePortalPassword(clientId: string, customPassword?: string): string {
    const newPass = customPassword?.trim() || generatePortalPassword();
    const current = this.accessFor(clientId);
    const now = new Date().toISOString();
    const next: PortalAccess = {
      clientId,
      status: current.status === 'active' ? 'active' : 'invited',
      invitedAt: current.invitedAt ?? now,
      activatedAt: current.activatedAt,
      portalPassword: newPass,
    };
    this.upsertAccess(next);
    this.diet.log(
      'key',
      'info',
      'Danışan portal parolası yenilendi',
      this.diet.clientName(clientId),
    );
    return newPass;
  }

  portalLoginUrlFor(email: string, password?: string): string {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://diet.odivon.com';
    const params = new URLSearchParams();
    if (email.trim()) params.set('email', email.trim());
    if (password?.trim()) params.set('code', password.trim());
    const qs = params.toString();
    return `${origin}/portal/login${qs ? '?' + qs : ''}`;
  }

  disable(clientId: string): void {
    this.upsertAccess({ ...this.accessFor(clientId), status: 'disabled' });
    this.diet.log('block', 'warning', 'Portal erişimi kapatıldı', this.diet.clientName(clientId));
    const session = untracked(this.auth.session);
    if (this.http && session && !session.demo) {
      this.http
        .post(`${environment.apiBaseUrl}/diet/clients/${clientId}/portal/disable`, {})
        .subscribe({ error: () => {} });
    }
  }

  markActivated(clientId: string): void {
    const current = this.accessFor(clientId);
    if (current.status === 'active') return;
    this.upsertAccess({ ...current, status: 'active', activatedAt: new Date().toISOString() });
  }

  /** Demo-mode lookup: an invited or active client whose e-mail matches the login. */
  clientIdForLogin(email: string, clients: readonly Client[]): string | undefined {
    return memberClientId(email, clients, this.access());
  }

  demoMemberId(): string {
    return this.access().find((a) => a.status === 'active')?.clientId ?? 'c-1';
  }

  canUsePortal(clientId: string): boolean {
    const status = this.accessFor(clientId).status;
    return status === 'active' || status === 'invited';
  }

  // ---- Messages ------------------------------------------------------------------------

  messagesFor(clientId: string): Message[] {
    return this.messages()
      .filter((m) => m.clientId === clientId)
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  unreadCount(clientId: string, reader: UserRole): number {
    const marker = this.readMarkers().find((r) => r.clientId === clientId);
    const since = (reader === 'dietitian' ? marker?.dietitianReadAt : marker?.memberReadAt) ?? '';
    const otherSide: MessageAuthor[] = reader === 'dietitian' ? ['member'] : ['dietitian', 'system'];
    return this.messages().filter(
      (m) => m.clientId === clientId && otherSide.includes(m.author) && m.at > since,
    ).length;
  }

  markRead(clientId: string, reader: UserRole): void {
    if (this.unreadCount(clientId, reader) === 0) return;
    const now = new Date().toISOString();
    let publishedMarker: ReadMarker | null = null;
    this.readMarkers.update((list) => {
      const existing = list.find((r) => r.clientId === clientId) ?? {
        clientId,
        dietitianReadAt: null,
        memberReadAt: null,
      };
      const updated: ReadMarker =
        reader === 'dietitian'
          ? { ...existing, dietitianReadAt: now }
          : { ...existing, memberReadAt: now };
      publishedMarker = updated;
      return [...list.filter((r) => r.clientId !== clientId), updated];
    });
    if (publishedMarker) {
      this.realtime.publish({
        type: 'message:read',
        workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
        marker: publishedMarker,
      });
    }
  }

  sendMessage(
    clientId: string,
    author: Exclude<MessageAuthor, 'system'>,
    authorName: string,
    body: string,
    files: readonly File[] = [],
  ): Message | null {
    const text = body.trim().slice(0, 4000);
    const attachments = toAttachments(files);
    if (!text && !attachments.length) return null;
    const message = this.push({ clientId, author, authorName, body: text, attachments });
    // Writing in a conversation means you have read it.
    this.markRead(clientId, author);
    return message;
  }

  /**
   * Simulates an instant real-time incoming socket reply from the opposite party
   * (with live typing indicator followed by message push) for testing real-time socket flow.
   */
  simulateIncomingRealtimeReply(clientId: string, viewer: UserRole): void {
    const incomingRole: UserRole = viewer === 'dietitian' ? 'member' : 'dietitian';
    const incomingName =
      incomingRole === 'member'
        ? this.diet.clientName(clientId)
        : (this.auth.session()?.name ?? 'Dyt. Deniz Arslan');
    this.realtime.recordIncomingTyping(clientId, incomingRole, incomingName);
    setTimeout(() => {
      this.realtime.clearTyping(clientId, incomingRole);
      const body =
        incomingRole === 'member'
          ? 'Merhaba Hocam, öğle öğünümü plana uygun tamamladım ve +500 ml suyumu içtim! 🥗💧'
          : 'Harika gidiyorsunuz! Akşam öğününde salataya 1 tatlı kaşığı elma sirkesi eklemeyi unutmayın. 💚';
      this.sendMessage(clientId, incomingRole, incomingName, body);
    }, 900);
  }

  // ---- Tasks ---------------------------------------------------------------------------

  tasksFor(clientId: string): CareTask[] {
    return this.tasks()
      .filter((t) => t.clientId === clientId)
      .sort(byOpenThenDue);
  }

  task(taskId: string): CareTask | undefined {
    return this.tasks().find((t) => t.id === taskId);
  }

  assignTask(input: NewTask, dietitianName: string): CareTask {
    const task: CareTask = {
      ...input,
      title: input.title.trim(),
      description: input.description.trim(),
      id: newId('t'),
      status: 'open',
      createdAt: new Date().toISOString(),
      completedAt: null,
      completionNote: '',
      attachments: [],
    };
    this.tasks.update((list) => [task, ...list]);
    this.realtime.publish({
      type: 'task:upsert',
      workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
      task,
    });
    this.push({
      clientId: input.clientId,
      author: 'dietitian',
      authorName: dietitianName,
      body: 'Size yeni bir görev atadım.',
      attachments: [],
      taskId: task.id,
    });
    this.diet.log(
      'assignment',
      'primary',
      'Görev atandı',
      `${this.diet.clientName(input.clientId)} · ${task.title}`,
    );
    return task;
  }

  completeTask(taskId: string, note: string, files: readonly File[] = []): void {
    const task = this.task(taskId);
    if (!task || task.status === 'done') return;
    const attachments = toAttachments(files);
    const completedTask: CareTask = {
      ...task,
      status: 'done',
      completedAt: new Date().toISOString(),
      completionNote: note.trim(),
      attachments,
    };
    this.tasks.update((list) =>
      list.map((t) => (t.id === taskId ? completedTask : t)),
    );
    this.realtime.publish({
      type: 'task:upsert',
      workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
      task: completedTask,
    });
    const name = this.diet.clientName(task.clientId);
    this.push({
      clientId: task.clientId,
      author: 'system',
      authorName: name,
      body: `${name} “${task.title}” görevini tamamladı.${note.trim() ? `\n${note.trim()}` : ''}`,
      attachments,
      taskId,
    });
    this.diet.log('task_alt', 'positive', 'Görev tamamlandı', `${name} · ${task.title}`);
  }

  reopenTask(taskId: string): void {
    this.tasks.update((list) =>
      list.map((t) =>
        t.id === taskId ? { ...t, status: 'open', completedAt: null, completionNote: '' } : t,
      ),
    );
  }

  deleteTask(taskId: string): void {
    this.tasks.update((list) => list.filter((t) => t.id !== taskId));
  }

  // ---- Requests ------------------------------------------------------------------------

  requestsFor(clientId: string): MemberRequest[] {
    return this.requests()
      .filter((r) => r.clientId === clientId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  request(requestId: string): MemberRequest | undefined {
    return this.requests().find((r) => r.id === requestId);
  }

  createRequest(input: NewRequest, files: readonly File[] = []): MemberRequest {
    const now = new Date().toISOString();
    const request: MemberRequest = {
      ...input,
      subject: input.subject.trim(),
      detail: input.detail.trim(),
      id: newId('r'),
      status: 'open',
      createdAt: now,
      updatedAt: now,
      response: '',
      attachments: toAttachments(files),
    };
    this.requests.update((list) => [request, ...list]);
    this.realtime.publish({
      type: 'request:upsert',
      workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
      request,
    });
    const name = this.diet.clientName(input.clientId);
    this.push({
      clientId: input.clientId,
      author: 'member',
      authorName: name,
      body: 'Yeni bir talep oluşturdum.',
      attachments: [],
      requestId: request.id,
    });
    this.markRead(input.clientId, 'member');
    this.diet.log(
      'inbox',
      'warning',
      'Yeni danışan talebi',
      `${name} · ${REQUEST_TYPE_LABELS[input.type]}`,
    );
    return request;
  }

  respondToRequest(
    requestId: string,
    status: RequestStatus,
    response: string,
    dietitianName: string,
  ): void {
    const request = this.request(requestId);
    if (!request) return;
    const text = response.trim();
    const updatedRequest: MemberRequest = {
      ...request,
      status,
      response: text || request.response,
      updatedAt: new Date().toISOString(),
    };
    this.requests.update((list) =>
      list.map((r) => (r.id === requestId ? updatedRequest : r)),
    );
    this.realtime.publish({
      type: 'request:upsert',
      workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
      request: updatedRequest,
    });
    this.push({
      clientId: request.clientId,
      author: 'dietitian',
      authorName: dietitianName,
      body: text || `Talebinizin durumu: ${REQUEST_STATUS_LABELS[status]}.`,
      attachments: [],
      requestId,
    });
    this.markRead(request.clientId, 'dietitian');
    this.diet.log(
      'inbox',
      status === 'resolved' ? 'positive' : 'info',
      `Talep: ${REQUEST_STATUS_LABELS[status]}`,
      `${this.diet.clientName(request.clientId)} · ${request.subject}`,
    );
  }

  /**
   * 1-click appointment request approval: creates a scheduled Consultation in DietStore
   * at the requested (or overridden) date/time/channel and resolves the MemberRequest.
   */
  approveAppointmentRequest(
    requestId: string,
    dietitianName: string,
    override?: {
      date?: string;
      time?: string;
      channel?: ConsultationChannel;
      note?: string;
    },
  ): { at: string; dateIso: string } | null {
    const request = this.request(requestId);
    if (!request) return null;

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateIso = override?.date || request.preferredDate || isoDate(tomorrow);
    const timeStr = override?.time || request.preferredTime || '14:00';
    const channel: ConsultationChannel =
      override?.channel || request.preferredChannel || 'video';

    const [hhStr, mmStr] = timeStr.split(':');
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    const dt = new Date(`${dateIso}T12:00:00`);
    dt.setHours(
      Number.isFinite(hh) && hh >= 0 && hh <= 23 ? hh : 14,
      Number.isFinite(mm) && mm >= 0 && mm <= 59 ? mm : 0,
      0,
      0,
    );
    const at = dt.toISOString();

    this.diet.addConsultation({
      clientId: request.clientId,
      at,
      channel,
      status: 'scheduled',
      adherence: null,
      notes: request.detail ? `Danışan talebi: ${request.detail}` : '',
      nextAction: request.subject || 'Kontrol seansı',
    });
    const latestConsultation = this.diet.consultations().at(-1);
    if (latestConsultation) {
      const { notes: _privateNotes, ...publicConsultation } = latestConsultation;
      this.realtime.publish({
        type: 'consultation:new',
        workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
        consultation: { ...publicConsultation, notes: '' },
      });
    }

    const formattedDate = dt.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      weekday: 'long',
    });
    const customNote = override?.note?.trim();
    const autoReply =
      customNote ||
      `Randevu talebiniz onaylandı ve takvime işlendi: ${formattedDate} saat ${timeStr} (${CHANNEL_LABELS[channel]}).`;

    this.respondToRequest(requestId, 'resolved', autoReply, dietitianName);
    return { at, dateIso };
  }

  private push(message: Omit<Message, 'id' | 'at'>): Message {
    const created: Message = { ...message, id: newId('g'), at: new Date().toISOString() };
    this.messages.update((list) => [...list, created]);
    this.realtime.publish({
      type: 'message:new',
      workspace: this.loadedWorkspace ?? SAMPLE_WORKSPACE,
      message: created,
    });
    return created;
  }

  private applyRealtimePacket(packet: RealtimePacket): void {
    const activeWs = this.loadedWorkspace ?? SAMPLE_WORKSPACE;
    if ('workspace' in packet && packet.workspace !== activeWs) return;

    this.hydratingFromRemote = true;
    try {
      switch (packet.type) {
        case 'message:new':
          this.messages.update((list) =>
            list.some((m) => m.id === packet.message.id) ? list : [...list, packet.message],
          );
          break;
        case 'message:read':
          this.readMarkers.update((list) => [
            ...list.filter((r) => r.clientId !== packet.marker.clientId),
            packet.marker,
          ]);
          break;
        case 'task:upsert':
          this.tasks.update((list) => {
            const exists = list.some((t) => t.id === packet.task.id);
            return exists
              ? list.map((t) => (t.id === packet.task.id ? packet.task : t))
              : [packet.task, ...list];
          });
          break;
        case 'request:upsert':
          this.requests.update((list) => {
            const exists = list.some((r) => r.id === packet.request.id);
            return exists
              ? list.map((r) => (r.id === packet.request.id ? packet.request : r))
              : [packet.request, ...list];
          });
          break;
        case 'consultation:new':
          this.diet.consultations.update((list) =>
            list.some((c) => c.id === packet.consultation.id)
              ? list
              : [...list, packet.consultation],
          );
          break;
      }
    } finally {
      this.hydratingFromRemote = false;
    }
  }

  private upsertAccess(next: PortalAccess): void {
    this.access.update((list) => [...list.filter((a) => a.clientId !== next.clientId), next]);
  }
}

/**
 * Turns picked files into attachments. Invalid files are dropped here as a safety net;
 * the composer already shows the reasons to the user before sending.
 */
export function toAttachments(files: readonly File[]): Attachment[] {
  const { accepted } = partitionAttachments(files, 0);
  return accepted.map(({ file, kind }) => ({
    id: newId('f'),
    name: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    kind,
    url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '',
  }));
}

function byOpenThenDue(a: CareTask, b: CareTask): number {
  if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
  return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
}

let counter = 0;
function newId(prefix: string): string {
  counter++;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}
