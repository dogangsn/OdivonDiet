import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Notify } from '../../core/notify/notify';
import {
  ActivityLevel,
  AiNutripilotService,
  DietGoal,
  Gender,
} from '../../core/services/ai-nutripilot.service';

@Component({
  selector: 'app-public-checkup-page',
  imports: [DecimalPipe, RouterLink],
  template: `
    <div class="min-h-screen bg-gradient-to-b from-violet-50/70 via-white to-emerald-50/40 px-4 py-8 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100">
      <div class="mx-auto max-w-4xl space-y-6">
        <!-- Üst Klinik Başlığı -->
        <header class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-4 shadow-xs backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <div class="flex items-center gap-3">
            <span class="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md">
              <span class="material-symbols-rounded !text-xl" aria-hidden="true">vital_signs</span>
            </span>
            <div>
              <span class="odv-eyebrow text-violet-700 dark:text-violet-300">Ücretsiz Klinik Ön Değerlendirme</span>
              <h1 class="text-base font-extrabold">{{ clinicTitle() }} · 1 Dakikada Metabolik Yaş & İnsülin Direnci Risk Testi</h1>
            </div>
          </div>
          <a routerLink="/" class="odv-btn-ghost !py-1.5 !text-xs">
            Ana Sayfaya Dön
          </a>
        </header>

        @if (selectedPackage(); as pkg) {
          <div class="rounded-2xl border border-emerald-300 bg-emerald-50/80 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="odv-eyebrow text-emerald-800 dark:text-emerald-300">Seçilen Online Takip Paketi</span>
                <h2 class="text-sm font-extrabold text-emerald-950 dark:text-white">{{ pkg.title }} ({{ pkg.durationLabel }})</h2>
              </div>
              <span class="rounded-xl bg-emerald-600 px-3 py-1 text-sm font-extrabold text-white">
                {{ pkg.priceTl | number }} ₺ · {{ pkg.installmentLabel }}
              </span>
            </div>
          </div>
        }

        <div class="grid gap-6 lg:grid-cols-[1.05fr_.95fr]">
          <!-- Sol: 1 Dakikalık Metabolik Analiz Formu -->
          <form class="odv-card space-y-4 p-6" (submit)="submitLead($event)" novalidate>
            <div>
              <span class="odv-eyebrow">Adım 1 · Vücut & Semptom Analizi</span>
              <h2 class="text-lg font-extrabold">Metabolik Profilinizi Hesaplayın</h2>
              <p class="text-xs text-slate-500">
                Bilgilerinizi girin; sağ tarafta tahminî metabolik yaşınızı, kalori ihtiyacınızı ve insülin direnci riskinizi anında görün.
              </p>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                class="rounded-xl border py-2.5 text-xs font-extrabold transition"
                [class.border-violet-600]="gender() === 'female'"
                [class.bg-violet-600]="gender() === 'female'"
                [class.text-white]="gender() === 'female'"
                [class.border-slate-200]="gender() !== 'female'"
                (click)="gender.set('female')"
              >
                Kadın
              </button>
              <button
                type="button"
                class="rounded-xl border py-2.5 text-xs font-extrabold transition"
                [class.border-violet-600]="gender() === 'male'"
                [class.bg-violet-600]="gender() === 'male'"
                [class.text-white]="gender() === 'male'"
                [class.border-slate-200]="gender() !== 'male'"
                (click)="gender.set('male')"
              >
                Erkek
              </button>
            </div>

            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label class="block">
                <span class="odv-label">Yaş</span>
                <input
                  type="number"
                  min="14"
                  max="95"
                  class="odv-input tabular"
                  [value]="age()"
                  (input)="age.set(+$any($event.target).value || 30)"
                />
              </label>
              <label class="block">
                <span class="odv-label">Boy (cm)</span>
                <input
                  type="number"
                  min="120"
                  max="225"
                  class="odv-input tabular"
                  [value]="heightCm()"
                  (input)="heightCm.set(+$any($event.target).value || 165)"
                />
              </label>
              <label class="block">
                <span class="odv-label">Mevcut (kg)</span>
                <input
                  type="number"
                  min="35"
                  max="250"
                  class="odv-input tabular"
                  [value]="weightKg()"
                  (input)="weightKg.set(+$any($event.target).value || 75)"
                />
              </label>
              <label class="block">
                <span class="odv-label">Hedef (kg)</span>
                <input
                  type="number"
                  min="35"
                  max="200"
                  class="odv-input tabular"
                  [value]="targetWeightKg()"
                  (input)="targetWeightKg.set(+$any($event.target).value || 62)"
                />
              </label>
            </div>

            <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-semibold dark:border-slate-800 dark:bg-slate-800/50">
              <input
                type="checkbox"
                class="size-4 accent-violet-600"
                [checked]="cravingsOrFatigue()"
                (change)="cravingsOrFatigue.set($any($event.target).checked)"
              />
              <span>Yemeklerden sonra uyku hali, tatlı krizi veya sabah ödemi yaşıyorum</span>
            </label>

            <div class="border-t border-slate-100 pt-4 space-y-3 dark:border-slate-800">
              <span class="odv-eyebrow text-emerald-700 dark:text-emerald-300">Adım 2 · Ücretsiz Uzman Ön Görüşmesi</span>
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="block">
                  <span class="odv-label">Adınız Soyadınız <b class="text-rose-500">*</b></span>
                  <input
                    class="odv-input"
                    required
                    placeholder="Örn. Zeynep Yılmaz"
                    [value]="fullName()"
                    (input)="fullName.set($any($event.target).value)"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">WhatsApp / Telefon <b class="text-rose-500">*</b></span>
                  <input
                    class="odv-input"
                    required
                    placeholder="+90 532 ..."
                    [value]="phone()"
                    (input)="phone.set($any($event.target).value)"
                  />
                </label>
              </div>
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="block">
                  <span class="odv-label">E-posta Adresiniz</span>
                  <input
                    type="email"
                    class="odv-input"
                    placeholder="ornek@eposta.com"
                    [value]="email()"
                    (input)="email.set($any($event.target).value)"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Öncelikli Hedefiniz</span>
                  <input
                    class="odv-input"
                    [value]="goalLabel()"
                    (input)="goalLabel.set($any($event.target).value)"
                  />
                </label>
              </div>
            </div>

            @if (submitted()) {
              <div class="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-center space-y-2 dark:border-emerald-800 dark:bg-emerald-950/40">
                <span class="material-symbols-rounded !text-3xl text-emerald-600" aria-hidden="true">check_circle</span>
                <h3 class="text-sm font-extrabold text-emerald-950 dark:text-white">
                  Metabolik Raporunuz Diyetisyeninize İletildi!
                </h3>
                <p class="text-xs text-emerald-800 dark:text-emerald-200">
                  Uzmanımız sonuçlarınızı inceleyerek WhatsApp üzerinden ücretsiz ön değerlendirme için sizinle iletişime geçecektir.
                </p>
              </div>
            } @else {
              <button type="submit" class="odv-btn-primary w-full justify-center !py-3">
                <span class="material-symbols-rounded !text-lg">send</span>
                Raporumu Diyetisyene Gönder & Ön Görüşme İste
              </button>
            }
          </form>

          <!-- Sağ: Canlı Metabolik Check-Up Sonuç Kartı -->
          <section class="odv-card space-y-5 p-6" aria-label="Canlı Metabolik Analiz Sonucu">
            <div class="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <span class="odv-eyebrow text-violet-700 dark:text-violet-300">Canlı AI Hesaplama</span>
                <h2 class="text-lg font-extrabold">Kişisel Metabolik Karneniz</h2>
              </div>
              <span
                class="rounded-full px-3 py-1 text-xs font-extrabold"
                [class.bg-rose-100]="insulinRisk() === 'Yüksek Risk'"
                [class.text-rose-800]="insulinRisk() === 'Yüksek Risk'"
                [class.bg-amber-100]="insulinRisk() === 'Orta Risk'"
                [class.text-amber-800]="insulinRisk() === 'Orta Risk'"
                [class.bg-emerald-100]="insulinRisk() === 'Düşük Risk'"
                [class.text-emerald-800]="insulinRisk() === 'Düşük Risk'"
              >
                İnsülin Direnci: {{ insulinRisk() }}
              </span>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center dark:border-slate-800 dark:bg-slate-800/50">
                <span class="text-xs text-slate-500">Tahminî Metabolik Yaş</span>
                <p class="mt-1 text-3xl font-extrabold tabular text-violet-700 dark:text-violet-300">
                  {{ estimatedMetabolicAge() }}
                </p>
                <span class="text-[11px] text-slate-500">Takvim yaşınız: {{ age() }}</span>
              </div>
              <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center dark:border-slate-800 dark:bg-slate-800/50">
                <span class="text-xs text-slate-500">Beden Kitle İndeksi (BKİ)</span>
                <p class="mt-1 text-3xl font-extrabold tabular text-slate-900 dark:text-white">
                  {{ metabolism().bmi | number: '1.1-1' }}
                </p>
                <span class="text-[11px] font-bold text-amber-600">{{ metabolism().bmiCategory }}</span>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div class="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <span class="text-slate-500">Bazal (BMR)</span>
                <p class="mt-0.5 text-sm font-extrabold tabular">{{ metabolism().bmr }} kcal</p>
              </div>
              <div class="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                <span class="text-emerald-800 dark:text-emerald-300">Hedef Kalori</span>
                <p class="mt-0.5 text-sm font-extrabold tabular text-emerald-900 dark:text-emerald-100">
                  {{ metabolism().targetCalories }} kcal
                </p>
              </div>
              <div class="rounded-xl border border-sky-200 bg-sky-50/50 p-3 dark:border-sky-800 dark:bg-sky-950/30">
                <span class="text-sky-800 dark:text-sky-300">Günlük Su</span>
                <p class="mt-0.5 text-sm font-extrabold tabular text-sky-900 dark:text-sky-100">
                  {{ metabolism().waterLiters }} Litre
                </p>
              </div>
            </div>

            <div class="rounded-2xl bg-violet-50/80 p-4 space-y-2 text-xs dark:bg-violet-950/30">
              <strong class="block text-violet-950 dark:text-violet-200">
                🎯 Hedefinize Ulaşmak İçin Tahminî Süre: {{ estimatedWeeks() }} Hafta
              </strong>
              <p class="text-slate-700 dark:text-slate-300">
                İdeal ağırlık aralığınız <strong>{{ metabolism().idealWeightRange.min }} – {{ metabolism().idealWeightRange.max }} kg</strong>.
                Kas kaybı yaşamadan haftalık ortalama 0.8 – 1.0 kg yağ kaybı protokolüyle hedeflediğiniz
                <strong>{{ targetWeightKg() }} kg</strong> ağırlığa sağlıklı şekilde ulaşabilirsiniz.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class PublicCheckupPage {
  /** Optional `:clinic` route parameter and `?pkg=` query parameter. */
  readonly clinic = input<string>();
  readonly pkg = input<string>();

  private readonly ai = inject(AiNutripilotService);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly notify = inject(Notify);

  readonly gender = signal<Gender>('female');
  readonly age = signal<number>(33);
  readonly heightCm = signal<number>(166);
  readonly weightKg = signal<number>(78);
  readonly targetWeightKg = signal<number>(63);
  readonly activity = signal<ActivityLevel>('light');
  readonly goal = signal<DietGoal>('lose_weight');
  readonly cravingsOrFatigue = signal<boolean>(true);

  readonly fullName = signal<string>('');
  readonly phone = signal<string>('');
  readonly email = signal<string>('');
  readonly goalLabel = signal<string>('İnsülin Direnci & Kalıcı Yağ Kaybı');
  readonly submitted = signal<boolean>(false);

  readonly clinicTitle = computed(() => {
    const slug = this.clinic();
    if (!slug) return 'OdivonDiet Uzman Kliniği';
    return slug
      .split('-')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  });

  readonly selectedPackage = computed(() => {
    const id = this.pkg();
    if (!id) return null;
    return this.ai.defaultServicePackages().find((p) => p.id === id) ?? null;
  });

  readonly metabolism = computed(() =>
    this.ai.calculateMetabolism({
      gender: this.gender(),
      age: this.age(),
      weightKg: this.weightKg(),
      heightCm: this.heightCm(),
      activity: this.activity(),
      goal: this.goal(),
      dietType: 'insulin_resistance',
    }),
  );

  readonly estimatedMetabolicAge = computed(() => {
    const bmi = this.metabolism().bmi;
    const penalty = (bmi >= 30 ? 8 : bmi >= 25 ? 4 : 0) + (this.cravingsOrFatigue() ? 3 : 0);
    return Math.max(18, this.age() + penalty);
  });

  readonly insulinRisk = computed<'Yüksek Risk' | 'Orta Risk' | 'Düşük Risk'>(() => {
    const bmi = this.metabolism().bmi;
    if (bmi >= 29 || (bmi >= 25 && this.cravingsOrFatigue())) return 'Yüksek Risk';
    if (bmi >= 24 || this.cravingsOrFatigue()) return 'Orta Risk';
    return 'Düşük Risk';
  });

  readonly estimatedWeeks = computed(() => {
    const diff = Math.abs(this.weightKg() - this.targetWeightKg());
    return Math.max(4, Math.round(diff / 0.85));
  });

  submitLead(event: Event): void {
    event.preventDefault();
    if (!this.fullName().trim() || !this.phone().trim()) {
      this.notify.warning('Ad Soyad ve Telefon Zorunludur', 'Lütfen iletişim bilgilerinizi girin.');
      return;
    }
    const payload = {
      clinicSlug: this.clinic() || '',
      fullName: this.fullName().trim(),
      phone: this.phone().trim(),
      email: this.email().trim(),
      age: this.age(),
      gender: this.gender(),
      heightCm: this.heightCm(),
      weightKg: this.weightKg(),
      targetWeightKg: this.targetWeightKg(),
      cravingsOrFatigue: this.cravingsOrFatigue(),
      goalLabel: this.goalLabel(),
    };
    this.ai.submitPublicLead(payload);
    this.http
      ?.post(`${environment.apiBaseUrl}/diet/public/checkup`, payload)
      .subscribe({ error: () => {} });
    this.submitted.set(true);
    this.notify.success(
      'Raporunuz İletildi',
      'Metabolik analiziniz diyetisyeninizin ekranına düştü.',
    );
  }
}
