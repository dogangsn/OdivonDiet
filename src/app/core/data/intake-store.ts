import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  ClientIntakeForm,
  IntakeAnalysis,
  analyzeIntake,
  createEmptyIntake,
} from '../../domain/intake.models';
import { AuthStore } from '../auth/auth-store';
import {
  SAMPLE_WORKSPACE,
  loadWorkspacePart,
  saveWorkspacePart,
  workspaceKeyFor,
} from './workspace';

type IntakeMap = Record<string, ClientIntakeForm>;

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in res) {
    return (res as { data: T }).data;
  }
  return res as T;
}

function createSampleIntakes(): IntakeMap {
  const now = new Date().toISOString();
  return {
    'c-1': {
      clientId: 'c-1',
      updatedAt: now,
      completedBy: 'member',
      sleepHours: 6,
      sleepQuality: 'fair',
      wakeTime: '07:15',
      sleepTime: '00:30',
      dailyWaterLiters: 1.2,
      caffeineCupsPerDay: 4,
      sugaryDrinksPerWeek: 2,
      alcoholPerWeek: 'occasional',
      mealsPerDay: 3,
      skipsBreakfast: false,
      lateNightEating: 'sometimes',
      emotionalEating: 'moderate',
      eatingOutPerWeek: 3,
      smokingStatus: 'never',
      bowelPattern: 'bloating',
      exerciseDaysPerWeek: 2,
      stressLevel: 4,
      dietaryPreference: 'omnivore',
      cookingTime: 'minimal',
      dislikedFoods: ['Sakatat', 'Brokoli'],
      favoriteFoods: ['Yumurta', 'Avokado', 'Yoğurt'],
      mainGoalNote: 'Akşam tatlı krizlerini kontrol edip yaz öncesi 8 kg vermek istiyorum.',
      medicalHistoryNote: 'Hafif insülin direnci öyküsü, düzenli D vitamini kullanıyor.',
    },
    'c-2': {
      clientId: 'c-2',
      updatedAt: now,
      completedBy: 'member',
      sleepHours: 7.5,
      sleepQuality: 'good',
      wakeTime: '06:45',
      sleepTime: '23:15',
      dailyWaterLiters: 2.5,
      caffeineCupsPerDay: 2,
      sugaryDrinksPerWeek: 0,
      alcoholPerWeek: 'none',
      mealsPerDay: 4,
      skipsBreakfast: false,
      lateNightEating: 'never',
      emotionalEating: 'low',
      eatingOutPerWeek: 1,
      smokingStatus: 'never',
      bowelPattern: 'regular',
      exerciseDaysPerWeek: 4,
      stressLevel: 2,
      dietaryPreference: 'omnivore',
      cookingTime: 'loves_cooking',
      dislikedFoods: ['Kefir'],
      favoriteFoods: ['Tavuk', 'Yulaf', 'Somon'],
      mainGoalNote: 'Kas kütlesini koruyarak yağ oranını %15 altına düşürmek.',
      medicalHistoryNote: 'Bilinen kronik hastalık yok.',
    },
  };
}

/**
 * Per-workspace store for structured Digital Pre-Consultation Intake (Anamnez) forms.
 * Accessible from both the Client Portal (self-fill before visit) and the Dietitian Panel.
 */
@Injectable({ providedIn: 'root' })
export class IntakeStore {
  private readonly auth = inject(AuthStore);
  private readonly http = inject(HttpClient, { optional: true });

  readonly workspace = computed(() => workspaceKeyFor(this.auth.session()));
  readonly records = signal<IntakeMap>({});

  private loadedWorkspace: string | null = null;
  private remoteReadyFor: string | null = null;
  private lastHydrated: IntakeMap | null = null;

  constructor() {
    this.useWorkspace(untracked(this.workspace));
    effect(() => {
      const key = this.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const data = this.records();
      const key = this.loadedWorkspace;
      if (key && key !== SAMPLE_WORKSPACE) {
        saveWorkspacePart(key, 'intake', data);
        if (this.remoteReadyFor === key && data !== this.lastHydrated) {
          this.pushRemote(key, data);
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
      const sample = createSampleIntakes();
      this.lastHydrated = sample;
      this.records.set(sample);
      return;
    }
    const saved = loadWorkspacePart<IntakeMap>(key, 'intake') ?? {};
    this.lastHydrated = saved;
    this.records.set(saved);
    this.pullRemote(key);
  }

  intakeFor(clientId: string): ClientIntakeForm | null {
    return this.records()[clientId] ?? null;
  }

  hasIntake(clientId: string): boolean {
    return Boolean(this.records()[clientId]);
  }

  analysisFor(clientId: string): IntakeAnalysis | null {
    const form = this.intakeFor(clientId);
    return form ? analyzeIntake(form) : null;
  }

  draftFor(clientId: string, completedBy: 'member' | 'dietitian' = 'member'): ClientIntakeForm {
    return this.intakeFor(clientId) ?? createEmptyIntake(clientId, completedBy);
  }

  saveIntake(form: ClientIntakeForm): ClientIntakeForm {
    const saved: ClientIntakeForm = {
      ...form,
      updatedAt: new Date().toISOString(),
      dislikedFoods: [...new Set(form.dislikedFoods.map((x) => x.trim()).filter(Boolean))],
      favoriteFoods: [...new Set(form.favoriteFoods.map((x) => x.trim()).filter(Boolean))],
      mainGoalNote: form.mainGoalNote.trim(),
      medicalHistoryNote: form.medicalHistoryNote.trim(),
    };
    this.records.update((cur) => ({ ...cur, [saved.clientId]: saved }));
    return saved;
  }

  private pullRemote(key: string): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || key === SAMPLE_WORKSPACE) return;
    const url =
      session.role === 'member'
        ? `${environment.apiBaseUrl}/diet/portal/intake`
        : `${environment.apiBaseUrl}/diet/workspace/intake`;
    this.http.get<unknown>(url).subscribe({
      next: (res) => {
        if (this.loadedWorkspace !== key) return;
        const remote = unwrap<IntakeMap | ClientIntakeForm | null>(res);
        this.remoteReadyFor = key;
        if (!remote) return;
        let next: IntakeMap;
        if (session.role === 'member' && 'clientId' in remote) {
          const form = remote as ClientIntakeForm;
          next = { ...untracked(this.records), [form.clientId]: form };
        } else {
          next = remote as IntakeMap;
        }
        this.lastHydrated = next;
        this.records.set(next);
        saveWorkspacePart(key, 'intake', next);
      },
      error: () => {},
    });
  }

  private pushRemote(key: string, data: IntakeMap): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || key === SAMPLE_WORKSPACE) return;
    if (session.role === 'member' && session.clientId) {
      const own = data[session.clientId];
      if (!own) return;
      this.http.put(`${environment.apiBaseUrl}/diet/portal/intake`, own).subscribe({
        error: () => {},
      });
      return;
    }
    this.http.put(`${environment.apiBaseUrl}/diet/workspace/intake`, data).subscribe({
      error: () => {},
    });
  }
}
