import type { Tone } from './diet.models';

export type SleepQuality = 'poor' | 'fair' | 'good';
export type FrequencyLevel = 'never' | 'sometimes' | 'often';
export type EmotionalEatingLevel = 'low' | 'moderate' | 'high';
export type AlcoholLevel = 'none' | 'occasional' | 'moderate' | 'frequent';
export type SmokingStatus = 'never' | 'former' | 'current';
export type BowelPattern = 'regular' | 'constipation' | 'bloating' | 'irregular';
export type DietaryPreference =
  | 'omnivore'
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'gluten_free'
  | 'lactose_free';
export type CookingTimeLevel = 'minimal' | 'moderate' | 'loves_cooking';

export interface ClientIntakeForm {
  readonly clientId: string;
  readonly updatedAt: string;
  readonly completedBy: 'member' | 'dietitian';
  /** Uyku & sirkadiyen ritim */
  readonly sleepHours: number;
  readonly sleepQuality: SleepQuality;
  readonly wakeTime: string;
  readonly sleepTime: string;
  /** Hidrasyon & içecekler */
  readonly dailyWaterLiters: number;
  readonly caffeineCupsPerDay: number;
  readonly sugaryDrinksPerWeek: number;
  readonly alcoholPerWeek: AlcoholLevel;
  /** Beslenme & yaşam tarzı */
  readonly mealsPerDay: number;
  readonly skipsBreakfast: boolean;
  readonly lateNightEating: FrequencyLevel;
  readonly emotionalEating: EmotionalEatingLevel;
  readonly eatingOutPerWeek: number;
  readonly smokingStatus: SmokingStatus;
  /** Sindirim, stres & hareket */
  readonly bowelPattern: BowelPattern;
  readonly exerciseDaysPerWeek: number;
  readonly stressLevel: 1 | 2 | 3 | 4 | 5;
  /** Tercihler & klinik öykü */
  readonly dietaryPreference: DietaryPreference;
  readonly cookingTime: CookingTimeLevel;
  readonly dislikedFoods: readonly string[];
  readonly favoriteFoods: readonly string[];
  readonly mainGoalNote: string;
  readonly medicalHistoryNote: string;
}

export interface IntakeInsight {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: Tone;
  readonly icon: string;
}

export interface IntakeAnalysis {
  readonly completenessPct: number;
  readonly lifestyleScore: number;
  readonly lifestyleTone: Tone;
  readonly insights: readonly IntakeInsight[];
}

export const SLEEP_QUALITY_LABELS: Record<SleepQuality, string> = {
  poor: 'Kötü / Kesintili',
  fair: 'Orta',
  good: 'Dinlendirici',
};

export const FREQUENCY_LABELS: Record<FrequencyLevel, string> = {
  never: 'Hiç',
  sometimes: 'Bazen (Haftada 1–2)',
  often: 'Sık (Haftada 3+)',
};

export const EMOTIONAL_EATING_LABELS: Record<EmotionalEatingLevel, string> = {
  low: 'Düşük',
  moderate: 'Orta',
  high: 'Yüksek',
};

export const ALCOHOL_LABELS: Record<AlcoholLevel, string> = {
  none: 'Kullanmıyor',
  occasional: 'Ayda 1–2',
  moderate: 'Haftada 1–2',
  frequent: 'Haftada 3+',
};

export const SMOKING_LABELS: Record<SmokingStatus, string> = {
  never: 'Hiç kullanmadı',
  former: 'Bıraktı',
  current: 'Aktif kullanıyor',
};

export const BOWEL_LABELS: Record<BowelPattern, string> = {
  regular: 'Düzenli (Günde 1–2)',
  constipation: 'Kabızlık eğilimi',
  bloating: 'Şişkinlik / Gaz',
  irregular: 'Düzensiz / Hassas bağırsak',
};

export const DIETARY_PREF_LABELS: Record<DietaryPreference, string> = {
  omnivore: 'Karma beslenme',
  vegetarian: 'Vejetaryen',
  vegan: 'Vegan',
  pescatarian: 'Pesketaryen',
  gluten_free: 'Glutensiz tercih',
  lactose_free: 'Laktozsuz tercih',
};

export const COOKING_TIME_LABELS: Record<CookingTimeLevel, string> = {
  minimal: 'Çok az (Pratik/hızlı tarifler)',
  moderate: 'Orta (Günde 20–30 dk)',
  loves_cooking: 'Yemek yapmayı sever',
};

export const COMMON_DISLIKED_FOODS: readonly string[] = [
  'Brokoli',
  'Ispanak',
  'Balık',
  'Kırmızı Et',
  'Sakatat',
  'Yulaf',
  'Avokado',
  'Kefir',
  'Süt',
  'Yumurta',
  'Baklagil',
  'Mantar',
];

export function createEmptyIntake(
  clientId: string,
  completedBy: 'member' | 'dietitian' = 'member',
): ClientIntakeForm {
  return {
    clientId,
    updatedAt: new Date().toISOString(),
    completedBy,
    sleepHours: 7,
    sleepQuality: 'fair',
    wakeTime: '07:30',
    sleepTime: '23:30',
    dailyWaterLiters: 1.5,
    caffeineCupsPerDay: 2,
    sugaryDrinksPerWeek: 1,
    alcoholPerWeek: 'none',
    mealsPerDay: 3,
    skipsBreakfast: false,
    lateNightEating: 'sometimes',
    emotionalEating: 'low',
    eatingOutPerWeek: 2,
    smokingStatus: 'never',
    bowelPattern: 'regular',
    exerciseDaysPerWeek: 2,
    stressLevel: 3,
    dietaryPreference: 'omnivore',
    cookingTime: 'moderate',
    dislikedFoods: [],
    favoriteFoods: [],
    mainGoalNote: '',
    medicalHistoryNote: '',
  };
}

/**
 * Evaluates a structured digital anamnesis form and produces a lifestyle readiness score (0–100),
 * completeness percentage, and prioritized clinical nutrition flags for the dietitian.
 */
export function analyzeIntake(form: ClientIntakeForm): IntakeAnalysis {
  const filledChecks = [
    form.sleepHours > 0,
    Boolean(form.wakeTime),
    Boolean(form.sleepTime),
    form.dailyWaterLiters > 0,
    form.mealsPerDay > 0,
    Boolean(form.bowelPattern),
    Boolean(form.dietaryPreference),
    form.mainGoalNote.trim().length > 0,
    form.dislikedFoods.length > 0 || form.favoriteFoods.length > 0,
    form.medicalHistoryNote.trim().length > 0,
  ];
  const completenessPct = Math.round(
    (filledChecks.filter(Boolean).length / filledChecks.length) * 100,
  );

  let score = 100;
  const insights: IntakeInsight[] = [];

  if (form.sleepHours < 6.5 || form.sleepQuality === 'poor') {
    score -= 14;
    insights.push({
      id: 'sleep',
      title: 'Yetersiz uyku / sirkadiyen stres',
      detail: `${form.sleepHours} saat (${SLEEP_QUALITY_LABELS[form.sleepQuality]}). Ghrelin/kortizol artışı iştah kontrolünü zorlaştırabilir; akşam magnezyum ve uyku hijyeni önerilebilir.`,
      tone: 'warning',
      icon: 'bedtime',
    });
  }

  if (form.dailyWaterLiters < 1.5) {
    score -= 12;
    insights.push({
      id: 'water',
      title: 'Düşük günlük su tüketimi',
      detail: `Günde ${form.dailyWaterLiters} L su bildirildi. Ödem ve yalancı açlık riski için en az 2–2.5 L kademeli artış hedeflenmeli.`,
      tone: 'warning',
      icon: 'water_drop',
    });
  }

  if (form.lateNightEating === 'often') {
    score -= 14;
    insights.push({
      id: 'late-night',
      title: 'Sık gece yeme alışkanlığı',
      detail:
        'Akşam protein/lif dengesini güçlendirmek ve mutfak kapanış saati belirlemek insülin duyarlılığını destekler.',
      tone: 'danger',
      icon: 'nights_stay',
    });
  } else if (form.lateNightEating === 'sometimes') {
    score -= 5;
  }

  if (form.emotionalEating === 'high') {
    score -= 14;
    insights.push({
      id: 'emotional',
      title: 'Yüksek duygusal yeme eğilimi',
      detail:
        'Aşırı kısıtlayıcı planlardan kaçınılmalı; esnek değişim listeleri ve farkındalık (mindful eating) görevleri eklenmeli.',
      tone: 'danger',
      icon: 'psychology',
    });
  } else if (form.emotionalEating === 'moderate') {
    score -= 6;
  }

  if (form.bowelPattern !== 'regular') {
    score -= 10;
    insights.push({
      id: 'bowel',
      title: `Sindirim desteği: ${BOWEL_LABELS[form.bowelPattern]}`,
      detail:
        form.bowelPattern === 'constipation'
          ? 'Çözünür/çözünmez lif (≥28 g/gün), su ve fermente gıdalar önceliklendirilmeli.'
          : 'FODMAP tetikleyicileri, yemek hızı ve probiyotik/prebiyotik toleransı izlenmeli.',
      tone: 'info',
      icon: 'gastroenterology',
    });
  }

  if (form.stressLevel >= 4) {
    score -= 10;
    insights.push({
      id: 'stress',
      title: `Yüksek stres düzeyi (${form.stressLevel}/5)`,
      detail: 'Kortizol kaynaklı bel çevresi yağlanması ve tatlı isteği için ara öğün dengesi kritik.',
      tone: 'warning',
      icon: 'self_improvement',
    });
  }

  if (form.caffeineCupsPerDay >= 5 || form.sugaryDrinksPerWeek >= 4) {
    score -= 8;
    insights.push({
      id: 'drinks',
      title: 'Yüksek kafein / şekerli içecek yükü',
      detail: `Günde ${form.caffeineCupsPerDay} fincan kafein, haftada ${form.sugaryDrinksPerWeek} şekerli içecek. Sıvı kalori ve demir emilimi açısından düzenlenmeli.`,
      tone: 'info',
      icon: 'local_cafe',
    });
  }

  if (form.exerciseDaysPerWeek === 0) {
    score -= 8;
    insights.push({
      id: 'activity',
      title: 'Sedanter yaşam tarzı',
      detail: 'Haftada 2–3 gün 30 dk yürüyüş veya direnç egzersizi ile kas kütlesi korunmalı.',
      tone: 'info',
      icon: 'directions_walk',
    });
  }

  if (form.eatingOutPerWeek >= 5) {
    score -= 6;
  }

  if (form.smokingStatus === 'current') {
    score -= 5;
  }

  if (form.alcoholPerWeek === 'frequent') {
    score -= 8;
  }

  const lifestyleScore = Math.max(15, Math.min(100, score));
  const lifestyleTone: Tone =
    lifestyleScore >= 75 ? 'positive' : lifestyleScore >= 50 ? 'warning' : 'danger';

  return {
    completenessPct,
    lifestyleScore,
    lifestyleTone,
    insights,
  };
}

/** Concise one-paragraph summary suitable for pasting into clinical notes or SOAP records. */
export function formatIntakeClinicalSummary(form: ClientIntakeForm): string {
  const analysis = analyzeIntake(form);
  const parts = [
    `[Dijital Ön Anamnez · Yaşam Skoru ${analysis.lifestyleScore}/100]`,
    `Uyku: ${form.sleepHours} sa (${SLEEP_QUALITY_LABELS[form.sleepQuality]}, ${form.wakeTime}–${form.sleepTime})`,
    `Su: ${form.dailyWaterLiters} L/gün`,
    `Öğün: ${form.mealsPerDay}/gün${form.skipsBreakfast ? ' (kahvaltı atlıyor)' : ''}`,
    `Gece yeme: ${FREQUENCY_LABELS[form.lateNightEating]}`,
    `Duygusal yeme: ${EMOTIONAL_EATING_LABELS[form.emotionalEating]}`,
    `Sindirim: ${BOWEL_LABELS[form.bowelPattern]}`,
    `Stres: ${form.stressLevel}/5`,
    `Egzersiz: ${form.exerciseDaysPerWeek} gün/hf`,
    `Beslenme: ${DIETARY_PREF_LABELS[form.dietaryPreference]}`,
  ];
  if (form.dislikedFoods.length) {
    parts.push(`Tüketmediği: ${form.dislikedFoods.join(', ')}`);
  }
  if (form.mainGoalNote.trim()) {
    parts.push(`Hedef notu: ${form.mainGoalNote.trim()}`);
  }
  return parts.join(' · ');
}
