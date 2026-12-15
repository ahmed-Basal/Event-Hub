import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Activity,
  ActivityQueryParams,
  ApiResponse,
  CreateActivityPayload,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class ActivitiesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/activities`;

  list(query?: ActivityQueryParams): Observable<ApiResponse<Activity[]>> {
    let params = new HttpParams();
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, String(value));
        }
      }
    }
    return this.http.get<ApiResponse<Activity[]>>(this.base, { params });
  }

  details(id: string): Observable<Activity> {
    return this.http
      .get<ApiResponse<Activity>>(`${this.base}/${encodeURIComponent(id)}`)
      .pipe(map((r) => r.data));
  }

  create(payload: CreateActivityPayload): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(this.base, payload)
      .pipe(map((r) => r.data));
  }

  update(id: string, payload: Partial<CreateActivityPayload>): Observable<string> {
    return this.http
      .put<ApiResponse<string>>(`${this.base}/${encodeURIComponent(id)}`, payload)
      .pipe(map((r) => r.data));
  }

  delete(id: string): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(
      `${this.base}/${encodeURIComponent(id)}`,
    );
  }

  attend(id: string): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(`${this.base}/${encodeURIComponent(id)}/attend`, null)
      .pipe(map((r) => r.data));
  }

  uploadCover(file: File): Observable<{ url: string; publicId: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http
      .post<ApiResponse<{ url: string; publicId: string }>>(
        `${this.base}/upload-cover`,
        formData,
      )
      .pipe(map((r) => r.data));
  }
}
