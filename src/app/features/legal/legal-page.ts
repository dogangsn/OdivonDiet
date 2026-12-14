import { Component, computed, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LEGAL_VERSION } from '../../domain/legal-entity';
import { openCookiePreferences } from '../../shared/ui/cookie-banner';
import { LEGAL_DOCS, legalDoc } from './legal-docs';

interface TextPart {
  readonly text: string;
  readonly missing: boolean;
}

/** Splits text so that not-yet-filled values such as "[Şirket unvanı]" can be highlighted. */
export function textParts(text: string): TextPart[] {
  return text
    .split(/(\[[^\]]+\])/)
    .filter((t) => t !== '')
    .map((t) => ({ text: t, missing: /^\[[^\]]+\]$/.test(t) }));
}

@Component({
  selector: 'app-legal-page',
  imports: [RouterLink],
  template: `
    <div
      class="min-h-screen bg-gradient-to-b from-violet-50/60 via-white to-white px-4 py-8 text-slate-800 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 dark:text-slate-200"
    >
      <div class="mx-auto max-w-5xl">
        <header class="mb-6 flex flex-wrap items-center justify-between gap-3">
          <a
            routerLink="/"
            class="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white"
          >
            <span
              class="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white"
            >
              <span class="material-symbols-rounded !text-lg" aria-hidden="true">nutrition</span>
            </span>
            OdivonDiet
          </a>
          <a routerLink="/" class="odv-btn-ghost !py-1.5 !text-xs">Ana sayfaya dön</a>
        </header>

        <div class="grid gap-6 md:grid-cols-[230px_1fr]">
          <nav aria-label="Yasal metinler" class="md:sticky md:top-6 md:self-start print:hidden">
            <ul class="space-y-1 text-sm">
              @for (d of docs; track d.slug) {
                <li>
                  <a
                    [routerLink]="['/yasal', d.slug]"
                    class="block rounded-lg px-3 py-2 font-semibold"
                    [class]="
                      d.slug === doc()?.slug
                        ? 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900'
                    "
                    >{{ d.title }}</a
                  >
                </li>
              }
              <li>
                <button
                  type="button"
                  class="block w-full rounded-lg px-3 py-2 text-start font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
                  (click)="cookiePrefs()"
                >
                  Çerez tercihleri
                </button>
              </li>
            </ul>
          </nav>

          @if (doc(); as d) {
            <article class="odv-card p-6 sm:p-8">
              <h1 class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ d.title }}</h1>
              <p class="mt-1 text-xs text-slate-500">Son güncelleme: {{ updated }}</p>
              <p class="mt-3 text-sm text-slate-600 dark:text-slate-400">{{ d.summary }}</p>
              @for (s of d.sections; track s.heading) {
                <section class="mt-6">
                  <h2 class="text-base font-bold text-slate-900 dark:text-white">
                    {{ s.heading }}
                  </h2>
                  @for (p of s.paragraphs ?? []; track $index) {
                    <p class="mt-2 text-sm leading-relaxed">
                      @for (part of parts(p); track $index) {
                        @if (part.missing) {
                          <mark class="rounded bg-amber-100 px-1 text-amber-900">{{
                            part.text
                          }}</mark>
                        } @else {
                          {{ part.text }}
                        }
                      }
                    </p>
                  }
                  @if (s.bullets?.length) {
                    <ul class="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed">
                      @for (b of s.bullets; track $index) {
                        <li>
                          @for (part of parts(b); track $index) {
                            @if (part.missing) {
                              <mark class="rounded bg-amber-100 px-1 text-amber-900">{{
                                part.text
                              }}</mark>
                            } @else {
                              {{ part.text }}
                            }
                          }
                        </li>
                      }
                    </ul>
                  }
                </section>
              }
              <div class="mt-8 flex gap-2 print:hidden">
                <button type="button" class="odv-btn-secondary !text-xs" (click)="print()">
                  <span class="material-symbols-rounded !text-base" aria-hidden="true">print</span>
                  Yazdır / PDF
                </button>
              </div>
            </article>
          } @else {
            <article class="odv-card p-6 sm:p-8">
              <h1 class="text-2xl font-extrabold text-slate-900 dark:text-white">Yasal metinler</h1>
              <ul class="mt-4 space-y-3">
                @for (d of docs; track d.slug) {
                  <li>
                    <a
                      [routerLink]="['/yasal', d.slug]"
                      class="font-bold text-violet-700 hover:underline dark:text-violet-300"
                      >{{ d.title }}</a
                    >
                    <p class="text-sm text-slate-500">{{ d.summary }}</p>
                  </li>
                }
              </ul>
            </article>
          }
        </div>
      </div>
    </div>
  `,
})
export class LegalPage {
  private readonly route = inject(ActivatedRoute);
  readonly docs = LEGAL_DOCS;
  readonly updated = new Date(LEGAL_VERSION).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  private readonly slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('doc') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('doc') ?? '',
  });
  readonly doc = computed(() => legalDoc(this.slug()));
  readonly parts = textParts;
  private readonly title = inject(Title);

  constructor() {
    effect(() => {
      const d = this.doc();
      this.title.setTitle(d ? `${d.title} · OdivonDiet` : 'Yasal metinler · OdivonDiet');
    });
  }

  print(): void {
    window.print();
  }

  cookiePrefs(): void {
    openCookiePreferences();
  }
}
