import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../auth/auth-store';

/**
 * Odivon Partnerlik Programı: a partner's code from an odivon.com link (`?partner=`) or typed at
 * sign-up, kept until the new clinic's first login sends it to MainAPI
 * (`POST /partners/attribution/claim`). Separate from the clinic-to-clinic `?ref=` invitation.
 */
export const PENDING_PARTNER_KEY = 'odivon:pending-partner';

export interface PendingPartner {
  readonly code: string;
  readonly source: 'link' | 'code';
}

export function normalizePartnerCode(code: string | null | undefined): string {
  return (code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function pendingPartner(): PendingPartner | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_PARTNER_KEY) ?? 'null') as Partial<PendingPartner> | null;
    const code = normalizePartnerCode(value?.code);
    return code.length >= 4 ? { code, source: value?.source === 'link' ? 'link' : 'code' } : null;
  } catch {
    return null;
  }
}

/** Saves a code (an empty one clears it). Returns the normalised code. */
export function setPendingPartner(code: string | null | undefined, source: 'link' | 'code'): string {
  const normalized = normalizePartnerCode(code);
  try {
    if (normalized.length >= 4) localStorage.setItem(PENDING_PARTNER_KEY, JSON.stringify({ code: normalized, source }));
    else localStorage.removeItem(PENDING_PARTNER_KEY);
  } catch {}
  return normalized.length >= 4 ? normalized : '';
}

/** Keeps `?partner=` from the address bar; an earlier code from a link is not replaced. */
export function capturePartnerFromUrl(search: string): string {
  const code = new URLSearchParams(search).get('partner');
  const existing = pendingPartner();
  if (!code || existing?.source === 'link') return existing?.code ?? '';
  return setPendingPartner(code, 'link');
}

@Injectable({ providedIn: 'root' })
export class PartnerClaim {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(AuthStore);
  private claiming = false;

  /** Sends the saved code once for the clinic owner; keeps it only when MainAPI could not be reached. */
  async claimPending(): Promise<boolean> {
    const pending = pendingPartner();
    const session = this.auth.session();
    if (!pending || this.claiming || !this.http || !session || session.demo || session.sample) return false;
    if (session.role === 'member' || (session.staffRole ?? 'owner') !== 'owner') return false;
    this.claiming = true;
    try {
      type Claimed = { claimed?: boolean };
      const body = await firstValueFrom(
        this.http.post<{ data?: Claimed } & Claimed>(`${environment.apiBaseUrl}/partners/attribution/claim`, pending),
      );
      localStorage.removeItem(PENDING_PARTNER_KEY);
      // MainAPI wraps every response in { success, data }.
      return (body.data ?? body).claimed === true;
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      // MainAPI answered with a partner error (invalid, already linked, window closed): drop the code.
      const ours = error instanceof HttpErrorResponse && JSON.stringify(error.error ?? '').includes('PARTNER_');
      if (ours || (status >= 400 && status < 500 && status !== 404 && status !== 401)) localStorage.removeItem(PENDING_PARTNER_KEY);
      return false;
    } finally {
      this.claiming = false;
    }
  }
}
