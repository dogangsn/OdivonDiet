import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { QuickActions } from '../forms/quick-actions';
import { CLIENTS_VIEW_MODE_KEY, ClientsPage } from './clients-page';

describe('ClientsPage', () => {
  beforeEach(async () => {
    localStorage.removeItem(CLIENTS_VIEW_MODE_KEY);
    await TestBed.configureTestingModule({ imports: [ClientsPage] }).compileComponents();
  });

  it('lists active clients and filters by search', async () => {
    const fixture = TestBed.createComponent(ClientsPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('li').length).toBe(5);
    fixture.componentInstance.typed.set('elif');
    await fixture.whenStable();
    expect(element.querySelectorAll('li').length).toBe(1);
    expect(element.textContent).toContain('Elif Kaya');
  });

  it('opens the client profile from a card', async () => {
    const fixture = TestBed.createComponent(ClientsPage);
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('li button')!.click();
    expect(TestBed.inject(QuickActions).state()?.kind).toBe('client-detail');
  });

  it('switches between card and list views and persists the selection in localStorage', async () => {
    const fixture = TestBed.createComponent(ClientsPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.viewMode()).toBe('card');
    expect(element.querySelector('[data-testid="clients-card-grid"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="clients-list-view"]')).toBeNull();

    const listBtn = element.querySelector<HTMLButtonElement>('[data-testid="view-mode-list"]')!;
    listBtn.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.viewMode()).toBe('list');
    expect(localStorage.getItem(CLIENTS_VIEW_MODE_KEY)).toBe('list');
    expect(element.querySelector('[data-testid="clients-card-grid"]')).toBeNull();
    expect(element.querySelector('[data-testid="clients-list-view"]')).not.toBeNull();
    expect(element.querySelectorAll('li').length).toBe(5);

    // Restores persisted 'list' view mode on fresh component initialization
    const secondFixture = TestBed.createComponent(ClientsPage);
    await secondFixture.whenStable();
    expect(secondFixture.componentInstance.viewMode()).toBe('list');
  });

  it('has no critical or serious AXE violations', async () => {
    const fixture = TestBed.createComponent(ClientsPage);
    await fixture.whenStable();
    const result = await axe.run(fixture.nativeElement as HTMLElement, {
      resultTypes: ['violations'],
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      result.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
    ).toEqual([]);
  });
});
