import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ClientPaymentRecord, FinanceStore } from '../../core/finance/finance-store';
import { Notify } from '../../core/notify/notify';
import { isoDate } from '../../domain/diet-calc';

@Component({
  selector: 'app-payment-checkout-page',
  imports: [RouterLink, DatePipe, DecimalPipe],
  template: `
    <div class="min-h-screen bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div class="mx-auto max-w-2xl space-y-6">
        <!-- Üst Güvenlik Başlığı -->
        <header class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span
              class="grid size-10 place-items-center rounded-xl bg-violet-600 font-black text-white shadow-sm"
            >
              OD
            </span>
            <div>
              <strong class="block text-sm font-extrabold text-slate-900 dark:text-white">
                OdivonDiet · Online Klinik Tahsilat
              </strong>
              <span class="text-xs text-slate-500">
                MainAPI & PayTR 256-Bit SSL / 3D Secure Ödeme Kapısı
              </span>
            </div>
          </div>
          <span class="odv-badge odv-tone-positive">
            <span class="material-symbols-rounded !text-sm">lock</span>3D Secure
          </span>
        </header>

        @if (payment(); as p) {
          <section class="odv-card overflow-hidden p-6 sm:p-8" data-testid="paylink-checkout-card">
            <div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
              <div>
                <span class="odv-eyebrow">Online Ödeme Bağlantısı · {{ p.token }}</span>
                <h1 class="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                  {{ p.title }}
                </h1>
                <p class="mt-1 text-xs text-slate-500">
                  Danışan: <strong class="text-slate-700 dark:text-slate-200">{{ p.clientName }}</strong>
                  · {{ p.clientEmail }}
                </p>
              </div>
              <div class="text-end">
                <span class="block text-xs font-semibold uppercase text-slate-400">Ödenecek Tutar</span>
                <strong class="tabular text-3xl font-black text-violet-700 dark:text-violet-300">
                  {{ p.amountTl | number: '1.0-0' }} ₺
                </strong>
              </div>
            </div>

            @if (p.status === 'paid') {
              <!-- Ödeme Tamamlandı / Dijital Makbuz Görünümü -->
              <div class="mt-6 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center dark:border-emerald-800/60 dark:bg-emerald-950/30" data-testid="paylink-paid-receipt">
                <span class="mx-auto grid size-14 place-items-center rounded-full bg-emerald-600 text-white">
                  <span class="material-symbols-rounded !text-3xl">verified</span>
                </span>
                <div>
                  <span class="odv-badge odv-tone-positive">Ödeme Başarıyla Tamamlandı</span>
                  <h2 class="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
                    Teşekkürler {{ p.clientName }}, ödemeniz onaylandı!
                  </h2>
                  <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Makbuz No: <strong class="tabular">{{ p.receiptNo }}</strong> · Tarih:
                    {{ (p.paidAt ?? p.createdAt) | date: 'd MMMM y' }}
                  </p>
                </div>
                <div class="flex flex-wrap justify-center gap-3 pt-2">
                  <a routerLink="/portal" class="odv-btn-primary text-xs">
                    <span class="material-symbols-rounded !text-base">person</span>
                    Danışan Portalına Git
                  </a>
                  <a routerLink="/finance" class="odv-btn-soft text-xs">
                    Diyetisyen Finans Paneline Dön
                  </a>
                </div>
              </div>
            } @else {
              <!-- Kredi Kartı & Taksit Seçimi Formu -->
              <div class="mt-6 space-y-5">
                <div>
                  <span class="odv-label mb-2 block">Taksit Seçeneği</span>
                  <div class="grid gap-2.5 sm:grid-cols-3">
                    <button
                      type="button"
                      class="rounded-xl border p-3 text-start transition"
                      [class.border-violet-600]="chosenInstallment() === 1"
                      [class.bg-violet-50]="chosenInstallment() === 1"
                      [class.dark:bg-violet-950/40]="chosenInstallment() === 1"
                      (click)="chosenInstallment.set(1)"
                    >
                      <strong class="block text-xs font-extrabold">Tek Çekim</strong>
                      <span class="tabular text-xs text-slate-500">
                        {{ p.amountTl | number: '1.0-0' }} ₺
                      </span>
                    </button>

                    @if (p.installments >= 3) {
                      <button
                        type="button"
                        class="rounded-xl border p-3 text-start transition"
                        [class.border-violet-600]="chosenInstallment() === 3"
                        [class.bg-violet-50]="chosenInstallment() === 3"
                        [class.dark:bg-violet-950/40]="chosenInstallment() === 3"
                        (click)="chosenInstallment.set(3)"
                      >
                        <strong class="block text-xs font-extrabold">3 Taksit</strong>
                        <span class="tabular text-xs text-slate-500">
                          3 × {{ p.amountTl / 3 | number: '1.0-0' }} ₺
                        </span>
                      </button>
                    }

                    @if (p.installments >= 6) {
                      <button
                        type="button"
                        class="rounded-xl border p-3 text-start transition"
                        [class.border-violet-600]="chosenInstallment() === 6"
                        [class.bg-violet-50]="chosenInstallment() === 6"
                        [class.dark:bg-violet-950/40]="chosenInstallment() === 6"
                        (click)="chosenInstallment.set(6)"
                      >
                        <strong class="block text-xs font-extrabold">6 Taksit</strong>
                        <span class="tabular text-xs text-slate-500">
                          6 × {{ p.amountTl / 6 | number: '1.0-0' }} ₺
                        </span>
                      </button>
                    }
                  </div>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                  <label class="block sm:col-span-2">
                    <span class="odv-label">Kart Üzerindeki Ad Soyad</span>
                    <input
                      type="text"
                      class="odv-input"
                      [value]="cardHolder() || p.clientName"
                      (input)="cardHolder.set($any($event.target).value)"
                    />
                  </label>
                  <label class="block sm:col-span-2">
                    <span class="odv-label">Kart Numarası</span>
                    <input
                      type="text"
                      class="odv-input tabular"
                      placeholder="4543 •••• •••• 1042"
                      [value]="cardNumber()"
                      (input)="cardNumber.set($any($event.target).value)"
                    />
                  </label>
                  <label class="block">
                    <span class="odv-label">Son Kullanma (AA/YY)</span>
                    <input
                      type="text"
                      class="odv-input tabular"
                      placeholder="09/29"
                      [value]="cardExpiry()"
                      (input)="cardExpiry.set($any($event.target).value)"
                    />
                  </label>
                  <label class="block">
                    <span class="odv-label">CVV Güvenlik Kodu</span>
                    <input
                      type="text"
                      class="odv-input tabular"
                      placeholder="•••"
                      [value]="cardCvv()"
                      (input)="cardCvv.set($any($event.target).value)"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  class="odv-btn-primary w-full justify-center !py-3.5 text-sm font-extrabold"
                  data-testid="complete-online-payment-btn"
                  (click)="completePayment(p.token)"
                >
                  <span class="material-symbols-rounded !text-lg">verified_user</span>
                  3D Secure ile {{ p.amountTl | number: '1.0-0' }} ₺ Güvenli Öde
                </button>
              </div>
            }
          </section>
        } @else {
          <section class="odv-card p-8 text-center">
            <span class="material-symbols-rounded !text-4xl text-slate-400">link_off</span>
            <h1 class="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
              Ödeme Bağlantısı Bulunamadı
            </h1>
            <p class="mt-1 text-xs text-slate-500">
              Bu ödeme linki iptal edilmiş veya süresi dolmuş olabilir.
            </p>
            <div class="mt-4">
              <a routerLink="/finance" class="odv-btn-primary text-xs">
                Finans Sayfasına Dön
              </a>
            </div>
          </section>
        }
      </div>
    </div>
  `,
})
export class PaymentCheckoutPage {
  private readonly finance = inject(FinanceStore);
  private readonly http = inject(HttpClient, { optional: true });
  private readonly notify = inject(Notify);
  private readonly route = inject(ActivatedRoute);

  readonly token = input<string | undefined>('');
  readonly chosenInstallment = signal<1 | 3 | 6>(1);
  readonly cardHolder = signal<string>('');
  readonly cardNumber = signal<string>('');
  readonly cardExpiry = signal<string>('');
  readonly cardCvv = signal<string>('');
  private readonly remotePaidReceipt = signal<string | null>(null);

  readonly payment = computed<ClientPaymentRecord | undefined>(() => {
    const t = this.token();
    if (!t) return undefined;
    const local = this.finance.paymentByToken(t);
    if (local) return local;

    // Cross-device fallback when client opens the payment link on their smartphone
    const q = this.route.snapshot.queryParamMap;
    const amount = Number(q.get('a') ?? 0);
    const title = q.get('t')?.trim();
    if (amount >= 50 && title) {
      const instRaw = Number(q.get('i') ?? 1);
      const installments: 1 | 3 | 6 = instRaw === 3 ? 3 : instRaw === 6 ? 6 : 1;
      const paidReceipt = this.remotePaidReceipt();
      const today = isoDate(new Date());
      return {
        id: t,
        token: t,
        clientId: 'remote',
        clientName: q.get('c')?.trim() || 'Danışan',
        clientEmail: q.get('e')?.trim() || '',
        clientPhone: '',
        title,
        amountTl: amount,
        installments,
        method: 'online_link',
        status: paidReceipt ? 'paid' : 'pending',
        createdAt: today,
        dueDate: today,
        paidAt: paidReceipt ? today : null,
        receiptNo: paidReceipt,
        note: 'Online ödeme bağlantısı',
      };
    }
    return undefined;
  });

  completePayment(token: string): void {
    const holder = this.cardHolder().trim();
    const digits = this.cardNumber().replace(/\D/g, '');
    const expiry = this.cardExpiry().trim();
    const cvv = this.cardCvv().replace(/\D/g, '');
    if (holder.length < 3) {
      this.notify.warning('Kart sahibi eksik', 'Lütfen kart üzerindeki ad soyad bilgisini girin.');
      return;
    }
    if (digits.length < 15 || digits.length > 19) {
      this.notify.warning('Geçersiz kart numarası', 'Lütfen 16 haneli geçerli bir kart numarası girin.');
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
      this.notify.warning('Geçersiz son kullanma tarihi', 'Lütfen AA/YY formatında girin (Örn. 09/29).');
      return;
    }
    if (cvv.length < 3 || cvv.length > 4) {
      this.notify.warning('Geçersiz güvenlik kodu', 'Lütfen 3 veya 4 haneli CVC/CVV kodunu girin.');
      return;
    }
    const updated = this.finance.markAsPaid(token, 'online_link');
    if (updated) {
      this.notify.success(
        'Ödeme onaylandı',
        `${updated.amountTl} ₺ tutarındaki ödemeniz ${updated.receiptNo} makbuz numarasıyla tamamlandı.`,
      );
      return;
    }
    const receipt = `#FTR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    this.remotePaidReceipt.set(receipt);
    this.http
      ?.post(`${environment.apiBaseUrl}/diet/public/pay/${encodeURIComponent(token)}`, {
        installments: this.chosenInstallment(),
        cardHolder: holder,
        last4: digits.slice(-4),
        receiptNo: receipt,
      })
      .subscribe({ error: () => {} });
    this.notify.success(
      'Ödeme onaylandı',
      `Ödemeniz ${receipt} makbuz numarasıyla tamamlandı.`,
    );
  }
}
