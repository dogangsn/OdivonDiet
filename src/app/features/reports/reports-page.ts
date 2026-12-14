import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth-store';
import { SubscriptionStore } from '../../core/billing/subscription-store';
import { CohortStore } from '../../core/data/cohort-store';
import { DietStore } from '../../core/data/diet-store';
import { IntakeStore } from '../../core/data/intake-store';
import { RecallStore } from '../../core/data/recall-store';
import { Notify } from '../../core/notify/notify';
import { isoDate, round1 } from '../../domain/diet-calc';
import { PROGRAM_LABELS, ProgramType } from '../../domain/diet.models';
import { analyzeIntake } from '../../domain/intake.models';
import { analyzeRecall } from '../../domain/recall.models';
import { Avatar } from '../../shared/ui/avatar';
import { KpiCard } from '../../shared/ui/kpi-card';
import { PageHeader } from '../../shared/ui/page-header';
import { ProgressBar } from '../../shared/ui/progress-bar';
import { QuickActions } from '../forms/quick-actions';

@Component({
  selector: 'app-reports-page',
  imports: [PageHeader, KpiCard, Avatar, ProgressBar, DecimalPipe, RouterLink],
  template: `
    <div class="animate-fade-up space-y-6">
      <app-page-header
        eyebrow="Analiz & Klinik Başarı Vitrini"
        title="İlerleme raporları ve klinik özetler"
        description="Danışan ilerlemesi, dijital anamnez risk dağılımı, 24 saatlik tüketim açıkları, grup kohort performansı ve KVKK uyumlu başarı kartları."
      >
        <div actions class="flex flex-wrap items-center gap-2">
          <button type="button" class="odv-btn-soft" (click)="exportCsv()">
            <span class="material-symbols-rounded !text-lg" aria-hidden="true">download</span>Excel / CSV
          </button>
          <button type="button" class="odv-btn-secondary" (click)="print()">
            <span class="material-symbols-rounded !text-lg" aria-hidden="true">print</span>Yazdır / PDF
          </button>
        </div>
      </app-page-header>

      <section class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="Rapor özeti">
        <app-kpi-card
          label="Toplam değişim"
          [value]="totals().change"
          unit="kg"
          icon="scale"
          tone="positive"
          hint="Aktif danışanların toplamı"
        />
        <app-kpi-card
          label="Ort. hedef ilerlemesi"
          [value]="'%' + totals().progress"
          icon="flag"
          tone="primary"
        />
        <app-kpi-card
          label="Ort. plan uyumu"
          [value]="totals().adherence"
          unit="/ 5"
          icon="star"
          tone="warning"
        />
        <app-kpi-card
          label="Tamamlanan görüşme"
          [value]="totals().done"
          icon="task_alt"
          tone="info"
        />
      </section>

      <!-- Sosyal Medya / Instagram Klinik Başarı Hikayesi (Before/After) Kart Üretici -->
      @if (selectedStoryRow(); as sr) {
        <section
          class="odv-card grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.1fr_1fr]"
          aria-label="Klinik başarı hikayesi kart stüdyosu"
        >
          <div class="space-y-4">
            <div>
              <span class="odv-eyebrow">Yeni Danışan Kazanım & Prestij Aracı</span>
              <h2 class="odv-section-title">
                Instagram / Sosyal Medya “Before & After” Başarı Kartı Üretici
              </h2>
              <p class="mt-1 text-xs text-slate-500">
                Danışanınızın başarısını KVKK uyumlu (anonimleştirilmiş baş harflerle) şık bir
                klinik kartına dönüştürün ve paylaşım metnini tek tıkla kopyalayın.
              </p>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="odv-label">Danışan Seçin</span>
                <select
                  class="odv-input text-xs"
                  [value]="selectedClientId()"
                  (change)="selectedClientId.set($any($event.target).value)"
                >
                  @for (row of rows(); track row.v.client.id) {
                    <option [value]="row.v.client.id">
                      {{ row.v.fullName }} ({{ row.v.changeKg > 0 ? '+' : '' }}{{ row.v.changeKg }}
                      kg · %{{ row.v.progress }})
                    </option>
                  }
                </select>
              </label>

              <label class="block">
                <span class="odv-label">Kart Görsel Teması</span>
                <select
                  class="odv-input text-xs"
                  [value]="storyTheme()"
                  (change)="storyTheme.set($any($event.target).value)"
                >
                  <option value="violet">Mor Klinik Premium</option>
                  <option value="emerald">Zümrüt Metabolik Sağlık</option>
                  <option value="dark">Gece Karbon</option>
                </select>
              </label>
            </div>

            <label class="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold">
              <input
                type="checkbox"
                class="size-4 accent-violet-600"
                [checked]="maskName()"
                (change)="maskName.set(!maskName())"
              />
              KVKK Uyumlu İsim Maskeleme ({{ maskedClientName(sr.v.fullName) }} olarak göster)
            </label>

            <div class="flex flex-wrap gap-2 pt-1">
              <button type="button" class="odv-btn-primary text-xs" (click)="copyStoryCaption(sr)">
                <span class="material-symbols-rounded !text-base" aria-hidden="true"
                  >content_copy</span
                >
                Instagram / WhatsApp Başarı Metnini Kopyala
              </button>
              <button type="button" class="odv-btn-soft text-xs" (click)="print()">
                <span class="material-symbols-rounded !text-base" aria-hidden="true">download</span>
                Kartı PDF / Görsel Yazdır
              </button>
            </div>
          </div>

          <!-- Canlı Önizleme Kartı -->
          <div
            class="flex flex-col justify-between rounded-2xl p-6 text-white shadow-xl"
            [class]="storyCardClass()"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur-xs">
                {{ auth.session()?.practice || 'OdivonDiet Klinik Beslenme' }}
              </span>
              <span class="text-xs font-bold opacity-85">
                {{ programLabels[sr.v.client.program] }}
              </span>
            </div>

            <div class="my-5">
              <p class="text-xs font-semibold uppercase tracking-wider opacity-80">
                Danışan Başarı Dönüşümü · {{ sr.v.age }} Yaş
              </p>
              <h3 class="mt-1 text-2xl font-extrabold tracking-tight">
                {{ maskName() ? maskedClientName(sr.v.fullName) : sr.v.fullName }}
              </h3>

              <div class="mt-4 grid grid-cols-1 gap-2.5 text-center sm:grid-cols-3">
                <div class="rounded-xl bg-white/10 p-3 backdrop-blur-xs">
                  <span class="block text-[10px] font-bold uppercase opacity-75">Başlangıç</span>
                  <strong class="tabular text-base font-extrabold sm:text-lg"
                    >{{ sr.v.client.startWeightKg | number: '1.0-1' }} kg</strong
                  >
                </div>
                <div class="rounded-xl bg-white/15 p-3 ring-1 ring-white/30 backdrop-blur-xs">
                  <span class="block text-[10px] font-bold uppercase opacity-90">Güncel</span>
                  <strong class="tabular text-base font-extrabold sm:text-lg"
                    >{{ sr.v.currentWeightKg | number: '1.0-1' }} kg</strong
                  >
                </div>
                <div class="rounded-xl bg-white/20 p-3 backdrop-blur-xs">
                  <span class="block text-[10px] font-bold uppercase opacity-90">Net Değişim</span>
                  <strong class="tabular text-base font-extrabold sm:text-lg">
                    {{ sr.v.changeKg > 0 ? '+' : '' }}{{ sr.v.changeKg | number: '1.0-1' }} kg
                  </strong>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs">
              <span>Hedef İlerlemesi: <strong>%{{ sr.v.progress }}</strong></span>
              <span>Tamamlanan Seans: <strong>{{ sr.done }} Görüşme</strong></span>
              <span>{{ auth.session()?.name || 'Uzman Diyetisyen' }}</span>
            </div>
          </div>
        </section>
      }

      <!-- YENİ KLİNİK & İŞLETME RAPOR KARTLARI (Tam Responsive) -->
      <section class="grid gap-4 lg:grid-cols-3" aria-label="Klinik ve işletme özet raporları">
        <!-- 1. Dijital Ön Anamnez Risk Raporu -->
        <article class="odv-card flex flex-col justify-between p-5">
          <div>
            <span class="odv-eyebrow text-emerald-700 dark:text-emerald-400">Ön Anamnez Raporu</span>
            <h2 class="odv-section-title mt-1 text-base">Yaşam Tarzı &amp; Risk Dağılımı</h2>
            <dl class="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Tamamlanan</dt>
                <dd class="tabular mt-0.5 text-base font-extrabold">
                  {{ intakeReport().completed }} / {{ rows().length }}
                </dd>
              </div>
              <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Ort. Yaşam Skoru</dt>
                <dd class="tabular mt-0.5 text-base font-extrabold">
                  {{ intakeReport().avgScore === null ? '—' : intakeReport().avgScore + ' / 100' }}
                </dd>
              </div>
            </dl>
            @if (intakeReport().topRisks.length) {
              <ul class="mt-3 space-y-1.5 text-xs">
                @for (risk of intakeReport().topRisks; track risk.title) {
                  <li class="flex items-center justify-between gap-2 rounded-lg bg-amber-50/70 px-2.5 py-1.5 dark:bg-amber-950/30">
                    <span class="truncate font-semibold text-amber-900 dark:text-amber-200">{{ risk.title }}</span>
                    <span class="tabular shrink-0 font-extrabold text-amber-700 dark:text-amber-300">{{ risk.count }} kişi</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="mt-3 text-xs text-slate-500">Henüz anamnez risk verisi oluşmadı.</p>
            }
          </div>
        </article>

        <!-- 2. 24 Saatlik Tüketim Açık Raporu -->
        <article class="odv-card flex flex-col justify-between p-5">
          <div>
            <span class="odv-eyebrow text-violet-600 dark:text-violet-300">24s Tüketim Raporu</span>
            <h2 class="odv-section-title mt-1 text-base">Gerçekleşen Makro &amp; Açıklar</h2>
            <dl class="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div class="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Ort. Kcal</dt>
                <dd class="tabular mt-0.5 font-extrabold">{{ recallReport().avgKcal }}</dd>
              </div>
              <div class="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Ort. Prot.</dt>
                <dd class="tabular mt-0.5 font-extrabold">{{ recallReport().avgProteinG }} g</dd>
              </div>
              <div class="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Ort. Lif</dt>
                <dd class="tabular mt-0.5 font-extrabold">{{ recallReport().avgFiberG }} g</dd>
              </div>
            </dl>
            <p class="mt-3 text-xs text-slate-500">
              Toplam <strong>{{ recallReport().count }}</strong> adet 24 saatlik besin tüketim kaydı analiz edildi.
              @if (recallReport().proteinGapCount > 0) {
                <span class="mt-1 block font-semibold text-rose-600 dark:text-rose-400">
                  {{ recallReport().proteinGapCount }} kayıtta protein açığı tespit edildi.
                </span>
              }
            </p>
          </div>
        </article>

        <!-- 3. Grup Programları & Kohort Raporu -->
        <article class="odv-card flex flex-col justify-between p-5">
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="odv-eyebrow text-sky-600 dark:text-sky-400">Kohort &amp; Grup Raporu</span>
              <a routerLink="/cohorts" class="text-xs font-bold text-violet-600 hover:underline dark:text-violet-300">
                Gruplara Git →
              </a>
            </div>
            <h2 class="odv-section-title mt-1 text-base">Grup Programı Performansı</h2>
            <dl class="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Aktif / Toplam</dt>
                <dd class="tabular mt-0.5 text-base font-extrabold">
                  {{ cohorts.activeCount() }} / {{ cohorts.cohorts().length }}
                </dd>
              </div>
              <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                <dt class="text-[10px] font-bold uppercase text-slate-400">Tahmini Gelir</dt>
                <dd class="tabular mt-0.5 text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  {{ cohorts.estimatedRevenueTl() | number: '1.0-0' }} ₺
                </dd>
              </div>
            </dl>
            <p class="mt-3 text-xs text-slate-500">
              Toplam <strong>{{ cohorts.totalEnrolled() }}</strong> grup katılımcısına
              <strong>{{ totalCohortBroadcasts() }}</strong> toplu mesaj/görev dağıtıldı.
            </p>
          </div>
        </article>
      </section>

      <!-- Program Bazlı Dağılım & Başarı Raporu -->
      @if (programBreakdown().length) {
        <section class="odv-card p-5" aria-label="Program bazında danışan dağılımı ve başarı">
          <h2 class="odv-section-title">Beslenme Programına Göre Dağılım &amp; Başarı</h2>
          <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (pb of programBreakdown(); track pb.program) {
              <div class="rounded-xl border border-slate-100 p-3.5 dark:border-slate-800">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <strong class="truncate">{{ programLabels[pb.program] }}</strong>
                  <span class="odv-badge odv-tone-neutral">{{ pb.count }} danışan</span>
                </div>
                <div class="mt-2 flex items-center gap-2">
                  <app-progress-bar
                    class="flex-1"
                    [value]="pb.avgProgress"
                    [label]="programLabels[pb.program] + ' ortalama ilerleme'"
                  />
                  <span class="tabular text-xs font-extrabold">%{{ pb.avgProgress }}</span>
                </div>
              </div>
            }
          </div>
        </section>
      }

      <section class="odv-card overflow-hidden">
        <header class="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h2 class="odv-section-title">Danışan bazında sonuçlar</h2>
        </header>

        <!-- Mobil kart görünümü (md altı ekranlarda yatay kaydırma olmadan okunur) -->
        <ul class="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
          @for (row of rows(); track row.v.client.id) {
            <li class="p-4">
              <button
                type="button"
                class="block w-full text-start"
                (click)="qa.open('client-detail', row.v.client.id)"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex min-w-0 items-center gap-2.5">
                    <app-avatar [name]="row.v.fullName" size="sm" />
                    <div class="min-w-0">
                      <strong class="block truncate text-sm">{{ row.v.fullName }}</strong>
                      <span class="block truncate text-xs text-slate-500">{{ programLabels[row.v.client.program] }}</span>
                    </div>
                  </div>
                  <span
                    class="tabular shrink-0 text-sm font-extrabold"
                    [class.text-emerald-600]="row.good"
                    [class.text-amber-600]="!row.good"
                  >
                    {{ row.v.changeKg > 0 ? '+' : '' }}{{ row.v.changeKg | number: '1.0-1' }} kg
                  </span>
                </div>
                <div class="mt-2.5 flex items-center gap-2">
                  <app-progress-bar
                    class="flex-1"
                    [value]="row.v.progress"
                    [label]="row.v.fullName + ' hedef ilerlemesi'"
                  />
                  <span class="tabular text-xs font-bold">%{{ row.v.progress }}</span>
                </div>
                <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span class="tabular">
                    {{ row.v.client.startWeightKg | number: '1.0-1' }} → <b>{{ row.v.currentWeightKg | number: '1.0-1' }}</b> kg
                  </span>
                  <span>Uyum: {{ row.v.avgAdherence === null ? '—' : (row.v.avgAdherence | number: '1.1-1') + '/5' }} · {{ row.done }} seans</span>
                </div>
              </button>
            </li>
          }
        </ul>

        <!-- Masaüstü / tablet tablo görünümü -->
        <div class="custom-scroll hidden overflow-x-auto md:block">
          <table class="w-full min-w-[780px]">
            <thead>
              <tr>
                <th class="odv-th">Danışan</th>
                <th class="odv-th">Program</th>
                <th class="odv-th">Başlangıç → Güncel</th>
                <th class="odv-th">Değişim</th>
                <th class="odv-th w-48">Hedef</th>
                <th class="odv-th">Uyum</th>
                <th class="odv-th">Görüşme</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.v.client.id) {
                <tr
                  class="cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  (click)="qa.open('client-detail', row.v.client.id)"
                >
                  <td class="odv-td">
                    <div class="flex items-center gap-3">
                      <app-avatar [name]="row.v.fullName" size="sm" />
                      <strong class="text-sm">{{ row.v.fullName }}</strong>
                    </div>
                  </td>
                  <td class="odv-td text-xs text-slate-500">
                    {{ programLabels[row.v.client.program] }}
                  </td>
                  <td class="odv-td tabular text-sm">
                    {{ row.v.client.startWeightKg | number: '1.0-1' }} →
                    <b>{{ row.v.currentWeightKg | number: '1.0-1' }}</b> kg
                  </td>
                  <td
                    class="odv-td tabular text-sm font-bold"
                    [class.text-emerald-600]="row.good"
                    [class.text-amber-600]="!row.good"
                  >
                    {{ row.v.changeKg > 0 ? '+' : '' }}{{ row.v.changeKg | number: '1.0-1' }} kg
                  </td>
                  <td class="odv-td">
                    <div class="flex items-center gap-2">
                      <app-progress-bar
                        class="flex-1"
                        [value]="row.v.progress"
                        [label]="row.v.fullName + ' hedef ilerlemesi'"
                      />
                      <span class="tabular w-9 text-end text-xs font-bold"
                        >%{{ row.v.progress }}</span
                      >
                    </div>
                  </td>
                  <td class="odv-td tabular text-sm">
                    {{
                      row.v.avgAdherence === null
                        ? '—'
                        : (row.v.avgAdherence | number: '1.1-1') + ' / 5'
                    }}
                  </td>
                  <td class="odv-td tabular text-sm">{{ row.done }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class ReportsPage {
  readonly store = inject(DietStore);
  readonly auth = inject(AuthStore);
  readonly subs = inject(SubscriptionStore);
  readonly intake = inject(IntakeStore);
  readonly recall = inject(RecallStore);
  readonly cohorts = inject(CohortStore);
  readonly qa = inject(QuickActions);
  private readonly notify = inject(Notify);
  readonly programLabels = PROGRAM_LABELS;

  readonly selectedClientId = signal('c-1');
  readonly maskName = signal(true);
  readonly storyTheme = signal<'violet' | 'emerald' | 'dark'>('violet');

  readonly rows = computed(() =>
    this.store
      .activeClients()
      .map((v) => {
        const wantsLoss = v.client.targetWeightKg < v.client.startWeightKg;
        return {
          v,
          good: wantsLoss ? v.changeKg <= 0 : v.changeKg >= 0,
          done: this.store
            .consultations()
            .filter((c) => c.clientId === v.client.id && c.status === 'done').length,
        };
      })
      .sort((a, b) => b.v.progress - a.v.progress),
  );

  readonly selectedStoryRow = computed(() => {
    const list = this.rows();
    return list.find((r) => r.v.client.id === this.selectedClientId()) ?? list[0] ?? null;
  });

  readonly storyCardClass = computed(() => {
    const theme = this.storyTheme();
    if (theme === 'emerald') return 'bg-gradient-to-br from-emerald-600 to-teal-800';
    if (theme === 'dark') return 'bg-gradient-to-br from-slate-900 to-indigo-950';
    return 'bg-gradient-to-br from-violet-600 to-indigo-800';
  });

  readonly totals = computed(() => {
    const rows = this.rows();
    const rated = rows.filter((r) => r.v.avgAdherence !== null);
    return {
      change: round1(rows.reduce((s, r) => s + r.v.changeKg, 0)).toLocaleString('tr-TR'),
      progress: rows.length
        ? Math.round(rows.reduce((s, r) => s + r.v.progress, 0) / rows.length)
        : 0,
      adherence: rated.length
        ? round1(
            rated.reduce((s, r) => s + (r.v.avgAdherence ?? 0), 0) / rated.length,
          ).toLocaleString('tr-TR')
        : '—',
      done: rows.reduce((s, r) => s + r.done, 0),
    };
  });

  readonly intakeReport = computed(() => {
    const active = this.rows().map((r) => r.v.client.id);
    const analyses = active
      .map((id) => this.intake.intakeFor(id))
      .filter((f): f is NonNullable<typeof f> => !!f)
      .map((f) => analyzeIntake(f));
    const avgScore = analyses.length
      ? Math.round(analyses.reduce((s, a) => s + a.lifestyleScore, 0) / analyses.length)
      : null;
    const riskCounts = new Map<string, number>();
    for (const a of analyses) {
      for (const ins of a.insights) {
        riskCounts.set(ins.title, (riskCounts.get(ins.title) ?? 0) + 1);
      }
    }
    const topRisks = [...riskCounts.entries()]
      .map(([title, count]) => ({ title, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
    return { completed: analyses.length, avgScore, topRisks };
  });

  readonly recallReport = computed(() => {
    const list = this.recall.recalls();
    if (!list.length) {
      return { count: 0, avgKcal: 0, avgProteinG: 0, avgFiberG: 0, proteinGapCount: 0 };
    }
    const analyzed = list.map((rec) => {
      const view = this.store.view(rec.clientId);
      const targetKcal = view?.activePlan?.kcal ?? view?.tdee ?? 1800;
      const targetProtein = view?.activePlan
        ? Math.round((view.activePlan.kcal * view.activePlan.proteinPct) / 400)
        : 90;
      return analyzeRecall(rec, targetKcal, targetProtein);
    });
    return {
      count: analyzed.length,
      avgKcal: Math.round(analyzed.reduce((s, a) => s + a.totalKcal, 0) / analyzed.length),
      avgProteinG: round1(analyzed.reduce((s, a) => s + a.totalProteinG, 0) / analyzed.length),
      avgFiberG: round1(analyzed.reduce((s, a) => s + a.totalFiberG, 0) / analyzed.length),
      proteinGapCount: analyzed.filter((a) => a.findings.some((f) => f.id === 'protein-low')).length,
    };
  });

  readonly totalCohortBroadcasts = computed(() =>
    this.cohorts.cohorts().reduce((sum, c) => sum + c.broadcasts.length, 0),
  );

  readonly programBreakdown = computed(() => {
    const grouped = new Map<ProgramType, { count: number; progressSum: number }>();
    for (const row of this.rows()) {
      const p = row.v.client.program;
      const cur = grouped.get(p) ?? { count: 0, progressSum: 0 };
      grouped.set(p, { count: cur.count + 1, progressSum: cur.progressSum + row.v.progress });
    }
    return [...grouped.entries()]
      .map(([program, stat]) => ({
        program,
        count: stat.count,
        avgProgress: Math.round(stat.progressSum / stat.count),
      }))
      .sort((a, b) => b.count - a.count);
  });

  exportCsv(): void {
    const csvCell = (val: unknown): string => {
      let s = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header =
      'Danisan;Program;Baslangic (kg);Guncel (kg);Degisim (kg);Hedef Ilerleme (%);Ort Uyum;Tamamlanan Seans;Anamnez Skoru';
    const body = this.rows().map((row) => {
      const intake = this.intake.intakeFor(row.v.client.id);
      const score = intake ? analyzeIntake(intake).lifestyleScore : '';
      return [
        row.v.fullName,
        this.programLabels[row.v.client.program],
        row.v.client.startWeightKg,
        row.v.currentWeightKg,
        row.v.changeKg,
        row.v.progress,
        row.v.avgAdherence ?? '',
        row.done,
        score,
      ]
        .map(csvCell)
        .join(';');
    });
    const csv = [header, ...body].join('\n');
    try {
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `odivondiet-klinik-rapor-${isoDate(new Date())}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {}
    this.notify.success('Klinik ilerleme raporu (CSV) indirildi.');
  }

  maskedClientName(fullName: string): string {
    return fullName
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => `${part[0]?.toUpperCase() ?? ''}.`)
      .join(' ');
  }

  copyStoryCaption(row: { v: { fullName: string; age: number; client: { startWeightKg: number; program: keyof typeof PROGRAM_LABELS }; currentWeightKg: number; changeKg: number; progress: number }; done: number }): void {
    if (!this.subs.canUseAdvancedReports()) {
      this.notify.warning(
        'Gelişmiş Raporlar & Başarı Kartı Profesyonel ve Klinik pakette aktiftir',
        'Başlangıç paketinde temel ilerleme raporları sunulur. Abonelik sayfasından paketinizi yükseltebilirsiniz.',
      );
      return;
    }
    const displayName = this.maskName() ? this.maskedClientName(row.v.fullName) : row.v.fullName;
    const practice = this.auth.session()?.practice || 'OdivonDiet Klinik Beslenme';
    const text = [
      `✨ ${practice} — Klinik Başarı Hikayesi`,
      `👤 Danışanımız: ${displayName} (${row.v.age} Yaş · ${this.programLabels[row.v.client.program]})`,
      `⚖️ Başlangıç: ${row.v.client.startWeightKg} kg → Güncel: ${row.v.currentWeightKg} kg (${row.v.changeKg > 0 ? '+' : ''}${row.v.changeKg} kg)`,
      `🎯 Hedef İlerlemesi: %${row.v.progress} (${row.done} kontrol seansı)`,
      `🌿 Sürdürülebilir, yasaksız ve kişiye özel klinik beslenme ile sağlıklı dönüşüm!`,
    ].join('\n');
    void globalThis.navigator?.clipboard?.writeText(text);
    this.notify.success('Sosyal medya başarı hikayesi metni panoya kopyalandı.');
  }

  print(): void {
    if (!this.subs.canUseAdvancedReports()) {
      this.notify.warning(
        'PDF Çıktısı Profesyonel ve Klinik pakette aktiftir',
        'Başlangıç paketinde temel ilerleme ekranı sunulur. PDF çıktısı için paketinizi yükseltin.',
      );
      return;
    }
    window.print();
  }
}
