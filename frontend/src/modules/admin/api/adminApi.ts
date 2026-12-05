import { agent } from '@/core/api/client';
import type { AdminDashboardDto, AdminUserDto, AuditLogDto } from '../types';

export const adminApi = {
  getUsers: async () => {
    const res = await agent.get<{ succeeded: boolean; data: AdminUserDto[] }>('/admin/users');
    return res.data.data;
  },
  updateRoles: async (username: string, roles: string[]) => {
    const res = await agent.post<{ succeeded: boolean; data: string[] }>(
      `/admin/users/${encodeURIComponent(username)}/roles`,
      { roles }
    );
    return res.data.data;
  },
  getDashboard: async () => {
    const res = await agent.get<{ succeeded: boolean; data: AdminDashboardDto }>('/admin/dashboard');
    return res.data.data;
  },
  getAuditLogs: async (pageNumber = 1, pageSize = 50) => {
    const res = await agent.get<{ succeeded: boolean; data: AuditLogDto[] }>('/admin/audit-logs', {
      params: { pageNumber, pageSize },
    });
    return res.data.data;
  },
  refundOrder: async (orderId: string) => {
    const res = await agent.post(`/admin/orders/${encodeURIComponent(orderId)}/refund`);
    return res.data;
  },
  toggleCancelActivity: async (id: string) => {
    const res = await agent.post<{ succeeded: boolean; isCancelled?: boolean; data?: { isCancelled: boolean } }>(
      `/admin/activities/${encodeURIComponent(id)}/toggle-cancel`
    );
    return res.data;
  },
  deleteActivity: async (id: string) => {
    const res = await agent.delete(`/admin/activities/${encodeURIComponent(id)}`);
    return res.data;
  },
};
