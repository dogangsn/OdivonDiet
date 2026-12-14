import { ExchangeGroup, Meal, Sex, Tone } from './diet.models';

export interface MicronutrientRow {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly amount: number;
  readonly rda: number;
  readonly pct: number;
  readonly tone: Tone;
}

export interface MicronutrientReport {
  readonly rows: readonly MicronutrientRow[];
  readonly avgCoveragePct: number;
  readonly deficits: readonly MicronutrientRow[];
}

interface MicroProfile {
  readonly ironMg: number;
  readonly calciumMg: number;
  readonly magnesiumMg: number;
  readonly b12Mcg: number;
  readonly vitDIu: number;
  readonly folateMcg: number;
  readonly vitCMg: number;
  readonly potassiumMg: number;
}

/** Per-exchange-portion clinical micronutrient density averages (Turkish/USDA composite). */
const EXCHANGE_MICRO_DENSITY: Record<ExchangeGroup, MicroProfile> = {
  sut: {
    ironMg: 0.2,
    calciumMg: 240,
    magnesiumMg: 24,
    b12Mcg: 0.9,
    vitDIu: 45,
    folateMcg: 12,
    vitCMg: 1,
    potassiumMg: 310,
  },
  et: {
    ironMg: 1.6,
    calciumMg: 28,
    magnesiumMg: 22,
    b12Mcg: 1.1,
    vitDIu: 55,
    folateMcg: 14,
    vitCMg: 0,
    potassiumMg: 240,
  },
  ekmek: {
    ironMg: 1.1,
    calciumMg: 22,
    magnesiumMg: 36,
    b12Mcg: 0,
    vitDIu: 0,
    folateMcg: 32,
    vitCMg: 0,
    potassiumMg: 140,
  },
  sebze: {
    ironMg: 1.4,
    calciumMg: 55,
    magnesiumMg: 38,
    b12Mcg: 0,
    vitDIu: 0,
    folateMcg: 75,
    vitCMg: 34,
    potassiumMg: 380,
  },
  meyve: {
    ironMg: 0.3,
    calciumMg: 24,
    magnesiumMg: 18,
    b12Mcg: 0,
    vitDIu: 0,
    folateMcg: 28,
    vitCMg: 28,
    potassiumMg: 290,
  },
  yag: {
    ironMg: 0.3,
    calciumMg: 12,
    magnesiumMg: 24,
    b12Mcg: 0,
    vitDIu: 0,
    folateMcg: 8,
    vitCMg: 0,
    potassiumMg: 75,
  },
  kurubaklagil: {
    ironMg: 2.4,
    calciumMg: 42,
    magnesiumMg: 52,
    b12Mcg: 0,
    vitDIu: 0,
    folateMcg: 115,
    vitCMg: 2,
    potassiumMg: 360,
  },
  serbest: {
    ironMg: 0.1,
    calciumMg: 10,
    magnesiumMg: 8,
    b12Mcg: 0,
    vitDIu: 0,
    folateMcg: 6,
    vitCMg: 4,
    potassiumMg: 60,
  },
};

/**
 * Estimates daily micronutrient intake and sex-specific adult RDA coverage (%)
 * for a meal plan based on its exchange portions and clinical food composition.
 */
export function analyzePlanMicronutrients(meals: readonly Meal[], sex: Sex = 'female'): MicronutrientReport {
  let ironMg = 0;
  let calciumMg = 0;
  let magnesiumMg = 0;
  let b12Mcg = 0;
  let vitDIu = 0;
  let folateMcg = 0;
  let vitCMg = 0;
  let potassiumMg = 0;

  for (const meal of meals) {
    const items = meal.items ?? [];
    for (const item of items) {
      const base = EXCHANGE_MICRO_DENSITY[item.exchange] ?? EXCHANGE_MICRO_DENSITY.serbest;
      const p = Math.max(0.25, item.portions || 1);
      const lower = item.name.toLocaleLowerCase('tr');
      // Clinical bonus for nutrient-dense staples (salmon/fish -> Vit D & B12, spinach/greens -> folate/iron)
      const fishBonus = /somon|balık|uskumru|sardalya|ton|levrek/.test(lower) ? 1 : 0;
      const eggBonus = /yumurta/.test(lower) ? 1 : 0;
      const greenBonus = /ıspanak|brokoli|roka|maydanoz|semizotu/.test(lower) ? 1 : 0;

      ironMg += base.ironMg * p + greenBonus * 1.2 * p;
      calciumMg += base.calciumMg * p;
      magnesiumMg += base.magnesiumMg * p + greenBonus * 25 * p;
      b12Mcg += base.b12Mcg * p + fishBonus * 1.8 * p;
      vitDIu += base.vitDIu * p + fishBonus * 260 * p + eggBonus * 40 * p;
      folateMcg += base.folateMcg * p + greenBonus * 55 * p;
      vitCMg += base.vitCMg * p + greenBonus * 20 * p;
      potassiumMg += base.potassiumMg * p;
    }
  }

  const rdas = {
    ironMg: sex === 'female' ? 18 : 8,
    calciumMg: 1000,
    magnesiumMg: sex === 'female' ? 320 : 400,
    b12Mcg: 2.4,
    vitDIu: 600,
    folateMcg: 400,
    vitCMg: sex === 'female' ? 75 : 90,
    potassiumMg: sex === 'female' ? 2600 : 3400,
  };

  const makeRow = (
    key: string,
    label: string,
    unit: string,
    raw: number,
    rda: number,
  ): MicronutrientRow => {
    const amount = Math.round(raw * 10) / 10;
    const pct = rda > 0 ? Math.min(150, Math.round((amount / rda) * 100)) : 0;
    const tone: Tone = pct >= 85 ? 'positive' : pct >= 60 ? 'warning' : 'danger';
    return { key, label, unit, amount, rda, pct, tone };
  };

  const rows: MicronutrientRow[] = [
    makeRow('iron', 'Demir (Fe)', 'mg', ironMg, rdas.ironMg),
    makeRow('calcium', 'Kalsiyum (Ca)', 'mg', calciumMg, rdas.calciumMg),
    makeRow('magnesium', 'Magnezyum (Mg)', 'mg', magnesiumMg, rdas.magnesiumMg),
    makeRow('b12', 'B12 Vitamini', 'mcg', b12Mcg, rdas.b12Mcg),
    makeRow('vitd', 'D Vitamini', 'IU', vitDIu, rdas.vitDIu),
    makeRow('folate', 'Folat (B9)', 'mcg', folateMcg, rdas.folateMcg),
    makeRow('vitc', 'C Vitamini', 'mg', vitCMg, rdas.vitCMg),
    makeRow('potassium', 'Potasyum (K)', 'mg', potassiumMg, rdas.potassiumMg),
  ];

  const avgCoveragePct = Math.round(
    rows.reduce((sum, r) => sum + Math.min(100, r.pct), 0) / rows.length,
  );
  const deficits = rows.filter((r) => r.pct < 70);

  return { rows, avgCoveragePct, deficits };
}
