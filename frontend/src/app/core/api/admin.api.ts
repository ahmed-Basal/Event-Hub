import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AdminDashboardDto,
  AdminUserDto,
  AuditLogDto,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/admin`;

  getUsers(): Observable<AdminUserDto[]> {
    return this.http
      .get<{ succeeded: boolean; data: AdminUserDto[] }>(`${this.base}/users`)
      .pipe(map((r) => r.data ?? []));
  }

  updateRoles(username: string, roles: string[]): Observable<string[]> {
    return this.http
      .post<{ succeeded: boolean; data: string[] }>(
        `${this.base}/users/${encodeURIComponent(username)}/roles`,
        { roles },
      )
      .pipe(map((r) => r.data ?? []));
  }

  getDashboard(): Observable<AdminDashboardDto> {
    return this.http
      .get<{ succeeded: boolean; data: AdminDashboardDto }>(`${this.base}/dashboard`)
      .pipe(map((r) => r.data));
  }

  getAuditLogs(pageNumber = 1, pageSize = 50): Observable<AuditLogDto[]> {
    return this.http
      .get<{ succeeded: boolean; data: AuditLogDto[] }>(`${this.base}/audit-logs`, {
        params: new HttpParams()
          .set('pageNumber', pageNumber)
          .set('pageSize', pageSize),
      })
      .pipe(map((r) => r.data ?? []));
  }

  refundOrder(orderId: string): Observable<unknown> {
    return this.http.post(
      `${this.base}/orders/${encodeURIComponent(orderId)}/refund`,
      null,
    );
  }

  toggleCancelActivity(id: string): Observable<unknown> {
    return this.http.post(
      `${this.base}/activities/${encodeURIComponent(id)}/toggle-cancel`,
      null,
    );
  }

  deleteActivity(id: string): Observable<unknown> {
    return this.http.delete(
      `${this.base}/activities/${encodeURIComponent(id)}`,
    );
  }
}
