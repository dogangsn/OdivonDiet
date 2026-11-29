import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormField, email, form, max, min, required, submit } from '@angular/forms/signals';
import { SubscriptionStore } from '../../core/billing/subscription-store';
import { CrmStore } from '../../core/crm/crm-store';
import { DietStore } from '../../core/data/diet-store';
import { PortalStore } from '../../core/data/portal-store';
import {
  FinanceStore,
  PaymentMethod,
  SERVICE_PACKAGE_PRESETS,
} from '../../core/finance/finance-store';
import { Notify } from '../../core/notify/notify';
import { generatePortalPassword } from '../../domain/portal.models';
import {
  ageFrom,
  bmi,
  bmiBand,
  bmr,
  estimatedWeeksToGoal,
  harrisBenedictBmr,
  idealWeightRange,
  isoDate,
  suggestedKcal,
  tdee,
  waistHipRisk,
  waterNeedLiters,
} from '../../domain/diet-calc';
import {
  ACTIVITY_LABELS,
  ActivityLevel,
  PROGRAM_LABELS,
  ProgramType,
  Sex,
} from '../../domain/diet.models';
import { SlideOver } from '../../shared/ui/slide-over';
import { toneClass } from '../../shared/ui/tone';
import { QuickActions } from './quick-actions';

const COMMON_CONDITIONS = [
  'İnsülin direnci',
  'Tip 2 diyabet',
  'Hipotiroidi',
  'PCOS',
  'Hipertansiyon',
  'Dislipidemi',
  'Reflü / Gastrit',
  'Demir eksikliği',
] as const;

const COMMON_ALLERGIES = [
  'Laktoz',
  'Gluten',
  'İnek sütü',
  'Yumurta',
  'Yer fıstığı',
  'Kuruyemiş',
  'Balık',
  'Soya',
] as const;

interface ClientDraft {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  birthDate: string;
  sex: Sex;
  heightCm: number | null;
  startWeightKg: number | null;
  targetWeightKg: number | null;
  waistCm: number | null;
  hipCm: number | null;
  bodyFatPct: number | null;
  waterTargetL: number | null;
  activity: ActivityLevel;
  program: ProgramType;
  packageId: string;
  packageTitle: string;
  packagePriceTl: number | null;
  packageSessions: number | null;
  billingAction: 'online_link' | 'paid_now' | 'later';
  billingInstallments: 1 | 3 | 6;
  billingMethod: PaymentMethod;
  portalPassword: string;
  sendWelcomeCredentials: boolean;
  conditions: string;
  allergies: string;
  clinicalNotes: string;
  consent: boolean;
}

function emptyDraft(): ClientDraft {
  const firstPkg = SERVICE_PACKAGE_PRESETS[0];
  return {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    birthDate: isoDate(new Date()),
    sex: 'female',
    heightCm: null,
    startWeightKg: null,
    targetWeightKg: null,
    waistCm: null,
    hipCm: null,
    bodyFatPct: null,
    waterTargetL: null,
    activity: 'light',
    program: 'weight_loss',
    packageId: firstPkg.id,
    packageTitle: firstPkg.title,
    packagePriceTl: firstPkg.amountTl,
    packageSessions: firstPkg.sessions,
    billingAction: 'online_link',
    billingInstallments: firstPkg.defaultInstallments,
    billingMethod: 'card_pos',
    portalPassword: generatePortalPassword(),
    sendWelcomeCredentials: true,
    conditions: '',
    allergies: '',
    clinicalNotes: '',
    consent: false,
  };
}

@Component({
  selector: 'app-client-form',
  imports: [SlideOver, FormField, FormsModule, DecimalPipe],
  template: `
    <app-slide-over
      [open]="open()"
      [wide]="true"
      [dirty]="dirty()"
      icon="person_add"
      [eyebrow]="editing() ? 'Klinik danışan dosyası' : 'Yeni danışan kabul & anamnez'"
      [title]="editing() ? 'Danışan klinik profilini düzenle' : 'Detaylı danışan kaydı & metabolik analiz'"
      description="Demografik bilgiler, antropometrik çevre ölçümleri, Mifflin & Harris-Benedict bazal metabolizma hesabı ve klinik sağlık öyküsü."
      [submitLabel]="editing() ? 'Değişiklikleri kaydet' : 'Danışanı kaydet'"
      (closed)="qa.close()"
      (submitted)="save()"
    >
      <fieldset class="odv-card p-5">
        <legend class="sr-only">Kişisel bilgiler</legend>
        <h3 class="odv-section-title mb-4 text-sm">Kişisel ve iletişim bilgileri</h3>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block">
            <span class="odv-label">Ad <b class="text-rose-500">*</b></span>
            <input class="odv-input" [formField]="f.firstName" autocomplete="off" />
            @if (f.firstName().touched() && f.firstName().invalid()) {
              <span class="odv-error">Ad zorunludur.</span>
            }
          </label>
          <label class="block">
            <span class="odv-label">Soyad <b class="text-rose-500">*</b></span>
            <input class="odv-input" [formField]="f.lastName" autocomplete="off" />
            @if (f.lastName().touched() && f.lastName().invalid()) {
              <span class="odv-error">Soyad zorunludur.</span>
            }
          </label>
          <label class="block">
            <span class="odv-label">E-posta</span>
            <input class="odv-input" type="email" [formField]="f.email" autocomplete="off" />
            @if (f.email().touched() && f.email().invalid()) {
              <span class="odv-error">Geçerli bir e-posta girin.</span>
            }
          </label>
          <label class="block">
            <span class="odv-label">Telefon</span>
            <input class="odv-input" type="tel" [formField]="f.phone" autocomplete="off" />
          </label>
          <label class="block">
            <span class="odv-label">Doğum tarihi <b class="text-rose-500">*</b></span>
            <input class="odv-input" type="date" [formField]="f.birthDate" />
            @if (f.birthDate().touched() && f.birthDate().invalid()) {
              <span class="odv-error">Doğum tarihi zorunludur.</span>
            }
          </label>
          <div>
            <span class="odv-label" id="sex-label">Biyolojik cinsiyet (BMR katsayısı için)</span>
            <div class="odv-segment w-full" role="group" aria-labelledby="sex-label">
              <button
                type="button"
                class="odv-segment-item flex-1 justify-center"
                [attr.aria-pressed]="model().sex === 'female'"
                (click)="setSex('female')"
              >
                Kadın
              </button>
              <button
                type="button"
                class="odv-segment-item flex-1 justify-center"
                [attr.aria-pressed]="model().sex === 'male'"
                (click)="setSex('male')"
              >
                Erkek
              </button>
            </div>
          </div>
        </div>
      </fieldset>

      <fieldset class="odv-card p-5">
        <legend class="sr-only">Program, antropometri ve metabolik analiz</legend>
        <h3 class="odv-section-title mb-4 text-sm">
          Antropometrik ölçümler ve enerji metabolizması
        </h3>
        <div class="grid gap-4 sm:grid-cols-3">
          <label class="block">
            <span class="odv-label">Boy (cm) <b class="text-rose-500">*</b></span>
            <input class="odv-input tabular" type="number" [formField]="f.heightCm" />
            @if (f.heightCm().touched() && f.heightCm().invalid()) {
              <span class="odv-error">120–230 cm arası.</span>
            }
          </label>
          <label class="block">
            <span class="odv-label">Başlangıç kilosu (kg) <b class="text-rose-500">*</b></span>
            <input
              class="odv-input tabular"
              type="number"
              step="0.1"
              [formField]="f.startWeightKg"
            />
            @if (f.startWeightKg().touched() && f.startWeightKg().invalid()) {
              <span class="odv-error">30–300 kg arası.</span>
            }
          </label>
          <label class="block">
            <span class="odv-label">Hedef kilo (kg) <b class="text-rose-500">*</b></span>
            <input
              class="odv-input tabular"
              type="number"
              step="0.1"
              [formField]="f.targetWeightKg"
            />
            @if (f.targetWeightKg().touched() && f.targetWeightKg().invalid()) {
              <span class="odv-error">30–300 kg arası.</span>
            }
          </label>

          <label class="block">
            <span class="odv-label">Bel çevresi (cm)</span>
            <input
              class="odv-input tabular"
              type="number"
              step="0.5"
              placeholder="Örn. 84"
              [ngModel]="model().waistCm"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ waistCm: $event ? +$event : null })"
            />
          </label>

          <label class="block">
            <span class="odv-label">Kalça çevresi (cm)</span>
            <input
              class="odv-input tabular"
              type="number"
              step="0.5"
              placeholder="Örn. 102"
              [ngModel]="model().hipCm"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ hipCm: $event ? +$event : null })"
            />
          </label>

          <label class="block">
            <span class="odv-label">Vücut yağ oranı (%)</span>
            <input
              class="odv-input tabular"
              type="number"
              step="0.1"
              placeholder="Örn. 28.5"
              [ngModel]="model().bodyFatPct"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ bodyFatPct: $event ? +$event : null })"
            />
          </label>

          <label class="block sm:col-span-1">
            <span class="odv-label">Fiziksel aktivite düzeyi (PAL)</span>
            <select class="odv-input" [formField]="f.activity">
              @for (option of activityOptions; track option[0]) {
                <option [value]="option[0]">{{ option[1] }}</option>
              }
            </select>
          </label>
          <label class="block sm:col-span-2">
            <span class="odv-label">Klinik beslenme programı</span>
            <select class="odv-input" [formField]="f.program">
              @for (option of programOptions; track option[0]) {
                <option [value]="option[0]">{{ option[1] }}</option>
              }
            </select>
          </label>
        </div>

        @if (preview(); as p) {
          <div
            class="mt-5 space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4 dark:border-violet-900/50 dark:bg-slate-800/60"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <strong class="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                Otomatik Klinik Metabolik & Antropometrik Analiz Raporu
              </strong>
              <span class="odv-badge" [class]="p.bandClass">BKİ {{ p.bmi }} · {{ p.band }}</span>
            </div>

            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <span class="odv-eyebrow">Bazal (Mifflin-St Jeor)</span>
                <strong class="tabular mt-1 block text-base">
                  {{ p.bmr }} <small class="text-xs text-slate-400">kcal</small>
                </strong>
                <span class="text-[11px] text-slate-500">Harris-Benedict: {{ p.hbBmr }} kcal</span>
              </div>

              <div class="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <span class="odv-eyebrow">Günlük İhtiyaç (TDEE)</span>
                <strong class="tabular mt-1 block text-base">
                  {{ p.tdee }} <small class="text-xs text-slate-400">kcal</small>
                </strong>
                <span class="text-[11px] text-violet-600 dark:text-violet-300">
                  Önerilen diyet: {{ p.suggested }} kcal
                </span>
              </div>

              <div class="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <span class="odv-eyebrow">İdeal Kilo Aralığı</span>
                <strong class="tabular mt-1 block text-base">
                  {{ p.idealMin }} – {{ p.idealMax }} <small class="text-xs text-slate-400">kg</small>
                </strong>
                <span class="text-[11px] text-slate-500">
                  Tahmini süre: ~{{ p.weeksToGoal }} hafta
                </span>
              </div>

              <div class="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <span class="odv-eyebrow">Su İhtiyacı & WHR</span>
                <strong class="tabular mt-1 block text-base">
                  {{ p.waterL }} <small class="text-xs text-slate-400">L / gün</small>
                </strong>
                @if (p.whr) {
                  <span class="text-[11px] text-slate-500">
                    Bel/Kalça: {{ p.whr.ratio }} ({{ p.whr.label }})
                  </span>
                } @else {
                  <span class="text-[11px] text-slate-400">35 ml/kg hidrasyon</span>
                }
              </div>
            </div>
          </div>
        }
      </fieldset>

      <fieldset class="odv-card border-violet-200/80 p-5 dark:border-violet-900/50" data-testid="client-form-package-fieldset">
        <legend class="sr-only">Hizmet paketi ve ücretlendirme</legend>
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="odv-eyebrow text-violet-600 dark:text-violet-300">Klinik Paket & Tahsilat</span>
            <h3 class="odv-section-title text-sm">
              Dahil Olduğu Hizmet Paketi, Seans Hakkı & Ücretlendirme
            </h3>
          </div>
          <button
            type="button"
            class="odv-btn-soft !min-h-8 !px-3 text-xs font-bold"
            (click)="inlineNewPkgOpen.set(!inlineNewPkgOpen())"
          >
            <span class="material-symbols-rounded !text-base">add_box</span>
            {{ inlineNewPkgOpen() ? 'Vazgeç' : '+ Yeni Klinik Paketi Tanımla' }}
          </button>
        </div>

        @if (inlineNewPkgOpen()) {
          <div class="mb-4 space-y-3 rounded-xl border border-violet-300 bg-violet-50/50 p-3.5 dark:border-violet-800 dark:bg-violet-950/30">
            <span class="block text-xs font-extrabold text-violet-800 dark:text-violet-200">
              İşletme / Klinik İçin Yeni Hizmet Paketi Şablonu Kaydet
            </span>
            <div class="grid gap-2.5 sm:grid-cols-3">
              <label class="block sm:col-span-1">
                <span class="odv-label">Yeni Paket Adı</span>
                <input
                  type="text"
                  class="odv-input text-xs"
                  [ngModel]="newPkgTitle()"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="newPkgTitle.set($event)"
                  placeholder="Örn. 6 Haftalık Online Diyet"
                />
              </label>
              <label class="block">
                <span class="odv-label">Paket Ücreti (₺)</span>
                <input
                  type="number"
                  min="50"
                  step="50"
                  class="odv-input tabular text-xs font-bold"
                  [ngModel]="newPkgPriceTl()"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="newPkgPriceTl.set(+$event || 0)"
                />
              </label>
              <label class="block">
                <span class="odv-label">Seans Sayısı</span>
                <input
                  type="number"
                  min="1"
                  max="52"
                  class="odv-input tabular text-xs"
                  [ngModel]="newPkgSessions()"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="newPkgSessions.set(+$event || 1)"
                />
              </label>
            </div>
            <div class="flex justify-end">
              <button
                type="button"
                class="odv-btn-primary !min-h-8 !px-3 text-xs"
                (click)="createInlineClinicPackage()"
              >
                <span class="material-symbols-rounded !text-sm">save</span>
                Paketi Kliniğe Kaydet ve Bu Danışana Seç
              </button>
            </div>
          </div>
        }

        <div class="grid gap-4 sm:grid-cols-3">
          <label class="block sm:col-span-3">
            <span class="odv-label">Klinik Hizmet Paketi Seçin</span>
            <select
              class="odv-input"
              data-testid="client-package-select"
              [ngModel]="model().packageId"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="onSelectClinicPackage($event)"
            >
              @for (pkg of finance.packages(); track pkg.id) {
                <option [value]="pkg.id">
                  {{ pkg.title }} — {{ pkg.sessions }} Seans · {{ pkg.amountTl | number: '1.0-0' }} ₺
                </option>
              }
              <option value="custom">Özel Paket / Danışana Özel Fiyatlandırma</option>
            </select>
          </label>

          <label class="block sm:col-span-1">
            <span class="odv-label">Paket / Hizmet Adı</span>
            <input
              type="text"
              class="odv-input text-xs"
              [ngModel]="model().packageTitle"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ packageTitle: $event })"
              placeholder="Örn. 4 Haftalık Online Diyet"
            />
          </label>

          <label class="block">
            <span class="odv-label">Danışan Paket Ücreti (₺)</span>
            <input
              type="number"
              min="0"
              step="50"
              class="odv-input tabular font-bold"
              data-testid="client-package-price-input"
              [ngModel]="model().packagePriceTl"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ packagePriceTl: $event ? +$event : null })"
            />
          </label>

          <label class="block">
            <span class="odv-label">Pakete Dahil Seans Hakkı</span>
            <input
              type="number"
              min="1"
              max="52"
              class="odv-input tabular"
              data-testid="client-package-sessions-input"
              [ngModel]="model().packageSessions"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ packageSessions: $event ? +$event : null })"
            />
          </label>
        </div>

        <!-- Tahsilat / Ödeme Linki Seçeneği -->
        <div class="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
          <span class="odv-label mb-2 block">Ücretlendirme & Tahsilat İşlemi</span>
          <div class="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              class="flex flex-col items-start rounded-xl border p-2.5 text-start text-xs transition"
              data-testid="billing-action-online-link"
              [class.border-violet-600]="model().billingAction === 'online_link'"
              [class.bg-violet-50]="model().billingAction === 'online_link'"
              [class.dark:bg-violet-950/40]="model().billingAction === 'online_link'"
              (click)="patchModel({ billingAction: 'online_link' })"
            >
              <strong class="flex items-center gap-1 font-extrabold text-slate-900 dark:text-white">
                <span class="material-symbols-rounded !text-base text-violet-600">add_link</span>
                Online Ödeme Linki Üret
              </strong>
              <span class="mt-0.5 text-[11px] text-slate-500">
                Kaydedince PayTR ödeme linki üretir ve portala gönderir
              </span>
            </button>

            <button
              type="button"
              class="flex flex-col items-start rounded-xl border p-2.5 text-start text-xs transition"
              data-testid="billing-action-paid-now"
              [class.border-emerald-600]="model().billingAction === 'paid_now'"
              [class.bg-emerald-50]="model().billingAction === 'paid_now'"
              [class.dark:bg-emerald-950/40]="model().billingAction === 'paid_now'"
              (click)="patchModel({ billingAction: 'paid_now' })"
            >
              <strong class="flex items-center gap-1 font-extrabold text-slate-900 dark:text-white">
                <span class="material-symbols-rounded !text-base text-emerald-600">payments</span>
                Peşin / POS Tahsil Edildi
              </strong>
              <span class="mt-0.5 text-[11px] text-slate-500">
                Ücreti tahsil edildi olarak kasaya ve e-SMM'e işler
              </span>
            </button>

            <button
              type="button"
              class="flex flex-col items-start rounded-xl border p-2.5 text-start text-xs transition"
              data-testid="billing-action-later"
              [class.border-slate-500]="model().billingAction === 'later'"
              [class.bg-white]="model().billingAction === 'later'"
              [class.dark:bg-slate-800]="model().billingAction === 'later'"
              (click)="patchModel({ billingAction: 'later' })"
            >
              <strong class="flex items-center gap-1 font-extrabold text-slate-900 dark:text-white">
                <span class="material-symbols-rounded !text-base text-slate-500">schedule</span>
                Sadece Paketi Tanımla
              </strong>
              <span class="mt-0.5 text-[11px] text-slate-500">
                Paketi danışana atar, ödeme kaydını daha sonra açar
              </span>
            </button>
          </div>

          @if (model().billingAction === 'online_link') {
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-xs dark:border-slate-800">
              <span class="text-slate-600 dark:text-slate-300">
                Danışan için <strong class="tabular">{{ model().packagePriceTl ?? 0 | number: '1.0-0' }} ₺</strong> tutarında online ödeme linki üretilecek.
              </span>
              <label class="flex items-center gap-2">
                <span class="font-semibold text-slate-500">Taksit İzni:</span>
                <select
                  class="odv-input !w-auto !py-1 text-xs"
                  [ngModel]="model().billingInstallments"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="patchModel({ billingInstallments: +$event === 3 ? 3 : +$event === 6 ? 6 : 1 })"
                >
                  <option [value]="1">Tek Çekim</option>
                  <option [value]="3">3 Taksit</option>
                  <option [value]="6">6 Taksit</option>
                </select>
              </label>
            </div>
          }

          @if (model().billingAction === 'paid_now') {
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-xs dark:border-slate-800">
              <span class="text-emerald-700 dark:text-emerald-300">
                <strong class="tabular">{{ model().packagePriceTl ?? 0 | number: '1.0-0' }} ₺</strong> tahsilat makbuzu ve e-SMM kaydı oluşturulacak.
              </span>
              <label class="flex items-center gap-2">
                <span class="font-semibold text-slate-500">Tahsilat Yöntemi:</span>
                <select
                  class="odv-input !w-auto !py-1 text-xs"
                  [ngModel]="model().billingMethod"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="patchModel({ billingMethod: $event })"
                >
                  <option value="card_pos">Klinik POS / Kredi Kartı</option>
                  <option value="bank_transfer">Havale / EFT (FAST)</option>
                  <option value="cash">Nakit</option>
                </select>
              </label>
            </div>
          }
        </div>

        <!-- Mobil Portal Giriş Bilgileri (Kullanıcı Adı, Parola & QR İndirme Linki) -->
        <div class="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="block text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                Danışan Portalı Giriş Bilgileri & Mobil QR İndirme Paketi
              </span>
              <span class="text-[11px] text-slate-500">
                Kullanıcı adı olarak danışanın e-posta adresi ({{ model().email || 'ornek@mail.com' }}) kullanılır.
              </span>
            </div>
            <div class="flex items-center gap-2">
              <label class="flex items-center gap-1.5 text-xs">
                <span class="font-semibold text-slate-600 dark:text-slate-300">Giriş Parolası:</span>
                <input
                  type="text"
                  class="odv-input !w-32 !py-1 font-mono text-xs font-bold"
                  data-testid="client-form-portal-password"
                  [ngModel]="model().portalPassword"
                  [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="patchModel({ portalPassword: $event })"
                />
              </label>
              <button
                type="button"
                class="odv-btn-soft !min-h-7 !px-2 text-[11px]"
                title="Yeni parola üret"
                (click)="refreshDraftPassword()"
              >
                <span class="material-symbols-rounded !text-sm">autorenew</span>
              </button>
            </div>
          </div>

          <label class="mt-2.5 flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              class="size-4 accent-emerald-600"
              [ngModel]="model().sendWelcomeCredentials"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchModel({ sendWelcomeCredentials: $event })"
            />
            <span class="font-medium text-slate-700 dark:text-slate-200">
              Kayıt tamamlanınca <b>Mobil Uygulama QR Kodu</b>, <b>Kullanıcı Adı</b> ve <b>Parola</b> bilgisini CRM Hoş Geldin şablonuyla otomatik hazırla ve gönder
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset class="odv-card p-5">
        <legend class="sr-only">Sağlık öyküsü</legend>
        <h3 class="odv-section-title mb-4 text-sm">Klinik sağlık öyküsü, tanılar ve alerjenler</h3>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="block">
              <span class="odv-label">Hastalıklar / klinik tanılar</span>
              <input
                class="odv-input"
                [formField]="f.conditions"
                placeholder="Örn. Tip 2 diyabet, hipotiroidi"
              />
            </label>
            <div class="mt-2 flex flex-wrap gap-1">
              @for (cond of commonConditions; track cond) {
                <button
                  type="button"
                  (click)="toggleConditionChip(cond)"
                  class="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-violet-400 hover:text-violet-700 dark:border-slate-700 dark:text-slate-300"
                >
                  + {{ cond }}
                </button>
              }
            </div>
          </div>

          <div>
            <label class="block">
              <span class="odv-label">Besin alerjileri ve intoleranslar</span>
              <input
                class="odv-input"
                [formField]="f.allergies"
                placeholder="Örn. laktoz, gluten"
              />
            </label>
            <div class="mt-2 flex flex-wrap gap-1">
              @for (alg of commonAllergies; track alg) {
                <button
                  type="button"
                  (click)="toggleAllergyChip(alg)"
                  class="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-rose-400 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300"
                >
                  + {{ alg }}
                </button>
              }
            </div>
          </div>
        </div>

        <label class="mt-4 block">
          <span class="odv-label">Klinik anamnez, ilaç kullanımı ve beslenme öyküsü notları</span>
          <textarea
            class="odv-input min-h-20 resize-y"
            [ngModel]="model().clinicalNotes"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="patchModel({ clinicalNotes: $event })"
            placeholder="Kullandığı ilaçlar (Metformin, Levotiroksin vb.), uyku düzeni, su tüketimi, sevmediği besinler…"
          ></textarea>
        </label>

        <label
          class="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
        >
          <input type="checkbox" class="mt-0.5 size-4 accent-violet-600" [formField]="f.consent" />
          <span>
            <strong class="block text-sm">KVKK açık rızası alındı</strong>
            <span class="text-xs text-slate-500"
              >Sağlık verileri özel nitelikli kişisel veridir; işlemek için danışanın açık rızası
              gerekir.</span
            >
          </span>
        </label>
      </fieldset>
    </app-slide-over>
  `,
})
export class ClientForm {
  readonly qa = inject(QuickActions);
  readonly finance = inject(FinanceStore);
  private readonly crm = inject(CrmStore);
  private readonly store = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly notify = inject(Notify);
  private readonly subs = inject(SubscriptionStore);
  readonly open = computed(() => {
    const kind = this.qa.state()?.kind;
    return kind === 'client-new' || kind === 'client-edit';
  });
  readonly editing = computed(() => this.qa.state()?.kind === 'client-edit');
  readonly activityOptions = Object.entries(ACTIVITY_LABELS);
  readonly programOptions = Object.entries(PROGRAM_LABELS);
  readonly commonConditions = COMMON_CONDITIONS;
  readonly commonAllergies = COMMON_ALLERGIES;

  readonly inlineNewPkgOpen = signal(false);
  readonly newPkgTitle = signal('');
  readonly newPkgPriceTl = signal(4500);
  readonly newPkgSessions = signal(4);

  readonly model = signal<ClientDraft>(emptyDraft());
  private readonly initial = signal<ClientDraft>(emptyDraft());
  readonly f = form(this.model, (p) => {
    required(p.firstName);
    required(p.lastName);
    email(p.email);
    required(p.birthDate);
    required(p.heightCm);
    min(p.heightCm, 120);
    max(p.heightCm, 230);
    required(p.startWeightKg);
    min(p.startWeightKg, 30);
    max(p.startWeightKg, 300);
    required(p.targetWeightKg);
    min(p.targetWeightKg, 30);
    max(p.targetWeightKg, 300);
  });
  readonly dirty = computed(() => JSON.stringify(this.model()) !== JSON.stringify(this.initial()));
  readonly preview = computed(() => {
    const v = this.model();
    if (!v.heightCm || !v.startWeightKg || !v.birthDate) return null;
    const age = ageFrom(v.birthDate);
    const bmiValue = bmi(v.startWeightKg, v.heightCm);
    const band = bmiBand(bmiValue);
    const bmrValue = bmr(v.sex, v.startWeightKg, v.heightCm, age);
    const hbBmr = harrisBenedictBmr(v.sex, v.startWeightKg, v.heightCm, age);
    const tdeeValue = tdee(bmrValue, v.activity);
    const ideal = idealWeightRange(v.heightCm);
    const waterL = waterNeedLiters(v.startWeightKg, v.activity);
    const whr =
      v.waistCm && v.hipCm ? waistHipRisk(v.sex, v.waistCm, v.hipCm) : null;
    const weeksToGoal = estimatedWeeksToGoal(
      v.startWeightKg,
      v.targetWeightKg ?? v.startWeightKg,
    );
    return {
      bmi: bmiValue,
      band: band.label,
      bandClass: toneClass(band.tone),
      bmr: bmrValue,
      hbBmr,
      tdee: tdeeValue,
      suggested: suggestedKcal(tdeeValue, v.program),
      idealMin: ideal.minKg,
      idealMax: ideal.maxKg,
      waterL,
      whr,
      weeksToGoal,
    };
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const state = this.qa.state();
      untracked(() => this.load(state?.kind === 'client-edit' ? state.clientId : undefined));
    });
  }

  setSex(sex: Sex): void {
    this.model.update((v) => ({ ...v, sex }));
  }

  patchModel(patch: Partial<ClientDraft>): void {
    this.model.update((v) => ({ ...v, ...patch }));
  }

  refreshDraftPassword(): void {
    this.patchModel({ portalPassword: generatePortalPassword() });
  }

  onSelectClinicPackage(pkgId: string): void {
    if (pkgId === 'custom') {
      this.patchModel({ packageId: 'custom' });
      return;
    }
    const pkg = this.finance.packageById(pkgId);
    if (!pkg) return;
    this.patchModel({
      packageId: pkg.id,
      packageTitle: pkg.title,
      packagePriceTl: pkg.amountTl,
      packageSessions: pkg.sessions,
      billingInstallments: pkg.defaultInstallments,
    });
  }

  createInlineClinicPackage(): void {
    const title = this.newPkgTitle().trim();
    if (!title || this.newPkgPriceTl() < 50) {
      this.notify.warning('Eksik paket bilgisi', 'Lütfen paket adı ve en az 50 ₺ ücret girin.');
      return;
    }
    const created = this.finance.savePackage({
      title,
      amountTl: this.newPkgPriceTl(),
      sessions: this.newPkgSessions(),
      defaultInstallments: 1,
    });
    this.onSelectClinicPackage(created.id);
    this.newPkgTitle.set('');
    this.inlineNewPkgOpen.set(false);
    this.notify.success('Yeni klinik paketi tanımlandı ve seçildi', created.title);
  }

  toggleConditionChip(item: string): void {
    const list = splitList(this.model().conditions);
    const exists = list.some((x) => x.toLocaleLowerCase('tr') === item.toLocaleLowerCase('tr'));
    const next = exists
      ? list.filter((x) => x.toLocaleLowerCase('tr') !== item.toLocaleLowerCase('tr'))
      : [...list, item];
    this.patchModel({ conditions: next.join(', ') });
  }

  toggleAllergyChip(item: string): void {
    const list = splitList(this.model().allergies);
    const exists = list.some((x) => x.toLocaleLowerCase('tr') === item.toLocaleLowerCase('tr'));
    const next = exists
      ? list.filter((x) => x.toLocaleLowerCase('tr') !== item.toLocaleLowerCase('tr'))
      : [...list, item];
    this.patchModel({ allergies: next.join(', ') });
  }

  save(): void {
    void submit(this.f, async () => {
      const v = this.model();
      const state = this.qa.state();
      const existing =
        state?.kind === 'client-edit'
          ? this.store.clients().find((c) => c.id === state.clientId)
          : undefined;
      if (!existing && !this.subs.canAddClient(this.store.activeClients().length)) {
        const plan = this.subs.state()?.plan;
        this.notify.warning(
          'Danışan limitine ulaştınız',
          `${plan?.name ?? 'Mevcut'} paketi ${plan?.clientLimit ?? ''} aktif danışana kadar. Abonelik sayfasından paketinizi yükseltin.`,
        );
        return;
      }
      const saved = this.store.saveClient({
        id: existing?.id,
        firstName: v.firstName.trim(),
        lastName: v.lastName.trim(),
        email: v.email.trim(),
        phone: v.phone.trim(),
        birthDate: v.birthDate,
        sex: v.sex,
        heightCm: v.heightCm!,
        startWeightKg: v.startWeightKg!,
        targetWeightKg: v.targetWeightKg!,
        waistCm: v.waistCm ?? undefined,
        hipCm: v.hipCm ?? undefined,
        bodyFatPct: v.bodyFatPct ?? undefined,
        waterTargetL: v.waterTargetL ?? waterNeedLiters(v.startWeightKg!, v.activity),
        clinicalNotes: v.clinicalNotes.trim() || undefined,
        packageId: v.packageId || undefined,
        packageTitle: v.packageTitle.trim() || undefined,
        packagePriceTl: v.packagePriceTl ?? undefined,
        packageSessions: v.packageSessions ?? 4,
        activity: v.activity,
        program: v.program,
        conditions: splitList(v.conditions),
        allergies: splitList(v.allergies),
        consentAt: v.consent ? (existing?.consentAt ?? isoDate(new Date())) : null,
        status: existing?.status ?? 'active',
      });

      const fullName = `${saved.firstName} ${saved.lastName}`.trim();
      const pkgTitle = v.packageTitle.trim() || PROGRAM_LABELS[v.program];
      const pkgPrice = v.packagePriceTl ?? 0;

      if (v.sendWelcomeCredentials) {
        this.crm.provisionAndSendWelcomeOnRegister(saved, v.portalPassword);
      } else {
        this.portal.invite(saved.id, v.portalPassword);
      }

      if (pkgPrice >= 50 && v.billingAction === 'online_link') {
        const payLink = this.finance.createPaymentLink({
          clientId: saved.id,
          clientName: fullName,
          clientEmail: saved.email,
          clientPhone: saved.phone,
          title: pkgTitle,
          amountTl: pkgPrice,
          installments: v.billingInstallments,
        });
        const url = this.finance.paymentUrlFor(payLink.token);
        this.portal.sendMessage(
          saved.id,
          'dietitian',
          'Uzm. Diyetisyen',
          `Merhaba ${fullName}, "${pkgTitle}" (${pkgPrice} ₺) paketiniz tanımlandı. Güvenli online ödeme bağlantınız: ${url}`,
        );
        this.notify.success(
          existing ? 'Danışan ve ödeme linki güncellendi' : 'Danışan eklendi & ödeme linki üretildi',
          `${fullName} · ${payLink.token} (${pkgPrice} ₺)`,
        );
      } else if (pkgPrice >= 50 && v.billingAction === 'paid_now') {
        const rec = this.finance.recordManualPayment({
          clientId: saved.id,
          clientName: fullName,
          clientEmail: saved.email,
          clientPhone: saved.phone,
          title: pkgTitle,
          amountTl: pkgPrice,
          method: v.billingMethod,
        });
        this.notify.success(
          existing ? 'Danışan ve tahsilat kaydedildi' : 'Danışan eklendi & tahsilat işlendi',
          `${fullName} · ${rec.gibDocNo ?? rec.receiptNo} (${pkgPrice} ₺)`,
        );
      } else {
        this.notify.success(
          existing ? 'Değişiklikler kaydedildi' : 'Danışan eklendi',
          `${fullName} (${pkgTitle})`,
        );
      }
      this.qa.open('client-detail', saved.id);
    });
  }

  private load(clientId?: string): void {
    const client = clientId ? this.store.clients().find((c) => c.id === clientId) : undefined;
    const defaultPkg = this.finance.packages()[0] ?? SERVICE_PACKAGE_PRESETS[0];
    const draft: ClientDraft = client
      ? {
          firstName: client.firstName,
          lastName: client.lastName,
          email: client.email,
          phone: client.phone,
          birthDate: client.birthDate || isoDate(new Date()),
          sex: client.sex,
          heightCm: client.heightCm,
          startWeightKg: client.startWeightKg,
          targetWeightKg: client.targetWeightKg,
          waistCm: client.waistCm ?? null,
          hipCm: client.hipCm ?? null,
          bodyFatPct: client.bodyFatPct ?? null,
          waterTargetL: client.waterTargetL ?? null,
          activity: client.activity,
          program: client.program,
          packageId: client.packageId ?? defaultPkg.id,
          packageTitle: client.packageTitle ?? defaultPkg.title,
          packagePriceTl: client.packagePriceTl ?? defaultPkg.amountTl,
          packageSessions: client.packageSessions ?? defaultPkg.sessions,
          billingAction: 'later',
          billingInstallments: defaultPkg.defaultInstallments,
          billingMethod: 'card_pos',
          portalPassword: this.portal.accessFor(client.id).portalPassword ?? generatePortalPassword(),
          sendWelcomeCredentials: false,
          conditions: client.conditions.join(', '),
          allergies: client.allergies.join(', '),
          clinicalNotes: client.clinicalNotes ?? '',
          consent: Boolean(client.consentAt),
        }
      : {
          ...emptyDraft(),
          packageId: defaultPkg.id,
          packageTitle: defaultPkg.title,
          packagePriceTl: defaultPkg.amountTl,
          packageSessions: defaultPkg.sessions,
          billingInstallments: defaultPkg.defaultInstallments,
        };
    this.model.set(draft);
    this.initial.set(draft);
    this.f().reset();
  }
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}
