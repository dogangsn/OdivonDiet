import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  BillingCycle,
  MainApiBillingStatus,
  PlanId,
  Subscription,
  SubscriptionState,
  applyPayment,
  canAddClient,
  createTrial,
  subscriptionFromMainApi,
  subscriptionState,
} from '../../domain/billing';
import { AuthStore } from '../auth/auth-store';
import { FirebaseIdentity } from '../auth/firebase-identity';
import { SAMPLE_WORKSPACE, isSampleSession, workspaceKeyFor } from '../data/workspace';

const PREFIX = 'odivon:sub:';

/**
 * The dietitian's SaaS subscription. MainAPI owns it (`/diet/saas-billing/status`: the 14-day
 * trial set at registration, and the paid period written after a verified PayTR payment); local
 * storage only caches the last answer so the panel opens without waiting.
 */
@Injectable({ providedIn: 'root' })
export class SubscriptionStore {
  private readonly auth = inject(AuthStore);
  private readonly identity = inject(FirebaseIdentity);
  private readonly http = inject(HttpClient, { optional: true });
  /** Ticks every 15 seconds and on window focus so the days-left counter and expiry stay current. */
  private readonly now = signal(new Date());
  private readonly owner = computed(() => {
    const session = this.auth.session();
    if (!session || isSampleSession(session) || (session.role ?? 'dietitian') !== 'dietitian') {
      return null;
    }
    return workspaceKeyFor(session);
  });
  private readonly accountCreatedAt = computed<Date | null>(() => {
    const fbCreation = this.identity.user()?.metadata?.creationTime;
    const sessionCreation = this.auth.session()?.createdAt;
    const raw = fbCreation || sessionCreation;
    if (!raw) return null;
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  });
  readonly subscription = signal<Subscription | null>(null);
  readonly sandboxOverride = signal<Subscription | null>(null);

  readonly state = computed<SubscriptionState | null>(() => {
    const subscription = this.sandboxOverride() ?? this.subscription();
    return subscription ? subscriptionState(subscription, this.now()) : null;
  });
  readonly expired = computed(() => this.state()?.expired ?? false);
  /** The sample account shows every feature and no billing unless sandbox simulation is enabled. */
  readonly isSample = computed(
    () => isSampleSession(this.auth.session()) && this.sandboxOverride() === null,
  );
  /** Only demo/sample sessions may run client-side billing simulations. */
  readonly canSimulate = computed(
    () => isSampleSession(this.auth.session()) || Boolean(this.auth.session()?.demo),
  );

  constructor() {
    this.load(untracked(this.owner));
    effect(() => {
      const owner = this.owner();
      untracked(() => {
        this.sandboxOverride.set(null);
        this.load(owner);
      });
    });
    effect(() => {
      const createdDate = this.accountCreatedAt();
      const owner = this.owner();
      if (!createdDate || !owner) return;
      untracked(() => this.syncTrialStartWithAccountCreation(owner, createdDate));
    });
    if (typeof window !== 'undefined') {
      setInterval(() => this.now.set(new Date()), 15_000);
      window.addEventListener('focus', () => this.now.set(new Date()));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.now.set(new Date());
      });
    }
  }

  /** Whether the package allows one more active client (always true for the demo). */
  canAddClient(activeClients: number): boolean {
    const state = this.state();
    return !state || canAddClient(state.plan, activeClients);
  }

  /** Whether the package includes the Member Portal (`/messages`, `/requests`, `/tasks`, invitations). */
  canUsePortal(): boolean {
    const state = this.state();
    return !state || state.plan.portal;
  }

  /** Whether the package allows one more active dietitian/staff seat. */
  canAddStaffSeat(activeSeats: number): boolean {
    const state = this.state();
    return !state || activeSeats < state.plan.seats;
  }

  /** Whether the package includes Advanced Reports & PDF Output (`pro` and `clinic`). */
  canUseAdvancedReports(): boolean {
    const state = this.state();
    return !state || state.plan.id === 'pro' || state.plan.id === 'clinic';
  }

  /** Whether the package includes Clinic-Wide Reports & Bulk Data Migration (`clinic` only). */
  canUseClinicFeatures(): boolean {
    const state = this.state();
    return !state || state.plan.id === 'clinic';
  }

  /**
   * Simulates the passage of time by shifting the active trial or subscription end date back
   * by `days` days and persisting it so the countdown stays updated across page reloads.
   */
  advanceDays(days: number): void {
    if (!this.canSimulate()) return;
    const dayMs = 86_400_000;
    const now = new Date();
    this.now.set(now);
    const base = this.sandboxOverride() ?? this.subscription() ?? createTrial(now);
    const shiftIso = (iso: string | null) =>
      iso ? new Date(new Date(iso).getTime() - days * dayMs).toISOString() : null;
    const updated: Subscription = {
      ...base,
      trialStartedAt: shiftIso(base.trialStartedAt) ?? base.trialStartedAt,
      trialEndsAt: shiftIso(base.trialEndsAt) ?? base.trialEndsAt,
      currentPeriodEnd: shiftIso(base.currentPeriodEnd),
    };
    const owner = this.owner();
    if (owner) {
      this.sandboxOverride.set(null);
      this.save(updated, owner);
    } else {
      this.sandboxOverride.set(updated);
    }
  }

  /** Returns whether a route path is locked by subscription expiry or package tier (`starter` portal lock). */
  isRouteLocked(path: string): boolean {
    const clean = '/' + (path.split('?')[0]?.replace(/^\/+/, '').split('/')[0] ?? 'overview');
    if (this.expired()) {
      return clean !== '/billing' && clean !== '/settings';
    }
    if (!this.canUsePortal() && ['/messages', '/requests', '/tasks'].includes(clean)) {
      return true;
    }
    return false;
  }

  /**
   * Live test/simulation helper so the clinic owner can verify day counting, expiry screen locking,
   * Starter package portal restriction, and Clinic 5-seat limit at any time.
   */
  simulateScenario(
    scenario: 'trial_14' | 'trial_2' | 'expired' | 'starter_active' | 'clinic_active' | 'reset',
  ): void {
    if (!this.canSimulate()) return;
    const now = new Date();
    this.now.set(now);
    const dayMs = 86_400_000;
    const owner = this.owner();
    const apply = (sub: Subscription) => {
      if (owner) {
        this.sandboxOverride.set(null);
        this.save(sub, owner);
      } else {
        this.sandboxOverride.set(sub);
      }
    };
    if (scenario === 'reset') {
      this.sandboxOverride.set(null);
      if (owner) this.save(createTrial(now), owner);
      return;
    }
    if (scenario === 'trial_14') {
      apply(createTrial(now));
      return;
    }
    if (scenario === 'trial_2') {
      const start = new Date(now.getTime() - 12 * dayMs);
      const end = new Date(now.getTime() + 2 * dayMs);
      apply({
        ...createTrial(start),
        trialStartedAt: start.toISOString(),
        trialEndsAt: end.toISOString(),
      });
      return;
    }
    if (scenario === 'expired') {
      const start = new Date(now.getTime() - 16 * dayMs);
      const end = new Date(now.getTime() - 2 * dayMs);
      apply({
        ...createTrial(start),
        trialStartedAt: start.toISOString(),
        trialEndsAt: end.toISOString(),
      });
      return;
    }
    if (scenario === 'starter_active') {
      apply(applyPayment(createTrial(now), 'starter', 'monthly', 'SIM-STARTER', now));
      return;
    }
    if (scenario === 'clinic_active') {
      apply(applyPayment(createTrial(now), 'clinic', 'yearly', 'SIM-CLINIC', now));
    }
  }

  /**
   * Records the chosen package. Online payment is not connected yet, so the request is
   * kept and the team activates it after payment.
   */
  requestPlan(plan: PlanId, cycle: BillingCycle): void {
    const current = this.subscription();
    if (!current) return;
    this.save({
      ...current,
      requestedPlan: plan,
      requestedCycle: cycle,
      requestedAt: new Date().toISOString(),
    });
  }

  /** A PayTR payment was confirmed by the server: activate the paid package. */
  activatePaid(plan: PlanId, cycle: BillingCycle, oid: string): void {
    const current = this.subscription();
    if (!current) return;
    this.save(applyPayment(current, plan, cycle, oid, new Date()));
  }

  cancelRequest(): void {
    const current = this.subscription();
    if (!current) return;
    this.save({ ...current, requestedPlan: null, requestedCycle: null, requestedAt: null });
  }

  /** Refreshes the clock (tests, or after the tab was asleep). */
  refresh(now = new Date()): void {
    this.now.set(now);
  }

  private load(owner: string | null): void {
    const now = new Date();
    this.now.set(now);
    if (!owner || owner === SAMPLE_WORKSPACE) {
      this.subscription.set(null);
      return;
    }
    let saved: Subscription | null = null;
    try {
      const raw = JSON.parse(localStorage.getItem(PREFIX + owner) ?? 'null') as Subscription | null;
      if (raw && typeof raw.trialStartedAt === 'string' && typeof raw.trialEndsAt === 'string') {
        saved = raw;
      }
    } catch {
      saved = null;
    }
    const createdDate = this.accountCreatedAt();
    if (saved) {
      this.subscription.set(saved);
      if (createdDate) {
        this.syncTrialStartWithAccountCreation(owner, createdDate);
      }
      this.pullRemoteSubscription(owner);
      return;
    }
    const startBase = createdDate && createdDate < now ? createdDate : now;
    this.subscription.set(null);
    this.save(createTrial(startBase), owner);
    this.pullRemoteSubscription(owner);
  }

  /**
   * Ensures a trial never resets to a newer date than the account's actual Firebase creation time.
   */
  private syncTrialStartWithAccountCreation(owner: string, accountCreated: Date): void {
    const current = this.subscription();
    if (!current || current.status !== 'trialing') return;
    const currentStart = new Date(current.trialStartedAt);
    // If localStorage trialStartedAt was created more than 60s after the real account creation
    // (e.g. because storage was cleared on an earlier build), anchor it to the real creation time.
    if (currentStart.getTime() - accountCreated.getTime() > 60_000) {
      const anchored = createTrial(accountCreated);
      this.save(
        {
          ...current,
          trialStartedAt: anchored.trialStartedAt,
          trialEndsAt: anchored.trialEndsAt,
        },
        owner,
      );
    }
  }

  private save(subscription: Subscription, owner = this.owner()): void {
    if (!owner) return;
    try {
      localStorage.setItem(PREFIX + owner, JSON.stringify(subscription));
    } catch {
      // keep it in memory
    }
    this.subscription.set(subscription);
  }

  /** Re-reads the subscription from MainAPI (after a payment). */
  reload(): Promise<void> {
    const owner = this.owner();
    return owner ? this.pullRemoteSubscription(owner) : Promise.resolve();
  }

  private pullRemoteSubscription(owner: string): Promise<void> {
    const session = untracked(this.auth.session);
    if (!this.http || !session || session.demo || owner === SAMPLE_WORKSPACE) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.http!.get<{ data?: MainApiBillingStatus }>(
        `${environment.apiBaseUrl}/diet/saas-billing/status`,
      ).subscribe({
        next: (raw) => {
          const remote = raw?.data ?? (raw as unknown as MainApiBillingStatus);
          if (remote?.membershipStatus && this.owner() === owner) {
            const current = this.subscription();
            const next = subscriptionFromMainApi(remote, new Date());
            // A package request made while online payment was off stays until it is paid.
            this.save(
              current?.requestedPlan && next.status !== 'active'
                ? {
                    ...next,
                    requestedPlan: current.requestedPlan,
                    requestedCycle: current.requestedCycle,
                    requestedAt: current.requestedAt,
                  }
                : next,
              owner,
            );
          }
          resolve();
        },
        error: () => resolve(),
      });
    });
  }
}
