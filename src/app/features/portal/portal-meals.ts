import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { EngageStore } from '../../core/data/engage-store';
import { Notify } from '../../core/notify/notify';
import { isoDate } from '../../domain/diet-calc';
import {
  MEAL_RATING_LABELS,
  MEAL_RATING_TONES,
  MEAL_SLOT_LABELS,
  MealSlot,
  imageFileToDataUrl,
} from '../../domain/engage.models';
import { EmptyState } from '../../shared/ui/empty-state';
import { PageHeader } from '../../shared/ui/page-header';

function slotForNow(): MealSlot {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 12) return 'snack_am';
  if (h < 15) return 'lunch';
  if (h < 18) return 'snack_pm';
  if (h < 22) return 'dinner';
  return 'night';
}

/** Member's photo meal diary; the dietitian marks each meal Harika / İdare eder / Dikkat. */
@Component({
  selector: 'app-portal-meals',
  imports: [PageHeader, EmptyState, DatePipe],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Takip"
        title="Öğün günlüğüm"
        description="Öğününüzün fotoğrafını yükleyin; diyetisyeniniz değerlendirip yorum bıraksın. Fotoğraflarınızı yalnızca siz ve diyetisyeniniz görür."
      />

      <form class="odv-card space-y-4 p-5" (submit)="save($event)">
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="block">
            <span class="odv-label">Öğün</span>
            <select class="odv-input" [value]="slot()" (change)="slot.set($any($event.target).value)">
              @for (s of slots; track s) {
                <option [value]="s">{{ slotLabels[s] }}</option>
              }
            </select>
          </label>
          <label class="block">
            <span class="odv-label">Tarih</span>
            <input type="date" class="odv-input" [value]="date()" [max]="today" (input)="date.set($any($event.target).value)" />
          </label>
          <label class="block">
            <span class="odv-label">Saat</span>
            <input type="time" class="odv-input" [value]="time()" (input)="time.set($any($event.target).value)" />
          </label>
        </div>
        <div class="grid gap-3 sm:grid-cols-[180px_1fr]">
          <label
            class="relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500 hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-800/50"
          >
            @if (photo(); as p) {
              <img [src]="p" alt="Seçilen öğün fotoğrafı" class="absolute inset-0 size-full object-cover" />
            } @else {
              <span>
                <span class="material-symbols-rounded block !text-3xl text-emerald-600" aria-hidden="true">add_a_photo</span>
                Fotoğraf çek / seç
              </span>
            }
            <input type="file" accept="image/*" capture="environment" class="sr-only" (change)="pick($event)" />
          </label>
          <label class="block">
            <span class="odv-label">Not (isteğe bağlı)</span>
            <textarea
              class="odv-input min-h-28 resize-y"
              placeholder="Örn. Izgara tavuk, bulgur pilavı, mevsim salata"
              [value]="note()"
              (input)="note.set($any($event.target).value)"
            ></textarea>
          </label>
        </div>
        <button type="submit" class="odv-btn-primary" [disabled]="busy() || (!photo() && !note().trim())">
          <span class="material-symbols-rounded !text-lg" aria-hidden="true">send</span>Diyetisyenime gönder
        </button>
      </form>

      <section aria-labelledby="meals-title">
        <h2 id="meals-title" class="odv-section-title mb-3">Önceki öğünlerim</h2>
        @if (logs().length) {
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (l of logs(); track l.id) {
              <li class="odv-card overflow-hidden">
                @if (l.photo) {
                  <img [src]="l.photo" [alt]="slotLabels[l.slot] + ' öğünü fotoğrafı'" class="aspect-[4/3] w-full object-cover" loading="lazy" />
                }
                <div class="space-y-1.5 p-4 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    <strong class="text-sm">{{ slotLabels[l.slot] }}</strong>
                    @if (l.rating) {
                      <span class="odv-badge" [class]="ratingTones[l.rating]">{{ ratingLabels[l.rating] }}</span>
                    } @else {
                      <span class="odv-badge odv-tone-neutral">Değerlendiriliyor</span>
                    }
                  </div>
                  <p class="text-slate-500">{{ l.date | date: 'd MMMM EEEE' }}{{ l.time ? ' · ' + l.time : '' }}</p>
                  @if (l.note) {
                    <p>{{ l.note }}</p>
                  }
                  @if (l.comment) {
                    <p class="rounded-lg bg-violet-50 p-2 text-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
                      <strong>Diyetisyeniniz:</strong> "{{ l.comment }}"
                    </p>
                  }
                </div>
              </li>
            }
          </ul>
        } @else {
          <div class="odv-card">
            <app-empty-state icon="photo_camera" title="Henüz öğün eklemediniz" body="İlk öğün fotoğrafınızı yukarıdan ekleyin." />
          </div>
        }
      </section>
    </div>
  `,
})
export class PortalMeals {
  private readonly engage = inject(EngageStore);
  private readonly notify = inject(Notify);
  readonly slots = Object.keys(MEAL_SLOT_LABELS) as MealSlot[];
  readonly slotLabels = MEAL_SLOT_LABELS;
  readonly ratingLabels = MEAL_RATING_LABELS;
  readonly ratingTones = MEAL_RATING_TONES;
  readonly today = isoDate(new Date());

  readonly slot = signal<MealSlot>(slotForNow());
  readonly date = signal(this.today);
  readonly time = signal(new Date().toTimeString().slice(0, 5));
  readonly note = signal('');
  readonly photo = signal<string | null>(null);
  readonly busy = signal(false);

  readonly logs = computed(() => {
    const id = this.engage.memberClientId();
    return this.engage.mealLogs().filter((l) => l.clientId === id);
  });

  async pick(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      this.photo.set(await imageFileToDataUrl(file));
    } catch {
      this.notify.error('Fotoğraf okunamadı', 'Başka bir fotoğraf deneyin.');
    }
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.busy.set(true);
    try {
      await this.engage.addMealLog({
        date: this.date(),
        slot: this.slot(),
        time: this.time() || undefined,
        note: this.note().trim() || undefined,
        photo: this.photo() ?? undefined,
      });
      this.note.set('');
      this.photo.set(null);
      this.notify.success('Öğün gönderildi', 'Diyetisyeniniz değerlendirdiğinde burada göreceksiniz.');
    } catch (e) {
      this.notify.error('Gönderilemedi', e instanceof Error ? e.message : 'Lütfen tekrar deneyin.');
    } finally {
      this.busy.set(false);
    }
  }
}
