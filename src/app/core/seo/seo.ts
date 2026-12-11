import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Canonical public origin used for canonical/og:url links. */
export const SITE_ORIGIN = 'https://diet.odivon.com';

export const DEFAULT_DESCRIPTION =
  'Diyetisyenler ve beslenme klinikleri için danışan takibi, beslenme planı, ölçüm (InBody/BIA) takibi, ' +
  'online görüşme ve danışan portalı sunan bulut tabanlı diyetisyen yazılımı. 14 gün ücretsiz deneyin.';

/** Paths search engines may index. Everything else (panel, portal) gets noindex. */
const INDEXABLE: Record<string, string> = {
  '/': DEFAULT_DESCRIPTION,
  '/tanitim':
    'OdivonDiet özellikleri: danışan yönetimi, beslenme planları, besin kütüphanesi, ölçüm ve vücut analizi, ' +
    'görüşme takvimi, mesajlaşma ve mobil danışan uygulaması. Paketler ve fiyatlar.',
  '/register':
    'OdivonDiet hesabınızı oluşturun, 14 gün boyunca Profesyonel paketi ücretsiz kullanın.',
  '/login': 'OdivonDiet diyetisyen paneline giriş yapın.',
  '/portal/login': 'OdivonDiet danışan portalına giriş yapın; planınızı, ölçümlerinizi ve mesajlarınızı görün.',
  '/yasal': 'OdivonDiet yasal metinleri: KVKK aydınlatma metni, gizlilik, çerez politikası, kullanım şartları ve mesafeli satış sözleşmesi.',
  '/yasal/kvkk-aydinlatma': 'OdivonDiet KVKK aydınlatma metni: hangi kişisel verileri, hangi amaçla işlediğimiz ve haklarınız.',
  '/yasal/gizlilik': 'OdivonDiet gizlilik politikası: danışan verilerinizi nasıl koruduğumuz.',
  '/yasal/cerez': 'OdivonDiet çerez politikası ve çerez tercihleri.',
  '/yasal/kullanim-sartlari': 'OdivonDiet kullanım şartları: hesap, abonelik, sorumluluklar ve fesih.',
  '/yasal/mesafeli-satis': 'OdivonDiet mesafeli satış sözleşmesi, ön bilgilendirme, iptal ve iade koşulları.',
  '/yasal/veri-isleme': 'Diyetisyen ile OdivonDiet arasında danışan verilerine ilişkin veri işleme sözleşmesi.',
  '/yasal/danisan-acik-riza': 'Diyetisyenler için danışan sağlık verisi açık rıza metni örneği.',
};

/** Keeps description, canonical, Open Graph URL/title and robots in sync with the current route. */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly router = inject(Router);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  start(): void {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.apply(e.urlAfterRedirects));
  }

  apply(url: string): void {
    const path = normalizePath(url);
    const description = INDEXABLE[path];
    const indexable = description !== undefined;
    const canonical = `${SITE_ORIGIN}${path === '/' ? '/' : path}`;
    const title = this.document.title;

    this.meta.updateTag({
      name: 'robots',
      content: indexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow',
    });
    this.meta.updateTag({ name: 'description', content: description ?? DEFAULT_DESCRIPTION });
    this.meta.updateTag({ property: 'og:url', content: canonical });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    if (description) {
      this.meta.updateTag({ property: 'og:description', content: description });
      this.meta.updateTag({ name: 'twitter:description', content: description });
    }
    this.setCanonical(indexable ? canonical : null);
  }

  private setCanonical(href: string | null): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = href;
  }
}

export function normalizePath(url: string): string {
  const path = url.split(/[?#]/)[0] || '/';
  return path.length > 1 ? path.replace(/\/+$/, '') : '/';
}

export function isIndexable(url: string): boolean {
  return normalizePath(url) in INDEXABLE;
}

