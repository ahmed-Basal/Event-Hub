'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { agent, HUB_URL } from '@/core/api/client';
import type { ApiResponse } from '@/core/api/types';
import type { ChatComment } from '../types';

export function useComments(activityId: string, enabled: boolean) {
  const [comments, setComments] = useState<ChatComment[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const connectionRef = useRef<HubConnection | null>(null);

  useEffect(() => {
    setComments([]);
    setIsConnected(false);

    if (!activityId) return;

    let disposed = false;

    const fetchComments = async () => {
      try {
        const res = await agent.get<ApiResponse<ChatComment[]>>(
          `/comments/${encodeURIComponent(activityId)}`
        );
        if (!disposed && Array.isArray(res.data?.data)) {
          setComments(res.data.data);
        }
      } catch {
        // Ignore initial load error
      }
    };

    fetchComments();

    if (!enabled) {
      return () => {
        disposed = true;
      };
    }

    const pollTimer = setInterval(() => {
      if (connectionRef.current?.state !== HubConnectionState.Connected) {
        fetchComments();
      }
    }, 10_000);

    const connection = new HubConnectionBuilder()
      .withUrl(`${HUB_URL}?activityId=${encodeURIComponent(activityId)}`, {
        accessTokenFactory: async () => {
          try {
            const res = await agent.post<ApiResponse<{ ticket: string }>>('/comments/ticket');
            return res.data.data?.ticket ?? '';
          } catch {
            return '';
          }
        },
        withCredentials: true,
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('LoadComments', (loaded: ChatComment[]) => {
      if (!disposed) setComments(loaded);
    });

    connection.on('ReceiveComment', (comment: ChatComment) => {
      if (disposed) return;
      setComments((prev) => {
        if (prev.some((c) => c.id === comment.id)) return prev;
        return [comment, ...prev];
      });
    });

    connection.onreconnecting(() => {
      if (!disposed) setIsConnected(false);
    });
    connection.onreconnected(() => {
      if (!disposed) setIsConnected(true);
    });
    connection.onclose(() => {
      if (!disposed) setIsConnected(false);
    });

    connection
      .start()
      .then(() => {
        if (disposed) {
          connection.stop().catch(() => {});
          return;
        }
        setIsConnected(true);
      })
      .catch(() => {
        if (!disposed) setIsConnected(false);
      });

    connectionRef.current = connection;

    return () => {
      disposed = true;
      clearInterval(pollTimer);
      connectionRef.current = null;
      connection.stop().catch(() => {});
    };
  }, [activityId, enabled]);

  const sendComment = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      setIsSending(true);
      try {
        const conn = connectionRef.current;
        if (conn && conn.state === HubConnectionState.Connected) {
          try {
            await conn.invoke('SendComment', { activityId, body: trimmed });
            return;
          } catch {
            // Fall back to REST endpoint if SignalR invoke fails
          }
        }

        const res = await agent.post<ApiResponse<ChatComment>>(
          `/comments/${encodeURIComponent(activityId)}`,
          { body: trimmed }
        );
        const created = res.data?.data;
        if (created) {
          setComments((prev) => {
            if (prev.some((c) => c.id === created.id)) return prev;
            return [created, ...prev];
          });
        }
      } finally {
        setIsSending(false);
      }
    },
    [activityId]
  );

  return { comments, isConnected, isSending, sendComment };
}
