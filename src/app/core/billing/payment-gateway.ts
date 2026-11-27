import { Injectable, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { BillingCycle, PlanId } from '../../domain/billing';
import { FirebaseIdentity } from '../auth/firebase-identity';

export interface PaymentCustomer {
  readonly email: string;
  readonly name: string;
  readonly phone: string;
  readonly address: string;
}

export interface PaymentSession {
  readonly oid: string;
  readonly iframeUrl: string;
}

export interface PaymentResult {
  readonly oid: string;
  readonly paid: boolean;
  readonly plan: PlanId;
  readonly cycle: BillingCycle;
  readonly message: string | null;
}

export class PaymentError extends Error {}

const ERRORS: Record<string, string> = {
  not_configured: 'Online ödeme henüz etkin değil.',
  invalid_customer: 'Ad, telefon, adres ve e-posta bilgilerini kontrol edin.',
  invalid_plan: 'Geçersiz paket seçimi.',
  provider_error: 'Ödeme sağlayıcısına ulaşılamadı. Biraz sonra tekrar deneyin.',
};

/**
 * Talks directly to MainAPI's central PayTR billing endpoints (`${environment.apiBaseUrl}/billing/*`).
 * No PayTR merchant secrets need to be configured on this frontend project or its Worker;
 * MainAPI owns PayTR credentials centrally across all Odivon products.
 */
@Injectable({ providedIn: 'root' })
export class PaymentGateway {
  private readonly identity = inject(FirebaseIdentity);
  private readonly baseUrl = `${environment.apiBaseUrl}/billing`;

  /** `null` until checked; `true` when MainAPI PayTR billing is active. */
  readonly enabled = signal<boolean | null>(null);

  private async headers(): Promise<Record<string, string>> {
    const authHeaders = await this.identity.requestHeaders();
    return {
      'content-type': 'application/json',
      accept: 'application/json',
      ...authHeaders,
    };
  }

  private unwrap<T>(raw: unknown): T | null {
    if (!raw || typeof raw !== 'object') return null;
    const envelope = raw as { data?: T };
    return (envelope.data ?? (raw as T)) || null;
  }

  async checkEnabled(): Promise<boolean> {
    try {
      const hdrs = await this.headers();
      const response = await fetch(`${this.baseUrl}/config?module=diet`, {
        headers: hdrs,
        cache: 'no-store',
      });
      const raw = await response.json().catch(() => null);
      const body = this.unwrap<{ enabled?: boolean }>(raw);
      this.enabled.set(response.ok && body?.enabled !== false);
    } catch {
      this.enabled.set(false);
    }
    return this.enabled() === true;
  }

  async start(
    plan: PlanId,
    cycle: BillingCycle,
    customer: PaymentCustomer,
  ): Promise<PaymentSession> {
    const hdrs = await this.headers();
    const returnUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/billing` : 'https://diet.odivon.com/billing';
    const response = await fetch(`${this.baseUrl}/paytr/payment`, {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({
        module: 'diet',
        plan,
        cycle,
        returnUrl,
        ...customer,
      }),
    }).catch(() => null);
    const raw = await response?.json().catch(() => null);
    const body = this.unwrap<PaymentSession & { error?: string; reason?: string }>(raw);
    if (!response?.ok || !body?.iframeUrl) {
      const code = body?.error ?? 'provider_error';
      throw new PaymentError(
        [ERRORS[code] ?? ERRORS['provider_error'], body?.reason].filter(Boolean).join(' '),
      );
    }
    return { oid: body.oid, iframeUrl: body.iframeUrl };
  }

  async status(oid: string): Promise<PaymentResult> {
    const hdrs = await this.headers();
    const response = await fetch(
      `${this.baseUrl}/paytr/status?module=diet&oid=${encodeURIComponent(oid)}`,
      {
        headers: hdrs,
        cache: 'no-store',
      },
    ).catch(() => null);
    const raw = await response?.json().catch(() => null);
    const body = this.unwrap<PaymentResult>(raw);
    if (!response?.ok || !body) throw new PaymentError('Ödeme durumu alınamadı.');
    return body;
  }
}
