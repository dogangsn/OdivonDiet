import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import { isoDate } from '../../domain/diet-calc';
import { Client } from '../../domain/diet.models';
import { AuthStore } from '../auth/auth-store';
import { DietStore } from '../data/diet-store';
import { unwrap } from '../data/remote-sync';
import {
  SAMPLE_WORKSPACE,
  loadWorkspacePart,
  saveWorkspacePart,
  workspaceKeyFor,
} from '../data/workspace';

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
  readonly durationWeeks?: number;
  readonly defaultInstallments: 1 | 3 | 6;
  readonly description: string;
}

export const SERVICE_PACKAGE_PRESETS: readonly ServicePackagePreset[] = [
  {
    id: 'pkg-online-4w',
    title: '4 Haftalık Online Diyet & InBody Takip Paketi',
    amountTl: 3800,
    sessions: 4,
    durationWeeks: 4,
    defaultInstallments: 1,
    description: '4 haftalık kişiye özel beslenme planı, haftalık tartı analizi ve 7/24 portal mesajlaşma.',
  },
  {
    id: 'pkg-metabolic-12w',
    title: '12 Haftalık Metabolik Dönüşüm & İnsülin Direnci Paketi',
    amountTl: 9600,
    sessions: 12,
    durationWeeks: 12,
    defaultInstallments: 3,
    description: '12 seans kapsamlı klinik takip, biyokimya/tahlil analizi ve fonksiyonel beslenme protokolü.',
  },
  {
    id: 'pkg-glp1-8w',
    title: '8 Haftalık GLP-1 / Bariatrik Kas Koruma Protokolü',
    amountTl: 7200,
    sessions: 8,
    durationWeeks: 8,
    defaultInstallments: 3,
    description: 'Semaglutid/Tirzepatid veya bariatrik cerrahi sürecinde yağsız kas kütlesi koruma programı.',
  },
  {
    id: 'pkg-sports-6w',
    title: '6 Haftalık Sporcu Beslenmesi & Performans Paketi',
    amountTl: 5400,
    sessions: 6,
    durationWeeks: 6,
    defaultInstallments: 1,
    description: 'Antrenman/dinlenme günü makro periyodizasyonu ve ergojenik supplement protokolü.',
  },
  {
    id: 'pkg-single-session',
    title: 'Tekil Klinik Görüşme & Segmental BIA Ölçümü',
    amountTl: 1450,
    sessions: 1,
    durationWeeks: 1,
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
  readonly packages?: ServicePackagePreset[];
}

export const FINANCE_STORAGE_KEY = 'odivon:finance';

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return isoDate(d);
}

export function emptyFinanceData(): FinancePersistedState {
  return {
    payments: [],
    expenses: [],
    packages: [...SERVICE_PACKAGE_PRESETS],
  };
}

/**
 * Only used for `SAMPLE_WORKSPACE` ("Demo hesabıyla devam et").
 * Builds sample payment records strictly from the clients currently present in `DietStore`.
 */
function createSampleFinanceSeed(clients: readonly Client[]): FinancePersistedState {
  const byId = new Map(clients.map((c) => [c.id, c]));
  const c1 = byId.get('c-1');
  const c2 = byId.get('c-2');
  const c3 = byId.get('c-3');
  const c4 = byId.get('c-4');
  const c5 = byId.get('c-5');

  const payments: ClientPaymentRecord[] = [];
  if (c1) {
    payments.push({
      id: 'pay-1',
      token: 'ODV-PAY-1041',
      clientId: c1.id,
      clientName: `${c1.firstName} ${c1.lastName}`,
      clientEmail: c1.email,
      clientPhone: c1.phone,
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
    });
  }
  if (c2) {
    payments.push({
      id: 'pay-3',
      token: 'ODV-PAY-1042',
      clientId: c2.id,
      clientName: `${c2.firstName} ${c2.lastName}`,
      clientEmail: c2.email,
      clientPhone: c2.phone,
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
    });
  }
  if (c3) {
    payments.push({
      id: 'pay-4',
      token: 'ODV-PAY-1043',
      clientId: c3.id,
      clientName: `${c3.firstName} ${c3.lastName}`,
      clientEmail: c3.email,
      clientPhone: c3.phone,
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
      gibDocNo: null,
    });
  }
  if (c4) {
    payments.push({
      id: 'pay-5',
      token: 'ODV-PAY-1044',
      clientId: c4.id,
      clientName: `${c4.firstName} ${c4.lastName}`,
      clientEmail: c4.email,
      clientPhone: c4.phone,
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
    });
  }
  if (c5) {
    payments.push({
      id: 'pay-6',
      token: 'ODV-PAY-1045',
      clientId: c5.id,
      clientName: `${c5.firstName} ${c5.lastName}`,
      clientEmail: c5.email,
      clientPhone: c5.phone,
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
    });
  }

  return {
    payments,
    expenses: [
      {
        id: 'exp-1',
        title: 'Klinik Kira & Aidat Ödemesi',
        category: 'rent',
        amountTl: 6500,
        date: offsetIsoDate(-15),
        note: 'Aylık klinik ofis kirası',
        vatRate: 20,
        invoiceNo: 'GDR-2026-041',
        supplier: 'Klinik Kira',
      },
      {
        id: 'exp-2',
        title: 'Dijital Reklam & Tanıtım',
        category: 'marketing',
        amountTl: 2400,
        date: offsetIsoDate(-10),
        note: 'Sosyal medya reklam gideri',
        vatRate: 20,
        invoiceNo: 'GDR-2026-044',
        supplier: 'Dijital Reklam',
      },
    ],
  };
}

@Injectable({ providedIn: 'root' })
export class FinanceStore {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly http = inject(HttpClient, { optional: true });

  readonly workspace = computed(() => workspaceKeyFor(this.auth.session()));
  private loadedWorkspace: string | null = null;
  private remoteReadyFor: string | null = null;
  private lastHydratedState: FinancePersistedState | null = null;

  private readonly state = signal<FinancePersistedState>(emptyFinanceData());

  /** Clinic-defined service packages (editable per dietitian / clinic workspace). */
  readonly packages = computed<readonly ServicePackagePreset[]>(() => {
    const custom = this.state().packages;
    return custom && custom.length > 0 ? custom : SERVICE_PACKAGE_PRESETS;
  });

  /** Alias for template compatibility. */
  readonly presets = this.packages;

  /**
   * All payment records that belong to real clients currently present in `DietStore`,
   * with client name, email, and phone always synchronized from `DietStore.clients()`.
   */
  readonly payments = computed<ClientPaymentRecord[]>(() => {
    const clientMap = new Map(this.diet.clients().map((c) => [c.id, c]));
    return this.state()
      .payments.filter((p) => clientMap.has(p.clientId))
      .map((p) => {
        const c = clientMap.get(p.clientId)!;
        return {
          ...p,
          clientName: `${c.firstName} ${c.lastName}`.trim(),
          clientEmail: c.email,
          clientPhone: c.phone,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  readonly expenses = computed(() =>
    [...this.state().expenses].sort((a, b) => b.date.localeCompare(a.date)),
  );

  constructor() {
    // Clean up legacy unscoped key if present
    try {
      localStorage.removeItem(FINANCE_STORAGE_KEY);
    } catch {}

    this.useWorkspace(untracked(this.workspace));
    effect(() => {
      const key = this.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const data = this.state();
      const key = this.loadedWorkspace;
      if (key && key !== SAMPLE_WORKSPACE) {
        saveWorkspacePart(key, 'finance', data);
        if (this.remoteReadyFor === key && data !== this.lastHydratedState) {
          this.pushRemoteFinance(key, data);
        }
      }
    });
  }

  useWorkspace(key: string): void {
    if (key === this.loadedWorkspace) return;
    this.loadedWorkspace = key;
    this.remoteReadyFor = null;
    this.lastHydratedState = null;
    if (key === SAMPLE_WORKSPACE) {
      this.state.set(createSampleFinanceSeed(untracked(this.diet.clients)));
      return;
    }
    const saved = loadWorkspacePart<FinancePersistedState>(key, 'finance') ?? emptyFinanceData();
    const initial: FinancePersistedState = {
      payments: Array.isArray(saved.payments) ? saved.payments : [],
      expenses: Array.isArray(saved.expenses) ? saved.expenses : [],
      packages:
        Array.isArray(saved.packages) && saved.packages.length > 0
          ? saved.packages
          : [...SERVICE_PACKAGE_PRESETS],
    };
    this.lastHydratedState = initial;
    this.state.set(initial);
    this.pullRemoteFinance(key);
  }

  packageById(id: string | undefined): ServicePackagePreset | undefined {
    if (!id) return undefined;
    return this.packages().find((p) => p.id === id);
  }

  savePackage(input: {
    readonly id?: string;
    readonly title: string;
    readonly amountTl: number;
    readonly sessions: number;
    readonly durationWeeks?: number;
    readonly defaultInstallments?: 1 | 3 | 6;
    readonly description?: string;
  }): ServicePackagePreset {
    const cleanTitle = input.title.trim() || 'Özel Beslenme Paketi';
    const record: ServicePackagePreset = {
      id: input.id?.trim() || `pkg-${Date.now()}`,
      title: cleanTitle,
      amountTl: Math.max(50, Math.round(input.amountTl)),
      sessions: Math.max(1, Math.round(input.sessions || 4)),
      durationWeeks: Math.max(1, Math.round(input.durationWeeks ?? input.sessions ?? 4)),
      defaultInstallments: input.defaultInstallments ?? 1,
      description:
        input.description?.trim() ||
        `${Math.max(1, Math.round(input.sessions || 4))} seans klinik beslenme ve diyet takip programı.`,
    };

    this.state.update((s) => {
      const current = s.packages && s.packages.length > 0 ? [...s.packages] : [...SERVICE_PACKAGE_PRESETS];
      const idx = current.findIndex((p) => p.id === record.id);
      if (idx >= 0) {
        current[idx] = record;
      } else {
        current.unshift(record);
      }
      return {
        ...s,
        packages: current,
      };
    });

    this.syncToMainApi('packages', record);
    return record;
  }

  deletePackage(id: string): void {
    this.state.update((s) => {
      const current = s.packages && s.packages.length > 0 ? s.packages : [...SERVICE_PACKAGE_PRESETS];
      const filtered = current.filter((p) => p.id !== id);
      return {
        ...s,
        packages: filtered,
      };
    });
  }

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

  readonly deductibleVatTl = computed(() =>
    this.expenses().reduce(
      (sum, e) => sum + calculateTaxBreakdown(e.amountTl, e.vatRate ?? 20, 0).vatTl,
      0,
    ),
  );

  readonly netPayableVatTl = computed(() => this.collectedVatTl() - this.deductibleVatTl());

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

  readonly taxableNetIncomeTl = computed(() => {
    const netRevenueBase = this.totalCollectedTl() - this.collectedVatTl();
    const netExpenseBase = this.totalExpensesTl() - this.deductibleVatTl();
    return netRevenueBase - netExpenseBase;
  });

  readonly issuedTaxDocuments = computed(() =>
    this.payments().filter((p) => p.status === 'paid' && !!p.gibDocNo),
  );

  readonly uninvoicedPaidPayments = computed(() =>
    this.payments().filter((p) => p.status === 'paid' && !p.gibDocNo),
  );

  /**
   * Danışan bazlı Cari Hesap Ekstresi: Sadece sistemde kayıtlı gerçek danışanları (`DietStore.clients()`)
   * ve bu danışanlara ait gerçek finans hareketlerini listeler.
   */
  readonly clientCariAccounts = computed<ClientCariSummary[]>(() => {
    const clients = this.diet.clients().filter((c) => c.status !== 'archived');
    const allPayments = this.payments();

    return clients
      .map((client) => {
        const records = allPayments.filter(
          (p) => p.clientId === client.id && p.status !== 'cancelled',
        );
        const totalBilledTl = records.reduce((s, r) => s + r.amountTl, 0);
        const totalPaidTl = records
          .filter((r) => r.status === 'paid')
          .reduce((s, r) => s + r.amountTl, 0);
        const issuedDocCount = records.filter((r) => !!r.gibDocNo).length;
        const latest = records[0];
        return {
          clientId: client.id,
          clientName: `${client.firstName} ${client.lastName}`.trim(),
          clientEmail: client.email,
          totalBilledTl,
          totalPaidTl,
          remainingBalanceTl: Math.max(0, totalBilledTl - totalPaidTl),
          issuedDocCount,
          lastTransactionDate: latest?.paidAt ?? latest?.createdAt ?? client.createdAt,
        };
      })
      .sort(
        (a, b) =>
          b.remainingBalanceTl - a.remainingBalanceTl ||
          b.totalBilledTl - a.totalBilledTl ||
          a.clientName.localeCompare(b.clientName, 'tr'),
      );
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
    return (
      this.payments().find(
        (p) => p.token.toUpperCase() === clean || p.id.toUpperCase() === clean,
      ) ??
      this.state().payments.find(
        (p) => p.token.toUpperCase() === clean || p.id.toUpperCase() === clean,
      )
    );
  }

  paymentUrlFor(tokenOrRecord: string | ClientPaymentRecord): string {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://diet.odivon.com';
    const rec =
      typeof tokenOrRecord === 'string'
        ? this.paymentByToken(tokenOrRecord)
        : tokenOrRecord;
    const token = typeof tokenOrRecord === 'string' ? tokenOrRecord : tokenOrRecord.token;
    if (!rec) return `${origin}/pay/${token}`;
    const params = new URLSearchParams({
      a: String(rec.amountTl),
      t: rec.title,
      c: rec.clientName,
      e: rec.clientEmail,
      i: String(rec.installments),
    });
    return `${origin}/pay/${token}?${params.toString()}`;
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

    this.state.update((s) => ({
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
      receiptNo: `#FTR-${new Date().getFullYear()}-0${docSeq}`,
      note: input.note?.trim() || `${PAYMENT_METHOD_LABELS[input.method]} ile tahsil edildi.`,
      vatRate: input.vatRate ?? 10,
      withholdingRate: 0,
      taxDocType: docType,
      gibDocNo: `${prefix}${new Date().getFullYear()}000000${docSeq}`,
    };

    this.state.update((s) => ({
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

    this.state.update((s) => ({
      ...s,
      payments: s.payments.map((p) => {
        if (p.id.toUpperCase() !== clean && p.token.toUpperCase() !== clean) return p;
        updatedRecord = {
          ...p,
          status: 'paid',
          method: method ?? p.method,
          paidAt: today,
          receiptNo: p.receiptNo ?? `#FTR-${new Date().getFullYear()}-0${receiptSeq}`,
        };
        return updatedRecord;
      }),
    }));

    if (updatedRecord) {
      this.syncToMainApi('transactions/confirm', updatedRecord);
    }
    return updatedRecord;
  }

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
    const year = new Date().getFullYear();
    const gibDocNo = `${prefix}${year}000000${seq}`;

    this.state.update((s) => ({
      ...s,
      payments: s.payments.map((p) => {
        if (p.id !== paymentId) return p;
        updatedRecord = {
          ...p,
          taxDocType: options.docType,
          vatRate: options.vatRate,
          withholdingRate: options.withholdingRate,
          ...(options.taxIdOrTckn?.trim() ? { taxIdOrTckn: options.taxIdOrTckn.trim() } : {}),
          gibDocNo,
          receiptNo: p.receiptNo ?? `#FTR-${year}-0${seq}`,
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
    this.state.update((s) => ({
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
      invoiceNo: input.invoiceNo?.trim() || `GDR-${new Date().getFullYear()}-0${seq}`,
      supplier: input.supplier?.trim() || EXPENSE_CATEGORY_LABELS[input.category],
    };

    this.state.update((s) => ({
      ...s,
      expenses: [record, ...s.expenses],
    }));

    this.syncToMainApi('expenses', record);
    return record;
  }

  deleteExpense(id: string): void {
    this.state.update((s) => ({
      ...s,
      expenses: s.expenses.filter((e) => e.id !== id),
    }));
  }

  exportAccountantCsv(): string {
    const csvCell = (val: unknown): string => {
      let s = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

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
          p.taxIdOrTckn || '-',
          p.title,
          TAX_DOC_TYPE_LABELS[p.taxDocType ?? 'e_smm'],
          brk.baseAmountTl,
          vatRate,
          brk.vatTl,
          whRate,
          brk.withholdingTl,
          p.amountTl,
          PAYMENT_STATUS_LABELS[p.status],
        ]
          .map(csvCell)
          .join(';'),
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
        ]
          .map(csvCell)
          .join(';'),
      );
    }

    return lines.join('\n');
  }

  private pullRemoteFinance(key: string): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http
      .get<unknown>(`${environment.apiBaseUrl}/diet/workspace/finance`)
      .subscribe({
        next: (response) => {
          if (this.loadedWorkspace !== key) return;
          const remote = unwrap<FinancePersistedState | null>(response);
          this.remoteReadyFor = key;
          // Nothing on the server yet: this browser's records become the clinic's records.
          if (!remote) {
            const current = untracked(this.state);
            if (current.payments.length > 0 || current.expenses.length > 0) {
              this.pushRemoteFinance(key, current);
            }
            return;
          }
          const nextState: FinancePersistedState = {
            ...remote,
            payments: Array.isArray(remote.payments) ? remote.payments : [],
            expenses: Array.isArray(remote.expenses) ? remote.expenses : [],
            packages:
              Array.isArray(remote.packages) && remote.packages.length > 0
                ? remote.packages
                : [...SERVICE_PACKAGE_PRESETS],
          };
          this.lastHydratedState = nextState;
          this.state.set(nextState);
          saveWorkspacePart(key, 'finance', nextState);
        },
        error: () => {},
      });
  }

  private pushRemoteFinance(key: string, data: FinancePersistedState): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || session.role === 'member' || key === SAMPLE_WORKSPACE) {
      return;
    }
    this.http.put(`${environment.apiBaseUrl}/diet/workspace/finance`, data).subscribe({
      error: () => {},
    });
  }

  private syncToMainApi(endpoint: string, payload: unknown): void {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo) return;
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
