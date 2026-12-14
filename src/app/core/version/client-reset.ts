import { isDevMode } from '@angular/core';
import { BUILD_INFO } from './build-info';

/** Tarayıcıda en son çalışan sürümün buildId'si burada tutulur. */
export const BUILD_STORAGE_KEY = 'odivon:build';
/** Sürüm geçişinden sonra login sayfasında gösterilecek bilgi notu. */
export const UPDATED_FLAG_KEY = 'odivon:updated-to';
/** Sürüm değişse bile korunacak kullanıcı tercihleri ve abonelik/çalışma alanı kayıtları. */
const PRESERVED_KEYS = [
  'odivon:theme',
  'odivon:preferred_lang',
  'odivon:staff',
  'odivon:screen-lock',
  'odivon:leads',
  'odivon:clients-view-mode',
  'odivon:finance',
  'odivon:cookie-consent',
  'odivon:pending-ref',
];
const PRESERVED_PREFIXES = ['odivon:sub:', 'odivon:ws:', 'odivon:legal:', 'odivon:staff:', 'odivon:screen-lock:'];

/** Bu domaine ait tüm çerezleri (path ve domain varyasyonlarıyla) siler. */
export function clearCookies(doc: Document = document): void {
  const host = doc.location?.hostname ?? '';
  const parts = host.split('.');
  const domains = [''];
  for (let i = 0; i < parts.length - 1; i++) domains.push(`; domain=.${parts.slice(i).join('.')}`);
  const segments = (doc.location?.pathname ?? '/').split('/').filter(Boolean);
  const paths = ['/', ...segments.map((_, i) => '/' + segments.slice(0, i + 1).join('/'))];
  for (const raw of doc.cookie ? doc.cookie.split(';') : []) {
    const name = raw.split('=')[0].trim();
    if (!name) continue;
    for (const domain of domains)
      for (const path of paths)
        doc.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=${path}${domain}`;
  }
}

/** Oturum, çerez ve önbellekleri temizler; tema/dil tercihlerini ve abonelik süresini korur. */
export function clearClientState(): void {
  try {
    const keep: Array<readonly [string, string]> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        PRESERVED_KEYS.includes(key) ||
        PRESERVED_PREFIXES.some((prefix) => key.startsWith(prefix))
      ) {
        const val = localStorage.getItem(key);
        if (val !== null) keep.push([key, val] as const);
      }
    }
    localStorage.clear();
    for (const [key, value] of keep) localStorage.setItem(key, value);
  } catch {}
  try {
    sessionStorage.clear();
  } catch {}
  try {
    clearCookies();
  } catch {}
  void clearCaches();
}

export async function clearCaches(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {}
}

/**
 * Uygulama açılmadan önce çağrılır. Tarayıcıdaki son sürüm ile bu paketin sürümü
 * farklıysa çerez/önbellek/oturum temizlenir ve kullanıcı login sayfasına yönlendirilir.
 * Dönüş değeri true ise yönlendirme başlatılmıştır; uygulama başlatılmamalıdır.
 */
const PUBLIC_PREFIXES = [
  '/login',
  '/portal/login',
  '/tanitim',
  '/k/',
  '/checkup',
  '/pay/',
  '/yasal',
  '/diyetisyen-programi',
  '/danisan-takip-programi',
  '/beslenme-plani-yazilimi',
  '/online-diyet-yazilimi',
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

export function resetClientIfNewBuild(): boolean {
  let previous: string | null = null;
  let hadSession = false;
  let wasMember = false;
  try {
    previous = localStorage.getItem(BUILD_STORAGE_KEY);
    const rawSession = localStorage.getItem('odivon:session');
    hadSession = rawSession !== null;
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as { role?: string } | null;
      wasMember = parsed?.role === 'member';
    }
  } catch {
    return false;
  }
  // Geliştirme sunucusunda her yeniden başlatmada oturumu düşürmemek için sadece kaydet.
  if (isDevMode()) {
    localStorage.setItem(BUILD_STORAGE_KEY, BUILD_INFO.buildId);
    return false;
  }
  // İlk ziyaret: kaydedilmiş sürüm ve oturum yoksa temizlenecek bir şey yok.
  const isNewBuild = previous !== BUILD_INFO.buildId && (previous !== null || hadSession);
  if (!isNewBuild) {
    if (previous === null) localStorage.setItem(BUILD_STORAGE_KEY, BUILD_INFO.buildId);
    return false;
  }
  clearClientState();
  localStorage.setItem(BUILD_STORAGE_KEY, BUILD_INFO.buildId);
  localStorage.setItem(UPDATED_FLAG_KEY, BUILD_INFO.version);
  if (!hadSession || isPublicPath(location.pathname)) {
    return false;
  }
  const target = wasMember ? '/portal/login' : '/login';
  if (location.pathname !== target) {
    location.replace(target);
    return true;
  }
  return false;
}
