import { LEGAL_ENTITY as E } from '../../domain/legal-entity';

/** One block of a legal text: a heading with paragraphs and/or a bullet list. */
export interface LegalSection {
  readonly heading: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
}

export interface LegalDoc {
  readonly slug: string;
  readonly title: string;
  /** One line shown in the document list and as the meta description. */
  readonly summary: string;
  readonly sections: readonly LegalSection[];
}

const SELLER = [
  `Unvan: ${E.title}`,
  `Adres: ${E.address}`,
  `Vergi dairesi / no: ${E.taxOffice} / ${E.taxNumber}`,
  `MERSİS no: ${E.mersis}`,
  `E-posta: ${E.email}`,
  `KEP: ${E.kep}`,
  `Telefon: ${E.phone}`,
];

const PROCESSORS = [
  'Google Firebase (Google LLC / Google Ireland): kimlik doğrulama ve veritabanı barındırma',
  'Cloudflare, Inc.: web sitesi ve uygulama sunucuları, dosya depolama, saldırı koruması',
  'PayTR Ödeme ve Elektronik Para Kuruluşu A.Ş.: abonelik ödemelerinin tahsili',
  'Google Analytics (yalnızca çerez onayı verirseniz): anonim kullanım istatistikleri',
  'E-posta gönderim hizmeti: doğrulama, davet ve bildirim e-postaları',
];

export const LEGAL_DOCS: readonly LegalDoc[] = [
  {
    slug: 'kvkk-aydinlatma',
    title: 'KVKK Aydınlatma Metni',
    summary:
      'OdivonDiet’i kullanan diyetisyenlerin ve site ziyaretçilerinin kişisel verilerinin nasıl işlendiği.',
    sections: [
      {
        heading: '1. Veri sorumlusu',
        paragraphs: [
          `6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca, ${E.brand} hesabı açan diyetisyenlerin, klinik çalışanlarının ve ${E.website} ziyaretçilerinin kişisel verileri bakımından veri sorumlusu aşağıda bilgileri yer alan ${E.title}’dır (“Odivon”).`,
        ],
        bullets: SELLER,
      },
      {
        heading: '2. Danışan verileri hakkında önemli not',
        paragraphs: [
          'Diyetisyenlerin OdivonDiet’e kaydettiği danışan bilgileri (kimlik, iletişim, ölçüm, sağlık ve beslenme bilgileri) bakımından veri sorumlusu ilgili diyetisyen veya kliniktir. Odivon bu veriler için yalnızca diyetisyenin talimatıyla hareket eden “veri işleyen”dir. Danışanlar haklarını öncelikle hizmet aldıkları diyetisyene veya kliniğe iletmelidir. Odivon ile diyetisyen arasındaki ilişki Veri İşleme Sözleşmesi’nde düzenlenir.',
        ],
      },
      {
        heading: '3. İşlenen kişisel veriler',
        bullets: [
          'Kimlik: ad, soyad, unvan',
          'İletişim: e-posta adresi, telefon, fatura adresi',
          'Mesleki bilgi: uzmanlık alanı, diploma / oda sicil numarası, klinik adı',
          'Müşteri işlem: paket, ödeme durumu, fatura bilgileri (kart bilgileri Odivon’a ulaşmaz, doğrudan PayTR tarafından işlenir)',
          'İşlem güvenliği: IP adresi, oturum kayıtları, cihaz ve tarayıcı bilgisi, giriş zamanları',
          'Pazarlama (yalnızca onay verirseniz): kullanım istatistikleri, e-posta tercihleri',
        ],
      },
      {
        heading: '4. İşleme amaçları ve hukuki sebepler',
        bullets: [
          'Hesabınızın açılması, hizmetin sunulması ve aboneliğinizin yönetilmesi: sözleşmenin kurulması ve ifası (KVKK m.5/2-c)',
          'Ödeme, faturalama, muhasebe ve yasal saklama yükümlülükleri: kanunlarda açıkça öngörülme ve hukuki yükümlülük (m.5/2-a, ç)',
          'Bilgi güvenliği, kötüye kullanımın önlenmesi, hata ayıklama: meşru menfaat (m.5/2-f)',
          'Destek taleplerinin yanıtlanması: sözleşmenin ifası (m.5/2-c)',
          'Analitik çerezler ve tanıtım e-postaları: açık rızanız (m.5/1)',
        ],
      },
      {
        heading: '5. Aktarım',
        paragraphs: [
          'Kişisel verileriniz, hizmetin sunulması için zorunlu olan ölçüde aşağıdaki hizmet sağlayıcılara ve kanunen yetkili kamu kurumlarına aktarılabilir. Bu sağlayıcıların bir kısmının sunucuları yurt dışında bulunduğundan aktarım, KVKK m.9 uyarınca standart sözleşmeler ve gerekli bildirimler yapılarak gerçekleştirilir.',
        ],
        bullets: PROCESSORS,
      },
      {
        heading: '6. Toplama yöntemi',
        paragraphs: [
          'Verileriniz kayıt, ödeme ve destek formları, uygulama kullanımı, çerezler ve e-posta yazışmaları aracılığıyla elektronik ortamda toplanır.',
        ],
      },
      {
        heading: '7. Saklama süresi',
        paragraphs: [
          'Hesap verileri üyelik süresince ve hesabın kapatılmasından sonra zamanaşımı süreleri boyunca (genel olarak 10 yıl) saklanır. Fatura ve ödeme kayıtları Vergi Usul Kanunu ve Türk Ticaret Kanunu uyarınca 10 yıl saklanır. Süre dolduğunda veriler silinir, yok edilir veya anonim hale getirilir.',
        ],
      },
      {
        heading: '8. Haklarınız',
        paragraphs: ['KVKK m.11 uyarınca Odivon’a başvurarak:'],
        bullets: [
          'Kişisel verilerinizin işlenip işlenmediğini öğrenme ve bilgi talep etme',
          'İşleme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme',
          'Verilerin aktarıldığı üçüncü kişileri bilme',
          'Eksik veya yanlış işlenmiş verilerin düzeltilmesini, şartları oluştuğunda silinmesini isteme',
          'Bu işlemlerin aktarılan üçüncü kişilere bildirilmesini isteme',
          'Münhasıran otomatik sistemlerle analiz sonucu aleyhinize bir sonuca itiraz etme',
          'Kanuna aykırı işleme nedeniyle zarara uğramanız halinde zararın giderilmesini talep etme',
        ],
      },
      {
        heading: '9. Başvuru',
        paragraphs: [
          `Başvurularınızı kimliğinizi doğrulayan bilgilerle ${E.email} adresine kayıtlı e-postanızdan, ${E.kep} KEP adresine veya ${E.address} adresine yazılı olarak iletebilirsiniz. Başvurular en geç 30 gün içinde ücretsiz sonuçlandırılır.`,
        ],
      },
    ],
  },
  {
    slug: 'gizlilik',
    title: 'Gizlilik Politikası',
    summary: 'Verilerinizi nasıl koruduğumuz, kimlerle paylaştığımız ve neleri asla yapmadığımız.',
    sections: [
      {
        heading: 'Kısaca',
        bullets: [
          'Danışan verileriniz size aittir. Satmayız, reklam için kullanmayız, izniniz olmadan kimseyle paylaşmayız.',
          'Kart bilgileriniz bize hiç ulaşmaz; ödemeler PayTR’nin güvenli sayfasında alınır.',
          'Tüm bağlantılar şifrelidir (HTTPS/TLS). Veriler, her kliniğin yalnızca kendi verisini görebildiği ayrı alanlarda tutulur.',
          'Hesabınızı kapattığınızda verilerinizi dışa aktarabilir ve silinmesini isteyebilirsiniz.',
        ],
      },
      {
        heading: 'Güvenlik önlemleri',
        bullets: [
          'Klinik bazında veri ayrımı ve rol tabanlı yetkilendirme (yönetici, diyetisyen, asistan, sekreter)',
          'Fotoğraf ve imzalar için süreli, imzalı bağlantılar; dosyalara doğrudan erişilemez',
          'E-posta doğrulaması, oturum zaman aşımı ve ekran kilidi',
          'Erişim kayıtları ve düzenli yedekleme',
          'Çalışanlarımız ve hizmet sağlayıcılarımız için gizlilik yükümlülükleri',
        ],
      },
      {
        heading: 'Hizmet sağlayıcılar',
        paragraphs: ['Hizmeti sunabilmek için aşağıdaki altyapı sağlayıcılarıyla çalışıyoruz:'],
        bullets: PROCESSORS,
      },
      {
        heading: 'Veri ihlali',
        paragraphs: [
          'Bir güvenlik ihlali fark etmemiz halinde etkilenen klinikleri gecikmeksizin bilgilendirir, Kişisel Verileri Koruma Kurulu’na yapılacak bildirimler için gerekli bilgileri sağlarız.',
        ],
      },
      {
        heading: 'İletişim',
        paragraphs: [
          `Gizlilikle ilgili sorularınız için ${E.email} adresine yazabilirsiniz. Ayrıntılı bilgi için KVKK Aydınlatma Metni’ne bakın.`,
        ],
      },
    ],
  },
  {
    slug: 'cerez',
    title: 'Çerez Politikası',
    summary: 'Sitede hangi çerezlerin kullanıldığı ve tercihinizi nasıl değiştireceğiniz.',
    sections: [
      {
        heading: 'Çerez nedir?',
        paragraphs: [
          'Çerezler ve benzeri tarayıcı depolama alanları, siteyi ziyaret ettiğinizde cihazınıza kaydedilen küçük dosyalardır. Oturumunuzu açık tutmak, tercihlerinizi hatırlamak ve siteyi iyileştirmek için kullanılır.',
        ],
      },
      {
        heading: 'Zorunlu çerezler (onay gerekmez)',
        bullets: [
          'Oturum ve kimlik doğrulama (Firebase): giriş yapmanızı sağlar',
          'Tema, dil, ekran kilidi ve çerez tercihiniz: ayarlarınızı hatırlar',
          'Güvenlik (Cloudflare): saldırıları ve kötü amaçlı trafiği engeller',
        ],
      },
      {
        heading: 'Analitik çerezler (yalnızca onayınızla)',
        bullets: [
          'Google Analytics 4: hangi sayfaların ziyaret edildiğini anonim olarak ölçer. Onay vermezseniz bu çerezler yerleştirilmez.',
        ],
      },
      {
        heading: 'Tercihinizi değiştirme',
        paragraphs: [
          'Sitenin alt kısmındaki “Çerez tercihleri” bağlantısıyla seçiminizi istediğiniz zaman değiştirebilirsiniz. Tarayıcı ayarlarınızdan da çerezleri silebilir veya engelleyebilirsiniz; zorunlu çerezleri engellerseniz giriş yapamayabilirsiniz.',
        ],
      },
    ],
  },
  {
    slug: 'kullanim-sartlari',
    title: 'Kullanım Şartları',
    summary: 'OdivonDiet hizmet sözleşmesi: hesap, abonelik, sorumluluklar ve fesih.',
    sections: [
      {
        heading: '1. Taraflar ve konu',
        paragraphs: [
          `Bu şartlar, ${E.title} (“Odivon”) ile OdivonDiet’e hesap açan diyetisyen, klinik veya işletme (“Kullanıcı”) arasındaki hizmet ilişkisini düzenler. Hesap oluşturarak bu şartları kabul etmiş olursunuz.`,
        ],
      },
      {
        heading: '2. Hizmet',
        paragraphs: [
          'OdivonDiet; danışan takibi, beslenme planı, ölçüm, randevu, mesajlaşma, danışan portalı, klinik web sitesi ve raporlama araçları sunan bulut tabanlı bir yazılımdır (SaaS). Odivon hizmeti geliştirmek için özellikleri değiştirebilir; temel işlevleri kaldıran değişiklikleri önceden bildirir.',
          'OdivonDiet bir karar destek aracıdır; tıbbi teşhis veya tedavi yerine geçmez. Hesaplamalar, uyarılar ve öneriler bilgilendirme amaçlıdır. Danışana verilen beslenme planı ve tavsiyelerin mesleki sorumluluğu Kullanıcıya aittir.',
        ],
      },
      {
        heading: '3. Hesap ve güvenlik',
        bullets: [
          'Kayıtta doğru ve güncel bilgi vermek, şifrenizi gizli tutmak sizin sorumluluğunuzdadır.',
          'Ekibinize açtığınız hesapların yetkilerinden ve kullanımından siz sorumlusunuz.',
          'Hesabınızda yetkisiz bir kullanım fark ederseniz derhal bize bildirin.',
        ],
      },
      {
        heading: '4. Deneme süresi, abonelik ve ödeme',
        bullets: [
          'Yeni hesaplar 14 gün ücretsiz deneme ile başlar; deneme için kart bilgisi istenmez.',
          'Deneme sonunda paket satın alınmazsa hesap yalnızca abonelik sayfasına erişecek şekilde kısıtlanır; verileriniz silinmez.',
          'Paketler aylık veya yıllık dönem için peşin ödenir. Fiyatlara KDV dahildir. Dönem sonunda otomatik çekim yapılmaz; devam etmek için yeni dönem ödemesi yaparsınız.',
          'Odivon fiyatları ileriye dönük olarak değiştirebilir; ödenmiş dönemler etkilenmez.',
        ],
      },
      {
        heading: '5. Kullanıcının yükümlülükleri',
        bullets: [
          'Danışan verileri bakımından veri sorumlusu sizsiniz. Danışanlarınızı KVKK’ya uygun şekilde aydınlatmak ve sağlık verileri için açık rızalarını almak sizin yükümlülüğünüzdür (OdivonDiet’in onam formu bu konuda size yardımcı olur).',
          'Hizmeti hukuka aykırı amaçlarla, başkalarının haklarını ihlal edecek şekilde veya sisteme zarar verecek biçimde kullanamazsınız.',
          'Yazılımı kopyalamak, tersine mühendislik yapmak, otomatik araçlarla aşırı yük oluşturmak yasaktır.',
        ],
      },
      {
        heading: '6. Verileriniz',
        paragraphs: [
          'Hizmete girdiğiniz tüm içerik ve danışan verileri size aittir. Odivon bu verileri yalnızca hizmeti sunmak için ve Veri İşleme Sözleşmesi’ne uygun olarak işler. Aboneliğiniz sona erdiğinde verilerinizi dışa aktarabilirsiniz; talebiniz üzerine veya hesabın kapatılmasından 90 gün sonra veriler silinir (yasal saklama yükümlülükleri saklıdır).',
        ],
      },
      {
        heading: '7. Hizmet sürekliliği ve sorumluluk',
        paragraphs: [
          'Odivon hizmeti kesintisiz ve hatasız sunmak için makul özeni gösterir; ancak bakım, altyapı sağlayıcılarından kaynaklanan arızalar ve mücbir sebepler nedeniyle oluşabilecek kesintilerden sorumlu tutulamaz. Odivon’un bu sözleşmeden doğan toplam sorumluluğu, zararın doğduğu tarihten önceki 12 ayda Kullanıcının ödediği abonelik bedeli ile sınırlıdır. Kast ve ağır ihmal halleri saklıdır.',
        ],
      },
      {
        heading: '8. Fesih',
        paragraphs: [
          'Kullanıcı aboneliğini istediğiniz zaman sonlandırabilir; ödenmiş dönem sonuna kadar hizmet devam eder. Odivon, bu şartların ağır ihlali halinde hesabı bildirimde bulunarak askıya alabilir veya kapatabilir.',
        ],
      },
      {
        heading: '9. Uygulanacak hukuk',
        paragraphs: [
          `Bu şartlara Türk hukuku uygulanır. Uyuşmazlıklarda ${E.court} yetkilidir. Odivon’un elektronik kayıtları HMK m.193 uyarınca delil sözleşmesi niteliğindedir.`,
        ],
      },
    ],
  },
  {
    slug: 'mesafeli-satis',
    title: 'Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme',
    summary: 'Abonelik paketlerinin satışı, ödeme, teslim, iptal ve iade koşulları.',
    sections: [
      {
        heading: '1. Satıcı',
        bullets: SELLER,
      },
      {
        heading: '2. Alıcı',
        paragraphs: [
          'Ödeme sayfasında adı, e-postası, telefonu ve fatura adresi girilen OdivonDiet hesabı sahibi.',
        ],
      },
      {
        heading: '3. Sözleşmenin konusu',
        paragraphs: [
          'Alıcının ödeme sayfasında seçtiği OdivonDiet abonelik paketinin (Başlangıç, Profesyonel veya Klinik), seçilen dönem (aylık veya yıllık) için kullanım hakkının elektronik ortamda sağlanmasıdır. Paket içeriği, tutar (KDV dahil) ve dönem ödeme sayfasında ve abonelik sayfasında gösterilir.',
        ],
      },
      {
        heading: '4. Ödeme ve ifa',
        bullets: [
          'Ödeme, PayTR güvenli ödeme altyapısı üzerinden kredi veya banka kartıyla peşin alınır. Kart bilgileri Satıcıya iletilmez.',
          'Hizmet, ödemenin onaylanmasıyla birlikte anında ve elektronik ortamda ifa edilir; paket hesabınızda hemen etkinleşir.',
          'Dönem sonunda otomatik yenileme veya çekim yapılmaz.',
          'Fatura, Alıcının girdiği bilgilerle elektronik ortamda düzenlenir ve e-posta ile gönderilir.',
        ],
      },
      {
        heading: '5. Cayma hakkı',
        paragraphs: [
          'OdivonDiet mesleki amaçla kullanılan bir yazılımdır. Alıcı tüketici sıfatıyla hareket ediyorsa: Mesafeli Sözleşmeler Yönetmeliği m.15/1-ğ uyarınca elektronik ortamda anında ifa edilen hizmetlerde cayma hakkı bulunmamaktadır. Alıcı, ödemeyi onaylayarak hizmetin anında ifasına başlandığını ve bu nedenle cayma hakkını kaybedeceğini kabul eder.',
          'Buna rağmen müşteri memnuniyeti için: ilk kez satın alınan pakette, ödemeden itibaren 7 gün içinde talep edilirse ücretin tamamı iade edilir.',
        ],
      },
      {
        heading: '6. İptal ve iade',
        bullets: [
          `İptal ve iade talepleri ${E.email} adresine iletilir.`,
          'Onaylanan iadeler, ödemenin yapıldığı karta 10 iş günü içinde yapılır; bankanın yansıtma süresi bankaya göre değişebilir.',
          'Yıllık paketlerde 7 günlük süre geçtikten sonra yapılan iptallerde, kullanılmayan tam aylar için orantılı iade yapılır.',
          'Paket yükseltmelerinde mevcut dönemin kalan tutarı yeni pakete mahsup edilir.',
        ],
      },
      {
        heading: '7. Uyuşmazlık',
        paragraphs: [
          `Tüketici sıfatıyla hareket eden alıcılar, Ticaret Bakanlığınca ilan edilen parasal sınırlar içinde yerleşim yerlerindeki Tüketici Hakem Heyetine veya Tüketici Mahkemesine başvurabilir. Diğer uyuşmazlıklarda ${E.court} yetkilidir.`,
        ],
      },
      {
        heading: '8. Yürürlük',
        paragraphs: [
          'Alıcı, ödeme sayfasında bu sözleşmeyi ve ön bilgilendirmeyi okuyup onayladığında sözleşme elektronik ortamda kurulmuş olur. Sözleşme metni hesabınızda ve bu sayfada her zaman erişilebilir durumdadır.',
        ],
      },
    ],
  },
  {
    slug: 'veri-isleme',
    title: 'Veri İşleme Sözleşmesi',
    summary:
      'Diyetisyen (veri sorumlusu) ile Odivon (veri işleyen) arasında danışan verilerinin işlenmesine ilişkin sözleşme.',
    sections: [
      {
        heading: '1. Taraflar ve roller',
        paragraphs: [
          `Bu sözleşme, OdivonDiet’e kayıt olan diyetisyen veya klinik (“Veri Sorumlusu”) ile ${E.title} (“Veri İşleyen”) arasında, Kullanım Şartları’nın eki olarak kurulur. Veri Sorumlusu, OdivonDiet’e kaydettiği danışan verilerinin işleme amaç ve vasıtalarını belirler; Veri İşleyen bu verileri yalnızca Veri Sorumlusu adına ve talimatıyla işler.`,
        ],
      },
      {
        heading: '2. İşlenen veriler',
        bullets: [
          'İlgili kişiler: danışanlar, danışan adayları, randevu talebinde bulunanlar, klinik çalışanları',
          'Veri kategorileri: kimlik, iletişim, randevu ve ödeme kayıtları, ölçümler, beslenme ve yaşam tarzı bilgileri, öğün fotoğrafları, imzalı onam formları',
          'Özel nitelikli veriler: sağlık verileri (hastalıklar, ilaçlar, laboratuvar değerleri, vücut analizi)',
        ],
      },
      {
        heading: '3. Veri İşleyenin yükümlülükleri',
        bullets: [
          'Verileri yalnızca hizmeti sunmak amacıyla ve Veri Sorumlusunun belgelenmiş talimatlarıyla işlemek; kendi amaçları için kullanmamak, satmamak, reklam için kullanmamak',
          'KVKK m.12 ve Kişisel Verileri Koruma Kurulu’nun özel nitelikli kişisel veriler için öngördüğü yeterli önlemleri almak: şifreli iletim, klinik bazında veri ayrımı, rol tabanlı erişim, erişim kayıtları, yedekleme',
          'Verilere erişen çalışanlarına gizlilik yükümlülüğü getirmek',
          'Alt veri işleyenleri (altyapı sağlayıcıları) bu sözleşmedekine eşdeğer yükümlülüklere bağlamak ve listesini güncel tutmak',
          'Bir veri ihlalini öğrendiğinde Veri Sorumlusunu gecikmeksizin, en geç 48 saat içinde bilgilendirmek ve Kurul’a yapılacak bildirim için gerekli bilgileri sağlamak',
          'İlgili kişi başvurularının yanıtlanmasında Veri Sorumlusuna makul ölçüde yardımcı olmak',
        ],
      },
      {
        heading: '4. Veri Sorumlusunun yükümlülükleri',
        bullets: [
          'Danışanlarını KVKK m.10 uyarınca aydınlatmak',
          'Sağlık verilerinin işlenmesi ve yurt dışında barındırılan altyapıya aktarılması için gerekli açık rızaları almak (OdivonDiet’in imzalı onam formu bu amaçla kullanılabilir)',
          'Gerekiyorsa VERBİS kaydını yaptırmak',
          'Hesabına erişen ekip üyelerinin yetkilerini doğru belirlemek',
        ],
      },
      {
        heading: '5. Alt veri işleyenler ve yurt dışı aktarım',
        paragraphs: [
          'Veri Sorumlusu, aşağıdaki alt veri işleyenlerin kullanılmasına onay verir. Bu sağlayıcıların sunucuları kısmen yurt dışında bulunduğundan aktarım, KVKK m.9 kapsamında standart sözleşmelerle yapılır. Yeni bir alt veri işleyen eklenmesi önceden bildirilir.',
        ],
        bullets: PROCESSORS,
      },
      {
        heading: '6. Sürenin sonu',
        paragraphs: [
          'Hizmet ilişkisi sona erdiğinde Veri Sorumlusu verilerini dışa aktarabilir. Veri İşleyen, hesabın kapatılmasından 90 gün sonra veya Veri Sorumlusunun yazılı talebi üzerine danışan verilerini siler ya da anonim hale getirir; yedeklerdeki kopyalar yedekleme döngüsü içinde silinir.',
        ],
      },
      {
        heading: '7. Denetim',
        paragraphs: [
          'Veri Sorumlusu, makul süre önceden yazılı olarak talep etmek kaydıyla, bu sözleşmeye uyumu gösteren bilgi ve belgeleri isteyebilir.',
        ],
      },
    ],
  },
  {
    slug: 'danisan-acik-riza',
    title: 'Danışan Açık Rıza Metni (Örnek)',
    summary:
      'Diyetisyenlerin danışanlarından sağlık verileri için alabileceği örnek açık rıza metni.',
    sections: [
      {
        heading: 'Bu metin nasıl kullanılır?',
        paragraphs: [
          'Bu metin, diyetisyen ve kliniklerin kendi danışanlarından açık rıza almaları için hazırlanmış bir örnektir. Köşeli parantez içindeki alanları kendi bilgilerinizle doldurun. Panelde “Etkileşim > Onamlar” bölümüne ekleyerek danışanlarınıza portaldan veya mobil uygulamadan imzalatabilirsiniz.',
        ],
      },
      {
        heading: 'Örnek metin',
        paragraphs: [
          '[Diyetisyen / klinik adı] tarafından, beslenme danışmanlığı hizmetinin sunulması amacıyla; boy, kilo, vücut analizi ölçümleri, hastalık ve ilaç bilgileri, laboratuvar sonuçları, beslenme alışkanlıkları ve öğün fotoğrafları gibi sağlık verilerimin işlenmesine,',
          'bu verilerin, hizmetin sunulduğu OdivonDiet yazılımı aracılığıyla, sunucuları yurt dışında da bulunan altyapı sağlayıcılarında (Google Firebase, Cloudflare) saklanmasına ve bu amaçla yurt dışına aktarılmasına,',
          'Aydınlatma Metni’ni okuyup anladığımı beyan ederek açık rızam ile onay veriyorum. Bu onayı dilediğim zaman geri alabileceğimi biliyorum.',
        ],
      },
    ],
  },
];

export const legalDoc = (slug: string): LegalDoc | undefined =>
  LEGAL_DOCS.find((d) => d.slug === slug);
