import { Component, OnDestroy, computed, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SITE_ORIGIN, SeoService } from '../../core/seo/seo';

export interface SeoFaqItem {
  readonly q: string;
  readonly a: string;
}

export interface SeoTopicConfig {
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly metaDescription: string;
  readonly eyebrow: string;
  readonly h1: string;
  readonly lead: string;
  readonly highlights: readonly { readonly icon: string; readonly title: string; readonly body: string }[];
  readonly faqs: readonly SeoFaqItem[];
}

export const SEO_TOPICS: Record<string, SeoTopicConfig> = {
  'diyetisyen-programi': {
    slug: 'diyetisyen-programi',
    path: '/diyetisyen-programi',
    title: 'Diyetisyen Programı & Klinik Yönetim Yazılımı · OdivonDiet',
    metaDescription:
      'Türkiye’nin bulut tabanlı diyetisyen programı: danışan takibi, dijital ön anamnez, beslenme planı, InBody/BIA analizi, e-SMM ve mobil danışan portalı. 14 gün ücretsiz deneyin.',
    eyebrow: 'Diyetisyen Yazılımı & Klinik Yönetimi',
    h1: 'Modern klinikler için bulut tabanlı diyetisyen programı',
    lead: 'Excel tablolarını ve dağınık WhatsApp sohbetlerini geride bırakın. OdivonDiet ile danışan kabulünden beslenme planına, kan tahlili analizinden online tahsilata kadar tüm kliniğinizi tek ekranda yönetin.',
    highlights: [
      {
        icon: 'assignment_ind',
        title: 'Dijital Ön Anamnez & Yaşam Tarzı Skoru',
        body: 'Danışanınız görüşme öncesi portaldan uyku, su, sindirim ve sevmediği besinleri doldurur; sistem otomatik risk analizi çıkarır.',
      },
      {
        icon: 'biotech',
        title: 'Kan Tahlili, İlaç Etkileşimi & GLP-1 Stüdyosu',
        body: 'HOMA-IR hesaplama, ilaç–besin çapraz denetimi ve GLP-1 kullanan danışanlarda kas kaybı takibi yerleşik gelir.',
      },
      {
        icon: 'payments',
        title: 'Online Ödeme, e-SMM & Klinik Web Sitesi',
        body: 'iyzico/PayTR ile kartla tahsilat alın, muhasebe CSV paketinizi indirin ve kendi alan adınızda online randevu sitenizi yayınlayın.',
      },
      {
        icon: 'verified_user',
        title: 'KVKK Uyumlu Altyapı & PIN Ekran Kilidi',
        body: 'Özel nitelikli sağlık verileri için imzalı danışan açık rızası, rol bazlı ekip yetkilendirmesi ve anlık ekran kilidi.',
      },
    ],
    faqs: [
      {
        q: 'OdivonDiet diyetisyen programını ücretsiz deneyebilir miyim?',
        a: 'Evet. Kayıt olduğunuz anda kredi kartı gerekmeden 14 gün boyunca Profesyonel paketin tüm özelliklerini ücretsiz deneyebilirsiniz.',
      },
      {
        q: 'Kurulum veya bilgisayar programı indirmek gerekiyor mu?',
        a: 'Hayır. OdivonDiet tamamen bulut tabanlıdır; Windows, Mac, tablet ve telefon tarayıcısından kurulum yapmadan anında kullanabilirsiniz.',
      },
      {
        q: 'Mevcut danışanlarımı Excel’den aktarabilir miyim?',
        a: 'Evet. Danışanlar ekranındaki Excel (.xlsx) ve CSV içe aktarma aracıyla Türkçe sütun başlıklarını otomatik eşleştirip saniyeler içinde aktarabilirsiniz.',
      },
    ],
  },
  'danisan-takip-programi': {
    slug: 'danisan-takip-programi',
    path: '/danisan-takip-programi',
    title: 'Danışan Takip Programı, Dijital Anamnez & InBody Analizi · OdivonDiet',
    metaDescription:
      'Diyetisyenler için danışan takip programı: InBody/BIA vücut analizi grafikleri, dijital ön anamnez, 24 saatlik tüketim kaydı, randevu hatırlatma ve danışan portalı.',
    eyebrow: 'Danışan Takip & Ölçüm Yazılımı',
    h1: 'Her danışanın gelişimini grafiklerle izleyen danışan takip programı',
    lead: 'Kilo, bel/kalça çevresi, yağ/kas yüzdesi (InBody/BIA), kan tahlilleri ve seans SOAP notlarını tek danışan dosyasında toplayın; hedefe ilerlemeyi anlık görün.',
    highlights: [
      {
        icon: 'monitor_weight',
        title: 'InBody / BIA Ölçüm & Trend Grafikleri',
        body: 'Kilo, yağ oranı, kas kütlesi ve bel/kalça değişimini zaman serisi grafikleriyle hem siz hem danışanınız takip eder.',
      },
      {
        icon: 'fact_check',
        title: '24 Saatlik Besin Tüketim Kaydı & Açık Analizi',
        body: 'Danışanın son 24 saatte gerçekte tükettiği besinleri girin; kalori, protein, lif ve yüksek GI sapmaları anında hesaplansın.',
      },
      {
        icon: 'photo_camera',
        title: 'Fotoğraflı Öğün Günlüğü & Geri Bildirim',
        body: 'Danışanlar öğün fotoğraflarını portaldan yükler, siz tek tıkla yıldız ve geri bildirim vererek uyumu yükseltirsiniz.',
      },
      {
        icon: 'event_available',
        title: 'Görüşme Takvimi, Bekleme Listesi & Hatırlatma',
        body: 'Çift randevu korumalı klinik takvim, iptal durumlarında bekleme listesi ve WhatsApp/e-posta şablonları.',
      },
    ],
    faqs: [
      {
        q: 'Danışanlar kendi gelişim grafiklerini görebiliyor mu?',
        a: 'Evet. Danışan portalı üzerinden kilo trendini, hedef yüzdesini, aktif diyet planını ve yaklaşan randevularını güvenle görebilirler.',
      },
      {
        q: 'InBody veya Tanita cihazlarından gelen ölçümleri kaydedebilir miyim?',
        a: 'Evet. Kilo, yağ yüzdesi, kas kütlesi, bel ve kalça çevresi değerlerini her kontrolde kaydedip önceki ölçümlerle otomatik karşılaştırabilirsiniz.',
      },
    ],
  },
  'beslenme-plani-yazilimi': {
    slug: 'beslenme-plani-yazilimi',
    path: '/beslenme-plani-yazilimi',
    title: 'Beslenme Planı & 24 Saatlik Tüketim Analizi Yazılımı · OdivonDiet',
    metaDescription:
      'Diyetisyenler için otomatik kalori, makro, lif ve BeBis değişim grubu hesaplayan beslenme planı yazılımı. 7 günlük alışveriş listesi, tarif mühendisliği ve besin değiştirme.',
    eyebrow: 'Menü Mühendisliği & Besin Kütüphanesi',
    h1: 'Dakikalar içinde bilimsel beslenme planı hazırlama yazılımı',
    lead: 'Mifflin-St Jeor, Harris-Benedict ve Katch-McArdle formülleriyle enerji hedefini hesaplayın; 8 değişim grubu, özel tarifler ve 7 günlük akıllı alışveriş listesiyle planlarınızı profesyonelleştirin.',
    highlights: [
      {
        icon: 'restaurant_menu',
        title: 'Otomatik Makro, Lif & Değişim Grubu Hesabı',
        body: 'Öğünlere besin ekledikçe kalori, protein, karbonhidrat, yağ, lif ve glisemik indeks dengesi anlık güncellenir.',
      },
      {
        icon: 'grocery',
        title: '7 Günlük Akıllı Alışveriş Listesi',
        body: 'Hazırladığınız diyet planından otomatik olarak haftalık gramajlı market listesi üretilir; danışan portaldan işaretler.',
      },
      {
        icon: 'swap_horiz',
        title: 'Danışan İçin "Bunu Yiyemiyorum" Eşdeğer Değişim',
        body: 'Danışan o gün tüketemediği besini eşdeğer kalori/değişim grubundaki alternatifle değiştirip programa sadık kalır.',
      },
      {
        icon: 'auto_awesome',
        title: 'AI NutriPilot & Çoklu Malzemeli Tarif Mühendisliği',
        body: 'Kendi klinik tariflerinizi çoklu malzemeden 1 porsiyon besin değerleriyle hesaplayıp kütüphaneye kaydedin.',
      },
    ],
    faqs: [
      {
        q: 'Hazırladığım beslenme planlarını PDF veya çıktı olarak alabilir miyim?',
        a: 'Evet. Hem diyetisyen panelinden hem de danışan portalından temiz yazdırma/PDF çıktısı alabilir, ayrıca 7 günlük alışveriş listesini paylaşabilirsiniz.',
      },
      {
        q: 'Kendi özel yemek ve tariflerimi besin kütüphanesine ekleyebilir miyim?',
        a: 'Evet. Tarif mühendisliği aracıyla birden fazla malzemeyi birleştirip porsiyon başına kalori, makro, lif ve alerjen değerlerini otomatik hesaplayabilirsiniz.',
      },
    ],
  },
  'online-diyet-yazilimi': {
    slug: 'online-diyet-yazilimi',
    path: '/online-diyet-yazilimi',
    title: 'Online Diyet, Grup Programları & Mobil Danışan Portalı · OdivonDiet',
    metaDescription:
      'Online diyetisyenlik ve 21 günlük grup programları için uçtan uca yazılım: danışan portalı, toplu mesaj/görev dağıtımı, özel klinik web sitesi ve online kartla tahsilat.',
    eyebrow: 'Online Diyetisyenlik & Grup Kohortları',
    h1: 'Online diyet ve grup programlarıyla kliniğinizi ölçeklendirin',
    lead: 'Sadece birebir görüşmelerle sınırlı kalmayın. 21 Gün Şekersiz gibi grup programları açın, tüm katılımcılara tek tıkla mesaj ve görev gönderin, kendi web sitenizden 7/24 online randevu ve ödeme alın.',
    highlights: [
      {
        icon: 'groups',
        title: 'Grup Programları & 21 Günlük Kohort Yönetimi',
        body: 'Birden fazla danışanı tek grupta toplayın; tek tıkla toplu motivasyon mesajı ve günlük alışkanlık görevi dağıtın.',
      },
      {
        icon: 'language',
        title: 'Kliniğe Özel Web Sitesi & Alan Adı',
        body: 'Kendi alan adınızda (www.klinikadi.com) hizmetlerinizi, blog yazılarınızı ve online randevu takviminizi yayınlayın.',
      },
      {
        icon: 'forum',
        title: 'Canlı Danışan Portalı & Anlık Mesajlaşma',
        body: 'WhatsApp numaranızı paylaşmadan güvenli portal üzerinden mesajlaşın, görev atayın ve su/öğün takibini izleyin.',
      },
      {
        icon: 'card_giftcard',
        title: 'Sadakat Kartı, Memnuniyet Anketi & Hediye Çeki',
        body: 'Kontrol seanslarında damga kazandırın, memnun danışanları Google yorumuna yönlendirin ve hediye çeki satın.',
      },
    ],
    faqs: [
      {
        q: 'Grup programlarında her danışana tek tek mi mesaj atmam gerekiyor?',
        a: 'Hayır. Grup Programları (/cohorts) ekranından tek bir tıkla grubun tüm katılımcılarına aynı anda portal mesajı veya günlük görev gönderebilirsiniz.',
      },
      {
        q: 'Kendi alan adımı (domain) OdivonDiet klinik siteme bağlayabilir miyim?',
        a: 'Evet. Klinik Web Sitesi ayarlarından özel alan adınızı tanımlayıp DNS adımlarını tamamladığınızda ziyaretçileriniz doğrudan sizin sitenizi görür.',
      },
    ],
  },
};

export const SEO_TOPIC_LIST: readonly SeoTopicConfig[] = Object.values(SEO_TOPICS);

@Component({
  selector: 'app-seo-landing-page',
  imports: [RouterLink],
  template: `
    @if (topic(); as t) {
      <div class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header
          class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90"
        >
          <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
            <a routerLink="/" class="flex items-center gap-2.5 font-extrabold tracking-tight">
              <span
                class="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white"
              >
                <span class="material-symbols-rounded icon-fill !text-xl" aria-hidden="true">
                  nutrition
                </span>
              </span>
              <span>OdivonDiet</span>
            </a>
            <nav aria-label="Üst bağlantılar" class="flex items-center gap-2 sm:gap-3">
              <a routerLink="/checkup" class="odv-btn-ghost hidden text-xs sm:inline-flex">
                Ücretsiz Metabolik Test
              </a>
              <a routerLink="/login" class="odv-btn-ghost text-xs">Giriş Yap</a>
              <a routerLink="/register" class="odv-btn-primary text-xs">14 Gün Ücretsiz Dene</a>
            </nav>
          </div>
        </header>

        <main class="mx-auto max-w-6xl space-y-14 px-4 py-12 sm:px-6 lg:py-16">
          <!-- Breadcrumb -->
          <nav aria-label="Sayfa yolu" class="flex items-center gap-2 text-xs text-slate-500">
            <a routerLink="/" class="hover:text-violet-600">Ana Sayfa</a>
            <span aria-hidden="true">/</span>
            <span class="font-semibold text-slate-800 dark:text-slate-200">{{ t.eyebrow }}</span>
          </nav>

          <!-- Hero -->
          <section class="mx-auto max-w-3xl text-center">
            <span class="odv-badge odv-tone-primary">{{ t.eyebrow }}</span>
            <h1 class="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
              {{ t.h1 }}
            </h1>
            <p class="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">
              {{ t.lead }}
            </p>
            <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a routerLink="/register" class="odv-btn-primary">
                <span class="material-symbols-rounded !text-lg" aria-hidden="true">rocket_launch</span>
                14 Gün Ücretsiz Başla
              </a>
              <a routerLink="/tanitim" class="odv-btn-secondary">
                Tüm Özellikleri & Fiyatları Gör
              </a>
              <a routerLink="/checkup" class="odv-btn-ghost">
                Metabolik Yaş Testi →
              </a>
            </div>
          </section>

          <!-- Feature Grid -->
          <section aria-label="Öne çıkan yetenekler" class="grid gap-5 md:grid-cols-2">
            @for (item of t.highlights; track item.title) {
              <article class="odv-card p-6">
                <span
                  class="grid size-11 place-items-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300"
                >
                  <span class="material-symbols-rounded" aria-hidden="true">{{ item.icon }}</span>
                </span>
                <h2 class="mt-4 text-lg font-extrabold">{{ item.title }}</h2>
                <p class="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {{ item.body }}
                </p>
              </article>
            }
          </section>

          <!-- FAQ -->
          <section class="odv-card p-6 sm:p-8" aria-label="Sıkça sorulan sorular">
            <h2 class="text-xl font-extrabold">Sıkça Sorulan Sorular</h2>
            <dl class="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
              @for (faq of t.faqs; track faq.q) {
                <div class="py-4 first:pt-0 last:pb-0">
                  <dt class="text-sm font-extrabold text-slate-900 dark:text-white">{{ faq.q }}</dt>
                  <dd class="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {{ faq.a }}
                  </dd>
                </div>
              }
            </dl>
          </section>

          <!-- Internal SEO Cross-Links -->
          <section aria-label="Diğer OdivonDiet çözümleri">
            <h2 class="text-base font-extrabold text-slate-800 dark:text-slate-200">
              Diğer Klinik Çözümlerimizi Keşfedin
            </h2>
            <div class="mt-3 grid gap-3 sm:grid-cols-3">
              @for (other of relatedTopics(); track other.slug) {
                <a
                  [routerLink]="other.path"
                  class="odv-card block p-4 transition hover:border-violet-300 dark:hover:border-violet-700"
                >
                  <span class="odv-eyebrow">{{ other.eyebrow }}</span>
                  <strong class="mt-1 block text-sm font-extrabold">{{ other.h1 }}</strong>
                </a>
              }
            </div>
          </section>
        </main>

        <footer class="border-t border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800">
          <p>© {{ year }} OdivonDiet · Bulut Tabanlı Diyetisyen & Danışan Takip Yazılımı</p>
          <div class="mt-3 flex flex-wrap justify-center gap-4">
            <a routerLink="/" class="hover:text-violet-600">Ana Sayfa</a>
            <a routerLink="/tanitim" class="hover:text-violet-600">Özellikler & Fiyatlar</a>
            <a routerLink="/checkup" class="hover:text-violet-600">Metabolik Yaş Testi</a>
            <a routerLink="/yasal/kvkk-aydinlatma" class="hover:text-violet-600">KVKK</a>
            <a routerLink="/yasal/gizlilik" class="hover:text-violet-600">Gizlilik</a>
          </div>
        </footer>
      </div>
    }
  `,
})
export class SeoLandingPage implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly seo = inject(SeoService);

  readonly year = new Date().getFullYear();
  readonly topic = computed<SeoTopicConfig>(() => {
    const slug = (this.route.snapshot.data['seoSlug'] as string | undefined) ?? 'diyetisyen-programi';
    return SEO_TOPICS[slug] ?? SEO_TOPICS['diyetisyen-programi'];
  });
  readonly relatedTopics = computed(() =>
    SEO_TOPIC_LIST.filter((item) => item.slug !== this.topic().slug),
  );

  constructor() {
    effect(() => {
      const t = this.topic();
      this.title.setTitle(t.title);
      this.seo.setStructuredData({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'OdivonDiet', item: `${SITE_ORIGIN}/` },
              { '@type': 'ListItem', position: 2, name: t.eyebrow, item: `${SITE_ORIGIN}${t.path}` },
            ],
          },
          {
            '@type': 'FAQPage',
            mainEntity: t.faqs.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
          },
        ],
      });
    });
  }

  ngOnDestroy(): void {
    this.seo.clearStructuredData();
  }
}
