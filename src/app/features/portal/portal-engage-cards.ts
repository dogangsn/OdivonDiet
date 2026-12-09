import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EngageStore } from '../../core/data/engage-store';
import { Notify } from '../../core/notify/notify';
import { ConsentFormView } from '../../domain/engage.models';
import { SignaturePad } from '../../shared/ui/signature-pad';

/** Portal home cards: satisfaction survey, signed consent form, loyalty card, meal diary shortcut. */
@Component({
  selector: 'app-portal-engage-cards',
  host: { class: 'block space-y-4' },
  imports: [SignaturePad, DatePipe, RouterLink],
  template: `
    @if (consent(); as form) {
      @if (!form.signed) {
        <section class="odv-card border-violet-200 p-5 dark:border-violet-900" aria-labelledby="onam-title">
          <div class="flex items-start gap-3">
            <span class="material-symbols-rounded text-violet-600" aria-hidden="true">draw</span>
            <div class="min-w-0 flex-1">
              <h2 id="onam-title" class="text-sm font-extrabold">{{ form.title }}</h2>
              <p class="mt-1 text-xs text-slate-500">Lütfen okuyup dijital olarak imzalayın.</p>
              @if (openConsent()) {
                <div class="mt-3 max-h-48 overflow-y-auto rounded-xl bg-slate-50 p-3 text-xs leading-5 whitespace-pre-line dark:bg-slate-800/60">
                  {{ form.text }}
                </div>
                <label class="mt-3 block">
                  <span class="odv-label">Ad soyad</span>
                  <input class="odv-input" autocomplete="name" [value]="fullName()" (input)="fullName.set($any($event.target).value)" />
                </label>
                <span class="odv-label mt-3 block">İmza</span>
                <app-signature-pad (signed)="signature.set($event)" />
                <label class="mt-2 flex items-start gap-2 text-xs font-semibold">
                  <input type="checkbox" class="mt-0.5 size-4 accent-violet-600" [checked]="accepted()" (change)="accepted.set($any($event.target).checked)" />
                  Onam formunu okudum, anladım ve kabul ediyorum.
                </label>
                <button
                  type="button"
                  class="odv-btn-primary mt-3"
                  [disabled]="!canSign() || busy()"
                  (click)="sign(form)"
                >
                  İmzala ve gönder
                </button>
              } @else {
                <button type="button" class="odv-btn-secondary mt-3" (click)="openConsent.set(true)">Formu aç ve imzala</button>
              }
            </div>
          </div>
        </section>
      }
    }

    @if (survey(); as s) {
      <section class="odv-card p-5" aria-labelledby="survey-title">
        @if (reviewUrl() !== undefined) {
          <h2 id="survey-title" class="text-sm font-extrabold">Teşekkürler! 💚</h2>
          @if (reviewUrl()) {
            <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Memnun kaldığınıza çok sevindik. Deneyiminizi Google'da paylaşarak başkalarına da yol gösterebilirsiniz.
            </p>
            <a class="odv-btn-primary mt-3" [href]="reviewUrl()" target="_blank" rel="noopener">
              <span class="material-symbols-rounded !text-lg" aria-hidden="true">star</span>Google'da yorum yap
            </a>
          } @else {
            <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">Geri bildiriminiz diyetisyeninize iletildi.</p>
          }
        } @else {
          <h2 id="survey-title" class="text-sm font-extrabold">Son görüşmenizi değerlendirin</h2>
          <p class="mt-1 text-xs text-slate-500">{{ s.at | date: 'd MMMM y' }} tarihli görüşmeniz nasıldı?</p>
          <div class="mt-3 flex gap-1.5" role="radiogroup" aria-label="Puan">
            @for (n of [1, 2, 3, 4, 5]; track n) {
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="score() === n"
                [attr.aria-label]="n + ' yıldız'"
                class="grid size-10 place-items-center rounded-xl border text-xl transition"
                [class]="score() >= n ? 'border-amber-400 bg-amber-50 text-amber-500 dark:bg-amber-950/40' : 'border-slate-200 text-slate-300 dark:border-slate-700'"
                (click)="score.set(n)"
              >
                ★
              </button>
            }
          </div>
          <textarea
            class="odv-input mt-3 min-h-16 text-xs"
            placeholder="Eklemek istediğiniz bir şey var mı? (isteğe bağlı)"
            [value]="comment()"
            (input)="comment.set($any($event.target).value)"
          ></textarea>
          <button type="button" class="odv-btn-primary mt-3" [disabled]="!score() || busy()" (click)="submitSurvey(s.consultationId)">Gönder</button>
        }
      </section>
    }

    <div class="grid gap-4 sm:grid-cols-2">
      @if (rules().enabled) {
        <section class="odv-card p-5" aria-labelledby="loyalty-title">
          <div class="flex items-center justify-between">
            <h2 id="loyalty-title" class="text-sm font-extrabold">Sadakat kartım</h2>
            <span class="odv-badge odv-tone-info">{{ card().points }} puan</span>
          </div>
          <div class="mt-3 flex flex-wrap gap-1.5" role="img" [attr.aria-label]="card().stamps + ' / ' + rules().stampsForReward + ' damga'">
            @for (i of stampSlots(); track i) {
              <span
                class="grid size-8 place-items-center rounded-full border text-sm"
                [class]="i < card().stamps ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-dashed border-slate-300 text-slate-300 dark:border-slate-600'"
                aria-hidden="true"
                >{{ i < card().stamps ? '✓' : i + 1 }}</span
              >
            }
          </div>
          <p class="mt-2 text-xs text-slate-500">
            {{ rules().stampsForReward - card().stamps }} damga sonra: <strong>{{ rules().rewardText }}</strong>
            @if (card().rewardsEarned) {
              · {{ card().rewardsEarned }} ödül kazandınız 🎁
            }
          </p>
        </section>
      }
      <a routerLink="/portal/meals" class="odv-card flex items-center gap-3 p-5 transition hover:border-emerald-300">
        <span class="grid size-11 place-items-center rounded-xl bg-pink-50 text-pink-600 dark:bg-pink-950/50 dark:text-pink-300">
          <span class="material-symbols-rounded" aria-hidden="true">photo_camera</span>
        </span>
        <span class="flex-1">
          <strong class="block text-sm">Öğün günlüğüm</strong>
          <span class="text-xs text-slate-500">Öğününüzün fotoğrafını çekin, diyetisyeniniz yorumlasın.</span>
        </span>
        <span class="material-symbols-rounded text-slate-400" aria-hidden="true">chevron_right</span>
      </a>
    </div>
  `,
})
export class PortalEngageCards {
  private readonly engage = inject(EngageStore);
  private readonly notify = inject(Notify);

  readonly consent = signal<ConsentFormView | null>(null);
  readonly survey = signal<{ consultationId: string; at: string } | null>(null);
  readonly openConsent = signal(false);
  readonly fullName = signal('');
  readonly signature = signal<string | null>(null);
  readonly accepted = signal(false);
  readonly busy = signal(false);
  readonly score = signal(0);
  readonly comment = signal('');
  /** undefined: not submitted yet; null: submitted, no review link. */
  readonly reviewUrl = signal<string | null | undefined>(undefined);

  readonly rules = computed(() => this.engage.site().loyalty);
  readonly card = computed(() => this.engage.loyaltyFor(this.engage.memberClientId() ?? ''));
  readonly stampSlots = computed(() => Array.from({ length: this.rules().stampsForReward }, (_, i) => i));
  readonly canSign = computed(() => this.fullName().trim().length >= 3 && !!this.signature() && this.accepted());

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.consent.set(await this.engage.consentForm());
    } catch {
      this.consent.set(null);
    }
    this.survey.set(await this.engage.pendingSurvey());
  }

  async sign(form: ConsentFormView): Promise<void> {
    const signature = this.signature();
    if (!signature) return;
    this.busy.set(true);
    try {
      await this.engage.signConsent(this.fullName(), signature, form.version);
      this.notify.success('Onam formu imzalandı', 'İmzalı belge diyetisyeninize iletildi.');
      this.consent.set(await this.engage.consentForm());
    } catch (e) {
      this.notify.error('İmzalanamadı', e instanceof Error ? e.message : 'Lütfen tekrar deneyin.');
    } finally {
      this.busy.set(false);
    }
  }

  async submitSurvey(consultationId: string): Promise<void> {
    this.busy.set(true);
    try {
      this.reviewUrl.set(await this.engage.submitSurvey(this.score(), this.comment(), consultationId));
    } catch (e) {
      this.notify.error('Gönderilemedi', e instanceof Error ? e.message : 'Lütfen tekrar deneyin.');
    } finally {
      this.busy.set(false);
    }
  }
}
