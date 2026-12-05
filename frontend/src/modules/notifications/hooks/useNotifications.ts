'use client';

import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { API_URL } from '@/core/api/client';
import { notificationsApi } from '../api/notificationsApi';
import type { NotificationItem, NotificationsEnvelope } from '../types';

export const NOTIFICATIONS_KEY = ['notifications'] as const;

const MAX_RETRIES = 5;

export function useNotifications(enabled: boolean) {
  const queryClient = useQueryClient();
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);

  const query = useQuery<NotificationsEnvelope>({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => notificationsApi.list(30),
    enabled,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    retryCountRef.current = 0;

    const clearPendingReconnect = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || retryCountRef.current >= MAX_RETRIES) return;
      clearPendingReconnect();
      const delay = Math.min(32_000, 4000 * 2 ** retryCountRef.current);
      retryCountRef.current += 1;
      reconnectTimerRef.current = setTimeout(connectSse, delay);
    };

    const connectSse = async () => {
      if (cancelled) return;
      clearPendingReconnect();
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      try {
        const ticket = await notificationsApi.createTicket();
        if (cancelled) return;

        const streamUrl = `${API_URL}/notifications/stream?ticket=${encodeURIComponent(ticket)}`;
        const es = new EventSource(streamUrl, { withCredentials: true });
        eventSourceRef.current = es;

        es.addEventListener('connected', () => {
          retryCountRef.current = 0;
        });

        es.addEventListener('notification', (event) => {
          try {
            const incoming = JSON.parse((event as MessageEvent).data) as NotificationItem;
            queryClient.setQueryData<NotificationsEnvelope>(NOTIFICATIONS_KEY, (prev) => {
              const items = prev?.items ?? [];
              if (items.some((i) => i.id === incoming.id)) return prev!;
              return {
                unreadCount: (prev?.unreadCount ?? 0) + 1,
                items: [incoming, ...items].slice(0, 50),
              };
            });
            toast.info(incoming.message, { autoClose: 4500 });
          } catch {
            // ignore malformed frame
          }
        });

        es.onerror = () => {
          es.close();
          if (eventSourceRef.current === es) {
            eventSourceRef.current = null;
          }
          scheduleReconnect();
        };
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403) {
          return;
        }
        scheduleReconnect();
      }
    };

    connectSse();

    return () => {
      cancelled = true;
      clearPendingReconnect();
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [enabled, queryClient]);

  useEffect(() => {
    const items = query.data?.items;
    if (!items || items.length === 0 || typeof window === 'undefined') return;
    const welcome = items.find((n) => n.type === 'System' && !n.isRead);
    if (!welcome) return;

    const key = `devmeet_welcomed_${welcome.id}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      toast.info(welcome.message, { autoClose: 6000 });
    }
  }, [query.data?.items]);

  const markRead = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: (id) => {
      queryClient.setQueryData<NotificationsEnvelope>(NOTIFICATIONS_KEY, (prev) => {
        if (!prev) return prev;
        const target = prev.items.find((i) => i.id === id);
        const wasUnread = target && !target.isRead;
        return {
          unreadCount: Math.max(0, prev.unreadCount - (wasUnread ? 1 : 0)),
          items: prev.items.map((i) => (i.id === id ? { ...i, isRead: true } : i)),
        };
      });
    },
  });

  const markAllRead = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      queryClient.setQueryData<NotificationsEnvelope>(NOTIFICATIONS_KEY, (prev) => {
        if (!prev) return prev;
        return {
          unreadCount: 0,
          items: prev.items.map((i) => ({ ...i, isRead: true })),
        };
      });
    },
  });

  return {
    notifications: query.data?.items ?? [],
    unreadCount: query.data?.unreadCount ?? 0,
    isLoading: query.isLoading,
    markRead,
    markAllRead,
  };
}
