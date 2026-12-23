import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthStore } from '../core/auth/auth-store';
import { PinLength, ScreenLockStore } from '../core/auth/screen-lock.store';
import { ReferralStore } from '../core/billing/referral-store';
import { PartnerClaim } from '../core/billing/partner-claim';
import { Notify } from '../core/notify/notify';
import { SubscriptionStore } from '../core/billing/subscription-store';
import { DietStore } from '../core/data/diet-store';
import { EngageStore } from '../core/data/engage-store';
import { PortalStore } from '../core/data/portal-store';
import { I18nStore, SupportedLang, TranslatePipe } from '../core/i18n/i18n';
import { ThemeStore } from '../core/theme/theme-store';
import { NavigationGroup, PRODUCT_NAVIGATION } from '../domain/domain-navigation';
import { PRODUCT } from '../domain/product-manifest';
import { staffRoleById } from '../domain/staff-rbac';
import { QuickActionHost } from '../features/forms/quick-action-host';
import { QuickActions } from '../features/forms/quick-actions';
import { Avatar } from '../shared/ui/avatar';
import { VersionBadge } from '../shared/ui/version-badge';
import { NotificationBell } from '../shared/ui/notification-bell';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Avatar, QuickActionHost, VersionBadge, NotificationBell, TranslatePipe],
  host: {
    '(window:keydown)': 'onGlobalKeydown($event)',
  },
  template: `
    <div class="min-h-screen text-slate-900 dark:text-slate-100">
      <a
        href="#main"
        class="odv-btn-primary sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[80]"
        >{{ 'shell.skipToContent' | t }}</a
      >

      @if (mobileOpen()) {
        <button
          type="button"
          class="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[2px] lg:hidden"
          aria-label="Menüyü kapat"
          (click)="mobileOpen.set(false)"
        ></button>
      }

      <aside
        class="no-print fixed inset-y-0 start-0 z-40 flex w-[260px] flex-col border-e border-slate-200/80 bg-white transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 lg:translate-x-0"
        [class]="mobileOpen() ? '' : '-translate-x-full rtl:translate-x-full lg:rtl:translate-x-0'"
        aria-label="Kenar menüsü"
      >
        <div class="flex h-16 items-center justify-between px-5">
          <a
            routerLink="/overview"
            class="flex items-center gap-2.5"
            (click)="mobileOpen.set(false)"
          >
            <span
              class="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md shadow-violet-500/25"
            >
              <span class="material-symbols-rounded icon-fill !text-xl" aria-hidden="true">nutrition</span>
            </span>
            <span class="leading-tight">
              <strong class="block text-[15px] font-extrabold tracking-tight">{{
                product.name
              }}</strong>
              <span class="block text-[11px] font-medium text-slate-400">{{ 'shell.dietitianPanel' | t }}</span>
            </span>
          </a>
          <button
            type="button"
            class="odv-icon-btn lg:hidden"
            (click)="mobileOpen.set(false)"
            aria-label="Menüyü kapat"
          >
            <span class="material-symbols-rounded">close</span>
          </button>
        </div>

        <nav aria-label="Ana menü" class="custom-scroll flex-1 overflow-y-auto px-3 pb-4">
          <div class="flex items-center justify-between px-3 pb-1 pt-2">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {{ 'shell.moduleGroups' | t }}
            </span>
            <button
              type="button"
              (click)="toggleAllGroups()"
              class="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              [attr.aria-label]="
                collapsedGroups().length ? 'Tüm menü gruplarını aç' : 'Tüm menü gruplarını daralt'
              "
            >
              <span class="material-symbols-rounded !text-xs" aria-hidden="true">
                {{ collapsedGroups().length ? 'unfold_more' : 'unfold_less' }}
              </span>
              {{ (collapsedGroups().length ? 'shell.expandAll' : 'shell.collapseAll') | t }}
            </button>
          </div>

          @for (group of navigation; track group.label) {
            <div class="mt-2 first:mt-1">
              <button
                type="button"
                (click)="toggleGroup(group.label)"
                [attr.aria-expanded]="isGroupOpen(group.label)"
                class="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-start text-[11px] font-bold uppercase tracking-wider text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
              >
                <span>{{ (group.labelKey ?? group.label) | t }}</span>
                <span class="flex items-center gap-1.5">
                  @if (!isGroupOpen(group.label) && groupBadgeCount(group); as total) {
                    <span
                      class="tabular rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-extrabold text-violet-700 dark:bg-violet-950 dark:text-violet-300"
                    >
                      {{ total }}
                    </span>
                  }
                  <span
                    class="material-symbols-rounded !text-base transition-transform duration-200"
                    [class.-rotate-90]="!isGroupOpen(group.label)"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </span>
              </button>

              @if (isGroupOpen(group.label)) {
                <ul class="mt-0.5 space-y-0.5">
                  @for (item of group.items; track item.path) {
                    <li>
                      <a
                        [routerLink]="item.path"
                        routerLinkActive="!bg-violet-50 !text-violet-700 dark:!bg-violet-500/15 dark:!text-violet-200"
                        #rla="routerLinkActive"
                        [attr.aria-current]="rla.isActive ? 'page' : null"
                        class="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                        (click)="mobileOpen.set(false)"
                      >
                        <span
                          class="nav-icon material-symbols-rounded"
                          [class.icon-fill]="rla.isActive"
                          aria-hidden="true"
                          >{{ item.icon }}</span
                        >
                        <span class="flex-1">{{ (item.labelKey ?? item.label) | t }}</span>
                        @if (isNavLocked(item.path)) {
                          <span
                            class="material-symbols-rounded !text-base text-rose-500"
                            aria-label="Kilitli ekran"
                            title="Paket veya rol kısıtlaması"
                            >lock</span
                          >
                        } @else if (badge(item.path); as count) {
                          <span
                            class="tabular rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 group-hover:bg-white dark:bg-slate-800 dark:text-slate-300"
                            >{{ count }}</span
                          >
                        }
                      </a>
                    </li>
                  }
                </ul>
              }
            </div>
          }
        </nav>

        <div class="border-t border-slate-100 p-3 dark:border-slate-800">
          @if (subs.isSample()) {
            <div
              class="mb-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
            >
              <span class="material-symbols-rounded !text-base">science</span>Demo hesabı · örnek
              veriler
            </div>
          } @else if (subs.state(); as s) {
            <a
              routerLink="/billing"
              class="mb-2 block rounded-xl px-3 py-2.5 text-[11px] font-semibold transition"
              [class]="trialPillClass()"
              (click)="mobileOpen.set(false)"
            >
              <span class="flex items-center gap-2">
                <span class="material-symbols-rounded !text-base" aria-hidden="true">{{
                  s.expired ? 'lock_clock' : s.trialing ? 'hourglass_top' : 'workspace_premium'
                }}</span>
                <span class="flex-1">
                  @if (s.expired) {
                    Süre doldu · paket seçin
                  } @else if (s.trialing) {
                    Deneme · {{ s.daysLeft }} gün {{ s.hoursLeft }} sa kaldı
                  } @else {
                    {{ s.plan.name }} · {{ s.daysLeft }} gün kaldı
                  }
                </span>
                @if (s.trialing) {
                  <span class="font-bold underline">Yükselt</span>
                }
              </span>
              @if (!s.expired) {
                <span class="mt-2 block h-1 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                  <span
                    class="block h-full rounded-full bg-current"
                    [style.width.%]="s.trialUsedPct"
                  ></span>
                </span>
              }
            </a>
          }
          <div class="flex items-center gap-3 rounded-xl p-2">
            <app-avatar [name]="auth.session()?.name ?? '?'" size="sm" />
            <div class="min-w-0 flex-1">
              <strong class="block truncate text-xs">{{ auth.session()?.name }}</strong>
              <span class="block truncate text-[11px] text-slate-500">{{ userSubtitle() }}</span>
            </div>
            <button
              type="button"
              class="odv-icon-btn !size-9"
              (click)="logout()"
              aria-label="Güvenli çıkış"
            >
              <span class="material-symbols-rounded !text-lg">logout</span>
            </button>
          </div>
          <div class="mt-1 text-center"><odv-version-badge /></div>
        </div>
      </aside>

      <div class="lg:ms-[260px]">
        <header
          class="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80 sm:px-6"
        >
          <button
            class="odv-icon-btn lg:hidden"
            type="button"
            (click)="mobileOpen.set(true)"
            aria-label="Menüyü aç"
          >
            <span class="material-symbols-rounded">menu</span>
          </button>
          <form
            class="relative hidden max-w-md flex-1 md:block"
            role="search"
            (submit)="search($event, searchInput.value)"
          >
            <label class="sr-only" for="global-search">Danışan ara</label>
            <span
              class="material-symbols-rounded pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400"
              >search</span
            >
            <input
              #searchInput
              id="global-search"
              type="search"
              class="odv-input !py-2 pe-16 ps-10"
              placeholder="Danışan ara…"
              autocomplete="off"
            />
            <button
              type="button"
              (click)="paletteOpen.set(true)"
              aria-label="Hızlı komut paletini aç (Ctrl+K)"
              class="absolute end-2 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Ctrl K
            </button>
          </form>
          <div class="ms-auto flex items-center gap-2.5">
            <button
              type="button"
              class="odv-icon-btn md:hidden"
              (click)="paletteOpen.set(true)"
              aria-label="Hızlı arama ve komut paleti"
            >
              <span class="material-symbols-rounded !text-lg">search</span>
            </button>

            <!-- Canlı Mesaj & Talep Bildirim Kısa Yolları -->
            <div class="flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-800/60">
              <odv-notification-bell />
              <a
                routerLink="/messages"
                class="relative inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-white hover:text-violet-700 hover:shadow-2xs dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-violet-300"
                aria-label="Danışan mesajları"
                title="Danışan mesajları"
              >
                <span class="material-symbols-rounded !text-[18px]" aria-hidden="true">forum</span>
                <span class="hidden xl:inline">Mesajlar</span>
                @if (badge('/messages'); as unreadCount) {
                  <span class="tabular rounded-full bg-violet-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                    {{ unreadCount }}
                  </span>
                }
              </a>

              <a
                routerLink="/requests"
                class="relative inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-white hover:text-amber-700 hover:shadow-2xs dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-amber-300"
                aria-label="Danışan talepleri"
                title="Randevu ve plan talepleri"
              >
                <span class="material-symbols-rounded !text-[18px]" aria-hidden="true">assignment</span>
                <span class="hidden xl:inline">Talepler</span>
                @if (badge('/requests'); as reqCount) {
                  <span class="tabular rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                    {{ reqCount }}
                  </span>
                }
              </a>
            </div>

            <!-- Birleşik Dil & Tema Kapsülü -->
            <div class="flex items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-800/60">
              <div class="relative flex items-center rounded-xl px-2 py-1 transition hover:bg-white dark:hover:bg-slate-900">
                <span class="material-symbols-rounded pointer-events-none !text-[17px] text-slate-400" aria-hidden="true">
                  language
                </span>
                <label class="sr-only" for="language">Dil seçimi</label>
                <select
                  id="language"
                  class="cursor-pointer appearance-none bg-transparent ps-1.5 pe-4 text-xs font-bold text-slate-700 outline-none dark:text-slate-200"
                  [value]="i18n.currentLang()"
                  (change)="setLanguage($any($event.target).value)"
                >
                  @for (language of i18n.options; track language.code) {
                    <option [value]="language.code" class="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                      {{ language.nativeName }}
                    </option>
                  }
                </select>
                <span class="material-symbols-rounded pointer-events-none absolute end-1 !text-sm text-slate-400" aria-hidden="true">
                  expand_more
                </span>
              </div>

              <span class="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true"></span>

              <button
                type="button"
                class="grid size-7 place-items-center rounded-xl text-slate-600 transition hover:bg-white hover:text-violet-600 hover:shadow-2xs dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-amber-300"
                (click)="theme.toggle()"
                [attr.aria-label]="theme.dark() ? 'Açık temaya geç' : 'Koyu temaya geç'"
                [title]="theme.dark() ? 'Açık temaya geç' : 'Koyu temaya geç'"
              >
                <span class="material-symbols-rounded !text-[18px]">{{
                  theme.dark() ? 'light_mode' : 'dark_mode'
                }}</span>
              </button>

              <span class="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true"></span>

              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-bold text-slate-600 transition hover:bg-white hover:text-violet-700 hover:shadow-2xs dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-violet-300"
                (click)="triggerScreenLock()"
                aria-label="Ekranı kilitle (Alt+L)"
                title="Ekranı PIN ile kilitle (Alt+L)"
              >
                <span class="material-symbols-rounded !text-[18px]">lock</span>
                <span class="hidden xl:inline">{{ screenLock.hasPin() ? 'Kilitle' : 'PIN Belirle' }}</span>
              </button>
            </div>

            <!-- Uzman Profil Kısa Yolu -->
            <a
              routerLink="/settings"
              class="hidden items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-2.5 py-1.5 shadow-2xs transition hover:border-violet-300 sm:flex dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-700"
              title="Klinik ve uzman ayarları"
            >
              <app-avatar [name]="auth.session()?.name ?? 'Diyetisyen'" size="sm" />
              <div class="hidden max-w-36 leading-tight lg:block">
                <strong class="block truncate text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  {{ auth.session()?.name }}
                </strong>
                <span class="block truncate text-[10px] font-semibold text-slate-400">
                  {{ userSubtitle() }}
                </span>
              </div>
            </a>
          </div>
        </header>
        <main id="main" class="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8"><router-outlet /></main>
      </div>

      <app-quick-action-host />

      @if (paletteOpen()) {
        <div
          class="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-16 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Hızlı arama ve komut paleti"
          (click)="paletteOpen.set(false)"
        >
          <div
            class="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <span class="material-symbols-rounded text-violet-600" aria-hidden="true">bolt</span>
              <label class="sr-only" for="palette-input">Komut veya danışan ara</label>
              <input
                id="palette-input"
                type="search"
                class="flex-1 bg-transparent text-sm font-medium outline-none"
                placeholder="Danışan adı, hızlı işlem veya modül yazın…"
                [value]="paletteQuery()"
                (input)="paletteQuery.set($any($event.target).value)"
                autocomplete="off"
              />
              <button
                type="button"
                class="rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                (click)="paletteOpen.set(false)"
              >
                ESC
              </button>
            </div>

            <div class="custom-scroll max-h-96 space-y-4 overflow-y-auto p-4">
              <div>
                <p class="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Hızlı Klinik İşlemler
                </p>
                <div class="grid gap-1.5 sm:grid-cols-2">
                  <button
                    type="button"
                    (click)="runQuickAction('client-new')"
                    class="flex items-center gap-2.5 rounded-xl border border-slate-100 p-2.5 text-start text-xs font-bold hover:border-violet-300 hover:bg-violet-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span class="material-symbols-rounded !text-base text-violet-600">person_add</span>
                    Yeni Danışan Ekle
                  </button>
                  <button
                    type="button"
                    (click)="runQuickAction('plan')"
                    class="flex items-center gap-2.5 rounded-xl border border-slate-100 p-2.5 text-start text-xs font-bold hover:border-violet-300 hover:bg-violet-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span class="material-symbols-rounded !text-base text-emerald-600"
                      >restaurant_menu</span
                    >
                    Yeni Beslenme Programı
                  </button>
                  <button
                    type="button"
                    (click)="runQuickAction('measurement')"
                    class="flex items-center gap-2.5 rounded-xl border border-slate-100 p-2.5 text-start text-xs font-bold hover:border-violet-300 hover:bg-violet-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span class="material-symbols-rounded !text-base text-sky-600"
                      >monitor_weight</span
                    >
                    InBody / Ölçüm Kaydet
                  </button>
                  <button
                    type="button"
                    (click)="runQuickAction('consultation')"
                    class="flex items-center gap-2.5 rounded-xl border border-slate-100 p-2.5 text-start text-xs font-bold hover:border-violet-300 hover:bg-violet-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span class="material-symbols-rounded !text-base text-amber-600">event</span>
                    Yeni Randevu Planla
                  </button>
                </div>
              </div>

              <div>
                <p class="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Danışanlar ({{ paletteClients().length }})
                </p>
                <ul class="space-y-1">
                  @for (v of paletteClients(); track v.client.id) {
                    <li>
                      <button
                        type="button"
                        (click)="openClientFromPalette(v.client.id)"
                        class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-start text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span class="flex items-center gap-2.5">
                          <app-avatar [name]="v.fullName" size="sm" />
                          <span>
                            <strong class="block text-slate-800 dark:text-white">{{
                              v.fullName
                            }}</strong>
                            <span class="text-[11px] text-slate-500"
                              >{{ v.currentWeightKg }} kg → Hedef {{ v.client.targetWeightKg }} kg ·
                              TDEE {{ v.tdee }} kcal</span
                            >
                          </span>
                        </span>
                        <span class="odv-badge odv-tone-primary">360° Profil Aç</span>
                      </button>
                    </li>
                  } @empty {
                    <li class="px-2 py-2 text-xs text-slate-400">Eşleşen danışan bulunamadı.</li>
                  }
                </ul>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- HIZLI PIN BELİRLEME MODALI (Henüz PIN Yoksa Üst Bardaki Kilit Butonuna Tıklanınca Açılır) -->
      @if (pinSetupOpen()) {
        <div
          class="fixed inset-0 z-[85] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Ekran kilidi PIN belirle"
        >
          <div class="odv-card w-full max-w-md space-y-4 p-6 shadow-2xl">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="grid size-10 place-items-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                  <span class="material-symbols-rounded" aria-hidden="true">pin</span>
                </span>
                <div>
                  <span class="odv-eyebrow text-violet-600">KVKK Ekran Kilidi</span>
                  <h2 class="text-base font-extrabold">4 veya 6 Haneli PIN Belirleyin</h2>
                </div>
              </div>
              <button
                type="button"
                class="odv-icon-btn !size-8"
                aria-label="Kapat"
                (click)="pinSetupOpen.set(false)"
              >
                <span class="material-symbols-rounded !text-base">close</span>
              </button>
            </div>

            <p class="text-xs text-slate-500">
              Masa başından ayrılırken danışan verilerini gizlemek için 4 veya 6 haneli bir PIN kodu seçin.
            </p>

            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                (click)="setSetupPinLength(4)"
                class="rounded-xl border py-2 text-xs font-extrabold transition"
                [class]="
                  setupPinLength() === 4
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                "
              >
                4 Haneli PIN
              </button>
              <button
                type="button"
                (click)="setSetupPinLength(6)"
                class="rounded-xl border py-2 text-xs font-extrabold transition"
                [class]="
                  setupPinLength() === 6
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                "
              >
                6 Haneli PIN
              </button>
            </div>

            <label class="block">
              <span class="odv-label">PIN Kodunuz ({{ setupPinLength() }} Rakam)</span>
              <input
                type="password"
                inputmode="numeric"
                pattern="[0-9]*"
                [attr.maxlength]="setupPinLength()"
                class="odv-input mt-1 text-center font-mono text-xl tracking-[0.45em]"
                [placeholder]="setupPinLength() === 4 ? '••••' : '••••••'"
                [value]="setupPinValue()"
                (input)="onSetupPinInput($any($event.target).value)"
              />
            </label>

            @if (setupPinError()) {
              <p class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                {{ setupPinError() }}
              </p>
            }

            <div class="flex gap-2 pt-1">
              <button
                type="button"
                class="odv-btn-primary flex-1 justify-center"
                (click)="saveAndLockFromModal()"
              >
                <span class="material-symbols-rounded !text-base">lock</span>
                PIN Kaydet ve Ekranı Kilitle
              </button>
              <button type="button" class="odv-btn-ghost" (click)="pinSetupOpen.set(false)">
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      }

      <!-- TAM EKRAN KVKK PIN KİLİT EKRANI (4 veya 6 Haneli Numpad + Klavye Desteği) -->
      @if (screenLock.locked()) {
        <div
          class="fixed inset-0 z-[95] grid place-items-center bg-slate-950/85 p-4 backdrop-blur-xl"
          role="dialog"
          aria-modal="true"
          aria-label="Ekran kilitli, PIN girin"
        >
          <div class="w-full max-w-sm rounded-3xl border border-white/15 bg-slate-900/95 p-6 text-center text-white shadow-2xl space-y-5">
            <div class="space-y-2">
              <div class="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-500/30">
                <span class="material-symbols-rounded !text-3xl" aria-hidden="true">lock</span>
              </div>
              <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
                <span class="size-1.5 rounded-full bg-emerald-400"></span>
                KVKK Ekran Kilidi Aktif
              </span>
              <h2 class="text-lg font-extrabold">{{ auth.session()?.name ?? 'Uzman Diyetisyen' }}</h2>
              <p class="text-xs text-slate-400">
                Devam etmek için {{ screenLock.pinLength() }} haneli klinik PIN kodunuzu girin
              </p>
            </div>

            <!-- Görsel PIN Noktaları (4 veya 6 Hane) -->
            <div class="flex justify-center gap-3 py-1" aria-label="Girilen PIN haneleri">
              @for (dot of pinDots(); track $index) {
                <span
                  class="size-4 rounded-full border-2 transition-all duration-150"
                  [class]="
                    dot
                      ? 'scale-110 border-violet-400 bg-violet-400 shadow-[0_0_12px] shadow-violet-400'
                      : 'border-slate-600 bg-slate-800/80'
                  "
                ></span>
              }
            </div>

            @if (unlockError()) {
              <p role="alert" class="rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-200">
                {{ unlockError() }}
              </p>
            }

            <!-- Dokunmatik / Fare Numpad -->
            <div class="grid grid-cols-3 gap-2.5">
              @for (digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9']; track digit) {
                <button
                  type="button"
                  (click)="appendUnlockDigit(digit)"
                  class="h-12 rounded-2xl border border-white/10 bg-white/5 text-lg font-extrabold tabular transition hover:bg-violet-600/40 active:scale-95"
                >
                  {{ digit }}
                </button>
              }
              <button
                type="button"
                (click)="clearUnlockPin()"
                class="h-12 rounded-2xl border border-white/10 bg-white/5 text-xs font-bold text-slate-300 transition hover:bg-white/10"
              >
                Temizle
              </button>
              <button
                type="button"
                (click)="appendUnlockDigit('0')"
                class="h-12 rounded-2xl border border-white/10 bg-white/5 text-lg font-extrabold tabular transition hover:bg-violet-600/40 active:scale-95"
              >
                0
              </button>
              <button
                type="button"
                (click)="backspaceUnlockPin()"
                aria-label="Son rakamı sil"
                class="grid h-12 place-items-center rounded-2xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10"
              >
                <span class="material-symbols-rounded !text-xl">backspace</span>
              </button>
            </div>

            <div class="border-t border-white/10 pt-3">
              <button
                type="button"
                class="text-xs font-semibold text-slate-400 underline hover:text-white"
                (click)="logout()"
              >
                PIN kodumu unuttum · Güvenli çıkış yap
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AppShell {
  readonly product = PRODUCT;
  readonly navigation = PRODUCT_NAVIGATION;
  readonly auth = inject(AuthStore);
  readonly screenLock = inject(ScreenLockStore);
  readonly subs = inject(SubscriptionStore);
  readonly i18n = inject(I18nStore);
  readonly theme = inject(ThemeStore);
  readonly qa = inject(QuickActions);
  private readonly store = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly engage = inject(EngageStore);
  private readonly router = inject(Router);
  private readonly referrals = inject(ReferralStore);
  private readonly partnerClaim = inject(PartnerClaim);
  private readonly notify = inject(Notify);
  private readonly navStorageKey = 'odivon:nav-collapsed';
  readonly mobileOpen = signal(false);
  readonly paletteOpen = signal(false);
  readonly paletteQuery = signal('');
  readonly collapsedGroups = signal<string[]>(this.restoreCollapsedGroups());

  // Screen Lock & PIN Modal Signals
  readonly pinSetupOpen = signal(false);
  readonly setupPinLength = signal<PinLength>(4);
  readonly setupPinValue = signal('');
  readonly setupPinError = signal('');
  readonly unlockPinEntry = signal('');
  readonly unlockError = signal('');
  readonly pinDots = computed(() => {
    const len = this.screenLock.pinLength();
    const entered = this.unlockPinEntry().length;
    return Array.from({ length: len }, (_, i) => i < entered);
  });

  readonly paletteClients = computed(() => {
    const q = this.paletteQuery().trim().toLocaleLowerCase('tr');
    const list = this.store.activeClients();
    if (!q) return list.slice(0, 5);
    return list
      .filter(
        (v) =>
          v.fullName.toLocaleLowerCase('tr').includes(q) ||
          v.client.email.toLocaleLowerCase('tr').includes(q),
      )
      .slice(0, 6);
  });

  readonly trialPillClass = computed(() => {
    const s = this.subs.state();
    if (s?.expired) return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
    if (s?.trialing && s.daysLeft <= 3)
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
    if (s?.trialing)
      return 'bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-200';
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
  });

  readonly userSubtitle = computed(() => {
    const roleLabel = staffRoleById(this.auth.staffRole()).label;
    return roleLabel;
  });

  isNavLocked(path: string): boolean {
    return this.subs.isRouteLocked(path) || !this.auth.canAccessPath(path);
  }

  private readonly badges = computed<Record<string, number>>(() => ({
    '/clients': this.store.activeClients().length,
    '/consultations': this.store.todaysConsultations().filter((c) => c.status === 'scheduled')
      .length,
    '/messages': this.portal.dietitianUnread(),
    '/requests': this.portal.openRequestCount(),
    '/tasks': this.portal.overdueTaskCount(),
    '/engage': this.engage.pendingMealLogs().length,
    '/site': this.engage.pendingBookings().length + this.engage.openOrders().length,
  }));

  constructor() {
    this.i18n.setLanguage(this.i18n.currentLang());
    void this.referrals
      .claimPending()
      .then((claimed) => {
        if (claimed) {
          this.notify.success(
            'Davetiniz işlendi',
            'Meslektaşınızın davetiyle deneme süreniz 30 güne uzatıldı.',
          );
        }
      })
      // A partner code goes after the clinic invitation: MainAPI keeps one of the two.
      .then(() => this.partnerClaim.claimPending())
      .then((claimed) => {
        if (claimed) this.notify.success('Satış ortağı kodu işlendi', 'Kliniğiniz Odivon satış ortağınızla eşleştirildi.');
      });
  }

  badge(path: string): number {
    return this.badges()[path] ?? 0;
  }

  isGroupOpen(label: string): boolean {
    return !this.collapsedGroups().includes(label);
  }

  toggleGroup(label: string): void {
    const current = this.collapsedGroups();
    const next = current.includes(label)
      ? current.filter((x) => x !== label)
      : [...current, label];
    this.saveCollapsedGroups(next);
  }

  toggleAllGroups(): void {
    const next =
      this.collapsedGroups().length > 0 ? [] : this.navigation.map((g) => g.label);
    this.saveCollapsedGroups(next);
  }

  groupBadgeCount(group: NavigationGroup): number {
    return group.items.reduce((sum, item) => sum + this.badge(item.path), 0);
  }

  private saveCollapsedGroups(list: string[]): void {
    try {
      localStorage.setItem(this.navStorageKey, JSON.stringify(list));
    } catch {
      // keep in memory
    }
    this.collapsedGroups.set(list);
  }

  private restoreCollapsedGroups(): string[] {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.navStorageKey) ?? 'null');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  search(event: Event, value: string): void {
    event.preventDefault();
    void this.router.navigate(['/clients'], { queryParams: { q: value.trim() || null } });
  }

  setLanguage(value: string): void {
    this.i18n.setLanguage(value as SupportedLang);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }

  onGlobalKeydown(event: KeyboardEvent): void {
    if (this.screenLock.locked()) {
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        this.appendUnlockDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        this.backspaceUnlockPin();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.clearUnlockPin();
      }
      return;
    }
    if (event.altKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      this.triggerScreenLock();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteOpen.update((v) => !v);
      if (this.paletteOpen()) {
        queueMicrotask(() => document.getElementById('palette-input')?.focus());
      }
    } else if (event.key === 'Escape' && this.pinSetupOpen()) {
      this.pinSetupOpen.set(false);
    } else if (event.key === 'Escape' && this.paletteOpen()) {
      this.paletteOpen.set(false);
    }
  }

  triggerScreenLock(): void {
    this.unlockPinEntry.set('');
    this.unlockError.set('');
    if (this.screenLock.hasPin()) {
      this.screenLock.lock();
      return;
    }
    this.setupPinLength.set(this.screenLock.pinLength());
    this.setupPinValue.set('');
    this.setupPinError.set('');
    this.pinSetupOpen.set(true);
  }

  setSetupPinLength(len: PinLength): void {
    this.setupPinLength.set(len);
    this.setupPinValue.update((v) => v.slice(0, len));
    this.setupPinError.set('');
  }

  onSetupPinInput(raw: string): void {
    this.setupPinValue.set(raw.replace(/\D/g, '').slice(0, this.setupPinLength()));
    this.setupPinError.set('');
  }

  saveAndLockFromModal(): void {
    const res = this.screenLock.configurePin(this.setupPinValue(), this.setupPinLength());
    if (!res.ok) {
      this.setupPinError.set(res.error ?? 'Geçersiz PIN kodu.');
      return;
    }
    this.pinSetupOpen.set(false);
    this.setupPinValue.set('');
    this.unlockPinEntry.set('');
    this.unlockError.set('');
    this.screenLock.lock();
  }

  appendUnlockDigit(digit: string): void {
    const targetLen = this.screenLock.pinLength();
    const next = (this.unlockPinEntry() + digit).slice(0, targetLen);
    this.unlockPinEntry.set(next);
    this.unlockError.set('');
    if (next.length === targetLen) {
      const res = this.screenLock.unlock(next);
      if (res.ok) {
        this.unlockPinEntry.set('');
        this.unlockError.set('');
      } else if (res.forceLogout) {
        void this.router.navigateByUrl('/login');
      } else {
        this.unlockPinEntry.set('');
        this.unlockError.set(res.error ?? 'Hatalı PIN kodu.');
      }
    }
  }

  backspaceUnlockPin(): void {
    this.unlockPinEntry.update((v) => v.slice(0, -1));
    this.unlockError.set('');
  }

  clearUnlockPin(): void {
    this.unlockPinEntry.set('');
    this.unlockError.set('');
  }

  runQuickAction(kind: 'client-new' | 'plan' | 'measurement' | 'consultation'): void {
    this.paletteOpen.set(false);
    this.qa.open(kind);
  }

  openClientFromPalette(clientId: string): void {
    this.paletteOpen.set(false);
    this.qa.open('client-detail', clientId);
  }
}
