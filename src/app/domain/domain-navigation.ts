export interface NavigationItem {
  readonly path: string;
  readonly icon: string;
  readonly label: string;
  readonly labelKey?: string;
}

export interface NavigationGroup {
  readonly label: string;
  readonly labelKey?: string;
  readonly items: readonly NavigationItem[];
}

export const PRODUCT_NAVIGATION: readonly NavigationGroup[] = [
  {
    label: 'Genel',
    labelKey: 'nav.group.general',
    items: [
      { path: '/overview', icon: 'space_dashboard', label: 'Genel bakış', labelKey: 'nav.overview' },
      { path: '/ai-copilot', icon: 'auto_awesome', label: 'AI NutriPilot & Büyüme', labelKey: 'nav.aiCopilot' },
    ],
  },
  {
    label: 'Danışan takibi',
    labelKey: 'nav.group.clients',
    items: [
      { path: '/clients', icon: 'group', label: 'Danışanlar', labelKey: 'nav.clients' },
      { path: '/plans', icon: 'restaurant_menu', label: 'Beslenme planları', labelKey: 'nav.plans' },
      { path: '/foods', icon: 'grocery', label: 'Besin & yemekler', labelKey: 'nav.foods' },
      { path: '/clinical-lab', icon: 'biotech', label: 'Klinik & Biyobelirteç', labelKey: 'nav.clinicalLab' },
      { path: '/measurements', icon: 'monitor_weight', label: 'Ölçümler', labelKey: 'nav.measurements' },
      { path: '/consultations', icon: 'event_note', label: 'Görüşmeler', labelKey: 'nav.consultations' },
      { path: '/reports', icon: 'insights', label: 'Raporlar', labelKey: 'nav.reports' },
    ],
  },
  {
    label: 'Danışan portalı',
    labelKey: 'nav.group.portal',
    items: [
      { path: '/crm', icon: 'qr_code_2', label: 'CRM & Şablonlar', labelKey: 'nav.crm' },
      { path: '/messages', icon: 'forum', label: 'Mesajlar', labelKey: 'nav.messages' },
      { path: '/engage', icon: 'favorite', label: 'Danışan etkileşimi', labelKey: 'nav.engage' },
      { path: '/cohorts', icon: 'groups', label: 'Grup programları', labelKey: 'nav.cohorts' },
      { path: '/site', icon: 'language', label: 'Klinik web sitesi', labelKey: 'nav.site' },
      { path: '/requests', icon: 'inbox', label: 'Talepler', labelKey: 'nav.requests' },
      { path: '/tasks', icon: 'task_alt', label: 'Görevler', labelKey: 'nav.tasks' },
    ],
  },
  {
    label: 'Sistem',
    labelKey: 'nav.group.system',
    items: [
      { path: '/finance', icon: 'payments', label: 'Finans & Tahsilat', labelKey: 'nav.finance' },
      { path: '/activity', icon: 'history', label: 'Aktiviteler', labelKey: 'nav.activity' },
      { path: '/billing', icon: 'workspace_premium', label: 'Abonelik', labelKey: 'nav.billing' },
      { path: '/settings', icon: 'settings', label: 'Ayarlar', labelKey: 'nav.settings' },
    ],
  },
];
