import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IntakeStore } from '../../core/data/intake-store';
import { Notify } from '../../core/notify/notify';
import {
  ALCOHOL_LABELS,
  BOWEL_LABELS,
  COMMON_DISLIKED_FOODS,
  COOKING_TIME_LABELS,
  ClientIntakeForm,
  DIETARY_PREF_LABELS,
  EMOTIONAL_EATING_LABELS,
  FREQUENCY_LABELS,
  SLEEP_QUALITY_LABELS,
  SMOKING_LABELS,
  analyzeIntake,
  createEmptyIntake,
} from '../../domain/intake.models';
import { ProgressBar } from '../../shared/ui/progress-bar';

/**
 * Structured Digital Pre-Consultation Anamnesis & Lifestyle Form.
 * Reused in both the Client Portal (`/portal/profile`) and the Dietitian Panel (`ClientDetail`).
 */
@Component({
  selector: 'app-intake-form-card',
  imports: [FormsModule, DatePipe, ProgressBar],
  template: `
    <section
      class="odv-card p-5"
      aria-label="Dijital ön anamnez ve yaşam tarzı formu"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span class="odv-eyebrow text-emerald-700 dark:text-emerald-400">
            Ön Anamnez & Yaşam Tarzı
          </span>
          <h2 class="odv-section-title">
            {{ mode() === 'member' ? 'Görüşme Öncesi Dijital Anamnez Formum' : 'Dijital Ön Anamnez Düzenle' }}
          </h2>
          <p class="mt-0.5 text-xs text-slate-500">
            {{
              mode() === 'member'
                ? 'Uyku, su, sindirim ve besin tercihlerinizi paylaştığınızda diyetisyeniniz planınızı size özel hazırlar.'
                : 'Danışanın yaşam tarzı ve beslenme öyküsünü yapılandırılmış olarak kaydedin.'
            }}
          </p>
        </div>
        <div class="flex items-center gap-2">
          @if (existing(); as saved) {
            <span class="odv-badge odv-tone-positive">
              Güncellendi · {{ saved.updatedAt | date: 'd MMM' }}
            </span>
          } @else {
            <span class="odv-badge odv-tone-warning">Henüz doldurulmadı</span>
          }
        </div>
      </div>

      <div class="mt-3 flex items-center gap-3">
        <div class="flex-1">
          <app-progress-bar
            [value]="previewAnalysis().completenessPct"
            label="Anamnez tamamlanma oranı"
          />
        </div>
        <span class="tabular text-xs font-extrabold text-slate-600 dark:text-slate-300">
          %{{ previewAnalysis().completenessPct }}
        </span>
      </div>

      <form class="mt-5 space-y-5" (submit)="save($event)">
        <!-- 1. Uyku & Sirkadiyen Ritim -->
        <fieldset class="space-y-3 rounded-xl border border-slate-100 p-4 dark:border-slate-800">
          <legend class="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            1. Uyku & Sirkadiyen Ritim
          </legend>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label class="block text-xs">
              <span class="odv-label">Günlük uyku (saat)</span>
              <input
                type="number"
                step="0.5"
                min="3"
                max="14"
                class="odv-input mt-1"
                [ngModel]="draft().sleepHours"
                (ngModelChange)="patch({ sleepHours: +$event || 0 })"
                name="sleepHours"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Uyku kalitesi</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().sleepQuality"
                (ngModelChange)="patch({ sleepQuality: $event })"
                name="sleepQuality"
              >
                @for (opt of sleepOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
            <label class="block text-xs">
              <span class="odv-label">Uyanma saati</span>
              <input
                type="time"
                class="odv-input mt-1"
                [ngModel]="draft().wakeTime"
                (ngModelChange)="patch({ wakeTime: $event })"
                name="wakeTime"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Yatış saati</span>
              <input
                type="time"
                class="odv-input mt-1"
                [ngModel]="draft().sleepTime"
                (ngModelChange)="patch({ sleepTime: $event })"
                name="sleepTime"
              />
            </label>
          </div>
        </fieldset>

        <!-- 2. Hidrasyon & İçecekler -->
        <fieldset class="space-y-3 rounded-xl border border-slate-100 p-4 dark:border-slate-800">
          <legend class="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            2. Su & İçecek Alışkanlıkları
          </legend>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label class="block text-xs">
              <span class="odv-label">Günlük su (Litre)</span>
              <input
                type="number"
                step="0.25"
                min="0"
                max="8"
                class="odv-input mt-1"
                [ngModel]="draft().dailyWaterLiters"
                (ngModelChange)="patch({ dailyWaterLiters: +$event || 0 })"
                name="dailyWaterLiters"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Kafein (fincan / gün)</span>
              <input
                type="number"
                min="0"
                max="15"
                class="odv-input mt-1"
                [ngModel]="draft().caffeineCupsPerDay"
                (ngModelChange)="patch({ caffeineCupsPerDay: +$event || 0 })"
                name="caffeineCupsPerDay"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Şekerli içecek (hafta)</span>
              <input
                type="number"
                min="0"
                max="30"
                class="odv-input mt-1"
                [ngModel]="draft().sugaryDrinksPerWeek"
                (ngModelChange)="patch({ sugaryDrinksPerWeek: +$event || 0 })"
                name="sugaryDrinksPerWeek"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Alkol sıklığı</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().alcoholPerWeek"
                (ngModelChange)="patch({ alcoholPerWeek: $event })"
                name="alcoholPerWeek"
              >
                @for (opt of alcoholOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
          </div>
        </fieldset>

        <!-- 3. Beslenme Davranışı, Sindirim & Stres -->
        <fieldset class="space-y-3 rounded-xl border border-slate-100 p-4 dark:border-slate-800">
          <legend class="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            3. Beslenme Davranışı, Sindirim & Stres
          </legend>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label class="block text-xs">
              <span class="odv-label">Günlük ana/ara öğün sayısı</span>
              <input
                type="number"
                min="1"
                max="8"
                class="odv-input mt-1"
                [ngModel]="draft().mealsPerDay"
                (ngModelChange)="patch({ mealsPerDay: Math.max(1, +$event || 1) })"
                name="mealsPerDay"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Gece yeme alışkanlığı</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().lateNightEating"
                (ngModelChange)="patch({ lateNightEating: $event })"
                name="lateNightEating"
              >
                @for (opt of freqOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
            <label class="block text-xs">
              <span class="odv-label">Duygusal yeme eğilimi</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().emotionalEating"
                (ngModelChange)="patch({ emotionalEating: $event })"
                name="emotionalEating"
              >
                @for (opt of emotionalOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
            <label class="block text-xs">
              <span class="odv-label">Sindirim / bağırsak düzeni</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().bowelPattern"
                (ngModelChange)="patch({ bowelPattern: $event })"
                name="bowelPattern"
              >
                @for (opt of bowelOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
            <label class="block text-xs">
              <span class="odv-label">Haftalık egzersiz (gün)</span>
              <input
                type="number"
                min="0"
                max="7"
                class="odv-input mt-1"
                [ngModel]="draft().exerciseDaysPerWeek"
                (ngModelChange)="patch({ exerciseDaysPerWeek: Math.min(7, Math.max(0, +$event || 0)) })"
                name="exerciseDaysPerWeek"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Stres düzeyi (1 düşük – 5 çok yüksek)</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().stressLevel"
                (ngModelChange)="setStressLevel(+$event)"
                name="stressLevel"
              >
                <option [ngValue]="1">1 · Çok düşük</option>
                <option [ngValue]="2">2 · Düşük</option>
                <option [ngValue]="3">3 · Orta</option>
                <option [ngValue]="4">4 · Yüksek</option>
                <option [ngValue]="5">5 · Çok yüksek</option>
              </select>
            </label>
            <label class="block text-xs">
              <span class="odv-label">Dışarıda yeme (kez / hafta)</span>
              <input
                type="number"
                min="0"
                max="21"
                class="odv-input mt-1"
                [ngModel]="draft().eatingOutPerWeek"
                (ngModelChange)="patch({ eatingOutPerWeek: Math.max(0, +$event || 0) })"
                name="eatingOutPerWeek"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Sigara kullanımı</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().smokingStatus"
                (ngModelChange)="patch({ smokingStatus: $event })"
                name="smokingStatus"
              >
                @for (opt of smokingOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
            <label class="flex items-center gap-2 pt-5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                class="size-4 accent-violet-600"
                [ngModel]="draft().skipsBreakfast"
                (ngModelChange)="patch({ skipsBreakfast: !!$event })"
                name="skipsBreakfast"
              />
              Kahvaltıyı sık sık atlıyorum
            </label>
          </div>
        </fieldset>

        <!-- 4. Besin Tercihleri & Mutfak -->
        <fieldset class="space-y-3 rounded-xl border border-slate-100 p-4 dark:border-slate-800">
          <legend class="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            4. Beslenme Tercihi & Sevmediğim Besinler
          </legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block text-xs">
              <span class="odv-label">Beslenme şekli</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().dietaryPreference"
                (ngModelChange)="patch({ dietaryPreference: $event })"
                name="dietaryPreference"
              >
                @for (opt of dietaryOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
            <label class="block text-xs">
              <span class="odv-label">Yemek hazırlama vakti</span>
              <select
                class="odv-input mt-1"
                [ngModel]="draft().cookingTime"
                (ngModelChange)="patch({ cookingTime: $event })"
                name="cookingTime"
              >
                @for (opt of cookingOptions; track opt.key) {
                  <option [value]="opt.key">{{ opt.label }}</option>
                }
              </select>
            </label>
          </div>

          <div>
            <span class="odv-label">Listede olmasını istemediğiniz (tüketmediğiniz) besinler</span>
            <div class="mt-2 flex flex-wrap gap-1.5">
              @for (food of commonDisliked; track food) {
                <button
                  type="button"
                  (click)="toggleDisliked(food)"
                  [attr.aria-pressed]="draft().dislikedFoods.includes(food)"
                  class="rounded-full border px-3 py-1 text-xs font-semibold transition"
                  [class]="
                    draft().dislikedFoods.includes(food)
                      ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  "
                >
                  {{ draft().dislikedFoods.includes(food) ? '✕ ' : '+ ' }}{{ food }}
                </button>
              }
            </div>
            <div class="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                class="odv-input !py-1.5 text-xs"
                placeholder="Başka sevmediğiniz besin ekleyin (Örn. Kereviz)"
                [ngModel]="customDisliked()"
                (ngModelChange)="customDisliked.set($event)"
                name="customDisliked"
                aria-label="Ek sevmediğiniz besin"
              />
              <button
                type="button"
                class="odv-btn-soft !min-h-8 shrink-0 text-xs"
                (click)="addCustomDisliked()"
              >
                Ekle
              </button>
            </div>
          </div>

          <label class="block text-xs">
            <span class="odv-label">En büyük hedefiniz ve zorlandığınız anlar</span>
            <textarea
              rows="2"
              class="odv-input mt-1"
              placeholder="Örn. Akşamları tatlı isteğim artıyor, iş yerinde pratik öğünlere ihtiyacım var."
              [ngModel]="draft().mainGoalNote"
              (ngModelChange)="patch({ mainGoalNote: $event })"
              name="mainGoalNote"
            ></textarea>
          </label>

          <label class="block text-xs">
            <span class="odv-label">Ek sağlık öyküsü, ameliyat veya düzenli ilaç notu</span>
            <textarea
              rows="2"
              class="odv-input mt-1"
              placeholder="Örn. Tiroid ilacı sabah aç kullanıyorum, geçmişte safra kesesi operasyonu…"
              [ngModel]="draft().medicalHistoryNote"
              (ngModelChange)="patch({ medicalHistoryNote: $event })"
              name="medicalHistoryNote"
            ></textarea>
          </label>
        </fieldset>

        <div class="flex flex-wrap items-center justify-end gap-2">
          @if (showCancel()) {
            <button type="button" class="odv-btn-ghost text-xs" (click)="cancelled.emit()">
              Vazgeç
            </button>
          }
          <button type="submit" class="odv-btn-primary text-xs">
            <span class="material-symbols-rounded !text-base" aria-hidden="true">check_circle</span>
            Ön Anamnez Formunu Kaydet
          </button>
        </div>
      </form>
    </section>
  `,
})
export class PortalIntakeCard {
  private readonly store = inject(IntakeStore);
  private readonly notify = inject(Notify);

  readonly clientId = input.required<string>();
  readonly mode = input<'member' | 'dietitian'>('member');
  readonly showCancel = input(false);
  readonly saved = output<ClientIntakeForm>();
  readonly cancelled = output<void>();

  readonly Math = Math;
  readonly commonDisliked = COMMON_DISLIKED_FOODS;
  readonly sleepOptions = Object.entries(SLEEP_QUALITY_LABELS).map(([key, label]) => ({ key, label }));
  readonly alcoholOptions = Object.entries(ALCOHOL_LABELS).map(([key, label]) => ({ key, label }));
  readonly freqOptions = Object.entries(FREQUENCY_LABELS).map(([key, label]) => ({ key, label }));
  readonly emotionalOptions = Object.entries(EMOTIONAL_EATING_LABELS).map(([key, label]) => ({ key, label }));
  readonly bowelOptions = Object.entries(BOWEL_LABELS).map(([key, label]) => ({ key, label }));
  readonly smokingOptions = Object.entries(SMOKING_LABELS).map(([key, label]) => ({ key, label }));
  readonly dietaryOptions = Object.entries(DIETARY_PREF_LABELS).map(([key, label]) => ({ key, label }));
  readonly cookingOptions = Object.entries(COOKING_TIME_LABELS).map(([key, label]) => ({ key, label }));

  readonly existing = computed(() => this.store.intakeFor(this.clientId()));
  readonly draft = signal<ClientIntakeForm>(createEmptyIntake('', 'member'));
  readonly customDisliked = signal('');
  readonly previewAnalysis = computed(() => analyzeIntake(this.draft()));

  constructor() {
    effect(() => {
      const id = this.clientId();
      const role = this.mode();
      const current = this.store.intakeFor(id);
      untracked(() => {
        this.draft.set(current ? { ...current } : createEmptyIntake(id, role));
        this.customDisliked.set('');
      });
    });
  }

  patch(partial: Partial<ClientIntakeForm>): void {
    this.draft.update((cur) => ({ ...cur, ...partial }));
  }

  setStressLevel(val: number): void {
    const clamped = Math.max(1, Math.min(5, Math.round(val || 3))) as 1 | 2 | 3 | 4 | 5;
    this.patch({ stressLevel: clamped });
  }

  toggleDisliked(food: string): void {
    this.draft.update((cur) => ({
      ...cur,
      dislikedFoods: cur.dislikedFoods.includes(food)
        ? cur.dislikedFoods.filter((f) => f !== food)
        : [...cur.dislikedFoods, food],
    }));
  }

  addCustomDisliked(): void {
    const val = this.customDisliked().trim();
    if (!val) return;
    if (!this.draft().dislikedFoods.includes(val)) {
      this.patch({ dislikedFoods: [...this.draft().dislikedFoods, val] });
    }
    this.customDisliked.set('');
  }

  save(event: Event): void {
    event.preventDefault();
    const record = this.store.saveIntake({
      ...this.draft(),
      clientId: this.clientId(),
      completedBy: this.mode(),
    });
    this.notify.success(
      'Dijital ön anamnez kaydedildi',
      this.mode() === 'member'
        ? 'Bilgileriniz diyetisyeninizin klinik paneline iletildi.'
        : 'Danışan yaşam tarzı ve klinik öykü özeti güncellendi.',
    );
    this.saved.emit(record);
  }
}
