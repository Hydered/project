import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Club, ClubDraft, ClubStats } from './club.model';

@Injectable({ providedIn: 'root' })
export class ClubsService {
  private readonly http = inject(HttpClient);
  private readonly api = 'http://localhost:3000';

  getClubs(teacher?: string): Observable<Club[]> {
    let params = new HttpParams();
    if (teacher) {
      params = params.set('teacher', teacher);
    }
    return this.http.get<Club[]>(`${this.api}/clubs`, { params });
  }

  getClub(id: number): Observable<Club> {
    return this.http.get<Club>(`${this.api}/clubs/${id}`);
  }

  createClub(draft: ClubDraft): Observable<Club> {
    return this.http.post<Club>(`${this.api}/clubs`, draft);
  }

  joinClub(id: number): Observable<Club> {
    return this.http.post<Club>(`${this.api}/clubs/${id}/join`, {});
  }

  leaveClub(id: number): Observable<Club> {
    return this.http.post<Club>(`${this.api}/clubs/${id}/leave`, {});
  }

  getStats(): Observable<ClubStats> {
    return this.http.get<ClubStats>(`${this.api}/stats`);
  }
}
