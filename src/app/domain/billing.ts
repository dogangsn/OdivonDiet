/** SaaS subscription packages and the 14-day trial. Prices are in TRY, VAT included. */

export type PlanId = 'starter' | 'pro' | 'clinic';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'trialing' | 'active' | 'expired';

export interface Plan {
  readonly id: PlanId;
  readonly name: string;
  readonly tagline: string;
  readonly monthlyPrice: number;
  /** Price per month when paid yearly (two months free). */
  readonly yearlyMonthlyPrice: number;
  /** Active clients allowed; `null` = unlimited. */
  readonly clientLimit: number | null;
  readonly seats: number;
  readonly portal: boolean;
  readonly features: readonly string[];
  readonly highlight?: boolean;
}

export const TRIAL_DAYS = 14;
/** The trial unlocks this package so the dietitian can try everything. */
export const TRIAL_PLAN: PlanId = 'pro';

export const PLANS: readonly Plan[] = [
  {
    id: 'starter',
    name: 'Başlangıç',
    tagline: 'Yeni başlayan, tek diyetisyenli muayenehaneler için.',
    monthlyPrice: 499,
    yearlyMonthlyPrice: 416,
    clientLimit: 30,
    seats: 1,
    portal: false,
    features: [
      '30 aktif danışan',
      'Beslenme planları ve ölçüm takibi',
      'Görüşme takvimi',
      'Temel ilerleme raporları',
      'E-posta desteği',
    ],
  },
  {
    id: 'pro',
    name: 'Profesyonel',
    tagline: 'Danışan portalıyla büyüyen muayenehaneler için.',
    monthlyPrice: 999,
    yearlyMonthlyPrice: 833,
    clientLimit: 150,
    seats: 1,
    portal: true,
    highlight: true,
    features: [
      '150 aktif danışan',
      'Başlangıç paketindeki her şey',
      'Danışan portalı: mesaj, görev, talep',
      'Gelişmiş raporlar ve PDF çıktısı',
      'Öncelikli destek',
    ],
  },
  {
    id: 'clinic',
    name: 'Klinik',
    tagline: 'Birden fazla diyetisyenin çalıştığı klinikler için.',
    monthlyPrice: 1999,
    yearlyMonthlyPrice: 1666,
    clientLimit: null,
    seats: 5,
    portal: true,
    features: [
      'Sınırsız danışan',
      'Profesyonel paketteki her şey',
      '5 diyetisyen hesabı',
      'Klinik geneli raporlar',
      'Kurulum ve veri aktarımı desteği',
    ],
  },
];

export interface Subscription {
  readonly plan: PlanId;
  readonly status: SubscriptionStatus;
  readonly cycle: BillingCycle;
  readonly trialStartedAt: string;
  readonly trialEndsAt: string;
  /** Set once a paid package is active. */
  readonly currentPeriodEnd: string | null;
  /** A package chosen while online payment is not connected yet. */
  readonly requestedPlan: PlanId | null;
  readonly requestedCycle: BillingCycle | null;
  readonly requestedAt: string | null;
  /** PayTR order of the last confirmed payment (prevents applying it twice). */
  readonly lastPaymentOid?: string | null;
}

export interface SubscriptionState {
  readonly subscription: Subscription;
  readonly plan: Plan;
  readonly status: SubscriptionStatus;
  readonly trialing: boolean;
  readonly expired: boolean;
  /** Whole calendar days left in the trial or paid period (0 once it ended). */
  readonly daysLeft: number;
  /** Additional hours left within the current day (0–23). */
  readonly hoursLeft: number;
  /** Days already used in the current trial or billing period. */
  readonly daysUsed: number;
  /** Total days in the current trial (14) or billing period (30 / 365). */
  readonly totalDays: number;
  /** 0–100, how much of the trial or billing period has been used. */
  readonly trialUsedPct: number;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function localDayStamp(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

/** MainAPI sells the shared Odivon plan ids; the Klinik package is its `enterprise` plan. */
export function mainApiPlanId(id: PlanId): string {
  return id === 'clinic' ? 'enterprise' : id;
}

export function planFromMainApi(id: string): PlanId | null {
  if (id === 'enterprise' || id === 'clinic') return 'clinic';
  return id === 'starter' || id === 'pro' ? id : null;
}

/** `GET /diet/saas-billing/status` of MainAPI. */
export interface MainApiBillingStatus {
  readonly membershipStatus: 'trial' | 'active' | 'expired' | 'cancelled' | string;
  readonly subscriptionEndsAt: string | null;
  readonly graceEndsAt?: string | null;
  readonly trialEndsAt?: string | null;
  readonly planId?: string | null;
  readonly billingCycle?: string | null;
}

/** The server's subscription state in the shape the panel works with. */
export function subscriptionFromMainApi(remote: MainApiBillingStatus, now: Date): Subscription {
  const trialEndsAt =
    remote.trialEndsAt ??
    (remote.membershipStatus === 'trial' ? remote.subscriptionEndsAt : null) ??
    now.toISOString();
  const trialStartedAt = new Date(
    new Date(trialEndsAt).getTime() - TRIAL_DAYS * DAY_MS,
  ).toISOString();
  const cycle: BillingCycle = remote.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const paid = remote.membershipStatus === 'active' && Boolean(remote.subscriptionEndsAt);
  return {
    plan: paid ? (planFromMainApi(remote.planId ?? '') ?? TRIAL_PLAN) : TRIAL_PLAN,
    status: paid ? 'active' : remote.membershipStatus === 'trial' ? 'trialing' : 'expired',
    cycle,
    trialStartedAt,
    trialEndsAt,
    // The API keeps a paid account open through its grace days; the panel does the same.
    currentPeriodEnd: paid ? (remote.graceEndsAt ?? remote.subscriptionEndsAt) : null,
    requestedPlan: null,
    requestedCycle: null,
    requestedAt: null,
  };
}

export function planById(id: PlanId): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[1];
}

export function createTrial(now: Date): Subscription {
  return {
    plan: TRIAL_PLAN,
    status: 'trialing',
    cycle: 'monthly',
    trialStartedAt: now.toISOString(),
    trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS).toISOString(),
    currentPeriodEnd: null,
    requestedPlan: null,
    requestedCycle: null,
    requestedAt: null,
  };
}

/** Works out the live status: a trial or paid period that has passed counts as expired. */
export function subscriptionState(subscription: Subscription, now: Date): SubscriptionState {
  const endIso =
    subscription.status === 'active' && subscription.currentPeriodEnd
      ? subscription.currentPeriodEnd
      : subscription.trialEndsAt;
  const endDate = new Date(endIso);
  const msLeft = endDate.getTime() - now.getTime();
  const status: SubscriptionStatus =
    subscription.status === 'active' && msLeft > 0
      ? 'active'
      : subscription.status === 'trialing' && msLeft > 0
        ? 'trialing'
        : 'expired';

  const totalDays = status === 'active' ? (subscription.cycle === 'yearly' ? 365 : 30) : TRIAL_DAYS;

  // Calendar-day aware countdown: as soon as the local calendar date advances (e.g. Nov 27 -> Nov 28),
  // the remaining day count drops immediately by 1 instead of waiting for the exact late-night hour.
  const calendarDiffDays = Math.round((localDayStamp(endDate) - localDayStamp(now)) / DAY_MS);
  const exactCeilDays = Math.ceil(msLeft / DAY_MS);
  const daysLeft = msLeft <= 0 ? 0 : Math.max(1, Math.min(calendarDiffDays, exactCeilDays));
  const hoursLeft = msLeft <= 0 ? 0 : Math.max(0, Math.floor((msLeft % DAY_MS) / HOUR_MS));
  const daysUsed = Math.min(totalDays, Math.max(0, totalDays - daysLeft));

  const trialTotal =
    new Date(subscription.trialEndsAt).getTime() - new Date(subscription.trialStartedAt).getTime();
  const trialUsed = now.getTime() - new Date(subscription.trialStartedAt).getTime();
  const timePct = trialTotal > 0 ? (trialUsed / trialTotal) * 100 : 100;
  const dayPct = totalDays > 0 ? (daysUsed / totalDays) * 100 : 100;
  const usedPct =
    status === 'expired'
      ? 100
      : Math.min(100, Math.max(0, status === 'active' ? dayPct : Math.max(timePct, dayPct)));

  return {
    subscription,
    plan: planById(subscription.plan),
    status,
    trialing: status === 'trialing',
    expired: status === 'expired',
    daysLeft,
    hoursLeft,
    daysUsed,
    totalDays,
    trialUsedPct: usedPct,
  };
}

/**
 * Applies a confirmed payment: the package becomes active for one month or year, counted
 * from the end of a still-running paid period so renewing early loses no days.
 */
export function applyPayment(
  subscription: Subscription,
  plan: PlanId,
  cycle: BillingCycle,
  oid: string,
  now: Date,
): Subscription {
  if (subscription.lastPaymentOid === oid) return subscription;
  const running =
    subscription.status === 'active' && subscription.currentPeriodEnd
      ? new Date(subscription.currentPeriodEnd)
      : null;
  const start = running && running > now ? running : now;
  const end = new Date(start);
  end.setMonth(end.getMonth() + (cycle === 'yearly' ? 12 : 1));
  return {
    ...subscription,
    plan,
    cycle,
    status: 'active',
    currentPeriodEnd: end.toISOString(),
    requestedPlan: null,
    requestedCycle: null,
    requestedAt: null,
    lastPaymentOid: oid,
  };
}

/** Whether one more active client fits in the package. */
export function canAddClient(plan: Plan, activeClients: number): boolean {
  return plan.clientLimit === null || activeClients < plan.clientLimit;
}

export function yearlyTotal(plan: Plan): number {
  return plan.yearlyMonthlyPrice * 12;
}

export function formatTry(amount: number): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 0,
  }).format(amount);
}
