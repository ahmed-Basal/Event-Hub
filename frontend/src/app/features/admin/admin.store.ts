import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { AdminApiService } from '../../core/api/admin.api';
import {
  AdminDashboardDto,
  AdminUserDto,
  AuditLogDto,
} from '../../core/models/domain.models';
import { ToastService } from '../../core/services/toast.service';

interface AdminState {
  dashboard: AdminDashboardDto | null;
  users: AdminUserDto[];
  auditLogs: AuditLogDto[];
  loading: boolean;
  busyId: string | null;
}

const initialState: AdminState = {
  dashboard: null,
  users: [],
  auditLogs: [],
  loading: false,
  busyId: null,
};

export const AdminStore = signalStore(
  withState(initialState),
  withMethods((store) => {
    const api = inject(AdminApiService);
    const toast = inject(ToastService);

    const loadAll = async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        const [dashboard, users, auditLogs] = await Promise.all([
          firstValueFrom(api.getDashboard()),
          firstValueFrom(api.getUsers()),
          firstValueFrom(api.getAuditLogs(1, 50)),
        ]);
        patchState(store, { dashboard, users, auditLogs, loading: false });
      } catch {
        patchState(store, { loading: false });
        toast.error('Failed to load Admin Command Center data.');
      }
    };

    return {
      loadAll,

      async toggleCancelActivity(id: string): Promise<void> {
        patchState(store, { busyId: id });
        try {
          await firstValueFrom(api.toggleCancelActivity(id));
          toast.success('Event cancellation status updated.');
          await loadAll();
        } catch {
          toast.error('Could not toggle event cancellation.');
        } finally {
          patchState(store, { busyId: null });
        }
      },

      async deleteActivity(id: string): Promise<void> {
        patchState(store, { busyId: id });
        try {
          await firstValueFrom(api.deleteActivity(id));
          toast.success('Event permanently deleted.');
          await loadAll();
        } catch {
          toast.error('Could not delete event.');
        } finally {
          patchState(store, { busyId: null });
        }
      },

      async refundOrder(orderId: string): Promise<void> {
        patchState(store, { busyId: orderId });
        try {
          await firstValueFrom(api.refundOrder(orderId));
          toast.success('Order refunded and seat released.');
          await loadAll();
        } catch {
          toast.error('Could not process refund.');
        } finally {
          patchState(store, { busyId: null });
        }
      },

      async toggleUserRole(user: AdminUserDto, role: string): Promise<void> {
        patchState(store, { busyId: user.id });
        const has = user.roles.includes(role);
        const nextRoles = has
          ? user.roles.filter((r) => r !== role)
          : [...user.roles, role];
        try {
          await firstValueFrom(api.updateRoles(user.username, nextRoles));
          toast.success(`Updated roles for ${user.displayName}.`);
          await loadAll();
        } catch {
          toast.error('Role update rejected (owner account may be protected).');
        } finally {
          patchState(store, { busyId: null });
        }
      },
    };
  }),
);
