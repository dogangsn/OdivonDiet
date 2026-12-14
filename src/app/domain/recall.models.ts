import type { GlycemicIndex, Tone } from './diet.models';

export type RecallMealSlot = 'breakfast' | 'snack1' | 'lunch' | 'snack2' | 'dinner' | 'night';

export const RECALL_SLOT_LABELS: Record<RecallMealSlot, string> = {
  breakfast: 'Kahvaltı',
  snack1: 'Kuşluk Ara Öğünü',
  lunch: 'Öğle Yemeği',
  snack2: 'İkindi Ara Öğünü',
  dinner: 'Akşam Yemeği',
  night: 'Gece Atıştırması',
};

export const RECALL_SLOTS: readonly RecallMealSlot[] = [
  'breakfast',
  'snack1',
  'lunch',
  'snack2',
  'dinner',
  'night',
];

export interface RecallItem {
  readonly id: string;
  readonly slot: RecallMealSlot;
  readonly foodId: string;
  readonly foodName: string;
  readonly portions: number;
  readonly grams: number;
  readonly kcal: number;
  readonly proteinG: number;
  readonly carbG: number;
  readonly fatG: number;
  readonly fiberG: number;
  readonly gi: GlycemicIndex;
}

export interface DietaryRecallRecord {
  readonly id: string;
  readonly clientId: string;
  readonly date: string;
  readonly items: readonly RecallItem[];
  readonly waterLiters: number;
  readonly notes: string;
  readonly createdAt: string;
}

export interface RecallGapFinding {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: Tone;
}

export interface RecallAnalysis {
  readonly totalKcal: number;
  readonly totalProteinG: number;
  readonly totalCarbG: number;
  readonly totalFatG: number;
  readonly totalFiberG: number;
  readonly kcalDelta: number;
  readonly proteinDeltaG: number;
  readonly fiberDeltaG: number;
  readonly nightKcalPct: number;
  readonly highGiCount: number;
  readonly findings: readonly RecallGapFinding[];
}

export function analyzeRecall(
  record: DietaryRecallRecord,
  targetKcal: number,
  targetProteinG: number,
  targetFiberG = 28,
): RecallAnalysis {
  const totalKcal = Math.round(record.items.reduce((s, i) => s + i.kcal, 0));
  const totalProteinG = Math.round(record.items.reduce((s, i) => s + i.proteinG, 0) * 10) / 10;
  const totalCarbG = Math.round(record.items.reduce((s, i) => s + i.carbG, 0) * 10) / 10;
  const totalFatG = Math.round(record.items.reduce((s, i) => s + i.fatG, 0) * 10) / 10;
  const totalFiberG = Math.round(record.items.reduce((s, i) => s + i.fiberG, 0) * 10) / 10;

  const kcalDelta = targetKcal > 0 ? totalKcal - targetKcal : 0;
  const proteinDeltaG = Math.round((totalProteinG - targetProteinG) * 10) / 10;
  const fiberDeltaG = Math.round((totalFiberG - targetFiberG) * 10) / 10;

  const nightKcal = record.items
    .filter((i) => i.slot === 'night')
    .reduce((s, i) => s + i.kcal, 0);
  const nightKcalPct = totalKcal > 0 ? Math.round((nightKcal / totalKcal) * 100) : 0;
  const highGiCount = record.items.filter((i) => i.gi === 'high').length;

  const findings: RecallGapFinding[] = [];

  if (targetKcal > 0 && kcalDelta > 250) {
    findings.push({
      id: 'kcal-high',
      title: `Hedefin +${kcalDelta} kcal üzerinde enerji alımı`,
      detail: `Gerçekleşen ${totalKcal} kcal, günlük hedef ${targetKcal} kcal. Porsiyon veya sıvı/atıştırmalık yoğunluğu azaltılmalı.`,
      tone: 'warning',
    });
  } else if (targetKcal > 0 && kcalDelta < -350) {
    findings.push({
      id: 'kcal-low',
      title: `Hedefin ${Math.abs(kcalDelta)} kcal altında düşük alım`,
      detail: `Aşırı düşük kalori (${totalKcal} kcal) kas kaybı ve akşam aşırı yeme ataklarını tetikleyebilir.`,
      tone: 'warning',
    });
  }

  if (targetProteinG > 0 && proteinDeltaG < -15) {
    findings.push({
      id: 'protein-low',
      title: `${Math.abs(Math.round(proteinDeltaG))} g protein açığı`,
      detail: `Gerçekleşen ${totalProteinG} g / Hedef ${targetProteinG} g. Tokluk ve kas koruması için kahvaltı/öğle protein kaynakları artırılmalı.`,
      tone: 'danger',
    });
  }

  if (fiberDeltaG < -8) {
    findings.push({
      id: 'fiber-low',
      title: `${Math.abs(Math.round(fiberDeltaG))} g lif açığı`,
      detail: `Gerçekleşen ${totalFiberG} g / Hedef ${targetFiberG} g. Sebze, baklagil veya yulaf/chia eklenebilir.`,
      tone: 'info',
    });
  }

  if (nightKcalPct >= 15) {
    findings.push({
      id: 'night-load',
      title: `Gece öğünü yükü yüksek (%${nightKcalPct})`,
      detail: `Günlük enerjinin %${nightKcalPct}'i gece atıştırmasından geliyor; akşam ana öğün proteini artırılmalı.`,
      tone: 'danger',
    });
  }

  if (highGiCount >= 2) {
    findings.push({
      id: 'high-gi',
      title: `${highGiCount} yüksek glisemik indeksli besin`,
      detail: 'Kan şekeri dalgalanmalarını azaltmak için tam tahıl/lifli eşdeğerlerle değiştirilebilir.',
      tone: 'warning',
    });
  }

  if (!findings.length && record.items.length > 0) {
    findings.push({
      id: 'balanced',
      title: 'Dengeli 24 saatlik tüketim profili',
      detail: `Enerji (${totalKcal} kcal), protein (${totalProteinG} g) ve lif (${totalFiberG} g) hedeflere yakın seyrediyor.`,
      tone: 'positive',
    });
  }

  return {
    totalKcal,
    totalProteinG,
    totalCarbG,
    totalFatG,
    totalFiberG,
    kcalDelta,
    proteinDeltaG,
    fiberDeltaG,
    nightKcalPct,
    highGiCount,
    findings,
  };
}
