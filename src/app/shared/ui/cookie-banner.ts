import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

/** 'all' = analytics allowed, 'essential' = only cookies the site needs to work. */
export type CookieChoice = 'all' | 'essential';
export const COOKIE_CONSENT_KEY = 'odivon:cookie-consent';

export function storedCookieChoice(): CookieChoice | null {
  try {
    const v = localStorage.getItem(COOKIE_CONSENT_KEY);
    return v === 'all' || v === 'essential' ? v : null;
  } catch {
    return null;
  }
}

type Gtag = (...args: unknown[]) => void;

/** Tells Google Analytics (Consent Mode v2, default "denied" in index.html) what was chosen. */
export function applyCookieChoice(choice: CookieChoice): void {
  const gtag = (globalThis as { gtag?: Gtag }).gtag;
  gtag?.('consent', 'update', { analytics_storage: choice === 'all' ? 'granted' : 'denied' });
}

const open = signal(storedCookieChoice() === null);

/** Shows the banner again so the visitor can change their choice. */
export function openCookiePreferences(): void {
  open.set(true);
}

@Component({
  selector: 'odv-cookie-banner',
  imports: [RouterLink],
  template: `
    @if (open()) {
      <section
        role="region"
        aria-label="Çerez tercihleri"
        class="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur sm:flex sm:items-center sm:gap-4 dark:border-slate-800 dark:bg-slate-900/95 print:hidden"
      >
        <p class="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Sitenin çalışması için zorunlu çerezleri kullanıyoruz. İzin verirseniz siteyi geliştirmek
          için anonim kullanım istatistikleri (Google Analytics) de toplarız. Ayrıntılar
          <a
            routerLink="/yasal/cerez"
            class="font-semibold text-violet-700 underline dark:text-violet-300"
            >Çerez Politikası</a
          >’nda.
        </p>
        <div class="mt-3 flex shrink-0 gap-2 sm:mt-0">
          <button
            type="button"
            class="odv-btn-secondary !py-1.5 !text-xs"
            (click)="choose('essential')"
          >
            Yalnızca zorunlu
          </button>
          <button type="button" class="odv-btn-primary !py-1.5 !text-xs" (click)="choose('all')">
            Kabul et
          </button>
        </div>
      </section>
    }
  `,
})
export class CookieBanner {
  readonly open = open;

  choose(choice: CookieChoice): void {
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, choice);
    } catch {}
    applyCookieChoice(choice);
    open.set(false);
  }
}
