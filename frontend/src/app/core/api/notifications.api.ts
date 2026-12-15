import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, NotificationsEnvelope } from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class NotificationsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/notifications`;

  list(take = 30): Observable<NotificationsEnvelope> {
    return this.http
      .get<ApiResponse<NotificationsEnvelope>>(this.base, {
        params: new HttpParams().set('take', take),
      })
      .pipe(map((r) => r.data ?? { unreadCount: 0, items: [] }));
  }

  markRead(id: string): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(id)}/read`, null)
      .pipe(map((r) => r.data));
  }

  markAllRead(): Observable<number> {
    return this.http
      .post<ApiResponse<number>>(`${this.base}/read-all`, null)
      .pipe(map((r) => r.data));
  }

  createTicket(): Observable<string> {
    return this.http
      .post<{ ticket: string }>(`${this.base}/ticket`, null)
      .pipe(map((r) => r.ticket));
  }
}
