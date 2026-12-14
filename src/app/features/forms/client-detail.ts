import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { SubscriptionStore } from '../../core/billing/subscription-store';
import { CrmStore, buildQrMatrix } from '../../core/crm/crm-store';
import { DietStore } from '../../core/data/diet-store';
import { PortalStore } from '../../core/data/portal-store';
import {
  ClientPaymentRecord,
  FinanceStore,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../core/finance/finance-store';
import { isoDate, packageSessionUsage, safeMeetingUrl } from '../../domain/diet-calc';
import { PORTAL_ACCESS_LABELS } from '../../domain/portal.models';
import {
  ACTIVITY_LABELS,
  CHANNEL_ICONS,
  CHANNEL_LABELS,
  CLIENT_STATUS_LABELS,
  ClientStatus,
  PROGRAM_LABELS,
} from '../../domain/diet.models';
import { Avatar } from '../../shared/ui/avatar';
import { MacroBar } from '../../shared/ui/macro-bar';
import { ProgressBar } from '../../shared/ui/progress-bar';
import { SlideOver } from '../../shared/ui/slide-over';
import { toneClass } from '../../shared/ui/tone';
import { TrendChart } from '../../shared/ui/trend-chart';
import { QuickActions } from './quick-actions';
import { ClientIntakeSection } from './client-intake-section';
import { ClientRecallSection } from './client-recall-section';
import { Notify } from '../../core/notify/notify';

@Component({
  selector: 'app-client-detail',
  imports: [SlideOver, Avatar, TrendChart, MacroBar, ProgressBar, DatePipe, DecimalPipe, ClientIntakeSection, ClientRecallSection],
  template: `
    <app-slide-over
      [open]="open()"
      [wide]="true"
      [showSubmit]="false"
      icon="person"
      eyebrow="Danışan profili"
      [title]="view()?.fullName ?? 'Danışan'"
      (closed)="qa.close()"
    >
      @if (view(); as v) {
        <section class="flex flex-col gap-4 sm:flex-row sm:items-center">
          <app-avatar [name]="v.fullName" size="lg" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-xl font-extrabold tracking-tight">{{ v.fullName }}</h3>
              <span class="odv-badge" [class]="statusTone()">{{
                statusLabels[v.client.status]
              }}</span>
            </div>
            <p class="mt-0.5 text-sm text-slate-500">
              {{ v.age }} yaş · {{ v.client.sex === 'female' ? 'Kadın' : 'Erkek' }} ·
              {{ v.client.heightCm }} cm ·
              {{ programLabels[v.client.program] }}
            </p>
            <p class="mt-0.5 text-xs text-slate-400">{{ v.client.email }} · {{ v.client.phone }}</p>
            <div class="mt-2.5 flex flex-wrap gap-1.5">
              @for (item of v.client.allergies; track item) {
                <span class="odv-badge odv-tone-danger"
                  ><span class="material-symbols-rounded !text-sm">no_food</span>{{ item }}</span
                >
              }
              @for (item of v.client.conditions; track item) {
                <span class="odv-badge odv-tone-warning"
                  ><span class="material-symbols-rounded !text-sm">medical_information</span
                  >{{ item }}</span
                >
              }
              @if (v.client.consentAt) {
                <span class="odv-badge odv-tone-positive"
                  ><span class="material-symbols-rounded !text-sm">verified_user</span>KVKK
                  rızası</span
                >
              } @else {
                <span class="odv-badge odv-tone-danger"
                  ><span class="material-symbols-rounded !text-sm">policy</span>Rıza alınmadı</span
                >
              }
            </div>
          </div>
        </section>

        <section class="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Özet ölçüler">
          <div class="odv-card p-4">
            <span class="odv-eyebrow">Güncel kilo</span>
            <strong class="tabular mt-1 block text-2xl font-extrabold"
              >{{ v.currentWeightKg | number: '1.0-1' }}
              <small class="text-xs text-slate-400">kg</small></strong
            >
            <span
              class="text-xs font-semibold"
              [class.text-emerald-600]="changeGood()"
              [class.text-amber-600]="!changeGood()"
            >
              {{ v.changeKg > 0 ? '+' : '' }}{{ v.changeKg | number: '1.0-1' }} kg başlangıçtan
            </span>
          </div>
          <div class="odv-card p-4">
            <span class="odv-eyebrow">BKİ</span>
            <strong class="tabular mt-1 block text-2xl font-extrabold">{{
              v.bmi | number: '1.1-1'
            }}</strong>
            <span class="odv-badge mt-0.5" [class]="bmiTone()">{{ v.bmiBand.label }}</span>
          </div>
          <div class="odv-card p-4">
            <span class="odv-eyebrow">Hedef · {{ v.client.targetWeightKg }} kg</span>
            <strong class="tabular mt-1 block text-2xl font-extrabold">%{{ v.progress }}</strong>
            <app-progress-bar class="mt-2" [value]="v.progress" label="Hedefe ilerleme" />
          </div>
          <div class="odv-card p-4">
            <span class="odv-eyebrow">Günlük ihtiyaç</span>
            <strong class="tabular mt-1 block text-2xl font-extrabold"
              >{{ v.tdee }} <small class="text-xs text-slate-400">kcal</small></strong
            >
            <span class="text-xs text-slate-500"
              >BMR {{ v.bmr }} · {{ activityLabels[v.client.activity] }}</span
            >
          </div>
        </section>

        <!-- Canlı Seans & SOAP Klinik Kayıt Modu -->
        <section class="odv-card border-violet-200 p-5 dark:border-violet-900/50" aria-label="Canlı seans ve SOAP kaydı">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="odv-eyebrow">Tek Ekran Seans Yönetimi</span>
              <h4 class="odv-section-title text-sm">Canlı Seans Modu & Hızlı SOAP Klinik Notu</h4>
            </div>
            <button
              type="button"
              class="odv-btn-soft !min-h-8 !px-3 text-xs font-bold"
              (click)="toggleSessionMode(v.currentWeightKg)"
            >
              <span class="material-symbols-rounded !text-base" aria-hidden="true">
                {{ sessionModeOpen() ? 'expand_less' : 'clinical_notes' }}
              </span>
              {{ sessionModeOpen() ? 'Seans Modunu Kapat' : 'Hızlı Seans & Tartı Gir' }}
            </button>
          </div>

          @if (sessionModeOpen()) {
            <div class="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div class="grid gap-3 sm:grid-cols-3">
                <label class="block">
                  <span class="odv-label">Bugünkü Tartı (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    class="odv-input tabular text-xs"
                    [value]="sessionWeightKg()"
                    (input)="sessionWeightKg.set(+$any($event.target).value || v.currentWeightKg)"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Bel Çevresi (cm · opsiyonel)</span>
                  <input
                    type="number"
                    step="0.5"
                    class="odv-input tabular text-xs"
                    [value]="sessionWaistCm() ?? ''"
                    (input)="sessionWaistCm.set($any($event.target).value ? +$any($event.target).value : null)"
                    placeholder="Örn. 76"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Seans Plan Uyumu (1–5)</span>
                  <select
                    class="odv-input text-xs"
                    [value]="sessionAdherence()"
                    (change)="sessionAdherence.set(+$any($event.target).value)"
                  >
                    <option value="5">5 / 5 — Tam Uyum</option>
                    <option value="4">4 / 5 — Yüksek Uyum</option>
                    <option value="3">3 / 5 — Orta Uyum</option>
                    <option value="2">2 / 5 — Düşük Uyum</option>
                    <option value="1">1 / 5 — Uyumsuz</option>
                  </select>
                </label>
              </div>

              <label class="block">
                <span class="odv-label">SOAP Klinik Gözlem (Uyku, Sindirim, Ödem, Şikayet)</span>
                <textarea
                  class="odv-input min-h-16 text-xs"
                  [value]="soapNote()"
                  (input)="soapNote.set($any($event.target).value)"
                  placeholder="S: Uyku 7s, şişkinlik azaldı. O: Tartıda yağ kaybı devam ediyor. A: İnsülin direnci protokolüne yanıt olumlu."
                ></textarea>
              </label>

              <label class="block">
                <span class="odv-label">Sonraki Seans Hedefi & Aksiyon</span>
                <input
                  class="odv-input text-xs"
                  [value]="soapNextAction()"
                  (input)="soapNextAction.set($any($event.target).value)"
                  placeholder="Örn. Su hedefi 2.5L, akşam yürüyüşü 35 dk, D vitamini kontrolü"
                />
              </label>

              <div class="flex justify-end">
                <button
                  type="button"
                  class="odv-btn-primary !min-h-9 text-xs"
                  (click)="saveLiveSession(v.client.id)"
                >
                  <span class="material-symbols-rounded !text-base" aria-hidden="true">task_alt</span>
                  Tartıyı ve SOAP Seans Kaydını Tamamla
                </button>
              </div>
            </div>
          }
        </section>

        <section class="odv-card p-5" aria-label="Danışan portalı">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 class="odv-section-title text-sm">Danışan Portalı, Giriş Parolası & Mobil QR</h4>
              <p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span class="odv-badge" [class]="accessTone()">{{ accessLabels[access().status] }}</span>
                <span>Kullanıcı: <strong class="text-slate-700 dark:text-slate-200">{{ v.client.email }}</strong></span>
                <span>Parola: <strong class="font-mono text-violet-700 dark:text-violet-300">{{ access().portalPassword }}</strong></span>
                <span>{{ portalStats().openTasks }} açık görev</span>
              </p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                class="odv-btn-soft !min-h-8 !px-3 text-xs font-bold"
                (click)="qrCardOpen.set(!qrCardOpen())"
              >
                <span class="material-symbols-rounded !text-base">qr_code_2</span>
                {{ qrCardOpen() ? 'QR Kartı Gizle' : 'Mobil QR & Parola Kartı' }}
              </button>
              <button
                type="button"
                class="odv-btn-soft !min-h-8 !px-3 text-xs"
                (click)="goToCrm(v.client.id)"
              >
                <span class="material-symbols-rounded !text-base">mark_email_read</span>
                CRM Şablonu Gönder
              </button>
              <button type="button" class="odv-btn-soft !min-h-8 !px-3 text-xs" (click)="goToChat(v.client.id)">
                <span class="material-symbols-rounded !text-base">forum</span>Mesaj
              </button>
              <button type="button" class="odv-btn-soft !min-h-8 !px-3 text-xs" (click)="qa.open('task', v.client.id)">
                <span class="material-symbols-rounded !text-base">add_task</span>Görev ata
              </button>
              @if (access().status === 'active') {
                <button type="button" class="odv-btn-ghost !min-h-8 text-xs text-rose-600" (click)="disablePortal()">
                  Erişimi kapat
                </button>
              } @else {
                <button type="button" class="odv-btn-primary !min-h-8 text-xs" (click)="invite()">
                  <span class="material-symbols-rounded !text-base">mail</span>{{
                    access().status === 'none' ? 'Portala davet et' : 'Daveti yeniden gönder'
                  }}
                </button>
              }
            </div>
          </div>

          @if (qrCardOpen()) {
            <div class="mt-4 flex flex-col items-center gap-4 rounded-2xl border border-violet-200 bg-violet-50/40 p-4 sm:flex-row dark:border-violet-900/50 dark:bg-violet-950/20">
              <div class="shrink-0 rounded-xl border-2 border-slate-900 bg-white p-2.5">
                <svg
                  viewBox="0 0 21 21"
                  class="size-24"
                  shape-rendering="crispEdges"
                  role="img"
                  [attr.aria-label]="v.fullName + ' mobil QR kodu'"
                >
                  @for (row of clientQrMatrix(); track $index; let r = $index) {
                    @for (cell of row; track $index; let col = $index) {
                      @if (cell) {
                        <rect [attr.x]="col" [attr.y]="r" width="1" height="1" fill="#0f172a" />
                      }
                    }
                  }
                </svg>
              </div>
              <div class="min-w-0 flex-1 space-y-1.5 text-xs">
                <strong class="block text-sm font-extrabold text-slate-900 dark:text-white">
                  {{ v.fullName }} · Mobil Portal Giriş & QR İndirme Bilgileri
                </strong>
                <p class="text-slate-600 dark:text-slate-300">
                  Kullanıcı Adı: <b>{{ v.client.email }}</b> · Giriş Parolası:
                  <b class="font-mono text-violet-700 dark:text-violet-300">{{ access().portalPassword }}</b>
                </p>
                <code class="block truncate rounded bg-white px-2 py-1 text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  {{ clientPortalUrl() }}
                </code>
                <div class="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    class="odv-btn-primary !min-h-7 !px-2.5 text-[11px]"
                    (click)="copyPortalCredentials()"
                  >
                    <span class="material-symbols-rounded !text-sm">content_copy</span>
                    Kullanıcı Adı, Parola & QR Linkini Kopyala
                  </button>
                  <button
                    type="button"
                    class="odv-btn-soft !min-h-7 !px-2.5 text-[11px]"
                    (click)="regeneratePassword()"
                  >
                    <span class="material-symbols-rounded !text-sm">autorenew</span>
                    Yeni Parola Üret
                  </button>
                </div>
              </div>
            </div>
          }
        </section>

        <app-client-intake-section
          [clientId]="v.client.id"
          (summaryRequested)="appendIntakeSummary($event)"
        />

        <app-client-recall-section
          [clientId]="v.client.id"
          [targetKcal]="v.activePlan?.kcal ?? v.tdee"
          [targetProteinG]="v.activePlan ? Math.round((v.activePlan.kcal * v.activePlan.proteinPct) / 400) : Math.round(v.currentWeightKg * 1.2)"
        />

        <section class="odv-card p-5" aria-label="Danışan ödeme geçmişi ve online ödeme linki">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span class="odv-eyebrow">Klinik Paket, Tahsilat & Finans</span>
              <h4 class="odv-section-title text-sm">
                {{ v.client.packageTitle || programLabels[v.client.program] }}
                @if (v.client.packagePriceTl) {
                  <span class="tabular text-violet-600 dark:text-violet-300">
                    ({{ v.client.packagePriceTl | number: '1.0-0' }} ₺ · {{ v.client.packageSessions ?? 4 }} Seans)
                  </span>
                }
              </h4>
              <p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span class="font-semibold text-emerald-600 dark:text-emerald-400">
                  Tahsil edilen: {{ clientFinance().paidTl | number: '1.0-0' }} ₺
                </span>
                <span>·</span>
                <span
                  [class.font-semibold]="clientFinance().pendingTl > 0"
                  [class.text-amber-600]="clientFinance().pendingTl > 0"
                >
                  Bekleyen: {{ clientFinance().pendingTl | number: '1.0-0' }} ₺
                </span>
              </p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                class="odv-btn-primary !min-h-8 !px-3 text-xs"
                (click)="toggleQuickPayLink(v.client.packageTitle || programLabels[v.client.program], v.client.packagePriceTl ?? 3800)"
              >
                <span class="material-symbols-rounded !text-base">add_link</span>
                {{ quickPayLinkOpen() ? 'Vazgeç' : 'Ödeme Linki Hazırla' }}
              </button>
              <button
                type="button"
                class="odv-btn-soft !min-h-8 !px-3 text-xs"
                (click)="goToFinance(v.client.id)"
              >
                <span class="material-symbols-rounded !text-base">payments</span>
                Finans Sayfası
              </button>
            </div>
          </div>

          @if (sessionUsage(); as su) {
            <div class="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-bold text-slate-700 dark:text-slate-200">
                  Paket Seans Hakkı: {{ su.used }} / {{ su.total }} kullanıldı
                </span>
                @if (su.status === 'exhausted') {
                  <span class="odv-badge odv-tone-danger">Seans hakkı doldu · Yenileme zamanı</span>
                } @else if (su.status === 'low') {
                  <span class="odv-badge odv-tone-warning">Son 1 seans kaldı!</span>
                } @else {
                  <span class="odv-badge odv-tone-positive">{{ su.remaining }} seans kaldı</span>
                }
              </div>
              <app-progress-bar
                class="mt-2"
                [value]="su.pct"
                label="Kullanılan seans oranı"
              />
              @if (su.status !== 'ok' && !quickPayLinkOpen()) {
                <div class="mt-2 flex justify-end">
                  <button
                    type="button"
                    class="text-xs font-extrabold text-violet-700 hover:underline dark:text-violet-300"
                    (click)="toggleQuickPayLink((v.client.packageTitle || programLabels[v.client.program]) + ' (Yenileme)', v.client.packagePriceTl ?? 3800)"
                  >
                    + Paket Yenileme Ödeme Linki Hazırla
                  </button>
                </div>
              }
            </div>
          }

          @if (quickPayLinkOpen()) {
            <div class="mt-4 space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-3.5 dark:border-violet-900/60 dark:bg-violet-950/20">
              <div class="grid gap-2.5 sm:grid-cols-3">
                <label class="block sm:col-span-2">
                  <span class="odv-label">Paket / Hizmet Açıklaması</span>
                  <input
                    type="text"
                    class="odv-input text-xs"
                    [value]="quickPayTitle()"
                    (input)="quickPayTitle.set($any($event.target).value)"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Tutar (₺)</span>
                  <input
                    type="number"
                    min="50"
                    step="50"
                    class="odv-input tabular text-xs font-bold"
                    [value]="quickPayAmountTl()"
                    (input)="quickPayAmountTl.set(+$any($event.target).value || 0)"
                  />
                </label>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[11px] text-slate-500">
                  Link oluşturulduğunda danışan portalı sohbetine de otomatik gönderilir.
                </span>
                <button
                  type="button"
                  class="odv-btn-primary !min-h-8 !px-3 text-xs"
                  (click)="createQuickPaymentLink(v.client.id)"
                >
                  <span class="material-symbols-rounded !text-sm">send</span>
                  Link Üret & Portala Gönder
                </button>
              </div>
            </div>
          }

          <ul class="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            @for (pay of clientFinance().records; track pay.id) {
              <li class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <strong class="truncate font-bold text-slate-900 dark:text-white">
                      {{ pay.title }}
                    </strong>
                    <span
                      class="odv-badge"
                      [class.odv-tone-positive]="pay.status === 'paid'"
                      [class.odv-tone-warning]="pay.status === 'pending'"
                      [class.odv-tone-danger]="pay.status === 'overdue'"
                    >
                      {{ paymentStatusLabels[pay.status] }}
                    </span>
                  </div>
                  <span class="block text-[11px] text-slate-400">
                    {{ paymentMethodLabels[pay.method] }} · {{ pay.receiptNo ?? pay.token }} ·
                    {{ (pay.paidAt ?? pay.createdAt) | date: 'd MMM y' }}
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <strong class="tabular text-sm font-extrabold text-slate-900 dark:text-white">
                    {{ pay.amountTl | number: '1.0-0' }} ₺
                  </strong>
                  @if (pay.status !== 'paid') {
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-7 !px-2 text-[11px]"
                      title="Ödeme linkini kopyala"
                      (click)="copyClientPayLink(pay)"
                    >
                      <span class="material-symbols-rounded !text-sm">content_copy</span>Link
                    </button>
                  }
                </div>
              </li>
            } @empty {
              <li class="py-3 text-xs text-slate-500">Bu danışan için henüz ödeme kaydı bulunmuyor.</li>
            }
          </ul>
        </section>

        <section class="odv-card p-5">
          <div class="mb-3 flex items-center justify-between">
            <h4 class="odv-section-title text-sm">Kilo trendi</h4>
            <button
              type="button"
              class="odv-btn-soft"
              (click)="qa.open('measurement', v.client.id)"
            >
              <span class="material-symbols-rounded !text-base">add</span>Ölçüm
            </button>
          </div>
          <app-trend-chart [points]="trend()" [target]="v.client.targetWeightKg" />
        </section>

        <section class="odv-card p-5">
          <div class="mb-3 flex items-center justify-between">
            <h4 class="odv-section-title text-sm">Aktif beslenme planı</h4>
            <button type="button" class="odv-btn-soft" (click)="qa.open('plan', v.client.id)">
              <span class="material-symbols-rounded !text-base">add</span>Yeni plan
            </button>
          </div>
          @if (v.activePlan; as plan) {
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <strong class="text-sm">{{ plan.title }}</strong>
              <span class="text-xs text-slate-500"
                >{{ plan.startDate | date: 'd MMM' }} – {{ plan.endDate | date: 'd MMM y' }}</span
              >
            </div>
            <p class="tabular mt-1 text-2xl font-extrabold">
              {{ plan.kcal }} <small class="text-xs text-slate-400">kcal / gün</small>
            </p>
            <app-macro-bar
              class="mt-3"
              [kcal]="plan.kcal"
              [protein]="plan.proteinPct"
              [carb]="plan.carbPct"
              [fat]="plan.fatPct"
              [detailed]="true"
            />
            <ul class="mt-4 grid gap-2 sm:grid-cols-2">
              @for (meal of plan.meals; track $index) {
                <li
                  class="rounded-xl bg-slate-50 px-3 py-2.5 text-xs dark:bg-slate-800/60"
                >
                  <div class="flex items-center gap-2">
                    <span class="tabular font-semibold text-violet-600 dark:text-violet-300">{{ meal.time }}</span>
                    <span class="font-bold">{{ meal.name }}</span>
                    <span class="tabular ms-auto font-semibold text-slate-600 dark:text-slate-300">{{ meal.kcal }} kcal</span>
                  </div>
                  @if (meal.items && meal.items.length) {
                    <p class="mt-1 text-[11px] text-slate-500">
                      @for (it of meal.items; track $index; let last = $last) {
                        {{ it.name }} ({{ it.grams }}g){{ last ? '' : ', ' }}
                      }
                    </p>
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="text-sm text-slate-500">Bu danışanın aktif bir planı yok.</p>
          }
        </section>

        <section class="odv-card p-5">
          <div class="mb-3 flex items-center justify-between">
            <h4 class="odv-section-title text-sm">Görüşmeler</h4>
            <button
              type="button"
              class="odv-btn-soft"
              (click)="qa.open('consultation', v.client.id)"
            >
              <span class="material-symbols-rounded !text-base">event</span>Planla
            </button>
          </div>
          <ol class="space-y-3">
            @for (item of consultations(); track item.id) {
              <li class="flex gap-3">
                <span
                  class="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800"
                >
                  <span class="material-symbols-rounded !text-lg">{{
                    channelIcons[item.channel]
                  }}</span>
                </span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2 text-xs">
                    <strong class="text-sm">{{ item.at | date: 'd MMM, HH:mm' }}</strong>
                    <span class="text-slate-400">{{ channelLabels[item.channel] }}</span>
                    @if (item.status === 'scheduled') {
                      <span class="odv-badge odv-tone-info">Planlandı</span>
                    } @else if (item.status === 'cancelled') {
                      <span class="odv-badge odv-tone-neutral">İptal</span>
                    } @else if (item.adherence) {
                      <span class="odv-badge odv-tone-warning"
                        ><span class="material-symbols-rounded icon-fill !text-sm">star</span
                        >{{ item.adherence }}/5</span
                      >
                    }
                  </div>
                  @if (item.notes) {
                    <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">{{ item.notes }}</p>
                  }
                  @if (item.status === 'scheduled' && item.channel === 'video' && meetingUrl(item.meetingUrl, item.id); as url) {
                    <div class="mt-1.5">
                      <a
                        [href]="url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="odv-btn-primary !min-h-7 !px-3 text-xs"
                      >
                        <span class="material-symbols-rounded !text-base" aria-hidden="true">videocam</span>
                        Görüşmeye Katıl
                      </a>
                    </div>
                  }
                  @if (item.nextAction) {
                    <p class="mt-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
                      → {{ item.nextAction }}
                    </p>
                  }
                </div>
              </li>
            } @empty {
              <li class="text-sm text-slate-500">Henüz görüşme yok.</li>
            }
          </ol>
        </section>
      }

      <div footer class="flex flex-wrap gap-2">
        @if (view(); as v) {
          <button
            type="button"
            class="odv-btn-secondary"
            (click)="qa.open('client-edit', v.client.id)"
          >
            <span class="material-symbols-rounded !text-lg">edit</span>Düzenle
          </button>
          @if (v.client.status === 'active') {
            <button type="button" class="odv-btn-ghost" (click)="changeStatus('paused')">
              Duraklat
            </button>
            <button
              type="button"
              class="odv-btn-ghost text-rose-600"
              (click)="changeStatus('archived')"
            >
              Arşivle
            </button>
          } @else {
            <button type="button" class="odv-btn-ghost" (click)="changeStatus('active')">
              Aktifleştir
            </button>
          }
        }
      </div>
    </app-slide-over>
  `,
})
export class ClientDetail {
  readonly qa = inject(QuickActions);
  private readonly subs = inject(SubscriptionStore);
  private readonly crm = inject(CrmStore);
  private readonly store = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly finance = inject(FinanceStore);
  private readonly notify = inject(Notify);
  private readonly router = inject(Router);
  readonly accessLabels = PORTAL_ACCESS_LABELS;
  readonly Math = Math;
  readonly meetingUrl = safeMeetingUrl;
  readonly paymentStatusLabels = PAYMENT_STATUS_LABELS;
  readonly paymentMethodLabels = PAYMENT_METHOD_LABELS;
  readonly programLabels = PROGRAM_LABELS;
  readonly activityLabels = ACTIVITY_LABELS;
  readonly statusLabels = CLIENT_STATUS_LABELS;
  readonly channelLabels = CHANNEL_LABELS;
  readonly channelIcons = CHANNEL_ICONS;
  readonly open = computed(() => this.qa.state()?.kind === 'client-detail');
  readonly sessionModeOpen = signal(false);
  readonly qrCardOpen = signal(false);
  readonly sessionWeightKg = signal(70);
  readonly sessionWaistCm = signal<number | null>(null);
  readonly sessionAdherence = signal(5);
  readonly soapNote = signal('');
  readonly soapNextAction = signal('');
  readonly quickPayLinkOpen = signal(false);
  readonly quickPayTitle = signal('4 Haftalık Online Diyet & InBody Takip Paketi');
  readonly quickPayAmountTl = signal(3800);
  readonly view = computed(() => {
    const id = this.qa.state()?.clientId;
    return id ? this.store.view(id) : undefined;
  });

  constructor() {
    effect(() => {
      this.qa.state()?.clientId;
      this.open();
      untracked(() => {
        this.sessionModeOpen.set(false);
        this.qrCardOpen.set(false);
        this.quickPayLinkOpen.set(false);
        this.sessionWeightKg.set(this.view()?.currentWeightKg || 70);
        this.sessionWaistCm.set(null);
        this.sessionAdherence.set(5);
        this.soapNote.set('');
        this.soapNextAction.set('');
        this.quickPayTitle.set('4 Haftalık Online Diyet & InBody Takip Paketi');
        this.quickPayAmountTl.set(3800);
      });
    });
  }
  readonly clientFinance = computed(() =>
    this.finance.clientFinanceSummary(this.view()?.client.id ?? ''),
  );
  readonly sessionUsage = computed(() => {
    const v = this.view();
    if (!v) return null;
    const completed = this.store
      .consultations()
      .filter((c) => c.clientId === v.client.id && c.status === 'done').length;
    return packageSessionUsage(v.client.packageSessions, completed);
  });
  readonly trend = computed(() => {
    const v = this.view();
    return v
      ? this.store.measurementsFor(v.client.id).map((m) => ({ date: m.date, value: m.weightKg }))
      : [];
  });
  readonly consultations = computed(() => {
    const v = this.view();
    if (!v) return [];
    return this.store
      .consultations()
      .filter((c) => c.clientId === v.client.id)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 5);
  });
  readonly changeGood = computed(() => {
    const v = this.view();
    if (!v) return true;
    const wantsLoss = v.client.targetWeightKg < v.client.startWeightKg;
    return wantsLoss ? v.changeKg <= 0 : v.changeKg >= 0;
  });
  readonly bmiTone = computed(() => toneClass(this.view()?.bmiBand.tone ?? 'neutral'));
  readonly statusTone = computed(() => {
    const status = this.view()?.client.status;
    return toneClass(
      status === 'active' ? 'positive' : status === 'paused' ? 'warning' : 'neutral',
    );
  });

  readonly access = computed(() => this.portal.accessFor(this.view()?.client.id ?? ''));
  readonly clientPortalUrl = computed(() => {
    const v = this.view();
    const acc = this.access();
    if (!v) return 'https://diet.odivon.com/portal/login';
    return `${this.portal.portalLoginUrlFor(v.client.email, acc.portalPassword)}&app=mobile-qr`;
  });
  readonly clientQrMatrix = computed(() => buildQrMatrix(this.clientPortalUrl()));
  readonly accessTone = computed(() => {
    const status = this.access().status;
    return toneClass(status === 'active' ? 'positive' : status === 'invited' ? 'info' : 'neutral');
  });
  readonly portalStats = computed(() => {
    const id = this.view()?.client.id;
    const summary = this.portal.conversations().find((c) => c.clientId === id);
    return {
      openTasks: summary?.openTasks ?? 0,
      openRequests: summary?.openRequests ?? 0,
      unread: summary?.unread ?? 0,
    };
  });

  goToChat(clientId: string): void {
    this.qa.close();
    void this.router.navigate(['/messages'], { queryParams: { client: clientId } });
  }

  goToCrm(clientId: string): void {
    this.qa.close();
    void this.router.navigate(['/crm'], { queryParams: { client: clientId } });
  }

  regeneratePassword(): void {
    const v = this.view();
    if (!v) return;
    const newPass = this.portal.regeneratePortalPassword(v.client.id);
    this.notify.success('Yeni portal parolası üretildi', `${v.fullName} yeni parolası: ${newPass}`);
  }

  async copyPortalCredentials(): Promise<void> {
    const v = this.view();
    if (!v) return;
    const acc = this.access();
    const text = `Kullanıcı Adı: ${v.client.email}\nParola: ${acc.portalPassword}\nMobil Uygulama & QR Giriş Linki: ${this.clientPortalUrl()}`;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {}
    this.notify.success('Giriş bilgileri ve QR linki kopyalandı', text);
  }

  goToFinance(clientId: string): void {
    this.qa.close();
    void this.router.navigate(['/finance'], { queryParams: { client: clientId } });
  }

  toggleQuickPayLink(defaultTitle: string, defaultAmountTl: number): void {
    if (!this.quickPayLinkOpen()) {
      this.quickPayTitle.set(defaultTitle);
      this.quickPayAmountTl.set(defaultAmountTl);
    }
    this.quickPayLinkOpen.update((open) => !open);
  }

  createQuickPaymentLink(clientId: string): void {
    const v = this.view();
    if (!v || this.quickPayAmountTl() < 50) return;
    const record = this.finance.createPaymentLink({
      clientId,
      clientName: v.fullName,
      clientEmail: v.client.email,
      clientPhone: v.client.phone,
      title: this.quickPayTitle(),
      amountTl: this.quickPayAmountTl(),
      installments: 3,
    });
    const url = this.finance.paymentUrlFor(record.token);
    this.portal.sendMessage(
      clientId,
      'dietitian',
      'Uzm. Diyetisyen',
      `Merhaba ${v.fullName}, "${record.title}" (${record.amountTl} ₺) için güvenli online ödeme bağlantınız hazır: ${url}`,
    );
    this.quickPayLinkOpen.set(false);
    this.notify.success(
      'Online ödeme linki oluşturuldu ve portala gönderildi',
      `${record.token} · ${url}`,
    );
  }

  async copyClientPayLink(pay: ClientPaymentRecord): Promise<void> {
    const url = this.finance.paymentUrlFor(pay.token);
    try {
      await navigator.clipboard?.writeText(url);
    } catch {}
    this.notify.success('Ödeme linki kopyalandı', url);
  }

  async invite(): Promise<void> {
    const v = this.view();
    if (!v) return;
    if (!this.subs.canUsePortal()) {
      this.notify.warning(
        'Danışan Portalı Profesyonel ve Klinik pakette aktiftir',
        'Danışanlara portal daveti göndermek için paketinizi yükseltin.',
      );
      this.qa.close();
      void this.router.navigateByUrl('/billing');
      return;
    }
    const confirmed = await this.notify.confirm({
      title: 'Portala davet edilsin mi?',
      text: `${v.client.email} adresine giriş bağlantısı gönderilir. Danışan planını, ölçümlerini ve görevlerini görür, size mesaj yazabilir.`,
      confirmText: 'Davet gönder',
      tone: 'primary',
    });
    if (!confirmed) return;
    this.portal.invite(v.client.id);
    this.notify.success('Davet gönderildi', `${v.client.email} adresine giriş bağlantısı iletildi.`);
  }

  async disablePortal(): Promise<void> {
    const v = this.view();
    if (!v) return;
    const confirmed = await this.notify.confirm({
      title: 'Portal erişimi kapatılsın mı?',
      text: `${v.fullName} portala giriş yapamaz. Mesaj geçmişi saklanır.`,
      confirmText: 'Erişimi kapat',
      tone: 'danger',
    });
    if (!confirmed) return;
    this.portal.disable(v.client.id);
    this.notify.info('Portal erişimi kapatıldı', `${v.fullName} artık portala giriş yapamaz.`);
  }

  async changeStatus(status: ClientStatus): Promise<void> {
    const v = this.view();
    if (!v) return;
    if (status === 'archived') {
      const confirmed = await this.notify.confirm({
        title: 'Danışan arşivlensin mi?',
        text: `${v.fullName} aktif listeden kaldırılır. Arşivden istediğiniz zaman geri alabilirsiniz.`,
        confirmText: 'Arşivle',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    this.store.setClientStatus(v.client.id, status);
    this.notify.success(status === 'archived' ? 'Danışan arşivlendi' : 'Danışan durumu güncellendi');
  }

  toggleSessionMode(currentWeight: number): void {
    this.sessionWeightKg.set(currentWeight);
    this.sessionModeOpen.update((open) => !open);
  }

  saveLiveSession(clientId: string): void {
    const weight = this.sessionWeightKg();
    if (!Number.isFinite(weight) || weight < 30 || weight > 250) {
      this.notify.warning('Geçersiz tartı değeri', 'Lütfen 30 ile 250 kg arasında geçerli bir ağırlık girin.');
      return;
    }
    const waist = this.sessionWaistCm();
    if (waist !== null && (waist < 35 || waist > 250)) {
      this.notify.warning('Geçersiz bel çevresi', 'Bel çevresi 35 ile 250 cm arasında olmalıdır.');
      return;
    }
    this.store.addMeasurement({
      clientId,
      date: isoDate(new Date()),
      weightKg: weight,
      waistCm: waist,
      hipCm: null,
      bodyFatPct: null,
      note: this.soapNote().trim() || 'Canlı seans ölçümü',
    });

    const scheduled = this.store
      .consultations()
      .find((c) => c.clientId === clientId && c.status === 'scheduled');
    if (scheduled) {
      this.store.completeConsultation(
        scheduled.id,
        this.sessionAdherence(),
        this.soapNote().trim() || 'SOAP kontrol görüşmesi tamamlandı.',
        this.soapNextAction().trim(),
      );
    } else {
      this.store.addConsultation({
        clientId,
        at: new Date().toISOString(),
        channel: 'clinic',
        status: 'done',
        adherence: this.sessionAdherence(),
        notes: this.soapNote().trim() || 'SOAP kontrol görüşmesi tamamlandı.',
        nextAction: this.soapNextAction().trim(),
      });
    }

    this.soapNote.set('');
    this.soapNextAction.set('');
    this.sessionModeOpen.set(false);
    this.notify.success('Seans ölçümü ve SOAP klinik kaydı tamamlandı.');
  }

  appendIntakeSummary(summary: string): void {
    const v = this.view();
    if (!v) return;
    const prev = (v.client.clinicalNotes ?? '').trim();
    const nextNotes = prev ? `${prev}\n${summary}` : summary;
    this.store.saveClient({ ...v.client, clinicalNotes: nextNotes });
    if (this.sessionModeOpen()) {
      this.soapNote.update((cur) => (cur.trim() ? `${cur.trim()}\n${summary}` : summary));
    }
    this.notify.success(
      'Ön anamnez özeti klinik notlara aktarıldı',
      'Danışan dosyasındaki klinik notlar güncellendi.',
    );
  }
}
