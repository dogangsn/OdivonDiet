/** Hosts that serve OdivonDiet itself; any other host is a clinic's own domain. */
const OWN_HOST = /(^|\.)(odivon\.com|workers\.dev|pages\.dev)$|^(localhost|127\.0\.0\.1|\[::1\])$/;

/** True when the app is opened on a clinic's own domain (e.g. www.klinikadi.com). */
export function isClinicDomain(
  host = typeof location === 'undefined' ? '' : location.hostname,
): boolean {
  const h = host.toLowerCase();
  return !!h && !OWN_HOST.test(h);
}

/** `https://WWW.Klinik.com/` → `www.klinik.com` (what the server stores). */
export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

export const DOMAIN_RE = /^(?=.{4,253}$)(?!-)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;
