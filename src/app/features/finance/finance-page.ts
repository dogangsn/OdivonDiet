import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DietStore } from '../../core/data/diet-store';
import { PortalStore } from '../../core/data/portal-store';
import {
  ClientPaymentRecord,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  FinanceStore,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PaymentLinkStatus,
  PaymentMethod,
  SERVICE_PACKAGE_PRESETS,
  ServicePackagePreset,
  TAX_DOC_TYPE_LABELS,
  TaxDocumentType,
  VatRate,
  WithholdingRate,
  calculateTaxBreakdown,
} from '../../core/finance/finance-store';
import { Notify } from '../../core/notify/notify';
import { isoDate } from '../../domain/diet-calc';
import { Avatar } from '../../shared/ui/avatar';
import { PageHeader } from '../../shared/ui/page-header';
import { QuickActions } from '../forms/quick-actions';

export type FinanceTab = 'links' | 'packages' | 'history' | 'accounting' | 'ledger';

@Component({
  selector: 'app-finance-page',
  imports: [PageHeader, Avatar, RouterLink, DatePipe, DecimalPipe],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Klinik Muhasebe, e-SMM & Online Tahsilat"
        title="Diyetisyen Finans & Muhasebe Yönetimi"
        description="Danışanlar için online ödeme linki üretin, e-SMM / e-Arşiv makbuz kesin, KDV/Stopaj vergi dengesini ve cari hesapları yönetin."
      >
        <div actions class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="odv-btn-soft"
            data-testid="export-accountant-csv-btn"
            (click)="downloadAccountantCsv()"
          >
            <span class="material-symbols-rounded !text-lg">download</span>
            Mali Müşavir Paketi (CSV)
          </button>
          <button
            type="button"
            class="odv-btn-soft"
            (click)="openManualModal()"
          >
            <span class="material-symbols-rounded !text-lg">point_of_sale</span>
            Manuel Tahsilat Ekle
          </button>
          <button
            type="button"
            class="odv-btn-primary"
            (click)="activeTab.set('links')"
          >
            <span class="material-symbols-rounded !text-lg">add_link</span>
            Online Ödeme Linki Hazırla
          </button>
        </div>
      </app-page-header>

      <!-- Executive Finans KPI Kartları -->
      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Finansal özet">
        <div class="odv-card p-5">
          <div class="flex items-center justify-between">
            <span class="odv-eyebrow">Tahsil Edilen Gelir</span>
            <span
              class="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <span class="material-symbols-rounded !text-xl">payments</span>
            </span>
          </div>
          <strong class="tabular mt-2 block text-2xl font-extrabold text-slate-900 dark:text-white">
            {{ finance.totalCollectedTl() | number: '1.0-0' }} ₺
          </strong>
          <p class="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Tahsilat oranı: %{{ finance.collectionRatePct() }} ·
            {{ finance.issuedTaxDocuments().length }} e-SMM/Fatura
          </p>
        </div>

        <div class="odv-card p-5">
          <div class="flex items-center justify-between">
            <span class="odv-eyebrow">Bekleyen Ödeme Linkleri</span>
            <span
              class="grid size-9 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <span class="material-symbols-rounded !text-xl">link</span>
            </span>
          </div>
          <strong class="tabular mt-2 block text-2xl font-extrabold text-slate-900 dark:text-white">
            {{ finance.pendingReceivablesTl() | number: '1.0-0' }} ₺
          </strong>
          <p class="mt-1 text-xs text-slate-500">
            {{ finance.activePaymentLinksCount() }} aktif link ·
            @if (finance.overdueReceivablesTl() > 0) {
              <span class="font-semibold text-rose-600">
                {{ finance.overdueReceivablesTl() | number: '1.0-0' }} ₺ gecikmiş
              </span>
            } @else {
              <span>Vadesi geçen yok</span>
            }
          </p>
        </div>

        <div class="odv-card p-5">
          <div class="flex items-center justify-between">
            <span class="odv-eyebrow">Klinik Giderleri & İndirilecek KDV</span>
            <span
              class="grid size-9 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <span class="material-symbols-rounded !text-xl">receipt_long</span>
            </span>
          </div>
          <strong class="tabular mt-2 block text-2xl font-extrabold text-slate-900 dark:text-white">
            {{ finance.totalExpensesTl() | number: '1.0-0' }} ₺
          </strong>
          <p class="mt-1 text-xs text-slate-500">
            {{ finance.expenses().length }} gider · {{ finance.deductibleVatTl() | number: '1.0-0' }} ₺ KDV mahsubu
          </p>
        </div>

        <div class="odv-card border-violet-200/80 p-5 dark:border-violet-900/50">
          <div class="flex items-center justify-between">
            <span class="odv-eyebrow text-violet-600 dark:text-violet-300">Net Klinik Kârı</span>
            <span
              class="grid size-9 place-items-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
            >
              <span class="material-symbols-rounded !text-xl">account_balance_wallet</span>
            </span>
          </div>
          <strong
            class="tabular mt-2 block text-2xl font-extrabold text-violet-700 dark:text-violet-300"
          >
            {{ finance.netClinicProfitTl() | number: '1.0-0' }} ₺
          </strong>
          <p class="mt-1 text-xs text-slate-500">
            KDV Hariç Vergi Matrahı: {{ finance.taxableNetIncomeTl() | number: '1.0-0' }} ₺
          </p>
        </div>
      </section>

      <!-- Sekme Navigasyonu -->
      <div class="odv-card flex flex-wrap items-center justify-between gap-3 p-2.5">
        <div class="odv-segment" role="group" aria-label="Finans modülleri">
          <button
            type="button"
            class="odv-segment-item"
            data-testid="tab-links"
            [attr.aria-pressed]="activeTab() === 'links'"
            (click)="activeTab.set('links')"
          >
            <span class="material-symbols-rounded !text-[18px]">add_link</span>
            <span>Online Ödeme Linki</span>
          </button>
          <button
            type="button"
            class="odv-segment-item"
            data-testid="tab-packages"
            [attr.aria-pressed]="activeTab() === 'packages'"
            (click)="activeTab.set('packages')"
          >
            <span class="material-symbols-rounded !text-[18px]">inventory_2</span>
            <span>Klinik Paket Tanımları</span>
            <span class="tabular text-xs text-slate-400">({{ finance.packages().length }})</span>
          </button>
          <button
            type="button"
            class="odv-segment-item"
            data-testid="tab-history"
            [attr.aria-pressed]="activeTab() === 'history'"
            (click)="activeTab.set('history')"
          >
            <span class="material-symbols-rounded !text-[18px]">history_edu</span>
            <span>Ödeme Geçmişi</span>
            <span class="tabular text-xs text-slate-400">({{ finance.payments().length }})</span>
          </button>
          <button
            type="button"
            class="odv-segment-item"
            data-testid="tab-accounting"
            [attr.aria-pressed]="activeTab() === 'accounting'"
            (click)="activeTab.set('accounting')"
          >
            <span class="material-symbols-rounded !text-[18px]">request_quote</span>
            <span>Muhasebe, e-SMM & Vergi</span>
            @if (finance.uninvoicedPaidPayments().length > 0) {
              <span class="rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                {{ finance.uninvoicedPaidPayments().length }}
              </span>
            }
          </button>
          <button
            type="button"
            class="odv-segment-item"
            data-testid="tab-ledger"
            [attr.aria-pressed]="activeTab() === 'ledger'"
            (click)="activeTab.set('ledger')"
          >
            <span class="material-symbols-rounded !text-[18px]">account_balance</span>
            <span>Gelir & Gider Defteri</span>
          </button>
        </div>

        <a
          routerLink="/billing"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-violet-600 hover:underline dark:text-violet-300"
        >
          <span class="material-symbols-rounded !text-base">verified</span>
          MainAPI PayTR & GİB e-Belge Aktif
        </a>
      </div>

      <!-- TAB 1: ONLINE ÖDEME LİNKİ HAZIRLA -->
      @if (activeTab() === 'links') {
        <div class="grid gap-6 xl:grid-cols-12">
          <!-- Sol Form: Link Oluşturucu -->
          <section class="odv-card space-y-5 p-6 xl:col-span-7">
            <div class="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <span class="odv-eyebrow">PayLink Stüdyosu</span>
                <h2 class="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Danışan İçin Online Ödeme Linki Oluştur
                </h2>
                <p class="mt-0.5 text-xs text-slate-500">
                  Hazırladığınız linki WhatsApp, SMS veya Danışan Portalı sohbetinden tek tıkla gönderebilirsiniz.
                </p>
              </div>
              <span class="odv-badge odv-tone-primary">3D Secure</span>
            </div>

            <!-- Hazır Paket Şablonları -->
            <div>
              <div class="mb-2 flex items-center justify-between gap-2">
                <span class="odv-label !mb-0">Klinik Hizmet Paketi Seçin</span>
                <button
                  type="button"
                  class="text-xs font-bold text-violet-600 hover:underline dark:text-violet-300"
                  (click)="activeTab.set('packages')"
                >
                  + Paketleri & Fiyatları Yönet
                </button>
              </div>
              <div class="grid gap-2 sm:grid-cols-2">
                @for (preset of finance.packages(); track preset.id) {
                  <button
                    type="button"
                    class="flex flex-col items-start rounded-xl border p-3 text-start transition"
                    [class.border-violet-500]="selectedPresetId() === preset.id"
                    [class.bg-violet-50]="selectedPresetId() === preset.id"
                    [class.dark:bg-violet-950/30]="selectedPresetId() === preset.id"
                    [class.border-slate-200]="selectedPresetId() !== preset.id"
                    [class.dark:border-slate-800]="selectedPresetId() !== preset.id"
                    (click)="applyPreset(preset)"
                  >
                    <div class="flex w-full items-center justify-between gap-2">
                      <strong class="line-clamp-1 text-xs font-bold text-slate-900 dark:text-white">
                        {{ preset.title }}
                      </strong>
                      <span class="tabular shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[11px] font-extrabold text-violet-700 dark:bg-violet-900/50 dark:text-violet-200">
                        {{ preset.amountTl | number: '1.0-0' }} ₺
                      </span>
                    </div>
                    <span class="mt-1 line-clamp-1 text-[11px] text-slate-500">
                      {{ preset.sessions }} seans · {{ preset.defaultInstallments === 1 ? 'Tek çekim' : preset.defaultInstallments + ' taksit' }}
                    </span>
                  </button>
                }
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div class="block sm:col-span-2">
                <span class="odv-label">Danışan Seçin *</span>
                @if (store.clientViews().length > 0) {
                  <select
                    class="odv-input"
                    aria-label="Danışan Seçin"
                    data-testid="paylink-client-select"
                    [value]="effectiveLinkClientId()"
                    (change)="onSelectClient($any($event.target).value)"
                  >
                    @for (v of store.clientViews(); track v.client.id) {
                      <option [value]="v.client.id">
                        {{ v.fullName }} ({{ v.client.phone }} · {{ v.client.email }})
                      </option>
                    }
                  </select>
                } @else {
                  <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
                    <span class="text-amber-800 dark:text-amber-200">
                      Sistemde henüz kayıtlı danışanınız bulunmuyor. Ödeme linki üretmek için önce danışan ekleyin.
                    </span>
                    <button
                      type="button"
                      class="odv-btn-primary !min-h-8 !px-3 text-xs"
                      (click)="qa.open('client-new')"
                    >
                      <span class="material-symbols-rounded !text-sm">person_add</span>
                      Yeni Danışan Ekle
                    </button>
                  </div>
                }
              </div>

              <label class="block sm:col-span-2">
                <span class="odv-label">Paket / Hizmet Başlığı *</span>
                <input
                  type="text"
                  class="odv-input"
                  data-testid="paylink-title-input"
                  [value]="linkTitle()"
                  (input)="linkTitle.set($any($event.target).value)"
                  placeholder="Örn. 4 Haftalık Online Diyet & InBody Takip Paketi"
                />
              </label>

              <label class="block">
                <span class="odv-label">Tahsilat Tutarı (₺) *</span>
                <input
                  type="number"
                  min="50"
                  step="50"
                  class="odv-input tabular font-bold"
                  data-testid="paylink-amount-input"
                  [value]="linkAmountTl()"
                  (input)="linkAmountTl.set(+$any($event.target).value || 0)"
                />
              </label>

              <label class="block">
                <span class="odv-label">Kredi Kartı Taksit İzni</span>
                <select
                  class="odv-input"
                  [value]="linkInstallments()"
                  (change)="linkInstallments.set(+$any($event.target).value === 3 ? 3 : +$any($event.target).value === 6 ? 6 : 1)"
                >
                  <option [value]="1">Tek Çekim (Peşin)</option>
                  <option [value]="3">3 Taksite Kadar</option>
                  <option [value]="6">6 Taksite Kadar</option>
                </select>
              </label>

              <label class="block">
                <span class="odv-label">Son Ödeme Tarihi (Vade)</span>
                <input
                  type="date"
                  class="odv-input tabular"
                  [value]="linkDueDate()"
                  (input)="linkDueDate.set($any($event.target).value)"
                />
              </label>

              <label class="block">
                <span class="odv-label">Danışan Notu / Açıklama</span>
                <input
                  type="text"
                  class="odv-input"
                  [value]="linkNote()"
                  (input)="linkNote.set($any($event.target).value)"
                  placeholder="Örn. Faz 2 beslenme programı başlangıç ödemesi"
                />
              </label>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div class="text-xs text-slate-500">
                Seçili danışan:
                <strong class="text-slate-800 dark:text-slate-200">{{ selectedClientView()?.fullName }}</strong>
                · Tutar:
                <strong class="tabular text-violet-700 dark:text-violet-300">{{ linkAmountTl() | number: '1.0-0' }} ₺</strong>
              </div>
              <button
                type="button"
                class="odv-btn-primary"
                data-testid="generate-paylink-btn"
                (click)="generatePaymentLink()"
              >
                <span class="material-symbols-rounded !text-lg">bolt</span>
                Online Ödeme Linki Oluştur
              </button>
            </div>
          </section>

          <!-- Sağ Panel: Oluşturulan Link Kartı & Aktif Linkler -->
          <section class="space-y-5 xl:col-span-5">
            @if (activeLinkRecord(); as active) {
              <div
                class="odv-card border-2 border-violet-500/80 bg-gradient-to-br from-violet-50/70 via-white to-emerald-50/40 p-6 dark:border-violet-500/50 dark:from-violet-950/30 dark:via-slate-900 dark:to-emerald-950/20"
                data-testid="generated-paylink-card"
              >
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <span class="odv-badge odv-tone-primary">Hazır Online Ödeme Linki</span>
                    <h3 class="mt-2 text-base font-extrabold text-slate-900 dark:text-white">
                      {{ active.clientName }} · {{ active.amountTl | number: '1.0-0' }} ₺
                    </h3>
                    <p class="text-xs text-slate-500">{{ active.title }}</p>
                  </div>
                  <span class="tabular rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                    {{ active.token }}
                  </span>
                </div>

                <!-- Kopyalanabilir URL Kutusu -->
                <div class="mt-4 flex items-center gap-2 rounded-xl border border-violet-200 bg-white p-2.5 dark:border-violet-800 dark:bg-slate-950">
                  <span class="material-symbols-rounded !text-lg text-violet-600">link</span>
                  <code class="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {{ finance.paymentUrlFor(active.token) }}
                  </code>
                  <button
                    type="button"
                    class="odv-btn-soft !min-h-8 !px-3 text-xs font-bold"
                    (click)="copyPaymentLink(active)"
                  >
                    <span class="material-symbols-rounded !text-sm">content_copy</span>
                    Kopyala
                  </button>
                </div>

                <!-- Hızlı Gönderim & Önizleme Aksiyonları -->
                <div class="mt-4 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    class="odv-btn-primary !min-h-10 justify-center text-xs"
                    data-testid="send-paylink-portal-btn"
                    (click)="sendLinkToPortalChat(active)"
                  >
                    <span class="material-symbols-rounded !text-base">send</span>
                    Danışan Portalına Gönder
                  </button>
                  <a
                    [href]="whatsAppShareUrl(active)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="odv-btn-secondary !min-h-10 justify-center text-xs"
                  >
                    <span class="material-symbols-rounded !text-base text-emerald-600">chat</span>
                    WhatsApp ile Gönder
                  </a>
                  <a
                    [routerLink]="['/pay', active.token]"
                    class="odv-btn-soft !min-h-10 justify-center text-xs"
                  >
                    <span class="material-symbols-rounded !text-base">open_in_new</span>
                    Ödeme Ekranını Aç
                  </a>
                  @if (active.status !== 'paid') {
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-10 justify-center text-xs text-emerald-700 dark:text-emerald-300"
                      (click)="confirmPaid(active)"
                    >
                      <span class="material-symbols-rounded !text-base">check_circle</span>
                      Tahsil Edildi İşaretle
                    </button>
                  }
                </div>
              </div>
            }

            <!-- Bekleyen Aktif Ödeme Linkleri Listesi -->
            <div class="odv-card p-5">
              <div class="mb-3 flex items-center justify-between">
                <div>
                  <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">
                    Açık Ödeme Linkleri ({{ pendingLinks().length }})
                  </h3>
                  <p class="text-xs text-slate-500">Danışan ödemesi bekleyen aktif bağlantılar</p>
                </div>
              </div>

              <ul class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (item of pendingLinks(); track item.id) {
                  <li class="py-3 first:pt-0 last:pb-0">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2">
                          <strong class="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {{ item.clientName }}
                          </strong>
                          <span
                            class="odv-badge"
                            [class.odv-tone-warning]="item.status === 'pending'"
                            [class.odv-tone-danger]="item.status === 'overdue'"
                          >
                            {{ item.status === 'overdue' ? 'Gecikmiş' : 'Bekliyor' }}
                          </span>
                        </div>
                        <p class="truncate text-xs text-slate-500">{{ item.title }}</p>
                        <p class="mt-1 text-[11px] text-slate-400">
                          Kod: <strong class="tabular">{{ item.token }}</strong> · Vade:
                          {{ item.dueDate | date: 'd MMM y' }}
                        </p>
                      </div>
                      <div class="text-end">
                        <strong class="tabular block text-sm font-extrabold text-slate-900 dark:text-white">
                          {{ item.amountTl | number: '1.0-0' }} ₺
                        </strong>
                        <span class="text-[11px] text-slate-400">
                          {{ item.installments === 1 ? 'Tek çekim' : item.installments + ' taksit' }}
                        </span>
                      </div>
                    </div>
                    <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-7 !px-2.5 text-[11px]"
                        (click)="selectedLinkToken.set(item.token); copyPaymentLink(item)"
                      >
                        <span class="material-symbols-rounded !text-sm">content_copy</span>Linki Kopyala
                      </button>
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-7 !px-2.5 text-[11px]"
                        (click)="sendLinkToPortalChat(item)"
                      >
                        <span class="material-symbols-rounded !text-sm">notifications_active</span>Portala Hatırlat
                      </button>
                      <a
                        [routerLink]="['/pay', item.token]"
                        class="odv-btn-soft !min-h-7 !px-2.5 text-[11px]"
                      >
                        <span class="material-symbols-rounded !text-sm">open_in_new</span>Ödeme Sayfası
                      </a>
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-7 !px-2.5 text-[11px] text-emerald-700 dark:text-emerald-300"
                        (click)="confirmPaid(item)"
                      >
                        <span class="material-symbols-rounded !text-sm">done_all</span>Tahsil Et
                      </button>
                    </div>
                  </li>
                } @empty {
                  <li class="py-6 text-center text-xs text-slate-500">
                    Bekleyen açık ödeme linki bulunmuyor.
                  </li>
                }
              </ul>
            </div>
          </section>
        </div>
      }

      <!-- TAB 1.5: KLİNİK PAKET & FİYAT TANIMLARI -->
      @if (activeTab() === 'packages') {
        <div class="grid gap-6 xl:grid-cols-12" data-testid="clinic-packages-studio">
          <!-- Sol: Yeni Paket Tanımla / Düzenle Formu -->
          <section class="odv-card space-y-4 p-6 xl:col-span-5">
            <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <span class="odv-eyebrow">İşletme & Diyetisyen Fiyatlandırma</span>
                <h2 class="text-base font-extrabold text-slate-900 dark:text-white">
                  {{ pkgEditId() ? 'Klinik Paketini Düzenle' : 'Yeni Klinik Hizmet Paketi Tanımla' }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-500">
                  Tanımladığınız paketler "Yeni Danışan Ekle" modalında ve online ödeme linki ekranında otomatik listelenir.
                </p>
              </div>
              @if (pkgEditId()) {
                <button
                  type="button"
                  class="odv-btn-ghost !min-h-8 text-xs"
                  (click)="resetPackageForm()"
                >
                  Yeni Moda Geç
                </button>
              }
            </div>

            <label class="block">
              <span class="odv-label">Paket Adı *</span>
              <input
                type="text"
                class="odv-input"
                data-testid="pkg-title-input"
                [value]="pkgTitle()"
                (input)="pkgTitle.set($any($event.target).value)"
                placeholder="Örn. 8 Haftalık Online Diyet & InBody Paketi"
              />
            </label>

            <div class="grid gap-3 sm:grid-cols-3">
              <label class="block">
                <span class="odv-label">Paket Ücreti (₺) *</span>
                <input
                  type="number"
                  min="50"
                  step="50"
                  class="odv-input tabular font-bold"
                  data-testid="pkg-amount-input"
                  [value]="pkgAmountTl()"
                  (input)="pkgAmountTl.set(+$any($event.target).value || 0)"
                />
              </label>

              <label class="block">
                <span class="odv-label">Seans Sayısı *</span>
                <input
                  type="number"
                  min="1"
                  max="52"
                  class="odv-input tabular"
                  data-testid="pkg-sessions-input"
                  [value]="pkgSessions()"
                  (input)="pkgSessions.set(+$any($event.target).value || 1)"
                />
              </label>

              <label class="block">
                <span class="odv-label">Taksit İzni</span>
                <select
                  class="odv-input"
                  [value]="pkgInstallments()"
                  (change)="pkgInstallments.set(+$any($event.target).value === 3 ? 3 : +$any($event.target).value === 6 ? 6 : 1)"
                >
                  <option [value]="1">Tek Çekim</option>
                  <option [value]="3">3 Taksit</option>
                  <option [value]="6">6 Taksit</option>
                </select>
              </label>
            </div>

            <label class="block">
              <span class="odv-label">Paket İçeriği / Kapsam Açıklaması</span>
              <textarea
                class="odv-input min-h-20 text-xs"
                [value]="pkgDescription()"
                (input)="pkgDescription.set($any($event.target).value)"
                placeholder="Haftalık tartı ve BIA analizi, kişiye özel beslenme listesi, 7/24 portal mesajlaşma…"
              ></textarea>
            </label>

            <button
              type="button"
              class="odv-btn-primary w-full justify-center"
              data-testid="save-clinic-package-btn"
              (click)="saveClinicPackage()"
            >
              <span class="material-symbols-rounded !text-lg">save</span>
              {{ pkgEditId() ? 'Paket Değişikliklerini Kaydet' : 'Klinik Paketini Kaydet' }}
            </button>
          </section>

          <!-- Sağ: Tanımlı Klinik Paketleri Listesi -->
          <section class="odv-card p-6 xl:col-span-7">
            <div class="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                  Tanımlı Klinik Paketleri ({{ finance.packages().length }})
                </h3>
                <p class="text-xs text-slate-500">
                  Danışan kaydında ve tahsilat linklerinde kullanılan aktif paketleriniz
                </p>
              </div>
            </div>

            <ul class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (pkg of finance.packages(); track pkg.id) {
                <li class="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <strong class="text-sm font-extrabold text-slate-900 dark:text-white">
                        {{ pkg.title }}
                      </strong>
                      <span class="odv-badge odv-tone-info">{{ pkg.sessions }} Seans</span>
                      <span class="odv-badge odv-tone-neutral">
                        {{ pkg.defaultInstallments === 1 ? 'Tek Çekim' : pkg.defaultInstallments + ' Taksit' }}
                      </span>
                    </div>
                    <p class="mt-1 text-xs text-slate-500">{{ pkg.description }}</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <strong class="tabular text-base font-black text-violet-700 dark:text-violet-300">
                      {{ pkg.amountTl | number: '1.0-0' }} ₺
                    </strong>
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-8 !px-2.5 text-xs"
                      (click)="editClinicPackage(pkg)"
                    >
                      <span class="material-symbols-rounded !text-sm">edit</span>Düzenle
                    </button>
                    <button
                      type="button"
                      class="odv-btn-ghost !min-h-8 !px-2 text-slate-400 hover:text-rose-600"
                      title="Paketi sil"
                      (click)="removeClinicPackage(pkg.id)"
                    >
                      <span class="material-symbols-rounded !text-base">delete</span>
                    </button>
                  </div>
                </li>
              }
            </ul>
          </section>
        </div>
      }

      <!-- TAB 2: DANIŞAN ÖDEME GEÇMİŞİ & MANUEL TAHSİLAT -->
      @if (activeTab() === 'history') {
        <div class="space-y-4">
          @if (manualModalOpen()) {
            <section class="odv-card border-emerald-300 p-5 dark:border-emerald-800/70">
              <div class="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <span class="odv-eyebrow text-emerald-600">Hızlı Kasa Kaydı</span>
                  <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                    Manuel Tahsilat Kaydet (POS / Havale-EFT / Nakit)
                  </h3>
                </div>
                <button type="button" class="odv-btn-ghost !min-h-8" (click)="manualModalOpen.set(false)">
                  Kapat
                </button>
              </div>
              <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label class="block">
                  <span class="odv-label">Danışan</span>
                  <select
                    class="odv-input"
                    [value]="manualClientId()"
                    (change)="manualClientId.set($any($event.target).value)"
                  >
                    @for (v of store.clientViews(); track v.client.id) {
                      <option [value]="v.client.id">{{ v.fullName }}</option>
                    }
                  </select>
                </label>
                <label class="block lg:col-span-2">
                  <span class="odv-label">Hizmet / Paket Açıklaması</span>
                  <input
                    type="text"
                    class="odv-input"
                    [value]="manualTitle()"
                    (input)="manualTitle.set($any($event.target).value)"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Tutar (₺)</span>
                  <input
                    type="number"
                    min="50"
                    class="odv-input tabular font-bold"
                    [value]="manualAmountTl()"
                    (input)="manualAmountTl.set(+$any($event.target).value || 0)"
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Ödeme Yöntemi</span>
                  <select
                    class="odv-input"
                    [value]="manualMethod()"
                    (change)="manualMethod.set($any($event.target).value)"
                  >
                    <option value="card_pos">Klinik POS / Kredi Kartı</option>
                    <option value="bank_transfer">Havale / EFT (FAST)</option>
                    <option value="cash">Nakit Tahsilat</option>
                  </select>
                </label>
              </div>
              <div class="mt-4 flex justify-end gap-2">
                <button type="button" class="odv-btn-primary" (click)="saveManualPayment()">
                  <span class="material-symbols-rounded !text-base">task_alt</span>
                  Tahsilatı ve E-Makbuzu Kaydet
                </button>
              </div>
            </section>
          }

          <!-- Filtre Araç Çubuğu -->
          <div class="odv-card flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
            <label class="relative flex-1">
              <span class="sr-only">Ödeme geçmişinde ara</span>
              <span
                class="material-symbols-rounded pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400"
                >search</span
              >
              <input
                type="search"
                class="odv-input ps-10"
                placeholder="Danışan adı, makbuz no (#FTR), e-SMM no (SMM2026) veya link kodu ara…"
                [value]="historyQuery()"
                (input)="historyQuery.set($any($event.target).value)"
              />
            </label>
            <div class="flex flex-wrap items-center gap-2">
              <select
                class="odv-input !w-auto !py-2"
                aria-label="Danışan filtresi"
                [value]="historyClientFilter()"
                (change)="historyClientFilter.set($any($event.target).value)"
              >
                <option value="all">Tüm danışanlar</option>
                @for (v of store.clientViews(); track v.client.id) {
                  <option [value]="v.client.id">{{ v.fullName }}</option>
                }
              </select>

              <div class="odv-segment" role="group" aria-label="Ödeme durumu">
                <button
                  type="button"
                  class="odv-segment-item"
                  [attr.aria-pressed]="historyStatusFilter() === 'all'"
                  (click)="historyStatusFilter.set('all')"
                >
                  Tümü
                </button>
                <button
                  type="button"
                  class="odv-segment-item"
                  [attr.aria-pressed]="historyStatusFilter() === 'paid'"
                  (click)="historyStatusFilter.set('paid')"
                >
                  Tahsil Edildi
                </button>
                <button
                  type="button"
                  class="odv-segment-item"
                  [attr.aria-pressed]="historyStatusFilter() === 'pending'"
                  (click)="historyStatusFilter.set('pending')"
                >
                  Bekleyen Link
                </button>
                <button
                  type="button"
                  class="odv-segment-item"
                  [attr.aria-pressed]="historyStatusFilter() === 'overdue'"
                  (click)="historyStatusFilter.set('overdue')"
                >
                  Gecikmiş
                </button>
              </div>
            </div>
          </div>

          <!-- Seçili Makbuz / Dekont Önizlemesi -->
          @if (selectedReceipt(); as rec) {
            <section class="odv-card border-violet-300 bg-slate-50/70 p-5 dark:border-violet-800 dark:bg-slate-900/80">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span class="odv-badge odv-tone-positive">
                    {{ rec.gibDocNo ? taxDocTypeLabels[rec.taxDocType ?? 'e_smm'] : 'Elektronik Tahsilat Dekontu' }}
                  </span>
                  <h3 class="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                    {{ rec.gibDocNo ?? rec.receiptNo ?? rec.token }} · {{ rec.clientName }}
                  </h3>
                  <p class="text-xs text-slate-500">
                    {{ rec.title }} · {{ methodLabels[rec.method] }} ·
                    {{ rec.installments === 1 ? 'Tek Çekim' : rec.installments + ' Taksit' }} · KDV %{{ rec.vatRate ?? 10 }}
                  </p>
                </div>
                <div class="text-end">
                  <strong class="tabular text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {{ rec.amountTl | number: '1.0-0' }} ₺
                  </strong>
                  <span class="block text-xs text-slate-400">
                    Ödeme tarihi: {{ (rec.paidAt ?? rec.createdAt) | date: 'd MMMM y' }}
                  </span>
                </div>
              </div>
              <div class="mt-3 flex justify-end gap-2">
                @if (!rec.gibDocNo && rec.status === 'paid') {
                  <button
                    type="button"
                    class="odv-btn-primary !min-h-8 text-xs"
                    (click)="openTaxIssuerFor(rec)"
                  >
                    <span class="material-symbols-rounded !text-sm">request_quote</span>
                    Resmi e-SMM / e-Arşiv Kes
                  </button>
                }
                <button type="button" class="odv-btn-ghost !min-h-8 text-xs" (click)="selectedReceipt.set(null)">
                  Kapat
                </button>
              </div>
            </section>
          }

          <!-- Danışan Ödeme Geçmişi Listesi -->
          <div class="odv-card overflow-hidden" data-testid="payment-history-table">
            <div
              class="hidden grid-cols-12 items-center gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 lg:grid dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div class="col-span-3">Danışan & Hizmet Paketi</div>
              <div class="col-span-2">Yöntem & e-Belge</div>
              <div class="col-span-2">Tarih / Vade</div>
              <div class="col-span-2">Durum</div>
              <div class="col-span-1 text-end">Tutar</div>
              <div class="col-span-2 text-end">İşlemler</div>
            </div>

            <ul class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (p of filteredPayments(); track p.id) {
                <li
                  class="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/60 lg:grid lg:grid-cols-12 lg:items-center lg:gap-4 dark:hover:bg-slate-800/30"
                >
                  <div class="flex min-w-0 items-center gap-3 lg:col-span-3">
                    <app-avatar [name]="p.clientName" />
                    <div class="min-w-0 flex-1">
                      <strong class="block truncate text-sm font-bold text-slate-900 dark:text-white">
                        {{ p.clientName }}
                      </strong>
                      <span class="block truncate text-xs text-slate-500">{{ p.title }}</span>
                    </div>
                  </div>

                  <div class="text-xs lg:col-span-2">
                    <span class="font-semibold text-slate-700 dark:text-slate-200">
                      {{ methodLabels[p.method] }}
                    </span>
                    <span class="tabular block text-[11px] text-slate-400">
                      {{ p.gibDocNo ?? p.receiptNo ?? p.token }} ·
                      {{ p.installments === 1 ? 'Tek çekim' : p.installments + ' taksit' }}
                    </span>
                  </div>

                  <div class="text-xs text-slate-500 lg:col-span-2">
                    @if (p.paidAt) {
                      <span class="block font-medium text-emerald-700 dark:text-emerald-300">
                        Ödendi: {{ p.paidAt | date: 'd MMM y' }}
                      </span>
                    } @else {
                      <span class="block">Oluşturma: {{ p.createdAt | date: 'd MMM y' }}</span>
                      <span class="block text-[11px] text-slate-400">
                        Vade: {{ p.dueDate | date: 'd MMM y' }}
                      </span>
                    }
                  </div>

                  <div class="lg:col-span-2">
                    <span
                      class="odv-badge"
                      [class.odv-tone-positive]="p.status === 'paid'"
                      [class.odv-tone-warning]="p.status === 'pending'"
                      [class.odv-tone-danger]="p.status === 'overdue'"
                      [class.odv-tone-neutral]="p.status === 'cancelled'"
                    >
                      {{ statusLabels[p.status] }}
                    </span>
                  </div>

                  <div class="lg:col-span-1 lg:text-end">
                    <strong class="tabular text-sm font-extrabold text-slate-900 dark:text-white">
                      {{ p.amountTl | number: '1.0-0' }} ₺
                    </strong>
                  </div>

                  <div class="flex flex-wrap items-center justify-end gap-1.5 lg:col-span-2">
                    @if (p.status === 'paid') {
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-8 !px-2.5 text-xs"
                        (click)="selectedReceipt.set(p)"
                      >
                        <span class="material-symbols-rounded !text-sm">receipt</span>
                        {{ p.gibDocNo ? 'e-SMM' : 'Dekont' }}
                      </button>
                      @if (!p.gibDocNo) {
                        <button
                          type="button"
                          class="odv-btn-soft !min-h-8 !px-2.5 text-xs text-violet-700 dark:text-violet-300"
                          (click)="openTaxIssuerFor(p)"
                        >
                          <span class="material-symbols-rounded !text-sm">request_quote</span>
                          Makbuz Kes
                        </button>
                      }
                    } @else {
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-8 !px-2.5 text-xs"
                        title="Ödeme linkini kopyala"
                        (click)="copyPaymentLink(p)"
                      >
                        <span class="material-symbols-rounded !text-sm">content_copy</span>
                        Link
                      </button>
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-8 !px-2.5 text-xs text-emerald-700 dark:text-emerald-300"
                        title="Tahsil edildi olarak işaretle"
                        (click)="confirmPaid(p)"
                      >
                        <span class="material-symbols-rounded !text-sm">check</span>
                        Tahsil Et
                      </button>
                    }
                  </div>
                </li>
              } @empty {
                <li class="py-10 text-center text-sm text-slate-500">
                  Seçili filtreye uygun ödeme kaydı bulunamadı.
                </li>
              }
            </ul>
          </div>
        </div>
      }

      <!-- TAB 3: MUHASEBE, GİB e-SMM / e-ARŞİV, KDV & CARİ HESAPLAR -->
      @if (activeTab() === 'accounting') {
        <div class="space-y-6" data-testid="accounting-studio">
          <!-- KDV, Stopaj & Vergi Beyanname Özeti -->
          <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Vergi ve KDV özeti">
            <div class="odv-card p-5">
              <span class="odv-eyebrow">Hesaplanan KDV (Tahsilat)</span>
              <strong class="tabular mt-2 block text-2xl font-extrabold text-slate-900 dark:text-white">
                {{ finance.collectedVatTl() | number: '1.0-0' }} ₺
              </strong>
              <span class="mt-1 block text-xs text-slate-500">
                Sağlık & Beslenme (%10) / Kurumsal (%20)
              </span>
            </div>

            <div class="odv-card p-5">
              <span class="odv-eyebrow">İndirilecek KDV (Giderler)</span>
              <strong class="tabular mt-2 block text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {{ finance.deductibleVatTl() | number: '1.0-0' }} ₺
              </strong>
              <span class="mt-1 block text-xs text-slate-500">
                Faturalı klinik giderlerinden mahsup
              </span>
            </div>

            <div class="odv-card p-5">
              <span class="odv-eyebrow">
                {{ finance.netPayableVatTl() >= 0 ? 'Ödenecek Net KDV' : 'Devreden KDV Alacağı' }}
              </span>
              <strong
                class="tabular mt-2 block text-2xl font-extrabold"
                [class.text-amber-600]="finance.netPayableVatTl() > 0"
                [class.text-emerald-600]="finance.netPayableVatTl() <= 0"
              >
                {{ (finance.netPayableVatTl() >= 0 ? finance.netPayableVatTl() : -finance.netPayableVatTl()) | number: '1.0-0' }} ₺
              </strong>
              <span class="mt-1 block text-xs text-slate-500">
                Hesaplanan KDV − İndirilecek KDV
              </span>
            </div>

            <div class="odv-card p-5">
              <span class="odv-eyebrow">GV Stopaj & Vergi Matrahı</span>
              <strong class="tabular mt-2 block text-2xl font-extrabold text-violet-700 dark:text-violet-300">
                {{ finance.taxableNetIncomeTl() | number: '1.0-0' }} ₺
              </strong>
              <span class="mt-1 block text-xs text-slate-500">
                Kesilen GV Stopajı: {{ finance.totalWithholdingTl() | number: '1.0-0' }} ₺
              </span>
            </div>
          </section>

          <div class="grid gap-6 xl:grid-cols-12">
            <!-- Sol: GİB e-SMM (Serbest Meslek Makbuzu) & e-Arşiv Fatura Kesim Stüdyosu -->
            <section class="odv-card space-y-4 p-6 xl:col-span-6">
              <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <span class="odv-eyebrow">GİB Elektronik Belge Stüdyosu</span>
                  <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                    e-SMM (Serbest Meslek Makbuzu) / e-Arşiv Fatura Kes
                  </h3>
                  <p class="text-xs text-slate-500">
                    Tahsil edilen danışan ödemeleri için KDV ve Stopaj hesaplayarak resmi makbuz oluşturun.
                  </p>
                </div>
                <span class="odv-badge odv-tone-info">GİB Uyumlu</span>
              </div>

              <div class="grid gap-3 sm:grid-cols-2">
                <label class="block sm:col-span-2">
                  <span class="odv-label">Tahsil Edilen İşlem Seçin *</span>
                  <select
                    class="odv-input"
                    data-testid="tax-payment-select"
                    [value]="effectiveTaxTargetId()"
                    (change)="taxTargetPaymentId.set($any($event.target).value)"
                  >
                    @for (p of paidPayments(); track p.id) {
                      <option [value]="p.id">
                        {{ p.clientName }} — {{ p.title }} ({{ p.amountTl | number: '1.0-0' }} ₺)
                        {{ p.gibDocNo ? ' · [' + p.gibDocNo + ']' : ' · [Makbuz Bekliyor]' }}
                      </option>
                    } @empty {
                      <option value="">Henüz tahsil edilmiş ödeme bulunmuyor</option>
                    }
                  </select>
                </label>

                <label class="block">
                  <span class="odv-label">Resmi Belge Türü</span>
                  <select
                    class="odv-input"
                    [value]="taxDocType()"
                    (change)="taxDocType.set($any($event.target).value)"
                  >
                    <option value="e_smm">e-SMM (Serbest Meslek Makbuzu)</option>
                    <option value="e_arsiv">e-Arşiv Fatura</option>
                    <option value="e_fatura">e-Fatura (Kurumsal Şirket)</option>
                  </select>
                </label>

                <label class="block">
                  <span class="odv-label">T.C. Kimlik No veya VKN</span>
                  <input
                    type="text"
                    maxlength="11"
                    class="odv-input tabular"
                    [value]="taxIdOrTckn()"
                    (input)="taxIdOrTckn.set($any($event.target).value)"
                    placeholder="TCKN veya VKN girin"
                  />
                </label>

                <label class="block">
                  <span class="odv-label">KDV Oranı (%)</span>
                  <select
                    class="odv-input"
                    [value]="taxVatRate()"
                    (change)="onVatRateChange(+$any($event.target).value)"
                  >
                    <option [value]="10">%10 — Sağlık & Beslenme Hizmeti</option>
                    <option [value]="20">%20 — Genel / Kurumsal Eğitim</option>
                    <option [value]="0">%0 — KDV İstisna</option>
                  </select>
                </label>

                <label class="block">
                  <span class="odv-label">GV Stopaj Oranı (%)</span>
                  <select
                    class="odv-input"
                    [value]="taxWithholdingRate()"
                    (change)="taxWithholdingRate.set(+$any($event.target).value === 20 ? 20 : 0)"
                  >
                    <option [value]="0">%0 — Bireysel Danışan (Stopajsız)</option>
                    <option [value]="20">%20 — Kurumsal / Şirket (Stopajlı)</option>
                  </select>
                </label>
              </div>

              <!-- Canlı Vergi Hesaplama Kutusu -->
              @if (selectedTaxBreakdown(); as brk) {
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <span class="block text-[10px] font-bold uppercase text-slate-400">KDV Hariç Brüt</span>
                      <strong class="tabular text-sm font-extrabold text-slate-800 dark:text-slate-100">
                        {{ brk.baseAmountTl | number: '1.0-0' }} ₺
                      </strong>
                    </div>
                    <div>
                      <span class="block text-[10px] font-bold uppercase text-slate-400">
                        Hesaplanan KDV (%{{ taxVatRate() }})
                      </span>
                      <strong class="tabular text-sm font-extrabold text-violet-700 dark:text-violet-300">
                        +{{ brk.vatTl | number: '1.0-0' }} ₺
                      </strong>
                    </div>
                    <div>
                      <span class="block text-[10px] font-bold uppercase text-slate-400">
                        GV Stopaj (%{{ taxWithholdingRate() }})
                      </span>
                      <strong class="tabular text-sm font-extrabold text-amber-600">
                        −{{ brk.withholdingTl | number: '1.0-0' }} ₺
                      </strong>
                    </div>
                    <div>
                      <span class="block text-[10px] font-bold uppercase text-slate-400">Tahsil Edilen Toplam</span>
                      <strong class="tabular text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                        {{ brk.totalTl | number: '1.0-0' }} ₺
                      </strong>
                    </div>
                  </div>
                </div>
              }

              <div class="flex justify-end">
                <button
                  type="button"
                  class="odv-btn-primary"
                  data-testid="issue-tax-doc-btn"
                  (click)="issueOfficialTaxDoc()"
                >
                  <span class="material-symbols-rounded !text-lg">verified</span>
                  Resmi {{ taxDocTypeLabels[taxDocType()] }} Kes
                </button>
              </div>
            </section>

            <!-- Sağ: Kesilen Resmi e-SMM / e-Arşiv Belgeleri Listesi -->
            <section class="odv-card p-6 xl:col-span-6">
              <div class="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                    Kesilen e-SMM & e-Arşiv Belgeleri ({{ finance.issuedTaxDocuments().length }})
                  </h3>
                  <p class="text-xs text-slate-500">GİB numaralı resmi elektronik makbuz ve faturalar</p>
                </div>
                <button
                  type="button"
                  class="odv-btn-soft !min-h-8 !px-3 text-xs"
                  (click)="downloadAccountantCsv()"
                >
                  <span class="material-symbols-rounded !text-sm">table_view</span>
                  Excel / CSV İndir
                </button>
              </div>

              <ul class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (doc of finance.issuedTaxDocuments(); track doc.id) {
                  <li class="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2">
                        <strong class="tabular text-xs font-extrabold text-violet-700 dark:text-violet-300">
                          {{ doc.gibDocNo }}
                        </strong>
                        <span class="odv-badge odv-tone-positive">
                          {{ taxDocTypeLabels[doc.taxDocType ?? 'e_smm'] }}
                        </span>
                      </div>
                      <p class="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                        {{ doc.clientName }} · <span class="font-normal text-slate-500">{{ doc.title }}</span>
                      </p>
                      <span class="block text-[11px] text-slate-400">
                        {{ doc.taxIdOrTckn ? 'TCKN/VKN: ' + doc.taxIdOrTckn + ' · ' : '' }}KDV %{{ doc.vatRate ?? 10 }} ·
                        Tarih: {{ (doc.paidAt ?? doc.createdAt) | date: 'd MMM y' }}
                      </span>
                    </div>
                    <div class="text-end">
                      <strong class="tabular block text-sm font-extrabold text-slate-900 dark:text-white">
                        {{ doc.amountTl | number: '1.0-0' }} ₺
                      </strong>
                      <button
                        type="button"
                        class="mt-1 text-xs font-semibold text-violet-600 hover:underline dark:text-violet-300"
                        (click)="selectedReceipt.set(doc); activeTab.set('history')"
                      >
                        e-Belge Önizle →
                      </button>
                    </div>
                  </li>
                } @empty {
                  <li class="py-6 text-center text-xs text-slate-500">
                    Henüz kesilmiş resmi e-SMM veya e-Arşiv belgesi bulunmuyor.
                  </li>
                }
              </ul>
            </section>
          </div>

          <!-- Danışan Cari Hesap Ekstreleri Tablosu -->
          <section class="odv-card overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5 dark:border-slate-800">
              <div>
                <span class="odv-eyebrow">Cari Muhasebe Takibi</span>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                  Danışan Cari Hesap Ekstreleri (Borç / Alacak / Bakiye)
                </h3>
              </div>
            </div>

            <div
              class="hidden grid-cols-12 items-center gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 lg:grid dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div class="col-span-4">Danışan Cari Hesabı</div>
              <div class="col-span-2 text-end">Toplam Tahakkuk (Borç)</div>
              <div class="col-span-2 text-end">Tahsil Edilen (Alacak)</div>
              <div class="col-span-2 text-end">Kalan Cari Bakiye</div>
              <div class="col-span-2 text-end">Resmi Belge & Ekstre</div>
            </div>

            <ul class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (cari of finance.clientCariAccounts(); track cari.clientId) {
                <li
                  class="flex flex-col gap-3 px-5 py-3.5 lg:grid lg:grid-cols-12 lg:items-center lg:gap-4"
                >
                  <div class="flex items-center gap-3 lg:col-span-4">
                    <app-avatar [name]="cari.clientName" />
                    <div class="min-w-0 flex-1">
                      <strong class="block truncate text-sm font-bold text-slate-900 dark:text-white">
                        {{ cari.clientName }}
                      </strong>
                      <span class="block truncate text-xs text-slate-400">
                        {{ cari.clientEmail }} · Son işlem: {{ cari.lastTransactionDate | date: 'd MMM y' }}
                      </span>
                    </div>
                  </div>

                  <div class="tabular text-sm font-semibold text-slate-700 lg:col-span-2 lg:text-end dark:text-slate-200">
                    {{ cari.totalBilledTl | number: '1.0-0' }} ₺
                  </div>

                  <div class="tabular text-sm font-bold text-emerald-600 lg:col-span-2 lg:text-end dark:text-emerald-400">
                    {{ cari.totalPaidTl | number: '1.0-0' }} ₺
                  </div>

                  <div class="lg:col-span-2 lg:text-end">
                    @if (cari.remainingBalanceTl > 0) {
                      <span class="odv-badge odv-tone-warning tabular">
                        {{ cari.remainingBalanceTl | number: '1.0-0' }} ₺ Açık
                      </span>
                    } @else {
                      <span class="odv-badge odv-tone-positive">Borcu Yok (0 ₺)</span>
                    }
                  </div>

                  <div class="flex items-center justify-end gap-2 lg:col-span-2">
                    <span class="text-xs text-slate-400">{{ cari.issuedDocCount }} e-Belge</span>
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-7 !px-2.5 text-xs"
                      (click)="openClientLedger(cari.clientId)"
                    >
                      Ekstre Gör
                    </button>
                  </div>
                </li>
              } @empty {
                <li class="py-8 text-center text-xs text-slate-500">
                  Sistemde henüz kayıtlı danışan bulunmuyor. Danışan eklediğinizde cari hesapları burada listelenir.
                </li>
              }
            </ul>
          </section>
        </div>
      }

      <!-- TAB 4: DİYETİSYEN GELİR & GİDER DEFTERİ -->
      @if (activeTab() === 'ledger') {
        <div class="grid gap-6 xl:grid-cols-12">
          <!-- Yeni Gider Ekleme Formu -->
          <section class="odv-card space-y-4 p-6 xl:col-span-5">
            <div>
              <span class="odv-eyebrow">Klinik Muhasebe</span>
              <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                Faturalı Klinik Gideri Kaydet
              </h3>
              <p class="text-xs text-slate-500">
                Kira, cihaz bakımı, dijital reklam, SMM vergi ve asistan giderlerini KDV oranıyla kaydedin.
              </p>
            </div>

            <label class="block">
              <span class="odv-label">Gider Başlığı *</span>
              <input
                type="text"
                class="odv-input"
                [value]="expenseTitle()"
                (input)="expenseTitle.set($any($event.target).value)"
                placeholder="Örn. Nisan ayı klinik kira ödemesi"
              />
            </label>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="odv-label">Kategori</span>
                <select
                  class="odv-input"
                  [value]="expenseCategory()"
                  (change)="expenseCategory.set($any($event.target).value)"
                >
                  @for (cat of expenseCategories; track cat[0]) {
                    <option [value]="cat[0]">{{ cat[1] }}</option>
                  }
                </select>
              </label>

              <label class="block">
                <span class="odv-label">Tutar (KDV Dahil · ₺) *</span>
                <input
                  type="number"
                  min="10"
                  class="odv-input tabular font-bold"
                  [value]="expenseAmountTl()"
                  (input)="expenseAmountTl.set(+$any($event.target).value || 0)"
                />
              </label>

              <label class="block">
                <span class="odv-label">İndirilecek KDV Oranı</span>
                <select
                  class="odv-input"
                  [value]="expenseVatRate()"
                  (change)="onExpenseVatChange(+$any($event.target).value)"
                >
                  <option [value]="20">%20 Genel KDV</option>
                  <option [value]="10">%10 İndirimli KDV</option>
                  <option [value]="0">%0 KDV'siz (Fiş/Vergi)</option>
                </select>
              </label>

              <label class="block">
                <span class="odv-label">İşlem Tarihi</span>
                <input
                  type="date"
                  class="odv-input tabular"
                  [value]="expenseDate()"
                  (input)="expenseDate.set($any($event.target).value)"
                />
              </label>
            </div>

            <label class="block">
              <span class="odv-label">Tedarikçi / Kurum & Fatura No</span>
              <input
                type="text"
                class="odv-input"
                [value]="expenseSupplier()"
                (input)="expenseSupplier.set($any($event.target).value)"
                placeholder="Örn. Nişantaşı Sağlık Plaza Yönetimi"
              />
            </label>

            <button
              type="button"
              class="odv-btn-primary w-full justify-center"
              (click)="saveExpense()"
            >
              <span class="material-symbols-rounded !text-lg">add_card</span>
              Klinik Giderini ve KDV Mahsubunu Kaydet
            </button>
          </section>

          <!-- Gider Listesi ve Nakit Akışı Özeti -->
          <section class="odv-card p-6 xl:col-span-7">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                  Klinik Gider Kalemleri & Kasa Dengesi
                </h3>
                <p class="text-xs text-slate-500">
                  Toplam Gelir: {{ finance.totalCollectedTl() | number: '1.0-0' }} ₺ · Toplam Gider:
                  {{ finance.totalExpensesTl() | number: '1.0-0' }} ₺ (İndirilecek KDV:
                  {{ finance.deductibleVatTl() | number: '1.0-0' }} ₺)
                </p>
              </div>
              <span class="odv-badge odv-tone-positive">
                Net: {{ finance.netClinicProfitTl() | number: '1.0-0' }} ₺
              </span>
            </div>

            <ul class="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              @for (e of finance.expenses(); track e.id) {
                <li class="flex items-center justify-between gap-3 py-3">
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <strong class="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {{ e.title }}
                      </strong>
                      <span class="odv-badge odv-tone-neutral">
                        {{ expenseCategoryLabels[e.category] }}
                      </span>
                      <span class="text-[11px] font-semibold text-slate-400">
                        KDV %{{ e.vatRate ?? 20 }}
                      </span>
                    </div>
                    <span class="block text-xs text-slate-400">
                      {{ e.date | date: 'd MMM y' }} · {{ e.invoiceNo ?? e.id }} · {{ e.supplier ?? e.note }}
                    </span>
                  </div>
                  <div class="flex items-center gap-3">
                    <strong class="tabular text-sm font-extrabold text-rose-600 dark:text-rose-400">
                      −{{ e.amountTl | number: '1.0-0' }} ₺
                    </strong>
                    <button
                      type="button"
                      class="odv-btn-ghost !min-h-8 !px-2 text-slate-400 hover:text-rose-600"
                      title="Gideri sil"
                      (click)="removeExpense(e.id)"
                    >
                      <span class="material-symbols-rounded !text-base">delete</span>
                    </button>
                  </div>
                </li>
              }
            </ul>
          </section>
        </div>
      }
    </div>
  `,
})
export class FinancePage implements OnInit {
  readonly store = inject(DietStore);
  readonly finance = inject(FinanceStore);
  readonly qa = inject(QuickActions);
  private readonly portal = inject(PortalStore);
  private readonly notify = inject(Notify);

  /** Query parameter `?client=` pre-selects the client in the payment link builder. */
  readonly client = input<string | undefined>('');

  readonly statusLabels = PAYMENT_STATUS_LABELS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;
  readonly taxDocTypeLabels = TAX_DOC_TYPE_LABELS;
  readonly expenseCategoryLabels = EXPENSE_CATEGORY_LABELS;
  readonly expenseCategories = Object.entries(EXPENSE_CATEGORY_LABELS) as [
    ExpenseCategory,
    string,
  ][];

  readonly activeTab = signal<FinanceTab>('links');

  // Online Payment Link Generator signals (dynamically resolved from live DietStore clients)
  readonly selectedPresetId = signal<string>(SERVICE_PACKAGE_PRESETS[0].id);
  readonly linkClientId = signal<string>('');
  readonly linkTitle = signal<string>(SERVICE_PACKAGE_PRESETS[0].title);
  readonly linkAmountTl = signal<number>(SERVICE_PACKAGE_PRESETS[0].amountTl);
  readonly linkInstallments = signal<1 | 3 | 6>(SERVICE_PACKAGE_PRESETS[0].defaultInstallments);
  readonly linkDueDate = signal<string>(isoDate(new Date()));
  readonly linkNote = signal<string>('');
  readonly selectedLinkToken = signal<string | null>(null);

  // Payment History filters & Manual Payment signals
  readonly historyQuery = signal<string>('');
  readonly historyClientFilter = signal<string>('all');
  readonly historyStatusFilter = signal<PaymentLinkStatus | 'all'>('all');
  readonly manualModalOpen = signal<boolean>(false);
  readonly manualClientId = signal<string>('');
  readonly manualTitle = signal<string>(SERVICE_PACKAGE_PRESETS[0].title);
  readonly manualAmountTl = signal<number>(SERVICE_PACKAGE_PRESETS[0].amountTl);
  readonly manualMethod = signal<PaymentMethod>('card_pos');
  readonly selectedReceipt = signal<ClientPaymentRecord | null>(null);

  // Accounting & e-SMM / e-Archive signals (no hardcoded IDs or TCKN)
  readonly taxTargetPaymentId = signal<string>('');
  readonly taxDocType = signal<TaxDocumentType>('e_smm');
  readonly taxVatRate = signal<VatRate>(10);
  readonly taxWithholdingRate = signal<WithholdingRate>(0);
  readonly taxIdOrTckn = signal<string>('');

  // Clinic Expense signals
  readonly expenseTitle = signal<string>('');
  readonly expenseCategory = signal<ExpenseCategory>('rent');
  readonly expenseAmountTl = signal<number>(0);
  readonly expenseVatRate = signal<VatRate>(20);
  readonly expenseSupplier = signal<string>('');
  readonly expenseDate = signal<string>(isoDate(new Date()));

  // Clinic Package Definition signals
  readonly pkgEditId = signal<string | null>(null);
  readonly pkgTitle = signal<string>('');
  readonly pkgAmountTl = signal<number>(4500);
  readonly pkgSessions = signal<number>(4);
  readonly pkgInstallments = signal<1 | 3 | 6>(1);
  readonly pkgDescription = signal<string>('');

  readonly effectiveLinkClientId = computed(() => {
    const chosen = this.linkClientId();
    const views = this.store.clientViews();
    if (chosen && views.some((v) => v.client.id === chosen)) return chosen;
    return views[0]?.client.id ?? '';
  });

  readonly selectedClientView = computed(() => {
    const id = this.effectiveLinkClientId();
    return this.store.clientViews().find((v) => v.client.id === id) ?? null;
  });

  readonly pendingLinks = computed(() =>
    this.finance
      .payments()
      .filter((p) => p.status === 'pending' || p.status === 'overdue'),
  );

  readonly paidPayments = computed(() =>
    this.finance.payments().filter((p) => p.status === 'paid'),
  );

  readonly effectiveTaxTargetId = computed(() => {
    const chosen = this.taxTargetPaymentId();
    const list = this.paidPayments();
    if (chosen && list.some((p) => p.id === chosen)) return chosen;
    return this.finance.uninvoicedPaidPayments()[0]?.id ?? list[0]?.id ?? '';
  });

  readonly selectedTaxTarget = computed(() => {
    const id = this.effectiveTaxTargetId();
    return this.paidPayments().find((p) => p.id === id) ?? null;
  });

  readonly selectedTaxBreakdown = computed(() => {
    const target = this.selectedTaxTarget();
    if (!target) return null;
    return calculateTaxBreakdown(target.amountTl, this.taxVatRate(), this.taxWithholdingRate());
  });

  readonly activeLinkRecord = computed(() => {
    const token = this.selectedLinkToken();
    if (token) {
      const found = this.finance.paymentByToken(token);
      if (found) return found;
    }
    return this.pendingLinks()[0] ?? this.finance.payments()[0] ?? null;
  });

  readonly filteredPayments = computed(() => {
    const q = this.historyQuery().trim().toLocaleLowerCase('tr');
    const clientFilter = this.historyClientFilter();
    const statusFilter = this.historyStatusFilter();

    return this.finance.payments().filter((p) => {
      if (clientFilter !== 'all' && p.clientId !== clientFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return `${p.clientName} ${p.title} ${p.token} ${p.receiptNo ?? ''} ${p.gibDocNo ?? ''}`
        .toLocaleLowerCase('tr')
        .includes(q);
    });
  });

  ngOnInit(): void {
    const preselectedClient = this.client();
    if (preselectedClient && this.store.view(preselectedClient)) {
      this.linkClientId.set(preselectedClient);
      this.manualClientId.set(preselectedClient);
      this.historyClientFilter.set(preselectedClient);
    } else {
      const firstId = this.store.clientViews()[0]?.client.id;
      if (firstId) {
        this.linkClientId.set(firstId);
        this.manualClientId.set(firstId);
      }
    }
    const uninvoiced = this.finance.uninvoicedPaidPayments()[0] ?? this.paidPayments()[0];
    if (uninvoiced) {
      this.taxTargetPaymentId.set(uninvoiced.id);
    }
  }

  onSelectClient(clientId: string): void {
    this.linkClientId.set(clientId);
  }

  onVatRateChange(rate: number): void {
    this.taxVatRate.set(rate === 20 ? 20 : rate === 0 ? 0 : 10);
  }

  onExpenseVatChange(rate: number): void {
    this.expenseVatRate.set(rate === 10 ? 10 : rate === 0 ? 0 : 20);
  }

  applyPreset(preset: ServicePackagePreset): void {
    this.selectedPresetId.set(preset.id);
    this.linkTitle.set(preset.title);
    this.linkAmountTl.set(preset.amountTl);
    this.linkInstallments.set(preset.defaultInstallments);
  }

  generatePaymentLink(): void {
    const view = this.selectedClientView();
    if (!view) {
      this.notify.warning('Danışan seçilmedi', 'Lütfen ödeme linki için bir danışan seçin.');
      return;
    }
    if (!this.linkTitle().trim() || this.linkAmountTl() < 50) {
      this.notify.warning('Geçersiz tutar veya başlık', 'En az 50 ₺ tutar ve paket adı girin.');
      return;
    }

    const record = this.finance.createPaymentLink({
      clientId: view.client.id,
      clientName: view.fullName,
      clientEmail: view.client.email,
      clientPhone: view.client.phone,
      title: this.linkTitle(),
      amountTl: this.linkAmountTl(),
      installments: this.linkInstallments(),
      dueDate: this.linkDueDate(),
      note: this.linkNote(),
    });

    this.selectedLinkToken.set(record.token);
    this.linkNote.set('');
    this.notify.success(
      'Online ödeme linki hazır',
      `${view.fullName} için ${record.amountTl} ₺ tutarında (${record.token}) ödeme bağlantısı üretildi.`,
    );
  }

  async copyPaymentLink(record: ClientPaymentRecord): Promise<void> {
    const url = this.finance.paymentUrlFor(record.token);
    try {
      await navigator.clipboard?.writeText(url);
    } catch {}
    this.notify.success('Ödeme linki kopyalandı', url);
  }

  sendLinkToPortalChat(record: ClientPaymentRecord): void {
    const url = this.finance.paymentUrlFor(record.token);
    const installmentText =
      record.installments === 1 ? 'Tek çekim' : `${record.installments} taksit imkânıyla`;
    const body = `Merhaba ${record.clientName}, "${record.title}" (${record.amountTl} ₺ · ${installmentText}) için güvenli online ödeme bağlantınız hazır: ${url}`;
    this.portal.sendMessage(record.clientId, 'dietitian', 'Uzm. Diyetisyen', body);
    this.notify.success(
      'Ödeme linki danışan portalına gönderildi',
      `${record.clientName} danışan portalı mesaj ekranında ödeme linkini görebilir.`,
    );
  }

  whatsAppShareUrl(record: ClientPaymentRecord): string {
    const url = this.finance.paymentUrlFor(record.token);
    const phoneDigits = record.clientPhone.replace(/\D/g, '');
    const msg = `Merhaba ${record.clientName}, ${record.title} (${record.amountTl} TL) için güvenli 3D Secure online ödeme linkiniz: ${url}`;
    return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`;
  }

  confirmPaid(record: ClientPaymentRecord): void {
    const updated = this.finance.markAsPaid(record.id);
    if (updated) {
      this.notify.success(
        'Tahsilat onaylandı',
        `${updated.clientName} (${updated.amountTl} ₺) ödemesi ${updated.receiptNo} makbuz numarasıyla işlendi.`,
      );
    }
  }

  openTaxIssuerFor(record: ClientPaymentRecord): void {
    this.taxTargetPaymentId.set(record.id);
    this.taxDocType.set(record.taxDocType ?? 'e_smm');
    this.taxVatRate.set(record.vatRate ?? 10);
    this.taxWithholdingRate.set(record.withholdingRate ?? 0);
    this.taxIdOrTckn.set(record.taxIdOrTckn ?? '');
    this.activeTab.set('accounting');
  }

  issueOfficialTaxDoc(): void {
    const target = this.selectedTaxTarget();
    if (!target) {
      this.notify.warning('İşlem seçilmedi', 'Makbuz kesmek için tahsil edilmiş bir işlem seçin.');
      return;
    }
    const issued = this.finance.issueTaxDocument(target.id, {
      docType: this.taxDocType(),
      vatRate: this.taxVatRate(),
      withholdingRate: this.taxWithholdingRate(),
      taxIdOrTckn: this.taxIdOrTckn(),
    });
    if (issued) {
      this.notify.success(
        'Resmi e-Belge oluşturuldu',
        `${issued.clientName} adına ${issued.gibDocNo} numaralı ${TAX_DOC_TYPE_LABELS[this.taxDocType()]} kesildi.`,
      );
    }
  }

  openClientLedger(clientId: string): void {
    this.historyClientFilter.set(clientId);
    this.historyStatusFilter.set('all');
    this.activeTab.set('history');
  }

  downloadAccountantCsv(): void {
    const csv = this.finance.exportAccountantCsv();
    try {
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `odivon-muhasebe-paketi-${isoDate(new Date())}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {}
    this.notify.success(
      'Mali müşavir paketi indirildi',
      'Gelir, e-SMM/e-Arşiv, KDV ve gider kayıtları CSV olarak dışa aktarıldı.',
    );
  }

  openManualModal(): void {
    this.activeTab.set('history');
    this.manualModalOpen.set(true);
  }

  saveManualPayment(): void {
    const targetClientId = this.manualClientId() || this.effectiveLinkClientId();
    const view = this.store.view(targetClientId);
    if (!view || this.manualAmountTl() < 50) {
      this.notify.warning('Eksik bilgi', 'Lütfen geçerli bir danışan ve tutar girin.');
      return;
    }
    const created = this.finance.recordManualPayment({
      clientId: view.client.id,
      clientName: view.fullName,
      clientEmail: view.client.email,
      clientPhone: view.client.phone,
      title: this.manualTitle(),
      amountTl: this.manualAmountTl(),
      method: this.manualMethod(),
    });
    this.manualModalOpen.set(false);
    this.selectedReceipt.set(created);
    this.notify.success(
      'Manuel tahsilat ve e-SMM kaydedildi',
      `${created.clientName} için ${created.gibDocNo ?? created.receiptNo} numaralı makbuz oluşturuldu.`,
    );
  }

  saveExpense(): void {
    if (!this.expenseTitle().trim() || this.expenseAmountTl() <= 0) {
      this.notify.warning('Geçersiz gider', 'Lütfen gider başlığı ve tutar girin.');
      return;
    }
    this.finance.addExpense({
      title: this.expenseTitle(),
      category: this.expenseCategory(),
      amountTl: this.expenseAmountTl(),
      vatRate: this.expenseVatRate(),
      supplier: this.expenseSupplier(),
      date: this.expenseDate(),
    });
    this.expenseTitle.set('');
    this.expenseSupplier.set('');
    this.notify.success('Klinik gideri ve İndirilecek KDV kaydedildi');
  }

  async removeExpense(id: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Gider kaydı silinsin mi?',
      text: 'Bu gider kaydı kasa geçmişinden kaldırılacak.',
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    this.finance.deleteExpense(id);
    this.notify.info('Gider kaydı silindi');
  }

  saveClinicPackage(): void {
    if (!this.pkgTitle().trim() || this.pkgAmountTl() < 50) {
      this.notify.warning('Eksik paket bilgisi', 'Lütfen paket adı ve en az 50 ₺ ücret girin.');
      return;
    }
    const saved = this.finance.savePackage({
      id: this.pkgEditId() ?? undefined,
      title: this.pkgTitle(),
      amountTl: this.pkgAmountTl(),
      sessions: this.pkgSessions(),
      defaultInstallments: this.pkgInstallments(),
      description: this.pkgDescription(),
    });
    this.resetPackageForm();
    this.notify.success(
      'Klinik paketi kaydedildi',
      `${saved.title} (${saved.sessions} seans · ${saved.amountTl} ₺) danışan ekleme ve ödeme ekranlarında aktif.`,
    );
  }

  editClinicPackage(pkg: ServicePackagePreset): void {
    this.pkgEditId.set(pkg.id);
    this.pkgTitle.set(pkg.title);
    this.pkgAmountTl.set(pkg.amountTl);
    this.pkgSessions.set(pkg.sessions);
    this.pkgInstallments.set(pkg.defaultInstallments);
    this.pkgDescription.set(pkg.description);
  }

  resetPackageForm(): void {
    this.pkgEditId.set(null);
    this.pkgTitle.set('');
    this.pkgAmountTl.set(4500);
    this.pkgSessions.set(4);
    this.pkgInstallments.set(1);
    this.pkgDescription.set('');
  }

  async removeClinicPackage(id: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Hizmet paketi kaldırılsın mı?',
      text: 'Bu hizmet paketi şablonu listeden silinecek.',
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    this.finance.deletePackage(id);
    if (this.pkgEditId() === id) this.resetPackageForm();
    this.notify.info('Hizmet paketi kaldırıldı');
  }
}
