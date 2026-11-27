import { Injectable, computed, inject } from '@angular/core';
import { isoDate } from '../../domain/diet-calc';
import { Consultation, ConsultationChannel, MealPlan } from '../../domain/diet.models';
import { RequestType } from '../../domain/portal.models';
import { AuthStore } from '../auth/auth-store';
import { Notify } from '../notify/notify';
import { DietStore } from './diet-store';
import { PortalStore } from './portal-store';
import { PortalSync } from './portal-sync';

/** What a member sees of a consultation: the dietitian's private notes are left out. */
export type MemberConsultation = Omit<Consultation, 'notes'>;

/**
 * The member portal's only door to data. Every read and write is scoped to the signed-in
 * member's own `clientId`, mirroring the row-level checks MainAPI does on `/portal/*`.
 */
@Injectable({ providedIn: 'root' })
export class MemberPortal {
  private readonly auth = inject(AuthStore);
  private readonly diet = inject(DietStore);
  private readonly portal = inject(PortalStore);
  private readonly sync = inject(PortalSync);
  private readonly notify = inject(Notify);

  /** Real client account: reads come from MainAPI (via PortalSync), writes go to MainAPI. */
  readonly live = this.sync.live;
  readonly dietitianName = this.sync.dietitianName;

  readonly clientId = computed(() => {
    const session = this.auth.session();
    return session?.role === 'member' ? (session.clientId ?? null) : null;
  });

  readonly view = computed(() => {
    const id = this.clientId();
    return id ? (this.diet.view(id) ?? null) : null;
  });

  readonly firstName = computed(() => this.view()?.client.firstName ?? '');

  readonly plans = computed<MealPlan[]>(() => {
    const id = this.clientId();
    // Drafts are work in progress for the dietitian and stay hidden.
    return this.diet
      .plans()
      .filter((p) => p.clientId === id && p.status !== 'draft')
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  });

  readonly measurements = computed(() => {
    const id = this.clientId();
    return id ? this.diet.measurementsFor(id) : [];
  });

  readonly consultations = computed<MemberConsultation[]>(() => {
    const id = this.clientId();
    return this.diet
      .consultations()
      .filter((c) => c.clientId === id)
      .map(({ notes: _private, ...rest }) => rest)
      .sort((a, b) => b.at.localeCompare(a.at));
  });

  readonly upcoming = computed(() => {
    const now = new Date().toISOString();
    return this.consultations()
      .filter((c) => c.status === 'scheduled' && c.at >= now)
      .sort((a, b) => a.at.localeCompare(b.at));
  });

  readonly tasks = computed(() => {
    const id = this.clientId();
    return id ? this.portal.tasksFor(id) : [];
  });

  readonly openTasks = computed(() => this.tasks().filter((t) => t.status === 'open'));

  readonly requests = computed(() => {
    const id = this.clientId();
    return id ? this.portal.requestsFor(id) : [];
  });

  readonly messages = computed(() => {
    const id = this.clientId();
    return id ? this.portal.messagesFor(id) : [];
  });

  readonly unread = computed(() => {
    const id = this.clientId();
    return id ? this.portal.unreadCount(id, 'member') : 0;
  });

  send(body: string, files: readonly File[] = []): void {
    const id = this.requireClient();
    const localMsg = this.portal.sendMessage(id, 'member', this.diet.clientName(id), body, files);
    if (this.live()) {
      const summaryText =
        body.trim() ||
        (localMsg?.attachments.length
          ? `[Ekli dosya: ${localMsg.attachments.map((a) => a.name).join(', ')}]`
          : '');
      if (summaryText) this.run(this.sync.send(summaryText), 'Mesaj gönderilemedi');
    }
  }

  markRead(): void {
    const id = this.clientId();
    if (!id) return;
    if (this.live()) {
      if (this.unread() > 0) this.run(this.sync.markRead());
      return;
    }
    this.portal.markRead(id, 'member');
  }

  completeTask(taskId: string, note: string, files: readonly File[] = []): void {
    const id = this.requireClient();
    if (this.portal.task(taskId)?.clientId !== id) throw new Error('Bu görev size ait değil.');
    if (this.live()) {
      this.warnFiles(files);
      this.run(this.sync.completeTask(taskId, note), 'Görev kaydedilemedi');
      return;
    }
    this.portal.completeTask(taskId, note, files);
  }

  createRequest(
    type: RequestType,
    subject: string,
    detail: string,
    files: readonly File[] = [],
    appointmentSlot?: {
      preferredDate?: string;
      preferredTime?: string;
      preferredChannel?: ConsultationChannel;
    },
  ) {
    const clientId = this.requireClient();
    if (this.live()) {
      this.warnFiles(files);
      this.run(
        this.sync.createRequest({
          type,
          subject,
          detail,
          ...(type === 'appointment' && appointmentSlot ? appointmentSlot : {}),
        }),
        'Talep gönderilemedi',
      );
      return null;
    }
    return this.portal.createRequest(
      {
        clientId,
        type,
        subject,
        detail,
        ...(type === 'appointment' && appointmentSlot ? appointmentSlot : {}),
      },
      files,
    );
  }

  /**
   * Returns standard clinic appointment slots for a given date (`YYYY-MM-DD`) and whether
   * each slot is already booked in the dietitian's schedule (privacy-safe: no client names exposed).
   */
  availableSlotsForDate(dateIso: string): { time: string; busy: boolean }[] {
    const slots = [
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '13:30',
      '14:00',
      '15:00',
      '15:30',
      '16:00',
      '17:00',
    ];
    const bookedTimes = new Set(
      this.diet
        .consultations()
        .filter((c) => c.status !== 'cancelled' && isoDate(new Date(c.at)) === dateIso)
        .map((c) => {
          const dt = new Date(c.at);
          return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        }),
    );
    return slots.map((time) => ({
      time,
      busy: bookedTimes.has(time),
    }));
  }

  logWeight(weightKg: number, note: string): void {
    const clientId = this.requireClient();
    if (this.live()) {
      this.run(this.sync.logWeight(weightKg, note.trim()), 'Ölçüm kaydedilemedi');
      return;
    }
    this.diet.addMeasurement({
      clientId,
      date: isoDate(new Date()),
      weightKg,
      waistCm: null,
      hipCm: null,
      bodyFatPct: null,
      note: note.trim(),
      source: 'member',
    });
  }

  giveConsent(): void {
    const clientId = this.requireClient();
    if (this.live()) {
      this.run(this.sync.giveConsent(), 'Onay kaydedilemedi');
      return;
    }
    this.diet.recordConsent(clientId);
  }

  /** Attachments need file storage on MainAPI, which is not available yet. */
  private warnFiles(files: readonly File[]): void {
    if (files.length)
      this.notify.warning('Dosya ekleri henüz desteklenmiyor', 'Metniniz gönderildi; dosyaları şimdilik diyetisyeninize başka yolla iletin.');
  }

  private run(task: Promise<unknown>, failure?: string): void {
    task.catch((error: unknown) => {
      if (failure) this.notify.error(failure, error instanceof Error ? error.message : undefined);
    });
  }

  private requireClient(): string {
    const id = this.clientId();
    if (!id) throw new Error('Danışan oturumu bulunamadı.');
    return id;
  }
}
