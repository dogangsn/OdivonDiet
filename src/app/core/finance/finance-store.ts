import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { isoDate } from '../../domain/diet-calc';

export type PaymentLinkStatus = 'paid' | 'pending' | 'overdue' | 'cancelled';
export type PaymentMethod = 'online_link' | 'card_pos' | 'bank_transfer' | 'cash';
export type ExpenseCategory =
  | 'rent'
  | 'device'
  | 'marketing'
  | 'software'
  | 'staff'
  | 'tax'
  | 'other';

export type TaxDocumentType = 'e_smm' | 'e_arsiv' | 'e_fatura';
export type VatRate = 0 | 10 | 20;
export type WithholdingRate = 0 | 20;

export const PAYMENT_STATUS_LABELS: Record<PaymentLinkStatus, string> = {
  paid: 'Tahsil Edildi',
  pending: 'Ödeme Bekliyor (Link Aktif)',
  overdue: 'Vadesi Geçmiş',
  cancelled: 'İptal Edildi',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  online_link: 'Online Ödeme Linki (PayTR)',
  card_pos: 'Klinik POS / Kredi Kartı',
  bank_transfer: 'Havale / EFT (FAST)',
  cash: 'Nakit Tahsilat',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Klinik Kira & Aidat',
  device: 'InBody / Tartı & Cihaz Bakım',
  marketing: 'Instagram & Dijital Reklam',
  software: 'Yazılım & Bulut Altyapı',
  staff: 'Asistan & Sekreterya',
  tax: 'Vergi, SMM & Muhasebe',
  other: 'Diğer Klinik Gideri',
};

export const TAX_DOC_TYPE_LABELS: Record<TaxDocumentType, string> = {
  e_smm: 'e-SMM (Serbest Meslek Makbuzu)',
  e_arsiv: 'e-Arşiv Fatura',
  e_fatura: 'e-Fatura (Kurumsal)',
};

export interface TaxBreakdown {
  readonly baseAmountTl: number;
  readonly vatTl: number;
  readonly withholdingTl: number;
  readonly totalTl: number;
}

/**
 * Given a gross/total collected amount (KDV dahil), computes the net tax base (Matrah),
 * VAT (Hesaplanan/İndirilecek KDV) and income-tax withholding (GV Stopaj).
 */
export function calculateTaxBreakdown(
  totalTl: number,
  vatRate: VatRate = 10,
  withholdingRate: WithholdingRate = 0,
): TaxBreakdown {
  const baseAmountTl = Math.round(totalTl / (1 + vatRate / 100));
  const vatTl = Math.max(0, totalTl - baseAmountTl);
  const withholdingTl = Math.round(baseAmountTl * (withholdingRate / 100));
  return {
    baseAmountTl,
    vatTl,
    withholdingTl,
    totalTl,
  };
}

export interface ServicePackagePreset {
  readonly id: string;
  readonly title: string;
  readonly amountTl: number;
  readonly sessions: number;
  readonly defaultInstallments: 1 | 3 | 6;
  readonly description: string;
}

export const SERVICE_PACKAGE_PRESETS: readonly ServicePackagePreset[] = [
  {
    id: 'pkg-online-4w',
    title: '4 Haftalık Online Diyet & InBody Takip Paketi',
    amountTl: 3800,
    sessions: 4,
    defaultInstallments: 1,
    description: '4 haftalık kişiye özel beslenme planı, haftalık tartı analizi ve 7/24 portal mesajlaşma.',
  },
  {
    id: 'pkg-metabolic-12w',
    title: '12 Haftalık Metabolik Dönüşüm & İnsülin Direnci Paketi',
    amountTl: 9600,
    sessions: 12,
    defaultInstallments: 3,
    description: '12 seans kapsamlı klinik takip, biyokimya/tahlil analizi ve fonksiyonel beslenme protokolü.',
  },
  {
    id: 'pkg-glp1-8w',
    title: '8 Haftalık GLP-1 / Bariatrik Kas Koruma Protokolü',
    amountTl: 7200,
    sessions: 8,
    defaultInstallments: 3,
    description: 'Semaglutid/Tirzepatid veya bariatrik cerrahi sürecinde yağsız kas kütlesi koruma programı.',
  },
  {
    id: 'pkg-sports-6w',
    title: '6 Haftalık Sporcu Beslenmesi & Performans Paketi',
    amountTl: 5400,
    sessions: 6,
    defaultInstallments: 1,
    description: 'Antrenman/dinlenme günü makro periyodizasyonu ve ergojenik supplement protokolü.',
  },
  {
    id: 'pkg-single-session',
    title: 'Tekil Klinik Görüşme & Segmental BIA Ölçümü',
    amountTl: 1450,
    sessions: 1,
    defaultInstallments: 1,
    description: 'Klinik muayene, InBody segmental vücut analizi ve ilk beslenme yol haritası.',
  },
];

export interface ClientPaymentRecord {
  readonly id: string;
  readonly token: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly clientEmail: string;
  readonly clientPhone: string;
  readonly title: string;
  readonly amountTl: number;
  readonly installments: 1 | 3 | 6;
  readonly method: PaymentMethod;
  readonly status: PaymentLinkStatus;
  readonly createdAt: string;
  readonly dueDate: string;
  readonly paidAt: string | null;
  readonly receiptNo: string | null;
  readonly note: string;
  readonly vatRate?: VatRate;
  readonly withholdingRate?: WithholdingRate;
  readonly taxDocType?: TaxDocumentType;
  readonly gibDocNo?: string | null;
  readonly taxIdOrTckn?: string;
}

export interface ClinicExpenseRecord {
  readonly id: string;
  readonly title: string;
  readonly category: ExpenseCategory;
  readonly amountTl: number;
  readonly date: string;
  readonly note: string;
  readonly vatRate?: VatRate;
  readonly invoiceNo?: string;
  readonly supplier?: string;
}

export interface ClientCariSummary {
  readonly clientId: string;
  readonly clientName: string;
  readonly clientEmail: string;
  readonly totalBilledTl: number;
  readonly totalPaidTl: number;
  readonly remainingBalanceTl: number;
  readonly issuedDocCount: number;
  readonly lastTransactionDate: string;
}

interface FinancePersistedState {
  readonly payments: ClientPaymentRecord[];
  readonly expenses: ClinicExpenseRecord[];
}

export const FINANCE_STORAGE_KEY = 'odivon:finance';

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return isoDate(d);
}

function createInitialSeed(): FinancePersistedState {
  return {
    payments: [
      {
        id: 'pay-1',
        token: 'ODV-PAY-1041',
        clientId: 'c-1',
        clientName: 'Elif Kaya',
        clientEmail: 'elif.kaya@ornek.com',
        clientPhone: '+90 532 101 20 30',
        title: '4 Haftalık Online Diyet & InBody Takip Paketi (Faz 2)',
        amountTl: 3800,
        installments: 1,
        method: 'online_link',
        status: 'paid',
        createdAt: offsetIsoDate(-28),
        dueDate: offsetIsoDate(-25),
        paidAt: offsetIsoDate(-27),
        receiptNo: '#FTR-2026-0138',
        note: 'PayTR Online Ödeme Linki ile tek çekim tahsil edildi.',
        vatRate: 10,
        withholdingRate: 0,
        taxDocType: 'e_smm',
        gibDocNo: 'SMM2026000000138',
        taxIdOrTckn: '24810947218',
      },
      {
        id: 'pay-2',
        token: 'ODV-PAY-1035',
        clientId: 'c-1',
        clientName: 'Elif Kaya',
        clientEmail: 'elif.kaya@ornek.com',
        clientPhone: '+90 532 101 20 30',
        title: '4 Haftalık Online Diyet & InBody Takip Paketi (Faz 1)',
        amountTl: 3500,
        installments: 1,
        method: 'card_pos',
        status: 'paid',
        createdAt: offsetIsoDate(-84),
        dueDate: offsetIsoDate(-84),
        paidAt: offsetIsoDate(-84),
        receiptNo: '#FTR-2026-0094',
        note: 'İlk klinik muayenede POS ile tahsil edildi.',
        vatRate: 10,
        withholdingRate: 0,
        taxDocType: 'e_smm',
        gibDocNo: 'SMM2026000000094',
        taxIdOrTckn: '24810947218',
      },
      {
        id: 'pay-3',
        token: 'ODV-PAY-1042',
        clientId: 'c-2',
        clientName: 'Murat Yıldız',
        clientEmail: 'murat.yildiz@ornek.com',
        clientPhone: '+90 533 204 11 22',
        title: '12 Haftalık Metabolik Dönüşüm & İnsülin Direnci Paketi',
        amountTl: 9600,
        installments: 3,
        method: 'online_link',
        status: 'pending',
        createdAt: offsetIsoDate(-2),
        dueDate: offsetIsoDate(3),
        paidAt: null,
        receiptNo: null,
        note: 'Danışana 3 taksit seçeneğiyle online ödeme linki iletildi.',
        vatRate: 10,
        withholdingRate: 0,
        taxDocType: 'e_smm',
        gibDocNo: null,
        taxIdOrTckn: '31940281642',
      },
      {
        id: 'pay-4',
        token: 'ODV-PAY-1043',
        clientId: 'c-3',
        clientName: 'Selin Aras',
        clientEmail: 'selin.aras@ornek.com',
        clientPhone: '+90 542 310 44 55',
        title: '4 Haftalık Sağlıklı Kilo Alımı & Takip Paketi',
        amountTl: 3800,
        installments: 1,
        method: 'bank_transfer',
        status: 'paid',
        createdAt: offsetIsoDate(-14),
        dueDate: offsetIsoDate(-12),
        paidAt: offsetIsoDate(-13),
        receiptNo: '#FTR-2026-0140',
        note: 'FAST / EFT üzerinden klinik IBAN hesabına ödendi.',
        vatRate: 10,
        withholdingRate: 0,
        taxDocType: 'e_smm',
        gibDocNo: null, // Bekleyen e-SMM kesimi örneği
        taxIdOrTckn: '19482736150',
      },
      {
        id: 'pay-5',
        token: 'ODV-PAY-1044',
        clientId: 'c-4',
        clientName: 'Burak Demir',
        clientEmail: 'burak.demir@ornek.com',
        clientPhone: '+90 535 412 88 99',
        title: '6 Haftalık Sporcu Beslenmesi & Performans Paketi',
        amountTl: 5400,
        installments: 1,
        method: 'online_link',
        status: 'paid',
        createdAt: offsetIsoDate(-14),
        dueDate: offsetIsoDate(-10),
        paidAt: offsetIsoDate(-14),
        receiptNo: '#FTR-2026-0139',
        note: 'Online ödeme linki üzerinden kredi kartıyla ödendi.',
        vatRate: 10,
        withholdingRate: 0,
        taxDocType: 'e_arsiv',
        gibDocNo: 'EAR2026000000139',
        taxIdOrTckn: '48291037462',
      },
      {
        id: 'pay-6',
        token: 'ODV-PAY-1045',
        clientId: 'c-5',
        clientName: 'Zeynep Şahin',
        clientEmail: 'zeynep.sahin@ornek.com',
        clientPhone: '+90 544 590 12 34',
        title: '8 Haftalık Hipotiroidi & Anti-İnflamatuar Beslenme Paketi',
        amountTl: 6400,
        installments: 3,
        method: 'online_link',
        status: 'overdue',
        createdAt: offsetIsoDate(-9),
        dueDate: offsetIsoDate(-2),
        paidAt: null,
        receiptNo: null,
        note: 'Glutensiz protokol başlangıcı için ödeme linki gönderildi.',
        vatRate: 10,
        withholdingRate: 0,
        taxDocType: 'e_smm',
        gibDocNo: null,
        taxIdOrTckn: '52918473014',
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        title: 'Klinik Kira & Plaza Aidatı',
        category: 'rent',
        amountTl: 6500,
        date: offsetIsoDate(-15),
        note: 'Aylık klinik ofis kirası ve ortak gider payı',
        vatRate: 20,
        invoiceNo: 'GDR-2026-041',
        supplier: 'Nişantaşı Sağlık Plaza Yönetimi',
      },
      {
        id: 'exp-2',
        title: 'Instagram & Meta Lead Reklam Bütçesi',
        category: 'marketing',
        amountTl: 2400,
        date: offsetIsoDate(-10),
        note: 'Metabolik Check-Up huni reklam kampanyası',
        vatRate: 20,
        invoiceNo: 'GDR-2026-044',
        supplier: 'Meta Platforms Ireland Ltd.',
      },
      {
        id: 'exp-3',
        title: 'InBody Kalibrasyon & Elektrot Sarf Malzemesi',
        category: 'device',
        amountTl: 1150,
        date: offsetIsoDate(-6),
        note: 'BIA cihazı hijyen solüsyonu ve termal baskı ruloları',
        vatRate: 10,
        invoiceNo: 'GDR-2026-048',
        supplier: 'Medikal Tartı & Biyomedikal A.Ş.',
      },
      {
        id: 'exp-4',
        title: 'E-SMM Makbuz & Mali Müşavir Hizmeti',
        category: 'tax',
        amountTl: 1850,
        date: offsetIsoDate(-3),
        note: 'Aylık serbest meslek makbuzu ve muhasebe danışmanlığı',
        vatRate: 20,
        invoiceNo: 'GDR-2026-051',
        supplier: 'SMMM Kemal Özkan Muhasebe Bürosu',
      },
    ],
  };
}

@Injectable({ providedIn: 'root' })
export class FinanceStore {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly state = signal<FinancePersistedState>(this.loadState());

  readonly presets = SERVICE_PACKAGE_PRESETS;
  readonly payments = computed(() =>
    [...this.state().payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
  readonly expenses = computed(() =>
    [...this.state().expenses].sort((a, b) => b.date.localeCompare(a.date)),
  );

  readonly totalCollectedTl = computed(() =>
    this.payments()
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + p.amountTl, 0),
  );

  readonly pendingReceivablesTl = computed(() =>
    this.payments()
      .filter((p) => p.status === 'pending' || p.status === 'overdue')
      .reduce((sum, p) => sum + p.amountTl, 0),
  );

  readonly overdueReceivablesTl = computed(() =>
    this.payments()
      .filter((p) => p.status === 'overdue')
      .reduce((sum, p) => sum + p.amountTl, 0),
  );

  readonly activePaymentLinksCount = computed(
    () => this.payments().filter((p) => p.status === 'pending' || p.status === 'overdue').length,
  );

  readonly totalExpensesTl = computed(() =>
    this.expenses().reduce((sum, e) => sum + e.amountTl, 0),
  );

  readonly netClinicProfitTl = computed(() => this.totalCollectedTl() - this.totalExpensesTl());

  readonly collectionRatePct = computed(() => {
    const activeTotal = this.totalCollectedTl() + this.pendingReceivablesTl();
    if (activeTotal <= 0) return 100;
    return Math.round((this.totalCollectedTl() / activeTotal) * 100);
  });

  // ---- Muhasebe, KDV, Stopaj ve e-SMM / e-Arşiv Hesaplamaları ----

  /** Tahsil edilen ödemelerden doğan toplam Hesaplanan KDV (₺). */
  readonly collectedVatTl = computed(() =>
    this.payments()
      .filter((p) => p.status === 'paid')
      .reduce(
        (sum, p) =>
          sum +
          calculateTaxBreakdown(p.amountTl, p.vatRate ?? 10, p.withholdingRate ?? 0).vatTl,
        0,
      ),
  );

  /** Klinik giderlerinden doğan toplam İndirilecek KDV (₺). */
  readonly deductibleVatTl = computed(() =>
    this.expenses().reduce(
      (sum, e) => sum + calculateTaxBreakdown(e.amountTl, e.vatRate ?? 20, 0).vatTl,
      0,
    ),
  );

  /** Dönem sonunda ödenecek (veya negatifse devreden) Net KDV (₺). */
  readonly netPayableVatTl = computed(() => this.collectedVatTl() - this.deductibleVatTl());

  /** Kurumsal danışmanlık makbuzlarında kesilen toplam Gelir Vergisi Stopajı (₺). */
  readonly totalWithholdingTl = computed(() =>
    this.payments()
      .filter((p) => p.status === 'paid')
      .reduce(
        (sum, p) =>
          sum +
          calculateTaxBreakdown(p.amountTl, p.vatRate ?? 10, p.withholdingRate ?? 0).withholdingTl,
        0,
      ),
  );

  /** KDV hariç net vergi matrahı (KDV hariç gelir − KDV hariç gider). */
  readonly taxableNetIncomeTl = computed(() => {
    const netRevenueBase = this.totalCollectedTl() - this.collectedVatTl();
    const netExpenseBase = this.totalExpensesTl() - this.deductibleVatTl();
    return netRevenueBase - netExpenseBase;
  });

  /** Resmi e-SMM veya e-Arşiv belgesi kesilmiş tahsilatlar. */
  readonly issuedTaxDocuments = computed(() =>
    this.payments().filter((p) => p.status === 'paid' && !!p.gibDocNo),
  );

  /** Tahsil edilmiş ancak henüz resmi e-SMM / e-Arşiv belgesi kesilmemiş ödemeler. */
  readonly uninvoicedPaidPayments = computed(() =>
    this.payments().filter((p) => p.status === 'paid' && !p.gibDocNo),
  );

  /** Danışan bazlı Cari Hesap Ekstresi (Borç / Alacak / Kalan Bakiye / Belge Sayısı). */
  readonly clientCariAccounts = computed<ClientCariSummary[]>(() => {
    const byClient = new Map<string, ClientPaymentRecord[]>();
    for (const p of this.payments()) {
      if (p.status === 'cancelled') continue;
      const list = byClient.get(p.clientId) ?? [];
      list.push(p);
      byClient.set(p.clientId, list);
    }
    const summaries: ClientCariSummary[] = [];
    for (const [clientId, records] of byClient.entries()) {
      const first = records[0];
      const totalBilledTl = records.reduce((s, r) => s + r.amountTl, 0);
      const totalPaidTl = records
        .filter((r) => r.status === 'paid')
        .reduce((s, r) => s + r.amountTl, 0);
      const issuedDocCount = records.filter((r) => !!r.gibDocNo).length;
      summaries.push({
        clientId,
        clientName: first.clientName,
        clientEmail: first.clientEmail,
        totalBilledTl,
        totalPaidTl,
        remainingBalanceTl: Math.max(0, totalBilledTl - totalPaidTl),
        issuedDocCount,
        lastTransactionDate: first.paidAt ?? first.createdAt,
      });
    }
    return summaries.sort((a, b) => b.remainingBalanceTl - a.remainingBalanceTl);
  });

  paymentsForClient(clientId: string): ClientPaymentRecord[] {
    return this.payments().filter((p) => p.clientId === clientId);
  }

  clientFinanceSummary(clientId: string): {
    readonly paidTl: number;
    readonly pendingTl: number;
    readonly activeLinksCount: number;
    readonly lastPaidAt: string | null;
    readonly records: ClientPaymentRecord[];
  } {
    const records = this.paymentsForClient(clientId);
    const paidRecords = records.filter((r) => r.status === 'paid');
    const pendingRecords = records.filter((r) => r.status === 'pending' || r.status === 'overdue');
    return {
      paidTl: paidRecords.reduce((s, r) => s + r.amountTl, 0),
      pendingTl: pendingRecords.reduce((s, r) => s + r.amountTl, 0),
      activeLinksCount: pendingRecords.length,
      lastPaidAt: paidRecords[0]?.paidAt ?? null,
      records,
    };
  }

  paymentByToken(tokenOrId: string): ClientPaymentRecord | undefined {
    const clean = tokenOrId.trim().toUpperCase();
    return this.payments().find(
      (p) => p.token.toUpperCase() === clean || p.id.toUpperCase() === clean,
    );
  }

  paymentUrlFor(token: string): string {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://diet.odivon.com';
    return `${origin}/pay/${token}`;
  }

  createPaymentLink(input: {
    readonly clientId: string;
    readonly clientName: string;
    readonly clientEmail: string;
    readonly clientPhone: string;
    readonly title: string;
    readonly amountTl: number;
    readonly installments: 1 | 3 | 6;
    readonly dueDate?: string;
    readonly note?: string;
    readonly vatRate?: VatRate;
    readonly taxDocType?: TaxDocumentType;
  }): ClientPaymentRecord {
    const seq = 1046 + this.state().payments.length;
    const token = `ODV-PAY-${seq}`;
    const today = isoDate(new Date());
    const record: ClientPaymentRecord = {
      id: `pay-${Date.now()}`,
      token,
      clientId: input.clientId,
      clientName: input.clientName.trim(),
      clientEmail: input.clientEmail.trim(),
      clientPhone: input.clientPhone.trim(),
      title: input.title.trim() || 'Online Beslenme & Diyet Paketi',
      amountTl: Math.max(50, Math.round(input.amountTl)),
      installments: input.installments,
      method: 'online_link',
      status: 'pending',
      createdAt: today,
      dueDate: input.dueDate || offsetIsoDate(3),
      paidAt: null,
      receiptNo: null,
      note:
        input.note?.trim() ||
        `Online ödeme linki oluşturuldu (${input.installments === 1 ? 'Tek çekim' : input.installments + ' taksit'}).`,
      vatRate: input.vatRate ?? 10,
      withholdingRate: 0,
      taxDocType: input.taxDocType ?? 'e_smm',
      gibDocNo: null,
    };

    this.updateState((s) => ({
      ...s,
      payments: [record, ...s.payments],
    }));

    this.syncToMainApi('paylinks', record);
    return record;
  }

  recordManualPayment(input: {
    readonly clientId: string;
    readonly clientName: string;
    readonly clientEmail: string;
    readonly clientPhone: string;
    readonly title: string;
    readonly amountTl: number;
    readonly method: PaymentMethod;
    readonly installments?: 1 | 3 | 6;
    readonly date?: string;
    readonly note?: string;
    readonly vatRate?: VatRate;
    readonly taxDocType?: TaxDocumentType;
  }): ClientPaymentRecord {
    const seq = 1046 + this.state().payments.length;
    const today = input.date || isoDate(new Date());
    const docSeq = 141 + this.state().payments.length;
    const docType = input.taxDocType ?? 'e_smm';
    const prefix = docType === 'e_smm' ? 'SMM' : docType === 'e_arsiv' ? 'EAR' : 'EFT';
    const record: ClientPaymentRecord = {
      id: `pay-${Date.now()}`,
      token: `ODV-PAY-${seq}`,
      clientId: input.clientId,
      clientName: input.clientName.trim(),
      clientEmail: input.clientEmail.trim(),
      clientPhone: input.clientPhone.trim(),
      title: input.title.trim() || 'Klinik Beslenme Hizmeti',
      amountTl: Math.max(50, Math.round(input.amountTl)),
      installments: input.installments ?? 1,
      method: input.method,
      status: 'paid',
      createdAt: today,
      dueDate: today,
      paidAt: today,
      receiptNo: `#FTR-2026-0${docSeq}`,
      note: input.note?.trim() || `${PAYMENT_METHOD_LABELS[input.method]} ile tahsil edildi.`,
      vatRate: input.vatRate ?? 10,
      withholdingRate: 0,
      taxDocType: docType,
      gibDocNo: `${prefix}2026000000${docSeq}`,
    };

    this.updateState((s) => ({
      ...s,
      payments: [record, ...s.payments],
    }));

    this.syncToMainApi('transactions', record);
    return record;
  }

  markAsPaid(idOrToken: string, method?: PaymentMethod): ClientPaymentRecord | null {
    const clean = idOrToken.trim().toUpperCase();
    let updatedRecord: ClientPaymentRecord | null = null;
    const today = isoDate(new Date());
    const receiptSeq = 141 + this.state().payments.filter((p) => p.status === 'paid').length;

    this.updateState((s) => ({
      ...s,
      payments: s.payments.map((p) => {
        if (p.id.toUpperCase() !== clean && p.token.toUpperCase() !== clean) return p;
        updatedRecord = {
          ...p,
          status: 'paid',
          method: method ?? p.method,
          paidAt: today,
          receiptNo: p.receiptNo ?? `#FTR-2026-0${receiptSeq}`,
        };
        return updatedRecord;
      }),
    }));

    if (updatedRecord) {
      this.syncToMainApi('transactions/confirm', updatedRecord);
    }
    return updatedRecord;
  }

  /**
   * Tahsil edilmiş bir ödeme için GİB e-SMM (Serbest Meslek Makbuzu) veya e-Arşiv Fatura keser.
   */
  issueTaxDocument(
    paymentId: string,
    options: {
      readonly docType: TaxDocumentType;
      readonly vatRate: VatRate;
      readonly withholdingRate: WithholdingRate;
      readonly taxIdOrTckn?: string;
    },
  ): ClientPaymentRecord | null {
    let updatedRecord: ClientPaymentRecord | null = null;
    const seq = 145 + this.state().payments.filter((p) => !!p.gibDocNo).length;
    const prefix =
      options.docType === 'e_smm' ? 'SMM' : options.docType === 'e_arsiv' ? 'EAR' : 'EFT';
    const gibDocNo = `${prefix}2026000000${seq}`;

    this.updateState((s) => ({
      ...s,
      payments: s.payments.map((p) => {
        if (p.id !== paymentId) return p;
        updatedRecord = {
          ...p,
          taxDocType: options.docType,
          vatRate: options.vatRate,
          withholdingRate: options.withholdingRate,
          taxIdOrTckn: options.taxIdOrTckn?.trim() || p.taxIdOrTckn || '11111111110',
          gibDocNo,
          receiptNo: p.receiptNo ?? `#FTR-2026-0${seq}`,
        };
        return updatedRecord;
      }),
    }));

    if (updatedRecord) {
      this.syncToMainApi('accounting/issue-document', updatedRecord);
    }
    return updatedRecord;
  }

  cancelPaymentLink(id: string): void {
    this.updateState((s) => ({
      ...s,
      payments: s.payments.map((p) => (p.id === id ? { ...p, status: 'cancelled' } : p)),
    }));
  }

  addExpense(input: {
    readonly title: string;
    readonly category: ExpenseCategory;
    readonly amountTl: number;
    readonly date?: string;
    readonly note?: string;
    readonly vatRate?: VatRate;
    readonly invoiceNo?: string;
    readonly supplier?: string;
  }): ClinicExpenseRecord {
    const seq = 52 + this.state().expenses.length;
    const record: ClinicExpenseRecord = {
      id: `exp-${Date.now()}`,
      title: input.title.trim(),
      category: input.category,
      amountTl: Math.max(1, Math.round(input.amountTl)),
      date: input.date || isoDate(new Date()),
      note: input.note?.trim() || EXPENSE_CATEGORY_LABELS[input.category],
      vatRate: input.vatRate ?? 20,
      invoiceNo: input.invoiceNo?.trim() || `GDR-2026-0${seq}`,
      supplier: input.supplier?.trim() || 'Genel Tedarikçi',
    };

    this.updateState((s) => ({
      ...s,
      expenses: [record, ...s.expenses],
    }));

    this.syncToMainApi('expenses', record);
    return record;
  }

  deleteExpense(id: string): void {
    this.updateState((s) => ({
      ...s,
      expenses: s.expenses.filter((e) => e.id !== id),
    }));
  }

  /**
   * Mali Müşavir için tüm gelir, e-SMM/e-Arşiv belgeleri, giderler ve KDV/Stopaj özetini içeren CSV üretir.
   */
  exportAccountantCsv(): string {
    const lines: string[] = [
      'Kayit Tipi;Tarih;Belge No / GİB ETTN;Cari / Tedarikci;TCKN / VKN;Aciklama;Belge Turu;KDV Haric Matrah (TL);KDV Orani (%);KDV Tutari (TL);Stopaj Orani (%);Stopaj Tutari (TL);Toplam Tutar (TL);Durum',
    ];

    for (const p of this.payments()) {
      const vatRate = p.vatRate ?? 10;
      const whRate = p.withholdingRate ?? 0;
      const brk = calculateTaxBreakdown(p.amountTl, vatRate, whRate);
      lines.push(
        [
          'GELIR',
          p.paidAt ?? p.createdAt,
          p.gibDocNo ?? p.receiptNo ?? p.token,
          p.clientName,
          p.taxIdOrTckn ?? '11111111110',
          p.title,
          TAX_DOC_TYPE_LABELS[p.taxDocType ?? 'e_smm'],
          brk.baseAmountTl,
          vatRate,
          brk.vatTl,
          whRate,
          brk.withholdingTl,
          p.amountTl,
          PAYMENT_STATUS_LABELS[p.status],
        ].join(';'),
      );
    }

    for (const e of this.expenses()) {
      const vatRate = e.vatRate ?? 20;
      const brk = calculateTaxBreakdown(e.amountTl, vatRate, 0);
      lines.push(
        [
          'GIDER',
          e.date,
          e.invoiceNo ?? e.id,
          e.supplier ?? EXPENSE_CATEGORY_LABELS[e.category],
          '-',
          e.title,
          'Gider Faturası / Fiş',
          brk.baseAmountTl,
          vatRate,
          brk.vatTl,
          0,
          0,
          e.amountTl,
          'Kaydedildi',
        ].join(';'),
      );
    }

    return lines.join('\n');
  }

  private updateState(updater: (prev: FinancePersistedState) => FinancePersistedState): void {
    const next = updater(this.state());
    this.state.set(next);
    try {
      localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  private loadState(): FinancePersistedState {
    try {
      const raw = localStorage.getItem(FINANCE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FinancePersistedState>;
        if (Array.isArray(parsed.payments) && Array.isArray(parsed.expenses)) {
          return {
            payments: parsed.payments,
            expenses: parsed.expenses,
          };
        }
      }
    } catch {}
    return createInitialSeed();
  }

  private syncToMainApi(endpoint: string, payload: unknown): void {
    if (!this.http) return;
    try {
      this.http
        .post(`${environment.apiBaseUrl}/billing/${endpoint}`, {
          module: 'diet',
          payload,
        })
        .subscribe({ error: () => {} });
    } catch {}
  }
}
