import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { PublicSitePage } from './public-site-page';

describe('PublicSitePage', () => {
  async function render(slug: string) {
    await TestBed.configureTestingModule({
      imports: [PublicSitePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(PublicSitePage);
    fixture.componentRef.setInput('slug', slug);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url.endsWith(`/diet/public/site/${slug}`))
      .flush('', { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('falls back to the sample clinic and has no serious AXE violations', async () => {
    const fixture = await render('demo-klinik');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Arslan Beslenme Kliniği');
    expect(el.textContent).toContain('Online randevu');
    const result = await axe.run(el, {
      resultTypes: ['violations'],
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      result.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);
  });

  it('shows not found for an unknown clinic', async () => {
    const fixture = await render('yok-boyle-klinik');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sayfa bulunamadı');
  });

  it('computes BMI and daily calories', async () => {
    const fixture = await render('demo-klinik');
    const page = fixture.componentInstance;
    page.patchCalc({ height: 170, weight: 70, age: 30, sex: 'f', activity: 1.2 });
    expect(page.bmi()?.value).toBeCloseTo(24.2, 1);
    expect(page.kcal()?.bmr).toBeCloseTo(1451.5, 1);
  });
});
