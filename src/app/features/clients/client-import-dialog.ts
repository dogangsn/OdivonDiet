import { Component, computed, inject, input, output, signal } from '@angular/core';
import { SubscriptionStore } from '../../core/billing/subscription-store';
import { DietStore } from '../../core/data/diet-store';
import { Notify } from '../../core/notify/notify';
import { SlideOver } from '../../shared/ui/slide-over';
import {
  IMPORT_FIELDS,
  ImportField,
  Mapping,
  Sheet,
  buildClients,
  guessMapping,
  parseDelimited,
  readXlsx,
  templateCsv,
} from './client-import';

@Component({
  selector: 'app-client-import-dialog',
  imports: [SlideOver],
  template: `
    <app-slide-over
      [open]="open()"
      [dirty]="sheet().length > 0"
      [wide]="true"
      icon="upload_file"
      eyebrow="Danışanlar"
      title="Excel'den danışan aktar"
      description="Excel (.xlsx), CSV dosyası yükleyin ya da Excel'den kopyalayıp yapıştırın."
      [submitLabel]="importCount() ? importCount() + ' danışanı ekle' : 'Danışan ekle'"
      [submitting]="busy()"
      (closed)="close()"
      (submitted)="confirm()"
    >
      <div class="space-y-5">
        @if (!sheet().length) {
          <label
            class="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-violet-400 dark:border-slate-700"
          >
            <span class="material-symbols-rounded !text-4xl text-violet-500" aria-hidden="true"
              >table_view</span
            >
            <span class="text-sm font-bold">Dosya seçin (.xlsx, .csv)</span>
            <span class="text-xs text-slate-500"
              >İlk satır sütun başlıkları olmalı: Ad Soyad, Telefon, Kilo gibi.</span
            >
            <input
              type="file"
              class="sr-only"
              accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              (change)="onFile($event)"
            />
          </label>
          <div>
            <label class="odv-label" for="import-paste"
              >ya da Excel'den kopyalayıp buraya yapıştırın</label
            >
            <textarea
              id="import-paste"
              class="odv-input min-h-28 font-mono !text-xs"
              placeholder="Ad Soyad	Telefon	Kilo&#10;Ayşe Yılmaz	0532 123 45 67	78,5"
              (paste)="onPaste($event)"
            ></textarea>
          </div>
          <button type="button" class="odv-btn-ghost !text-xs" (click)="downloadTemplate()">
            <span class="material-symbols-rounded !text-base" aria-hidden="true">download</span>
            Örnek Excel şablonunu indir
          </button>
          @if (error()) {
            <p
              role="alert"
              class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
            >
              {{ error() }}
            </p>
          }
        } @else {
          <section>
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-bold">Sütunları eşleştirin</h3>
              <button type="button" class="odv-btn-ghost !py-1 !text-xs" (click)="reset()">
                Başka dosya seç
              </button>
            </div>
            <p class="mt-1 text-xs text-slate-500">
              {{ fileName() || 'Yapıştırılan veri' }} · {{ dataRows().length }} satır. Başlıkları
              otomatik tanıdık, gerekirse düzeltin.
            </p>
            <div class="mt-3 grid gap-3 sm:grid-cols-3">
              @for (f of fields; track f.id) {
                <label class="block">
                  <span class="odv-label">{{ f.label }}</span>
                  <select
                    class="odv-input !py-1.5 !text-xs"
                    [value]="mapping()[f.id] ?? -1"
                    (change)="setMapping(f.id, $event)"
                  >
                    <option [value]="-1">—</option>
                    @for (h of headers(); track $index) {
                      <option [value]="$index" [selected]="mapping()[f.id] === $index">
                        {{ h || 'Sütun ' + ($index + 1) }}
                      </option>
                    }
                  </select>
                </label>
              }
            </div>
          </section>

          <section>
            <h3 class="text-sm font-bold">Önizleme</h3>
            <div
              class="mt-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <table class="w-full text-start text-xs">
                <thead class="bg-slate-50 text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th class="px-3 py-2">Ad soyad</th>
                    <th class="px-3 py-2">Telefon</th>
                    <th class="px-3 py-2">E-posta</th>
                    <th class="px-3 py-2">Doğum</th>
                    <th class="px-3 py-2">Boy</th>
                    <th class="px-3 py-2">Kilo</th>
                    <th class="px-3 py-2">Hedef</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of result().drafts.slice(0, 6); track $index) {
                    <tr class="border-t border-slate-100 dark:border-slate-800">
                      <td class="px-3 py-2 font-semibold">{{ d.firstName }} {{ d.lastName }}</td>
                      <td class="px-3 py-2">{{ d.phone || '—' }}</td>
                      <td class="px-3 py-2">{{ d.email || '—' }}</td>
                      <td class="px-3 py-2">{{ d.birthDate || '—' }}</td>
                      <td class="px-3 py-2">{{ d.heightCm || '—' }}</td>
                      <td class="px-3 py-2">{{ d.startWeightKg || '—' }}</td>
                      <td class="px-3 py-2">{{ d.targetWeightKg || '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <ul class="mt-3 space-y-1 text-xs">
              <li class="font-semibold text-emerald-700 dark:text-emerald-300">
                {{ result().drafts.length }} danışan eklenecek
              </li>
              @if (result().skipped.length) {
                <li class="text-slate-500">
                  {{ result().skipped.length }} satır atlanacak:
                  {{ skippedSummary() }}
                </li>
              }
              @if (overLimit() > 0) {
                <li class="font-semibold text-amber-700">
                  Paketiniz en fazla {{ limit() }} aktif danışana izin veriyor; ilk
                  {{ importCount() }}
                  danışan eklenecek. Hepsini eklemek için paketinizi yükseltin.
                </li>
              }
              @if (missingBody()) {
                <li class="text-slate-500">
                  Boy veya kilosu olmayan danışanlarda VKİ hesaplanmaz; ilk ölçümde
                  tamamlayabilirsiniz.
                </li>
              }
            </ul>
          </section>
        }
      </div>
    </app-slide-over>
  `,
})
export class ClientImportDialog {
  private readonly store = inject(DietStore);
  private readonly subs = inject(SubscriptionStore);
  private readonly notify = inject(Notify);

  readonly open = input(false);
  readonly closed = output<void>();

  readonly fields = IMPORT_FIELDS;
  readonly sheet = signal<Sheet>([]);
  readonly fileName = signal('');
  readonly mapping = signal<Mapping>({});
  readonly error = signal('');
  readonly busy = signal(false);

  readonly headers = computed(() => this.sheet()[0] ?? []);
  readonly dataRows = computed(() => this.sheet().slice(1));
  readonly result = computed(() =>
    buildClients(this.dataRows(), this.mapping(), this.store.clients()),
  );

  /** Room left in the package; null = unlimited. */
  readonly limit = computed(() => this.subs.state()?.plan.clientLimit ?? null);
  readonly room = computed(() => {
    const limit = this.limit();
    return limit === null ? Infinity : Math.max(0, limit - this.store.activeClients().length);
  });
  readonly importCount = computed(() => Math.min(this.result().drafts.length, this.room()));
  readonly overLimit = computed(() => this.result().drafts.length - this.importCount());
  readonly missingBody = computed(() =>
    this.result().drafts.some((d) => !d.heightCm || !d.startWeightKg),
  );
  readonly skippedSummary = computed(() => {
    const groups = new Map<string, number[]>();
    for (const s of this.result().skipped)
      groups.set(s.reason, [...(groups.get(s.reason) ?? []), s.row]);
    return [...groups]
      .map(
        ([reason, rows]) =>
          `${reason} (satır ${rows.slice(0, 5).join(', ')}${rows.length > 5 ? '…' : ''})`,
      )
      .join(' · ');
  });

  async onFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.error.set('');
    try {
      const sheet = /\.xlsx$/i.test(file.name)
        ? await readXlsx(await file.arrayBuffer())
        : parseDelimited(await file.text());
      this.load(sheet, file.name);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Dosya okunamadı.');
    }
  }

  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!text.trim()) return;
    event.preventDefault();
    this.load(parseDelimited(text), '');
  }

  load(sheet: Sheet, name: string): void {
    if (sheet.length < 2) {
      this.error.set('En az bir başlık satırı ve bir danışan satırı gerekli.');
      return;
    }
    const mapping = guessMapping(sheet[0]);
    this.sheet.set(sheet);
    this.fileName.set(name);
    this.mapping.set(mapping);
  }

  setMapping(field: ImportField, event: Event): void {
    const index = Number((event.target as HTMLSelectElement).value);
    this.mapping.update((m) => {
      const next: Mapping = { ...m };
      if (index < 0) delete next[field];
      else next[field] = index;
      return next;
    });
  }

  reset(): void {
    this.sheet.set([]);
    this.fileName.set('');
    this.mapping.set({});
    this.error.set('');
  }

  close(): void {
    this.reset();
    this.closed.emit();
  }

  confirm(): void {
    const drafts = this.result().drafts.slice(0, this.importCount());
    if (!drafts.length) {
      this.notify.warning(
        'Eklenecek danışan yok',
        this.mapping().fullName === undefined && this.mapping().firstName === undefined
          ? 'Ad soyad sütununu eşleştirin.'
          : 'Tüm satırlar zaten kayıtlı ya da adı boş.',
      );
      return;
    }
    this.busy.set(true);
    const created = this.store.importClients(drafts);
    this.busy.set(false);
    this.notify.success('Danışanlar eklendi', `${created.length} danışan listenize aktarıldı.`);
    this.close();
  }

  downloadTemplate(): void {
    const blob = new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'odivondiet-danisan-sablonu.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
