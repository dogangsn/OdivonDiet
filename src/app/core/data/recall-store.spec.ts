import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { analyzeRecall } from '../../domain/recall.models';
import { ClientRecallSection } from '../../features/forms/client-recall-section';
import { RecallStore } from './recall-store';
import { SAMPLE_WORKSPACE } from './workspace';

describe('24-Hour Dietary Recall & Gap Analyzer', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  afterEach(() => localStorage.clear());

  it('detects calorie, protein, fiber, high-GI, and night-eating gaps', () => {
    const analysis = analyzeRecall(
      {
        id: 'r-1',
        clientId: 'c-1',
        date: '2026-12-14',
        waterLiters: 1.2,
        notes: '',
        createdAt: new Date().toISOString(),
        items: [
          {
            id: 'i-1',
            slot: 'lunch',
            foodId: 'f-1',
            foodName: 'Beyaz Ekmek',
            portions: 2,
            grams: 100,
            kcal: 400,
            proteinG: 8,
            carbG: 80,
            fatG: 2,
            fiberG: 2,
            gi: 'high',
          },
          {
            id: 'i-2',
            slot: 'night',
            foodId: 'f-2',
            foodName: 'Tatlı',
            portions: 2,
            grams: 150,
            kcal: 600,
            proteinG: 6,
            carbG: 90,
            fatG: 24,
            fiberG: 1,
            gi: 'high',
          },
        ],
      },
      1800,
      100,
      28,
    );

    const ids = analysis.findings.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining(['kcal-low', 'protein-low', 'fiber-low', 'night-load', 'high-gi']),
    );
  });

  it('isolates recalls by workspace and renders ClientRecallSection accessibly', async () => {
    const store = TestBed.inject(RecallStore);
    store.useWorkspace(SAMPLE_WORKSPACE);
    expect(store.latestFor('c-1')).not.toBeNull();

    const fixture = TestBed.createComponent(ClientRecallSection);
    fixture.componentRef.setInput('clientId', 'c-1');
    await fixture.whenStable();

    const results = await axe.run(fixture.nativeElement);
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe).toEqual([]);
  });
});
