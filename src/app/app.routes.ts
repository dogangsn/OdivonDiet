import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { landingGuard, roleGuard } from './core/auth/auth.guard';
import { subscriptionGuard } from './core/billing/subscription.guard';
import { isClinicDomain } from './core/site/clinic-domain';

export const routes: Routes = [
  {
    // MainAPI's PayTR return page (also loaded inside the PayTR iFrame): continue on /billing.
    path: 'subscription-result',
    redirectTo: ({ queryParams }) => {
      if (typeof window !== 'undefined' && window.top && window.top !== window.self) {
        window.top.location.href = window.location.href;
      }
      const router = inject(Router);
      return router.createUrlTree(['/billing'], { queryParams });
    },
  },
  {
    // A clinic's own domain (www.klinikadi.com) opens straight on that clinic's website.
    path: '',
    pathMatch: 'full',
    canMatch: [() => isClinicDomain()],
    title: 'Diyetisyen · Online randevu',
    loadComponent: () => import('./features/site/clinic-domain-page').then((m) => m.ClinicDomainPage),
  },
  {
    path: '',
    pathMatch: 'full',
    canActivate: [landingGuard],
    title: 'OdivonDiet · Diyetisyen Yazılımı, Danışan Takibi & Beslenme Planı',
    loadComponent: () => import('./features/landing/landing-page').then((m) => m.LandingPage),
  },
  {
    path: 'tanitim',
    title: 'Ürün Tanıtımı & Özellikler · OdivonDiet',
    loadComponent: () => import('./features/landing/landing-page').then((m) => m.LandingPage),
  },
  {
    path: 'diyetisyen-programi',
    title: 'Diyetisyen Programı & Klinik Yönetim Yazılımı · OdivonDiet',
    loadComponent: () => import('./features/seo/seo-landing-page').then((m) => m.SeoLandingPage),
    data: { seoSlug: 'diyetisyen-programi' },
  },
  {
    path: 'danisan-takip-programi',
    title: 'Danışan Takip Programı, Dijital Anamnez & InBody Analizi · OdivonDiet',
    loadComponent: () => import('./features/seo/seo-landing-page').then((m) => m.SeoLandingPage),
    data: { seoSlug: 'danisan-takip-programi' },
  },
  {
    path: 'beslenme-plani-yazilimi',
    title: 'Beslenme Planı & 24 Saatlik Tüketim Analizi Yazılımı · OdivonDiet',
    loadComponent: () => import('./features/seo/seo-landing-page').then((m) => m.SeoLandingPage),
    data: { seoSlug: 'beslenme-plani-yazilimi' },
  },
  {
    path: 'online-diyet-yazilimi',
    title: 'Online Diyet, Grup Programları & Mobil Danışan Portalı · OdivonDiet',
    loadComponent: () => import('./features/seo/seo-landing-page').then((m) => m.SeoLandingPage),
    data: { seoSlug: 'online-diyet-yazilimi' },
  },
  {
    path: 'checkup',
    title: 'Ücretsiz Metabolik Yaş & İnsülin Direnci Risk Testi · OdivonDiet',
    loadComponent: () =>
      import('./features/checkup/public-checkup-page').then((m) => m.PublicCheckupPage),
  },
  {
    path: 'checkup/:clinic',
    title: 'Ücretsiz Metabolik Yaş & İnsülin Direnci Risk Testi · OdivonDiet',
    loadComponent: () =>
      import('./features/checkup/public-checkup-page').then((m) => m.PublicCheckupPage),
  },
  {
    path: 'pay/:token',
    title: 'Online Güvenli Ödeme · OdivonDiet',
    loadComponent: () =>
      import('./features/finance/payment-checkout-page').then((m) => m.PaymentCheckoutPage),
  },
  {
    path: 'k/:slug',
    title: 'Online randevu · Diyetisyen',
    loadComponent: () => import('./features/site/public-site-page').then((m) => m.PublicSitePage),
  },
  {
    path: 'yasal',
    title: 'Yasal metinler · OdivonDiet',
    loadComponent: () => import('./features/legal/legal-page').then((m) => m.LegalPage),
  },
  {
    path: 'yasal/:doc',
    title: 'Yasal metinler · OdivonDiet',
    loadComponent: () => import('./features/legal/legal-page').then((m) => m.LegalPage),
  },
  {
    path: 'login',
    title: 'Diyetisyen girişi · OdivonDiet',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
    data: { mode: 'login' },
  },
  {
    path: 'register',
    title: 'Ücretsiz deneyin · Diyetisyen hesabı oluştur · OdivonDiet',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
    data: { mode: 'register' },
  },
  {
    path: 'verify-email',
    title: 'E-posta doğrulama · OdivonDiet',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
    data: { mode: 'verify' },
  },
  {
    path: 'portal/login',
    title: 'Danışan girişi · OdivonDiet',
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
    data: { mode: 'member' },
  },
  {
    path: 'portal',
    canActivate: [roleGuard('member')],
    loadChildren: () => import('./features/portal/portal.routes').then((m) => m.PORTAL_ROUTES),
  },
  {
    path: '',
    canActivate: [roleGuard('dietitian')],
    canActivateChild: [subscriptionGuard],
    loadComponent: () => import('./layout/app-shell').then((m) => m.AppShell),
    children: [
      {
        path: 'overview',
        title: 'Genel bakış · OdivonDiet',
        loadComponent: () =>
          import('./features/overview/overview-page').then((m) => m.OverviewPage),
      },
      {
        path: 'ai-copilot',
        title: 'AI NutriPilot & Dijital Klinik Büyüme · OdivonDiet',
        loadComponent: () =>
          import('./features/ai-copilot/ai-copilot-page').then((m) => m.AiCopilotPage),
      },
      {
        path: 'clients',
        title: 'Danışanlar · OdivonDiet',
        loadComponent: () => import('./features/clients/clients-page').then((m) => m.ClientsPage),
      },
      {
        path: 'plans',
        title: 'Beslenme planları · OdivonDiet',
        loadComponent: () => import('./features/plans/plans-page').then((m) => m.PlansPage),
      },
      {
        path: 'foods',
        title: 'Besin & yemek kütüphanesi · OdivonDiet',
        loadComponent: () => import('./features/foods/foods-page').then((m) => m.FoodsPage),
      },
      {
        path: 'clinical-lab',
        title: 'Klinik analiz & biyobelirteç stüdyosu · OdivonDiet',
        loadComponent: () =>
          import('./features/clinical-lab/clinical-lab-page').then((m) => m.ClinicalLabPage),
      },
      {
        path: 'measurements',
        title: 'Ölçümler · OdivonDiet',
        loadComponent: () =>
          import('./features/measurements/measurements-page').then((m) => m.MeasurementsPage),
      },
      {
        path: 'consultations',
        title: 'Görüşmeler · OdivonDiet',
        loadComponent: () =>
          import('./features/consultations/consultations-page').then((m) => m.ConsultationsPage),
      },
      {
        path: 'reports',
        title: 'Raporlar · OdivonDiet',
        loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'finance',
        title: 'Diyetisyen Finans & Online Ödeme Linkleri · OdivonDiet',
        loadComponent: () => import('./features/finance/finance-page').then((m) => m.FinancePage),
      },
      {
        path: 'messages',
        title: 'Mesajlar · OdivonDiet',
        loadComponent: () =>
          import('./features/messages/messages-page').then((m) => m.MessagesPage),
      },
      {
        path: 'crm',
        title: 'CRM, Şablonlar & Mobil Portal Giriş Yönetimi · OdivonDiet',
        loadComponent: () => import('./features/crm/crm-page').then((m) => m.CrmPage),
      },
      {
        path: 'engage',
        title: 'Danışan etkileşimi · OdivonDiet',
        loadComponent: () => import('./features/engage/engage-page').then((m) => m.EngagePage),
      },
      {
        path: 'cohorts',
        title: 'Grup Programları & Kohortlar · OdivonDiet',
        loadComponent: () => import('./features/cohorts/cohorts-page').then((m) => m.CohortsPage),
      },
      {
        path: 'site',
        title: 'Klinik web sitesi · OdivonDiet',
        loadComponent: () => import('./features/site/site-page').then((m) => m.SitePage),
      },
      {
        path: 'requests',
        title: 'Talepler · OdivonDiet',
        loadComponent: () =>
          import('./features/requests/requests-page').then((m) => m.RequestsPage),
      },
      {
        path: 'tasks',
        title: 'Görevler · OdivonDiet',
        loadComponent: () => import('./features/tasks/tasks-page').then((m) => m.TasksPage),
      },
      {
        path: 'activity',
        title: 'Aktiviteler · OdivonDiet',
        loadComponent: () =>
          import('./features/activity/activity-page').then((m) => m.ActivityPage),
      },
      {
        path: 'settings',
        title: 'Ayarlar · OdivonDiet',
        loadComponent: () =>
          import('./features/settings/settings-page').then((m) => m.SettingsPage),
      },
      {
        path: 'billing',
        title: 'Abonelik · OdivonDiet',
        loadComponent: () => import('./features/billing/billing-page').then((m) => m.BillingPage),
      },
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
    ],
  },
  { path: '**', redirectTo: '' },
];
