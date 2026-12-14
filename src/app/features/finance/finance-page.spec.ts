import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { DietStore } from '../../core/data/diet-store';
import { PortalStore } from '../../core/data/portal-store';
import {
  FINANCE_STORAGE_KEY,
  FinanceStore,
  calculateTaxBreakdown,
} from '../../core/finance/finance-store';
import { ClientForm } from '../forms/client-form';
import { QuickActions } from '../forms/quick-actions';
import { FinancePage } from './finance-page';
import { PaymentCheckoutPage } from './payment-checkout-page';

describe('FinancePage & PaymentCheckoutPage', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.removeItem(FINANCE_STORAGE_KEY);
    await TestBed.configureTestingModule({
      imports: [FinancePage, PaymentCheckoutPage, ClientForm],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('defines a custom clinic package and assigns it with an online payment link inside ClientForm', async () => {
    const finance = TestBed.inject(FinanceStore);
    const qa = TestBed.inject(QuickActions);
    const diet = TestBed.inject(DietStore);

    const customPkg = finance.savePackage({
      title: '10 Haftalık VIP Fonksiyonel Beslenme Paketi',
      amountTl: 12500,
      sessions: 10,
      defaultInstallments: 6,
      description: '10 seans özel klinik takip',
    });

    expect(finance.packageById(customPkg.id)?.amountTl).toBe(12500);

    qa.open('client-new');
    const fixture = TestBed.createComponent(ClientForm);
    await fixture.whenStable();
    const formComp = fixture.componentInstance;

    formComp.onSelectClinicPackage(customPkg.id);
    expect(formComp.model().packageTitle).toBe('10 Haftalık VIP Fonksiyonel Beslenme Paketi');
    expect(formComp.model().packagePriceTl).toBe(12500);
    expect(formComp.model().packageSessions).toBe(10);

    formComp.patchModel({
      firstName: 'Ceren',
      lastName: 'Yılmaz',
      email: 'ceren.yilmaz@klinik.com',
      phone: '+90 532 111 22 33',
      birthDate: '1994-06-15',
      heightCm: 166,
      startWeightKg: 72,
      targetWeightKg: 60,
      billingAction: 'online_link',
      consent: true,
    });
    formComp.save();
    await fixture.whenStable();

    const savedClient = diet.clients().find((c) => c.email === 'ceren.yilmaz@klinik.com')!;
    expect(savedClient).toBeDefined();
    expect(savedClient.packageTitle).toBe('10 Haftalık VIP Fonksiyonel Beslenme Paketi');
    expect(savedClient.packagePriceTl).toBe(12500);
    expect(savedClient.packageSessions).toBe(10);

    const clientPayments = finance.paymentsForClient(savedClient.id);
    expect(clientPayments.length).toBe(1);
    expect(clientPayments[0].amountTl).toBe(12500);
    expect(clientPayments[0].status).toBe('pending');
  });

  it('starts empty for a real practice workspace and only shows real clients present in DietStore', () => {
    const diet = TestBed.inject(DietStore);
    const finance = TestBed.inject(FinanceStore);

    // Switch to a real dietitian workspace (non-sample)
    diet.useWorkspace('dyt.gercek@klinik.com');
    finance.useWorkspace('dyt.gercek@klinik.com');

    expect(diet.clients().length).toBe(0);
    expect(finance.payments().length).toBe(0);
    expect(finance.expenses().length).toBe(0);
    expect(finance.clientCariAccounts().length).toBe(0);

    // Add one real client to DietStore
    const realClient = diet.saveClient({
      firstName: 'Deniz',
      lastName: 'Korkmaz',
      email: 'deniz.korkmaz@gercek.com',
      phone: '+90 532 999 88 77',
      birthDate: '1993-04-12',
      sex: 'female',
      heightCm: 168,
      startWeightKg: 74,
      targetWeightKg: 62,
      activity: 'moderate',
      program: 'weight_loss',
      conditions: [],
      allergies: [],
      consentAt: '2026-11-28',
      status: 'active',
    });

    expect(finance.clientCariAccounts().length).toBe(1);
    expect(finance.clientCariAccounts()[0].clientName).toBe('Deniz Korkmaz');

    // Create a payment link for the real client
    finance.createPaymentLink({
      clientId: realClient.id,
      clientName: 'Deniz Korkmaz',
      clientEmail: realClient.email,
      clientPhone: realClient.phone,
      title: 'Aylık Beslenme Takibi',
      amountTl: 4000,
      installments: 1,
    });

    expect(finance.payments().length).toBe(1);
    expect(finance.payments()[0].clientName).toBe('Deniz Korkmaz');
  });

  it('creates an online payment link for a client and sends it to the client portal chat', async () => {
    const fixture = TestBed.createComponent(FinancePage);
    await fixture.whenStable();
    const comp = fixture.componentInstance;
    const finance = TestBed.inject(FinanceStore);
    const portal = TestBed.inject(PortalStore);

    const initialCount = finance.payments().length;
    comp.linkClientId.set('c-1');
    comp.linkTitle.set('Özel Online Beslenme Paketi');
    comp.linkAmountTl.set(4250);
    comp.linkInstallments.set(3);
    comp.generatePaymentLink();
    await fixture.whenStable();

    expect(finance.payments().length).toBe(initialCount + 1);
    const active = comp.activeLinkRecord()!;
    expect(active.title).toBe('Özel Online Beslenme Paketi');
    expect(active.amountTl).toBe(4250);
    expect(active.status).toBe('pending');
    expect(finance.paymentUrlFor(active.token)).toContain(`/pay/${active.token}`);

    const beforeMessages = portal.messagesFor('c-1').length;
    comp.sendLinkToPortalChat(active);
    const afterMessages = portal.messagesFor('c-1');
    expect(afterMessages.length).toBe(beforeMessages + 1);
    expect(afterMessages[afterMessages.length - 1].body).toContain(active.token);
  });

  it('completes an online payment link via PaymentCheckoutPage and issues a receipt', async () => {
    const finance = TestBed.inject(FinanceStore);
    const created = finance.createPaymentLink({
      clientId: 'c-2',
      clientName: 'Murat Yıldız',
      clientEmail: 'murat.yildiz@ornek.com',
      clientPhone: '+90 533 204 11 22',
      title: 'Online Kontrol Seansı',
      amountTl: 1650,
      installments: 1,
    });

    const fixture = TestBed.createComponent(PaymentCheckoutPage);
    fixture.componentRef.setInput('token', created.token);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Online Kontrol Seansı');
    const payBtn = element.querySelector<HTMLButtonElement>(
      '[data-testid="complete-online-payment-btn"]',
    )!;
    // Empty card details must be rejected
    payBtn.click();
    await fixture.whenStable();
    expect(finance.paymentByToken(created.token)!.status).toBe('pending');

    // Valid card details complete payment
    const comp = fixture.componentInstance;
    comp.cardHolder.set('Murat Yıldız');
    comp.cardNumber.set('4543 6012 8890 1042');
    comp.cardExpiry.set('09/29');
    comp.cardCvv.set('482');
    payBtn.click();
    await fixture.whenStable();

    const updated = finance.paymentByToken(created.token)!;
    expect(updated.status).toBe('paid');
    expect(updated.receiptNo).toContain(`#FTR-${new Date().getFullYear()}-`);
    expect(element.querySelector('[data-testid="paylink-paid-receipt"]')).not.toBeNull();
  });

  it('manages accounting operations: e-SMM issuance, VAT/withholding breakdown, Cari accounts, and CSV export', async () => {
    const fixture = TestBed.createComponent(FinancePage);
    await fixture.whenStable();
    const comp = fixture.componentInstance;
    const finance = TestBed.inject(FinanceStore);

    const breakdown = calculateTaxBreakdown(3300, 10, 20);
    expect(breakdown.baseAmountTl).toBe(3000);
    expect(breakdown.vatTl).toBe(300);
    expect(breakdown.withholdingTl).toBe(600);

    // Switch to Accounting tab and issue an official e-SMM for uninvoiced payment 'pay-4'
    comp.activeTab.set('accounting');
    comp.taxTargetPaymentId.set('pay-4');
    comp.taxDocType.set('e_smm');
    comp.taxVatRate.set(10);
    comp.taxWithholdingRate.set(20);
    comp.taxIdOrTckn.set('19482736150');
    comp.issueOfficialTaxDoc();
    await fixture.whenStable();

    const issued = finance.payments().find((p) => p.id === 'pay-4')!;
    expect(issued.gibDocNo).toMatch(/^SMM2026/);
    expect(issued.withholdingRate).toBe(20);
    expect(finance.totalWithholdingTl()).toBeGreaterThan(0);
    expect(finance.clientCariAccounts().length).toBeGreaterThanOrEqual(5);

    const csv = finance.exportAccountantCsv();
    expect(csv).toContain('Kayit Tipi;Tarih;Belge No / GİB ETTN');
    expect(csv).toContain(issued.gibDocNo!);
    expect(csv).toContain('GIDER;');
  });

  it('has no critical or serious AXE violations on FinancePage', async () => {
    const fixture = TestBed.createComponent(FinancePage);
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
