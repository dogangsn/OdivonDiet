import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../auth/auth-store';
import { SubscriptionStore } from './subscription-store';

/** A code from a `/register?ref=` link, kept until the new clinic's first login claims it. */
export const PENDING_REF_KEY = 'odivon:pending-ref';

export interface ReferralOverview {
  readonly code: string;
  readonly link: string;
  readonly rewardDays: number;
  readonly trialDays: number;
  readonly earnedDays: number;
  readonly referrals: readonly {
    readonly name: string;
    readonly joinedAt: string;
    readonly status: 'trial' | 'paid';
    readonly rewardedAt: string | null;
  }[];
  readonly referredBy: { readonly claimedAt: string } | null;
}

export function normalizeRef(code: string | null | undefined): string {
  return (code ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

export function capturePendingRef(code: string | null | undefined): string {
  const ref = normalizeRef(code);
  if (ref.length >= 4) {
    try {
      localStorage.setItem(PENDING_REF_KEY, ref);
    } catch {}
  }
  return ref.length >= 4 ? ref : '';
}

export function pendingRef(): string {
  try {
    return localStorage.getItem(PENDING_REF_KEY) ?? '';
  } catch {
    return '';
  }
}

/** "Tavsiye et, 1 ay kazan": the clinic's link and the clinics that joined with it. */
@Injectable({ providedIn: 'root' })
export class ReferralStore {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(AuthStore);
  private readonly subs = inject(SubscriptionStore);
  private readonly base = `${environment.apiBaseUrl}/diet/referral`;

  readonly overview = signal<ReferralOverview | null>(null);
  /** False until loaded, and stays false when the server has no referral program. */
  readonly available = signal(false);
  private claiming = false;

  constructor() {
    effect(() => {
      this.auth.session();
      untracked(() => {
        this.overview.set(null);
        this.available.set(false);
      });
    });
  }

  private canCall(): boolean {
    const s = this.auth.session();
    return !!this.http && !!s && !s.demo && !s.sample && s.role !== 'member';
  }

  async load(): Promise<void> {
    if (!this.canCall()) return;
    try {
      const data = await firstValueFrom(this.http!.get<ReferralOverview>(this.base));
      this.overview.set(data);
      this.available.set(true);
    } catch {
      this.available.set(false);
    }
  }

  /** Sends a code saved at sign-up once; drops it unless the server could not be reached. */
  async claimPending(): Promise<boolean> {
    const code = pendingRef();
    if (!code || this.claiming || !this.canCall()) return false;
    this.claiming = true;
    try {
      const result = await firstValueFrom(
        this.http!.post<{ claimed: boolean }>(`${this.base}/claim`, { code }),
      );
      localStorage.removeItem(PENDING_REF_KEY);
      if (result.claimed) await this.subs.reload();
      return result.claimed;
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      // A 404 without our error code means the server does not have the program yet: keep the code.
      const ours =
        error instanceof HttpErrorResponse && JSON.stringify(error.error ?? '').includes('DIET_');
      if ((status >= 400 && status < 500 && status !== 404) || ours) {
        localStorage.removeItem(PENDING_REF_KEY);
      }
      return false;
    } finally {
      this.claiming = false;
    }
  }
}
