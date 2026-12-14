import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { BookingNewClient, EngageStore } from '../../core/data/engage-store';
import { Notify } from '../../core/notify/notify';
import { DOMAIN_RE, isClinicDomain, normalizeDomain } from '../../core/site/clinic-domain';
import { CHANNEL_LABELS, ConsultationChannel, Sex } from '../../domain/diet.models';
import {
  BOOKING_STATUS_LABELS,
  Booking,
  ClinicSite,
  ORDER_STATUS_LABELS,
  POST_TYPE_LABELS,
  PostType,
  SitePost,
  SiteService,
  WEEKDAY_SHORT,
  imageFileToDataUrl,
} from '../../domain/engage.models';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';
import { CustomDomainCard } from './custom-domain-card';
import { PaymentKeysCard } from './payment-keys-card';

type Tab = 'settings' | 'bookings' | 'posts' | 'sales' | 'branches';

interface PostDraft {
  id?: string;
  type: PostType;
  title: string;
  summary: string;
  body: string;
  image: string | null;
  beforeImage: string | null;
  afterImage: string | null;
  kcal: number | null;
  prepMinutes: number | null;
  published: boolean;
}

function emptyPost(): PostDraft {
  return {
    type: 'blog',
    title: '',
    summary: '',
    body: '',
    image: null,
    beforeImage: null,
    afterImage: null,
    kcal: null,
    prepMinutes: null,
    published: true,
  };
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** Turkish-aware slug: "Arslan Beslenme Kliniği" → "arslan-beslenme-klinigi". */
export function toSlug(text: string): string {
  const map: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
    â: 'a',
    î: 'i',
    û: 'u',
  };
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (ch) => map[ch] ?? ch)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Clinic website: public page with online booking, services, package / gift voucher sales,
 * blog, recipes and before-after gallery. Bookings and orders made on the public page are
 * confirmed here.
 */
@Component({
  selector: 'app-site-page',
  imports: [PageHeader, EmptyState, DatePipe, DecimalPipe, PaymentKeysCard, CustomDomainCard],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Büyüme"
        title="Klinik web sitesi"
        description="Kliniğinize özel tanıtım sayfası: online randevu, hizmetler, paket ve hediye çeki satışı, blog, tarifler ve önce/sonra galerisi."
      >
        @if (publicUrl(); as url) {
          <a actions class="odv-btn-secondary" [href]="url" target="_blank" rel="noopener">
            <span class="material-symbols-rounded !text-base" aria-hidden="true">open_in_new</span>
            Siteyi aç
          </a>
        }
      </app-page-header>

      @if (engage.error()) {
        <p
          class="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {{ engage.error() }} Bazı veriler gösterilemiyor olabilir.
        </p>
      }

      @if (publicUrl(); as url) {
        <div class="odv-card flex flex-wrap items-center gap-3 p-4 text-sm">
          <span class="material-symbols-rounded text-emerald-600" aria-hidden="true">public</span>
          <span class="min-w-0 flex-1">
            <strong class="block">Siteniz yayında</strong>
            <span class="block truncate text-xs text-slate-500">{{ url }}</span>
          </span>
          <button type="button" class="odv-btn-secondary !px-2.5 !text-xs" (click)="copy(url)">
            Bağlantıyı kopyala
          </button>
        </div>
      }

      <div class="odv-segment flex-wrap" role="group" aria-label="Bölüm">
        @for (t of tabs; track t.key) {
          <button
            type="button"
            class="odv-segment-item"
            [attr.aria-pressed]="tab() === t.key"
            (click)="tab.set(t.key)"
          >
            {{ t.label }}
            @if (t.count(); as n) {
              <span class="tabular text-violet-600">{{ n }}</span>
            }
          </button>
        }
      </div>

      @switch (tab()) {
        @case ('settings') {
          <form class="space-y-6" (submit)="saveSettings($event)">
            <section class="odv-card space-y-4 p-5">
              <h2 class="text-sm font-bold">Genel</h2>
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  [checked]="draft().enabled"
                  (change)="patch({ enabled: check($event) })"
                />
                Siteyi yayınla
              </label>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block text-xs font-semibold"
                  >Klinik adı
                  <input
                    class="odv-input mt-1"
                    required
                    [value]="draft().title"
                    (input)="patchTitle(val($event))"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Site adresi (kısa ad)
                  <span class="mt-1 flex items-center gap-1">
                    <span class="text-slate-500">/k/</span>
                    <input
                      class="odv-input"
                      required
                      [value]="draft().slug"
                      (input)="patch({ slug: toSlug(val($event)) })"
                      aria-describedby="slug-hint"
                    />
                  </span>
                  <span id="slug-hint" class="mt-1 block font-normal text-slate-500"
                    >Küçük harf, rakam ve tire; 3-40 karakter.</span
                  >
                </label>
                @if (engage.remote()) {
                  <div class="space-y-2 sm:col-span-2">
                    <label class="block text-xs font-semibold"
                      >Kendi alan adınız (isteğe bağlı)
                      <input
                        class="odv-input mt-1"
                        placeholder="www.klinikadi.com"
                        autocomplete="off"
                        [value]="draft().customDomain"
                        (input)="patch({ customDomain: val($event) })"
                        aria-describedby="domain-hint"
                      />
                      <span id="domain-hint" class="mt-1 block font-normal text-slate-500"
                        >Siteniz /k/ adresinin yanında bu alan adında da açılır. Kaydettikten sonra
                        DNS adımları aşağıda görünür.</span
                      >
                    </label>
                    <app-custom-domain-card [domain]="engage.site().customDomain" />
                  </div>
                }
                <label class="block text-xs font-semibold"
                  >Diyetisyen adı
                  <input
                    class="odv-input mt-1"
                    [value]="draft().dietitianName"
                    (input)="patch({ dietitianName: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Unvan / eğitim
                  <input
                    class="odv-input mt-1"
                    [value]="draft().credentials"
                    (input)="patch({ credentials: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold sm:col-span-2"
                  >Slogan
                  <input
                    class="odv-input mt-1"
                    [value]="draft().tagline"
                    (input)="patch({ tagline: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold sm:col-span-2"
                  >Hakkımızda
                  <textarea
                    class="odv-input mt-1 min-h-24"
                    [value]="draft().about"
                    (input)="patch({ about: val($event) })"
                  ></textarea>
                </label>
                <label class="block text-xs font-semibold"
                  >Telefon
                  <input
                    class="odv-input mt-1"
                    type="tel"
                    [value]="draft().phone"
                    (input)="patch({ phone: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >WhatsApp (90 ile)
                  <input
                    class="odv-input mt-1"
                    inputmode="numeric"
                    [value]="draft().whatsapp"
                    (input)="patch({ whatsapp: val($event).replace(nonDigit, '') })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >E-posta
                  <input
                    class="odv-input mt-1"
                    type="email"
                    [value]="draft().email"
                    (input)="patch({ email: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Instagram kullanıcı adı
                  <input
                    class="odv-input mt-1"
                    [value]="draft().instagram"
                    (input)="patch({ instagram: val($event).replace('@', '') })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Şehir
                  <input
                    class="odv-input mt-1"
                    [value]="draft().city"
                    (input)="patch({ city: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Adres
                  <input
                    class="odv-input mt-1"
                    [value]="draft().address"
                    (input)="patch({ address: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Google Haritalar bağlantısı
                  <input
                    class="odv-input mt-1"
                    type="url"
                    [value]="draft().mapsUrl"
                    (input)="patch({ mapsUrl: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Google yorum bağlantısı
                  <input
                    class="odv-input mt-1"
                    type="url"
                    [value]="draft().googleReviewUrl"
                    (input)="patch({ googleReviewUrl: val($event) })"
                  />
                  <span class="mt-1 block font-normal text-slate-500"
                    >Memnuniyet anketinde 4-5 yıldız veren danışana gösterilir.</span
                  >
                </label>
                <label class="block text-xs font-semibold"
                  >Ana renk
                  <input
                    class="odv-input mt-1 h-10"
                    type="color"
                    [value]="draft().primaryColor"
                    (input)="patch({ primaryColor: val($event) })"
                  />
                </label>
              </div>
            </section>

            <section class="odv-card space-y-4 p-5">
              <h2 class="text-sm font-bold">Online randevu</h2>
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  [checked]="draft().bookingEnabled"
                  (change)="patch({ bookingEnabled: check($event) })"
                />
                Sitede online randevu al
              </label>
              <fieldset>
                <legend class="text-xs font-semibold">Çalışma günleri</legend>
                <div class="mt-1 flex flex-wrap gap-1.5">
                  @for (d of dayOrder; track d) {
                    <button
                      type="button"
                      class="odv-btn-secondary !px-2.5 !text-xs"
                      [attr.aria-pressed]="draft().workDays.includes(d)"
                      [class.!bg-violet-600]="draft().workDays.includes(d)"
                      [class.!text-white]="draft().workDays.includes(d)"
                      (click)="toggleWorkDay(d)"
                    >
                      {{ weekdays[d] }}
                    </button>
                  }
                </div>
              </fieldset>
              <div class="grid gap-4 sm:grid-cols-3">
                <label class="block text-xs font-semibold"
                  >Başlangıç
                  <input
                    class="odv-input mt-1"
                    type="time"
                    [value]="draft().workStart"
                    (input)="patch({ workStart: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Bitiş
                  <input
                    class="odv-input mt-1"
                    type="time"
                    [value]="draft().workEnd"
                    (input)="patch({ workEnd: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Randevu aralığı (dk)
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="15"
                    max="180"
                    step="5"
                    [value]="draft().slotMinutes"
                    (input)="patch({ slotMinutes: num($event) ?? 45 })"
                  />
                </label>
              </div>
              <fieldset>
                <legend class="text-xs font-semibold">Görüşme türleri</legend>
                <div class="mt-1 flex flex-wrap gap-3 text-sm">
                  @for (c of channels; track c) {
                    <label class="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        [checked]="draft().channels.includes(c)"
                        (change)="toggleChannel(c)"
                      />
                      {{ channelLabels[c] }}
                    </label>
                  }
                </div>
              </fieldset>
            </section>

            <section class="odv-card space-y-4 p-5">
              <div class="flex items-center justify-between gap-3">
                <h2 class="text-sm font-bold">Hizmetler ve paketler</h2>
                <button
                  type="button"
                  class="odv-btn-secondary !px-2.5 !text-xs"
                  (click)="addService()"
                >
                  Hizmet ekle
                </button>
              </div>
              <ul class="space-y-3">
                @for (s of draft().services; track s.id; let i = $index) {
                  <li
                    class="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-6 dark:border-slate-800"
                  >
                    <label class="block text-xs font-semibold sm:col-span-3"
                      >Ad
                      <input
                        class="odv-input mt-1"
                        [value]="s.title"
                        (input)="patchService(i, { title: val($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >Süre (dk)
                      <input
                        class="odv-input mt-1"
                        type="number"
                        min="10"
                        [value]="s.durationMin"
                        (input)="patchService(i, { durationMin: num($event) ?? 30 })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >Fiyat (₺)
                      <input
                        class="odv-input mt-1"
                        type="number"
                        min="0"
                        [value]="s.priceTl ?? ''"
                        (input)="patchService(i, { priceTl: num($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >Seans
                      <input
                        class="odv-input mt-1"
                        type="number"
                        min="1"
                        [value]="s.sessions ?? ''"
                        (input)="patchService(i, { sessions: num($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold sm:col-span-4"
                      >Açıklama
                      <input
                        class="odv-input mt-1"
                        [value]="s.description"
                        (input)="patchService(i, { description: val($event) })"
                      />
                    </label>
                    <div class="flex items-end gap-2 sm:col-span-2">
                      <label class="flex items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          [checked]="s.sellOnline"
                          (change)="patchService(i, { sellOnline: check($event) })"
                        />
                        Sitede sat
                      </label>
                      <button
                        type="button"
                        class="odv-btn-ghost ms-auto !px-2.5 !text-xs"
                        (click)="removeService(i)"
                      >
                        Kaldır
                      </button>
                    </div>
                  </li>
                }
              </ul>
            </section>

            <section class="odv-card space-y-4 p-5">
              <h2 class="text-sm font-bold">Online satış</h2>
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  [checked]="draft().salesEnabled"
                  (change)="patch({ salesEnabled: check($event) })"
                />
                Sitede paket ve hediye çeki sat
              </label>
              <div class="grid gap-4 sm:grid-cols-3">
                <label class="block text-xs font-semibold"
                  >IBAN
                  <input
                    class="odv-input mt-1"
                    [value]="draft().iban"
                    (input)="patch({ iban: val($event).toUpperCase() })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Banka
                  <input
                    class="odv-input mt-1"
                    [value]="draft().bankName"
                    (input)="patch({ bankName: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Hesap sahibi
                  <input
                    class="odv-input mt-1"
                    [value]="draft().accountHolder"
                    (input)="patch({ accountHolder: val($event) })"
                  />
                </label>
              </div>
              <p class="text-xs text-slate-500">
                Havale/EFT için IBAN girin: alıcı sipariş koduyla havale yapar, ödemeyi "Satışlar"
                sekmesinden onayladığınızda hediye çeki kodu oluşur. Aşağıda iyzico anahtarlarınızı
                girerseniz alıcılar kartla da öder; kartla ödenen siparişler otomatik onaylanır. İkisinden
                biri yeterli.
              </p>
            </section>

            @if (engage.remote()) {
              <app-payment-keys-card />
            }

            <section class="odv-card space-y-4 p-5">
              <h2 class="text-sm font-bold">Onam formu ve sadakat</h2>
              <label class="block text-xs font-semibold"
                >Onam formu başlığı
                <input
                  class="odv-input mt-1"
                  [value]="draft().consentTitle"
                  (input)="patch({ consentTitle: val($event) })"
                />
              </label>
              <label class="block text-xs font-semibold"
                >Onam metni
                <span class="font-normal text-slate-500"
                  >(sürüm {{ draft().consentVersion }}; metni değiştirmek danışanlardan yeniden imza
                  ister)</span
                >
                <textarea
                  class="odv-input mt-1 min-h-28"
                  [value]="draft().consentText"
                  (input)="patch({ consentText: val($event) })"
                ></textarea>
              </label>
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  [checked]="draft().loyalty.enabled"
                  (change)="patchLoyalty({ enabled: check($event) })"
                />
                Sadakat kartı kullan
              </label>
              <div class="grid gap-4 sm:grid-cols-4">
                <label class="block text-xs font-semibold"
                  >Ödül için damga
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="2"
                    max="50"
                    [value]="draft().loyalty.stampsForReward"
                    (input)="patchLoyalty({ stampsForReward: num($event) ?? 10 })"
                  />
                </label>
                <label class="block text-xs font-semibold sm:col-span-3"
                  >Ödül
                  <input
                    class="odv-input mt-1"
                    [value]="draft().loyalty.rewardText"
                    (input)="patchLoyalty({ rewardText: val($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Seans başına puan
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="0"
                    [value]="draft().loyalty.pointsPerConsultation"
                    (input)="patchLoyalty({ pointsPerConsultation: num($event) ?? 0 })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Anket başına puan
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="0"
                    [value]="draft().loyalty.pointsPerSurvey"
                    (input)="patchLoyalty({ pointsPerSurvey: num($event) ?? 0 })"
                  />
                </label>
              </div>
            </section>

            <div class="flex justify-end">
              <button type="submit" class="odv-btn-primary" [disabled]="saving()">
                {{ saving() ? 'Kaydediliyor…' : 'Kaydet' }}
              </button>
            </div>
          </form>
        }

        @case ('bookings') {
          <div class="odv-segment" role="group" aria-label="Randevu filtresi">
            <button
              type="button"
              class="odv-segment-item"
              [attr.aria-pressed]="bookingFilter() === 'pending'"
              (click)="bookingFilter.set('pending')"
            >
              Onay bekleyen
            </button>
            <button
              type="button"
              class="odv-segment-item"
              [attr.aria-pressed]="bookingFilter() === 'all'"
              (click)="bookingFilter.set('all')"
            >
              Tümü
            </button>
          </div>
          @if (bookings().length) {
            <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
              @for (b of bookings(); track b.id) {
                <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span class="material-symbols-rounded text-violet-600" aria-hidden="true"
                    >event_available</span
                  >
                  <span class="min-w-0 flex-1">
                    <strong>{{ b.name }}</strong>
                    <span class="block text-xs text-slate-500">
                      {{ b.date | date: 'd MMM EEE' }} {{ b.time }} · {{ channelLabels[b.channel]
                      }}{{ b.serviceTitle ? ' · ' + b.serviceTitle : '' }} · {{ b.phone }}
                    </span>
                    @if (b.note) {
                      <span class="block text-xs">"{{ b.note }}"</span>
                    }
                  </span>
                  @if (b.status === 'pending') {
                    <button
                      type="button"
                      class="odv-btn-primary !px-2.5 !text-xs"
                      (click)="confirmBooking(b)"
                    >
                      Onayla
                    </button>
                    <button
                      type="button"
                      class="odv-btn-ghost !px-2.5 !text-xs"
                      (click)="setBooking(b.id, 'rejected')"
                    >
                      Reddet
                    </button>
                  } @else {
                    <span class="odv-badge">{{ bookingLabels[b.status] }}</span>
                  }
                  <a
                    class="odv-btn-secondary !px-2.5 !text-xs"
                    [href]="
                      whatsapp(
                        b.phone,
                        'Merhaba ' +
                          b.name +
                          ', ' +
                          b.date +
                          ' ' +
                          b.time +
                          ' randevu talebiniz hakkında yazıyoruz.'
                      )
                    "
                    target="_blank"
                    rel="noopener"
                    >WhatsApp</a
                  >
                  @if (newClientFor() === b.id) {
                    <form
                      class="mt-2 grid w-full gap-3 rounded-xl bg-violet-50 p-3 text-xs sm:grid-cols-5 dark:bg-violet-950/40"
                      (submit)="confirmWithNewClient($event, b.id)"
                    >
                      <p class="sm:col-span-5">
                        <strong>{{ b.name }}</strong> kayıtlı bir danışan değil. Danışan olarak
                        ekleyip görüşmeyi takvime koyalım; ölçümleri ilk görüşmede
                        güncelleyebilirsiniz.
                      </p>
                      <label class="block font-semibold"
                        >Cinsiyet
                        <select
                          class="odv-input mt-1"
                          [value]="newClient().sex"
                          (change)="patchNewClient({ sex: $any(val($event)) })"
                        >
                          <option value="female">Kadın</option>
                          <option value="male">Erkek</option>
                        </select>
                      </label>
                      <label class="block font-semibold"
                        >Boy (cm)
                        <input
                          class="odv-input mt-1"
                          type="number"
                          min="50"
                          max="250"
                          required
                          [value]="newClient().heightCm ?? ''"
                          (input)="patchNewClient({ heightCm: num($event) })"
                        />
                      </label>
                      <label class="block font-semibold"
                        >Kilo (kg)
                        <input
                          class="odv-input mt-1"
                          type="number"
                          min="10"
                          max="400"
                          step="0.1"
                          required
                          [value]="newClient().startWeightKg ?? ''"
                          (input)="patchNewClient({ startWeightKg: num($event) })"
                        />
                      </label>
                      <label class="block font-semibold"
                        >Hedef kilo (kg)
                        <input
                          class="odv-input mt-1"
                          type="number"
                          min="10"
                          max="400"
                          step="0.1"
                          required
                          [value]="newClient().targetWeightKg ?? ''"
                          (input)="patchNewClient({ targetWeightKg: num($event) })"
                        />
                      </label>
                      <div class="flex items-end gap-2">
                        <button
                          type="submit"
                          class="odv-btn-primary !px-2.5 !text-xs"
                          [disabled]="saving()"
                        >
                          Ekle ve onayla
                        </button>
                      </div>
                      <div class="flex flex-wrap gap-2 sm:col-span-5">
                        <button
                          type="button"
                          class="odv-btn-secondary !px-2.5 !text-xs"
                          (click)="setBooking(b.id, 'confirmed')"
                        >
                          Danışan eklemeden onayla
                        </button>
                        <button
                          type="button"
                          class="odv-btn-ghost !px-2.5 !text-xs"
                          (click)="newClientFor.set(null)"
                        >
                          Vazgeç
                        </button>
                      </div>
                    </form>
                  }
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="event_available"
                title="Bekleyen randevu yok"
                body="Sitenizden gelen randevu talepleri burada onayınızı bekler; yeni talepler e-postanıza da gelir. Onayladığınızda kişi kayıtlı değilse danışan olarak eklenir, görüşme takvime düşer ve kişiye e-posta gider."
              />
            </div>
          }
        }

        @case ('posts') {
          <form class="odv-card space-y-4 p-5" (submit)="savePost($event)">
            <h2 class="text-sm font-bold">{{ post().id ? 'İçeriği düzenle' : 'Yeni içerik' }}</h2>
            <div class="odv-segment" role="group" aria-label="İçerik türü">
              @for (t of postTypes; track t) {
                <button
                  type="button"
                  class="odv-segment-item"
                  [attr.aria-pressed]="post().type === t"
                  (click)="patchPost({ type: t })"
                >
                  {{ postLabels[t] }}
                </button>
              }
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block text-xs font-semibold"
                >Başlık
                <input
                  class="odv-input mt-1"
                  required
                  [value]="post().title"
                  (input)="patchPost({ title: val($event) })"
                />
              </label>
              <label class="block text-xs font-semibold"
                >Kısa özet
                <input
                  class="odv-input mt-1"
                  [value]="post().summary"
                  (input)="patchPost({ summary: val($event) })"
                />
              </label>
              @if (post().type === 'recipe') {
                <label class="block text-xs font-semibold"
                  >Kalori (kcal)
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="0"
                    [value]="post().kcal ?? ''"
                    (input)="patchPost({ kcal: num($event) })"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Hazırlık (dk)
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="0"
                    [value]="post().prepMinutes ?? ''"
                    (input)="patchPost({ prepMinutes: num($event) })"
                  />
                </label>
              }
              <label class="block text-xs font-semibold sm:col-span-2"
                >{{
                  post().type === 'recipe'
                    ? 'Malzemeler ve yapılışı'
                    : post().type === 'gallery'
                      ? 'Hikâye (danışan onayıyla)'
                      : 'Yazı'
                }}
                <textarea
                  class="odv-input mt-1 min-h-32"
                  [value]="post().body"
                  (input)="patchPost({ body: val($event) })"
                ></textarea>
              </label>
              @if (post().type === 'gallery') {
                <label class="block text-xs font-semibold"
                  >Önce fotoğrafı
                  <input
                    class="odv-input mt-1"
                    type="file"
                    accept="image/*"
                    (change)="pickImage($event, 'beforeImage')"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Sonra fotoğrafı
                  <input
                    class="odv-input mt-1"
                    type="file"
                    accept="image/*"
                    (change)="pickImage($event, 'afterImage')"
                  />
                </label>
              } @else {
                <label class="block text-xs font-semibold"
                  >Kapak görseli
                  <input
                    class="odv-input mt-1"
                    type="file"
                    accept="image/*"
                    (change)="pickImage($event, 'image')"
                  />
                </label>
              }
            </div>
            <div class="flex flex-wrap gap-3">
              @for (img of previewImages(); track img.label) {
                <figure class="text-center text-xs text-slate-500">
                  <img
                    [src]="img.src"
                    [alt]="img.label"
                    class="h-24 w-32 rounded-lg object-cover"
                  />
                  <figcaption>{{ img.label }}</figcaption>
                </figure>
              }
            </div>
            @if (post().type === 'gallery') {
              <p class="text-xs text-amber-700 dark:text-amber-300">
                Önce/sonra fotoğrafı yayınlamadan önce danışanın yazılı açık rızasını alın (KVKK).
                Yüzü göstermeyen kareler tercih edin.
              </p>
            }
            <div class="flex flex-wrap items-center gap-3">
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  [checked]="post().published"
                  (change)="patchPost({ published: check($event) })"
                />
                Yayınla
              </label>
              <span class="flex-1"></span>
              @if (post().id) {
                <button type="button" class="odv-btn-ghost" (click)="post.set(emptyPost())">
                  Vazgeç
                </button>
              }
              <button type="submit" class="odv-btn-primary" [disabled]="saving()">Kaydet</button>
            </div>
          </form>

          @if (engage.posts().length) {
            <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              @for (p of engage.posts(); track p.id) {
                <li class="odv-card overflow-hidden">
                  @if (p.image || p.afterImage) {
                    <img
                      [src]="p.image || p.afterImage"
                      [alt]="p.title"
                      class="aspect-[16/9] w-full object-cover"
                      loading="lazy"
                    />
                  }
                  <div class="space-y-2 p-4 text-xs">
                    <div class="flex items-center gap-2">
                      <span class="odv-badge">{{ postLabels[p.type] }}</span>
                      @if (!p.published) {
                        <span
                          class="odv-badge bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >Taslak</span
                        >
                      }
                    </div>
                    <strong class="block text-sm">{{ p.title }}</strong>
                    <p class="text-slate-500">{{ p.summary }}</p>
                    <div class="flex gap-2">
                      <button
                        type="button"
                        class="odv-btn-secondary !px-2.5 !text-xs"
                        (click)="editPost(p)"
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        class="odv-btn-ghost !px-2.5 !text-xs"
                        (click)="removePost(p.id)"
                      >
                        Sil
                      </button>
                    </div>
                  </div>
                </li>
              }
            </ul>
          }
        }

        @case ('sales') {
          <section class="space-y-3">
            <h2 class="text-sm font-bold">Siparişler</h2>
            @if (engage.orders().length) {
              <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
                @for (o of engage.orders(); track o.id) {
                  <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                    <span class="material-symbols-rounded text-violet-600" aria-hidden="true">{{
                      o.kind === 'voucher' ? 'redeem' : 'shopping_bag'
                    }}</span>
                    <span class="min-w-0 flex-1">
                      <strong>{{ o.title }}</strong> ·
                      <span class="tabular">₺{{ o.amountTl | number: '1.0-0' }}</span>
                      <span class="block text-xs text-slate-500">
                        {{ o.code }} · {{ o.buyerName }} · {{ o.phone
                        }}{{ o.recipientName ? ' → ' + o.recipientName : '' }} ·
                        {{ o.createdAt | date: 'd MMM HH:mm' }}
                      </span>
                      @if (o.voucherCode) {
                        <span
                          class="block text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                          >Hediye çeki: {{ o.voucherCode }}</span
                        >
                      }
                    </span>
                    @if (o.status === 'awaiting_payment') {
                      <button
                        type="button"
                        class="odv-btn-primary !px-2.5 !text-xs"
                        (click)="setOrder(o.id, 'paid')"
                      >
                        Ödeme geldi
                      </button>
                      <button
                        type="button"
                        class="odv-btn-ghost !px-2.5 !text-xs"
                        (click)="setOrder(o.id, 'cancelled')"
                      >
                        İptal
                      </button>
                    } @else {
                      <span class="odv-badge">{{ orderLabels[o.status] }}</span>
                    }
                  </li>
                }
              </ul>
            } @else {
              <div class="odv-card">
                <app-empty-state
                  icon="shopping_bag"
                  title="Henüz sipariş yok"
                  body="Sitenizden paket ya da hediye çeki satın alındığında sipariş burada ödeme onayınızı bekler."
                />
              </div>
            }
          </section>

          <section class="grid gap-4 lg:grid-cols-2">
            <form class="odv-card space-y-3 p-5" (submit)="createVoucher($event)">
              <h2 class="text-sm font-bold">Hediye çeki oluştur</h2>
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="block text-xs font-semibold"
                  >Tutar (₺)
                  <input
                    class="odv-input mt-1"
                    type="number"
                    min="1"
                    required
                    [value]="voucher().amount ?? ''"
                    (input)="voucher.update((v) => ({ ...v, amount: num($event) }))"
                  />
                </label>
                <label class="block text-xs font-semibold"
                  >Alıcı
                  <input
                    class="odv-input mt-1"
                    [value]="voucher().recipient"
                    (input)="voucher.update((v) => ({ ...v, recipient: val($event) }))"
                  />
                </label>
              </div>
              <button type="submit" class="odv-btn-primary">Oluştur</button>
            </form>
            <form class="odv-card space-y-3 p-5" (submit)="redeem($event)">
              <h2 class="text-sm font-bold">Hediye çeki kullan</h2>
              <label class="block text-xs font-semibold"
                >Kod
                <input
                  class="odv-input mt-1 uppercase"
                  required
                  placeholder="HDY-XXXX-XXXX"
                  [value]="redeemCode()"
                  (input)="redeemCode.set(val($event))"
                />
              </label>
              <button type="submit" class="odv-btn-secondary">Kullanıldı olarak işaretle</button>
            </form>
          </section>

          @if (engage.vouchers().length) {
            <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
              @for (v of engage.vouchers(); track v.id) {
                <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span class="material-symbols-rounded text-emerald-600" aria-hidden="true"
                    >card_giftcard</span
                  >
                  <span class="min-w-0 flex-1">
                    <strong class="tabular">{{ v.code }}</strong> · ₺{{
                      v.amountTl | number: '1.0-0'
                    }}
                    <span class="block text-xs text-slate-500"
                      >{{ v.title }}{{ v.recipientName ? ' · ' + v.recipientName : '' }} ·
                      {{ v.createdAt | date: 'd MMM y' }}</span
                    >
                  </span>
                  <span class="odv-badge">{{
                    v.status === 'active'
                      ? 'Geçerli'
                      : v.status === 'redeemed'
                        ? 'Kullanıldı'
                        : 'İptal'
                  }}</span>
                </li>
              }
            </ul>
          }
        }

        @case ('branches') {
          <form class="odv-card grid gap-3 p-5 sm:grid-cols-4" (submit)="addBranch($event)">
            <h2 class="text-sm font-bold sm:col-span-4">Şube ekle</h2>
            <label class="block text-xs font-semibold"
              >Şube adı
              <input
                class="odv-input mt-1"
                required
                [value]="branch().name"
                (input)="branch.update((b) => ({ ...b, name: val($event) }))"
              />
            </label>
            <label class="block text-xs font-semibold sm:col-span-2"
              >Adres
              <input
                class="odv-input mt-1"
                [value]="branch().address"
                (input)="branch.update((b) => ({ ...b, address: val($event) }))"
              />
            </label>
            <label class="block text-xs font-semibold"
              >Telefon
              <input
                class="odv-input mt-1"
                type="tel"
                [value]="branch().phone"
                (input)="branch.update((b) => ({ ...b, phone: val($event) }))"
              />
            </label>
            <div class="sm:col-span-4">
              <button type="submit" class="odv-btn-primary">Ekle</button>
            </div>
          </form>
          @if (engage.branches().length) {
            <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
              @for (b of engage.branches(); track b.id) {
                <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span class="material-symbols-rounded text-violet-600" aria-hidden="true"
                    >storefront</span
                  >
                  <span class="min-w-0 flex-1">
                    <strong>{{ b.name }}</strong>
                    <span class="block text-xs text-slate-500"
                      >{{ b.address }}{{ b.phone ? ' · ' + b.phone : '' }}</span
                    >
                  </span>
                  <label class="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      [checked]="b.active"
                      (change)="engage.saveBranch({ ...b, active: check($event) })"
                    />
                    Aktif
                  </label>
                  <button
                    type="button"
                    class="odv-btn-ghost !px-2.5 !text-xs"
                    (click)="confirmRemoveBranch(b.id, b.name)"
                  >
                    Sil
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="storefront"
                title="Tek şube"
                body="Birden fazla lokasyonda çalışıyorsanız şubeleri ekleyin; görüşme eklerken şube seçebilir, sitede adresleri listeleyebilirsiniz."
              />
            </div>
          }
        }
      }
    </div>
  `,
})
export class SitePage {
  readonly engage = inject(EngageStore);
  private readonly notify = inject(Notify);

  readonly weekdays = WEEKDAY_SHORT;
  readonly dayOrder = [1, 2, 3, 4, 5, 6, 0];
  readonly channelLabels = CHANNEL_LABELS;
  readonly channels = Object.keys(CHANNEL_LABELS) as ConsultationChannel[];
  readonly bookingLabels = BOOKING_STATUS_LABELS;
  readonly orderLabels = ORDER_STATUS_LABELS;
  readonly postLabels = POST_TYPE_LABELS;
  readonly postTypes = Object.keys(POST_TYPE_LABELS) as PostType[];
  readonly nonDigit = /\D/g;
  readonly toSlug = toSlug;
  readonly emptyPost = emptyPost;

  readonly tab = signal<Tab>('settings');
  readonly saving = signal(false);
  readonly draft = linkedSignal<ClinicSite>(() => this.engage.site());
  readonly bookingFilter = signal<'pending' | 'all'>('pending');
  readonly newClientFor = signal<string | null>(null);
  readonly newClient = signal<{
    sex: Sex;
    heightCm: number | null;
    startWeightKg: number | null;
    targetWeightKg: number | null;
  }>({
    sex: 'female',
    heightCm: null,
    startWeightKg: null,
    targetWeightKg: null,
  });
  readonly post = signal<PostDraft>(emptyPost());
  readonly voucher = signal<{ amount: number | null; recipient: string }>({
    amount: null,
    recipient: '',
  });
  readonly redeemCode = signal('');
  readonly branch = signal({ name: '', address: '', phone: '' });

  readonly publicUrl = computed(() => {
    const s = this.engage.site();
    return s.enabled && s.slug && typeof location !== 'undefined'
      ? `${location.origin}/k/${s.slug}`
      : null;
  });

  readonly bookings = computed(() =>
    this.bookingFilter() === 'pending'
      ? this.engage.pendingBookings()
      : [...this.engage.bookings()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );

  readonly previewImages = computed(() => {
    const p = this.post();
    const out: { label: string; src: string }[] = [];
    if (p.type === 'gallery') {
      if (p.beforeImage) out.push({ label: 'Önce', src: p.beforeImage });
      if (p.afterImage) out.push({ label: 'Sonra', src: p.afterImage });
    } else if (p.image) {
      out.push({ label: 'Kapak', src: p.image });
    }
    return out;
  });

  readonly tabs: { key: Tab; label: string; count: () => number }[] = [
    { key: 'settings', label: 'Site ayarları', count: () => 0 },
    {
      key: 'bookings',
      label: 'Online randevular',
      count: () => this.engage.pendingBookings().length,
    },
    { key: 'posts', label: 'Blog, tarif, galeri', count: () => 0 },
    { key: 'sales', label: 'Satışlar', count: () => this.engage.openOrders().length },
    { key: 'branches', label: 'Şubeler', count: () => 0 },
  ];

  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  num(event: Event): number | null {
    const raw = (event.target as HTMLInputElement).value;
    if (raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  check(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  patch(p: Partial<ClinicSite>): void {
    this.draft.update((d) => ({ ...d, ...p }));
  }

  patchTitle(title: string): void {
    const d = this.draft();
    const autoSlug = !d.slug || d.slug === toSlug(d.title);
    this.patch(autoSlug ? { title, slug: toSlug(title) } : { title });
  }

  patchLoyalty(p: Partial<ClinicSite['loyalty']>): void {
    this.draft.update((d) => ({ ...d, loyalty: { ...d.loyalty, ...p } }));
  }

  toggleWorkDay(day: number): void {
    this.draft.update((d) => ({
      ...d,
      workDays: d.workDays.includes(day)
        ? d.workDays.filter((x) => x !== day)
        : [...d.workDays, day].sort(),
    }));
  }

  toggleChannel(c: ConsultationChannel): void {
    this.draft.update((d) => ({
      ...d,
      channels: d.channels.includes(c) ? d.channels.filter((x) => x !== c) : [...d.channels, c],
    }));
  }

  addService(): void {
    const s: SiteService = {
      id: `hizmet-${crypto.randomUUID().slice(0, 6)}`,
      title: 'Yeni hizmet',
      description: '',
      durationMin: 45,
      priceTl: null,
      sessions: 1,
      sellOnline: false,
    };
    this.draft.update((d) => ({ ...d, services: [...d.services, s] }));
  }

  patchService(index: number, p: Partial<SiteService>): void {
    this.draft.update((d) => ({
      ...d,
      services: d.services.map((s, i) => (i === index ? { ...s, ...p } : s)),
    }));
  }

  removeService(index: number): void {
    this.draft.update((d) => ({ ...d, services: d.services.filter((_, i) => i !== index) }));
  }

  async saveSettings(event: Event): Promise<void> {
    event.preventDefault();
    const d = this.draft();
    if (d.enabled && !SLUG_RE.test(d.slug)) {
      this.notify.error(
        'Site adresi geçersiz',
        'Küçük harf, rakam ve tire kullanın (3-40 karakter).',
      );
      return;
    }
    const customDomain = normalizeDomain(d.customDomain ?? '');
    if (customDomain && (!DOMAIN_RE.test(customDomain) || !isClinicDomain(customDomain))) {
      this.notify.error('Alan adı geçersiz', 'Örnek: www.klinikadi.com (Odivon adresleri kullanılamaz).');
      return;
    }
    const iban = d.iban.replace(/\s/g, '');
    if (d.salesEnabled && iban && !/^TR\d{24}$/.test(iban)) {
      this.notify.error('IBAN geçersiz', 'TR ile başlayan 26 haneli IBAN girin ya da boş bırakın.');
      return;
    }
    if (d.workStart >= d.workEnd) {
      this.notify.error('Çalışma saatleri hatalı', 'Bitiş saati başlangıçtan sonra olmalı.');
      return;
    }
    await this.run(async () => {
      await this.engage.saveSite({ ...d, customDomain });
      this.notify.success('Site ayarları kaydedildi');
    });
  }

  async setBooking(
    id: string,
    status: 'confirmed' | 'rejected',
    newClient?: BookingNewClient,
  ): Promise<void> {
    await this.run(async () => {
      await this.engage.setBookingStatus(id, status, newClient);
      this.newClientFor.set(null);
      this.notify.success(
        status === 'confirmed' ? 'Randevu onaylandı' : 'Randevu reddedildi',
        this.engage.remote()
          ? 'Kişiye e-posta ile bilgi verildi (e-posta bıraktıysa).'
          : 'Kişiye WhatsApp ile haber verebilirsiniz.',
      );
    });
  }

  confirmBooking(b: Booking): void {
    if (this.engage.clientForBooking(b)) {
      void this.setBooking(b.id, 'confirmed');
      return;
    }
    this.newClient.set({
      sex: 'female',
      heightCm: null,
      startWeightKg: null,
      targetWeightKg: null,
    });
    this.newClientFor.set(b.id);
  }

  patchNewClient(p: Partial<ReturnType<typeof this.newClient>>): void {
    this.newClient.update((c) => ({ ...c, ...p }));
  }

  async confirmWithNewClient(event: Event, id: string): Promise<void> {
    event.preventDefault();
    const c = this.newClient();
    if (!c.heightCm || !c.startWeightKg || !c.targetWeightKg) return;
    await this.setBooking(id, 'confirmed', {
      sex: c.sex,
      heightCm: c.heightCm,
      startWeightKg: c.startWeightKg,
      targetWeightKg: c.targetWeightKg,
    });
  }

  patchPost(p: Partial<PostDraft>): void {
    this.post.update((x) => ({ ...x, ...p }));
  }

  editPost(p: SitePost): void {
    this.post.set({
      id: p.id,
      type: p.type,
      title: p.title,
      summary: p.summary,
      body: p.body ?? '',
      image: p.image,
      beforeImage: p.beforeImage,
      afterImage: p.afterImage,
      kcal: p.kcal,
      prepMinutes: p.prepMinutes,
      published: p.published ?? !!p.publishedAt,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async pickImage(event: Event, field: 'image' | 'beforeImage' | 'afterImage'): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      this.patchPost({ [field]: await imageFileToDataUrl(file, 1280) });
    } catch {
      this.notify.error('Görsel okunamadı');
    }
  }

  async savePost(event: Event): Promise<void> {
    event.preventDefault();
    const p = this.post();
    if (!p.title.trim()) return;
    await this.run(async () => {
      await this.engage.savePost({ ...p, title: p.title.trim(), summary: p.summary.trim() });
      this.post.set(emptyPost());
      this.notify.success(p.published ? 'Yayınlandı' : 'Taslak kaydedildi');
    });
  }

  async confirmRemoveBranch(id: string, name: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Şube silinsin mi?',
      text: `${name} şubesi listeden kaldırılacak.`,
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    await this.run(() => this.engage.removeBranch(id));
  }

  async removePost(id: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Yazı silinsin mi?',
      text: 'Bu blog/tarif yazısı kalıcı olarak kaldırılacak.',
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    await this.run(() => this.engage.deletePost(id));
  }

  async setOrder(id: string, status: 'paid' | 'cancelled'): Promise<void> {
    await this.run(async () => {
      await this.engage.setOrderStatus(id, status);
      this.notify.success(status === 'paid' ? 'Ödeme onaylandı' : 'Sipariş iptal edildi');
    });
  }

  async createVoucher(event: Event): Promise<void> {
    event.preventDefault();
    const v = this.voucher();
    if (!v.amount || v.amount <= 0) return;
    await this.run(async () => {
      const created = await this.engage.createVoucher(
        v.amount!,
        `${v.amount} ₺ hediye çeki`,
        v.recipient.trim(),
      );
      this.voucher.set({ amount: null, recipient: '' });
      this.notify.success('Hediye çeki oluşturuldu', created.code);
    });
  }

  async redeem(event: Event): Promise<void> {
    event.preventDefault();
    try {
      await this.engage.redeemVoucher(this.redeemCode());
      this.redeemCode.set('');
      this.notify.success('Hediye çeki kullanıldı');
    } catch (e) {
      this.notify.error('Kullanılamadı', e instanceof Error ? e.message : 'Kod geçersiz.');
    }
  }

  addBranch(event: Event): void {
    event.preventDefault();
    const b = this.branch();
    if (!b.name.trim()) return;
    this.engage.saveBranch({
      name: b.name.trim(),
      address: b.address.trim(),
      phone: b.phone.trim(),
      active: true,
    });
    this.branch.set({ name: '', address: '', phone: '' });
  }

  copy(text: string): void {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => this.notify.success('Bağlantı kopyalandı'));
  }

  whatsapp(phone: string, text: string): string {
    const digits = phone.replace(/\D/g, '').replace(/^0/, '90');
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    try {
      await fn();
    } catch {
      this.notify.error('Kaydedilemedi', 'Sunucuya ulaşılamadı.');
    } finally {
      this.saving.set(false);
    }
  }
}
