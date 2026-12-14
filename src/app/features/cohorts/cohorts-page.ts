import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthStore } from '../../core/auth/auth-store';
import { CohortStore } from '../../core/data/cohort-store';
import { DietStore } from '../../core/data/diet-store';
import { Notify } from '../../core/notify/notify';
import {
  COHORT_STATUS_LABELS,
  COHORT_STATUS_TONES,
  CohortStatus,
  GroupCohort,
} from '../../domain/cohort.models';
import { isoDate } from '../../domain/diet-calc';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import { KpiCard } from '../../shared/ui/kpi-card';
import { PageHeader } from '../../shared/ui/page-header';
import { toneClass } from '../../shared/ui/tone';

@Component({
  selector: 'app-cohorts-page',
  imports: [FormsModule, DatePipe, DecimalPipe, PageHeader, KpiCard, EmptyState, Avatar],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Ölçeklenebilir Grup Programları"
        title="Grup Programları & 21 Günlük Kohortlar"
        description="Birden fazla danışanı tek bir kamp/meydan okuma grubunda toplayın; tek tıkla toplu mesaj ve toplu görev gönderin."
      >
        <button actions type="button" class="odv-btn-primary" (click)="formOpen.update((v) => !v)">
          <span class="material-symbols-rounded !text-lg" aria-hidden="true">
            {{ formOpen() ? 'close' : 'group_add' }}
          </span>
          {{ formOpen() ? 'Formu Kapat' : 'Yeni Grup Programı' }}
        </button>
      </app-page-header>

      <section class="grid gap-3 sm:grid-cols-3" aria-label="Grup programı özet metrikleri">
        <app-kpi-card
          label="Aktif Grup Programı"
          [value]="cohorts.activeCount() + ''"
          icon="groups"
          tone="primary"
        />
        <app-kpi-card
          label="Toplam Katılımcı"
          [value]="cohorts.totalEnrolled() + ''"
          icon="person_check"
          tone="positive"
        />
        <app-kpi-card
          label="Tahmini Grup Geliri"
          [value]="(cohorts.estimatedRevenueTl() | number: '1.0-0') + ' ₺'"
          icon="payments"
          tone="info"
        />
      </section>

      @if (formOpen()) {
        <section class="odv-card p-5" aria-label="Yeni grup programı oluştur">
          <h2 class="odv-section-title mb-3">Yeni Grup Programı / Kohort Tanımla</h2>
          <form class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" (submit)="createCohort($event)">
            <label class="block text-xs sm:col-span-2">
              <span class="odv-label">Program adı</span>
              <input
                type="text"
                class="odv-input mt-1"
                placeholder="Örn. 21 Gün Şekersiz & İnsülin Denge Grubu"
                [ngModel]="titleDraft()"
                (ngModelChange)="titleDraft.set($event)"
                name="cohortTitle"
                required
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Süre (gün)</span>
              <input
                type="number"
                min="7"
                max="180"
                class="odv-input mt-1"
                [ngModel]="durationDraft()"
                (ngModelChange)="durationDraft.set(+$event || 21)"
                name="cohortDuration"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Kişi başı ücret (₺)</span>
              <input
                type="number"
                min="0"
                step="50"
                class="odv-input mt-1"
                [ngModel]="priceDraft()"
                (ngModelChange)="priceDraft.set(+$event || 0)"
                name="cohortPrice"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Başlangıç tarihi</span>
              <input
                type="date"
                class="odv-input mt-1"
                [ngModel]="startDateDraft()"
                (ngModelChange)="startDateDraft.set($event)"
                name="cohortStart"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Durum</span>
              <select
                class="odv-input mt-1"
                [ngModel]="statusDraft()"
                (ngModelChange)="statusDraft.set($event)"
                name="cohortStatus"
              >
                <option value="active">Aktif Grup</option>
                <option value="upcoming">Başlayacak</option>
                <option value="completed">Tamamlandı</option>
              </select>
            </label>
            <label class="block text-xs sm:col-span-2">
              <span class="odv-label">Kısa açıklama</span>
              <input
                type="text"
                class="odv-input mt-1"
                placeholder="Grup hedefleri, haftalık kontrol ve kurallar…"
                [ngModel]="descDraft()"
                (ngModelChange)="descDraft.set($event)"
                name="cohortDesc"
              />
            </label>
            <div class="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
              <button type="button" class="odv-btn-ghost text-xs" (click)="formOpen.set(false)">
                Vazgeç
              </button>
              <button type="submit" class="odv-btn-primary text-xs">Grubu Oluştur</button>
            </div>
          </form>
        </section>
      }

      @if (cohorts.cohorts().length) {
        <div class="grid gap-6 lg:grid-cols-[340px_1fr]">
          <!-- Grup listesi -->
          <aside class="space-y-3" aria-label="Grup programları listesi">
            @for (c of cohorts.cohorts(); track c.id) {
              <button
                type="button"
                (click)="selectedId.set(c.id)"
                class="odv-card block w-full p-4 text-start transition"
                [class.ring-2]="selected()?.id === c.id"
                [class.ring-violet-500]="selected()?.id === c.id"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="odv-badge" [class]="toneClass(statusTones[c.status])">
                    {{ statusLabels[c.status] }}
                  </span>
                  <span class="tabular text-xs font-bold text-slate-500">{{ c.durationDays }} gün</span>
                </div>
                <h3 class="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">{{ c.title }}</h3>
                <p class="mt-1 line-clamp-2 text-xs text-slate-500">{{ c.description }}</p>
                <div class="mt-3 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>{{ c.memberIds.length }} katılımcı</span>
                  <span class="tabular">{{ c.priceTl | number: '1.0-0' }} ₺</span>
                </div>
              </button>
            }
          </aside>

          <!-- Seçili grup detayı & toplu gönderim -->
          @if (selected(); as c) {
            <section class="space-y-5">
              <div class="odv-card p-5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="odv-badge" [class]="toneClass(statusTones[c.status])">
                        {{ statusLabels[c.status] }}
                      </span>
                      <span class="text-xs text-slate-400">
                        Başlangıç: {{ c.startDate | date: 'd MMM y' }} · {{ c.durationDays }} gün
                      </span>
                    </div>
                    <h2 class="mt-1 text-lg font-extrabold">{{ c.title }}</h2>
                    <p class="mt-0.5 text-xs text-slate-500">{{ c.description }}</p>
                  </div>
                  <button
                    type="button"
                    class="odv-btn-ghost !min-h-8 text-xs text-rose-600"
                    (click)="confirmDelete(c)"
                  >
                    <span class="material-symbols-rounded !text-base" aria-hidden="true">delete</span>
                    Grubu Sil
                  </button>
                </div>

                <!-- Katılımcı Seçimi -->
                <div class="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div class="flex items-center justify-between">
                    <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Grup Katılımcıları ({{ c.memberIds.length }} / {{ diet.clients().length }})
                    </h3>
                    <span class="tabular text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      Ort. İlerleme: %{{ avgProgress() }}
                    </span>
                  </div>
                  <div class="mt-2.5 flex flex-wrap gap-2">
                    @for (cl of diet.clients(); track cl.id) {
                      <button
                        type="button"
                        (click)="cohorts.toggleMember(c.id, cl.id)"
                        [attr.aria-pressed]="c.memberIds.includes(cl.id)"
                        class="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition"
                        [class]="
                          c.memberIds.includes(cl.id)
                            ? 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-200'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        "
                      >
                        <app-avatar [name]="cl.firstName + ' ' + cl.lastName" size="sm" />
                        <span>{{ cl.firstName }} {{ cl.lastName }}</span>
                      </button>
                    }
                  </div>
                </div>
              </div>

              <!-- Toplu Mesaj & Toplu Görev Dağıtımı -->
              <div class="grid gap-4 md:grid-cols-2">
                <form class="odv-card space-y-3 p-5" (submit)="sendGroupMessage($event, c.id)">
                  <h3 class="odv-section-title text-sm">Tek Tıkla Toplu Grup Mesajı</h3>
                  <textarea
                    rows="3"
                    class="odv-input text-xs"
                    placeholder="Tüm katılımcıların portal sohbetine gidecek motivasyon veya duyuru mesajını yazın…"
                    [ngModel]="msgBody()"
                    (ngModelChange)="msgBody.set($event)"
                    name="groupMsg"
                    aria-label="Toplu grup mesajı"
                    required
                  ></textarea>
                  <button
                    type="submit"
                    class="odv-btn-primary w-full text-xs"
                    [disabled]="!c.memberIds.length || !msgBody().trim()"
                  >
                    <span class="material-symbols-rounded !text-base" aria-hidden="true">campaign</span>
                    {{ c.memberIds.length }} Katılımcıya Mesaj Gönder
                  </button>
                </form>

                <form class="odv-card space-y-3 p-5" (submit)="sendGroupTask($event, c.id)">
                  <h3 class="odv-section-title text-sm">Tek Tıkla Toplu Grup Görevi Ata</h3>
                  <input
                    type="text"
                    class="odv-input text-xs"
                    placeholder="Görev başlığı (Örn. Bugün 2.5 L su + 8.000 adım)"
                    [ngModel]="taskTitle()"
                    (ngModelChange)="taskTitle.set($event)"
                    name="groupTaskTitle"
                    aria-label="Toplu görev başlığı"
                    required
                  />
                  <div class="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      class="odv-input text-xs"
                      placeholder="Açıklama / not"
                      [ngModel]="taskNotes()"
                      (ngModelChange)="taskNotes.set($event)"
                      name="groupTaskNotes"
                      aria-label="Toplu görev açıklaması"
                    />
                    <input
                      type="date"
                      class="odv-input text-xs"
                      [ngModel]="taskDue()"
                      (ngModelChange)="taskDue.set($event)"
                      name="groupTaskDue"
                      aria-label="Son tarih"
                    />
                  </div>
                  <button
                    type="submit"
                    class="odv-btn-soft w-full text-xs"
                    [disabled]="!c.memberIds.length || !taskTitle().trim()"
                  >
                    <span class="material-symbols-rounded !text-base" aria-hidden="true">add_task</span>
                    {{ c.memberIds.length }} Katılımcıya Görev Ata
                  </button>
                </form>
              </div>

              <!-- Gönderim Geçmişi -->
              <section class="odv-card p-5" aria-label="Toplu gönderim geçmişi">
                <h3 class="odv-section-title text-sm">Toplu Gönderim Geçmişi ({{ c.broadcasts.length }})</h3>
                <ul class="mt-3 space-y-2 text-xs">
                  @for (b of c.broadcasts; track b.id) {
                    <li class="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                      <div class="min-w-0">
                        <span class="odv-badge me-2" [class]="b.type === 'message' ? 'odv-tone-info' : 'odv-tone-positive'">
                          {{ b.type === 'message' ? 'Mesaj' : 'Görev' }}
                        </span>
                        <strong>{{ b.title }}</strong>
                        <p class="mt-1 text-slate-600 dark:text-slate-300">{{ b.body }}</p>
                      </div>
                      <div class="shrink-0 text-end text-[11px] text-slate-400">
                        <div>{{ b.recipientCount }} kişi</div>
                        <div>{{ b.sentAt | date: 'd MMM, HH:mm' }}</div>
                      </div>
                    </li>
                  } @empty {
                    <li class="text-slate-500">Bu gruba henüz toplu mesaj veya görev gönderilmedi.</li>
                  }
                </ul>
              </section>
            </section>
          }
        </div>
      } @else {
        <div class="odv-card">
          <app-empty-state
            icon="groups"
            title="Henüz grup programı yok"
            body="21 Gün Şekersiz veya Ramazan Dengeli Beslenme gibi grup kohortları oluşturup danışanlarınıza toplu mesaj ve görev dağıtın."
          />
        </div>
      }
    </div>
  `,
})
export class CohortsPage {
  readonly cohorts = inject(CohortStore);
  readonly diet = inject(DietStore);
  private readonly auth = inject(AuthStore);
  private readonly notify = inject(Notify);

  readonly statusLabels = COHORT_STATUS_LABELS;
  readonly statusTones = COHORT_STATUS_TONES;
  readonly toneClass = toneClass;

  readonly formOpen = signal(false);
  readonly titleDraft = signal('');
  readonly descDraft = signal('');
  readonly durationDraft = signal(21);
  readonly priceDraft = signal(1850);
  readonly startDateDraft = signal(isoDate(new Date()));
  readonly statusDraft = signal<CohortStatus>('active');

  readonly selectedId = signal<string | null>(null);
  readonly selected = computed<GroupCohort | null>(() => {
    const list = this.cohorts.cohorts();
    const id = this.selectedId();
    return list.find((c) => c.id === id) ?? list[0] ?? null;
  });

  readonly avgProgress = computed(() => {
    const c = this.selected();
    if (!c || !c.memberIds.length) return 0;
    const views = c.memberIds.map((id) => this.diet.view(id)).filter((v): v is NonNullable<typeof v> => !!v);
    if (!views.length) return 0;
    return Math.round(views.reduce((s, v) => s + v.progress, 0) / views.length);
  });

  readonly msgBody = signal('');
  readonly taskTitle = signal('');
  readonly taskNotes = signal('');
  readonly taskDue = signal(isoDate(new Date()));

  createCohort(event: Event): void {
    event.preventDefault();
    if (!this.titleDraft().trim()) return;
    const created = this.cohorts.saveCohort({
      title: this.titleDraft(),
      description: this.descDraft(),
      durationDays: this.durationDraft(),
      priceTl: this.priceDraft(),
      startDate: this.startDateDraft(),
      status: this.statusDraft(),
      memberIds: [],
    });
    this.selectedId.set(created.id);
    this.titleDraft.set('');
    this.descDraft.set('');
    this.formOpen.set(false);
    this.notify.success('Grup programı oluşturuldu', created.title);
  }

  sendGroupMessage(event: Event, cohortId: string): void {
    event.preventDefault();
    const author = this.auth.session()?.name || 'Diyetisyen';
    const count = this.cohorts.broadcastMessage(cohortId, this.msgBody(), author);
    if (count > 0) {
      this.msgBody.set('');
      this.notify.success('Toplu mesaj gönderildi', `${count} katılımcının portal sohbetine iletildi.`);
    }
  }

  sendGroupTask(event: Event, cohortId: string): void {
    event.preventDefault();
    const author = this.auth.session()?.name || 'Diyetisyen';
    const count = this.cohorts.broadcastTask(
      cohortId,
      this.taskTitle(),
      this.taskNotes(),
      this.taskDue(),
      author,
    );
    if (count > 0) {
      this.taskTitle.set('');
      this.taskNotes.set('');
      this.notify.success('Toplu görev atandı', `${count} katılımcının görev listesine eklendi.`);
    }
  }

  async confirmDelete(cohort: GroupCohort): Promise<void> {
    const ok = await this.notify.confirm({
      title: 'Grup programı silinsin mi?',
      text: `${cohort.title} kalıcı olarak listeden kaldırılacak.`,
      confirmText: 'Sil',
      tone: 'danger',
    });
    if (!ok) return;
    this.cohorts.deleteCohort(cohort.id);
    this.notify.info('Grup programı silindi');
  }
}
