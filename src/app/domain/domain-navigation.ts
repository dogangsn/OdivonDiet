export interface NavigationItem {
  readonly path: string;
  readonly icon: string;
  readonly label: string;
}

export interface NavigationGroup {
  readonly label: string;
  readonly items: readonly NavigationItem[];
}

export const PRODUCT_NAVIGATION: readonly NavigationGroup[] = [
  {
    label: 'Genel',
    items: [
      { path: '/overview', icon: 'space_dashboard', label: 'Genel bakış' },
      { path: '/ai-copilot', icon: 'auto_awesome', label: 'AI NutriPilot & Büyüme' },
    ],
  },
  {
    label: 'Danışan takibi',
    items: [
      { path: '/clients', icon: 'group', label: 'Danışanlar' },
      { path: '/plans', icon: 'restaurant_menu', label: 'Beslenme planları' },
      { path: '/foods', icon: 'grocery', label: 'Besin & yemekler' },
      { path: '/clinical-lab', icon: 'biotech', label: 'Klinik & Biyobelirteç' },
      { path: '/measurements', icon: 'monitor_weight', label: 'Ölçümler' },
      { path: '/consultations', icon: 'event_note', label: 'Görüşmeler' },
      { path: '/reports', icon: 'insights', label: 'Raporlar' },
    ],
  },
  {
    label: 'Danışan portalı',
    items: [
      { path: '/crm', icon: 'qr_code_2', label: 'CRM & Şablonlar' },
      { path: '/messages', icon: 'forum', label: 'Mesajlar' },
      { path: '/engage', icon: 'favorite', label: 'Danışan etkileşimi' },
      { path: '/site', icon: 'language', label: 'Klinik web sitesi' },
      { path: '/requests', icon: 'inbox', label: 'Talepler' },
      { path: '/tasks', icon: 'task_alt', label: 'Görevler' },
    ],
  },
  {
    label: 'Sistem',
    items: [
      { path: '/finance', icon: 'payments', label: 'Finans & Tahsilat' },
      { path: '/activity', icon: 'history', label: 'Aktiviteler' },
      { path: '/billing', icon: 'workspace_premium', label: 'Abonelik' },
      { path: '/settings', icon: 'settings', label: 'Ayarlar' },
    ],
  },
];
