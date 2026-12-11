/**
 * Who sells OdivonDiet. Every legal page reads these values.
 * Values in square brackets are not filled in yet; the legal pages highlight them.
 */
export const LEGAL_ENTITY = {
  brand: 'OdivonDiet',
  /** Ticaret unvanı veya şahıs şirketi sahibinin adı soyadı. */
  title: '[Şirket unvanı]',
  address: '[Açık adres]',
  taxOffice: '[Vergi dairesi]',
  taxNumber: '[Vergi / T.C. kimlik no]',
  mersis: '[MERSİS no]',
  email: 'infodiet@odivon.com',
  kep: '[KEP adresi]',
  phone: '[Telefon]',
  website: 'https://diet.odivon.com',
  /** Uyuşmazlıklarda yetkili mahkeme ve icra daireleri. */
  court: '[İl] Mahkemeleri ve İcra Daireleri',
} as const;

/** Bump when a legal text changes in substance; stored with each acceptance. */
export const LEGAL_VERSION = '2026-12-10';

export const isPlaceholder = (value: string): boolean => value.startsWith('[');
