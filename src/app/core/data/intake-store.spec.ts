import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import {
  analyzeIntake,
  createEmptyIntake,
  formatIntakeClinicalSummary,
} from '../../domain/intake.models';
import { ClientIntakeSection } from '../../features/forms/client-intake-section';
import { PortalIntakeCard } from '../../features/portal/portal-intake-card';
import { IntakeStore } from './intake-store';
import { SAMPLE_WORKSPACE } from './workspace';

describe('Digital Pre-Consultation Intake (Anamnez)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  afterEach(() => localStorage.clear());

  it('analyzes clinical risk factors and calculates lifestyle score & completeness', () => {
    const highRisk = {
      ...createEmptyIntake('c-99', 'member'),
      sleepHours: 5.5,
      sleepQuality: 'poor' as const,
      dailyWaterLiters: 1.0,
      lateNightEating: 'often' as const,
      emotionalEating: 'high' as const,
      bowelPattern: 'constipation' as const,
      stressLevel: 5 as const,
      caffeineCupsPerDay: 6,
      exerciseDaysPerWeek: 0,
      dislikedFoods: ['Brokoli', 'Balık'],
      mainGoalNote: 'Akşam yeme ataklarını azaltmak istiyorum',
      medicalHistoryNote: 'Hipotiroidi mevcut',
    };

    const result = analyzeIntake(highRisk);
    expect(result.completenessPct).toBe(100);
    expect(result.lifestyleScore).toBeLessThan(50);
    expect(result.lifestyleTone).toBe('danger');
    const ids = result.insights.map((i) => i.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'sleep',
        'water',
        'late-night',
        'emotional',
        'bowel',
        'stress',
        'drinks',
        'activity',
      ]),
    );

    const summary = formatIntakeClinicalSummary(highRisk);
    expect(summary).toContain('Dijital Ön Anamnez');
    expect(summary).toContain('Brokoli, Balık');
    expect(summary).toContain('Akşam yeme ataklarını azaltmak istiyorum');
  });

  it('persists intake records per workspace and deduplicates disliked foods', () => {
    const store = TestBed.inject(IntakeStore);
    store.useWorkspace(SAMPLE_WORKSPACE);
    expect(store.hasIntake('c-1')).toBe(true);

    store.useWorkspace('u:dyt@klinik.com');
    expect(store.hasIntake('c-1')).toBe(false);

    const saved = store.saveIntake({
      ...createEmptyIntake('c-42', 'dietitian'),
      dailyWaterLiters: 2.2,
      dislikedFoods: ['Brokoli', ' Brokoli ', ''],
      mainGoalNote: '  Sağlıklı kilo kaybı  ',
    });

    expect(saved.dislikedFoods).toEqual(['Brokoli']);
    expect(saved.mainGoalNote).toBe('Sağlıklı kilo kaybı');
    expect(store.intakeFor('c-42')?.dailyWaterLiters).toBe(2.2);
  });

  it('renders PortalIntakeCard and ClientIntakeSection with zero critical/serious AXE violations', async () => {
    const portalFixture = TestBed.createComponent(PortalIntakeCard);
    portalFixture.componentRef.setInput('clientId', 'c-1');
    portalFixture.componentRef.setInput('mode', 'member');
    await portalFixture.whenStable();

    const portalAxe = await axe.run(portalFixture.nativeElement);
    const portalSevere = portalAxe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(portalSevere).toEqual([]);

    const panelFixture = TestBed.createComponent(ClientIntakeSection);
    panelFixture.componentRef.setInput('clientId', 'c-1');
    await panelFixture.whenStable();

    const panelAxe = await axe.run(panelFixture.nativeElement);
    const panelSevere = panelAxe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(panelSevere).toEqual([]);
  });
});
