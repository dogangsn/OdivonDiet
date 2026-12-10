import { isClinicDomain } from '../../core/site/clinic-domain';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { EngageStore, demoClinicSite, demoPosts } from '../../core/data/engage-store';
import { CHANNEL_LABELS, ConsultationChannel } from '../../domain/diet.models';
import {
  ClinicSite,
  POST_TYPE_LABELS,
  SitePost,
  SiteService,
  WEEKDAY_SHORT,
} from '../../domain/engage.models';
import { environment } from '../../../environments/environment';

/** What the public endpoint returns (no panel-only fields). */
type PublicSite = Pick<
  ClinicSite,
  | 'slug'
  | 'title'
  | 'tagline'
  | 'about'
  | 'dietitianName'
  | 'credentials'
  | 'phone'
  | 'whatsapp'
  | 'email'
  | 'address'
  | 'city'
  | 'mapsUrl'
  | 'instagram'
  | 'googleReviewUrl'
  | 'primaryColor'
  | 'bookingEnabled'
  | 'workDays'
  | 'workStart'
  | 'workEnd'
  | 'slotMinutes'
  | 'channels'
  | 'salesEnabled'
> & {
  services: readonly SiteService[];
  posts: readonly SitePost[];
  maxDaysAhead: number;
  /** MainAPI: the clinic takes cards (its own iyzico account) and/or bank transfer. */
  cardPayments?: boolean;
  bankTransfer?: boolean;
};

/** remote = MainAPI; local = the panel's own workspace in this browser; demo = built-in sample. */
type Mode = 'remote' | 'local' | 'demo';

interface Payment {
  code: string;
  title: string;
  amountTl: number;
  iban: string;
  bankName: string;
  accountHolder: string;
}

const PHONE_RE = /^(\+?90|0)?\s?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}$/;
const VOUCHER_AMOUNTS = [500, 1000, 1500, 2500];

function isoDay(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function toTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function errorText(e: unknown, fallback: string): string {
  if (e instanceof HttpErrorResponse) {
    const body = e.error as { message?: unknown; error?: { message?: unknown } } | null;
    const msg = body?.error?.message ?? body?.message;
    if (typeof msg === 'string' && msg) return msg;
    if (Array.isArray(msg) && typeof msg[0] === 'string') return msg[0];
    if (e.status === 429) return 'Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.';
  }
  return e instanceof Error && e.message ? e.message : fallback;
}

/**
 * Public clinic website (`/k/:slug`): about, services, online booking, blog / recipes /
 * before-after gallery, health calculators, package and gift voucher sales, contact.
 */
@Component({
  selector: 'app-public-site-page',
  imports: [DatePipe, DecimalPipe],
  host: { '[style.--brand]': 'brand()' },
  template: `
    @if (loading()) {
      <div class="grid min-h-screen place-items-center text-sm text-slate-500" role="status">
        Yükleniyor…
      </div>
    } @else if (!site()) {
      <main class="grid min-h-screen place-items-center px-4 text-center">
        <div class="space-y-3">
          <h1 class="text-xl font-bold">Sayfa bulunamadı</h1>
          <p class="text-sm text-slate-500">Bu adreste yayında bir klinik sayfası yok.</p>
          <a [href]="odivonHome" class="odv-btn-secondary">OdivonDiet ana sayfa</a>
        </div>
      </main>
    } @else {
      @let s = site()!;
      <div class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header
          class="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90"
        >
          <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
            <a href="#top" class="flex min-w-0 items-center gap-2 font-extrabold">
              <span
                class="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--brand)] text-white"
              >
                <span class="material-symbols-rounded !text-xl" aria-hidden="true">nutrition</span>
              </span>
              <span class="truncate">{{ s.title }}</span>
            </a>
            <nav class="ms-auto flex flex-wrap gap-1 text-sm" aria-label="Sayfa bölümleri">
              @if (s.bookingEnabled) {
                <a
                  href="#randevu"
                  class="rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >Randevu</a
                >
              }
              <a
                href="#hizmetler"
                class="rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >Hizmetler</a
              >
              @if (s.posts.length) {
                <a
                  href="#icerik"
                  class="rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >Blog & tarifler</a
                >
              }
              <a
                href="#hesapla"
                class="rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >Hesapla</a
              >
              @if (s.salesEnabled) {
                <a
                  href="#satin-al"
                  class="rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >Hediye çeki</a
                >
              }
              <a
                href="#iletisim"
                class="rounded-lg px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >İletişim</a
              >
            </nav>
          </div>
        </header>

        <main id="top" class="mx-auto max-w-5xl space-y-14 px-4 py-10">
          @if (mode() === 'demo') {
            <p
              class="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Bu bir örnek klinik sayfasıdır; gönderilen formlar kaydedilmez.
            </p>
          }

          <section
            class="grid items-center gap-8 md:grid-cols-[3fr_2fr]"
            aria-labelledby="hero-title"
          >
            <div class="space-y-4">
              <p class="text-sm font-semibold text-[var(--brand)]">
                {{ s.city ? s.city + ' · ' : '' }}Beslenme ve diyet danışmanlığı
              </p>
              <h1 id="hero-title" class="text-3xl font-extrabold leading-tight sm:text-4xl">
                {{ s.tagline || s.title }}
              </h1>
              @if (s.dietitianName) {
                <p class="text-base">
                  <strong>{{ s.dietitianName }}</strong>
                  @if (s.credentials) {
                    <span class="block text-sm text-slate-600 dark:text-slate-400">{{
                      s.credentials
                    }}</span>
                  }
                </p>
              }
              <div class="flex flex-wrap gap-2">
                @if (s.bookingEnabled) {
                  <a
                    href="#randevu"
                    class="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90"
                  >
                    <span class="material-symbols-rounded !text-base" aria-hidden="true"
                      >event_available</span
                    >
                    Online randevu al
                  </a>
                }
                @if (s.whatsapp) {
                  <a
                    [href]="'https://wa.me/' + s.whatsapp"
                    target="_blank"
                    rel="noopener"
                    class="odv-btn-secondary"
                    >WhatsApp ile yazın</a
                  >
                }
              </div>
            </div>
            <div class="rounded-3xl bg-[var(--brand)] p-6 text-white shadow-lg">
              <ul class="space-y-3 text-sm">
                <li class="flex gap-2">
                  <span class="material-symbols-rounded !text-lg" aria-hidden="true">verified</span
                  >Kişiye özel beslenme planı
                </li>
                <li class="flex gap-2">
                  <span class="material-symbols-rounded !text-lg" aria-hidden="true"
                    >monitor_weight</span
                  >Düzenli ölçüm ve takip
                </li>
                <li class="flex gap-2">
                  <span class="material-symbols-rounded !text-lg" aria-hidden="true"
                    >smartphone</span
                  >Danışan portalından plan, mesaj ve öğün günlüğü
                </li>
                @if (s.channels.includes('video')) {
                  <li class="flex gap-2">
                    <span class="material-symbols-rounded !text-lg" aria-hidden="true"
                      >videocam</span
                    >Online görüşme imkânı
                  </li>
                }
              </ul>
            </div>
          </section>

          @if (s.about) {
            <section class="space-y-3" aria-labelledby="about-title">
              <h2 id="about-title" class="text-xl font-bold">Hakkımızda</h2>
              <p class="max-w-3xl whitespace-pre-line text-slate-700 dark:text-slate-300">
                {{ s.about }}
              </p>
            </section>
          }

          <section id="hizmetler" class="scroll-mt-20 space-y-4" aria-labelledby="services-title">
            <h2 id="services-title" class="text-xl font-bold">Hizmetler</h2>
            <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              @for (sv of s.services; track sv.id) {
                <li
                  class="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <h3 class="font-bold">{{ sv.title }}</h3>
                  <p class="mt-1 flex-1 text-sm text-slate-600 dark:text-slate-400">
                    {{ sv.description }}
                  </p>
                  <p class="mt-3 text-xs text-slate-500">
                    {{ sv.durationMin }} dk{{
                      sv.sessions && sv.sessions > 1 ? ' · ' + sv.sessions + ' seans' : ''
                    }}
                  </p>
                  @if (sv.priceTl) {
                    <p class="tabular mt-1 text-lg font-extrabold">
                      ₺{{ sv.priceTl | number: '1.0-0' }}
                    </p>
                  }
                  <div class="mt-3 flex flex-wrap gap-2">
                    @if (s.bookingEnabled) {
                      <a
                        href="#randevu"
                        class="odv-btn-secondary !px-2.5 !text-xs"
                        (click)="bookingService.set(sv.id)"
                        >Randevu al</a
                      >
                    }
                    @if (s.salesEnabled && sv.sellOnline && sv.priceTl) {
                      <a
                        href="#satin-al"
                        class="odv-btn-secondary !px-2.5 !text-xs"
                        (click)="buyPackage(sv.id)"
                        >Satın al</a
                      >
                    }
                  </div>
                </li>
              }
            </ul>
          </section>

          @if (s.bookingEnabled) {
            <section id="randevu" class="scroll-mt-20 space-y-4" aria-labelledby="booking-title">
              <h2 id="booking-title" class="text-xl font-bold">Online randevu</h2>
              @if (booked(); as b) {
                <div
                  class="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
                  role="status"
                >
                  <strong class="block text-base">Talebiniz alındı</strong>
                  {{ b.date | date: 'd MMMM EEEE' }} saat {{ b.time }} için randevu talebiniz
                  kliniğe iletildi. Onaylandığında sizinle iletişime geçilecek.
                  <button type="button" class="mt-3 block underline" (click)="booked.set(null)">
                    Yeni randevu talebi
                  </button>
                </div>
              } @else {
                <form
                  class="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
                  (submit)="book($event)"
                >
                  <div class="space-y-4">
                    <label class="block text-xs font-semibold"
                      >Hizmet
                      <select
                        class="odv-input mt-1"
                        [value]="bookingService()"
                        (change)="bookingService.set(val($event))"
                      >
                        <option value="">Seçiniz (isteğe bağlı)</option>
                        @for (sv of s.services; track sv.id) {
                          <option [value]="sv.id">{{ sv.title }} ({{ sv.durationMin }} dk)</option>
                        }
                      </select>
                    </label>
                    <label class="block text-xs font-semibold"
                      >Görüşme türü
                      <select
                        class="odv-input mt-1"
                        [value]="bookingChannel()"
                        (change)="bookingChannel.set($any(val($event)))"
                      >
                        @for (c of s.channels; track c) {
                          <option [value]="c">{{ channelLabels[c] }}</option>
                        }
                      </select>
                    </label>
                    <label class="block text-xs font-semibold"
                      >Tarih
                      <input
                        class="odv-input mt-1"
                        type="date"
                        required
                        [min]="minDate"
                        [max]="maxDate()"
                        [value]="bookingDate()"
                        (change)="pickDate(val($event))"
                      />
                      <span class="mt-1 block font-normal text-slate-500"
                        >Çalışma günleri: {{ workDayText() }}</span
                      >
                    </label>
                    <fieldset>
                      <legend class="text-xs font-semibold">Saat</legend>
                      @if (slotsLoading()) {
                        <p class="mt-1 text-xs text-slate-500" role="status">
                          Boş saatler yükleniyor…
                        </p>
                      } @else if (!bookingDate()) {
                        <p class="mt-1 text-xs text-slate-500">Önce tarih seçin.</p>
                      } @else if (!slots().length) {
                        <p class="mt-1 text-xs text-slate-500">
                          Bu gün için boş saat yok. Başka bir gün deneyin.
                        </p>
                      } @else {
                        <div class="mt-1 flex flex-wrap gap-1.5">
                          @for (t of slots(); track t) {
                            <button
                              type="button"
                              class="rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular"
                              [class]="
                                bookingTime() === t
                                  ? 'border-transparent bg-[var(--brand)] text-white'
                                  : 'border-slate-300 dark:border-slate-700'
                              "
                              [attr.aria-pressed]="bookingTime() === t"
                              (click)="bookingTime.set(t)"
                            >
                              {{ t }}
                            </button>
                          }
                        </div>
                      }
                    </fieldset>
                  </div>
                  <div class="space-y-4">
                    <label class="block text-xs font-semibold"
                      >Ad soyad
                      <input
                        class="odv-input mt-1"
                        required
                        minlength="2"
                        maxlength="120"
                        autocomplete="name"
                        [value]="contact().name"
                        (input)="patchContact({ name: val($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >Cep telefonu
                      <input
                        class="odv-input mt-1"
                        type="tel"
                        required
                        autocomplete="tel"
                        placeholder="05xx xxx xx xx"
                        [value]="contact().phone"
                        (input)="patchContact({ phone: val($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >E-posta (isteğe bağlı)
                      <input
                        class="odv-input mt-1"
                        type="email"
                        autocomplete="email"
                        [value]="contact().email"
                        (input)="patchContact({ email: val($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >Not (isteğe bağlı)
                      <textarea
                        class="odv-input mt-1 min-h-20"
                        maxlength="600"
                        placeholder="Hedefiniz, varsa hastalık ya da ilaç kullanımı"
                        [value]="bookingNote()"
                        (input)="bookingNote.set(val($event))"
                      ></textarea>
                    </label>
                    <label class="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        class="mt-0.5"
                        required
                        [checked]="kvkk()"
                        (change)="kvkk.set(check($event))"
                      />
                      <span
                        >Kişisel verilerimin randevu ve iletişim amacıyla işlenmesine ilişkin KVKK
                        aydınlatma metnini okudum, kabul ediyorum.</span
                      >
                    </label>
                    @if (bookingError()) {
                      <p
                        class="text-xs font-semibold text-rose-700 dark:text-rose-300"
                        role="alert"
                      >
                        {{ bookingError() }}
                      </p>
                    }
                    <button
                      type="submit"
                      class="w-full rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      [disabled]="busy()"
                    >
                      {{ busy() ? 'Gönderiliyor…' : 'Randevu talebi gönder' }}
                    </button>
                  </div>
                </form>
              }
            </section>
          }

          @if (s.posts.length) {
            <section id="icerik" class="scroll-mt-20 space-y-4" aria-labelledby="posts-title">
              <h2 id="posts-title" class="text-xl font-bold">
                Blog, tarifler ve başarı hikâyeleri
              </h2>
              <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                @for (p of s.posts; track p.id) {
                  <li
                    class="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                  >
                    @if (p.type === 'gallery' && p.beforeImage && p.afterImage) {
                      <div class="grid grid-cols-2">
                        <img
                          [src]="p.beforeImage"
                          alt="Önce"
                          class="aspect-square w-full object-cover"
                          loading="lazy"
                        />
                        <img
                          [src]="p.afterImage"
                          alt="Sonra"
                          class="aspect-square w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    } @else if (p.image) {
                      <img
                        [src]="p.image"
                        [alt]="p.title"
                        class="aspect-[16/9] w-full object-cover"
                        loading="lazy"
                      />
                    }
                    <div class="space-y-2 p-4">
                      <p class="text-xs font-semibold text-[var(--brand)]">
                        {{ postLabels[p.type] }}{{ p.kcal ? ' · ' + p.kcal + ' kcal' : ''
                        }}{{ p.prepMinutes ? ' · ' + p.prepMinutes + ' dk' : '' }}
                      </p>
                      <h3 class="font-bold">{{ p.title }}</h3>
                      <p class="text-sm text-slate-600 dark:text-slate-400">{{ p.summary }}</p>
                      @if (openPost()?.id === p.id) {
                        <p class="whitespace-pre-line text-sm">{{ openPost()!.body }}</p>
                        <button
                          type="button"
                          class="text-xs font-semibold underline"
                          (click)="openPost.set(null)"
                        >
                          Kapat
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="text-xs font-semibold underline"
                          (click)="readPost(p)"
                        >
                          Devamını oku
                        </button>
                      }
                    </div>
                  </li>
                }
              </ul>
            </section>
          }

          <section id="hesapla" class="scroll-mt-20 space-y-4" aria-labelledby="calc-title">
            <h2 id="calc-title" class="text-xl font-bold">Sağlık hesaplayıcıları</h2>
            <div class="grid gap-4 md:grid-cols-2">
              <div
                class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 class="font-bold">Vücut kitle indeksi (VKİ)</h3>
                <div class="grid grid-cols-2 gap-3">
                  <label class="block text-xs font-semibold"
                    >Boy (cm)
                    <input
                      class="odv-input mt-1"
                      type="number"
                      min="100"
                      max="230"
                      [value]="calc().height ?? ''"
                      (input)="patchCalc({ height: num($event) })"
                    />
                  </label>
                  <label class="block text-xs font-semibold"
                    >Kilo (kg)
                    <input
                      class="odv-input mt-1"
                      type="number"
                      min="25"
                      max="300"
                      [value]="calc().weight ?? ''"
                      (input)="patchCalc({ weight: num($event) })"
                    />
                  </label>
                </div>
                @if (bmi(); as b) {
                  <p class="text-sm" aria-live="polite">
                    VKİ: <strong class="tabular text-lg">{{ b.value | number: '1.1-1' }}</strong> ·
                    {{ b.label }}
                  </p>
                  <p class="text-xs text-slate-500">
                    Sağlıklı kilo aralığınız: {{ b.min | number: '1.0-0' }}-{{
                      b.max | number: '1.0-0'
                    }}
                    kg
                  </p>
                }
              </div>
              <div
                class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 class="font-bold">Günlük kalori ihtiyacı</h3>
                <div class="grid grid-cols-2 gap-3">
                  <label class="block text-xs font-semibold"
                    >Cinsiyet
                    <select
                      class="odv-input mt-1"
                      [value]="calc().sex"
                      (change)="patchCalc({ sex: $any(val($event)) })"
                    >
                      <option value="f">Kadın</option>
                      <option value="m">Erkek</option>
                    </select>
                  </label>
                  <label class="block text-xs font-semibold"
                    >Yaş
                    <input
                      class="odv-input mt-1"
                      type="number"
                      min="15"
                      max="100"
                      [value]="calc().age ?? ''"
                      (input)="patchCalc({ age: num($event) })"
                    />
                  </label>
                  <label class="col-span-2 block text-xs font-semibold"
                    >Hareket düzeyi
                    <select
                      class="odv-input mt-1"
                      [value]="calc().activity"
                      (change)="patchCalc({ activity: +val($event) })"
                    >
                      <option value="1.2">Hareketsiz (masa başı)</option>
                      <option value="1.375">Az hareketli (haftada 1-3 gün spor)</option>
                      <option value="1.55">Orta (haftada 3-5 gün)</option>
                      <option value="1.725">Çok hareketli (haftada 6-7 gün)</option>
                    </select>
                  </label>
                </div>
                <p class="text-xs text-slate-500">Boy ve kiloyu soldaki kutudan alır.</p>
                @if (kcal(); as k) {
                  <p class="text-sm" aria-live="polite">
                    Bazal metabolizma:
                    <strong class="tabular">{{ k.bmr | number: '1.0-0' }}</strong> kcal · Günlük
                    ihtiyaç:
                    <strong class="tabular text-lg">{{ k.tdee | number: '1.0-0' }}</strong> kcal
                  </p>
                }
              </div>
            </div>
            <p class="text-xs text-slate-500">
              Hesaplamalar bilgi amaçlıdır; kişiye özel değerlendirme için diyetisyeninize danışın.
            </p>
          </section>

          @if (s.salesEnabled) {
            <section id="satin-al" class="scroll-mt-20 space-y-4" aria-labelledby="buy-title">
              <h2 id="buy-title" class="text-xl font-bold">Paket ve hediye çeki satın al</h2>
              @if (cardResult(); as r) {
                <div
                  class="space-y-2 rounded-2xl border p-5 text-sm"
                  [class]="r.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100' : r.pending ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100' : 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-100'"
                  role="status"
                >
                  @if (r.ok) {
                    <strong class="block text-base">Ödemeniz alındı{{ r.code ? ': ' + r.code : '' }}</strong>
                    <p>{{ r.title }} · <strong class="tabular">₺{{ r.amountTl | number: '1.0-0' }}</strong></p>
                    @if (r.voucherCode) {
                      <p>Hediye çeki kodunuz: <strong class="tabular select-all">{{ r.voucherCode }}</strong></p>
                    }
                    <p>E-posta bıraktıysanız bilgiler e-postanıza da gönderildi.</p>
                  } @else if (r.pending) {
                    <strong class="block text-base">Ödemeniz kontrol ediliyor</strong>
                    <p>Sonuç birkaç dakika içinde kesinleşir. Kartınızdan çekim yapıldıysa klinik sizinle iletişime geçecek.</p>
                  } @else {
                    <strong class="block text-base">Ödeme tamamlanamadı</strong>
                    <p>Kartınızdan çekim yapılmadı. Tekrar deneyebilir ya da havale ile ödeyebilirsiniz.</p>
                  }
                  <button type="button" class="underline" (click)="cardResult.set(null)">Yeni sipariş</button>
                </div>
              } @else if (payment(); as p) {
                <div
                  class="space-y-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
                  role="status"
                >
                  <strong class="block text-base">Siparişiniz alındı: {{ p.code }}</strong>
                  <p>
                    {{ p.title }} ·
                    <strong class="tabular">₺{{ p.amountTl | number: '1.0-0' }}</strong>
                  </p>
                  <p>
                    Ödemeyi aşağıdaki hesaba havale/EFT ile yapın ve
                    <strong>açıklamaya sipariş kodunu ({{ p.code }})</strong> yazın. Ödeme
                    onaylanınca size bilgi verilecek{{
                      orderKind() === 'voucher' ? ' ve hediye çeki kodu iletilecek' : ''
                    }}.
                  </p>
                  <dl
                    class="grid gap-1 rounded-xl bg-white/70 p-3 text-xs dark:bg-slate-900/60 sm:grid-cols-[auto_1fr]"
                  >
                    <dt class="font-semibold">IBAN</dt>
                    <dd class="tabular select-all">{{ p.iban }}</dd>
                    @if (p.bankName) {
                      <dt class="font-semibold">Banka</dt>
                      <dd>{{ p.bankName }}</dd>
                    }
                    @if (p.accountHolder) {
                      <dt class="font-semibold">Alıcı</dt>
                      <dd>{{ p.accountHolder }}</dd>
                    }
                  </dl>
                  <button type="button" class="underline" (click)="payment.set(null)">
                    Yeni sipariş
                  </button>
                </div>
              } @else {
                <form
                  class="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
                  (submit)="order($event)"
                >
                  <div class="space-y-4">
                    <div class="odv-segment" role="group" aria-label="Ne satın almak istiyorsunuz?">
                      <button
                        type="button"
                        class="odv-segment-item"
                        [attr.aria-pressed]="orderKind() === 'voucher'"
                        (click)="orderKind.set('voucher')"
                      >
                        Hediye çeki
                      </button>
                      @if (sellable().length) {
                        <button
                          type="button"
                          class="odv-segment-item"
                          [attr.aria-pressed]="orderKind() === 'package'"
                          (click)="orderKind.set('package')"
                        >
                          Paket
                        </button>
                      }
                    </div>
                    @if (orderKind() === 'package') {
                      <label class="block text-xs font-semibold"
                        >Paket
                        <select
                          class="odv-input mt-1"
                          required
                          [value]="orderService()"
                          (change)="orderService.set(val($event))"
                        >
                          <option value="">Seçiniz</option>
                          @for (sv of sellable(); track sv.id) {
                            <option [value]="sv.id">
                              {{ sv.title }} · ₺{{ sv.priceTl | number: '1.0-0' }}
                            </option>
                          }
                        </select>
                      </label>
                    } @else {
                      <fieldset>
                        <legend class="text-xs font-semibold">Tutar</legend>
                        <div class="mt-1 flex flex-wrap gap-1.5">
                          @for (a of voucherAmounts; track a) {
                            <button
                              type="button"
                              class="rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular"
                              [class]="
                                voucherAmount() === a
                                  ? 'border-transparent bg-[var(--brand)] text-white'
                                  : 'border-slate-300 dark:border-slate-700'
                              "
                              [attr.aria-pressed]="voucherAmount() === a"
                              (click)="voucherAmount.set(a)"
                            >
                              ₺{{ a | number: '1.0-0' }}
                            </button>
                          }
                        </div>
                      </fieldset>
                      <label class="block text-xs font-semibold"
                        >Hediye edilecek kişi
                        <input
                          class="odv-input mt-1"
                          maxlength="120"
                          [value]="recipient()"
                          (input)="recipient.set(val($event))"
                        />
                      </label>
                      <label class="block text-xs font-semibold"
                        >Mesajınız
                        <textarea
                          class="odv-input mt-1 min-h-16"
                          maxlength="300"
                          [value]="giftMessage()"
                          (input)="giftMessage.set(val($event))"
                        ></textarea>
                      </label>
                    }
                  </div>
                  <div class="space-y-4">
                    <label class="block text-xs font-semibold"
                      >Ad soyad
                      <input
                        class="odv-input mt-1"
                        required
                        minlength="2"
                        autocomplete="name"
                        [value]="contact().name"
                        (input)="patchContact({ name: val($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >Cep telefonu
                      <input
                        class="odv-input mt-1"
                        type="tel"
                        required
                        autocomplete="tel"
                        [value]="contact().phone"
                        (input)="patchContact({ phone: val($event) })"
                      />
                    </label>
                    <label class="block text-xs font-semibold"
                      >E-posta (isteğe bağlı)
                      <input
                        class="odv-input mt-1"
                        type="email"
                        autocomplete="email"
                        [value]="contact().email"
                        (input)="patchContact({ email: val($event) })"
                      />
                    </label>
                    @if (canCard() && canTransfer()) {
                      <div class="odv-segment" role="group" aria-label="Ödeme yöntemi">
                        <button type="button" class="odv-segment-item" [attr.aria-pressed]="payWith() === 'card'" (click)="payWith.set('card')">Kredi kartı</button>
                        <button type="button" class="odv-segment-item" [attr.aria-pressed]="payWith() === 'transfer'" (click)="payWith.set('transfer')">Havale / EFT</button>
                      </div>
                    }
                    <label class="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        class="mt-0.5"
                        required
                        [checked]="terms()"
                        (change)="terms.set(check($event))"
                      />
                      <span
                        >Ön bilgilendirme ve mesafeli satış koşullarını, kişisel verilerimin sipariş
                        için işlenmesini kabul ediyorum.
                        {{ payWith() === 'card' ? 'Ödeme iyzico güvenli ödeme sayfasında 3D Secure ile alınır.' : 'Ödeme havale/EFT ile yapılır.' }}</span
                      >
                    </label>
                    @if (orderError()) {
                      <p
                        class="text-xs font-semibold text-rose-700 dark:text-rose-300"
                        role="alert"
                      >
                        {{ orderError() }}
                      </p>
                    }
                    <button
                      type="submit"
                      class="w-full rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      [disabled]="busy()"
                    >
                      {{ payWith() === 'card' ? 'Kartla öde' : 'Sipariş ver'
                      }}{{
                        orderAmount() ? ' · ₺' + (orderAmount() | number: '1.0-0') : ''
                      }}
                    </button>
                  </div>
                </form>
              }

              <form
                class="flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                (submit)="checkVoucher($event)"
              >
                <label class="block min-w-48 flex-1 text-xs font-semibold"
                  >Hediye çeki sorgula
                  <input
                    class="odv-input mt-1 uppercase"
                    placeholder="HDY-XXXX-XXXX"
                    required
                    [value]="voucherCode()"
                    (input)="voucherCode.set(val($event))"
                  />
                </label>
                <button type="submit" class="odv-btn-secondary">Sorgula</button>
                @if (voucherResult()) {
                  <p class="w-full text-sm" role="status">{{ voucherResult() }}</p>
                }
              </form>
            </section>
          }

          <section id="iletisim" class="scroll-mt-20 space-y-4" aria-labelledby="contact-title">
            <h2 id="contact-title" class="text-xl font-bold">İletişim</h2>
            <ul class="grid gap-3 text-sm sm:grid-cols-2">
              @if (s.address) {
                <li class="flex gap-2">
                  <span class="material-symbols-rounded text-[var(--brand)]" aria-hidden="true"
                    >location_on</span
                  >
                  <span
                    >{{ s.address }}{{ s.city ? ', ' + s.city : '' }}
                    @if (s.mapsUrl) {
                      ·
                      <a [href]="s.mapsUrl" target="_blank" rel="noopener" class="underline"
                        >Yol tarifi</a
                      >
                    }
                  </span>
                </li>
              }
              @if (s.phone) {
                <li class="flex gap-2">
                  <span class="material-symbols-rounded text-[var(--brand)]" aria-hidden="true"
                    >call</span
                  ><a [href]="'tel:' + s.phone.replace(nonDigit, '')" class="underline">{{
                    s.phone
                  }}</a>
                </li>
              }
              @if (s.email) {
                <li class="flex gap-2">
                  <span class="material-symbols-rounded text-[var(--brand)]" aria-hidden="true"
                    >mail</span
                  ><a [href]="'mailto:' + s.email" class="underline">{{ s.email }}</a>
                </li>
              }
              @if (s.instagram) {
                <li class="flex gap-2">
                  <span class="material-symbols-rounded text-[var(--brand)]" aria-hidden="true"
                    >photo_camera</span
                  ><a
                    [href]="'https://instagram.com/' + s.instagram"
                    target="_blank"
                    rel="noopener"
                    class="underline"
                    >&#64;{{ s.instagram }}</a
                  >
                </li>
              }
              <li class="flex gap-2">
                <span class="material-symbols-rounded text-[var(--brand)]" aria-hidden="true"
                  >schedule</span
                >{{ workDayText() }} · {{ s.workStart }}-{{ s.workEnd }}
              </li>
              @if (s.googleReviewUrl) {
                <li class="flex gap-2">
                  <span class="material-symbols-rounded text-[var(--brand)]" aria-hidden="true"
                    >star</span
                  ><a [href]="s.googleReviewUrl" target="_blank" rel="noopener" class="underline"
                    >Google'da değerlendirin</a
                  >
                </li>
              }
            </ul>
          </section>
        </main>

        <footer
          class="border-t border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800"
        >
          © {{ year }} {{ s.title }} · <a [href]="odivonHome" class="underline">OdivonDiet</a> ile
          hazırlandı
        </footer>
      </div>
    }
  `,
})
export class PublicSitePage {
  readonly slug = input.required<string>();
  /** Set by MainAPI when the visitor comes back from the card payment page. */
  readonly paymentSession = input<string>();
  /** On a clinic's own domain `/` is the clinic site itself, so link to OdivonDiet by its address. */
  readonly odivonHome = isClinicDomain() ? 'https://diet.odivon.com' : '/';

  private readonly http = inject(HttpClient);
  private readonly engage = inject(EngageStore);
  private readonly titleService = inject(Title);
  private readonly meta = inject(Meta);
  private readonly base = environment.apiBaseUrl;

  readonly channelLabels = CHANNEL_LABELS;
  readonly postLabels = POST_TYPE_LABELS;
  readonly voucherAmounts = VOUCHER_AMOUNTS;
  readonly nonDigit = /\D/g;
  readonly minDate = isoDay(0);
  readonly year = new Date().getFullYear();

  readonly loading = signal(true);
  readonly mode = signal<Mode>('demo');
  readonly site = signal<PublicSite | null>(null);
  readonly busy = signal(false);

  readonly contact = signal({ name: '', phone: '', email: '' });
  readonly bookingService = signal('');
  readonly bookingChannel = signal<ConsultationChannel>('clinic');
  readonly bookingDate = signal('');
  readonly bookingTime = signal('');
  readonly bookingNote = signal('');
  readonly kvkk = signal(false);
  readonly slots = signal<string[]>([]);
  readonly slotsLoading = signal(false);
  readonly bookingError = signal<string | null>(null);
  readonly booked = signal<{ date: string; time: string } | null>(null);

  readonly openPost = signal<SitePost | null>(null);

  readonly orderKind = signal<'package' | 'voucher'>('voucher');
  readonly orderService = signal('');
  readonly voucherAmount = signal(1000);
  readonly recipient = signal('');
  readonly giftMessage = signal('');
  readonly terms = signal(false);
  readonly orderError = signal<string | null>(null);
  readonly payment = signal<Payment | null>(null);
  readonly payWith = signal<'card' | 'transfer'>('transfer');
  readonly cardResult = signal<{ ok: boolean; pending: boolean; code: string | null; title: string | null; amountTl: number; voucherCode: string | null } | null>(null);
  readonly canCard = computed(() => this.mode() === 'remote' && !!this.site()?.cardPayments);
  readonly canTransfer = computed(() => this.mode() !== 'remote' || this.site()?.bankTransfer !== false);
  readonly voucherCode = signal('');
  readonly voucherResult = signal<string | null>(null);

  readonly calc = signal<{
    height: number | null;
    weight: number | null;
    age: number | null;
    sex: 'f' | 'm';
    activity: number;
  }>({
    height: null,
    weight: null,
    age: null,
    sex: 'f',
    activity: 1.375,
  });

  readonly brand = computed(() => {
    const c = this.site()?.primaryColor ?? '';
    return /^#[0-9a-f]{6}$/i.test(c) ? c : '#7c3aed';
  });

  readonly maxDate = computed(() => isoDay(this.site()?.maxDaysAhead ?? 60));
  readonly workDayText = computed(
    () =>
      [1, 2, 3, 4, 5, 6, 0]
        .filter((d) => this.site()?.workDays.includes(d))
        .map((d) => WEEKDAY_SHORT[d])
        .join(', ') || '-',
  );
  readonly sellable = computed(() =>
    (this.site()?.services ?? []).filter((s) => s.sellOnline && s.priceTl),
  );
  readonly orderAmount = computed(() =>
    this.orderKind() === 'voucher'
      ? this.voucherAmount()
      : (this.sellable().find((s) => s.id === this.orderService())?.priceTl ?? 0),
  );

  readonly bmi = computed(() => {
    const { height, weight } = this.calc();
    if (!height || !weight || height < 100 || weight < 25) return null;
    const m = height / 100;
    const value = weight / (m * m);
    const label =
      value < 18.5
        ? 'Zayıf'
        : value < 25
          ? 'Normal'
          : value < 30
            ? 'Fazla kilolu'
            : value < 35
              ? '1. derece obez'
              : value < 40
                ? '2. derece obez'
                : '3. derece obez';
    return { value, label, min: 18.5 * m * m, max: 24.9 * m * m };
  });

  readonly kcal = computed(() => {
    const { height, weight, age, sex, activity } = this.calc();
    if (!height || !weight || !age) return null;
    // Mifflin-St Jeor
    const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === 'm' ? 5 : -161);
    return { bmr, tdee: bmr * activity };
  });

  constructor() {
    effect(() => {
      const slug = this.slug();
      void this.load(slug);
    });
    effect(() => {
      const s = this.site();
      if (!s) return;
      this.titleService.setTitle(`${s.title}${s.city ? ' · ' + s.city : ''} · Online randevu`);
      this.meta.updateTag({
        name: 'description',
        content: (s.tagline || s.about || s.title).slice(0, 160),
      });
    });
  }

  private async load(slug: string): Promise<void> {
    this.loading.set(true);
    try {
      const data = await firstValueFrom(
        this.http.get<PublicSite | { data: PublicSite }>(
          `${this.base}/diet/public/site/${encodeURIComponent(slug)}`,
        ),
      );
      const site = 'data' in data ? data.data : data;
      this.mode.set('remote');
      this.useSite(site);
    } catch {
      const local = this.engage.site();
      if (local.enabled && local.slug === slug && local.slug !== 'demo-klinik') {
        this.mode.set('local');
        this.useSite({
          ...local,
          maxDaysAhead: 60,
          salesEnabled: local.salesEnabled && !!local.iban,
          posts: this.engage.posts().filter((p) => p.published),
        });
      } else if (slug === 'demo-klinik') {
        this.mode.set('demo');
        this.useSite({ ...demoClinicSite(), maxDaysAhead: 60, posts: demoPosts() });
      } else {
        this.site.set(null);
      }
    } finally {
      this.loading.set(false);
    }
  }

  private useSite(site: PublicSite): void {
    this.site.set(site);
    this.bookingChannel.set(site.channels[0] ?? 'clinic');
    if (!site.services.some((s) => s.sellOnline && s.priceTl)) this.orderKind.set('voucher');
    this.payWith.set(this.mode() === 'remote' && site.cardPayments ? 'card' : 'transfer');
    const sessionId = this.paymentSession();
    if (sessionId && this.mode() === 'remote') void this.loadCardResult(sessionId);
  }

  private async loadCardResult(sessionId: string): Promise<void> {
    type Res = { status: string; code: string | null; title: string | null; amountTl: number; voucherCode: string | null };
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const raw = await firstValueFrom(
          this.http.get<Res | { data: Res }>(`${this.base}/diet/public/site/${encodeURIComponent(this.slug())}/payments/${encodeURIComponent(sessionId)}`),
        );
        const res = 'data' in raw ? raw.data : raw;
        const pending = res.status === 'pending' || res.status === 'initializing';
        this.cardResult.set({ ok: res.status === 'succeeded', pending, code: res.code, title: res.title, amountTl: res.amountTl, voucherCode: res.voucherCode });
        if (!pending) break;
      } catch {
        this.cardResult.set({ ok: false, pending: false, code: null, title: null, amountTl: 0, voucherCode: null });
        break;
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
    if (typeof document !== 'undefined') document.getElementById('satin-al')?.scrollIntoView({ behavior: 'smooth' });
  }

  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  num(event: Event): number | null {
    const raw = (event.target as HTMLInputElement).value;
    const n = Number(raw);
    return raw === '' || !Number.isFinite(n) ? null : n;
  }

  check(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  patchContact(p: Partial<ReturnType<typeof this.contact>>): void {
    this.contact.update((c) => ({ ...c, ...p }));
  }

  patchCalc(p: Partial<ReturnType<typeof this.calc>>): void {
    this.calc.update((c) => ({ ...c, ...p }));
  }

  buyPackage(serviceId: string): void {
    this.orderKind.set('package');
    this.orderService.set(serviceId);
  }

  async pickDate(date: string): Promise<void> {
    this.bookingDate.set(date);
    this.bookingTime.set('');
    this.slots.set([]);
    if (!date) return;
    this.slotsLoading.set(true);
    try {
      if (this.mode() === 'remote') {
        const res = await firstValueFrom(
          this.http.get<string[] | { data: string[] }>(
            `${this.base}/diet/public/site/${encodeURIComponent(this.slug())}/slots`,
            { params: { date } },
          ),
        );
        this.slots.set(Array.isArray(res) ? res : res.data);
      } else {
        this.slots.set(this.localSlots(date));
      }
    } catch (e) {
      this.bookingError.set(errorText(e, 'Boş saatler alınamadı.'));
    } finally {
      this.slotsLoading.set(false);
    }
  }

  /** Same rules as MainAPI, against this browser's workspace. */
  private localSlots(date: string): string[] {
    const s = this.site()!;
    const weekday = new Date(`${date}T12:00:00`).getDay();
    if (!s.workDays.includes(weekday)) return [];
    const step = s.slotMinutes;
    const taken =
      this.mode() === 'local'
        ? this.engage
            .bookings()
            .filter((b) => b.date === date && (b.status === 'pending' || b.status === 'confirmed'))
        : [];
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const out: string[] = [];
    for (let t = toMinutes(s.workStart); t + step <= toMinutes(s.workEnd); t += step) {
      if (date === isoDay(0) && t <= nowMin + 60) continue;
      if (
        taken.some(
          (b) => t < toMinutes(b.time) + (b.durationMin || step) && t + step > toMinutes(b.time),
        )
      )
        continue;
      out.push(toTime(t));
    }
    return out;
  }

  async book(event: Event): Promise<void> {
    event.preventDefault();
    this.bookingError.set(null);
    const c = this.contact();
    if (!this.bookingDate() || !this.bookingTime()) {
      this.bookingError.set('Lütfen tarih ve saat seçin.');
      return;
    }
    if (!PHONE_RE.test(c.phone.trim())) {
      this.bookingError.set('Geçerli bir cep telefonu girin (05xx xxx xx xx).');
      return;
    }
    if (!this.kvkk()) {
      this.bookingError.set('KVKK aydınlatma metnini onaylamanız gerekir.');
      return;
    }
    const service = this.site()!.services.find((s) => s.id === this.bookingService());
    const body = {
      name: c.name.trim(),
      phone: c.phone.trim(),
      email: c.email.trim() || undefined,
      date: this.bookingDate(),
      time: this.bookingTime(),
      channel: this.bookingChannel(),
      serviceId: service?.id,
      note: this.bookingNote().trim() || undefined,
      kvkk: true,
    };
    this.busy.set(true);
    try {
      if (this.mode() === 'remote') {
        await firstValueFrom(
          this.http.post(
            `${this.base}/diet/public/site/${encodeURIComponent(this.slug())}/bookings`,
            body,
          ),
        );
      } else if (this.mode() === 'local') {
        this.engage.addLocalBooking({
          name: body.name,
          phone: body.phone,
          email: body.email ?? '',
          date: body.date,
          time: body.time,
          durationMin: service?.durationMin ?? this.site()!.slotMinutes,
          channel: body.channel,
          serviceTitle: service?.title ?? '',
          note: body.note ?? '',
        });
      }
      this.booked.set({ date: body.date, time: body.time });
      this.bookingTime.set('');
      this.bookingNote.set('');
      this.kvkk.set(false);
    } catch (e) {
      this.bookingError.set(errorText(e, 'Randevu talebi gönderilemedi. Lütfen tekrar deneyin.'));
      void this.pickDate(this.bookingDate());
    } finally {
      this.busy.set(false);
    }
  }

  async readPost(p: SitePost): Promise<void> {
    if (p.body || this.mode() !== 'remote') {
      this.openPost.set(p);
      return;
    }
    try {
      const full = await firstValueFrom(
        this.http.get<SitePost | { data: SitePost }>(
          `${this.base}/diet/public/site/${encodeURIComponent(this.slug())}/posts/${encodeURIComponent(p.id)}`,
        ),
      );
      this.openPost.set('data' in full ? full.data : full);
    } catch {
      this.openPost.set({ ...p, body: p.summary });
    }
  }

  async order(event: Event): Promise<void> {
    event.preventDefault();
    this.orderError.set(null);
    const c = this.contact();
    const kind = this.orderKind();
    const service =
      kind === 'package' ? this.sellable().find((x) => x.id === this.orderService()) : undefined;
    if (kind === 'package' && !service) {
      this.orderError.set('Lütfen bir paket seçin.');
      return;
    }
    if (!PHONE_RE.test(c.phone.trim())) {
      this.orderError.set('Geçerli bir cep telefonu girin (05xx xxx xx xx).');
      return;
    }
    if (!this.terms()) {
      this.orderError.set('Satış koşullarını onaylamanız gerekir.');
      return;
    }
    const body = {
      kind,
      serviceId: service?.id,
      amountTl: kind === 'voucher' ? this.voucherAmount() : undefined,
      buyerName: c.name.trim(),
      phone: c.phone.trim(),
      email: c.email.trim() || undefined,
      recipientName: kind === 'voucher' ? this.recipient().trim() || undefined : undefined,
      message: kind === 'voucher' ? this.giftMessage().trim() || undefined : undefined,
      terms: true,
      payWith: this.mode() === 'remote' ? this.payWith() : undefined,
    };
    const title = service ? service.title : `${this.voucherAmount()} ₺ hediye çeki`;
    this.busy.set(true);
    try {
      if (this.mode() === 'remote') {
        type Res = {
          code: string;
          title: string;
          amountTl: number;
          payment: { iban: string; bankName: string; accountHolder: string };
        };
        const raw = await firstValueFrom(
          this.http.post<Res | { data: Res }>(
            `${this.base}/diet/public/site/${encodeURIComponent(this.slug())}/orders`,
            body,
          ),
        );
        const res = 'data' in raw ? raw.data : raw;
        this.payment.set({
          code: res.code,
          title: res.title,
          amountTl: res.amountTl,
          ...res.payment,
        });
      } else {
        const local = this.mode() === 'local' ? this.engage.site() : demoClinicSite();
        const code =
          this.mode() === 'local'
            ? this.engage.addLocalOrder({
                kind,
                title,
                amountTl: this.orderAmount(),
                buyerName: body.buyerName,
                phone: body.phone,
                email: body.email ?? '',
                recipientName: body.recipientName ?? '',
                message: body.message ?? '',
              }).code
            : 'SIP-DEMO-0000';
        this.payment.set({
          code,
          title,
          amountTl: this.orderAmount(),
          iban: local.iban,
          bankName: local.bankName,
          accountHolder: local.accountHolder,
        });
      }
      this.terms.set(false);
    } catch (e) {
      this.orderError.set(errorText(e, 'Sipariş alınamadı. Lütfen tekrar deneyin.'));
    } finally {
      this.busy.set(false);
    }
  }

  async checkVoucher(event: Event): Promise<void> {
    event.preventDefault();
    const code = this.voucherCode().trim().toUpperCase();
    if (!code) return;
    const show = (v: { amountTl: number; status: string } | undefined) =>
      this.voucherResult.set(
        !v
          ? 'Hediye çeki bulunamadı.'
          : v.status === 'active'
            ? `Geçerli · ₺${v.amountTl.toLocaleString('tr-TR')}`
            : v.status === 'redeemed'
              ? 'Bu hediye çeki kullanılmış.'
              : 'Bu hediye çeki iptal edilmiş.',
      );
    if (this.mode() !== 'remote') {
      show(
        this.mode() === 'local' ? this.engage.vouchers().find((v) => v.code === code) : undefined,
      );
      return;
    }
    try {
      const raw = await firstValueFrom(
        this.http.get<
          { amountTl: number; status: string } | { data: { amountTl: number; status: string } }
        >(
          `${this.base}/diet/public/site/${encodeURIComponent(this.slug())}/vouchers/${encodeURIComponent(code)}`,
        ),
      );
      show('data' in raw ? raw.data : raw);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) show(undefined);
      else this.voucherResult.set(errorText(e, 'Sorgulanamadı.'));
    }
  }
}
