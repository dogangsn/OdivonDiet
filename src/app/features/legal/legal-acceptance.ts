import { LEGAL_VERSION } from '../../domain/legal-entity';

/** Which legal texts a person accepted, kept with the date and text version as evidence. */
export interface LegalAcceptance {
  readonly version: string;
  readonly at: string;
  readonly docs: readonly string[];
}

const key = (email: string, what: string) => `odivon:legal:${what}:${email.trim().toLowerCase()}`;

export function recordLegalAcceptance(
  email: string,
  what: 'register' | 'purchase' = 'register',
  docs: readonly string[] = what === 'register'
    ? ['kullanim-sartlari', 'veri-isleme', 'kvkk-aydinlatma']
    : ['mesafeli-satis'],
): LegalAcceptance {
  const record: LegalAcceptance = { version: LEGAL_VERSION, at: new Date().toISOString(), docs };
  try {
    localStorage.setItem(key(email, what), JSON.stringify(record));
  } catch {}
  return record;
}
