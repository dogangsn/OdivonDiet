import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Notify } from '../../core/notify/notify';
import { environment } from '../../../environments/environment';

interface KeysView {
  configured: boolean;
  enabled: boolean;
  mode: 'sandbox' | 'live';
  apiKeyHint: string | null;
  secretKeyHint: string | null;
  lastTest: { ok: boolean; message: string | null; at: string } | null;
}

function unwrap<T>(value: T | { data: T }): T {
  return value && typeof value === 'object' && 'data' in (value as object) ? (value as { data: T }).data : (value as T);
}

/** The clinic's own iyzico keys: card payments on the clinic website go to its merchant account. */
@Component({
  selector: 'app-payment-keys-card',
  imports: [DatePipe],
  template: `
    <section class="odv-card space-y-4 p-5" aria-labelledby="keys-title">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="keys-title" class="text-sm font-bold">Kartla ödeme (iyzico)</h2>
        @if (view(); as v) {
          <span class="odv-badge">{{ v.configured ? (v.enabled ? (v.mode === 'live' ? 'Canlı' : 'Test') : 'Kapalı') : 'Kurulmadı' }}</span>
        }
      </div>
      <p class="text-xs text-slate-500">
        Sitede kartla satılan paket ve hediye çeklerinin parası doğrudan kliniğinizin iyzico hesabına geçer. Anahtarları
        iyzico panelinde Ayarlar → Firma Ayarları'nda bulabilirsiniz. Anahtarlar şifreli saklanır; burada yalnızca son 4 karakteri görünür.
      </p>
      @if (loadError()) {
        <p class="text-xs text-amber-700 dark:text-amber-300">{{ loadError() }}</p>
      }
      <form class="grid gap-4 sm:grid-cols-2" (submit)="save($event)">
        <label class="block text-xs font-semibold"
          >API key
          <input class="odv-input mt-1" autocomplete="off" [placeholder]="view()?.apiKeyHint ? '••••' + view()!.apiKeyHint : ''" [value]="apiKey()" (input)="apiKey.set(val($event))" />
        </label>
        <label class="block text-xs font-semibold"
          >Secret key
          <input class="odv-input mt-1" type="password" autocomplete="off" [placeholder]="view()?.secretKeyHint ? '••••' + view()!.secretKeyHint : ''" [value]="secretKey()" (input)="secretKey.set(val($event))" />
        </label>
        <label class="block text-xs font-semibold"
          >Ortam
          <select class="odv-input mt-1" [value]="mode()" (change)="mode.set($any(val($event)))">
            <option value="sandbox">Test (sandbox)</option>
            <option value="live">Canlı</option>
          </select>
        </label>
        <label class="flex items-center gap-2 self-end text-sm">
          <input type="checkbox" [checked]="enabled()" (change)="enabled.set(check($event))" />
          Sitede kartla ödemeyi aç
        </label>
        @if (view()?.lastTest; as t) {
          <p class="text-xs sm:col-span-2" [class.text-emerald-700]="t.ok" [class.text-rose-700]="!t.ok">
            Son deneme {{ t.at | date: 'd MMM HH:mm' }}: {{ t.ok ? 'anahtarlar doğru' : t.message || 'doğrulanamadı' }}
          </p>
        }
        <div class="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" class="odv-btn-primary" [disabled]="busy()">Kaydet</button>
          <button type="button" class="odv-btn-secondary" [disabled]="busy()" (click)="test()">Anahtarları dene</button>
        </div>
      </form>
    </section>
  `,
})
export class PaymentKeysCard {
  private readonly http = inject(HttpClient);
  private readonly notify = inject(Notify);
  private readonly url = `${environment.apiBaseUrl}/diet/payment-settings`;

  readonly view = signal<KeysView | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly apiKey = signal('');
  readonly secretKey = signal('');
  readonly mode = signal<'sandbox' | 'live'>('sandbox');
  readonly enabled = signal(true);

  constructor() {
    void this.load();
  }

  val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  check(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  private apply(v: KeysView): void {
    this.view.set(v);
    this.mode.set(v.mode);
    this.enabled.set(v.configured ? v.enabled : true);
  }

  private async load(): Promise<void> {
    try {
      this.apply(unwrap(await firstValueFrom(this.http.get<KeysView | { data: KeysView }>(this.url))));
    } catch (e) {
      this.loadError.set(
        e instanceof HttpErrorResponse && e.status === 403
          ? 'Ödeme anahtarlarını yalnızca klinik yöneticisi görebilir.'
          : 'Ödeme ayarları okunamadı (sunucu güncellemesi bekleniyor olabilir).',
      );
    }
  }

  private body() {
    return {
      ...(this.apiKey().trim() ? { apiKey: this.apiKey().trim() } : {}),
      ...(this.secretKey().trim() ? { secretKey: this.secretKey().trim() } : {}),
      mode: this.mode(),
      enabled: this.enabled(),
    };
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.busy.set(true);
    try {
      this.apply(unwrap(await firstValueFrom(this.http.put<KeysView | { data: KeysView }>(this.url, this.body()))));
      this.apiKey.set('');
      this.secretKey.set('');
      this.notify.success('Ödeme ayarları kaydedildi');
    } catch (e) {
      this.notify.error('Kaydedilemedi', this.message(e));
    } finally {
      this.busy.set(false);
    }
  }

  async test(): Promise<void> {
    this.busy.set(true);
    try {
      const res = unwrap(await firstValueFrom(this.http.post<{ ok: boolean; message?: string } | { data: { ok: boolean; message?: string } }>(`${this.url}/test`, this.body())));
      if (res.ok) this.notify.success('Anahtarlar doğru', 'iyzico bağlantısı başarılı.');
      else this.notify.error('Anahtarlar doğrulanamadı', res.message ?? undefined);
      await this.load();
    } catch (e) {
      this.notify.error('Denenemedi', this.message(e));
    } finally {
      this.busy.set(false);
    }
  }

  private message(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      const body = e.error as { error?: { message?: string }; message?: string } | null;
      return body?.error?.message ?? body?.message ?? 'Sunucuya ulaşılamadı.';
    }
    return 'Sunucuya ulaşılamadı.';
  }
}
