import { Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import type { UserRole } from '../../domain/portal.models';
import {
  ClinicStaffMember,
  ClinicStaffRole,
  DEFAULT_STAFF_SEED,
  isPathAllowedForStaffRole,
} from '../../domain/staff-rbac';
import { SAMPLE_WORKSPACE, isSampleSession } from '../data/workspace';
import { FirebaseIdentity } from './firebase-identity';

export interface AppSession {
  readonly name: string;
  readonly email: string;
  readonly demo: boolean;
  readonly practice?: string;
  readonly specialty?: string;
  readonly licenseNo?: string;
  readonly workspaceMode?: string;
  /** Missing on sessions saved before the member portal existed; treated as `dietitian`. */
  readonly role?: UserRole;
  /** Granular clinic staff role for RBAC screen authorization (`owner` by default). */
  readonly staffRole?: ClinicStaffRole;
  /** Only for members: the client record this login belongs to. */
  readonly clientId?: string;
  /** The demo account with sample data. Real accounts start with an empty practice. */
  readonly sample?: boolean;
  /** Only for members without Firebase: the dietitian workspace the client belongs to. */
  readonly workspace?: string;
  /** ISO timestamp when this account was originally created (from Firebase Auth metadata or registration). */
  readonly createdAt?: string;
}

/** Thrown when a login exists but is not allowed into the chosen area. */
export class PortalAccessError extends Error {}

/** Thrown when the account exists but its e-mail address is not verified yet. */
export class EmailNotVerifiedError extends Error {}

/** Thrown when a verification code or link is wrong, expired or not confirmed yet. */
export class VerificationError extends Error {}

/** A registration waiting for its e-mail address to be confirmed. */
export interface PendingVerification {
  readonly name: string;
  readonly email: string;
  readonly practice: string;
  readonly specialty?: string;
  readonly licenseNo?: string;
  readonly workspaceMode?: string;
  readonly demo: boolean;
  /** Demo mode only: there is no mail server, so the 6-digit code is kept locally. */
  readonly code?: string;
  readonly expiresAt?: number;
  readonly failedAttempts?: number;
  /** When the last e-mail went out; drives the resend cooldown. */
  readonly sentAt: number;
}

/** Maximum failed OTP attempts before the code is invalidated. */
export const MAX_OTP_ATTEMPTS = 5;

/** Minimum wait between two verification e-mails. */
export const RESEND_COOLDOWN_MS = 60_000;
/** Lifetime of a demo verification code. */
export const CODE_TTL_MS = 15 * 60_000;

function newCode(): string {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return String(value[0] % 1_000_000).padStart(6, '0');
}

/** Home route for each role. */
export const HOME_BY_ROLE: Record<UserRole, string> = {
  dietitian: '/overview',
  member: '/portal',
};

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly identity = inject(FirebaseIdentity);
  private readonly injector = inject(Injector);
  private readonly storageKey = 'odivon:session';
  private readonly pendingKey = 'odivon:pending-verification';
  private readonly staffStorageKey = 'odivon:staff';
  readonly session = signal<AppSession | null>(this.restore());
  readonly pendingVerification = signal<PendingVerification | null>(this.restorePending());
  readonly staffMembers = signal<ClinicStaffMember[]>(this.restoreStaff());
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly role = computed<UserRole | null>(() => {
    const session = this.session();
    return session ? (session.role ?? 'dietitian') : null;
  });
  readonly staffRole = computed<ClinicStaffRole>(() => this.session()?.staffRole ?? 'owner');
  readonly activeStaffCount = computed(
    () => this.staffMembers().filter((m) => m.active).length,
  );
  readonly homePath = computed(() => HOME_BY_ROLE[this.role() ?? 'dietitian']);

  constructor() {
    if (this.identity.configured && this.session() && !this.session()?.demo) {
      void this.identity.initialize();
    }
    effect(() => {
      const fbUser = this.identity.user();
      const creationTime = fbUser?.metadata?.creationTime;
      if (!creationTime) return;
      untracked(() => {
        const cur = this.session();
        if (!cur || cur.demo) return;
        const iso = new Date(creationTime).toISOString();
        if (cur.createdAt !== iso) {
          this.persist({ ...cur, createdAt: iso });
        }
      });
    });
    effect(() => {
      this.session();
      untracked(() => this.staffMembers.set(this.restoreStaff()));
    });
  }

  canAccessPath(path: string): boolean {
    if (this.role() === 'member') return path.startsWith('/portal');
    return isPathAllowedForStaffRole(this.staffRole(), path);
  }

  async signIn(
    email: string,
    password: string,
    specialty?: string,
    licenseNo?: string,
  ): Promise<void> {
    const matchedStaff = this.staffMembers().find(
      (s) => s.email.toLowerCase() === email.trim().toLowerCase(),
    );
    if (matchedStaff && !matchedStaff.active) {
      throw new PortalAccessError(
        'Bu kullanıcı hesabı klinik yöneticisi tarafından pasife alınmıştır.',
      );
    }
    if (!this.identity.configured) {
      const pending = this.pendingVerification();
      if (pending?.demo && pending.email.toLowerCase() === email.toLowerCase()) {
        throw new EmailNotVerifiedError('E-posta adresiniz henüz doğrulanmadı.');
      }
      this.persist({
        name: matchedStaff?.name || email.split('@')[0] || 'Odivon Kullanıcısı',
        email,
        demo: true,
        sample: false,
        specialty: matchedStaff?.specialty || specialty || 'Obezite & Metabolik Beslenme',
        licenseNo: licenseNo || 'TR-DYT-10482',
        role: 'dietitian',
        staffRole: matchedStaff?.role ?? 'owner',
      });
      return;
    }
    const user = await this.identity.signIn(email, password);
    const claims = await this.identity.claims();
    if (claims.role === 'member') {
      await this.identity.logout();
      throw new PortalAccessError('Bu hesap danışan hesabı. Danışan girişini kullanın.');
    }
    if (!user.emailVerified) {
      // Stay signed in to Firebase so the verification e-mail can be resent.
      this.setPending({
        name: user.displayName || email.split('@')[0],
        email,
        practice: '',
        specialty,
        licenseNo,
        demo: false,
        sentAt: 0,
      });
      throw new EmailNotVerifiedError('E-posta adresiniz henüz doğrulanmadı.');
    }
    const createdAt = user.metadata?.creationTime
      ? new Date(user.metadata.creationTime).toISOString()
      : new Date().toISOString();
    this.persist({
      name: user.displayName || email.split('@')[0],
      email,
      demo: false,
      sample: false,
      specialty: matchedStaff?.specialty || specialty,
      licenseNo,
      role: 'dietitian',
      staffRole: matchedStaff?.role ?? 'owner',
      createdAt,
    });
  }

  /**
   * Member (client) login. With Firebase the `clientId` comes from the token claims MainAPI
   * sets when the dietitian invites the client; in demo mode it is matched by e-mail.
   */
  async signInMember(email: string, password: string): Promise<void> {
    const { diet, portal, findLocalMember } = await this.stores();
    let clientId: string | undefined;
    let name = '';
    let demo = true;
    let workspace: string = SAMPLE_WORKSPACE;
    const localMatch = findLocalMember(email, password);
    if (localMatch?.passwordInvalid) {
      throw new PortalAccessError(
        'Danışan portalı parolası hatalı. Diyetisyeninizin ilettiği giriş kodunu (Örn. ODV-XXXX) kontrol edin.',
      );
    }
    if (localMatch && (!this.identity.configured || localMatch.workspace !== SAMPLE_WORKSPACE)) {
      ({ clientId, workspace } = localMatch);
    } else if (this.identity.configured) {
      try {
        const user = await this.identity.signIn(email, password);
        const claims = await this.identity.claims();
        if (claims.role !== 'member' || !claims.clientId) {
          await this.identity.logout();
          throw new PortalAccessError('Bu hesabın danışan portalı erişimi yok.');
        }
        clientId = claims.clientId;
        name = user.displayName ?? '';
        demo = false;
      } catch (err) {
        if (err instanceof PortalAccessError) throw err;
        if (localMatch) {
          ({ clientId, workspace } = localMatch);
        } else {
          throw err;
        }
      }
    } else {
      if (!localMatch) {
        throw new PortalAccessError(
          'Bu e-posta için portal erişimi bulunamadı. Diyetisyeninizden davet isteyin.',
        );
      }
      ({ clientId, workspace } = localMatch);
    }
    if (!demo) {
      // Real client account: the records come from MainAPI, scoped to the token's client.
      this.persist({ name: name || email.split('@')[0], email, demo: false, sample: false, role: 'member', clientId });
      const sync = await this.portalSync();
      if (!(await sync.ensureLoaded())) {
        this.logout();
        throw new PortalAccessError(
          'Danışan portalı erişiminiz kapalı ya da sunucuya ulaşılamadı. Diyetisyeninizle iletişime geçin.',
        );
      }
      const client = diet.clients()[0];
      if (!name && client) this.persist({ ...this.session()!, name: `${client.firstName} ${client.lastName}` });
      return;
    }
    const sample = workspace === SAMPLE_WORKSPACE && demo;
    diet.useWorkspace(workspace);
    portal.useWorkspace(workspace);
    portal.markActivated(clientId);
    this.persist({
      name: name || diet.clientName(clientId),
      email,
      demo,
      sample,
      role: 'member',
      clientId,
      ...(sample || !demo ? {} : { workspace }),
    });
  }

  /**
   * Creates the account but does not sign it in: the e-mail address must be verified first.
   * With Firebase the verification link is sent by Firebase Auth; in demo mode there is no
   * mail server, so a 6-digit code is generated locally and shown on the verification screen.
   */
  async register(
    name: string,
    email: string,
    password: string,
    practice = '',
    specialty?: string,
    licenseNo?: string,
    workspaceMode?: string,
  ): Promise<void> {
    if (!this.identity.configured) {
      this.setPending({
        name,
        email,
        practice,
        specialty,
        licenseNo,
        workspaceMode,
        demo: true,
        code: newCode(),
        expiresAt: Date.now() + CODE_TTL_MS,
        sentAt: Date.now(),
      });
      return;
    }
    const user = await this.identity.register(name, email, password, practice);
    this.setPending({
      name: user.displayName || name,
      email,
      practice,
      specialty,
      licenseNo,
      workspaceMode,
      demo: false,
      sentAt: Date.now(),
    });
  }

  /** Seconds left before another verification e-mail may be requested. */
  resendWaitSeconds(now = Date.now()): number {
    const pending = this.pendingVerification();
    if (!pending) return 0;
    return Math.max(0, Math.ceil((pending.sentAt + RESEND_COOLDOWN_MS - now) / 1000));
  }

  async resendVerification(): Promise<void> {
    const pending = this.pendingVerification();
    if (!pending) throw new VerificationError('Doğrulama bekleyen bir kayıt yok.');
    if (this.resendWaitSeconds() > 0) {
      throw new VerificationError('Yeni e-posta için biraz bekleyin.');
    }
    if (pending.demo) {
      this.setPending({
        ...pending,
        code: newCode(),
        expiresAt: Date.now() + CODE_TTL_MS,
        sentAt: Date.now(),
      });
      return;
    }
    await this.identity.sendVerification();
    this.setPending({ ...pending, sentAt: Date.now() });
  }

  /** Demo mode: confirms the 6-digit code and activates the account. */
  verifyCode(code: string): void {
    const pending = this.pendingVerification();
    if (!pending?.demo || !pending.code) {
      throw new VerificationError('Doğrulama bekleyen bir kayıt yok.');
    }
    if ((pending.failedAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
      throw new VerificationError('Çok fazla hatalı deneme yapıldı. Lütfen yeni kod isteyin.');
    }
    if (!pending.expiresAt || Date.now() > pending.expiresAt) {
      throw new VerificationError('Kodun süresi doldu. Yeni kod isteyin.');
    }
    if (code.trim() !== pending.code) {
      const nextAttempts = (pending.failedAttempts ?? 0) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        this.setPending({ ...pending, code: undefined, expiresAt: 0, failedAttempts: nextAttempts });
        throw new VerificationError('Çok fazla hatalı deneme yapıldı. Kod güvenlik nedeniyle iptal edildi.');
      }
      this.setPending({ ...pending, failedAttempts: nextAttempts });
      throw new VerificationError('Kod hatalı. E-postanızdaki 6 haneli kodu girin.');
    }
    this.activate(pending);
  }

  /** Firebase: checks whether the link in the e-mail was opened, then activates the account. */
  async confirmVerified(): Promise<void> {
    const pending = this.pendingVerification();
    if (!pending || pending.demo) throw new VerificationError('Doğrulama bekleyen bir kayıt yok.');
    if (!(await this.identity.refreshVerified())) {
      throw new VerificationError(
        'E-posta henüz doğrulanmadı. Gelen kutunuzdaki bağlantıya tıklayıp tekrar deneyin.',
      );
    }
    this.activate(pending);
  }

  /**
   * Firebase: applies a verification link opened in this app. Returns `true` when the account
   * could be activated straight away, `false` when the user has to sign in (other device).
   */
  async applyVerificationLink(oobCode: string): Promise<boolean> {
    try {
      await this.identity.applyVerificationLink(oobCode);
    } catch {
      throw new VerificationError('Doğrulama bağlantısı geçersiz ya da süresi dolmuş.');
    }
    const pending = this.pendingVerification();
    if (pending && !pending.demo && (await this.identity.refreshVerified())) {
      this.activate(pending);
      return true;
    }
    return false;
  }

  /** Drops the unfinished registration (e.g. to use another address). */
  cancelVerification(): void {
    const pending = this.pendingVerification();
    if (pending && !pending.demo) void this.identity.logout();
    this.setPending(null);
  }

  continueDemo(profile?: {
    name: string;
    email: string;
    practice: string;
    specialty?: string;
    licenseNo?: string;
    workspaceMode?: string;
  }): void {
    this.persist({
      name: profile?.name ?? 'Dyt. Deniz Arslan',
      email: profile?.email ?? 'demo@odivon.com',
      demo: true,
      practice: profile?.practice ?? 'Odivon Demo Kliniği',
      specialty: profile?.specialty ?? 'Obezite & Metabolik Beslenme',
      licenseNo: profile?.licenseNo ?? 'TR-DYT-10482',
      workspaceMode: profile?.workspaceMode ?? 'Klinik + Online Hibrit',
      role: 'dietitian',
      sample: true,
    });
  }

  /** Demo member login as the selected client (defaults to the first client with portal access, Elif Kaya). */
  async continueMemberDemo(preferredClientId?: string): Promise<void> {
    const { diet, portal } = await this.stores();
    diet.useWorkspace(SAMPLE_WORKSPACE);
    portal.useWorkspace(SAMPLE_WORKSPACE);
    const clientId = preferredClientId ?? portal.demoMemberId();
    const client = diet.clients().find((c) => c.id === clientId);
    if (!client) return;
    portal.markActivated(clientId);
    this.persist({
      name: `${client.firstName} ${client.lastName}`,
      email: client.email,
      demo: true,
      sample: true,
      role: 'member',
      clientId,
    });
  }

  logout(): void {
    void this.identity.logout();
    localStorage.removeItem(this.storageKey);
    localStorage.removeItem(this.pendingKey);
    this.pendingVerification.set(null);
    this.session.set(null);
  }

  /** Updates the signed-in dietitian's clinic/profile metadata and persists it to the session. */
  updateProfile(
    patch: Partial<
      Pick<AppSession, 'name' | 'practice' | 'specialty' | 'licenseNo' | 'workspaceMode' | 'staffRole'>
    >,
  ): void {
    const current = this.session();
    if (!current) return;
    this.persist({
      ...current,
      ...patch,
    });
  }

  /** Switches the active RBAC staff role for the current dietitian session. */
  setStaffRole(staffRole: ClinicStaffRole): void {
    this.updateProfile({ staffRole });
  }

  /** Creates a new clinic staff user and assigns their RBAC role. */
  addStaffMember(input: {
    name: string;
    email: string;
    role: ClinicStaffRole;
    specialty?: string;
    tempPassword?: string;
  }): ClinicStaffMember {
    const member: ClinicStaffMember = {
      id: `staff-${Date.now().toString(36)}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      role: input.role,
      specialty: input.specialty?.trim() || 'Klinik Beslenme Ekibi',
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
      tempPassword: input.tempPassword?.trim() || undefined,
    };
    const next = [...this.staffMembers(), member];
    this.persistStaff(next);
    return member;
  }

  updateStaffMemberRole(id: string, role: ClinicStaffRole): void {
    const next = this.staffMembers().map((m) => (m.id === id ? { ...m, role } : m));
    this.persistStaff(next);
    const current = this.session();
    const target = next.find((m) => m.id === id);
    if (current && target && current.email.toLowerCase() === target.email.toLowerCase()) {
      this.setStaffRole(role);
    }
  }

  toggleStaffMemberActive(id: string): void {
    const next = this.staffMembers().map((m) => (m.id === id ? { ...m, active: !m.active } : m));
    this.persistStaff(next);
  }

  removeStaffMember(id: string): void {
    if (this.staffMembers().length <= 1) return;
    const next = this.staffMembers().filter((m) => m.id !== id);
    this.persistStaff(next);
  }

  private staffStorageKeyFor(session: AppSession | null): string {
    if (!session || isSampleSession(session)) return this.staffStorageKey;
    return `${this.staffStorageKey}:${session.email.trim().toLowerCase()}`;
  }

  private persistStaff(list: ClinicStaffMember[]): void {
    try {
      // Security: never persist plaintext temporary passwords to localStorage.
      const sanitized = list.map(({ tempPassword: _redacted, ...rest }) => rest);
      localStorage.setItem(this.staffStorageKeyFor(this.session()), JSON.stringify(sanitized));
    } catch {
      // keep in memory
    }
    this.staffMembers.set(list);
  }

  private restoreStaff(): ClinicStaffMember[] {
    const currentSession = this.session();
    const key = this.staffStorageKeyFor(currentSession);
    try {
      const parsed = JSON.parse(
        localStorage.getItem(key) ?? 'null',
      ) as ClinicStaffMember[] | null;
      if (parsed && parsed.length) {
        if (currentSession && !isSampleSession(currentSession)) {
          return parsed.filter((m) => m.email !== 'demo@odivon.com');
        }
        return parsed;
      }
    } catch {}
    if (currentSession && !isSampleSession(currentSession)) {
      return [
        {
          id: 'staff-owner',
          name: currentSession.name,
          email: currentSession.email,
          role: 'owner',
          specialty: currentSession.specialty ?? 'Klinik Yöneticisi',
          active: true,
          createdAt: (currentSession.createdAt ?? new Date().toISOString()).slice(0, 10),
        },
      ];
    }
    return [...DEFAULT_STAFF_SEED];
  }

  private async portalSync() {
    const { PortalSync } = await import('../data/portal-sync');
    return this.injector.get(PortalSync);
  }

  /** Loaded on demand so the data stores and demo seed stay out of the login bundle. */
  private async stores() {
    const [{ DietStore }, { PortalStore }, { findLocalMember }] = await Promise.all([
      import('../data/diet-store'),
      import('../data/portal-store'),
      import('../data/local-member'),
    ]);
    return {
      diet: this.injector.get(DietStore),
      portal: this.injector.get(PortalStore),
      findLocalMember,
    };
  }

  private activate(pending: PendingVerification): void {
    this.setPending(null);
    this.persist({
      name: pending.name,
      email: pending.email,
      demo: pending.demo,
      practice: pending.practice,
      specialty: pending.specialty,
      licenseNo: pending.licenseNo,
      workspaceMode: pending.workspaceMode,
      role: 'dietitian',
      sample: false,
    });
  }

  private setPending(pending: PendingVerification | null): void {
    if (pending) localStorage.setItem(this.pendingKey, JSON.stringify(pending));
    else localStorage.removeItem(this.pendingKey);
    this.pendingVerification.set(pending);
  }

  private restorePending(): PendingVerification | null {
    try {
      return JSON.parse(
        localStorage.getItem(this.pendingKey) ?? 'null',
      ) as PendingVerification | null;
    } catch {
      return null;
    }
  }

  private persist(session: AppSession): void {
    localStorage.setItem(this.storageKey, JSON.stringify(session));
    this.session.set(session);
  }

  private restore(): AppSession | null {
    try {
      const session = JSON.parse(
        localStorage.getItem(this.storageKey) ?? 'null',
      ) as AppSession | null;
      if (!session || typeof session.email !== 'string' || typeof session.name !== 'string') {
        return null;
      }
      if (session.role && session.role !== 'dietitian' && session.role !== 'member') {
        return null;
      }
      const validStaffRoles: readonly ClinicStaffRole[] = [
        'owner',
        'dietitian',
        'assistant',
        'reception',
      ];
      if (session.staffRole && !validStaffRoles.includes(session.staffRole)) {
        return null;
      }
      // A member session without a client cannot be scoped safely; drop it.
      if (session.role === 'member' && !session.clientId) return null;
      return {
        ...session,
        name: session.name.replace(/[<>]/g, '').slice(0, 80),
        email: session.email.replace(/[<>]/g, '').slice(0, 120),
        ...(session.practice
          ? { practice: session.practice.replace(/[<>]/g, '').slice(0, 100) }
          : {}),
      };
    } catch {
      return null;
    }
  }
}
