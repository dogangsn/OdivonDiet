import { ConsultationChannel } from './diet.models';

/** Mirrors MainAPI `diet-engage.types.ts`. */
export type MealSlot = 'breakfast' | 'snack_am' | 'lunch' | 'snack_pm' | 'dinner' | 'night';
export type MealRating = 'great' | 'ok' | 'attention';

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Kahvaltı',
  snack_am: 'Kuşluk',
  lunch: 'Öğle',
  snack_pm: 'İkindi',
  dinner: 'Akşam',
  night: 'Gece',
};

export const MEAL_RATING_LABELS: Record<MealRating, string> = {
  great: 'Harika',
  ok: 'İdare eder',
  attention: 'Dikkat',
};

export const MEAL_RATING_TONES: Record<MealRating, string> = {
  great: 'odv-tone-positive',
  ok: 'odv-tone-warning',
  attention: 'odv-tone-danger',
};

export interface MealLog {
  readonly id: string;
  readonly clientId: string;
  readonly date: string;
  readonly slot: MealSlot;
  readonly time: string | null;
  readonly note: string;
  readonly photo: string | null;
  readonly rating: MealRating | null;
  readonly comment: string;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
}

export interface Survey {
  readonly id: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly consultationId: string | null;
  readonly score: number;
  readonly comment: string;
  readonly reviewOffered: boolean;
  readonly createdAt: string;
}

export interface SurveySummary {
  readonly count: number;
  readonly average: number | null;
  readonly nps: number | null;
  readonly reviewOffers: number;
}

export interface ConsentFormView {
  readonly title: string;
  readonly text: string;
  readonly version: string;
  readonly signed: { id: string; fullName: string; signedAt: string; formVersion: string } | null;
}

export interface ConsentForm {
  readonly id: string;
  readonly clientId: string;
  readonly fullName: string;
  readonly formTitle: string;
  readonly formText: string;
  readonly formVersion: string;
  readonly signature: string;
  readonly signedAt: string;
}

export interface LoyaltyRules {
  readonly enabled: boolean;
  readonly stampsForReward: number;
  readonly rewardText: string;
  readonly pointsPerConsultation: number;
  readonly pointsPerSurvey: number;
}

export interface LoyaltyCard {
  readonly clientId: string;
  readonly points: number;
  readonly stamps: number;
  readonly rewardsEarned: number;
  readonly history: readonly { at: string; points: number; stamps: number; reason: string }[];
}

export interface SiteService {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly durationMin: number;
  readonly priceTl: number | null;
  readonly sessions: number | null;
  readonly sellOnline: boolean;
}

export interface ClinicSite {
  readonly slug: string;
  readonly enabled: boolean;
  /** The clinic's own domain (e.g. www.klinikadi.com), '' if none. */
  readonly customDomain: string;
  readonly title: string;
  readonly tagline: string;
  readonly about: string;
  readonly dietitianName: string;
  readonly credentials: string;
  readonly phone: string;
  readonly whatsapp: string;
  readonly email: string;
  readonly address: string;
  readonly city: string;
  readonly mapsUrl: string;
  readonly instagram: string;
  readonly googleReviewUrl: string;
  readonly primaryColor: string;
  readonly bookingEnabled: boolean;
  readonly workDays: readonly number[];
  readonly workStart: string;
  readonly workEnd: string;
  readonly slotMinutes: number;
  readonly channels: readonly ConsultationChannel[];
  readonly services: readonly SiteService[];
  readonly salesEnabled: boolean;
  readonly iban: string;
  readonly bankName: string;
  readonly accountHolder: string;
  readonly consentTitle: string;
  readonly consentText: string;
  readonly consentVersion: string;
  readonly loyalty: LoyaltyRules;
}

export type PostType = 'blog' | 'recipe' | 'gallery';

export const POST_TYPE_LABELS: Record<PostType, string> = {
  blog: 'Blog yazısı',
  recipe: 'Tarif',
  gallery: 'Önce / Sonra',
};

export interface SitePost {
  readonly id: string;
  readonly type: PostType;
  readonly title: string;
  readonly summary: string;
  readonly body?: string;
  readonly image: string | null;
  readonly beforeImage: string | null;
  readonly afterImage: string | null;
  readonly kcal: number | null;
  readonly prepMinutes: number | null;
  readonly published?: boolean;
  readonly publishedAt: string | null;
}

export type BookingStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Onay bekliyor',
  confirmed: 'Onaylandı',
  rejected: 'Reddedildi',
  cancelled: 'İptal',
};

export interface Booking {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  readonly date: string;
  readonly time: string;
  readonly durationMin: number;
  readonly channel: ConsultationChannel;
  readonly serviceTitle: string;
  readonly note: string;
  readonly status: BookingStatus;
  readonly createdAt: string;
}

export type OrderStatus = 'awaiting_payment' | 'paid' | 'cancelled';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: 'Ödeme bekleniyor',
  paid: 'Ödendi',
  cancelled: 'İptal',
};

export interface Order {
  readonly id: string;
  readonly code: string;
  readonly kind: 'package' | 'voucher';
  readonly title: string;
  readonly amountTl: number;
  readonly buyerName: string;
  readonly phone: string;
  readonly email: string;
  readonly recipientName: string;
  readonly message: string;
  readonly status: OrderStatus;
  readonly voucherCode: string | null;
  readonly createdAt: string;
}

export interface Voucher {
  readonly id: string;
  readonly code: string;
  readonly amountTl: number;
  readonly title: string;
  readonly recipientName: string;
  readonly status: 'active' | 'redeemed' | 'cancelled';
  readonly redeemedAt: string | null;
  readonly createdAt: string;
}

/** Panel-only (kept in the workspace like the rest of the panel data). */
export interface WaitlistEntry {
  readonly id: string;
  readonly clientId: string | null;
  readonly name: string;
  readonly phone: string;
  readonly preferredDays: readonly number[];
  readonly preferredTimes: string;
  readonly channel: ConsultationChannel;
  readonly note: string;
  readonly status: 'waiting' | 'booked' | 'cancelled';
  readonly createdAt: string;
}

export interface Branch {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly phone: string;
  readonly active: boolean;
}

export const WEEKDAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'] as const;

export const DEFAULT_CONSENT_TEXT =
  'Beslenme danışmanlığı hizmeti kapsamında; kişisel ve sağlık verilerimin (ölçüm, tahlil, beslenme alışkanlıkları, fotoğraflar) 6698 sayılı KVKK uyarınca yalnızca danışmanlık amacıyla işlenmesine, önerilen beslenme programının tıbbi tedavinin yerini tutmadığını, kronik hastalık ve ilaç kullanımımı diyetisyenime bildirmekle yükümlü olduğumu, program sırasında yaşadığım olağan dışı belirtileri diyetisyenime ve hekimime bildireceğimi okudum, anladım ve kabul ediyorum.';

export function defaultSite(): ClinicSite {
  return {
    slug: '',
    enabled: false,
    customDomain: '',
    title: '',
    tagline: 'Bilimsel, sürdürülebilir ve size özel beslenme danışmanlığı',
    about: '',
    dietitianName: '',
    credentials: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    city: '',
    mapsUrl: '',
    instagram: '',
    googleReviewUrl: '',
    primaryColor: '#7c3aed',
    bookingEnabled: true,
    workDays: [1, 2, 3, 4, 5],
    workStart: '09:00',
    workEnd: '18:00',
    slotMinutes: 45,
    channels: ['clinic', 'video'],
    services: [
      {
        id: 'ilk-gorusme',
        title: 'İlk görüşme ve vücut analizi',
        description: 'Anamnez, vücut analizi ve kişisel beslenme planı.',
        durationMin: 60,
        priceTl: null,
        sessions: 1,
        sellOnline: false,
      },
      {
        id: 'kontrol',
        title: 'Kontrol görüşmesi',
        description: 'Ölçüm, plan güncellemesi ve motivasyon.',
        durationMin: 30,
        priceTl: null,
        sessions: 1,
        sellOnline: false,
      },
    ],
    salesEnabled: false,
    iban: '',
    bankName: '',
    accountHolder: '',
    consentTitle: 'Beslenme Danışmanlığı Bilgilendirilmiş Onam Formu',
    consentText: DEFAULT_CONSENT_TEXT,
    consentVersion: '1',
    loyalty: { enabled: true, stampsForReward: 10, rewardText: '1 ücretsiz kontrol seansı', pointsPerConsultation: 10, pointsPerSurvey: 5 },
  };
}

/** Resizes an image file to a JPEG data URL (keeps Firestore documents small). */
export async function imageFileToDataUrl(file: File, maxSide = 1024, quality = 0.72): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Görsel okunamadı.'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Görsel işlenemedi.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let q = quality;
    let data = canvas.toDataURL('image/jpeg', q);
    while (data.length > 480_000 && q > 0.35) {
      q -= 0.1;
      data = canvas.toDataURL('image/jpeg', q);
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
