import { Injectable, Pipe, PipeTransform, computed, inject, signal } from '@angular/core';

export type SupportedLang = 'tr' | 'en' | 'de' | 'fr' | 'es' | 'it' | 'nl' | 'ar';

export interface LanguageOption {
  readonly code: SupportedLang;
  readonly nativeName: string;
  readonly flag: string;
  readonly dir: 'ltr' | 'rtl';
}

export const LANGUAGES: readonly LanguageOption[] = [
  { code: 'tr', nativeName: 'Türkçe', flag: '🇹🇷', dir: 'ltr' },
  { code: 'en', nativeName: 'English', flag: '🇬🇧', dir: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', flag: '🇩🇪', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', flag: '🇫🇷', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', flag: '🇪🇸', dir: 'ltr' },
  { code: 'it', nativeName: 'Italiano', flag: '🇮🇹', dir: 'ltr' },
  { code: 'nl', nativeName: 'Nederlands', flag: '🇳🇱', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', flag: '🇦🇪', dir: 'rtl' },
];

const TR: Record<string, string> = {
  'nav.overview': 'Genel Bakış',
  'nav.modules': 'Modüller',
  'nav.activity': 'Aktiviteler',
  'nav.settings': 'Ayarlar',
  'common.search': 'Danışan, plan, tetkik veya not ara…',
  'common.new': 'Yeni Kayıt',
  'common.active': 'Aktif',
  'common.archive': 'Arşiv',
  'common.save': 'Kaydet',
  'common.cancel': 'Vazgeç',
  'dashboard.live': 'Klinik & Danışan Takip Radarı',
  'dashboard.online': 'Canlı Klinik Verisi',
  'dashboard.health': 'Plan Uyumu',
  'dashboard.capacity': 'Hedef Başarısı',
  'dashboard.today': 'Bugünkü Seanslar',
  'product.category': 'Klinik Beslenme & Diyetisyen Yönetimi',
  'product.tagline': 'Kişiye özel beslenme reçeteleri, ölçülebilir metabolik başarı.',
  'product.promise': 'Danışan profili, beslenme planı, biyobelirteçler ve AI NutriPilot karar desteğini tek profesyonel akışta yönetin.',
  'metric.total': 'Aktif Danışanlar',
  'metric.totalNote': 'Klinik ve online takipte',
  'metric.active': 'Plan Uyum Skoru',
  'metric.activeNote': 'Hedefe ulaşma oranı %92',
  'metric.pending': 'Yaklaşan Seanslar',
  'metric.pendingNote': 'Önümüzdeki 7 gün içinde',
  'metric.score': 'AI İçgörüleri',
  'metric.scoreNote': 'Klinik karar ve makro optimizasyonu',
  'module.title': 'Klinik Beslenme Modülleri',
  'module.subtitle': 'Diyetisyenler ve sağlık profesyonelleri için yeni nesil çalışma alanı',
  'module.one': 'Danışan Portföyü & Anamnez',
  'module.oneDesc': 'Sağlık geçmişi, besin alerjileri, hedefler ve biyometrik kayıtlar',
  'module.two': 'Kişiselleştirilmiş Beslenme Planları',
  'module.twoDesc': 'Enerji, makro/mikro dağılımı ve esnek öğün değişim listeleri',
  'module.three': 'Vücut Kompozisyonu & Biyobelirteçler',
  'module.threeDesc': 'Kilo, yağ/kas analizi, kan tahlilleri ve metabolik trendler',
  'module.four': 'AI NutriPilot Karar Desteği',
  'module.fourDesc': 'Yapay zekâ menü üretici, tahlil yorumlayıcı ve seans asistanı',
  'table.name': 'Kayıt',
  'table.status': 'Durum',
  'empty.title': 'Henüz kayıt bulunmuyor',
  'empty.body': 'İlk danışan veya beslenme kaydını oluşturarak süreci başlatın.',
  'update.title': 'Uygulama güncellemesi hazır',
  'update.body': 'Güvenli biçimde en güncel sürüme geçin.',
  'update.action': 'Şimdi Güncelle',
  'drawer.title': 'Yeni Kayıt Oluştur',
  'drawer.name': 'Kayıt adı',
  'ai.title': 'AI NutriPilot Asistanı',
  'ai.tagline': 'Yapay Zekâ Destekli Klinik Karar & Beslenme Motoru',
  'ai.tab.menu': 'Akıllı Menü Oluşturucu',
  'ai.tab.labs': 'Biyobelirteç & Tahlil Yorumu',
  'ai.tab.recovery': 'Kaçamak & Telafi Simülatörü',
  'ai.tab.consultation': 'Seans Notu & Motivasyon',
  'portal.title': 'Danışan Portalı & Diyet Günlüğü',
  'portal.subtitle': 'Öğün takibi, su sayacı, kaçamak telafisi ve kilo kaydı',
  'portal.todayMeals': 'Bugünkü Öğünler',
  'portal.waterTracker': 'Canlı Su Takibi',
  'portal.cheatReport': 'Kaçamak Bildirimi & AI Telafi',
  'portal.weighIn': 'Haftalık Tartı Bildirimi',
};

const EN: Record<string, string> = {
  'nav.overview': 'Overview',
  'nav.modules': 'Modules',
  'nav.activity': 'Activity',
  'nav.settings': 'Settings',
  'nav.clientPortal': 'Client Portal',
  'common.search': 'Search clients, plans, labs or notes…',
  'common.new': 'New Record',
  'common.active': 'Active',
  'common.archive': 'Archive',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'dashboard.live': 'Clinical & Client Tracking Radar',
  'dashboard.online': 'Live Clinic Data',
  'dashboard.health': 'Diet Compliance',
  'dashboard.capacity': 'Goal Success',
  'dashboard.today': 'Sessions Today',
  'product.category': 'Clinical Nutrition & Dietitian Management',
  'product.tagline': 'Personalized nutrition plans, measurable metabolic success.',
  'product.promise': 'Manage client profiles, nutrition plans, biomarkers and AI NutriPilot clinical decisions in one unified workflow.',
  'metric.total': 'Active Clients',
  'metric.totalNote': 'In clinic and online coaching',
  'metric.active': 'Compliance Score',
  'metric.activeNote': 'Target achievement rate 92%',
  'metric.pending': 'Upcoming Sessions',
  'metric.pendingNote': 'Next 7 days scheduled',
  'metric.score': 'AI Clinical Insights',
  'metric.scoreNote': 'Metabolic decision & macro optimizer',
  'module.title': 'Clinical Nutrition Modules',
  'module.subtitle': 'Next-generation workspace built for dietitians and health professionals',
  'module.one': 'Client Profiles & History',
  'module.oneDesc': 'Medical history, food intolerances, goals and biometric logs',
  'module.two': 'Personalized Meal Plans',
  'module.twoDesc': 'Energy, macro/micro nutrient targets and smart food exchanges',
  'module.three': 'Body Composition & Labs',
  'module.threeDesc': 'Weight, body fat/muscle analysis, blood tests and metabolic trends',
  'module.four': 'AI NutriPilot Decision Support',
  'module.fourDesc': 'AI menu generator, lab test interpreter and consultation copilot',
  'table.name': 'Record',
  'table.status': 'Status',
  'empty.title': 'No records yet',
  'empty.body': 'Create the first client or nutrition record to get started.',
  'update.title': 'Application update ready',
  'update.body': 'Move safely to the latest version.',
  'update.action': 'Update Now',
  'drawer.title': 'Create New Record',
  'drawer.name': 'Record name',
  'ai.title': 'AI NutriPilot Assistant',
  'ai.tagline': 'AI-Powered Clinical Decision & Nutrition Engine',
  'ai.tab.menu': 'Smart Menu Planner',
  'ai.tab.labs': 'Biomarker & Lab Review',
  'ai.tab.recovery': 'Cheat & Recovery Simulator',
  'ai.tab.consultation': 'Consultation & Motivation',
  'portal.title': 'Client Portal & Diet Diary',
  'portal.subtitle': 'Meal tracking, water counter, cheat recovery and weight log',
  'portal.todayMeals': "Today's Meals",
  'portal.waterTracker': 'Live Water Tracker',
  'portal.cheatReport': 'Report Cheat Meal & AI Recovery',
  'portal.weighIn': 'Weekly Weigh-in',
};

const TR_NAV: Record<string, string> = {
  'nav.group.general': 'Genel',
  'nav.group.clients': 'Danışan takibi',
  'nav.group.portal': 'Danışan portalı',
  'nav.group.system': 'Sistem',
  'nav.aiCopilot': 'AI NutriPilot & Büyüme',
  'nav.clients': 'Danışanlar',
  'nav.plans': 'Beslenme planları',
  'nav.foods': 'Besin & yemekler',
  'nav.clinicalLab': 'Klinik & Biyobelirteç',
  'nav.measurements': 'Ölçümler',
  'nav.consultations': 'Görüşmeler',
  'nav.reports': 'Raporlar',
  'nav.crm': 'CRM & Şablonlar',
  'nav.messages': 'Mesajlar',
  'nav.engage': 'Danışan etkileşimi',
  'nav.cohorts': 'Grup programları',
  'nav.site': 'Klinik web sitesi',
  'nav.requests': 'Talepler',
  'nav.tasks': 'Görevler',
  'nav.finance': 'Finans & Tahsilat',
  'nav.billing': 'Abonelik',
  'shell.dietitianPanel': 'Diyetisyen paneli',
  'shell.skipToContent': 'İçeriğe geç',
  'shell.moduleGroups': 'Modül Grupları',
  'shell.expandAll': 'Tümünü Aç',
  'shell.collapseAll': 'Daralt',
};

const EN_NAV: Record<string, string> = {
  'nav.group.general': 'General',
  'nav.group.clients': 'Client Care',
  'nav.group.portal': 'Client Portal',
  'nav.group.system': 'System',
  'nav.aiCopilot': 'AI NutriPilot & Growth',
  'nav.clients': 'Clients',
  'nav.plans': 'Meal Plans',
  'nav.foods': 'Foods & Recipes',
  'nav.clinicalLab': 'Clinical & Biomarkers',
  'nav.measurements': 'Measurements',
  'nav.consultations': 'Consultations',
  'nav.reports': 'Reports',
  'nav.crm': 'CRM & Templates',
  'nav.messages': 'Messages',
  'nav.engage': 'Client Engagement',
  'nav.cohorts': 'Group Programs',
  'nav.site': 'Clinic Website',
  'nav.requests': 'Requests',
  'nav.tasks': 'Tasks',
  'nav.finance': 'Finance & Billing',
  'nav.billing': 'Subscription',
  'shell.dietitianPanel': 'Dietitian Workspace',
  'shell.skipToContent': 'Skip to content',
  'shell.moduleGroups': 'Module Groups',
  'shell.expandAll': 'Expand All',
  'shell.collapseAll': 'Collapse',
};

const DE: Record<string, string> = {
  ...EN,
  ...EN_NAV,
  'nav.overview': 'Übersicht',
  'nav.activity': 'Aktivitäten',
  'nav.settings': 'Einstellungen',
  'nav.group.general': 'Allgemein',
  'nav.group.clients': 'Klientenbetreuung',
  'nav.group.portal': 'Klientenportal',
  'nav.group.system': 'System',
  'nav.clients': 'Klienten',
  'nav.plans': 'Ernährungspläne',
  'nav.foods': 'Lebensmittel & Rezepte',
  'nav.clinicalLab': 'Labor & Biomarker',
  'nav.measurements': 'Messungen',
  'nav.consultations': 'Termine',
  'nav.reports': 'Berichte',
  'nav.messages': 'Nachrichten',
  'nav.engage': 'Klientenbindung',
  'nav.cohorts': 'Gruppenprogramme',
  'nav.site': 'Klinik-Website',
  'nav.requests': 'Anfragen',
  'nav.tasks': 'Aufgaben',
  'nav.finance': 'Finanzen',
  'nav.billing': 'Abonnement',
  'common.save': 'Speichern',
  'common.cancel': 'Abbrechen',
  'shell.dietitianPanel': 'Ernährungsberatung',
  'shell.skipToContent': 'Zum Inhalt springen',
};

const FR: Record<string, string> = {
  ...EN,
  ...EN_NAV,
  'nav.overview': 'Aperçu',
  'nav.activity': 'Activités',
  'nav.settings': 'Paramètres',
  'nav.group.general': 'Général',
  'nav.group.clients': 'Suivi des patients',
  'nav.group.portal': 'Portail patient',
  'nav.group.system': 'Système',
  'nav.clients': 'Patients',
  'nav.plans': 'Plans alimentaires',
  'nav.foods': 'Aliments & Recettes',
  'nav.clinicalLab': 'Analyses & Biomarqueurs',
  'nav.measurements': 'Mesures',
  'nav.consultations': 'Consultations',
  'nav.reports': 'Rapports',
  'nav.messages': 'Messages',
  'nav.engage': 'Engagement',
  'nav.cohorts': 'Programmes de groupe',
  'nav.site': 'Site de la clinique',
  'nav.requests': 'Demandes',
  'nav.tasks': 'Tâches',
  'nav.finance': 'Finances',
  'nav.billing': 'Abonnement',
  'common.save': 'Enregistrer',
  'common.cancel': 'Annuler',
  'shell.dietitianPanel': 'Espace diététicien',
  'shell.skipToContent': 'Aller au contenu',
};

const ES: Record<string, string> = {
  ...EN,
  ...EN_NAV,
  'nav.overview': 'Resumen',
  'nav.activity': 'Actividad',
  'nav.settings': 'Configuración',
  'nav.group.general': 'General',
  'nav.group.clients': 'Pacientes',
  'nav.group.portal': 'Portal del paciente',
  'nav.group.system': 'Sistema',
  'nav.clients': 'Pacientes',
  'nav.plans': 'Planes nutricionales',
  'nav.foods': 'Alimentos y recetas',
  'nav.clinicalLab': 'Laboratorio clínico',
  'nav.measurements': 'Mediciones',
  'nav.consultations': 'Consultas',
  'nav.reports': 'Informes',
  'nav.messages': 'Mensajes',
  'nav.engage': 'Fidelización',
  'nav.cohorts': 'Programas grupales',
  'nav.site': 'Sitio web clínico',
  'nav.requests': 'Solicitudes',
  'nav.tasks': 'Tareas',
  'nav.finance': 'Finanzas',
  'nav.billing': 'Suscripción',
  'common.save': 'Guardar',
  'common.cancel': 'Cancelar',
  'shell.dietitianPanel': 'Panel de nutrición',
  'shell.skipToContent': 'Ir al contenido',
};

const IT: Record<string, string> = {
  ...EN,
  ...EN_NAV,
  'nav.overview': 'Panoramica',
  'nav.activity': 'Attività',
  'nav.settings': 'Impostazioni',
  'nav.group.general': 'Generale',
  'nav.group.clients': 'Gestione pazienti',
  'nav.group.portal': 'Portale pazienti',
  'nav.group.system': 'Sistema',
  'nav.clients': 'Pazienti',
  'nav.plans': 'Piani alimentari',
  'nav.foods': 'Alimenti e ricette',
  'nav.clinicalLab': 'Analisi e biomarcatori',
  'nav.measurements': 'Misurazioni',
  'nav.consultations': 'Visite',
  'nav.reports': 'Report',
  'nav.messages': 'Messaggi',
  'nav.engage': 'Coinvolgimento',
  'nav.cohorts': 'Programmi di gruppo',
  'nav.site': 'Sito della clinica',
  'nav.requests': 'Richieste',
  'nav.tasks': 'Attività',
  'nav.finance': 'Finanza',
  'nav.billing': 'Abbonamento',
  'common.save': 'Salva',
  'common.cancel': 'Annulla',
  'shell.dietitianPanel': 'Area nutrizionista',
  'shell.skipToContent': 'Vai al contenuto',
};

const NL: Record<string, string> = {
  ...EN,
  ...EN_NAV,
  'nav.overview': 'Overzicht',
  'nav.activity': 'Activiteiten',
  'nav.settings': 'Instellingen',
  'nav.group.general': 'Algemeen',
  'nav.group.clients': 'Cliëntenzorg',
  'nav.group.portal': 'Cliëntenportaal',
  'nav.group.system': 'Systeem',
  'nav.clients': 'Cliënten',
  'nav.plans': 'Voedingsplannen',
  'nav.foods': 'Voeding & Recepten',
  'nav.clinicalLab': 'Klinisch & Biomarkers',
  'nav.measurements': 'Metingen',
  'nav.consultations': 'Consulten',
  'nav.reports': 'Rapporten',
  'nav.messages': 'Berichten',
  'nav.engage': 'Betrokkenheid',
  'nav.cohorts': 'Groepsprogramma’s',
  'nav.site': 'Kliniekwebsite',
  'nav.requests': 'Verzoeken',
  'nav.tasks': 'Taken',
  'nav.finance': 'Financiën',
  'nav.billing': 'Abonnement',
  'common.save': 'Opslaan',
  'common.cancel': 'Annuleren',
  'shell.dietitianPanel': 'Diëtistpaneel',
  'shell.skipToContent': 'Naar inhoud',
};

const AR: Record<string, string> = {
  ...EN,
  ...EN_NAV,
  'nav.overview': 'نظرة عامة',
  'nav.activity': 'الأنشطة',
  'nav.settings': 'الإعدادات',
  'nav.group.general': 'عام',
  'nav.group.clients': 'متابعة المراجعين',
  'nav.group.portal': 'بوابة المراجع',
  'nav.group.system': 'النظام',
  'nav.aiCopilot': 'مساعد التغذية الذكي',
  'nav.clients': 'المراجعون',
  'nav.plans': 'الخطط الغذائية',
  'nav.foods': 'الأطعمة والوصفات',
  'nav.clinicalLab': 'التحاليل والمؤشرات',
  'nav.measurements': 'القياسات',
  'nav.consultations': 'المواعيد',
  'nav.reports': 'التقارير',
  'nav.crm': 'إدارة العلاقات والقوالب',
  'nav.messages': 'الرسائل',
  'nav.engage': 'تفاعل المراجعين',
  'nav.cohorts': 'برامج المجموعات',
  'nav.site': 'موقع العيادة',
  'nav.requests': 'الطلبات',
  'nav.tasks': 'المهام',
  'nav.finance': 'المالية والفواتير',
  'nav.billing': 'الاشتراك',
  'common.save': 'حفظ',
  'common.cancel': 'إلغاء',
  'shell.dietitianPanel': 'لوحة أخصائي التغذية',
  'shell.skipToContent': 'انتقل إلى المحتوى',
  'shell.moduleGroups': 'مجموعات الوحدات',
  'shell.expandAll': 'توسيع الكل',
  'shell.collapseAll': 'طي الكل',
};

const DICTS: Record<SupportedLang, Record<string, string>> = {
  tr: { ...TR, ...TR_NAV },
  en: { ...EN, ...EN_NAV },
  de: DE,
  fr: FR,
  es: ES,
  it: IT,
  nl: NL,
  ar: AR,
};

@Injectable({ providedIn: 'root' })
export class I18nStore {
  readonly currentLang = signal<SupportedLang>(this.initial());
  readonly options = LANGUAGES;
  readonly active = computed(
    () => LANGUAGES.find((x) => x.code === this.currentLang()) ?? LANGUAGES[0],
  );

  constructor() {
    this.applyDocumentAttrs(this.currentLang(), this.active().dir);
  }

  setLanguage(lang: SupportedLang): void {
    this.currentLang.set(lang);
    try {
      localStorage.setItem('odivon:preferred_lang', lang);
    } catch {}
    this.applyDocumentAttrs(lang, this.active().dir);
  }

  t(key: string): string {
    return DICTS[this.currentLang()]?.[key] ?? TR[key] ?? key;
  }

  private applyDocumentAttrs(lang: SupportedLang, dir: 'ltr' | 'rtl'): void {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.documentElement.classList.toggle('rtl', dir === 'rtl');
  }

  private initial(): SupportedLang {
    try {
      const value = localStorage.getItem('odivon:preferred_lang') as SupportedLang | null;
      return LANGUAGES.some((x) => x.code === value) ? value! : 'tr';
    } catch {
      return 'tr';
    }
  }
}

@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nStore);
  transform(key: string): string {
    this.i18n.currentLang();
    return this.i18n.t(key);
  }
}
