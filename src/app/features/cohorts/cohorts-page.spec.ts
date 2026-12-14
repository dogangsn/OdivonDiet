import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { CohortStore } from '../../core/data/cohort-store';
import { PortalStore } from '../../core/data/portal-store';
import { SAMPLE_WORKSPACE } from '../../core/data/workspace';
import { CohortsPage } from './cohorts-page';

describe('Group Programs & Cohort Manager', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  afterEach(() => localStorage.clear());

  it('broadcasts a single message and task to every enrolled cohort member', () => {
    const cohorts = TestBed.inject(CohortStore);
    const portal = TestBed.inject(PortalStore);
    cohorts.useWorkspace(SAMPLE_WORKSPACE);
    portal.useWorkspace(SAMPLE_WORKSPACE);

    const cohort = cohorts.saveCohort({
      title: '21 Gün Test Kampı',
      description: 'Toplu mesaj ve görev testi',
      durationDays: 21,
      startDate: '2026-12-14',
      status: 'active',
      priceTl: 1500,
      memberIds: ['c-1', 'c-2'],
    });

    const beforeMsgsC1 = portal.messagesFor('c-1').length;
    const beforeMsgsC2 = portal.messagesFor('c-2').length;
    const sent = cohorts.broadcastMessage(cohort.id, 'Günaydın ekip!', 'Dyt. Deniz');
    expect(sent).toBe(2);
    expect(portal.messagesFor('c-1').length).toBe(beforeMsgsC1 + 1);
    expect(portal.messagesFor('c-2').length).toBe(beforeMsgsC2 + 1);

    const beforeTasksC1 = portal.tasksFor('c-1').length;
    const assigned = cohorts.broadcastTask(cohort.id, '2.5 L su iç', 'Akşam bildir', '2026-12-15');
    expect(assigned).toBe(2);
    expect(portal.tasksFor('c-1').length).toBe(beforeTasksC1 + 1);
  });

  it('renders CohortsPage with zero critical or serious AXE violations', async () => {
    const fixture = TestBed.createComponent(CohortsPage);
    await fixture.whenStable();

    const results = await axe.run(fixture.nativeElement);
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe).toEqual([]);
  });
});
