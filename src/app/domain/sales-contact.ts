/** Sales contact shown on the public site. Empty values hide the matching button. */
export const SALES_CONTACT = {
  /** WhatsApp number in international form without "+", e.g. 905321234567. */
  whatsapp: '',
  email: 'infodiet@odivon.com',
} as const;

/**
 * Launch offer on the landing page. `null` hides it. Example:
 * { title: 'Kurucu üye fırsatı', body: 'İlk 20 klinik: kurulum ve veri aktarımı ücretsiz, fiyatınız 12 ay sabit.' }
 */
export const LAUNCH_OFFER: { readonly title: string; readonly body: string } | null = null;

export function whatsappLink(text: string): string | null {
  return SALES_CONTACT.whatsapp
    ? `https://wa.me/${SALES_CONTACT.whatsapp}?text=${encodeURIComponent(text)}`
    : null;
}
