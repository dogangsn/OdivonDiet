import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import { isoDate } from '../../domain/diet-calc';
import { Meal, MealPlan } from '../../domain/diet.models';
import { AuthStore } from '../auth/auth-store';
import { DietStore } from './diet-store';
import {
  SAMPLE_WORKSPACE,
  loadWorkspacePart,
  saveWorkspacePart,
  workspaceKeyFor,
} from './workspace';

export interface PlanTemplate {
  readonly id: string;
  readonly title: string;
  readonly tag: string;
  readonly kcal: number;
  readonly proteinPct: number;
  readonly carbPct: number;
  readonly fatPct: number;
  readonly meals: readonly Meal[];
  readonly notes: string;
  readonly createdAt: string;
}

function unwrap<T>(res: unknown): T {
  if (res && typeof res === 'object' && 'data' in res) return (res as { data: T }).data;
  return res as T;
}

function createSampleTemplates(): PlanTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pt-pcos-1550',
      title: 'PCOS & İnsülin Direnci Dengeli 1550 kcal',
      tag: 'İnsülin Direnci',
      kcal: 1550,
      proteinPct: 30,
      carbPct: 35,
      fatPct: 35,
      meals: [
        {
          name: 'Kahvaltı',
          time: '09:00',
          note: '2 haşlanmış yumurta, 1 dilim ekşi mayalı ekmek, bol yeşillik, 5 zeytin',
          kcal: 380,
          items: [],
        },
        {
          name: 'Öğle',
          time: '13:30',
          note: '120 g ızgara tavuk/balık, zeytinyağlı mevsim salata, 4 yk kinoa',
          kcal: 510,
          items: [],
        },
        {
          name: 'İkindi',
          time: '16:30',
          note: '1 su bardağı kefir + 10 çiğ badem',
          kcal: 210,
          items: [],
        },
        {
          name: 'Akşam',
          time: '19:30',
          note: '6 yk zeytinyağlı sebze yemeği + 4 yk yoğurt + bol salata',
          kcal: 450,
          items: [],
        },
      ],
      notes: 'Düşük glisemik indeksli, lif ve protein dengeli PCOS şablonu.',
      createdAt: now,
    },
    {
      id: 'pt-athlete-2200',
      title: 'Yüksek Protein Sporcu & Kas Koruma 2200 kcal',
      tag: 'Sporcu Beslenmesi',
      kcal: 2200,
      proteinPct: 32,
      carbPct: 43,
      fatPct: 25,
      meals: [
        {
          name: 'Kahvaltı',
          time: '08:00',
          note: '3 yumurtalı omlet, 5 yk yulaf ezmesi, 1 porsiyon meyve',
          kcal: 560,
          items: [],
        },
        {
          name: 'Öğle',
          time: '13:00',
          note: '160 g ızgara somon/hindi, 6 yk bulgur pilavı, salata',
          kcal: 680,
          items: [],
        },
        {
          name: 'Antrenman Öncesi',
          time: '16:30',
          note: '1 muz + 1 yk şekersiz fıstık ezmesi + filtre kahve',
          kcal: 290,
          items: [],
        },
        {
          name: 'Akşam',
          time: '20:00',
          note: '150 g ızgara köfte/tavuk, 1 kase yoğurt, zeytinyağlı sebze',
          kcal: 670,
          items: [],
        },
      ],
      notes: 'Antrenman günleri için yüksek lösin ve glikojen destekli şablon.',
      createdAt: now,
    },
  ];
}

@Injectable({ providedIn: 'root' })
export class PlanTemplateStore {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly http = inject(HttpClient, { optional: true });

  readonly workspace = computed(() => workspaceKeyFor(this.auth.session()));
  readonly templates = signal<PlanTemplate[]>([]);

  private loadedWorkspace: string | null = null;
  private remoteReadyFor: string | null = null;
  private lastHydrated: PlanTemplate[] | null = null;

  constructor() {
    this.useWorkspace(untracked(this.workspace));
    effect(() => {
      const key = this.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const list = this.templates();
      const key = this.loadedWorkspace;
      if (key && key !== SAMPLE_WORKSPACE) {
        saveWorkspacePart(key, 'plan-templates', list);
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
      const seed = createSampleTemplates();
      this.lastHydrated = seed;
      this.templates.set(seed);
      return;
    }
    const saved = loadWorkspacePart<PlanTemplate[]>(key, 'plan-templates') ?? [];
    const safe = Array.isArray(saved) ? saved : [];
    this.lastHydrated = safe;
    this.templates.set(safe);
    this.pullRemote(key);
  }

  saveFromPlan(plan: MealPlan, customTitle?: string, tag = 'Klinik Şablon'): PlanTemplate {
    const tpl: PlanTemplate = {
      id: `pt-${Date.now().toString(36)}`,
      title: (customTitle?.trim() || plan.title).slice(0, 90),
      tag,
      kcal: plan.kcal,
      proteinPct: plan.proteinPct,
      carbPct: plan.carbPct,
      fatPct: plan.fatPct,
      meals: plan.meals.map((m) => ({ ...m, items: m.items ? [...m.items] : [] })),
      notes: plan.notes,
      createdAt: new Date().toISOString(),
    };
    this.templates.update((list) => [tpl, ...list]);
    return tpl;
  }

  deleteTemplate(id: string): void {
    this.templates.update((list) => list.filter((t) => t.id !== id));
  }

  applyToClient(template: PlanTemplate, clientId: string): MealPlan | undefined {
    const start = new Date();
    const end = new Date(start.getTime() + 28 * 86_400_000);
    this.diet.savePlan({
      clientId,
      title: template.title,
      kcal: template.kcal,
      proteinPct: template.proteinPct,
      carbPct: template.carbPct,
      fatPct: template.fatPct,
      startDate: isoDate(start),
      endDate: isoDate(end),
      status: 'active',
      meals: template.meals.map((m) => ({ ...m, items: m.items ? [...m.items] : [] })),
      notes: template.notes,
    });
    return this.diet
      .plans()
      .find((p) => p.clientId === clientId && p.title === template.title && p.status === 'active');
  }

  private pullRemote(key: string): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.get<unknown>(`${environment.apiBaseUrl}/diet/workspace/plan-templates`).subscribe({
      next: (res) => {
        if (this.loadedWorkspace !== key) return;
        const remote = unwrap<PlanTemplate[] | null>(res);
        this.remoteReadyFor = key;
        if (!Array.isArray(remote)) return;
        this.lastHydrated = remote;
        this.templates.set(remote);
        saveWorkspacePart(key, 'plan-templates', remote);
      },
      error: () => {},
    });
  }

  private pushRemote(key: string, data: PlanTemplate[]): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.put(`${environment.apiBaseUrl}/diet/workspace/plan-templates`, data).subscribe({
      error: () => {},
    });
  }
}
