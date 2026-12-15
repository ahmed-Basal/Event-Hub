import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, ChatComment } from '../models/domain.models';

@Injectable()
export class CommentsHubService {
  private readonly http = inject(HttpClient);

  readonly comments = signal<ChatComment[]>([]);
  readonly isConnected = signal(false);
  readonly isSending = signal(false);
  readonly isLoading = signal(false);

  private connection: HubConnection | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private activeActivityId = '';
  private disposed = false;

  async connect(activityId: string, authenticated: boolean): Promise<void> {
    this.disconnect();
    this.disposed = false;
    this.activeActivityId = activityId;
    this.comments.set([]);
    this.isConnected.set(false);

    if (!activityId) return;

    await this.fetchComments(activityId);

    if (!authenticated || this.disposed) return;

    this.pollTimer = setInterval(() => {
      if (this.connection?.state !== HubConnectionState.Connected) {
        this.fetchComments(activityId);
      }
    }, 10_000);

    const conn = new HubConnectionBuilder()
      .withUrl(`${environment.hubUrl}?activityId=${encodeURIComponent(activityId)}`, {
        accessTokenFactory: async () => {
          try {
            const res = await firstValueFrom(
              this.http.post<ApiResponse<{ ticket: string }>>(
                `${environment.apiUrl}/comments/ticket`,
                null,
              ),
            );
            return res.data?.ticket ?? '';
          } catch {
            return '';
          }
        },
        withCredentials: true,
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    conn.on('LoadComments', (loaded: ChatComment[]) => {
      if (!this.disposed) this.comments.set(loaded ?? []);
    });

    conn.on('ReceiveComment', (comment: ChatComment) => {
      if (this.disposed) return;
      this.comments.update((prev) =>
        prev.some((c) => c.id === comment.id) ? prev : [comment, ...prev],
      );
    });

    conn.onreconnecting(() => !this.disposed && this.isConnected.set(false));
    conn.onreconnected(() => !this.disposed && this.isConnected.set(true));
    conn.onclose(() => !this.disposed && this.isConnected.set(false));

    this.connection = conn;

    try {
      await conn.start();
      if (!this.disposed) {
        this.isConnected.set(true);
      }
    } catch {
      if (!this.disposed) {
        this.isConnected.set(false);
      }
    }
  }

  async sendComment(body: string): Promise<void> {
    const trimmed = body.trim();
    if (!trimmed || !this.activeActivityId) return;

    this.isSending.set(true);
    try {
      if (this.connection?.state === HubConnectionState.Connected) {
        try {
          await this.connection.invoke('SendComment', {
            activityId: this.activeActivityId,
            body: trimmed,
          });
          return;
        } catch {
          // Fall back to REST
        }
      }

      const res = await firstValueFrom(
        this.http.post<ApiResponse<ChatComment>>(
          `${environment.apiUrl}/comments/${encodeURIComponent(this.activeActivityId)}`,
          { body: trimmed },
        ),
      );
      const created = res.data;
      if (created) {
        this.comments.update((prev) =>
          prev.some((c) => c.id === created.id) ? prev : [created, ...prev],
        );
      }
    } finally {
      this.isSending.set(false);
    }
  }

  disconnect(): void {
    this.disposed = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.connection) {
      this.connection.stop().catch(() => {});
      this.connection = null;
    }
    this.isConnected.set(false);
  }

  private async fetchComments(activityId: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<ApiResponse<ChatComment[]>>(
          `${environment.apiUrl}/comments/${encodeURIComponent(activityId)}`,
        ),
      );
      if (!this.disposed && Array.isArray(res.data)) {
        this.comments.set(res.data);
      }
    } catch {
      // Ignore initial load errors
    } finally {
      this.isLoading.set(false);
    }
  }
}
