import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BillingCycle,
  PLANS,
  PlanId,
  mainApiPlanId,
  planFromMainApi,
  yearlyTotal,
} from '../../domain/billing';

export interface PaymentCustomer {
  readonly email: string;
  readonly name: string;
  readonly phone: string;
  readonly address: string;
}

export interface PaymentSession {
  /** MainAPI payment session id (also the PayTR order reference). */
  readonly oid: string;
  readonly iframeUrl: string;
}

export interface PaymentResult {
  readonly oid: string;
  readonly paid: boolean;
  /** `true` while PayTR has not reported the result yet. */
  readonly pending: boolean;
  readonly plan: PlanId | null;
  readonly cycle: BillingCycle | null;
  /** `sandbox`: a PayTR TEST payment, which does not activate the package. */
  readonly mode: 'sandbox' | 'live' | null;
  readonly message: string | null;
}

export class PaymentError extends Error {}

interface Envelope<T> {
  readonly data?: T;
}

interface CatalogPlan {
  readonly id: string;
  readonly monthly: number | null;
  readonly yearly: number | null;
  readonly active?: boolean;
}

interface MainApiSession {
  readonly id: string;
  readonly status: 'initializing' | 'pending' | 'succeeded' | 'failed' | 'abandoned' | string;
  readonly paymentPageUrl: string | null;
  readonly planId?: string | null;
  readonly billingCycle?: string | null;
  readonly mode?: 'sandbox' | 'live' | null;
  readonly errorMessage?: string | null;
}

/** MainAPI messages (English) mapped to what the dietitian should read. */
function errorText(error: unknown): string {
  const message =
    error instanceof HttpErrorResponse
      ? String(
          (error.error as { error?: { message?: string }; message?: string } | null)?.error
            ?.message ??
            (error.error as { message?: string } | null)?.message ??
            '',
        )
      : '';
  if (/not available yet/i.test(message)) return 'Online ödeme henüz etkin değil.';
  if (/only the tenant owner/i.test(message))
    return 'Paket ödemesini yalnızca işletme sahibi yapabilir.';
  if (/already being processed/i.test(message))
    return 'Bu paket için bir ödeme zaten başlatıldı. Birkaç saniye sonra tekrar deneyin.';
  if (/paytr/i.test(message)) return 'Ödeme sağlayıcısına ulaşılamadı. Biraz sonra tekrar deneyin.';
  if (error instanceof HttpErrorResponse && error.status === 400)
    return 'Ad, telefon, adres ve e-posta bilgilerini kontrol edin.';
  return 'Ödeme başlatılamadı. Biraz sonra tekrar deneyin.';
}

/**
 * Package payments through MainAPI's central Odivon billing (PayTR, the platform merchant
 * account): a SaaS order is created at the server price, then MainAPI returns the PayTR iFrame.
 * PayTR's notification goes to MainAPI, which activates the subscription on the tenant; the
 * panel reads it back from `/diet/saas-billing/status`. No PayTR secrets live in this project.
 */
@Injectable({ providedIn: 'root' })
export class PaymentGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  /** `null` until checked; `true` when MainAPI sells the packages to this account. */
  readonly enabled = signal<boolean | null>(null);

  async checkEnabled(): Promise<boolean> {
    try {
      const raw = await firstValueFrom(
        this.http.get<Envelope<CatalogPlan[]>>(`${this.base}/payments/saas-plans/catalog`),
      );
      const plans = raw?.data ?? (raw as unknown as CatalogPlan[]);
      // Only offer card payment when MainAPI charges exactly the prices this page shows.
      this.enabled.set(
        Array.isArray(plans) &&
          PLANS.every((plan) => {
            const remote = plans.find((item) => item.id === mainApiPlanId(plan.id));
            return (
              remote?.active !== false &&
              remote?.monthly === plan.monthlyPrice &&
              remote?.yearly === yearlyTotal(plan)
            );
          }),
      );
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
    try {
      const order = await firstValueFrom(
        this.http.post<Envelope<{ id: string }>>(`${this.base}/payments/saas-orders`, {
          planId: mainApiPlanId(plan),
          billingCycle: cycle,
        }),
      );
      const orderId = order?.data?.id;
      if (!orderId) throw new PaymentError('Sipariş oluşturulamadı.');
      const [name, ...rest] = customer.name.trim().split(/\s+/);
      const session = await firstValueFrom(
        this.http.post<Envelope<MainApiSession>>(`${this.base}/payments/checkout`, {
          source: 'saas_subscription',
          sourceId: orderId,
          name,
          surname: rest.join(' ') || name,
          // PayTR does not use it; MainAPI's shared checkout form requires the field.
          identityNumber: '11111111111',
          email: customer.email,
          gsmNumber: customer.phone,
          address: customer.address,
          city: 'Türkiye',
          country: 'Turkey',
        }),
      );
      const data = session?.data;
      if (!data?.paymentPageUrl) throw new PaymentError('Ödeme sayfası açılamadı.');
      return { oid: data.id, iframeUrl: data.paymentPageUrl };
    } catch (error) {
      if (error instanceof PaymentError) throw error;
      throw new PaymentError(errorText(error));
    }
  }

  async status(id: string): Promise<PaymentResult> {
    let data: MainApiSession | undefined;
    try {
      const raw = await firstValueFrom(
        this.http.get<Envelope<MainApiSession>>(
          `${this.base}/payments/sessions/${encodeURIComponent(id)}`,
        ),
      );
      data = raw?.data;
    } catch {
      throw new PaymentError('Ödeme durumu alınamadı.');
    }
    if (!data) throw new PaymentError('Ödeme durumu alınamadı.');
    const paid = data.status === 'succeeded';
    const pending = data.status === 'pending' || data.status === 'initializing';
    return {
      oid: id,
      paid,
      pending,
      plan: planFromMainApi(data.planId ?? ''),
      cycle:
        data.billingCycle === 'yearly'
          ? 'yearly'
          : data.billingCycle === 'monthly'
            ? 'monthly'
            : null,
      mode: data.mode ?? null,
      message: paid
        ? null
        : pending
          ? 'Ödeme henüz onaylanmadı.'
          : (data.errorMessage ?? 'Ödeme tamamlanmadı.'),
    };
  }
}
