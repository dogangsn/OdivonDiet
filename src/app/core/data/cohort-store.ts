import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import { GroupCohort } from '../../domain/cohort.models';
import { isoDate } from '../../domain/diet-calc';
import { AuthStore } from '../auth/auth-store';
import { PortalStore } from './portal-store';
import {
  SAMPLE_WORKSPACE,
  loadWorkspacePart,
  saveWorkspacePart,
  workspaceKeyFor,
} from './workspace';

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in res) return (res as { data: T }).data;
  return res as T;
}

function createSampleCohorts(): GroupCohort[] {
  const today = isoDate(new Date());
  const now = new Date().toISOString();
  return [
    {
      id: 'coh-21-sugarfree',
      title: '21 Gün Şekersiz & İnsülin Denge Grubu',
      description:
        'Rafine şekerden arınma, kan şekeri dengeleme ve günlük su/yürüyüş alışkanlığı kazanma odaklı 21 günlük toplu program.',
      durationDays: 21,
      startDate: today,
      status: 'active',
      priceTl: 1850,
      memberIds: ['c-1', 'c-2'],
      broadcasts: [
        {
          id: 'cb-1',
          type: 'message',
          title: 'Hoş Geldiniz Mesajı',
          body: '21 Gün Şekersiz grubumuza hoş geldiniz! İlk 3 gün su tüketimini en az 2.5 L tutuyoruz.',
          sentAt: now,
          recipientCount: 2,
        },
      ],
      createdAt: now,
    },
    {
      id: 'coh-summer-fit',
      title: '4 Haftalık Akdeniz Metabolizma Kampı',
      description: 'Haftalık toplu tartım takibi, pratik öğün şablonları ve grup motivasyon görevleri.',
      durationDays: 28,
      startDate: today,
      status: 'upcoming',
      priceTl: 2400,
      memberIds: ['c-1'],
      broadcasts: [],
      createdAt: now,
    },
  ];
}

@Injectable({ providedIn: 'root' })
export class CohortStore {
  private readonly auth = inject(AuthStore);
  private readonly portal = inject(PortalStore);
  private readonly http = inject(HttpClient, { optional: true });

  readonly workspace = computed(() => workspaceKeyFor(this.auth.session()));
  readonly cohorts = signal<GroupCohort[]>([]);

  readonly activeCount = computed(() => this.cohorts().filter((c) => c.status === 'active').length);
  readonly totalEnrolled = computed(() =>
    this.cohorts().reduce((sum, c) => sum + c.memberIds.length, 0),
  );
  readonly estimatedRevenueTl = computed(() =>
    this.cohorts().reduce((sum, c) => sum + c.memberIds.length * c.priceTl, 0),
  );

  private loadedWorkspace: string | null = null;
  private remoteReadyFor: string | null = null;
  private lastHydrated: GroupCohort[] | null = null;

  constructor() {
    this.useWorkspace(untracked(this.workspace));
    effect(() => {
      const key = this.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const list = this.cohorts();
      const key = this.loadedWorkspace;
      if (key && key !== SAMPLE_WORKSPACE) {
        saveWorkspacePart(key, 'cohorts', list);
        if (this.remoteReadyFor === key && list !== this.lastHydrated) {
          this.pushRemote(key, list);
        }
      }
    });
  }

  useWorkspace(key: string): void {
    if (key === this.loadedWorkspace) return;
    this.loadedWorkspace = key;
    this.remoteReadyFor = null;
    this.lastHydrated = null;
    if (key === SAMPLE_WORKSPACE) {
      const seed = createSampleCohorts();
      this.lastHydrated = seed;
      this.cohorts.set(seed);
      return;
    }
    const saved = loadWorkspacePart<GroupCohort[]>(key, 'cohorts') ?? [];
    const safe = Array.isArray(saved) ? saved : [];
    this.lastHydrated = safe;
    this.cohorts.set(safe);
    this.pullRemote(key);
  }

  saveCohort(
    input: Omit<GroupCohort, 'id' | 'broadcasts' | 'createdAt'> & { readonly id?: string },
  ): GroupCohort {
    const existing = input.id ? this.cohorts().find((c) => c.id === input.id) : undefined;
    const record: GroupCohort = {
      ...input,
      id: existing?.id ?? `coh-${Date.now().toString(36)}`,
      title: input.title.trim(),
      description: input.description.trim(),
      durationDays: Math.max(7, Math.round(input.durationDays || 21)),
      priceTl: Math.max(0, Math.round(input.priceTl || 0)),
      memberIds: [...new Set(input.memberIds)],
      broadcasts: existing?.broadcasts ?? [],
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    this.cohorts.update((list) => [record, ...list.filter((c) => c.id !== record.id)]);
    return record;
  }

  deleteCohort(id: string): void {
    this.cohorts.update((list) => list.filter((c) => c.id !== id));
  }

  toggleMember(cohortId: string, clientId: string): void {
    this.cohorts.update((list) =>
      list.map((c) => {
        if (c.id !== cohortId) return c;
        const exists = c.memberIds.includes(clientId);
        return {
          ...c,
          memberIds: exists
            ? c.memberIds.filter((id) => id !== clientId)
            : [...c.memberIds, clientId],
        };
      }),
    );
  }

  broadcastMessage(cohortId: string, body: string, authorName: string): number {
    const cohort = this.cohorts().find((c) => c.id === cohortId);
    const clean = body.trim();
    if (!cohort || !clean || !cohort.memberIds.length) return 0;

    for (const clientId of cohort.memberIds) {
      this.portal.sendMessage(
        clientId,
        'dietitian',
        authorName,
        `[${cohort.title}] ${clean}`,
      );
    }

    const log = {
      id: `cb-${Date.now().toString(36)}`,
      type: 'message' as const,
      title: 'Toplu Grup Mesajı',
      body: clean,
      sentAt: new Date().toISOString(),
      recipientCount: cohort.memberIds.length,
    };
    this.cohorts.update((list) =>
      list.map((c) => (c.id === cohortId ? { ...c, broadcasts: [log, ...c.broadcasts] } : c)),
    );
    return cohort.memberIds.length;
  }

  broadcastTask(
    cohortId: string,
    title: string,
    description: string,
    dueDate: string,
    authorName = 'Diyetisyen',
  ): number {
    const cohort = this.cohorts().find((c) => c.id === cohortId);
    const cleanTitle = title.trim();
    if (!cohort || !cleanTitle || !cohort.memberIds.length) return 0;

    for (const clientId of cohort.memberIds) {
      this.portal.assignTask(
        {
          clientId,
          title: `[${cohort.title}] ${cleanTitle}`,
          description: description.trim(),
          category: 'other',
          dueDate: dueDate || isoDate(new Date()),
        },
        authorName,
      );
    }

    const log = {
      id: `cb-${Date.now().toString(36)}`,
      type: 'task' as const,
      title: cleanTitle,
      body: description.trim() || 'Grup görevi atandı.',
      sentAt: new Date().toISOString(),
      recipientCount: cohort.memberIds.length,
    };
    this.cohorts.update((list) =>
      list.map((c) => (c.id === cohortId ? { ...c, broadcasts: [log, ...c.broadcasts] } : c)),
    );
    return cohort.memberIds.length;
  }

  private pullRemote(key: string): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.get<unknown>(`${environment.apiBaseUrl}/diet/workspace/cohorts`).subscribe({
      next: (res) => {
        if (this.loadedWorkspace !== key) return;
        const remote = unwrap<GroupCohort[] | null>(res);
        this.remoteReadyFor = key;
        if (!Array.isArray(remote)) return;
        this.lastHydrated = remote;
        this.cohorts.set(remote);
        saveWorkspacePart(key, 'cohorts', remote);
      },
      error: () => {},
    });
  }

  private pushRemote(key: string, data: GroupCohort[]): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.put(`${environment.apiBaseUrl}/diet/workspace/cohorts`, data).subscribe({
      error: () => {},
    });
  }
}
