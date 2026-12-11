import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PLANS, TRIAL_DAYS, formatTry } from '../../domain/billing';
import { LAUNCH_OFFER, SALES_CONTACT, whatsappLink } from '../../domain/sales-contact';

/** Packages with prices on the landing page. */
@Component({
  selector: 'app-pricing-section',
  imports: [RouterLink],
  template: `
    <section id="fiyatlar" class="py-16 lg:py-20" aria-labelledby="pricing-title">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="text-center">
          <span class="odv-eyebrow text-violet-700 dark:text-violet-300">Fiyatlar</span>
          <h2 id="pricing-title" class="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl">
            Sade fiyatlar, sürpriz yok
          </h2>
          <p class="mx-auto mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            {{ trialDays }} gün tüm özellikleri ücretsiz deneyin, kart bilgisi gerekmez. Yıllık
            ödemede 2 ay bedava. Fiyatlara KDV dahildir.
          </p>
        </div>
        @if (offer; as o) {
          <div
            class="mx-auto mt-6 flex max-w-3xl items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <span class="material-symbols-rounded" aria-hidden="true">workspace_premium</span>
            <div>
              <strong>{{ o.title }}</strong>
              <p>{{ o.body }}</p>
            </div>
          </div>
        }
        <div class="mt-8 grid gap-5 md:grid-cols-3">
          @for (plan of plans; track plan.id) {
            <article
              class="odv-card flex flex-col p-6"
              [class.ring-2]="plan.highlight"
              [class.ring-violet-500]="plan.highlight"
            >
              <div class="flex items-center justify-between">
                <h3 class="text-lg font-extrabold">{{ plan.name }}</h3>
                @if (plan.highlight) {
                  <span
                    class="rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-bold text-white"
                    >En çok tercih edilen</span
                  >
                }
              </div>
              <p class="mt-1 text-xs text-slate-500">{{ plan.tagline }}</p>
              <p class="mt-4">
                <span class="text-3xl font-extrabold">{{ price(plan.monthlyPrice) }}</span>
                <span class="text-sm text-slate-500"> / ay</span>
              </p>
              <p class="text-xs text-slate-500">
                Yıllık ödemede aylık {{ price(plan.yearlyMonthlyPrice) }}
              </p>
              <ul class="mt-4 flex-1 space-y-2 text-sm">
                @for (f of plan.features; track f) {
                  <li class="flex items-start gap-2">
                    <span
                      class="material-symbols-rounded !text-base text-emerald-600"
                      aria-hidden="true"
                      >check_circle</span
                    >{{ f }}
                  </li>
                }
              </ul>
              <a
                routerLink="/register"
                class="mt-6 justify-center"
                [class]="plan.highlight ? 'odv-btn-primary' : 'odv-btn-secondary'"
                >{{ trialDays }} gün ücretsiz dene</a
              >
            </article>
          }
        </div>
        <p class="mt-5 text-center text-xs text-slate-500">
          Excel'deki danışan listenizi tek seferde aktarın. Başka programdan geçerken kurulumda
          yardımcı oluyoruz.
        </p>
      </div>
    </section>
  `,
})
export class PricingSection {
  readonly plans = PLANS;
  readonly trialDays = TRIAL_DAYS;
  readonly offer = LAUNCH_OFFER;
  readonly price = formatTry;
}

/** "15 dakikalık demo isteyin" form; goes to MainAPI and the sales inbox. */
@Component({
  selector: 'app-demo-request',
  imports: [RouterLink],
  template: `
    <section id="demo" class="py-16 lg:py-20" aria-labelledby="demo-title">
      <div class="mx-auto grid max-w-5xl gap-8 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
        <div>
          <span class="odv-eyebrow text-violet-700 dark:text-violet-300">Canlı demo</span>
          <h2 id="demo-title" class="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            15 dakikada size gösterelim
          </h2>
          <p class="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
            Numaranızı bırakın, sizi arayıp OdivonDiet'i kendi çalışma şeklinize göre gösterelim.
            Danışan listenizi aktarmanıza ve klinik sitenizi kurmanıza da yardım ederiz.
          </p>
          <ul class="mt-4 space-y-2 text-sm">
            <li class="flex gap-2">
              <span class="material-symbols-rounded !text-base text-emerald-600" aria-hidden="true"
                >check</span
              >Kurulum ve veri aktarımı desteği
            </li>
            <li class="flex gap-2">
              <span class="material-symbols-rounded !text-base text-emerald-600" aria-hidden="true"
                >check</span
              >Kart bilgisi olmadan {{ trialDays }} gün deneme
            </li>
            <li class="flex gap-2">
              <span class="material-symbols-rounded !text-base text-emerald-600" aria-hidden="true"
                >check</span
              >Taahhüt yok, istediğiniz zaman bırakın
            </li>
          </ul>
          @if (whatsapp) {
            <a
              [href]="whatsapp"
              target="_blank"
              rel="noopener"
              class="odv-btn-secondary mt-5 !text-sm"
            >
              <span class="material-symbols-rounded !text-lg" aria-hidden="true">chat</span>
              WhatsApp'tan yazın
            </a>
          }
        </div>
        <form class="odv-card space-y-3 p-6" (submit)="send($event)" novalidate>
          @if (sent()) {
            <div class="py-8 text-center">
              <span class="material-symbols-rounded !text-4xl text-emerald-600" aria-hidden="true"
                >task_alt</span
              >
              <h3 class="mt-2 text-lg font-extrabold">Talebinizi aldık</h3>
              <p class="mt-1 text-sm text-slate-500">En kısa sürede sizi arayacağız.</p>
              <a routerLink="/register" class="odv-btn-primary mt-4">Bu arada ücretsiz deneyin</a>
            </div>
          } @else {
            <label class="block">
              <span class="odv-label">Ad soyad</span>
              <input
                class="odv-input"
                name="name"
                autocomplete="name"
                required
                [value]="name()"
                (input)="name.set(val($event))"
              />
            </label>
            <label class="block">
              <span class="odv-label">Klinik / muayenehane</span>
              <input
                class="odv-input"
                name="clinic"
                autocomplete="organization"
                [value]="clinic()"
                (input)="clinic.set(val($event))"
              />
            </label>
            <label class="block">
              <span class="odv-label">Telefon</span>
              <input
                class="odv-input"
                type="tel"
                name="phone"
                autocomplete="tel"
                required
                placeholder="05xx xxx xx xx"
                [value]="phone()"
                (input)="phone.set(val($event))"
              />
            </label>
            <label class="block">
              <span class="odv-label">E-posta (isteğe bağlı)</span>
              <input
                class="odv-input"
                type="email"
                name="email"
                autocomplete="email"
                [value]="email()"
                (input)="email.set(val($event))"
              />
            </label>
            <p class="text-[11px] leading-relaxed text-slate-500">
              Bilgileriniz yalnızca sizinle iletişim kurmak için kullanılır.
              <a routerLink="/yasal/kvkk-aydinlatma" class="underline">Aydınlatma Metni</a>
            </p>
            @if (error()) {
              <p
                role="alert"
                class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
              >
                {{ error() }}
              </p>
            }
            <button type="submit" class="odv-btn-primary w-full justify-center" [disabled]="busy()">
              {{ busy() ? 'Gönderiliyor…' : 'Demo isteyin' }}
            </button>
          }
        </form>
      </div>
    </section>
  `,
})
export class DemoRequestSection {
  private readonly http = inject(HttpClient, { optional: true });
  readonly trialDays = TRIAL_DAYS;
  readonly whatsapp = whatsappLink('Merhaba, OdivonDiet hakkında bilgi almak istiyorum.');
  readonly name = signal('');
  readonly clinic = signal('');
  readonly phone = signal('');
  readonly email = signal('');
  readonly busy = signal(false);
  readonly sent = signal(false);
  readonly error = signal('');

  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  async send(event: Event): Promise<void> {
    event.preventDefault();
    const phone = this.phone().replace(/[^\d+]/g, '');
    if (this.name().trim().length < 2 || phone.length < 10) {
      this.error.set('Adınızı ve telefon numaranızı yazın.');
      return;
    }
    const email = this.email().trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.error.set('E-posta adresi geçersiz.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        this.http!.post(`${environment.apiBaseUrl}/diet/public/demo-request`, {
          name: this.name().trim(),
          clinic: this.clinic().trim() || undefined,
          phone: this.phone().trim(),
          email: email || undefined,
        }),
      );
      this.sent.set(true);
    } catch {
      this.error.set(
        `Şu an gönderilemedi. Lütfen ${SALES_CONTACT.email} adresine yazın ya da biraz sonra tekrar deneyin.`,
      );
    } finally {
      this.busy.set(false);
    }
  }
}
