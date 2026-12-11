import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isIndexable } from '../../core/seo/seo';
import { COOKIE_CONSENT_KEY, CookieBanner, applyCookieChoice } from '../../shared/ui/cookie-banner';
import { recordLegalAcceptance } from './legal-acceptance';
import { LEGAL_DOCS } from './legal-docs';
import { LegalPage, textParts } from './legal-page';

describe('legal pages', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'yasal', component: LegalPage },
          { path: 'yasal/:doc', component: LegalPage },
        ]),
      ],
    });
  });

  it('has every text the sales flow links to, all indexable', () => {
    const slugs = LEGAL_DOCS.map((d) => d.slug);
    for (const s of [
      'kvkk-aydinlatma',
      'gizlilik',
      'cerez',
      'kullanim-sartlari',
      'mesafeli-satis',
      'veri-isleme',
    ]) {
      expect(slugs).toContain(s);
      expect(isIndexable(`/yasal/${s}`)).toBe(true);
    }
  });

  it('renders a document and highlights values still to fill in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/yasal/mesafeli-satis');
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Mesafeli Satış');
    expect(el.textContent).toContain('Cayma hakkı');
    expect(el.querySelector('mark')?.textContent).toContain('[');
  });

  it('lists all documents on /yasal', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/yasal');
    const links = (harness.routeNativeElement as HTMLElement).querySelectorAll('article a');
    expect(links.length).toBe(LEGAL_DOCS.length);
  });

  it('splits placeholders out of text', () => {
    expect(textParts('Unvan: [Şirket unvanı] ve adres')).toEqual([
      { text: 'Unvan: ', missing: false },
      { text: '[Şirket unvanı]', missing: true },
      { text: ' ve adres', missing: false },
    ]);
  });

  it('records acceptance with the text version', () => {
    const r = recordLegalAcceptance(' Dyt@Ornek.com ', 'purchase');
    expect(r.docs).toEqual(['mesafeli-satis']);
    expect(JSON.parse(localStorage.getItem('odivon:legal:purchase:dyt@ornek.com')!).version).toBe(
      r.version,
    );
  });
});

describe('CookieBanner', () => {
  it('stores the choice and updates analytics consent', () => {
    const gtag = vi.fn();
    (globalThis as { gtag?: unknown }).gtag = gtag;
    TestBed.configureTestingModule({ imports: [CookieBanner], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CookieBanner);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    expect(buttons.length).toBe(2);
    buttons[0].click(); // Yalnızca zorunlu
    fixture.detectChanges();
    expect(localStorage.getItem(COOKIE_CONSENT_KEY)).toBe('essential');
    expect(gtag).toHaveBeenCalledWith('consent', 'update', { analytics_storage: 'denied' });
    expect((fixture.nativeElement as HTMLElement).querySelector('section')).toBeNull();
    applyCookieChoice('all');
    expect(gtag).toHaveBeenLastCalledWith('consent', 'update', { analytics_storage: 'granted' });
    delete (globalThis as { gtag?: unknown }).gtag;
  });
});
