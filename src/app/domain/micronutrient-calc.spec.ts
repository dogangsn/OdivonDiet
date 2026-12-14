import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { DietStore } from '../core/data/diet-store';
import { PlanTemplateStore } from '../core/data/plan-template-store';
import { SAMPLE_WORKSPACE } from '../core/data/workspace';
import { PlansPage } from '../features/plans/plans-page';
import { buildVideoRoomUrl, packageSessionUsage, safeMeetingUrl } from './diet-calc';
import { analyzePlanMicronutrients } from './micronutrient-calc';

describe('Telehealth, Package Sessions, Plan Templates & Micronutrient RDA', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => localStorage.clear());

  it('validates HTTPS telehealth meeting URLs and generates fallback Jitsi rooms', () => {
    expect(safeMeetingUrl('https://meet.google.com/abc-defg-hij')).toBe(
      'https://meet.google.com/abc-defg-hij',
    );
    expect(safeMeetingUrl('javascript:alert(1)')).toBeNull();
    expect(safeMeetingUrl('http://insecure.example.com')).toBeNull();
    expect(buildVideoRoomUrl('c-1-abc')).toContain('https://meet.jit.si/OdivonDiet-');
    expect(safeMeetingUrl('', 'k-42')).toContain('https://meet.jit.si/OdivonDiet-');
  });

  it('calculates package session usage and low/exhausted renewal alerts', () => {
    expect(packageSessionUsage(4, 1)).toEqual({
      total: 4,
      used: 1,
      remaining: 3,
      pct: 25,
      status: 'ok',
    });
    expect(packageSessionUsage(4, 3).status).toBe('low');
    expect(packageSessionUsage(4, 4).status).toBe('exhausted');
  });

  it('analyzes plan micronutrients against sex-specific RDA targets', () => {
    const report = analyzePlanMicronutrients(
      [
        {
          name: 'Öğle',
          time: '13:00',
          note: 'Somon + ıspanak + kefir',
          kcal: 650,
          items: [
            {
              foodId: 'f-1',
              name: 'Izgara Somon',
              exchange: 'et',
              unit: 'porsiyon',
              portions: 2,
              grams: 180,
              kcal: 360,
              proteinG: 36,
              carbG: 0,
              fatG: 22,
              fiberG: 0,
            },
            {
              foodId: 'f-2',
              name: 'Ispanak Salatası',
              exchange: 'sebze',
              unit: 'kase',
              portions: 2,
              grams: 200,
              kcal: 60,
              proteinG: 5,
              carbG: 8,
              fatG: 1,
              fiberG: 6,
            },
          ],
        },
      ],
      'female',
    );
    expect(report.rows.length).toBe(8);
    const b12 = report.rows.find((r) => r.key === 'b12')!;
    expect(b12.pct).toBeGreaterThanOrEqual(100);
    expect(report.avgCoveragePct).toBeGreaterThan(0);
  });

  it('saves and applies clinic plan templates and renders PlansPage accessibly', async () => {
    const diet = TestBed.inject(DietStore);
    const templates = TestBed.inject(PlanTemplateStore);
    diet.useWorkspace(SAMPLE_WORKSPACE);
    templates.useWorkspace(SAMPLE_WORKSPACE);

    const beforeCount = diet.plans().length;
    const tpl = templates.templates()[0];
    expect(tpl).toBeTruthy();
    const created = templates.applyToClient(tpl, 'c-1');
    expect(diet.plans().length).toBe(beforeCount + 1);
    expect(created?.title).toBe(tpl.title);

    const fixture = TestBed.createComponent(PlansPage);
    fixture.componentInstance.showTemplates.set(true);
    fixture.componentInstance.showMicronutrients.set(true);
    await fixture.whenStable();

    const results = await axe.run(fixture.nativeElement);
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe).toEqual([]);
  });
});
