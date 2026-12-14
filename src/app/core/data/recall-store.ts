import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import { isoDate } from '../../domain/diet-calc';
import { DietaryRecallRecord } from '../../domain/recall.models';
import { AuthStore } from '../auth/auth-store';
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

function createSampleRecalls(): DietaryRecallRecord[] {
  const today = isoDate(new Date());
  const now = new Date().toISOString();
  return [
    {
      id: 'rec-sample-1',
      clientId: 'c-1',
      date: today,
      waterLiters: 1.3,
      notes: 'Öğle toplantı nedeniyle dışarıda yenildi, akşam tatlı isteği oldu.',
      createdAt: now,
      items: [
        {
          id: 'ri-1',
          slot: 'breakfast',
          foodId: 'f-egg',
          foodName: 'Haşlanmış Yumurta',
          portions: 1,
          grams: 55,
          kcal: 78,
          proteinG: 6.5,
          carbG: 0.6,
          fatG: 5.3,
          fiberG: 0,
          gi: 'low',
        },
        {
          id: 'ri-2',
          slot: 'breakfast',
          foodId: 'f-sourdough',
          foodName: 'Ekşi Mayalı Tam Buğday Ekmeği',
          portions: 2,
          grams: 70,
          kcal: 170,
          proteinG: 6.4,
          carbG: 33,
          fatG: 1.4,
          fiberG: 4.2,
          gi: 'medium',
        },
        {
          id: 'ri-3',
          slot: 'lunch',
          foodId: 'f-chicken',
          foodName: 'Izgara Tavuk Göğsü',
          portions: 1,
          grams: 120,
          kcal: 198,
          proteinG: 37,
          carbG: 0,
          fatG: 4.3,
          fiberG: 0,
          gi: 'low',
        },
        {
          id: 'ri-4',
          slot: 'dinner',
          foodId: 'f-lentil',
          foodName: 'Mercimek Çorbası',
          portions: 1.5,
          grams: 300,
          kcal: 210,
          proteinG: 12,
          carbG: 33,
          fatG: 3.5,
          fiberG: 7.5,
          gi: 'low',
        },
        {
          id: 'ri-5',
          slot: 'night',
          foodId: 'f-custom-sweet',
          foodName: 'Sütlü Çikolata & Bisküvi',
          portions: 1,
          grams: 65,
          kcal: 340,
          proteinG: 4,
          carbG: 44,
          fatG: 16,
          fiberG: 1.2,
          gi: 'high',
        },
      ],
    },
  ];
}

@Injectable({ providedIn: 'root' })
export class RecallStore {
  private readonly auth = inject(AuthStore);
  private readonly http = inject(HttpClient, { optional: true });

  readonly workspace = computed(() => workspaceKeyFor(this.auth.session()));
  readonly recalls = signal<DietaryRecallRecord[]>([]);

  private loadedWorkspace: string | null = null;
  private remoteReadyFor: string | null = null;
  private lastHydrated: DietaryRecallRecord[] | null = null;

  constructor() {
    this.useWorkspace(untracked(this.workspace));
    effect(() => {
      const key = this.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const list = this.recalls();
      const key = this.loadedWorkspace;
      if (key && key !== SAMPLE_WORKSPACE) {
        saveWorkspacePart(key, 'recalls', list);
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
      const seed = createSampleRecalls();
      this.lastHydrated = seed;
      this.recalls.set(seed);
      return;
    }
    const saved = loadWorkspacePart<DietaryRecallRecord[]>(key, 'recalls') ?? [];
    const safe = Array.isArray(saved) ? saved : [];
    this.lastHydrated = safe;
    this.recalls.set(safe);
    this.pullRemote(key);
  }

  recallsFor(clientId: string): DietaryRecallRecord[] {
    return this.recalls()
      .filter((r) => r.clientId === clientId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }

  latestFor(clientId: string): DietaryRecallRecord | null {
    return this.recallsFor(clientId)[0] ?? null;
  }

  saveRecall(
    input: Omit<DietaryRecallRecord, 'id' | 'createdAt'> & { readonly id?: string },
  ): DietaryRecallRecord {
    const record: DietaryRecallRecord = {
      ...input,
      id: input.id ?? `rec-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      notes: input.notes.trim(),
    };
    this.recalls.update((list) => [record, ...list.filter((r) => r.id !== record.id)]);
    return record;
  }

  deleteRecall(id: string): void {
    this.recalls.update((list) => list.filter((r) => r.id !== id));
  }

  private pullRemote(key: string): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.get<unknown>(`${environment.apiBaseUrl}/diet/workspace/recalls`).subscribe({
      next: (res) => {
        if (this.loadedWorkspace !== key) return;
        const remote = unwrap<DietaryRecallRecord[] | null>(res);
        this.remoteReadyFor = key;
        if (!Array.isArray(remote)) return;
        this.lastHydrated = remote;
        this.recalls.set(remote);
        saveWorkspacePart(key, 'recalls', remote);
      },
      error: () => {},
    });
  }

  private pushRemote(key: string, data: DietaryRecallRecord[]): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.put(`${environment.apiBaseUrl}/diet/workspace/recalls`, data).subscribe({
      error: () => {},
    });
  }
}
