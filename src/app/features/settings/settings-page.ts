import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { DietApiService, PracticeSettings } from '../../core/api/diet-api.service';
import { AuthStore } from '../../core/auth/auth-store';
import { AutoLockMinutes, PinLength, ScreenLockStore } from '../../core/auth/screen-lock.store';
import { SubscriptionStore } from '../../core/billing/subscription-store';
import { CrmStore } from '../../core/crm/crm-store';
import { DietStore } from '../../core/data/diet-store';
import { loadWorkspacePart, saveWorkspacePart } from '../../core/data/workspace';
import { FinanceStore } from '../../core/finance/finance-store';
import { Notify } from '../../core/notify/notify';
import { ClinicStaffRole, STAFF_ROLES, staffRoleById } from '../../domain/staff-rbac';
import { Avatar } from '../../shared/ui/avatar';
import { PageHeader } from '../../shared/ui/page-header';

interface StoredSettings {
  readonly sessionDurationMin: 30 | 45 | 60;
  readonly notifications: {
    readonly reminder: boolean;
    readonly overdue: boolean;
    readonly weekly: boolean;
    readonly portalMessage: boolean;
  };
}

export type SettingsTab = 'profile' | 'team' | 'security';

@Component({
  selector: 'app-settings-page',
  imports: [PageHeader, FormsModule, Avatar],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Klinik Yapılandırma"
        title="Ayarlar"
        description="Muayenehane kimliği, bildirim tercihleri, ekip yetkilendirme (RBAC) ve KVKK veri yedekleme merkezi."
      >
        <div actions class="flex flex-wrap items-center gap-2">
          <button type="button" class="odv-btn-primary" (click)="saveSettings()">
            <span class="material-symbols-rounded !text-lg" aria-hidden="true">check</span>
            Ayarları Kaydet
          </button>
        </div>
      </app-page-header>

      <!-- Üst Modern Klinik Kimlik Özeti & Sekme Barı -->
      <section class="odv-card overflow-hidden p-5">
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div class="flex items-center gap-3.5">
            <app-avatar [name]="dietitianName() || 'Diyetisyen'" size="lg" />
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-base font-extrabold text-slate-900 dark:text-white">
                  {{ dietitianName() || 'Uzman Diyetisyen' }}
                </h2>
                <span class="odv-badge odv-tone-primary">{{ activeRoleDef().label }}</span>
                <span
                  class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  [class]="
                    auth.session()?.demo
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  "
                >
                  <span class="size-1.5 rounded-full bg-current"></span>
                  {{ syncStatusLabel() }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ practiceName() || 'OdivonDiet Klinik Beslenme' }} · {{ specialty() }}
                @if (licenseNo()) {
                  <span> · Sicil: {{ licenseNo() }}</span>
                }
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <div class="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span class="block text-[10px] text-slate-400">Ekip Koltuğu</span>
              <strong class="tabular font-extrabold">{{ auth.activeStaffCount() }} / {{ seatLimitNumber() }}</strong>
            </div>
            <div class="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span class="block text-[10px] text-slate-400">Seans Süresi</span>
              <strong class="tabular font-extrabold">{{ sessionDurationMin() }} dk</strong>
            </div>
          </div>
        </div>

        <!-- Sadeleştirilmiş 3'lü Sekme Navigasyonu -->
        <div
          class="mt-5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4 dark:border-slate-800"
          role="tablist"
          aria-label="Ayar kategorileri"
        >
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'profile'"
            (click)="activeTab.set('profile')"
            class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition"
            [class]="
              activeTab() === 'profile'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300'
            "
          >
            <span class="material-symbols-rounded !text-base" aria-hidden="true">storefront</span>
            Klinik Profili & Bildirimler
          </button>

          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'team'"
            (click)="activeTab.set('team')"
            class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition"
            [class]="
              activeTab() === 'team'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300'
            "
          >
            <span class="material-symbols-rounded !text-base" aria-hidden="true">badge</span>
            Ekip & Rol Yetkileri ({{ auth.staffMembers().length }})
          </button>

          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'security'"
            (click)="activeTab.set('security')"
            class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition"
            [class]="
              activeTab() === 'security'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300'
            "
          >
            <span class="material-symbols-rounded !text-base" aria-hidden="true">shield_lock</span>
            Veri Yedekleme & KVKK
          </button>
        </div>
      </section>

      <!-- SEKME 1: KLİNİK PROFİLİ & BİLDİRİMLER -->
      @if (activeTab() === 'profile') {
        <div class="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          <!-- Sol: Muayenehane & Uzman Bilgileri -->
          <section class="odv-card space-y-5 p-6">
            <div>
              <span class="odv-eyebrow">Kurumsal Kimlik</span>
              <h3 class="odv-section-title">Muayenehane ve Uzman Bilgileri</h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Danışan portalında, çıktılarda ve randevu mesajlarında görünen bilgileriniz.
              </p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="odv-label">Diyetisyen Adı & Unvanı</span>
                <input
                  class="odv-input"
                  [value]="dietitianName()"
                  (input)="dietitianName.set(val($event))"
                  placeholder="Örn. Uzm. Dyt. Deniz Arslan"
                />
              </label>

              <label class="block">
                <span class="odv-label">Muayenehane / Klinik Adı</span>
                <input
                  class="odv-input"
                  [value]="practiceName()"
                  (input)="practiceName.set(val($event))"
                  placeholder="Örn. Nişantaşı Beslenme Kliniği"
                />
              </label>

              <label class="block">
                <span class="odv-label">Uzmanlık Alanı</span>
                <input
                  class="odv-input"
                  [value]="specialty()"
                  (input)="specialty.set(val($event))"
                  placeholder="Örn. Obezite & Metabolik Beslenme"
                />
              </label>

              <label class="block">
                <span class="odv-label">Uzman / Oda Sicil No</span>
                <input
                  class="odv-input font-mono text-xs"
                  [value]="licenseNo()"
                  (input)="licenseNo.set(val($event))"
                  placeholder="Örn. TR-DYT-10482"
                />
              </label>
            </div>

            <div class="border-t border-slate-100 pt-4 dark:border-slate-800">
              <span class="odv-label">Varsayılan Randevu & Seans Süresi</span>
              <div class="mt-1.5 grid grid-cols-3 gap-2">
                @for (dur of [30, 45, 60]; track dur) {
                  <button
                    type="button"
                    (click)="setDuration(dur + '')"
                    class="rounded-xl border py-2.5 text-xs font-extrabold transition"
                    [class]="
                      sessionDurationMin() === dur
                        ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    "
                  >
                    {{ dur }} Dakika
                  </button>
                }
              </div>
            </div>
          </section>

          <!-- Sağ: Bildirim Tercihleri -->
          <section class="odv-card space-y-4 p-6">
            <div>
              <span class="odv-eyebrow">Otomasyon</span>
              <h3 class="odv-section-title">Bildirim Tercihleri</h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Klinik akışta hangi durumlarda anlık bildirim almak istediğinizi seçin.
              </p>
            </div>

            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (option of notifications(); track option.key; let i = $index) {
                <label class="flex cursor-pointer items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
                  <div>
                    <strong class="block text-sm text-slate-800 dark:text-slate-100">{{ option.label }}</strong>
                    <span class="text-xs text-slate-500">{{ option.note }}</span>
                  </div>
                  <input
                    type="checkbox"
                    role="switch"
                    class="size-5 shrink-0 accent-violet-600"
                    [checked]="option.enabled"
                    (change)="toggle(i)"
                  />
                </label>
              }
            </div>
          </section>
        </div>
      }

      <!-- SEKME 2: EKİP & ROL YETKİLERİ (RBAC) -->
      @if (activeTab() === 'team') {
        <div class="space-y-5">
          <!-- Kompakt Rol Test & Yeni Kullanıcı Barı -->
          <section class="odv-card flex flex-wrap items-center justify-between gap-3 p-4">
            @if (subs.canSimulate() || auth.staffRole() === 'owner') {
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  Aktif Görünüm Rolü Testi:
                </span>
                @for (r of staffRoles; track r.id) {
                  <button
                    type="button"
                    (click)="switchActiveRole(r.id)"
                    class="rounded-xl px-3 py-1.5 text-xs font-bold transition"
                    [class]="
                      auth.staffRole() === r.id
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    "
                  >
                    {{ r.label }}
                  </button>
                }
              </div>
            }

            <button
              type="button"
              class="odv-btn-primary !min-h-9 !text-xs"
              (click)="showNewStaffForm.set(!showNewStaffForm())"
            >
              <span class="material-symbols-rounded !text-base" aria-hidden="true">
                {{ showNewStaffForm() ? 'close' : 'person_add' }}
              </span>
              {{ showNewStaffForm() ? 'Formu Kapat' : 'Yeni Ekip Üyesi Ekle' }}
            </button>
          </section>

          <!-- Açılır/Kapanır Yeni Kullanıcı Formu -->
          @if (showNewStaffForm()) {
            <form
              class="odv-card border-violet-200 bg-violet-50/30 p-5 space-y-4 dark:border-violet-900/50 dark:bg-violet-950/15"
              (submit)="createStaffUser($event)"
            >
              <div class="flex items-center justify-between">
                <div>
                  <span class="odv-eyebrow text-violet-600">Yeni Personel Hesabı</span>
                  <h3 class="text-sm font-extrabold">Klinik Kullanıcısı Aç ve Rol Ata</h3>
                </div>
                <span class="text-xs font-bold text-slate-500">
                  Koltuk: {{ auth.activeStaffCount() }} / {{ seatLimitLabel() }}
                </span>
              </div>

              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label class="block">
                  <span class="odv-label">Ad Soyad <b class="text-rose-500">*</b></span>
                  <input
                    class="odv-input text-xs"
                    [(ngModel)]="newStaffName"
                    name="staffName"
                    placeholder="Dyt. Selin Yılmaz"
                    required
                  />
                </label>
                <label class="block">
                  <span class="odv-label">E-posta <b class="text-rose-500">*</b></span>
                  <input
                    class="odv-input text-xs"
                    type="email"
                    [(ngModel)]="newStaffEmail"
                    name="staffEmail"
                    placeholder="selin@klinik.com"
                    required
                  />
                </label>
                <label class="block">
                  <span class="odv-label">Yetki Rolü</span>
                  <select class="odv-input text-xs" [(ngModel)]="newStaffRole" name="staffRole">
                    @for (r of staffRoles; track r.id) {
                      <option [ngValue]="r.id">{{ r.label }}</option>
                    }
                  </select>
                </label>
                <label class="block">
                  <span class="odv-label">Birim / Görev</span>
                  <input
                    class="odv-input text-xs"
                    [(ngModel)]="newStaffSpecialty"
                    name="staffSpec"
                    placeholder="Sporcu Beslenmesi"
                  />
                </label>
                <div class="flex items-end">
                  <button type="submit" class="odv-btn-primary w-full justify-center !py-2.5 !text-xs">
                    Hesabı Aç
                  </button>
                </div>
              </div>
            </form>
          }

          <!-- Kayıtlı Ekip Üyeleri Listesi -->
          <section class="odv-card divide-y divide-slate-100 overflow-hidden dark:divide-slate-800">
            @for (member of auth.staffMembers(); track member.id) {
              <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div class="flex items-center gap-3">
                  <app-avatar [name]="member.name" size="sm" />
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <strong class="text-sm">{{ member.name }}</strong>
                      <span
                        class="odv-badge text-[10px]"
                        [class]="member.active ? 'odv-tone-positive' : 'odv-tone-danger'"
                      >
                        {{ member.active ? 'Aktif' : 'Pasif' }}
                      </span>
                    </div>
                    <p class="text-xs text-slate-500">{{ member.email }} · {{ member.specialty }}</p>
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <label class="sr-only" [attr.for]="'role-sel-' + member.id">Rol seçin</label>
                  <select
                    [id]="'role-sel-' + member.id"
                    class="odv-input !w-auto !py-1.5 text-xs font-semibold"
                    [ngModel]="member.role"
                    (ngModelChange)="changeMemberRole(member.id, $event)"
                  >
                    @for (r of staffRoles; track r.id) {
                      <option [ngValue]="r.id">{{ r.label }}</option>
                    }
                  </select>

                  <button
                    type="button"
                    class="odv-btn-ghost !min-h-8 !px-2.5 text-xs"
                    (click)="toggleMemberActive(member.id, member.name, member.active)"
                  >
                    {{ member.active ? 'Pasife Al' : 'Aktifleştir' }}
                  </button>

                  @if (auth.staffMembers().length > 1) {
                    <button
                      type="button"
                      class="odv-icon-btn !size-8 text-rose-500"
                      aria-label="Kullanıcıyı sil"
                      (click)="deleteMember(member.id, member.name)"
                    >
                      <span class="material-symbols-rounded !text-base">delete</span>
                    </button>
                  }
                </div>
              </div>
            }
          </section>

          <!-- Sade 4'lü Rol Açıklama Kartları -->
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            @for (r of staffRoles; track r.id) {
              <div class="odv-card p-4 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <strong class="font-extrabold text-slate-900 dark:text-white">{{ r.label }}</strong>
                  <span class="odv-badge odv-tone-neutral text-[10px]">{{ r.allowedPaths.length }} ekran</span>
                </div>
                <p class="mt-1.5 text-[11px] leading-relaxed text-slate-500">{{ r.description }}</p>
              </div>
            }
          </div>
        </div>
      }

      <!-- SEKME 3: VERİ YEDEKLEME, EKRAN KİLİDİ (PIN) & KVKK -->
      @if (activeTab() === 'security' || showKvkkModal()) {
        <div class="grid gap-6 lg:grid-cols-2">
          <!-- Ekran Kilidi & 4/6 Haneli PIN Belirleme Kartı -->
          <section class="odv-card space-y-4 p-6 lg:col-span-2" aria-label="Ekran kilidi ve PIN belirleme">
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div class="flex items-center gap-3">
                <span class="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
                  <span class="material-symbols-rounded" aria-hidden="true">pin</span>
                </span>
                <div>
                  <span class="odv-eyebrow text-violet-600">KVKK Masaüstü Gizlilik Koruması</span>
                  <h3 class="odv-section-title">Ekran Kilidi & PIN Kodu Belirleme (4 veya 6 Haneli)</h3>
                  <p class="mt-0.5 text-xs text-slate-500">
                    Bilgisayar başından ayrılırken danışan verilerini gizlemek için 4 veya 6 haneli PIN belirleyin ve üst bardaki kilit ikonuyla ekranı tek tıkla kilitleyin.
                  </p>
                </div>
              </div>
              <span
                class="odv-badge"
                [class]="screenLock.hasPin() ? 'odv-tone-positive' : 'odv-tone-neutral'"
              >
                {{
                  screenLock.hasPin()
                    ? '✓ ' + screenLock.pinLength() + ' Haneli PIN Aktif'
                    : 'PIN Henüz Tanımlanmadı'
                }}
              </span>
            </div>

            <div class="grid gap-4 md:grid-cols-3">
              <!-- 1. Hane Seçimi (4 veya 6) -->
              <div>
                <span class="odv-label">PIN Uzunluğu Seçin</span>
                <div class="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    (click)="setPinLengthDraft(4)"
                    class="rounded-xl border py-2.5 text-xs font-extrabold transition"
                    [class]="
                      pinLengthDraft() === 4
                        ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    "
                  >
                    4 Haneli PIN
                  </button>
                  <button
                    type="button"
                    (click)="setPinLengthDraft(6)"
                    class="rounded-xl border py-2.5 text-xs font-extrabold transition"
                    [class]="
                      pinLengthDraft() === 6
                        ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    "
                  >
                    6 Haneli PIN
                  </button>
                </div>
              </div>

              <!-- 2. PIN Girişi -->
              <label class="block">
                <span class="odv-label">Yeni PIN Kodu ({{ pinLengthDraft() }} Rakam)</span>
                <input
                  type="password"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  [attr.maxlength]="pinLengthDraft()"
                  class="odv-input mt-1.5 font-mono text-base tracking-[0.35em]"
                  [placeholder]="pinLengthDraft() === 4 ? '••••' : '••••••'"
                  [value]="pinDraft()"
                  (input)="onPinDraftInput($any($event.target).value)"
                />
              </label>

              <!-- 3. Otomatik Kilitleme Süresi -->
              <label class="block">
                <span class="odv-label">Otomatik Kilitleme Süresi</span>
                <select
                  class="odv-input mt-1.5 text-xs font-semibold"
                  [value]="autoLockDraft()"
                  (change)="setAutoLockDraft($any($event.target).value)"
                >
                  <option value="0">Sadece Manuel (Kilit Butonu / Alt+L)</option>
                  <option value="5">5 dakika hareketsizlikte kilitle</option>
                  <option value="15">15 dakika hareketsizlikte kilitle</option>
                  <option value="30">30 dakika hareketsizlikte kilitle</option>
                </select>
              </label>
            </div>

            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              <button type="button" class="odv-btn-primary !text-xs" (click)="savePinConfig()">
                <span class="material-symbols-rounded !text-base" aria-hidden="true">lock_reset</span>
                {{ screenLock.hasPin() ? 'PIN Kodunu Güncelle' : 'PIN Kodunu Kaydet' }}
              </button>

              @if (screenLock.hasPin()) {
                <button type="button" class="odv-btn-soft !text-xs" (click)="lockWorkspaceNow()">
                  <span class="material-symbols-rounded !text-base" aria-hidden="true">lock</span>
                  Ekranı Şimdi Kilitle
                </button>
                <button
                  type="button"
                  class="odv-btn-ghost !text-xs text-rose-600"
                  (click)="removePinConfig()"
                >
                  <span class="material-symbols-rounded !text-base" aria-hidden="true">no_encryption</span>
                  PIN Kilidini Kaldır
                </button>
              }
            </div>
          </section>

          <!-- Sol: Veri Yedekleme & MainAPI -->
          <section class="odv-card space-y-4 p-6">
            <div>
              <span class="odv-eyebrow">Veri Taşınabilirliği</span>
              <h3 class="odv-section-title">Klinik Veri Yedeği & Aktarım</h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Tüm danışan, ölçüm, tahlil ve beslenme planı kayıtlarınızı JSON formatında yedekleyin veya geri yükleyin.
              </p>
            </div>

            <div class="flex flex-wrap gap-2.5 pt-1">
              <button type="button" class="odv-btn-soft" (click)="exportWorkspaceJson()">
                <span class="material-symbols-rounded !text-base" aria-hidden="true">download</span>
                KVKK Veri Yedeği İndir (JSON)
              </button>

              <label class="odv-btn-ghost cursor-pointer">
                <span class="material-symbols-rounded !text-base" aria-hidden="true">upload</span>
                Yedek Yükle (JSON · Klinik Paket)
                <input
                  type="file"
                  accept=".json,application/json"
                  class="sr-only"
                  (change)="importWorkspaceJson($event)"
                />
              </label>
            </div>

            <div class="border-t border-slate-100 pt-4 dark:border-slate-800">
              <span class="odv-label">MainAPI Bulut Senkronizasyon Adresi</span>
              <div class="mt-1 flex items-center gap-2">
                <input class="odv-input font-mono text-xs" [value]="apiBaseUrl" readonly />
                <span class="shrink-0 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {{ syncStatusLabel() }}
                </span>
              </div>
            </div>
          </section>

          <!-- Sağ: KVKK Aydınlatma Protokolü -->
          <section class="odv-card space-y-4 p-6">
            <div class="flex items-start justify-between gap-3">
              <div>
                <span class="odv-eyebrow text-emerald-700 dark:text-emerald-300">6698 Sayılı Kanun</span>
                <h3 class="odv-section-title">KVKK & Sağlık Verisi Güvenliği</h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Her danışan için açık rıza zaman damgası tutulur ve danışan portalı uçtan uca izole çalışır.
                </p>
              </div>
              <button
                type="button"
                class="odv-btn-ghost !py-1.5 text-xs"
                (click)="showKvkkModal.set(!showKvkkModal())"
              >
                {{ showKvkkModal() ? 'Metni Gizle' : 'Metni Gör' }}
              </button>
            </div>

            @if (showKvkkModal()) {
              <div class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <strong class="block text-slate-900 dark:text-white">
                  6698 Sayılı KVKK Kapsamında Özel Nitelikli Sağlık Verisi Aydınlatma ve Açık Rıza Protokolü
                </strong>
                <p class="mt-1.5">
                  1. <strong>Veri Sorumlusu:</strong> {{ practiceName() || 'Klinik / Muayenehane' }}
                  ({{ dietitianName() || 'Sorumlu Diyetisyen' }}).
                </p>
                <p class="mt-1">
                  2. <strong>İşlenen Veriler:</strong> Antropometrik ölçümler, InBody/BIA vücut kompozisyonu,
                  kan tahlili biyobelirteçleri ve besin alerjileri yalnızca tıbbi beslenme tedavisi amacıyla işlenir.
                </p>
                <p class="mt-1">
                  3. <strong>Veri Güvenliği:</strong> Veriler yalnızca danışanın kendisi ve sorumlu diyetisyeni
                  tarafından görüntülenebilir.
                </p>
              </div>
            }
          </section>
        </div>
      }
    </div>
  `,
})
export class SettingsPage {
  readonly auth = inject(AuthStore);
  readonly screenLock = inject(ScreenLockStore);
  readonly subs = inject(SubscriptionStore);
  readonly diet = inject(DietStore);
  readonly finance = inject(FinanceStore);
  readonly crm = inject(CrmStore);
  private readonly api = inject(DietApiService, { optional: true });
  private readonly notify = inject(Notify);
  readonly apiBaseUrl = environment.apiBaseUrl;
  readonly staffRoles = STAFF_ROLES;

  readonly activeTab = signal<SettingsTab>('profile');
  readonly showNewStaffForm = signal(false);
  readonly pinLengthDraft = signal<PinLength>(this.screenLock.pinLength());
  readonly pinDraft = signal<string>('');
  readonly autoLockDraft = signal<AutoLockMinutes>(this.screenLock.autoLockMinutes());

  newStaffName = '';
  newStaffEmail = '';
  newStaffPassword = '';
  newStaffRole: ClinicStaffRole = 'dietitian';
  newStaffSpecialty = 'Klinik Beslenme Uzmanı';

  readonly activeRoleDef = computed(() => staffRoleById(this.auth.staffRole()));
  readonly seatLimitNumber = computed(() => this.subs.state()?.plan.seats ?? 5);
  readonly seatLimitLabel = computed(() => {
    const seats = this.subs.state()?.plan.seats;
    return seats ? `${seats} Koltuk (${this.subs.state()?.plan.name})` : '5 Koltuk (Demo/Klinik)';
  });

  private readonly stored = loadWorkspacePart<StoredSettings>(this.diet.workspace(), 'settings');

  readonly dietitianName = signal(this.auth.session()?.name ?? '');
  readonly practiceName = signal(this.auth.session()?.practice ?? '');
  readonly specialty = signal(this.auth.session()?.specialty ?? 'Obezite & Metabolik Beslenme');
  readonly licenseNo = signal(this.auth.session()?.licenseNo ?? '');
  readonly sessionDurationMin = signal<30 | 45 | 60>(this.stored?.sessionDurationMin ?? 45);
  readonly showKvkkModal = signal(false);

  readonly syncStatusLabel = computed(() => {
    if (this.auth.session()?.demo) return 'Yerel Demo';
    const status = this.diet.syncStatus();
    if (status === 'syncing') return 'Senkronize ediliyor…';
    if (status === 'synced') return 'MainAPI Senkronize';
    if (status === 'offline') return 'Çevrimdışı Önbellek';
    return 'Hazır';
  });

  readonly notifications = signal([
    {
      key: 'reminder',
      label: 'Randevu hatırlatmaları',
      note: 'Görüşmeden 1 saat önce bildir',
      enabled: this.stored?.notifications.reminder ?? true,
    },
    {
      key: 'overdue',
      label: 'Geciken ölçümler',
      note: '14 günü geçen ölçümleri bildir',
      enabled: this.stored?.notifications.overdue ?? true,
    },
    {
      key: 'weekly',
      label: 'Haftalık özet',
      note: 'Her pazartesi ilerleme özeti gönder',
      enabled: this.stored?.notifications.weekly ?? false,
    },
    {
      key: 'portalMessage',
      label: 'Danışan portalı mesaj ve talepleri',
      note: 'Yeni öğün fotoğrafı veya randevu talebinde anında bildir',
      enabled: this.stored?.notifications.portalMessage ?? true,
    },
  ]);

  val(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setDuration(raw: string): void {
    const num = Number(raw);
    if (num === 30 || num === 45 || num === 60) {
      this.sessionDurationMin.set(num);
    }
  }

  toggle(index: number): void {
    this.notifications.update((list) =>
      list.map((item, i) => (i === index ? { ...item, enabled: !item.enabled } : item)),
    );
  }

  saveSettings(): void {
    const name = this.dietitianName().trim() || (this.auth.session()?.name ?? 'Odivon Uzmanı');
    const practice = this.practiceName().trim();
    const specialty = this.specialty().trim();
    const licenseNo = this.licenseNo().trim();

    this.auth.updateProfile({ name, practice, specialty, licenseNo });

    const list = this.notifications();
    const notifMap = {
      reminder: list.find((n) => n.key === 'reminder')?.enabled ?? true,
      overdue: list.find((n) => n.key === 'overdue')?.enabled ?? true,
      weekly: list.find((n) => n.key === 'weekly')?.enabled ?? false,
      portalMessage: list.find((n) => n.key === 'portalMessage')?.enabled ?? true,
    };

    saveWorkspacePart(this.diet.workspace(), 'settings', {
      sessionDurationMin: this.sessionDurationMin(),
      notifications: notifMap,
    } satisfies StoredSettings);

    if (this.api && !this.auth.session()?.demo) {
      const payload: PracticeSettings = {
        dietitianName: name,
        practiceName: practice,
        specialty,
        licenseNo,
        sessionDurationMin: this.sessionDurationMin(),
        unitSystem: 'metric',
        notifications: notifMap,
      };
      this.api.savePracticeSettings(payload).subscribe({
        next: () => this.notify.success('Muayenehane ayarlarınız kaydedildi.'),
        error: () =>
          this.notify.warning(
            'Ayarlar yalnızca bu cihazda kaydedildi',
            'Sunucuya bağlanılamadığı için değişiklikler yerelde saklandı.',
          ),
      });
      return;
    }

    this.notify.success('Muayenehane ayarlarınız kaydedildi.');
  }

  exportWorkspaceJson(): void {
    const payload = {
      exportedAt: new Date().toISOString(),
      clinic: {
        dietitian: this.dietitianName(),
        practice: this.practiceName(),
        specialty: this.specialty(),
        licenseNo: this.licenseNo(),
      },
      clients: this.diet.clients(),
      measurements: this.diet.measurements(),
      plans: this.diet.plans(),
      consultations: this.diet.consultations(),
      labs: this.diet.labs(),
      medications: this.diet.medications(),
      supplements: this.diet.supplements(),
      glp1Profiles: this.diet.glp1Profiles(),
      finance: {
        packages: this.finance.packages(),
        payments: this.finance.payments(),
        expenses: this.finance.expenses(),
      },
      crm: {
        templates: this.crm.templates(),
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    if (typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `odivondiet-klinik-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.notify.success('Klinik veri yedeği (JSON) indirildi.');
  }

  async importWorkspaceJson(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!this.subs.canUseClinicFeatures()) {
      input.value = '';
      this.notify.warning(
        'Kurulum ve Veri Aktarımı Desteği Klinik pakette aktiftir',
        'Toplu JSON veri aktarımı için Abonelik sayfasından Klinik pakete geçebilirsiniz.',
      );
      return;
    }
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        clients?: unknown[];
        measurements?: unknown[];
        plans?: unknown[];
        consultations?: unknown[];
        labs?: unknown[];
        medications?: unknown[];
        supplements?: unknown[];
        glp1Profiles?: unknown[];
      };
      const isObj = (v: unknown): v is Record<string, unknown> =>
        typeof v === 'object' && v !== null && !Array.isArray(v);
      const clients = parsed.clients;
      const validClients =
        Array.isArray(clients) &&
        clients.every(
          (c) =>
            isObj(c) &&
            typeof c['id'] === 'string' &&
            typeof c['firstName'] === 'string' &&
            typeof c['lastName'] === 'string',
        );
      if (!validClients) {
        this.notify.warning(
          'Geçersiz yedek dosyası',
          'JSON dosyasında geçerli bir danışan listesi (id, ad, soyad) bulunamadı.',
        );
        return;
      }
      const ok = await this.notify.confirm({
        title: 'Mevcut klinik verilerinin üzerine yazılsın mı?',
        text: `${clients.length} danışan ve ilişkili kayıtlar içe aktarılacak; mevcut yerel veriler değiştirilecek.`,
        confirmText: 'İçe aktar',
        tone: 'danger',
      });
      if (!ok) return;
      this.diet.clients.set(clients as never);
      if (Array.isArray(parsed.measurements)) this.diet.measurements.set(parsed.measurements as never);
      if (Array.isArray(parsed.plans)) this.diet.plans.set(parsed.plans as never);
      if (Array.isArray(parsed.consultations)) this.diet.consultations.set(parsed.consultations as never);
      if (Array.isArray(parsed.labs)) this.diet.labs.set(parsed.labs as never);
      if (Array.isArray(parsed.medications)) this.diet.medications.set(parsed.medications as never);
      if (Array.isArray(parsed.supplements)) this.diet.supplements.set(parsed.supplements as never);
      if (Array.isArray(parsed.glp1Profiles)) this.diet.glp1Profiles.set(parsed.glp1Profiles as never);
      this.notify.success(
        'Klinik yedek dosyası yüklendi',
        `${clients.length} danışan ve ilişkili klinik kayıtlar başarıyla içe aktarıldı.`,
      );
    } catch {
      this.notify.error('Yedek dosyası okunamadı', 'Lütfen geçerli bir OdivonDiet JSON yedeği seçin.');
    } finally {
      input.value = '';
    }
  }

  switchActiveRole(role: ClinicStaffRole): void {
    if (!this.subs.canSimulate() && this.auth.staffRole() !== 'owner') return;
    this.auth.setStaffRole(role);
    const def = staffRoleById(role);
    this.notify.info(
      `Aktif rol değiştirildi: ${def.label}`,
      `Sol menüdeki kilit ikonları ve ekran erişim yetkileri bu role göre güncellendi.`,
    );
  }

  createStaffUser(event: Event): void {
    event.preventDefault();
    const name = this.newStaffName.trim();
    const email = this.newStaffEmail.trim().toLowerCase();
    if (!name || !email.includes('@')) {
      this.notify.warning('Eksik bilgi', 'Kullanıcı adı ve geçerli bir e-posta adresi girin.');
      return;
    }
    if (this.auth.staffMembers().some((m) => m.email.toLowerCase() === email)) {
      this.notify.warning('E-posta kullanımda', 'Bu e-posta adresiyle kayıtlı bir kullanıcı zaten var.');
      return;
    }
    if (!this.subs.canAddStaffSeat(this.auth.activeStaffCount())) {
      const plan = this.subs.state()?.plan;
      this.notify.warning(
        'Paket kullanıcı (koltuk) limitine ulaştınız',
        `${plan?.name ?? 'Mevcut'} paketiniz ${plan?.seats ?? 1} diyetisyen/personel hesabına izin veriyor. 5 kullanıcılı Klinik Pakete geçin.`,
      );
      return;
    }
    const created = this.auth.addStaffMember({
      name,
      email,
      role: this.newStaffRole,
      specialty: this.newStaffSpecialty,
      tempPassword: this.newStaffPassword || 'Odivon2026!',
    });
    this.newStaffName = '';
    this.newStaffEmail = '';
    this.newStaffPassword = '';
    this.showNewStaffForm.set(false);
    this.notify.success(
      'Yeni kullanıcı açıldı ve yetkilendirildi',
      `${created.name} (${staffRoleById(created.role).label}) artık ${created.email} ile giriş yapabilir.`,
    );
  }

  changeMemberRole(id: string, role: ClinicStaffRole): void {
    this.auth.updateStaffMemberRole(id, role);
    this.notify.success('Kullanıcı rolü güncellendi', staffRoleById(role).label);
  }

  toggleMemberActive(id: string, name: string, currentlyActive: boolean): void {
    this.auth.toggleStaffMemberActive(id);
    if (currentlyActive) {
      this.notify.warning('Kullanıcı pasife alındı', `${name} artık panele giriş yapamaz.`);
    } else {
      this.notify.success('Kullanıcı aktifleştirildi', `${name} tekrar panele giriş yapabilir.`);
    }
  }

  async deleteMember(id: string, name: string): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Ekip üyesi silinsin mi?',
      text: `${name} kullanıcısı klinik ekibinden kaldırılacak.`,
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    this.auth.removeStaffMember(id);
    this.notify.info('Kullanıcı silindi', name);
  }

  setPinLengthDraft(len: PinLength): void {
    this.pinLengthDraft.set(len);
    this.pinDraft.update((cur) => cur.slice(0, len));
  }

  onPinDraftInput(raw: string): void {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, this.pinLengthDraft());
    this.pinDraft.set(digitsOnly);
  }

  setAutoLockDraft(raw: string): void {
    const n = Number(raw);
    const valid: AutoLockMinutes = n === 5 || n === 15 || n === 30 ? n : 0;
    this.autoLockDraft.set(valid);
    this.screenLock.setAutoLockMinutes(valid);
  }

  savePinConfig(): void {
    const res = this.screenLock.configurePin(
      this.pinDraft(),
      this.pinLengthDraft(),
      this.autoLockDraft(),
    );
    if (!res.ok) {
      this.notify.warning('Geçersiz PIN Kodu', res.error);
      return;
    }
    this.pinDraft.set('');
    this.notify.success(
      `${this.pinLengthDraft()} Haneli Ekran Kilidi Kaydedildi`,
      'Üst bardaki kilit ikonuna tıklayarak veya Alt+L kısayoluyla ekranı istediğiniz an kilitleyebilirsiniz.',
    );
  }

  lockWorkspaceNow(): void {
    if (this.screenLock.lock()) {
      this.notify.info('Ekran kilitlendi', 'Kilidi açmak için PIN kodunuzu girin.');
    }
  }

  async removePinConfig(): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Ekran kilidi kaldırılsın mı?',
      text: 'KVKK PIN koruması devre dışı bırakılacak.',
      confirmText: 'Kaldır',
      tone: 'danger',
    });
    if (!ok) return;
    this.screenLock.removePin();
    this.pinDraft.set('');
    this.notify.info('Ekran kilidi kaldırıldı', 'PIN koruması devre dışı bırakıldı.');
  }
}
