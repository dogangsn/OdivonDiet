import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import axe from 'axe-core';
import { SeoLandingPage } from '../../features/seo/seo-landing-page';
import { isIndexable, normalizePath } from './seo';

describe('seo', () => {
  it('normalizes paths', () => {
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/tanitim/?utm_source=ig')).toBe('/tanitim');
    expect(normalizePath('/register#plans')).toBe('/register');
  });

  it('indexes only public pages including SEO solution pages, checkup, and clinic sites', () => {
    expect(isIndexable('/')).toBe(true);
    expect(isIndexable('/tanitim')).toBe(true);
    expect(isIndexable('/diyetisyen-programi')).toBe(true);
    expect(isIndexable('/danisan-takip-programi')).toBe(true);
    expect(isIndexable('/beslenme-plani-yazilimi')).toBe(true);
    expect(isIndexable('/online-diyet-yazilimi')).toBe(true);
    expect(isIndexable('/checkup')).toBe(true);
    expect(isIndexable('/k/ornek-klinik')).toBe(true);
    expect(isIndexable('/portal/login')).toBe(true);
    expect(isIndexable('/overview')).toBe(false);
    expect(isIndexable('/clients')).toBe(false);
    expect(isIndexable('/cohorts')).toBe(false);
    expect(isIndexable('/portal/home')).toBe(false);
    expect(isIndexable('/verify-email')).toBe(false);
  });

  it('renders SeoLandingPage with JSON-LD FAQPage & BreadcrumbList and zero AXE violations', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { seoSlug: 'diyetisyen-programi' } } },
        },
      ],
    });
    const fixture = TestBed.createComponent(SeoLandingPage);
    await fixture.whenStable();

    const jsonLd = document.head.querySelector('script#odv-route-jsonld');
    expect(jsonLd?.textContent).toContain('FAQPage');
    expect(jsonLd?.textContent).toContain('BreadcrumbList');

    const results = await axe.run(fixture.nativeElement);
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe).toEqual([]);
    fixture.destroy();
  });
});
