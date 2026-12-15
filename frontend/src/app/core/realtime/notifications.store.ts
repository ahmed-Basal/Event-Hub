import { effect, inject } from '@angular/core';
import { patchState, signalStore, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificationsApiService } from '../api/notifications.api';
import { AuthStore } from '../auth/auth.store';
import { NotificationItem } from '../models/domain.models';
import { ToastService } from '../services/toast.service';

interface NotificationsState {
  items: NotificationItem[];
  unreadCount: number;
  connected: boolean;
  loading: boolean;
}

const initialState: NotificationsState = {
  items: [],
  unreadCount: 0,
  connected: false,
  loading: false,
};

export const NotificationsStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withMethods((store) => {
    const api = inject(NotificationsApiService);
    const toast = inject(ToastService);

    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retries = 0;
    let stopped = true;

    const cleanup = () => {
      stopped = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      patchState(store, { connected: false });
    };

    const scheduleReconnect = () => {
      if (stopped || retries >= 5) return;
      const delay = Math.min(32_000, 4000 * 2 ** retries);
      retries += 1;
      reconnectTimer = setTimeout(() => void connectStream(), delay);
    };

    const connectStream = async () => {
      if (stopped) return;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      try {
        const ticket = await firstValueFrom(api.createTicket());
        if (stopped || !ticket) return;

        const url = `${environment.apiUrl}/notifications/stream?ticket=${encodeURIComponent(ticket)}`;
        const es = new EventSource(url, { withCredentials: true });
        eventSource = es;

        es.addEventListener('connected', () => {
          retries = 0;
          patchState(store, { connected: true });
        });

        es.addEventListener('notification', (event) => {
          try {
            const incoming = JSON.parse((event as MessageEvent).data) as NotificationItem;
            const current = store.items();
            if (current.some((i) => i.id === incoming.id)) return;
            patchState(store, {
              unreadCount: store.unreadCount() + 1,
              items: [incoming, ...current].slice(0, 50),
            });
            toast.info(incoming.message, 'Live Alert');
          } catch {
            // Ignore malformed SSE frame
          }
        });

        es.onerror = () => {
          es.close();
          if (eventSource === es) eventSource = null;
          patchState(store, { connected: false });
          scheduleReconnect();
        };
      } catch {
        scheduleReconnect();
      }
    };

    return {
      async start(): Promise<void> {
        cleanup();
        stopped = false;
        retries = 0;
        patchState(store, { loading: true });
        try {
          const envelope = await firstValueFrom(api.list(30));
          patchState(store, {
            items: envelope.items ?? [],
            unreadCount: envelope.unreadCount ?? 0,
            loading: false,
          });
        } catch {
          patchState(store, { loading: false });
        }
        await connectStream();
      },

      stop(): void {
        cleanup();
        patchState(store, { items: [], unreadCount: 0 });
      },

      async markRead(id: string): Promise<void> {
        const target = store.items().find((i) => i.id === id);
        if (!target || target.isRead) return;
        patchState(store, {
          unreadCount: Math.max(0, store.unreadCount() - 1),
          items: store.items().map((i) => (i.id === id ? { ...i, isRead: true } : i)),
        });
        try {
          await firstValueFrom(api.markRead(id));
        } catch {
          // Non-critical optimistic update
        }
      },

      async markAllRead(): Promise<void> {
        if (store.unreadCount() === 0) return;
        patchState(store, {
          unreadCount: 0,
          items: store.items().map((i) => ({ ...i, isRead: true })),
        });
        try {
          await firstValueFrom(api.markAllRead());
        } catch {
          // Non-critical
        }
      },
    };
  }),
  withHooks({
    onInit(store) {
      const auth = inject(AuthStore);
      effect(() => {
        if (auth.isAuthenticated()) {
          void store.start();
        } else {
          store.stop();
        }
      });
    },
    onDestroy(store) {
      store.stop();
    },
  }),
);
