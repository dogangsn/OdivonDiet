import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { EngagePage } from '../engage/engage-page';
import { SitePage, toSlug } from './site-page';

async function noSeriousViolations(el: HTMLElement): Promise<void> {
  const result = await axe.run(el, {
    resultTypes: ['violations'],
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(
    result.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
  ).toEqual([]);
}

describe('Growth pages', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ providers: [provideRouter([])] }).compileComponents();
  });

  it('turns Turkish clinic names into site addresses', () => {
    expect(toSlug('Arslan Beslenme Kliniği')).toBe('arslan-beslenme-klinigi');
    expect(toSlug('  Dyt. Çağla Öztürk & Şürekası ')).toBe('dyt-cagla-ozturk-surekasi');
  });

  it('renders the clinic website settings accessibly', async () => {
    const fixture = TestBed.createComponent(SitePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Klinik web sitesi');
    await noSeriousViolations(el);
    for (const tab of ['bookings', 'posts', 'sales', 'branches'] as const) {
      fixture.componentInstance.tab.set(tab);
      await fixture.whenStable();
      await noSeriousViolations(el);
    }
  });

  it('renders client engagement tabs accessibly', async () => {
    const fixture = TestBed.createComponent(EngagePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    for (const tab of ['meals', 'surveys', 'consents', 'loyalty', 'waitlist', 'cash'] as const) {
      fixture.componentInstance.tab.set(tab);
      await fixture.whenStable();
      await noSeriousViolations(el);
    }
  });
});
