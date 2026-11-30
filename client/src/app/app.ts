import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Club, ClubStats } from './club.model';
import { ClubsService } from './clubs.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly clubsApi = inject(ClubsService);

  protected readonly clubs = signal<Club[]>([]);
  protected readonly stats = signal<ClubStats | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly pendingId = signal<number | null>(null);

  protected readonly loadError = signal('');
  protected readonly formError = signal('');
  protected readonly actionError = signal('');
  protected readonly notice = signal('');

  protected name = '';
  protected teacher = '';
  protected capacity: number | null = null;
  protected teacherQuery = '';

  ngOnInit(): void {
    this.reload();
  }

  protected seatsLeft(club: Club): number {
    return club.capacity - club.enrolled;
  }

  protected isFull(club: Club): boolean {
    return club.enrolled >= club.capacity;
  }

  protected fillPercent(club: Club): number {
    if (club.capacity <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((club.enrolled / club.capacity) * 100));
  }

  protected reload(): void {
    this.loading.set(true);
    const teacher = this.teacherQuery.trim();

    this.clubsApi.getClubs(teacher || undefined).subscribe({
      next: (clubs) => {
        this.clubs.set(clubs);
        this.loadError.set('');
        this.loading.set(false);
        this.clubsApi.getStats().subscribe({
          next: (stats) => this.stats.set(stats),
          error: () => this.stats.set(null),
        });
      },
      error: (err: unknown) => {
        this.clubs.set([]);
        this.stats.set(null);
        this.loadError.set(this.describe(err, 'Не удалось загрузить список кружков'));
        this.loading.set(false);
      },
    });
  }

  protected clearFilter(): void {
    this.teacherQuery = '';
    this.reload();
  }

  protected addClub(): void {
    const name = this.name.trim();
    const teacher = this.teacher.trim();
    const capacity = this.capacity;

    if (!name || !teacher || capacity === null || !Number.isInteger(capacity) || capacity <= 0) {
      this.formError.set('Укажите непустое название, преподавателя и целое число мест больше нуля.');
      this.notice.set('');
      return;
    }

    this.formError.set('');
    this.actionError.set('');
    this.saving.set(true);

    this.clubsApi.createClub({ name, teacher, capacity }).subscribe({
      next: (club) => {
        this.saving.set(false);
        this.name = '';
        this.teacher = '';
        this.capacity = null;
        this.notice.set(`Кружок «${club.name}» добавлен.`);
        this.reload();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.notice.set('');
        this.formError.set(this.describe(err, 'Не удалось добавить кружок'));
      },
    });
  }

  protected join(club: Club): void {
    this.runMembership(club, 'join');
  }

  protected leave(club: Club): void {
    this.runMembership(club, 'leave');
  }

  private runMembership(club: Club, action: 'join' | 'leave'): void {
    this.actionError.set('');
    this.notice.set('');
    this.pendingId.set(club.id);

    const request = action === 'join' ? this.clubsApi.joinClub(club.id) : this.clubsApi.leaveClub(club.id);

    request.subscribe({
      next: () => {
        this.pendingId.set(null);
        this.notice.set(
          action === 'join'
            ? `Запись в «${club.name}» выполнена.`
            : `Запись в «${club.name}» отменена.`,
        );
        this.reload();
      },
      error: (err: unknown) => {
        this.pendingId.set(null);
        this.actionError.set(
          this.describe(err, action === 'join' ? 'Не удалось записаться' : 'Не удалось отменить запись'),
        );
      },
    });
  }

  private describe(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) {
        return 'Сервер Express недоступен. Запустите его и обновите список.';
      }
      const body = err.error;
      if (body && typeof body === 'object' && typeof body.error === 'string') {
        return body.error;
      }
      return `${fallback} (код ${err.status}).`;
    }
    return fallback;
  }
}
