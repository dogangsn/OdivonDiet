import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DomainStatus {
  domain: string;
  target: string;
  managed: boolean;
  status: 'none' | 'pending' | 'active' | 'error' | 'manual';
  sslStatus: string | null;
  verification: { name: string; value: string } | null;
  errors: string[];
}

const STATUS_LABEL: Record<DomainStatus['status'], string> = {
  none: 'Alan adı yok',
  pending: 'DNS bekleniyor',
  active: 'Yayında',
  error: 'Kontrol edilemedi',
  manual: 'Kurulum Odivon ekibinde',
};

/** DNS steps and live state of the clinic's own domain (saved with the site settings). */
@Component({
  selector: 'app-custom-domain-card',
  template: `
    @if (domain()) {
      <div class="space-y-3 rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-700">
        <div class="flex flex-wrap items-center gap-2">
          <strong>{{ domain() }}</strong>
          @if (status(); as s) {
            <span class="odv-badge">{{ label(s.status) }}</span>
          }
          <button type="button" class="ms-auto text-xs underline" [disabled]="busy()" (click)="load()">
            Durumu yenile
          </button>
        </div>
        @if (status(); as s) {
          @if (s.status !== 'active') {
            <p class="text-xs text-slate-600 dark:text-slate-300">
              Alan adınızı aldığınız firmanın DNS panelinde şu kaydı ekleyin:
            </p>
            <table class="w-full text-start text-xs">
              <thead>
                <tr class="text-slate-500"><th class="py-1">Tür</th><th>Ad</th><th>Değer</th></tr>
              </thead>
              <tbody class="font-mono">
                <tr><td class="py-1">CNAME</td><td>{{ host(s.domain) }}</td><td>{{ s.target }}</td></tr>
                @if (s.verification; as v) {
                  <tr><td class="py-1">TXT</td><td>{{ v.name }}</td><td class="break-all">{{ v.value }}</td></tr>
                }
              </tbody>
            </table>
            <p class="text-xs text-slate-500">
              Kök alan adı (ör. klinikadi.com) CNAME kabul etmeyebilir; www ile başlayan adresi kullanmanız
              önerilir. DNS değişikliği birkaç dakika ile birkaç saat arasında yayılır, SSL sertifikası
              ardından otomatik oluşur.
              @if (!s.managed) {
                Kayıt yapıldıktan sonra Odivon ekibi alan adınızı yayına alır.
              }
            </p>
          } @else {
            <p class="text-xs text-emerald-700 dark:text-emerald-300">
              Siteniz <a class="underline" [href]="'https://' + s.domain" target="_blank" rel="noopener">https://{{ s.domain }}</a>
              adresinde yayında.
            </p>
          }
          @for (e of s.errors; track e) {
            <p class="text-xs text-amber-700 dark:text-amber-300">{{ e }}</p>
          }
        } @else if (error()) {
          <p class="text-xs text-amber-700 dark:text-amber-300">{{ error() }}</p>
        }
      </div>
    }
  `,
})
export class CustomDomainCard {
  private readonly http = inject(HttpClient);
  /** The saved domain ('' = none). */
  readonly domain = input('');
  readonly status = signal<DomainStatus | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  constructor() {
    effect(() => {
      if (this.domain()) untracked(() => void this.load());
      else this.status.set(null);
    });
  }

  label(s: DomainStatus['status']): string {
    return STATUS_LABEL[s];
  }

  /** DNS panels want the record name without the zone for subdomains; show the full name for clarity. */
  host(domain: string): string {
    return domain;
  }

  async load(): Promise<void> {
    this.busy.set(true);
    try {
      const raw = await firstValueFrom(
        this.http.get<DomainStatus | { data: DomainStatus }>(`${environment.apiBaseUrl}/diet/site/domain`),
      );
      this.status.set('data' in raw ? raw.data : raw);
      this.error.set(null);
    } catch {
      this.error.set('Alan adı durumu okunamadı (sunucu güncellemesi bekleniyor olabilir).');
    } finally {
      this.busy.set(false);
    }
  }
}
