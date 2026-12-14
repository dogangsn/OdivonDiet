import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { IntakeStore } from '../../core/data/intake-store';
import {
  BOWEL_LABELS,
  COOKING_TIME_LABELS,
  DIETARY_PREF_LABELS,
  EMOTIONAL_EATING_LABELS,
  FREQUENCY_LABELS,
  SLEEP_QUALITY_LABELS,
  analyzeIntake,
  formatIntakeClinicalSummary,
} from '../../domain/intake.models';
import { toneClass } from '../../shared/ui/tone';
import { PortalIntakeCard } from '../portal/portal-intake-card';

/**
 * Dietitian-side Digital Pre-Consultation Anamnesis summary + inline editor inside ClientDetail.
 * Displays lifestyle readiness score, auto-detected clinical risk flags, disliked foods,
 * and one-click export of the structured summary into clinical notes.
 */
@Component({
  selector: 'app-client-intake-section',
  imports: [DatePipe, PortalIntakeCard],
  template: `
    <section class="odv-card p-5" aria-label="Dijital ön anamnez özeti">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span class="odv-eyebrow text-emerald-700 dark:text-emerald-400">
            Dijital Ön Anamnez & Yaşam Tarzı
          </span>
          @if (analysis(); as a) {
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <span class="odv-badge" [class]="toneClass(a.lifestyleTone)">
                Yaşam Skoru: {{ a.lifestyleScore }}/100
              </span>
              <span class="odv-badge odv-tone-neutral">
                Doluluk: %{{ a.completenessPct }}
              </span>
              @if (intake(); as f) {
                <span class="text-[11px] text-slate-400">
                  {{ f.completedBy === 'member' ? 'Danışan doldurdu' : 'Klinikte girildi' }} ·
                  {{ f.updatedAt | date: 'd MMM y' }}
                </span>
              }
            </div>
          } @else {
            <p class="mt-1 text-xs text-slate-500">
              Danışan portalından henüz ön anamnez doldurulmadı. Seans içinde siz doldurabilirsiniz.
            </p>
          }
        </div>
        <div class="flex flex-wrap gap-1.5">
          @if (intake() && !editing()) {
            <button
              type="button"
              class="odv-btn-soft !min-h-8 !px-3 text-xs"
              (click)="copySummary()"
            >
              <span class="material-symbols-rounded !text-base" aria-hidden="true">note_add</span>
              Klinik Nota Aktar
            </button>
          }
          <button
            type="button"
            class="odv-btn-ghost !min-h-8 !px-3 text-xs"
            (click)="editing.update((v) => !v)"
          >
            <span class="material-symbols-rounded !text-base" aria-hidden="true">
              {{ editing() ? 'close' : intake() ? 'edit' : 'assignment_add' }}
            </span>
            {{ editing() ? 'Kapat' : intake() ? 'Düzenle' : 'Anamnez Doldur' }}
          </button>
        </div>
      </div>

      @if (editing()) {
        <div class="mt-4">
          <app-intake-form-card
            [clientId]="clientId()"
            mode="dietitian"
            [showCancel]="true"
            (saved)="editing.set(false)"
            (cancelled)="editing.set(false)"
          />
        </div>
      } @else if (intake(); as f) {
        <!-- Hızlı metrik şeridi -->
        <dl class="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Uyku</dt>
            <dd class="mt-0.5 font-bold">{{ f.sleepHours }} sa · {{ sleepLabels[f.sleepQuality] }}</dd>
          </div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Su & Kafein</dt>
            <dd class="mt-0.5 font-bold">{{ f.dailyWaterLiters }} L · {{ f.caffeineCupsPerDay }} fincan</dd>
          </div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Gece / Duygusal</dt>
            <dd class="mt-0.5 font-bold">
              {{ freqLabels[f.lateNightEating] }} · {{ emotionalLabels[f.emotionalEating] }}
            </dd>
          </div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Sindirim & Stres</dt>
            <dd class="mt-0.5 font-bold">{{ bowelLabels[f.bowelPattern] }} · {{ f.stressLevel }}/5</dd>
          </div>
        </dl>

        <!-- Otomatik Klinik Risk & Öneri İşaretleri -->
        @if (analysis()?.insights?.length) {
          <div class="mt-3 space-y-2">
            @for (ins of analysis()!.insights; track ins.id) {
              <div
                class="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <span class="odv-badge shrink-0 !px-2 !py-1" [class]="toneClass(ins.tone)">
                  <span class="material-symbols-rounded !text-sm" aria-hidden="true">{{ ins.icon }}</span>
                </span>
                <div class="min-w-0 flex-1">
                  <strong class="block text-slate-900 dark:text-white">{{ ins.title }}</strong>
                  <p class="mt-0.5 text-slate-600 dark:text-slate-300">{{ ins.detail }}</p>
                </div>
              </div>
            }
          </div>
        }

        <!-- Besin Tercihleri & Tüketilmeyenler -->
        <div class="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span class="odv-badge odv-tone-info">{{ dietaryLabels[f.dietaryPreference] }}</span>
          <span class="odv-badge odv-tone-neutral">{{ cookingLabels[f.cookingTime] }}</span>
          @for (food of f.dislikedFoods; track food) {
            <span class="odv-badge odv-tone-danger">Tüketmiyor: {{ food }}</span>
          }
        </div>

        @if (f.mainGoalNote) {
          <p class="mt-3 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200">
            <strong>Danışan hedef notu:</strong> {{ f.mainGoalNote }}
          </p>
        }
      }
    </section>
  `,
})
export class ClientIntakeSection {
  private readonly store = inject(IntakeStore);

  readonly clientId = input.required<string>();
  readonly summaryRequested = output<string>();

  readonly editing = signal(false);
  readonly intake = computed(() => this.store.intakeFor(this.clientId()));
  readonly analysis = computed(() => {
    const f = this.intake();
    return f ? analyzeIntake(f) : null;
  });

  readonly sleepLabels = SLEEP_QUALITY_LABELS;
  readonly freqLabels = FREQUENCY_LABELS;
  readonly emotionalLabels = EMOTIONAL_EATING_LABELS;
  readonly bowelLabels = BOWEL_LABELS;
  readonly dietaryLabels = DIETARY_PREF_LABELS;
  readonly cookingLabels = COOKING_TIME_LABELS;
  readonly toneClass = toneClass;

  constructor() {
    effect(() => {
      this.clientId();
      untracked(() => this.editing.set(false));
    });
  }

  copySummary(): void {
    const f = this.intake();
    if (!f) return;
    this.summaryRequested.emit(formatIntakeClinicalSummary(f));
  }
}
