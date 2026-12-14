import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthStore } from './auth-store';

export type PinLength = 4 | 6;
export type AutoLockMinutes = 0 | 5 | 15 | 30;

interface StoredLockConfig {
  readonly pinHash: string | null;
  readonly pinLength: PinLength;
  readonly locked: boolean;
  readonly autoLockMinutes: AutoLockMinutes;
}

const STORAGE_KEY = 'odivon:screen-lock';
const MAX_PIN_ATTEMPTS = 5;

function hashPinSync(pin: string): string {
  // Fast deterministic FNV-1a 64-bit style digest with salt so raw PIN is never stored in localStorage
  const salted = `odivon-pin-v1:${pin}:kvkk-salt`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

@Injectable({ providedIn: 'root' })
export class ScreenLockStore {
  private readonly auth = inject(AuthStore);
  private readonly initial = this.restore();

  readonly pinHash = signal<string | null>(this.initial.pinHash);
  readonly pinLength = signal<PinLength>(this.initial.pinLength);
  readonly locked = signal<boolean>(this.initial.locked && this.initial.pinHash !== null);
  readonly autoLockMinutes = signal<AutoLockMinutes>(this.initial.autoLockMinutes);
  readonly failedAttempts = signal<number>(0);

  readonly hasPin = computed(() => this.pinHash() !== null);
  readonly remainingAttempts = computed(() => Math.max(0, MAX_PIN_ATTEMPTS - this.failedAttempts()));

  constructor() {
    effect(() => {
      const session = this.auth.session();
      untracked(() => {
        if (!session) {
          this.pinHash.set(null);
          this.locked.set(false);
          this.failedAttempts.set(0);
          return;
        }
        const cfg = this.restore();
        this.pinHash.set(cfg.pinHash);
        this.pinLength.set(cfg.pinLength);
        this.locked.set(cfg.locked && cfg.pinHash !== null);
        this.autoLockMinutes.set(cfg.autoLockMinutes);
        this.failedAttempts.set(0);
      });
    });
  }

  /**
   * Configures a 4-digit or 6-digit numeric PIN for clinic screen locking.
   */
  configurePin(
    rawPin: string,
    length: PinLength = this.pinLength(),
    autoLock: AutoLockMinutes = this.autoLockMinutes(),
  ): { ok: boolean; error?: string } {
    const cleaned = rawPin.trim();
    const regex = length === 4 ? /^\d{4}$/ : /^\d{6}$/;
    if (!regex.test(cleaned)) {
      return {
        ok: false,
        error: `Lütfen tam ${length} haneli yalnızca rakamlardan oluşan bir PIN girin.`,
      };
    }
    const nextHash = hashPinSync(cleaned);
    this.pinHash.set(nextHash);
    this.pinLength.set(length);
    this.autoLockMinutes.set(autoLock);
    this.failedAttempts.set(0);
    this.persist();
    return { ok: true };
  }

  setAutoLockMinutes(minutes: AutoLockMinutes): void {
    this.autoLockMinutes.set(minutes);
    this.persist();
  }

  removePin(): void {
    this.pinHash.set(null);
    this.locked.set(false);
    this.failedAttempts.set(0);
    this.persist();
  }

  /** Locks the workspace immediately if a PIN is configured. */
  lock(): boolean {
    if (!this.hasPin()) return false;
    this.failedAttempts.set(0);
    this.locked.set(true);
    this.persist();
    return true;
  }

  /** Verifies the entered 4 or 6 digit PIN and unlocks the screen. */
  unlock(enteredPin: string): { ok: boolean; forceLogout?: boolean; error?: string } {
    const currentHash = this.pinHash();
    if (!currentHash) {
      this.locked.set(false);
      this.persist();
      return { ok: true };
    }
    if (hashPinSync(enteredPin.trim()) === currentHash) {
      this.locked.set(false);
      this.failedAttempts.set(0);
      this.persist();
      return { ok: true };
    }
    const attempts = this.failedAttempts() + 1;
    this.failedAttempts.set(attempts);
    if (attempts >= MAX_PIN_ATTEMPTS) {
      this.removePin();
      this.auth.logout();
      return {
        ok: false,
        forceLogout: true,
        error: '5 kez hatalı PIN girildiği için güvenlik nedeniyle oturum kapatıldı.',
      };
    }
    return {
      ok: false,
      error: `Hatalı PIN kodu. Kalan deneme hakkınız: ${MAX_PIN_ATTEMPTS - attempts}`,
    };
  }

  private storageKeyForCurrentUser(): string {
    const email = this.auth.session()?.email?.trim().toLowerCase();
    return email ? `${STORAGE_KEY}:${email}` : STORAGE_KEY;
  }

  private persist(): void {
    const data: StoredLockConfig = {
      pinHash: this.pinHash(),
      pinLength: this.pinLength(),
      locked: this.locked(),
      autoLockMinutes: this.autoLockMinutes(),
    };
    try {
      localStorage.setItem(this.storageKeyForCurrentUser(), JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }

  private restore(): StoredLockConfig {
    try {
      const key = this.storageKeyForCurrentUser();
      const parsed = JSON.parse(
        localStorage.getItem(key) ?? 'null',
      ) as Partial<StoredLockConfig> | null;
      if (!parsed) {
        return { pinHash: null, pinLength: 4, locked: false, autoLockMinutes: 0 };
      }
      const pinLength: PinLength = parsed.pinLength === 6 ? 6 : 4;
      const autoLockMinutes: AutoLockMinutes =
        parsed.autoLockMinutes === 5 || parsed.autoLockMinutes === 15 || parsed.autoLockMinutes === 30
          ? parsed.autoLockMinutes
          : 0;
      const pinHash = typeof parsed.pinHash === 'string' && parsed.pinHash.length === 16 ? parsed.pinHash : null;
      return {
        pinHash,
        pinLength,
        locked: Boolean(parsed.locked && pinHash),
        autoLockMinutes,
      };
    } catch {
      return { pinHash: null, pinLength: 4, locked: false, autoLockMinutes: 0 };
    }
  }
}
