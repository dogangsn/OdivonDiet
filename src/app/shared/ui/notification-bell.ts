import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  ClientNotification,
  ClientNotificationKind,
  NOTIFICATION_KIND_META,
  NotificationStore,
} from '../../core/data/notification-store';
import { QuickActions } from '../../features/forms/quick-actions';

type Filter = 'all' | 'unread' | ClientNotificationKind;

const FILTERS: readonly { key: Filter; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: 'unread', label: 'Okunmamış' },
  { key: 'meal_log', label: 'Öğün' },
  { key: 'measurement', label: 'Ölçüm' },
  { key: 'message', label: 'Mesaj' },
  { key: 'request', label: 'Talep' },
];

/** Header bell: what clients did (meal photos, weigh-ins, messages, ...) with unread count. */
@Component({
  selector: 'odv-notification-bell',
  host: {
    class: 'relative',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
  template: `
    <button
      type="button"
      class="relative inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-white hover:text-emerald-700 hover:shadow-2xs dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-emerald-300"
      [attr.aria-expanded]="open()"
      aria-controls="client-notifications"
      [attr.aria-label]="store.unreadCount() ? 'Danışan bildirimleri, ' + store.unreadCount() + ' okunmamış' : 'Danışan bildirimleri'"
      title="Danışan bildirimleri"
      (click)="toggle()"
    >
      <span class="material-symbols-rounded !text-[18px]" [class.icon-fill]="store.unreadCount() > 0" aria-hidden="true"
        >notifications</span
      >
      <span class="hidden xl:inline">Bildirimler</span>
      @if (store.unreadCount(); as count) {
        <span class="tabular rounded-full bg-emerald-600 px-1.5 text-[10px] font-extrabold text-white">{{
          count > 99 ? '99+' : count
        }}</span>
      }
    </button>

    @if (open()) {
      <section
        id="client-notifications"
        role="dialog"
        aria-label="Danışan bildirimleri"
        class="fixed inset-x-3 top-16 z-40 flex sm:absolute sm:inset-x-auto sm:start-0 sm:top-full sm:mt-2 max-h-[min(70vh,560px)] sm:w-[400px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header class="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h2 class="text-sm font-extrabold text-slate-900 dark:text-white">Danışan bildirimleri</h2>
          @if (store.unreadCount()) {
            <span class="tabular rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              >{{ store.unreadCount() }} yeni</span
            >
          }
          <button
            type="button"
            class="ms-auto text-xs font-bold text-violet-700 hover:underline disabled:opacity-40 dark:text-violet-300"
            [disabled]="!store.unreadCount()"
            (click)="store.markAllRead()"
          >
            Tümünü okundu say
          </button>
        </header>

        <div class="flex gap-1 overflow-x-auto px-3 py-2" role="group" aria-label="Bildirim süzgeci">
          @for (f of filters; track f.key) {
            <button
              type="button"
              class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition"
              [class]="filter() === f.key ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'"
              [attr.aria-pressed]="filter() === f.key"
              (click)="filter.set(f.key)"
            >
              {{ f.label }}
            </button>
          }
        </div>

        <ul class="flex-1 overflow-y-auto pb-2">
          @for (n of visible(); track n.id) {
            <li>
              <button
                type="button"
                class="flex w-full items-start gap-3 px-4 py-2.5 text-start transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                [class.bg-emerald-50/40]="!n.read"
                (click)="openItem(n)"
              >
                <span class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl {{ meta[n.kind].tone }}" aria-hidden="true">
                  <span class="material-symbols-rounded !text-[18px]">{{ meta[n.kind].icon }}</span>
                </span>
                <span class="min-w-0 flex-1">
                  <span class="flex items-center gap-1.5">
                    <span class="truncate text-[13px] font-extrabold text-slate-900 dark:text-white">{{ n.clientName }}</span>
                    @if (!n.read) {
                      <span class="size-2 shrink-0 rounded-full bg-emerald-500"><span class="sr-only">okunmamış</span></span>
                    }
                    <span class="ms-auto shrink-0 text-[11px] text-slate-400">{{ ago(n.at) }}</span>
                  </span>
                  <span class="block text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">{{ n.title }}</span>
                  @if (n.body) {
                    <span class="line-clamp-2 block text-[12px] text-slate-500 dark:text-slate-400">{{ n.body }}</span>
                  }
                </span>
                @if (n.image) {
                  <img [src]="n.image" alt="" loading="lazy" class="size-12 shrink-0 rounded-lg object-cover" />
                }
              </button>
            </li>
          } @empty {
            <li class="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <span class="material-symbols-rounded mb-2 block !text-3xl text-slate-300" aria-hidden="true">notifications_off</span>
              {{ filter() === 'all' ? 'Danışanlarınız öğün fotoğrafı, ölçüm ya da mesaj gönderdiğinde burada görünür.' : 'Bu süzgece uyan bildirim yok.' }}
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class NotificationBell {
  readonly store = inject(NotificationStore);
  private readonly router = inject(Router);
  private readonly qa = inject(QuickActions);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly open = signal(false);
  readonly filter = signal<Filter>('all');
  readonly filters = FILTERS;
  readonly meta = NOTIFICATION_KIND_META;

  readonly visible = computed(() => {
    const f = this.filter();
    const items = this.store.items();
    if (f === 'all') return items;
    if (f === 'unread') return items.filter((n) => !n.read);
    return items.filter((n) => n.kind === f);
  });

  toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) void this.store.refresh();
  }

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  openItem(n: ClientNotification): void {
    void this.store.markRead(n);
    this.open.set(false);
    switch (n.kind) {
      case 'meal_log':
      case 'survey':
        void this.router.navigateByUrl('/engage');
        break;
      case 'message':
        void this.router.navigate(['/messages'], { queryParams: { client: n.clientId } });
        break;
      case 'request':
        void this.router.navigate(['/requests'], { queryParams: n.refId ? { id: n.refId } : {} });
        break;
      case 'task_done':
        void this.router.navigateByUrl('/tasks');
        break;
      default:
        this.qa.open('client-detail', n.clientId);
    }
  }

  ago(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.round(diff / 60_000);
    if (min < 1) return 'şimdi';
    if (min < 60) return `${min} dk`;
    const h = Math.round(min / 60);
    if (h < 24) return `${h} sa`;
    const d = Math.round(h / 24);
    if (d < 7) return `${d} gün`;
    return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  }
}
