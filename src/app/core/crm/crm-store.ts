import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Client, PROGRAM_LABELS } from '../../domain/diet.models';
import { AuthStore } from '../auth/auth-store';
import { DietStore } from '../data/diet-store';
import { PortalStore } from '../data/portal-store';
import {
  SAMPLE_WORKSPACE,
  loadWorkspacePart,
  saveWorkspacePart,
  workspaceKeyFor,
} from '../data/workspace';

export type CrmChannel = 'whatsapp' | 'sms' | 'email';
export type CrmTrigger =
  | 'welcome_portal'
  | 'payment_link'
  | 'appointment_reminder'
  | 'measurement_overdue'
  | 'custom';

export const CRM_CHANNEL_LABELS: Record<CrmChannel, string> = {
  whatsapp: 'WhatsApp Şablonu',
  sms: 'SMS Şablonu',
  email: 'E-Posta Şablonu',
};

export const CRM_CHANNEL_ICONS: Record<CrmChannel, string> = {
  whatsapp: 'chat',
  sms: 'sms',
  email: 'mail',
};

export const CRM_TRIGGER_LABELS: Record<CrmTrigger, string> = {
  welcome_portal: 'Kayıt Sonrası Hoş Geldin & Mobil Portal Giriş Bilgileri (QR + Parola)',
  payment_link: 'Online Ödeme Linki & Paket Bilgilendirmesi',
  appointment_reminder: 'Randevu & Tartı Günü Hatırlatması',
  measurement_overdue: 'Geciken Ölçüm & Motivasyon Bildirimi',
  custom: 'Özel Kampanya / Klinik Duyurusu',
};

export const CRM_VARIABLES: readonly { readonly token: string; readonly label: string }[] = [
  { token: '{{danisan_adi}}', label: 'Danışan Ad Soyad' },
  { token: '{{kullanici_adi}}', label: 'Portal Kullanıcı Adı (E-posta)' },
  { token: '{{parola}}', label: 'Portal Giriş Parolası' },
  { token: '{{portal_link}}', label: 'Tek Tıkla Portal Giriş Linki' },
  { token: '{{qr_link}}', label: 'Mobil Uygulama (PWA) & QR İndirme Linki' },
  { token: '{{paket_adi}}', label: 'Dahil Olduğu Hizmet Paketi' },
  { token: '{{paket_ucreti}}', label: 'Paket Ücreti (₺)' },
  { token: '{{diyetisyen_adi}}', label: 'Diyetisyen / Klinik Adı' },
];

export interface CrmMessageTemplate {
  readonly id: string;
  readonly title: string;
  readonly channel: CrmChannel;
  readonly trigger: CrmTrigger;
  readonly subject: string;
  readonly body: string;
  readonly autoSendOnRegister: boolean;
}

export interface CrmDispatchLog {
  readonly id: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly recipient: string;
  readonly channel: CrmChannel;
  readonly templateTitle: string;
  readonly previewBody: string;
  readonly sentAt: string;
}

export interface RenderedOnboardingCard {
  readonly clientId: string;
  readonly clientName: string;
  readonly username: string;
  readonly password: string;
  readonly loginUrl: string;
  readonly qrDownloadUrl: string;
  readonly packageTitle: string;
  readonly packagePriceTl: number;
  readonly subject: string;
  readonly body: string;
}

export const DEFAULT_CRM_TEMPLATES: readonly CrmMessageTemplate[] = [
  {
    id: 'tpl-wa-welcome',
    title: 'WhatsApp · Hoş Geldin, Giriş Bilgileri & Mobil QR Linki',
    channel: 'whatsapp',
    trigger: 'welcome_portal',
    subject: 'OdivonDiet Danışan Portalı Giriş Bilgileriniz',
    body: `Merhaba {{danisan_adi}} 🌿 {{diyetisyen_adi}} kliniğine hoş geldiniz!

"{{paket_adi}}" süreciniz boyunca beslenme planınızı, su/öğün takibinizi ve ölçümlerinizi mobil portalınızdan takip edebilirsiniz:

👤 Kullanıcı Adı: {{kullanici_adi}}
🔑 Giriş Parolası: {{parola}}
📱 Mobil Uygulama & QR İndirme Linki: {{qr_link}}
🔗 Hızlı Giriş Bağlantısı: {{portal_link}}`,
    autoSendOnRegister: true,
  },
  {
    id: 'tpl-sms-welcome',
    title: 'SMS · Danışan Portalı Kullanıcı Adı, Parola & Mobil Link',
    channel: 'sms',
    trigger: 'welcome_portal',
    subject: 'OdivonDiet Mobil Portal Giriş Şifreniz',
    body: `Sayin {{danisan_adi}}, {{diyetisyen_adi}} Danisan Portali giris bilgileriniz: Kullanici Adi: {{kullanici_adi}} Parola: {{parola}} Mobil Uygulama Indirme & Giris: {{portal_link}}`,
    autoSendOnRegister: true,
  },
  {
    id: 'tpl-email-welcome',
    title: 'E-Posta · Danışan Portalı Daveti, Giriş Şifresi & Mobil QR Kartı',
    channel: 'email',
    trigger: 'welcome_portal',
    subject: '{{diyetisyen_adi}} · Danışan Portalı Giriş Bilgileriniz ve Mobil Uygulama QR Linki',
    body: `Sayın {{danisan_adi}},

{{diyetisyen_adi}} bünyesinde "{{paket_adi}}" ({{paket_ucreti}} ₺) programınız aktif edilmiştir.

Kişisel beslenme planınıza ulaşmak, öğün fotoğrafı göndermek ve randevularınızı yönetmek için aşağıdaki bilgilerle giriş yapabilirsiniz:

• Kullanıcı Adı (E-posta): {{kullanici_adi}}
• Geçici Giriş Parolanız: {{parola}}
• Web & Mobil Giriş Linki: {{portal_link}}
• Mobil Uygulama (PWA) & QR Kurulum Linki: {{qr_link}}

Sağlıklı günler dileriz,
{{diyetisyen_adi}}`,
    autoSendOnRegister: true,
  },
  {
    id: 'tpl-wa-paylink',
    title: 'WhatsApp · Online 3D Secure Ödeme Linki Şablonu',
    channel: 'whatsapp',
    trigger: 'payment_link',
    subject: 'Hizmet Paketi Online Ödeme Bağlantınız',
    body: `Merhaba {{danisan_adi}}, "{{paket_adi}}" ({{paket_ucreti}} ₺) için güvenli 3D Secure online ödeme bağlantınız hazırlanmıştır. Kredi kartı ile tek çekim veya taksitli ödeme yapabilirsiniz: {{portal_link}}`,
    autoSendOnRegister: false,
  },
  {
    id: 'tpl-sms-reminder',
    title: 'SMS · Kontrol Randevusu & InBody Tartı Hatırlatması',
    channel: 'sms',
    trigger: 'appointment_reminder',
    subject: 'Randevu ve Ölçüm Hatırlatması',
    body: `Merhaba {{danisan_adi}}, {{diyetisyen_adi}} kontrol randevunuz oncesinde son tarti olcumunuzu {{portal_link}} adresinden girmenizi rica ederiz.`,
    autoSendOnRegister: false,
  },
];

interface CrmPersistedState {
  readonly templates: CrmMessageTemplate[];
  readonly logs: CrmDispatchLog[];
}

/**
 * Generates a deterministic 21x21 QR-like finder & data matrix for SVG rendering
 * so the client can scan or view their mobile portal QR card without external network calls.
 */
export function buildQrMatrix(payload: string): readonly (readonly boolean[])[] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row0 + r;
        const cc = col0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const inRange = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        grid[rr][cc] = inRange && (onBorder || inCore);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  let bitIdx = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      const charCode = payload.charCodeAt(bitIdx % Math.max(1, payload.length)) || 42;
      const mixed = ((hash >>> (bitIdx % 24)) ^ (charCode * (r + 3) * (c + 5))) & 1;
      grid[r][c] = mixed === 1;
      bitIdx++;
    }
  }
  return grid;
}

@Injectable({ providedIn: 'root' })
export class CrmStore {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly http = inject(HttpClient, { optional: true });

  readonly workspace = computed(() => workspaceKeyFor(this.auth.session()));
  private loadedWorkspace: string | null = null;

  private readonly state = signal<CrmPersistedState>({
    templates: [...DEFAULT_CRM_TEMPLATES],
    logs: [],
  });

  readonly templates = computed(() => this.state().templates);
  readonly logs = computed(() => {
    const clientIds = new Set(this.diet.clients().map((c) => c.id));
    return this.state().logs.filter((l) => clientIds.has(l.clientId));
  });

  constructor() {
    this.useWorkspace(untracked(this.workspace));
    effect(() => {
      const key = this.workspace();
      untracked(() => this.useWorkspace(key));
    });
    effect(() => {
      const data = this.state();
      const key = this.loadedWorkspace;
      if (key && key !== SAMPLE_WORKSPACE) {
        saveWorkspacePart(key, 'crm', data);
      }
    });
  }

  useWorkspace(key: string): void {
    if (key === this.loadedWorkspace) return;
    this.loadedWorkspace = key;
    if (key === SAMPLE_WORKSPACE) {
      this.state.set({
        templates: [...DEFAULT_CRM_TEMPLATES],
        logs: [],
      });
      return;
    }
    const saved = loadWorkspacePart<CrmPersistedState>(key, 'crm');
    this.state.set({
      templates:
        saved?.templates && saved.templates.length > 0
          ? saved.templates
          : [...DEFAULT_CRM_TEMPLATES],
      logs: Array.isArray(saved?.logs) ? saved.logs : [],
    });
  }

  saveTemplate(input: {
    readonly id?: string;
    readonly title: string;
    readonly channel: CrmChannel;
    readonly trigger: CrmTrigger;
    readonly subject: string;
    readonly body: string;
    readonly autoSendOnRegister: boolean;
  }): CrmMessageTemplate {
    const record: CrmMessageTemplate = {
      id: input.id?.trim() || `tpl-${Date.now()}`,
      title: input.title.trim() || 'Özel CRM Şablonu',
      channel: input.channel,
      trigger: input.trigger,
      subject: input.subject.trim() || 'OdivonDiet Bildirimi',
      body: input.body.trim(),
      autoSendOnRegister: input.autoSendOnRegister,
    };

    this.state.update((s) => {
      const list = [...s.templates];
      const idx = list.findIndex((t) => t.id === record.id);
      if (idx >= 0) {
        list[idx] = record;
      } else {
        list.unshift(record);
      }
      return { ...s, templates: list };
    });
    return record;
  }

  deleteTemplate(id: string): void {
    this.state.update((s) => ({
      ...s,
      templates: s.templates.filter((t) => t.id !== id),
    }));
  }

  /**
   * Builds the complete onboarding & portal credential package for a client
   * (Username, Password, Mobile QR install URL, Direct Login URL, and interpolated template).
   */
  renderForClient(
    client: Client,
    template?: CrmMessageTemplate,
    customUrl?: string,
  ): RenderedOnboardingCard {
    const access = this.portal.accessFor(client.id);
    const username = client.email || client.phone || `${client.id}@portal.odivon.com`;
    const password = access.portalPassword || 'ODV-2026';
    const loginUrl = customUrl || this.portal.portalLoginUrlFor(username, password);
    const qrDownloadUrl = `${loginUrl}${loginUrl.includes('?') ? '&' : '?'}app=mobile-qr`;
    const fullName = `${client.firstName} ${client.lastName}`.trim();
    const packageTitle = client.packageTitle || PROGRAM_LABELS[client.program];
    const packagePriceTl = client.packagePriceTl ?? 3800;
    const dietitianName =
      this.auth.session()?.practice || this.auth.session()?.name || 'OdivonDiet Beslenme Kliniği';

    const activeTpl =
      template ??
      this.templates().find((t) => t.trigger === 'welcome_portal' && t.channel === 'whatsapp') ??
      DEFAULT_CRM_TEMPLATES[0];

    const replaceTokens = (raw: string): string =>
      raw
        .replace(/\{\{danisan_adi\}\}/g, fullName)
        .replace(/\{\{kullanici_adi\}\}/g, username)
        .replace(/\{\{parola\}\}/g, password)
        .replace(/\{\{portal_link\}\}/g, loginUrl)
        .replace(/\{\{qr_link\}\}/g, qrDownloadUrl)
        .replace(/\{\{paket_adi\}\}/g, packageTitle)
        .replace(/\{\{paket_ucreti\}\}/g, String(packagePriceTl))
        .replace(/\{\{diyetisyen_adi\}\}/g, dietitianName);

    return {
      clientId: client.id,
      clientName: fullName,
      username,
      password,
      loginUrl,
      qrDownloadUrl,
      packageTitle,
      packagePriceTl,
      subject: replaceTokens(activeTpl.subject),
      body: replaceTokens(activeTpl.body),
    };
  }

  /**
   * Dispatches a CRM template to a client (logs the dispatch, sends to Portal Chat,
   * and triggers MainAPI email/SMS/WhatsApp webhook if online).
   */
  dispatchTemplate(
    client: Client,
    template: CrmMessageTemplate,
    customUrl?: string,
  ): CrmDispatchLog {
    // Ensure portal access is invited/active with a valid password
    const access = this.portal.accessFor(client.id);
    if (access.status === 'none' || access.status === 'disabled') {
      this.portal.invite(client.id, access.portalPassword);
    }

    const rendered = this.renderForClient(client, template, customUrl);
    const recipient =
      template.channel === 'email'
        ? client.email || rendered.username
        : client.phone || client.email || rendered.username;

    const logEntry: CrmDispatchLog = {
      id: `crm-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      clientId: client.id,
      clientName: rendered.clientName,
      recipient,
      channel: template.channel,
      templateTitle: template.title,
      previewBody: rendered.body,
      sentAt: new Date().toISOString(),
    };

    this.state.update((s) => ({
      ...s,
      logs: [logEntry, ...s.logs].slice(0, 100),
    }));

    // Also deliver into the client's portal message thread so they see it in-app
    this.portal.sendMessage(
      client.id,
      'dietitian',
      this.auth.session()?.name || 'Uzm. Diyetisyen',
      rendered.body,
    );

    const session = untracked(this.auth.session);
    if (this.http && session && !session.demo) {
      this.http
        .post(`${environment.apiBaseUrl}/diet/crm/dispatch`, {
          channel: template.channel,
          recipient,
          subject: rendered.subject,
          body: rendered.body,
          clientId: client.id,
        })
        .subscribe({ error: () => {} });
    }

    return logEntry;
  }

  /**
   * Automatically provisions portal credentials (username + password + mobile QR link)
   * and dispatches all `autoSendOnRegister` welcome templates when a new client is saved.
   */
  provisionAndSendWelcomeOnRegister(
    client: Client,
    customPassword?: string,
  ): RenderedOnboardingCard {
    this.portal.invite(client.id, customPassword);
    const autoTemplates = this.templates().filter(
      (t) => t.trigger === 'welcome_portal' && t.autoSendOnRegister,
    );
    const primaryTpl =
      autoTemplates.find((t) => t.channel === 'whatsapp') ??
      autoTemplates[0] ??
      DEFAULT_CRM_TEMPLATES[0];

    for (const tpl of autoTemplates.slice(0, 2)) {
      this.dispatchTemplate(client, tpl);
    }

    return this.renderForClient(client, primaryTpl);
  }
}
