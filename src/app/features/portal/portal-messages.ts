import { Component, computed, inject } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { MemberPortal } from '../../core/data/member-portal';
import { PortalStore } from '../../core/data/portal-store';
import { Avatar } from '../../shared/ui/avatar';
import { ChatThread } from '../messages/chat-thread';

@Component({
  selector: 'app-portal-messages',
  imports: [ChatThread, Avatar],
  template: `
    @if (member.clientId(); as clientId) {
      <div class="animate-fade-up odv-card flex h-[calc(100dvh-13rem)] min-h-[26rem] flex-col overflow-hidden lg:h-[calc(100dvh-10rem)]">
        <header class="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800 sm:px-5">
          <app-avatar [name]="dietitian()" size="sm" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-sm font-extrabold">{{ dietitian() }}</h1>
              <span
                class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <span class="size-1.5 rounded-full bg-emerald-500"></span>
                {{ portal.realtime.statusLabel() }}
              </span>
            </div>
            <p class="text-[11px] text-slate-500">Anlık soket bağlantısı aktif · Genellikle iş günleri içinde yanıt verir</p>
          </div>
          @if (auth.session()?.demo) {
            <button
              type="button"
              class="odv-btn-ghost hidden sm:inline-flex !py-1.5 !text-xs"
              (click)="portal.simulateIncomingRealtimeReply(clientId, 'member')"
            >
              <span class="material-symbols-rounded !text-sm" aria-hidden="true">bolt</span>Canlı Yanıt Testi
            </button>
          }
        </header>
        <app-chat-thread class="min-h-0 flex-1" [clientId]="clientId" viewer="member" />
      </div>
      <p class="mt-3 text-center text-[11px] text-slate-400">
        Acil sağlık sorunlarında mesaj yerine 112'yi arayın.
      </p>
    }
  `,
})
export class PortalMessages {
  readonly auth = inject(AuthStore);
  readonly member = inject(MemberPortal);
  readonly portal = inject(PortalStore);
  readonly dietitian = computed(() => (this.member.live() ? (this.member.dietitianName() ?? 'Diyetisyeniniz') : 'Dyt. Deniz Arslan'));
}
