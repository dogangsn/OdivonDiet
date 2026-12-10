import { HttpClient } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PublicSitePage } from './public-site-page';

/**
 * `/` on a clinic's own domain (www.klinikadi.com): asks MainAPI which clinic owns the domain
 * and shows that clinic's public website.
 */
@Component({
  selector: 'app-clinic-domain-page',
  imports: [PublicSitePage],
  template: `
    @if (slug(); as s) {
      <app-public-site-page [slug]="s" [paymentSession]="paymentSession()" />
    } @else if (missing()) {
      <main class="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 class="text-xl font-bold">Bu adreste henüz bir site yok</h1>
        <p class="mt-2 text-sm text-slate-500">
          Alan adı bir kliniğe bağlanmamış ya da site yayından kaldırılmış.
        </p>
        <a class="odv-btn-secondary mt-6 inline-flex" href="https://diet.odivon.com">OdivonDiet</a>
      </main>
    } @else {
      <p class="py-24 text-center text-sm text-slate-500" role="status">Yükleniyor…</p>
    }
  `,
})
export class ClinicDomainPage {
  private readonly http = inject(HttpClient);
  readonly paymentSession = input<string>();
  readonly slug = signal<string | null>(null);
  readonly missing = signal(false);

  constructor() {
    void this.resolve();
  }

  private async resolve(): Promise<void> {
    const host = typeof location === 'undefined' ? '' : location.hostname;
    try {
      const raw = await firstValueFrom(
        this.http.get<{ slug: string } | { data: { slug: string } }>(
          `${environment.apiBaseUrl}/diet/public/domains/${encodeURIComponent(host)}`,
        ),
      );
      this.slug.set(('data' in raw ? raw.data : raw).slug);
    } catch {
      this.missing.set(true);
    }
  }
}
