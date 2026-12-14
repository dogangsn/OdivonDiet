import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import {
  CRM_CHANNEL_ICONS,
  CRM_CHANNEL_LABELS,
  CRM_TRIGGER_LABELS,
  CRM_VARIABLES,
  CrmChannel,
  CrmMessageTemplate,
  CrmStore,
  CrmTrigger,
  buildQrMatrix,
} from '../../core/crm/crm-store';
import { DietStore } from '../../core/data/diet-store';
import { PortalStore } from '../../core/data/portal-store';
import { Notify } from '../../core/notify/notify';
import { Avatar } from '../../shared/ui/avatar';
import { PageHeader } from '../../shared/ui/page-header';
import { QuickActions } from '../forms/quick-actions';

export type CrmTab = 'credentials' | 'templates' | 'logs';

@Component({
  selector: 'app-crm-page',
  imports: [PageHeader, Avatar, DatePipe],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Danışan İletişimi, Otomasyon & Mobil Erişim"
        title="CRM, Şablonlar & Mobil Portal Giriş Yönetimi"
        description="E-posta, SMS ve WhatsApp şablonları tanımlayın; danışan kayıt olduğunda mobil uygulama QR kodunu, kullanıcı adı ve giriş parolasını tek tıkla iletin."
      >
        <div actions class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="odv-btn-soft"
            (click)="activeTab.set('templates')"
          >
            <span class="material-symbols-rounded !text-lg">edit_note</span>
            Şablon Tanımla (Mail / SMS / WhatsApp)
          </button>
          <button
            type="button"
            class="odv-btn-primary"
            (click)="activeTab.set('credentials')"
          >
            <span class="material-symbols-rounded !text-lg">qr_code_2</span>
            Danışan Giriş & QR Kartı Gönder
          </button>
        </div>
      </app-page-header>

      <!-- Sekme Navigasyonu -->
      <div class="odv-card flex flex-wrap items-center justify-between gap-3 p-2.5">
        <div class="odv-segment" role="group" aria-label="CRM modülleri">
          <button
            type="button"
            class="odv-segment-item"
            data-testid="crm-tab-credentials"
            [attr.aria-pressed]="activeTab() === 'credentials'"
            (click)="activeTab.set('credentials')"
          >
            <span class="material-symbols-rounded !text-[18px]">qr_code_2</span>
            <span>Portal Giriş Bilgisi & Mobil QR Kartı</span>
          </button>
          <button
            type="button"
            class="odv-segment-item"
            data-testid="crm-tab-templates"
            [attr.aria-pressed]="activeTab() === 'templates'"
            (click)="activeTab.set('templates')"
          >
            <span class="material-symbols-rounded !text-[18px]">mark_email_Read</span>
            <span>Mail / SMS / WhatsApp Şablonları</span>
            <span class="tabular text-xs text-slate-400">({{ crm.templates().length }})</span>
          </button>
          <button
            type="button"
            class="odv-segment-item"
            data-testid="crm-tab-logs"
            [attr.aria-pressed]="activeTab() === 'logs'"
            (click)="activeTab.set('logs')"
          >
            <span class="material-symbols-rounded !text-[18px]">history</span>
            <span>Gönderim Geçmişi</span>
            <span class="tabular text-xs text-slate-400">({{ crm.logs().length }})</span>
          </button>
        </div>
      </div>

      <!-- TAB 1: DANIŞAN PORTAL GİRİŞ BİLGİSİ, PAROLA & MOBİL QR KARTI -->
      @if (activeTab() === 'credentials') {
        @if (selectedClient(); as c) {
          @if (onboardingCard(); as card) {
            <div class="grid gap-6 xl:grid-cols-12" data-testid="crm-credentials-studio">
              <!-- Sol: Danışan Seçimi, Kullanıcı Adı, Parola & Mobil QR Kod Kartı -->
              <section class="odv-card space-y-5 p-6 xl:col-span-5">
                <div class="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <span class="odv-eyebrow">Danışan Mobil & Web Erişimi</span>
                    <h2 class="text-base font-extrabold text-slate-900 dark:text-white">
                      Kullanıcı Adı, Parola & Mobil QR İndirme Kartı
                    </h2>
                  </div>
                  <span class="odv-badge odv-tone-positive">PWA & Mobil Hazır</span>
                </div>

                <label class="block">
                  <span class="odv-label">Danışan Seçin</span>
                  <select
                    class="odv-input"
                    data-testid="crm-client-select"
                    [value]="effectiveClientId()"
                    (change)="selectedClientId.set($any($event.target).value)"
                  >
                    @for (v of store.clientViews(); track v.client.id) {
                      <option [value]="v.client.id">
                        {{ v.fullName }} ({{ v.client.email || v.client.phone }})
                      </option>
                    }
                  </select>
                </label>

                <!-- Giriş Bilgileri & Parola Yönetimi Kutusu -->
                <div class="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/50 p-4 dark:border-violet-900/60 dark:bg-violet-950/30">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                      Sistem Giriş Kimlik Bilgileri (/portal/login)
                    </span>
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-7 !px-2.5 text-[11px] font-bold"
                      data-testid="regenerate-portal-password-btn"
                      (click)="regenerateClientPassword(c.id)"
                    >
                      <span class="material-symbols-rounded !text-sm">autorenew</span>
                      Yeni Parola Üret
                    </button>
                  </div>

                  <div class="grid gap-2.5 sm:grid-cols-2">
                    <div class="rounded-xl bg-white p-3 dark:bg-slate-900">
                      <span class="block text-[10px] font-bold uppercase text-slate-400">
                        Kullanıcı Adı (E-posta)
                      </span>
                      <strong class="mt-0.5 block truncate text-xs font-extrabold text-slate-900 dark:text-white">
                        {{ card.username }}
                      </strong>
                    </div>

                    <div class="rounded-xl bg-white p-3 dark:bg-slate-900">
                      <span class="block text-[10px] font-bold uppercase text-slate-400">
                        Portal Giriş Parolası
                      </span>
                      <strong
                        class="tabular mt-0.5 block font-mono text-sm font-black tracking-wider text-violet-700 dark:text-violet-300"
                        data-testid="client-portal-password-display"
                      >
                        {{ card.password }}
                      </strong>
                    </div>
                  </div>

                  <!-- Özel Parola Belirleme -->
                  <div class="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      class="odv-input !py-1.5 text-xs font-mono"
                      placeholder="Veya danışana özel parola belirleyin (Örn. Elif2026!)"
                      [value]="customPasswordDraft()"
                      (input)="customPasswordDraft.set($any($event.target).value)"
                    />
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-8 shrink-0 !px-3 text-xs font-bold"
                      (click)="applyCustomPassword(c.id)"
                    >
                      Parolayı Kaydet
                    </button>
                  </div>
                </div>

                <!-- Mobil QR Kod & İndirme Linki Kartı -->
                <div class="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900">
                  <span class="odv-eyebrow">Mobil Uygulama (PWA) & Hızlı Giriş QR Kodu</span>
                  <p class="mt-1 text-xs text-slate-500">
                    Danışan telefon kamerasıyla okuttuğunda mobil uygulama açılır ve kullanıcı adı/parolası otomatik dolar.
                  </p>

                  <!-- SVG QR Matrix -->
                  <div
                    class="my-4 rounded-2xl border-2 border-slate-900 bg-white p-3 shadow-sm"
                    data-testid="client-mobile-qr-svg"
                  >
                    <svg
                      viewBox="0 0 21 21"
                      class="size-36"
                      shape-rendering="crispEdges"
                      role="img"
                      [attr.aria-label]="card.clientName + ' mobil portal giriş QR kodu'"
                    >
                      @for (row of qrMatrix(); track $index; let r = $index) {
                        @for (cell of row; track $index; let col = $index) {
                          @if (cell) {
                            <rect [attr.x]="col" [attr.y]="r" width="1" height="1" fill="#0f172a" />
                          }
                        }
                      }
                    </svg>
                  </div>

                  <code class="max-w-full truncate rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {{ card.qrDownloadUrl }}
                  </code>

                  <div class="mt-3 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      class="odv-btn-soft !min-h-8 !px-3 text-xs"
                      (click)="copyCredentialsAndLink()"
                    >
                      <span class="material-symbols-rounded !text-sm">content_copy</span>
                      Kullanıcı Adı, Parola & QR Linkini Kopyala
                    </button>
                  </div>
                </div>
              </section>

              <!-- Sağ: Şablon Seçimi, Canlı Mesaj Önizlemesi & Çok Kanallı Gönderim -->
              <section class="odv-card space-y-5 p-6 xl:col-span-7">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <span class="odv-eyebrow">Çok Kanallı CRM Gönderimi</span>
                    <h2 class="text-base font-extrabold text-slate-900 dark:text-white">
                      Şablon Seçin ve Danışana Gönderin (Mail / SMS / WhatsApp)
                    </h2>
                  </div>
                </div>

                <div>
                  <span class="odv-label mb-2 block">Kullanılacak İletişim Şablonu</span>
                  <div class="grid gap-2 sm:grid-cols-2">
                    @for (tpl of crm.templates(); track tpl.id) {
                      <button
                        type="button"
                        class="flex items-start gap-2.5 rounded-xl border p-3 text-start transition"
                        [class.border-violet-600]="selectedTemplate().id === tpl.id"
                        [class.bg-violet-50]="selectedTemplate().id === tpl.id"
                        [class.dark:bg-violet-950/30]="selectedTemplate().id === tpl.id"
                        [class.border-slate-200]="selectedTemplate().id !== tpl.id"
                        [class.dark:border-slate-800]="selectedTemplate().id !== tpl.id"
                        (click)="selectedTemplateId.set(tpl.id)"
                      >
                        <span class="material-symbols-rounded !text-lg text-violet-600">
                          {{ channelIcons[tpl.channel] }}
                        </span>
                        <div class="min-w-0 flex-1">
                          <strong class="block truncate text-xs font-extrabold text-slate-900 dark:text-white">
                            {{ tpl.title }}
                          </strong>
                          <span class="text-[11px] text-slate-500">
                            {{ channelLabels[tpl.channel] }}
                            @if (tpl.autoSendOnRegister) {
                              · <b class="text-emerald-600">Kayıtta Otomatik</b>
                            }
                          </span>
                        </div>
                      </button>
                    }
                  </div>
                </div>

                <!-- Canlı Doldurulmuş Mesaj Önizlemesi -->
                <div class="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-slate-500">
                      Konu: <strong class="text-slate-900 dark:text-white">{{ card.subject }}</strong>
                    </span>
                    <span class="odv-badge odv-tone-info">
                      {{ channelLabels[selectedTemplate().channel] }}
                    </span>
                  </div>
                  <pre
                    class="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-200"
                    data-testid="crm-rendered-preview"
                  >{{ card.body }}</pre>
                </div>

                <!-- Tek Tıkla Gönderim Aksiyonları -->
                <div class="grid gap-2.5 sm:grid-cols-3">
                  <a
                    [href]="whatsAppUrl()"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="odv-btn-primary justify-center text-xs !bg-emerald-600 hover:!bg-emerald-700"
                    data-testid="crm-send-whatsapp-btn"
                    (click)="dispatchCurrentTemplate('whatsapp')"
                  >
                    <span class="material-symbols-rounded !text-base">chat</span>
                    WhatsApp ile Gönder
                  </a>

                  <a
                    [href]="smsUrl()"
                    class="odv-btn-secondary justify-center text-xs"
                    data-testid="crm-send-sms-btn"
                    (click)="dispatchCurrentTemplate('sms')"
                  >
                    <span class="material-symbols-rounded !text-base">sms</span>
                    SMS Olarak Gönder
                  </a>

                  <a
                    [href]="mailtoUrl()"
                    class="odv-btn-soft justify-center text-xs"
                    data-testid="crm-send-email-btn"
                    (click)="dispatchCurrentTemplate('email')"
                  >
                    <span class="material-symbols-rounded !text-base">mail</span>
                    E-Posta Olarak Gönder
                  </a>
                </div>
              </section>
            </div>
          }
        } @else {
          <div class="odv-card p-8 text-center">
            <span class="material-symbols-rounded !text-4xl text-slate-400">person_add</span>
            <h2 class="mt-2 text-base font-extrabold text-slate-900 dark:text-white">
              Sistemde Henüz Kayıtlı Danışan Yok
            </h2>
            <p class="mt-1 text-xs text-slate-500">
              Yeni bir danışan kaydettiğinizde otomatik olarak portal kullanıcı adı, parolası ve mobil QR kodu üretilir.
            </p>
            <div class="mt-4 flex justify-center gap-2">
              <button type="button" class="odv-btn-primary text-xs" (click)="qa.open('client-new')">
                <span class="material-symbols-rounded !text-base">person_add</span>
                Yeni Danışan Ekle
              </button>
              <button type="button" class="odv-btn-soft text-xs" (click)="activeTab.set('templates')">
                Şablonları Düzenle
              </button>
            </div>
          </div>
        }
      }

      <!-- TAB 2: MAİL, SMS VE WHATSAPP ŞABLON TANIMLAMA STÜDYOSU -->
      @if (activeTab() === 'templates') {
        <div class="grid gap-6 xl:grid-cols-12" data-testid="crm-templates-studio">
          <!-- Sol: Şablon Oluştur / Düzenle Formu -->
          <section class="odv-card space-y-4 p-6 xl:col-span-6">
            <div class="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <span class="odv-eyebrow">İletişim Otomasyonu</span>
                <h2 class="text-base font-extrabold text-slate-900 dark:text-white">
                  {{ tplEditId() ? 'Şablonu Düzenle' : 'Yeni Mail / SMS / WhatsApp Şablonu Tanımla' }}
                </h2>
              </div>
              @if (tplEditId()) {
                <button type="button" class="odv-btn-ghost !min-h-8 text-xs" (click)="resetTemplateForm()">
                  Yeni Şablon
                </button>
              }
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block sm:col-span-2">
                <span class="odv-label">Şablon Adı *</span>
                <input
                  type="text"
                  class="odv-input"
                  data-testid="crm-tpl-title-input"
                  [value]="tplTitle()"
                  (input)="tplTitle.set($any($event.target).value)"
                  placeholder="Örn. WhatsApp Hoş Geldin & Mobil Giriş Şifresi"
                />
              </label>

              <label class="block">
                <span class="odv-label">İletişim Kanalı *</span>
                <select
                  class="odv-input"
                  data-testid="crm-tpl-channel-select"
                  [value]="tplChannel()"
                  (change)="tplChannel.set($any($event.target).value)"
                >
                  <option value="whatsapp">WhatsApp Şablonu</option>
                  <option value="sms">SMS Şablonu</option>
                  <option value="email">E-Posta (Mail) Şablonu</option>
                </select>
              </label>

              <label class="block">
                <span class="odv-label">Tetikleyici / Kullanım Amacı</span>
                <select
                  class="odv-input"
                  [value]="tplTrigger()"
                  (change)="tplTrigger.set($any($event.target).value)"
                >
                  @for (tr of triggerOptions; track tr[0]) {
                    <option [value]="tr[0]">{{ tr[1] }}</option>
                  }
                </select>
              </label>

              <label class="block sm:col-span-2">
                <span class="odv-label">E-Posta Konusu / Bildirim Başlığı</span>
                <input
                  type="text"
                  class="odv-input"
                  [value]="tplSubject()"
                  (input)="tplSubject.set($any($event.target).value)"
                  placeholder="Örn. Danışan Portalı Giriş Bilgileriniz ve Mobil QR Linki"
                />
              </label>
            </div>

            <!-- Tek Tıkla Değişken Ekleme Çipleri -->
            <div>
              <span class="odv-label mb-1.5 block">
                Dinamik Değişken Ekle (Tıklayarak şablona ekleyin)
              </span>
              <div class="flex flex-wrap gap-1.5">
                @for (v of variables; track v.token) {
                  <button
                    type="button"
                    class="rounded-lg border border-violet-200 bg-violet-50/70 px-2 py-1 text-[11px] font-bold text-violet-700 transition hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300"
                    (click)="insertVariable(v.token)"
                  >
                    {{ v.token }} · <span class="font-normal opacity-80">{{ v.label }}</span>
                  </button>
                }
              </div>
            </div>

            <label class="block">
              <span class="odv-label">Şablon Mesaj İçeriği *</span>
              <textarea
                class="odv-input min-h-36 text-xs leading-relaxed"
                data-testid="crm-tpl-body-input"
                [value]="tplBody()"
                (input)="tplBody.set($any($event.target).value)"
                placeholder="Yukarıdaki değişken etiketlerine tıklayarak danışan adı, kullanıcı adı, parola ve mobil QR linkini ekleyin…"
              ></textarea>
            </label>

            <label class="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
              <input
                type="checkbox"
                class="size-4 accent-violet-600"
                [checked]="tplAutoSend()"
                (change)="tplAutoSend.set($any($event.target).checked)"
              />
              <span>
                <strong class="block text-slate-900 dark:text-white">
                  Yeni danışan kayıt olduğunda otomatik hazırla ve gönder
                </strong>
                <span class="text-slate-500">
                  Danışan ekle modalında kayıt tamamlandığında bu şablon otomatik tetiklenir.
                </span>
              </span>
            </label>

            <button
              type="button"
              class="odv-btn-primary w-full justify-center"
              data-testid="save-crm-template-btn"
              (click)="saveCrmTemplate()"
            >
              <span class="material-symbols-rounded !text-lg">save</span>
              {{ tplEditId() ? 'Şablon Değişikliklerini Kaydet' : 'Yeni CRM Şablonunu Kaydet' }}
            </button>
          </section>

          <!-- Sağ: Kayıtlı Şablonlar Listesi -->
          <section class="odv-card p-6 xl:col-span-6">
            <div class="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                  Kayıtlı İletişim Şablonları ({{ crm.templates().length }})
                </h3>
                <p class="text-xs text-slate-500">WhatsApp, SMS ve E-Posta bildirim şablonlarınız</p>
              </div>
            </div>

            <ul class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (tpl of crm.templates(); track tpl.id) {
                <li class="py-4 first:pt-0 last:pb-0">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="odv-badge odv-tone-primary">
                          <span class="material-symbols-rounded !text-xs">{{ channelIcons[tpl.channel] }}</span>
                          {{ channelLabels[tpl.channel] }}
                        </span>
                        @if (tpl.autoSendOnRegister) {
                          <span class="odv-badge odv-tone-positive">Kayıtta Otomatik</span>
                        }
                      </div>
                      <strong class="mt-1.5 block text-sm font-extrabold text-slate-900 dark:text-white">
                        {{ tpl.title }}
                      </strong>
                      <p class="mt-1 line-clamp-2 text-xs text-slate-500">{{ tpl.body }}</p>
                    </div>
                    <div class="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        class="odv-btn-soft !min-h-8 !px-2.5 text-xs"
                        (click)="editCrmTemplate(tpl)"
                      >
                        <span class="material-symbols-rounded !text-sm">edit</span>Düzenle
                      </button>
                      <button
                        type="button"
                        class="odv-btn-ghost !min-h-8 !px-2 text-slate-400 hover:text-rose-600"
                        title="Şablonu sil"
                        (click)="removeCrmTemplate(tpl.id)"
                      >
                        <span class="material-symbols-rounded !text-base">delete</span>
                      </button>
                    </div>
                  </div>
                </li>
              }
            </ul>
          </section>
        </div>
      }

      <!-- TAB 3: CRM GÖNDERİM GEÇMİŞİ -->
      @if (activeTab() === 'logs') {
        <section class="odv-card p-6">
          <div class="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                Gönderilen Giriş Bilgileri, SMS, E-Posta ve WhatsApp Kayıtları
              </h3>
              <p class="text-xs text-slate-500">
                Danışanlara iletilen şablon mesajları ve portal erişim bildirimleri
              </p>
            </div>
          </div>

          <ul class="divide-y divide-slate-100 dark:divide-slate-800">
            @for (log of crm.logs(); track log.id) {
              <li class="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <app-avatar [name]="log.clientName" />
                    <strong class="text-sm font-bold text-slate-900 dark:text-white">
                      {{ log.clientName }}
                    </strong>
                    <span class="odv-badge odv-tone-info">
                      {{ channelLabels[log.channel] }}
                    </span>
                    <span class="text-xs text-slate-400">{{ log.recipient }}</span>
                  </div>
                  <p class="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {{ log.previewBody }}
                  </p>
                </div>
                <span class="shrink-0 text-xs text-slate-400">
                  {{ log.sentAt | date: 'd MMM y HH:mm' }}
                </span>
              </li>
            } @empty {
              <li class="py-8 text-center text-xs text-slate-500">
                Henüz gönderilmiş bir CRM mesaj kaydı bulunmuyor.
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
})
export class CrmPage implements OnInit {
  readonly store = inject(DietStore);
  readonly portal = inject(PortalStore);
  readonly crm = inject(CrmStore);
  readonly qa = inject(QuickActions);
  private readonly notify = inject(Notify);

  readonly client = input<string | undefined>('');

  readonly channelLabels = CRM_CHANNEL_LABELS;
  readonly channelIcons = CRM_CHANNEL_ICONS;
  readonly triggerOptions = Object.entries(CRM_TRIGGER_LABELS) as [CrmTrigger, string][];
  readonly variables = CRM_VARIABLES;

  readonly activeTab = signal<CrmTab>('credentials');
  readonly selectedClientId = signal<string>('');
  readonly selectedTemplateId = signal<string>('');
  readonly customPasswordDraft = signal<string>('');

  // Template Editor signals
  readonly tplEditId = signal<string | null>(null);
  readonly tplTitle = signal<string>('');
  readonly tplChannel = signal<CrmChannel>('whatsapp');
  readonly tplTrigger = signal<CrmTrigger>('welcome_portal');
  readonly tplSubject = signal<string>(
    '{{diyetisyen_adi}} · Danışan Portalı Giriş Bilgileriniz ve Mobil QR Linki',
  );
  readonly tplBody = signal<string>(
    'Merhaba {{danisan_adi}}, portal kullanıcı adınız: {{kullanici_adi}}, giriş parolanız: {{parola}}. Mobil uygulama ve QR giriş linkiniz: {{qr_link}}',
  );
  readonly tplAutoSend = signal<boolean>(true);

  readonly effectiveClientId = computed(() => {
    const chosen = this.selectedClientId();
    const list = this.store.clients();
    if (chosen && list.some((c) => c.id === chosen)) return chosen;
    return list[0]?.id ?? '';
  });

  readonly selectedClient = computed(() => {
    const id = this.effectiveClientId();
    return this.store.clients().find((c) => c.id === id) ?? null;
  });

  readonly selectedTemplate = computed(() => {
    const id = this.selectedTemplateId();
    const list = this.crm.templates();
    return list.find((t) => t.id === id) ?? list[0];
  });

  readonly onboardingCard = computed(() => {
    const c = this.selectedClient();
    if (!c) return null;
    return this.crm.renderForClient(c, this.selectedTemplate());
  });

  readonly qrMatrix = computed(() => {
    const card = this.onboardingCard();
    return buildQrMatrix(card?.qrDownloadUrl ?? 'https://diet.odivon.com/portal/login');
  });

  readonly whatsAppUrl = computed(() => {
    const c = this.selectedClient();
    const card = this.onboardingCard();
    if (!c || !card) return '#';
    const digits = c.phone.replace(/\D/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(card.body)}`;
  });

  readonly smsUrl = computed(() => {
    const c = this.selectedClient();
    const card = this.onboardingCard();
    if (!c || !card) return '#';
    const digits = c.phone.replace(/\D/g, '');
    return `sms:${digits}?body=${encodeURIComponent(card.body)}`;
  });

  readonly mailtoUrl = computed(() => {
    const c = this.selectedClient();
    const card = this.onboardingCard();
    if (!c || !card) return '#';
    return `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(card.subject)}&body=${encodeURIComponent(card.body)}`;
  });

  ngOnInit(): void {
    const preselected = this.client();
    if (preselected && this.store.clients().some((c) => c.id === preselected)) {
      this.selectedClientId.set(preselected);
    }
  }

  regenerateClientPassword(clientId: string): void {
    const newPass = this.portal.regeneratePortalPassword(clientId);
    this.notify.success(
      'Yeni portal parolası üretildi',
      `Giriş parolası ${newPass} olarak güncellendi ve QR linkine işlendi.`,
    );
  }

  applyCustomPassword(clientId: string): void {
    const draft = this.customPasswordDraft().trim();
    if (draft.length < 4) {
      this.notify.warning('Geçersiz parola', 'En az 4 karakterli bir parola girin.');
      return;
    }
    const saved = this.portal.regeneratePortalPassword(clientId, draft);
    this.customPasswordDraft.set('');
    this.notify.success('Özel parola kaydedildi', `Danışan portalı parolası: ${saved}`);
  }

  async copyCredentialsAndLink(): Promise<void> {
    const card = this.onboardingCard();
    if (!card) return;
    const text = `Kullanıcı Adı: ${card.username}\nParola: ${card.password}\nMobil QR & Giriş Linki: ${card.qrDownloadUrl}`;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {}
    this.notify.success('Giriş bilgileri ve mobil QR linki kopyalandı', text);
  }

  dispatchCurrentTemplate(channel: CrmChannel): void {
    const c = this.selectedClient();
    if (!c) return;
    const selected = this.selectedTemplate();
    const tpl =
      selected?.channel === channel
        ? selected
        : (this.crm.templates().find((t) => t.channel === channel) ?? selected);
    if (!tpl) {
      this.notify.warning('Şablon bulunamadı', 'Önce bir CRM mesaj şablonu oluşturun.');
      return;
    }
    this.crm.dispatchTemplate(c, tpl);
    this.notify.success(
      `${CRM_CHANNEL_LABELS[channel]} iletildi`,
      `${c.firstName} ${c.lastName} için giriş bilgileri ve mobil link gönderildi.`,
    );
  }

  insertVariable(token: string): void {
    this.tplBody.update((cur) => `${cur}${cur.endsWith(' ') || !cur ? '' : ' '}${token}`);
  }

  saveCrmTemplate(): void {
    if (!this.tplTitle().trim() || !this.tplBody().trim()) {
      this.notify.warning('Eksik şablon bilgisi', 'Lütfen şablon adı ve mesaj içeriği girin.');
      return;
    }
    const saved = this.crm.saveTemplate({
      id: this.tplEditId() ?? undefined,
      title: this.tplTitle(),
      channel: this.tplChannel(),
      trigger: this.tplTrigger(),
      subject: this.tplSubject(),
      body: this.tplBody(),
      autoSendOnRegister: this.tplAutoSend(),
    });
    this.resetTemplateForm();
    this.notify.success('CRM şablonu kaydedildi', saved.title);
  }

  editCrmTemplate(tpl: CrmMessageTemplate): void {
    this.tplEditId.set(tpl.id);
    this.tplTitle.set(tpl.title);
    this.tplChannel.set(tpl.channel);
    this.tplTrigger.set(tpl.trigger);
    this.tplSubject.set(tpl.subject);
    this.tplBody.set(tpl.body);
    this.tplAutoSend.set(tpl.autoSendOnRegister);
  }

  resetTemplateForm(): void {
    this.tplEditId.set(null);
    this.tplTitle.set('');
    this.tplChannel.set('whatsapp');
    this.tplTrigger.set('welcome_portal');
    this.tplSubject.set(
      '{{diyetisyen_adi}} · Danışan Portalı Giriş Bilgileriniz ve Mobil QR Linki',
    );
    this.tplBody.set(
      'Merhaba {{danisan_adi}}, portal kullanıcı adınız: {{kullanici_adi}}, giriş parolanız: {{parola}}. Mobil uygulama ve QR giriş linkiniz: {{qr_link}}',
    );
    this.tplAutoSend.set(true);
  }

  async removeCrmTemplate(id: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'CRM şablonu silinsin mi?',
      text: 'Bu mesaj şablonu listeden kaldırılacak.',
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    this.crm.deleteTemplate(id);
    if (this.tplEditId() === id) this.resetTemplateForm();
    this.notify.info('Şablon silindi');
  }
}
