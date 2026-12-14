import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DietStore } from '../../core/data/diet-store';
import { RecallStore } from '../../core/data/recall-store';
import { Notify } from '../../core/notify/notify';
import { isoDate, round1 } from '../../domain/diet-calc';
import {
  RECALL_SLOTS,
  RECALL_SLOT_LABELS,
  RecallItem,
  RecallMealSlot,
  analyzeRecall,
} from '../../domain/recall.models';
import { toneClass } from '../../shared/ui/tone';

/**
 * 24-Hour Dietary Recall & Target-Gap Analyzer inside ClientDetail.
 * Lets the dietitian log actual foods eaten in the last 24h from the food library
 * and automatically highlights calorie, protein, fiber, GI, and night-eating gaps.
 */
@Component({
  selector: 'app-client-recall-section',
  imports: [FormsModule, DatePipe],
  template: `
    <section class="odv-card p-5" aria-label="24 saatlik besin tüketim kaydı ve açık analizi">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span class="odv-eyebrow text-violet-600 dark:text-violet-300">
            24 Saatlik Besin Tüketim Kaydı (Dietary Recall)
          </span>
          @if (latest(); as rec) {
            <p class="mt-0.5 text-xs text-slate-500">
              Son kayıt: <strong>{{ rec.date | date: 'd MMM y' }}</strong> · {{ rec.items.length }} besin ·
              Su: {{ rec.waterLiters }} L
            </p>
          } @else {
            <p class="mt-0.5 text-xs text-slate-500">
              Danışanın son 24 saatte gerçekte tükettiği besinleri girip hedefle karşılaştırın.
            </p>
          }
        </div>
        <button
          type="button"
          class="odv-btn-soft !min-h-8 !px-3 text-xs"
          (click)="creating.update((v) => !v)"
        >
          <span class="material-symbols-rounded !text-base" aria-hidden="true">
            {{ creating() ? 'close' : 'add_chart' }}
          </span>
          {{ creating() ? 'Kapat' : 'Yeni 24s Kayıt Gir' }}
        </button>
      </div>

      @if (creating()) {
        <div class="mt-4 space-y-3 rounded-xl border border-violet-200/70 bg-violet-50/40 p-4 dark:border-violet-900/50 dark:bg-violet-950/20">
          <div class="grid gap-2 sm:grid-cols-3">
            <label class="block text-xs">
              <span class="odv-label">Tarih</span>
              <input
                type="date"
                class="odv-input mt-1 !py-1.5 text-xs"
                [ngModel]="draftDate()"
                (ngModelChange)="draftDate.set($event)"
                name="recallDate"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Günlük Su (L)</span>
              <input
                type="number"
                step="0.25"
                min="0"
                max="8"
                class="odv-input mt-1 !py-1.5 text-xs"
                [ngModel]="draftWater()"
                (ngModelChange)="draftWater.set(+$event || 0)"
                name="recallWater"
              />
            </label>
            <label class="block text-xs">
              <span class="odv-label">Öğün dilimi</span>
              <select
                class="odv-input mt-1 !py-1.5 text-xs"
                [ngModel]="selectedSlot()"
                (ngModelChange)="selectedSlot.set($event)"
                name="recallSlot"
              >
                @for (s of slots; track s) {
                  <option [value]="s">{{ slotLabels[s] }}</option>
                }
              </select>
            </label>
          </div>

          <div class="grid gap-2 sm:grid-cols-[1.5fr_0.6fr_auto]">
            <select
              class="odv-input !py-1.5 text-xs"
              [ngModel]="selectedFoodId()"
              (ngModelChange)="selectedFoodId.set($event)"
              name="recallFood"
              aria-label="Tüketilen besin seçin"
            >
              @for (f of diet.foods(); track f.id) {
                <option [value]="f.id">{{ f.name }} ({{ f.kcal }} kcal · P:{{ f.proteinG }}g)</option>
              }
            </select>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="10"
              class="odv-input !py-1.5 text-xs"
              [ngModel]="selectedPortions()"
              (ngModelChange)="selectedPortions.set(Math.max(0.5, +$event || 1))"
              name="recallPortions"
              aria-label="Porsiyon miktarı"
            />
            <button
              type="button"
              class="odv-btn-primary !min-h-8 !px-3 text-xs"
              (click)="addDraftItem()"
            >
              Ekle
            </button>
          </div>

          @if (draftItems().length) {
            <ul class="space-y-1.5 text-xs">
              @for (item of draftItems(); track item.id) {
                <li
                  class="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 dark:bg-slate-900"
                >
                  <span class="min-w-0 truncate">
                    <strong class="text-violet-700 dark:text-violet-300">{{ slotLabels[item.slot] }}:</strong>
                    {{ item.foodName }} ({{ item.portions }} porsiyon · {{ item.kcal }} kcal · P:{{ item.proteinG }}g)
                  </span>
                  <button
                    type="button"
                    class="text-rose-500 hover:text-rose-700"
                    (click)="removeDraftItem(item.id)"
                    [attr.aria-label]="item.foodName + ' kaydını kaldır'"
                  >
                    ×
                  </button>
                </li>
              }
            </ul>
          }

          <label class="block text-xs">
            <span class="odv-label">Klinik gözlem notu</span>
            <input
              type="text"
              class="odv-input mt-1 !py-1.5 text-xs"
              placeholder="Örn. Öğle yoğunluktan geç yenildi…"
              [ngModel]="draftNotes()"
              (ngModelChange)="draftNotes.set($event)"
              name="recallNotes"
            />
          </label>

          <div class="flex justify-end gap-2">
            <button type="button" class="odv-btn-ghost !min-h-8 text-xs" (click)="creating.set(false)">
              Vazgeç
            </button>
            <button
              type="button"
              class="odv-btn-primary !min-h-8 text-xs"
              [disabled]="!draftItems().length"
              (click)="saveDraft()"
            >
              24s Tüketimi Kaydet & Analiz Et
            </button>
          </div>
        </div>
      }

      @if (analysis(); as a) {
        <dl class="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Enerji / Hedef</dt>
            <dd class="tabular mt-0.5 font-extrabold">
              {{ a.totalKcal }} <span class="font-normal text-slate-400">/ {{ targetKcal() }} kcal</span>
            </dd>
          </div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Protein / Hedef</dt>
            <dd class="tabular mt-0.5 font-extrabold">
              {{ a.totalProteinG }} g <span class="font-normal text-slate-400">/ {{ targetProteinG() }} g</span>
            </dd>
          </div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Karbonhidrat / Yağ</dt>
            <dd class="tabular mt-0.5 font-bold">{{ a.totalCarbG }} g · {{ a.totalFatG }} g</dd>
          </div>
          <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
            <dt class="text-[10px] font-bold uppercase text-slate-400">Lif / Gece Yükü</dt>
            <dd class="tabular mt-0.5 font-bold">{{ a.totalFiberG }} g · %{{ a.nightKcalPct }}</dd>
          </div>
        </dl>

        <div class="mt-3 space-y-2">
          @for (f of a.findings; track f.id) {
            <div class="flex items-start gap-2.5 rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
              <span class="odv-badge shrink-0" [class]="toneClass(f.tone)">Analiz</span>
              <div class="min-w-0 flex-1">
                <strong class="block">{{ f.title }}</strong>
                <p class="mt-0.5 text-slate-500 dark:text-slate-400">{{ f.detail }}</p>
              </div>
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class ClientRecallSection {
  readonly diet = inject(DietStore);
  private readonly store = inject(RecallStore);
  private readonly notify = inject(Notify);

  readonly clientId = input.required<string>();
  readonly targetKcal = input(1800);
  readonly targetProteinG = input(90);

  readonly Math = Math;
  readonly slots = RECALL_SLOTS;
  readonly slotLabels = RECALL_SLOT_LABELS;
  readonly toneClass = toneClass;

  readonly creating = signal(false);
  readonly draftDate = signal(isoDate(new Date()));
  readonly draftWater = signal(1.5);
  readonly draftNotes = signal('');
  readonly selectedSlot = signal<RecallMealSlot>('breakfast');
  readonly selectedFoodId = signal('');
  readonly selectedPortions = signal(1);
  readonly draftItems = signal<RecallItem[]>([]);

  readonly latest = computed(() => this.store.latestFor(this.clientId()));
  readonly analysis = computed(() => {
    const rec = this.latest();
    return rec ? analyzeRecall(rec, this.targetKcal(), this.targetProteinG()) : null;
  });

  constructor() {
    effect(() => {
      this.clientId();
      untracked(() => {
        this.creating.set(false);
        this.draftItems.set([]);
        this.draftNotes.set('');
        this.draftDate.set(isoDate(new Date()));
        const firstFood = this.diet.foods()[0]?.id ?? '';
        this.selectedFoodId.set(firstFood);
      });
    });
  }

  addDraftItem(): void {
    const food = this.diet.foods().find((f) => f.id === this.selectedFoodId()) ?? this.diet.foods()[0];
    if (!food) return;
    const p = Math.max(0.5, this.selectedPortions());
    const item: RecallItem = {
      id: `ri-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      slot: this.selectedSlot(),
      foodId: food.id,
      foodName: food.name,
      portions: p,
      grams: Math.round(food.grams * p),
      kcal: Math.round(food.kcal * p),
      proteinG: round1(food.proteinG * p),
      carbG: round1(food.carbG * p),
      fatG: round1(food.fatG * p),
      fiberG: round1(food.fiberG * p),
      gi: food.gi,
    };
    this.draftItems.update((list) => [...list, item]);
  }

  removeDraftItem(id: string): void {
    this.draftItems.update((list) => list.filter((i) => i.id !== id));
  }

  saveDraft(): void {
    if (!this.draftItems().length) return;
    this.store.saveRecall({
      clientId: this.clientId(),
      date: this.draftDate(),
      items: this.draftItems(),
      waterLiters: this.draftWater(),
      notes: this.draftNotes(),
    });
    this.creating.set(false);
    this.draftItems.set([]);
    this.draftNotes.set('');
    this.notify.success('24 saatlik tüketim kaydı kaydedildi', 'Hedef-açık analizi güncellendi.');
  }
}
