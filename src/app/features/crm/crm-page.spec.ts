import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { CrmStore } from '../../core/crm/crm-store';
import { DietStore } from '../../core/data/diet-store';
import { PortalStore } from '../../core/data/portal-store';
import { CrmPage } from './crm-page';

describe('CrmPage & CrmStore', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [CrmPage],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('defines Email/SMS/WhatsApp templates and interpolates client username, password, and mobile QR link', async () => {
    const fixture = TestBed.createComponent(CrmPage);
    await fixture.whenStable();
    const comp = fixture.componentInstance;
    const crm = TestBed.inject(CrmStore);
    const portal = TestBed.inject(PortalStore);
    const diet = TestBed.inject(DietStore);

    // Save a custom SMS welcome template
    comp.activeTab.set('templates');
    comp.tplTitle.set('Klinik Özel SMS Şablonu');
    comp.tplChannel.set('sms');
    comp.tplTrigger.set('welcome_portal');
    comp.tplBody.set(
      'Merhaba {{danisan_adi}}, Kullanici: {{kullanici_adi}} Parola: {{parola}} QR Link: {{qr_link}}',
    );
    comp.saveCrmTemplate();
    await fixture.whenStable();

    const customTpl = crm.templates().find((t) => t.title === 'Klinik Özel SMS Şablonu')!;
    expect(customTpl).toBeDefined();
    expect(customTpl.channel).toBe('sms');

    // Provision a new password for client c-1 and verify rendered card
    const newPass = portal.regeneratePortalPassword('c-1', 'ODV-9182');
    expect(newPass).toBe('ODV-9182');

    const client = diet.clients().find((c) => c.id === 'c-1')!;
    const card = crm.renderForClient(client, customTpl);
    expect(card.username).toBe(client.email);
    expect(card.password).toBe('ODV-9182');
    expect(card.qrDownloadUrl).toContain('app=mobile-qr');
    expect(card.body).toContain('ODV-9182');
    expect(card.body).toContain(client.email);
  });

  it('has no critical or serious AXE violations on CrmPage', async () => {
    const fixture = TestBed.createComponent(CrmPage);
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
