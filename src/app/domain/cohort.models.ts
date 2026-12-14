import type { Tone } from './diet.models';

export type CohortStatus = 'active' | 'upcoming' | 'completed';

export const COHORT_STATUS_LABELS: Record<CohortStatus, string> = {
  active: 'Aktif Grup',
  upcoming: 'Başlayacak',
  completed: 'Tamamlandı',
};

export const COHORT_STATUS_TONES: Record<CohortStatus, Tone> = {
  active: 'positive',
  upcoming: 'info',
  completed: 'neutral',
};

export interface CohortBroadcast {
  readonly id: string;
  readonly type: 'message' | 'task';
  readonly title: string;
  readonly body: string;
  readonly sentAt: string;
  readonly recipientCount: number;
}

export interface GroupCohort {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly durationDays: number;
  readonly startDate: string;
  readonly status: CohortStatus;
  readonly priceTl: number;
  readonly memberIds: readonly string[];
  readonly broadcasts: readonly CohortBroadcast[];
  readonly createdAt: string;
}
