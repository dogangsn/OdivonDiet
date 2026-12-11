import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ReferralStore } from '../../core/billing/referral-store';
import { Notify } from '../../core/notify/notify';

/** "Tavsiye et, 1 ay kazan" card on the subscription page. Hidden when the server has no program. */
@Component({
  selector: 'app-referral-card',
  imports: [DatePipe],
  template: `
    @if (referrals.overview(); as r) {
      <section
        class="odv-card overflow-hidden border-violet-200 dark:border-violet-900"
        aria-labelledby="referral-title"
      >
        <div
          class="grid gap-5 bg-gradient-to-br from-violet-50 to-emerald-50/60 p-5 sm:p-6 md:grid-cols-[1.2fr_1fr] dark:from-violet-950/40 dark:to-emerald-950/20"
        >
          <div>
            <span class="odv-eyebrow text-violet-700 dark:text-violet-300">Tavsiye programı</span>
            <h2 id="referral-title" class="mt-1 text-lg font-extrabold">
              Meslektaşınızı davet edin, 1 ay bedava kullanın
            </h2>
            <p class="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Bağlantınızla kayıt olan diyetisyen {{ r.trialDays }} gün ücretsiz dener. Paket satın
              aldığında aboneliğinize {{ r.rewardDays }} gün eklenir. Sınır yok: 12 meslektaş, 1 yıl
              bedava.
            </p>
            <div class="mt-4 flex flex-wrap items-center gap-2">
              <code
                class="max-w-full truncate rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-800 dark:border-violet-900 dark:bg-slate-900 dark:text-violet-200"
                >{{ r.link }}</code
              >
              <button type="button" class="odv-btn-primary !py-2 !text-xs" (click)="copy(r.link)">
                <span class="material-symbols-rounded !text-base" aria-hidden="true">{{
                  copied() ? 'check' : 'content_copy'
                }}</span>
                {{ copied() ? 'Kopyalandı' : 'Bağlantıyı kopyala' }}
              </button>
              <a
                class="odv-btn-secondary !py-2 !text-xs"
                target="_blank"
                rel="noopener"
                [href]="whatsapp()"
              >
                <span class="material-symbols-rounded !text-base" aria-hidden="true">share</span>
                WhatsApp'ta paylaş
              </a>
            </div>
          </div>
          <div class="rounded-2xl bg-white/80 p-4 dark:bg-slate-900/70">
            <div class="flex items-baseline justify-between">
              <span class="text-xs font-bold text-slate-500">Kazandığınız süre</span>
              <span class="text-2xl font-extrabold text-emerald-600">{{ r.earnedDays }} gün</span>
            </div>
            @if (r.referrals.length) {
              <ul class="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                @for (x of r.referrals; track $index) {
                  <li class="flex items-center justify-between gap-2 py-2">
                    <span class="truncate font-semibold">{{ x.name }}</span>
                    <span class="shrink-0 text-slate-500">
                      {{ x.joinedAt | date: 'd MMM' }} ·
                      @if (x.rewardedAt) {
                        <span class="font-bold text-emerald-600">+{{ r.rewardDays }} gün</span>
                      } @else {
                        denemede
                      }
                    </span>
                  </li>
                }
              </ul>
            } @else {
              <p class="mt-3 text-xs text-slate-500">
                Henüz bağlantınızla kayıt olan yok. Diyetisyen gruplarınızda paylaşmayı deneyin.
              </p>
            }
          </div>
        </div>
      </section>
    }
  `,
})
export class ReferralCard {
  readonly referrals = inject(ReferralStore);
  private readonly notify = inject(Notify);
  readonly copied = signal(false);

  readonly whatsapp = computed(() => {
    const r = this.referrals.overview();
    const text = `Danışan takibini OdivonDiet ile yapıyorum: beslenme planı, ölçüm, randevu ve danışan uygulaması tek yerde. Bu bağlantıyla kayıt olursan 30 gün ücretsiz deneyebilirsin: ${r?.link ?? ''}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  });

  constructor() {
    void this.referrals.load();
  }

  async copy(link: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    } catch {
      this.notify.info('Bağlantınız', link);
    }
  }
}
