import { isClinicDomain, normalizeDomain } from './clinic-domain';

describe('clinic domain', () => {
  it('tells OdivonDiet hosts from clinic domains', () => {
    expect(isClinicDomain('diet.odivon.com')).toBe(false);
    expect(isClinicDomain('odivon-diet.dogangns-98.workers.dev')).toBe(false);
    expect(isClinicDomain('localhost')).toBe(false);
    expect(isClinicDomain('www.arslanbeslenme.com')).toBe(true);
    expect(isClinicDomain('odivon.com.tr')).toBe(true);
  });

  it('normalizes what the dietitian types', () => {
    expect(normalizeDomain(' https://WWW.Klinik.com/hakkimizda ')).toBe('www.klinik.com');
  });
});
