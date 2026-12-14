import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DietStore } from '../../core/data/diet-store';
import { EngageStore } from '../../core/data/engage-store';
import { FinanceStore } from '../../core/finance/finance-store';
import { Notify } from '../../core/notify/notify';
import { CHANNEL_LABELS, ConsultationChannel } from '../../domain/diet.models';
import {
  MEAL_RATING_LABELS,
  MEAL_RATING_TONES,
  MEAL_SLOT_LABELS,
  MealRating,
  WEEKDAY_SHORT,
} from '../../domain/engage.models';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

type Tab = 'meals' | 'surveys' | 'consents' | 'loyalty' | 'waitlist' | 'cash';

/** Days around a finished consultation in which a payment counts as its payment. */
const CASH_WINDOW_DAYS = 21;

/**
 * Client engagement: photo meal diary review, satisfaction surveys, signed consent forms,
 * loyalty cards, the wait list and the "kasa kaçak" check (finished sessions with no payment).
 */
@Component({
  selector: 'app-engage-page',
  imports: [PageHeader, Avatar, EmptyState, DatePipe, DecimalPipe, RouterLink],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Danışan portalı"
        title="Danışan etkileşimi"
        description="Öğün fotoğraflarını değerlendirin, memnuniyeti ölçün, imzalı onamları ve sadakat kartlarını yönetin; bekleme listesini ve tahsil edilmemiş seansları takip edin."
      />

      @if (engage.error()) {
        <p
          class="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {{ engage.error() }} Bazı veriler gösterilemiyor olabilir.
        </p>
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
        @case ('meals') {
          <div class="odv-segment" role="group" aria-label="Öğün filtresi">
            <button
              type="button"
              class="odv-segment-item"
              [attr.aria-pressed]="mealFilter() === 'pending'"
              (click)="mealFilter.set('pending')"
            >
              Bekleyen
            </button>
            <button
              type="button"
              class="odv-segment-item"
              [attr.aria-pressed]="mealFilter() === 'all'"
              (click)="mealFilter.set('all')"
            >
              Tümü
            </button>
          </div>
          @if (meals().length) {
            <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              @for (l of meals(); track l.id) {
                <li class="odv-card overflow-hidden">
                  @if (l.photo) {
                    <img
                      [src]="l.photo"
                      [alt]="diet.clientName(l.clientId) + ' · ' + slotLabels[l.slot]"
                      class="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                    />
                  }
                  <div class="space-y-2 p-4 text-xs">
                    <div class="flex items-center gap-2">
                      <app-avatar [name]="diet.clientName(l.clientId)" size="sm" />
                      <span class="min-w-0 flex-1">
                        <strong class="block truncate text-sm">{{
                          diet.clientName(l.clientId)
                        }}</strong>
                        <span class="text-slate-500"
                          >{{ slotLabels[l.slot] }} · {{ l.date | date: 'd MMM'
                          }}{{ l.time ? ' ' + l.time : '' }}</span
                        >
                      </span>
                      @if (l.rating) {
                        <span class="odv-badge" [class]="ratingTones[l.rating]">{{
                          ratingLabels[l.rating]
                        }}</span>
                      }
                    </div>
                    @if (l.note) {
                      <p>{{ l.note }}</p>
                    }
                    @if (l.rating && l.comment) {
                      <p class="rounded-lg bg-violet-50 p-2 dark:bg-violet-950/40">
                        "{{ l.comment }}"
                      </p>
                    }
                    @if (!l.rating || reviewing() === l.id) {
                      <input
                        class="odv-input text-xs"
                        placeholder="Yorumunuz (isteğe bağlı)"
                        [attr.aria-label]="diet.clientName(l.clientId) + ' öğünü için yorum'"
                        [value]="comments()[l.id] ?? l.comment"
                        (input)="setComment(l.id, $any($event.target).value)"
                      />
                      <div class="flex gap-1.5">
                        @for (r of ratings; track r) {
                          <button
                            type="button"
                            class="odv-btn-secondary flex-1 justify-center !px-2 !text-xs"
                            (click)="rate(l.id, r)"
                          >
                            {{ ratingLabels[r] }}
                          </button>
                        }
                      </div>
                    } @else {
                      <button
                        type="button"
                        class="odv-btn-ghost !text-xs"
                        (click)="reviewing.set(l.id)"
                      >
                        Değiştir
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="photo_camera"
                title="Değerlendirilecek öğün yok"
                body="Danışanlarınız portaldan öğün fotoğrafı gönderdiğinde burada görünür."
              />
            </div>
          }
        }

        @case ('surveys') {
          <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div class="odv-card p-4">
              <span class="odv-eyebrow">Yanıt</span
              ><strong class="tabular mt-1 block text-2xl">{{ summary().count }}</strong>
            </div>
            <div class="odv-card p-4">
              <span class="odv-eyebrow">Ortalama</span
              ><strong class="tabular mt-1 block text-2xl"
                >{{ summary().average ?? '–' }}
                <small class="text-xs text-slate-400">/ 5</small></strong
              >
            </div>
            <div class="odv-card p-4">
              <span class="odv-eyebrow">NPS</span
              ><strong class="tabular mt-1 block text-2xl">{{ summary().nps ?? '–' }}</strong>
            </div>
            <div class="odv-card p-4">
              <span class="odv-eyebrow">Google'a yönlenen</span
              ><strong class="tabular mt-1 block text-2xl">{{ summary().reviewOffers }}</strong>
            </div>
          </div>
          @if (!engage.site().googleReviewUrl) {
            <p class="text-xs text-slate-500">
              Memnun danışanları Google yorumuna yönlendirmek için
              <a
                routerLink="/site"
                class="font-semibold text-violet-700 underline dark:text-violet-300"
                >Klinik sitesi</a
              >
              ayarlarına Google yorum linkinizi ekleyin.
            </p>
          }
          @if (engage.surveys().length) {
            <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
              @for (s of engage.surveys(); track s.id) {
                <li class="flex flex-wrap items-start gap-3 px-5 py-3.5 text-sm">
                  <span class="tabular w-20 text-amber-500" [attr.aria-label]="s.score + ' / 5'">{{
                    stars(s.score)
                  }}</span>
                  <span class="min-w-0 flex-1">
                    <strong>{{ s.clientName || diet.clientName(s.clientId) }}</strong>
                    @if (s.comment) {
                      <span class="block text-xs text-slate-600 dark:text-slate-300">{{
                        s.comment
                      }}</span>
                    }
                  </span>
                  <span class="text-xs text-slate-500">{{ s.createdAt | date: 'd MMM y' }}</span>
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="sentiment_satisfied"
                title="Henüz anket yanıtı yok"
                body="Tamamlanan her görüşmeden sonra danışan portalında kısa bir değerlendirme sorulur."
              />
            </div>
          }
        }

        @case ('consents') {
          <p class="text-xs text-slate-500">
            Onam metnini
            <a
              routerLink="/site"
              class="font-semibold text-violet-700 underline dark:text-violet-300"
              >Klinik sitesi</a
            >
            ayarlarından düzenleyebilirsiniz; metin değişince danışanlardan yeniden imza istenir.
          </p>
          @if (engage.consentForms().length) {
            <ul class="grid gap-3 sm:grid-cols-2">
              @for (f of engage.consentForms(); track f.id) {
                <li class="odv-card p-4 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    <strong class="text-sm">{{ f.fullName }}</strong>
                    <span class="odv-badge odv-tone-positive">v{{ f.formVersion }} imzalı</span>
                  </div>
                  <p class="mt-1 text-slate-500">
                    {{ f.formTitle }} · {{ f.signedAt | date: 'd MMM y HH:mm' }}
                  </p>
                  <img
                    [src]="f.signature"
                    [alt]="f.fullName + ' imzası'"
                    class="mt-2 h-16 rounded bg-white object-contain"
                  />
                  <button
                    type="button"
                    class="odv-btn-ghost mt-1 !text-xs"
                    (click)="printConsent(f.id)"
                  >
                    <span class="material-symbols-rounded !text-base" aria-hidden="true">print</span
                    >Yazdır / PDF
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="draw"
                title="İmzalı onam formu yok"
                body="Danışanlar portala girdiğinde onam formunu parmağıyla imzalar."
              />
            </div>
          }
        }

        @case ('loyalty') {
          <p class="text-xs text-slate-500">
            {{ rules().stampsForReward }} damgada ödül: <strong>{{ rules().rewardText }}</strong> ·
            anket başına {{ rules().pointsPerSurvey }} puan. Kuralları
            <a
              routerLink="/site"
              class="font-semibold text-violet-700 underline dark:text-violet-300"
              >Klinik sitesi</a
            >
            ayarlarından değiştirebilirsiniz.
          </p>
          <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
            @for (v of diet.activeClients(); track v.client.id) {
              <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <app-avatar [name]="v.fullName" size="sm" />
                <strong class="min-w-0 flex-1 truncate">{{ v.fullName }}</strong>
                <span class="odv-badge odv-tone-info">{{ card(v.client.id).points }} puan</span>
                <span class="odv-badge odv-tone-neutral"
                  >{{ card(v.client.id).stamps }}/{{ rules().stampsForReward }} damga</span
                >
                @if (card(v.client.id).rewardsEarned) {
                  <span class="odv-badge odv-tone-positive"
                    >{{ card(v.client.id).rewardsEarned }} ödül</span
                  >
                }
                <button
                  type="button"
                  class="odv-btn-secondary !px-2.5 !text-xs"
                  (click)="stamp(v.client.id)"
                >
                  +1 damga
                </button>
                <button
                  type="button"
                  class="odv-btn-ghost !px-2.5 !text-xs"
                  (click)="points(v.client.id)"
                >
                  +10 puan
                </button>
              </li>
            } @empty {
              <li>
                <app-empty-state
                  icon="loyalty"
                  title="Aktif danışan yok"
                  body="Danışan ekleyince sadakat kartları burada görünür."
                />
              </li>
            }
          </ul>
        }

        @case ('waitlist') {
          <form
            class="odv-card grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4"
            (submit)="addWait($event)"
          >
            <label class="block">
              <span class="odv-label">Danışan</span>
              <select
                class="odv-input"
                [value]="wl().clientId"
                (change)="pickWaitClient($any($event.target).value)"
              >
                <option value="">Yeni kişi</option>
                @for (v of diet.activeClients(); track v.client.id) {
                  <option [value]="v.client.id">{{ v.fullName }}</option>
                }
              </select>
            </label>
            <label class="block">
              <span class="odv-label">Ad soyad</span>
              <input
                class="odv-input"
                required
                [value]="wl().name"
                (input)="patchWait({ name: $any($event.target).value })"
              />
            </label>
            <label class="block">
              <span class="odv-label">Telefon</span>
              <input
                class="odv-input"
                type="tel"
                [value]="wl().phone"
                (input)="patchWait({ phone: $any($event.target).value })"
              />
            </label>
            <label class="block">
              <span class="odv-label">Uygun saatler</span>
              <input
                class="odv-input"
                placeholder="Örn. öğleden sonra"
                [value]="wl().preferredTimes"
                (input)="patchWait({ preferredTimes: $any($event.target).value })"
              />
            </label>
            <fieldset class="sm:col-span-2">
              <legend class="odv-label">Uygun günler</legend>
              <div class="flex flex-wrap gap-1.5">
                @for (d of weekdays; track $index) {
                  <button
                    type="button"
                    class="rounded-lg border px-2.5 py-1 text-xs font-bold"
                    [attr.aria-pressed]="wl().days.includes($index)"
                    [class]="
                      wl().days.includes($index)
                        ? 'border-violet-600 bg-violet-600 text-white'
                        : 'border-slate-200 dark:border-slate-700'
                    "
                    (click)="toggleDay($index)"
                  >
                    {{ d }}
                  </button>
                }
              </div>
            </fieldset>
            <label class="block">
              <span class="odv-label">Görüşme türü</span>
              <select
                class="odv-input"
                [value]="wl().channel"
                (change)="patchWait({ channel: $any($event.target).value })"
              >
                @for (c of channels; track c) {
                  <option [value]="c">{{ channelLabels[c] }}</option>
                }
              </select>
            </label>
            <div class="flex items-end">
              <button
                type="submit"
                class="odv-btn-primary w-full justify-center"
                [disabled]="!wl().name.trim()"
              >
                Listeye ekle
              </button>
            </div>
          </form>
          @if (waiting().length) {
            <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
              @for (w of waiting(); track w.id; let i = $index) {
                <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span class="tabular w-6 text-xs font-bold text-slate-400">{{ i + 1 }}.</span>
                  <span class="min-w-0 flex-1">
                    <strong>{{ w.name }}</strong>
                    <span class="block text-xs text-slate-500">
                      {{ dayList(w.preferredDays)
                      }}{{ w.preferredTimes ? ' · ' + w.preferredTimes : '' }} ·
                      {{ channelLabels[w.channel] }}{{ w.phone ? ' · ' + w.phone : '' }}
                    </span>
                  </span>
                  @if (w.phone) {
                    <a
                      class="odv-btn-secondary !px-2.5 !text-xs"
                      [href]="whatsapp(w.phone, w.name)"
                      target="_blank"
                      rel="noopener"
                      >WhatsApp</a
                    >
                  }
                  <button
                    type="button"
                    class="odv-btn-secondary !px-2.5 !text-xs"
                    (click)="engage.setWaitlistStatus(w.id, 'booked')"
                  >
                    Randevu verildi
                  </button>
                  <button
                    type="button"
                    class="odv-btn-ghost !px-2.5 !text-xs"
                    (click)="confirmRemoveWaitlist(w.id, w.name)"
                  >
                    Sil
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="hourglass_top"
                title="Bekleme listesi boş"
                body="Dolu günler için sıra bekleyen danışanları buraya ekleyin; iptal olduğunda ilk uygun kişiye haber verin."
              />
            </div>
          }
        }

        @case ('cash') {
          <div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <div class="odv-card p-4">
              <span class="odv-eyebrow">Son 90 gün tamamlanan seans</span
              ><strong class="tabular mt-1 block text-2xl">{{ cash().done }}</strong>
            </div>
            <div class="odv-card p-4">
              <span class="odv-eyebrow">Tahsilatı görünmeyen</span
              ><strong class="tabular mt-1 block text-2xl text-rose-600">{{
                cash().flagged.length
              }}</strong>
            </div>
            <div class="odv-card p-4">
              <span class="odv-eyebrow">Tahmini kaçak</span
              ><strong class="tabular mt-1 block text-2xl"
                >₺{{ cash().estimateTl | number: '1.0-0' }}</strong
              >
            </div>
          </div>
          <p class="text-xs text-slate-500">
            Tamamlanan bir görüşmenin {{ window }} gün öncesi ya da sonrasında o danışana ait ödeme
            kaydı yoksa listelenir. Paket ya da ücretsiz seansları "Sorun yok" ile işaretleyin.
          </p>
          @if (cash().flagged.length) {
            <ul class="odv-card divide-y divide-slate-100 dark:divide-slate-800">
              @for (c of cash().flagged; track c.id) {
                <li class="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span class="material-symbols-rounded text-rose-500" aria-hidden="true"
                    >money_off</span
                  >
                  <span class="min-w-0 flex-1">
                    <strong>{{ diet.clientName(c.clientId) }}</strong>
                    <span class="block text-xs text-slate-500"
                      >{{ c.at | date: 'd MMM y HH:mm' }} · {{ channelLabels[c.channel] }}</span
                    >
                  </span>
                  <a routerLink="/finance" class="odv-btn-secondary !px-2.5 !text-xs"
                    >Tahsilat ekle</a
                  >
                  <button
                    type="button"
                    class="odv-btn-ghost !px-2.5 !text-xs"
                    (click)="engage.toggleCashIgnored(c.id)"
                  >
                    Sorun yok
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="odv-card">
              <app-empty-state
                icon="verified"
                title="Kasa temiz"
                body="Son 90 günde ödemesi görünmeyen tamamlanmış seans yok."
              />
            </div>
          }
        }
      }
    </div>
  `,
})
export class EngagePage {
  readonly engage = inject(EngageStore);
  readonly diet = inject(DietStore);
  private readonly finance = inject(FinanceStore);
  private readonly notify = inject(Notify);

  readonly slotLabels = MEAL_SLOT_LABELS;
  readonly ratingLabels = MEAL_RATING_LABELS;
  readonly ratingTones = MEAL_RATING_TONES;
  readonly ratings: MealRating[] = ['great', 'ok', 'attention'];
  readonly weekdays = WEEKDAY_SHORT;
  readonly channelLabels = CHANNEL_LABELS;
  readonly channels = Object.keys(CHANNEL_LABELS) as ConsultationChannel[];
  readonly window = CASH_WINDOW_DAYS;

  readonly tab = signal<Tab>('meals');
  readonly mealFilter = signal<'pending' | 'all'>('pending');
  readonly reviewing = signal<string | null>(null);
  readonly comments = signal<Record<string, string>>({});
  readonly wl = signal({
    clientId: '',
    name: '',
    phone: '',
    preferredTimes: '',
    days: [] as number[],
    channel: 'clinic' as ConsultationChannel,
  });

  readonly summary = this.engage.surveySummary;
  readonly rules = computed(() => this.engage.site().loyalty);
  readonly meals = computed(() =>
    this.mealFilter() === 'pending' ? this.engage.pendingMealLogs() : this.engage.mealLogs(),
  );
  readonly waiting = computed(() => this.engage.waitlist().filter((w) => w.status === 'waiting'));

  readonly cash = computed(() => {
    const since = Date.now() - 90 * 86_400_000;
    const ignored = new Set(this.engage.cashIgnored());
    const windowMs = CASH_WINDOW_DAYS * 86_400_000;
    const payments = this.finance.payments().filter((p) => p.status !== 'cancelled');
    const done = this.diet
      .consultations()
      .filter((c) => c.status === 'done' && new Date(c.at).getTime() >= since);
    const flagged = done
      .filter((c) => !ignored.has(c.id))
      .filter((c) => {
        const t = new Date(c.at).getTime();
        return !payments.some((p) => {
          if (p.clientId !== c.clientId) return false;
          const pt = new Date(p.paidAt ?? p.createdAt).getTime();
          return Math.abs(pt - t) <= windowMs;
        });
      })
      .sort((a, b) => b.at.localeCompare(a.at));
    const prices = this.finance.packages().map((p) => p.amountTl / Math.max(1, p.sessions));
    const avgSession = prices.length ? prices.reduce((s, x) => s + x, 0) / prices.length : 0;
    return { done: done.length, flagged, estimateTl: flagged.length * avgSession };
  });

  readonly tabs: { key: Tab; label: string; count: () => number }[] = [
    { key: 'meals', label: 'Öğün günlüğü', count: () => this.engage.pendingMealLogs().length },
    { key: 'surveys', label: 'Memnuniyet', count: () => 0 },
    { key: 'consents', label: 'Onam formları', count: () => 0 },
    { key: 'loyalty', label: 'Sadakat', count: () => 0 },
    { key: 'waitlist', label: 'Bekleme listesi', count: () => this.waiting().length },
    { key: 'cash', label: 'Kasa kontrolü', count: () => this.cash().flagged.length },
  ];

  card(clientId: string) {
    return this.engage.loyaltyFor(clientId);
  }

  stars(n: number): string {
    const clamped = Math.max(0, Math.min(5, Math.round(Number.isFinite(n) ? n : 0)));
    return '★'.repeat(clamped) + '☆'.repeat(5 - clamped);
  }

  async confirmRemoveWaitlist(id: string, name: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Bekleme listesinden silinsin mi?',
      text: `${name} bekleme listesinden kaldırılacak.`,
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    await this.engage.removeWaitlist(id);
  }

  setComment(id: string, value: string): void {
    this.comments.update((c) => ({ ...c, [id]: value }));
  }

  async rate(id: string, rating: MealRating): Promise<void> {
    try {
      await this.engage.reviewMealLog(id, rating, this.comments()[id] ?? '');
      this.reviewing.set(null);
      this.notify.success('Değerlendirildi', 'Danışana mesaj olarak iletildi.');
    } catch {
      this.notify.error('Kaydedilemedi', 'Sunucuya ulaşılamadı.');
    }
  }

  async stamp(clientId: string): Promise<void> {
    await this.run(() =>
      this.engage.adjustLoyalty(clientId, this.rules().pointsPerConsultation, 1, 'Seans damgası'),
    );
  }

  async points(clientId: string): Promise<void> {
    await this.run(() => this.engage.adjustLoyalty(clientId, 10, 0, 'Manuel puan'));
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch {
      this.notify.error('Kaydedilemedi', 'Sunucuya ulaşılamadı.');
    }
  }

  printConsent(id: string): void {
    const f = this.engage.consentForms().find((x) => x.id === id);
    if (!f) return;
    const w = window.open('', '_blank', 'noopener=no');
    if (!w) return;
    const esc = (s: string) =>
      s.replace(
        /[&<>"]/g,
        (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] ?? ch,
      );
    w.document.write(
      `<!doctype html><meta charset="utf-8"><title>${esc(f.formTitle)}</title>` +
        `<body style="font-family:system-ui;max-width:720px;margin:40px auto;line-height:1.6">` +
        `<h1 style="font-size:20px">${esc(f.formTitle)}</h1><p>${esc(f.formText)}</p>` +
        `<p><strong>Ad soyad:</strong> ${esc(f.fullName)}<br><strong>Tarih:</strong> ${new Date(f.signedAt).toLocaleString('tr-TR')}<br><strong>Form sürümü:</strong> ${esc(f.formVersion)}</p>` +
        `<img src="${f.signature}" alt="İmza" style="height:90px"></body>`,
    );
    w.document.close();
    w.print();
  }

  patchWait(p: Partial<ReturnType<typeof this.wl>>): void {
    this.wl.update((w) => ({ ...w, ...p }));
  }

  pickWaitClient(clientId: string): void {
    const c = this.diet.clients().find((x) => x.id === clientId);
    this.patchWait({
      clientId,
      name: c ? `${c.firstName} ${c.lastName}` : '',
      phone: c?.phone ?? '',
    });
  }

  toggleDay(d: number): void {
    this.wl.update((w) => ({
      ...w,
      days: w.days.includes(d) ? w.days.filter((x) => x !== d) : [...w.days, d].sort(),
    }));
  }

  addWait(event: Event): void {
    event.preventDefault();
    const w = this.wl();
    this.engage.addWaitlist({
      clientId: w.clientId || null,
      name: w.name.trim(),
      phone: w.phone.trim(),
      preferredDays: w.days,
      preferredTimes: w.preferredTimes.trim(),
      channel: w.channel,
      note: '',
    });
    this.wl.set({
      clientId: '',
      name: '',
      phone: '',
      preferredTimes: '',
      days: [],
      channel: 'clinic',
    });
    this.notify.success('Bekleme listesine eklendi');
  }

  dayList(days: readonly number[]): string {
    return days.length ? days.map((d) => WEEKDAY_SHORT[d]).join(', ') : 'Her gün';
  }

  whatsapp(phone: string, name: string): string {
    const digits = phone.replace(/\D/g, '').replace(/^0/, '90');
    const text = `Merhaba ${name}, bekleme listesindeydiniz; size uygun bir randevu saati açıldı. Onaylamak ister misiniz?`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }
}
