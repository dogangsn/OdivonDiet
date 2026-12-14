import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { ReportsPage } from './reports-page';

describe('ReportsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
  });

  afterEach(() => localStorage.clear());

  it('computes intake, 24h recall, cohort, and program breakdown reports accessibly', async () => {
    const fixture = TestBed.createComponent(ReportsPage);
    await fixture.whenStable();
    const comp = fixture.componentInstance;

    expect(comp.rows().length).toBeGreaterThan(0);
    expect(comp.intakeReport().completed).toBeGreaterThan(0);
    expect(comp.intakeReport().avgScore).toBeGreaterThan(0);
    expect(comp.recallReport().count).toBeGreaterThan(0);
    expect(comp.programBreakdown().length).toBeGreaterThan(0);

    const results = await axe.run(fixture.nativeElement);
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe).toEqual([]);
  });
});
