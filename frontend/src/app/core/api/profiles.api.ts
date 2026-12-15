import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  Photo,
  UserActivity,
  UserProfile,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class ProfilesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/profiles`;

  get(username: string): Observable<UserProfile> {
    return this.http
      .get<ApiResponse<UserProfile>>(`${this.base}/${encodeURIComponent(username)}`)
      .pipe(map((r) => r.data));
  }

  edit(payload: { displayName: string; bio?: string }): Observable<string> {
    return this.http
      .put<ApiResponse<string>>(this.base, payload)
      .pipe(map((r) => r.data));
  }

  activities(
    username: string,
    predicate: 'future' | 'past' | 'hosting',
  ): Observable<UserActivity[]> {
    return this.http
      .get<ApiResponse<UserActivity[]>>(
        `${this.base}/${encodeURIComponent(username)}/activities`,
        { params: new HttpParams().set('predicate', predicate) },
      )
      .pipe(map((r) => r.data ?? []));
  }

  uploadPhoto(file: Blob): Observable<Photo> {
    const formData = new FormData();
    formData.append('file', file, 'avatar.jpg');
    return this.http
      .post<ApiResponse<Photo>>(`${this.base}/add-photo`, formData)
      .pipe(map((r) => r.data));
  }

  deletePhoto(photoId: string): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.base}/photos`, {
      params: new HttpParams().set('photoId', photoId),
    });
  }

  setMainPhoto(photoId: string): Observable<string> {
    return this.http
      .put<ApiResponse<string>>(`${this.base}/photos/set-main`, null, {
        params: new HttpParams().set('photoId', photoId),
      })
      .pipe(map((r) => r.data));
  }

  followToggle(username: string): Observable<string> {
    return this.http
      .post<ApiResponse<string>>(
        `${this.base}/${encodeURIComponent(username)}/follow`,
        null,
      )
      .pipe(map((r) => r.data));
  }

  followList(
    username: string,
    predicate: 'followers' | 'following',
  ): Observable<UserProfile[]> {
    return this.http
      .get<ApiResponse<UserProfile[]>>(
        `${this.base}/${encodeURIComponent(username)}/follow-list`,
        { params: new HttpParams().set('predicate', predicate) },
      )
      .pipe(map((r) => r.data ?? []));
  }
}
