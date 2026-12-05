import { agent } from '@/core/api/client';
import type { ApiResponse } from '@/core/api/types';
import type { Activity, ActivityQueryParams, CreateActivityPayload } from '../types';

export const activitiesApi = {
  list: async (params?: ActivityQueryParams) => {
    const res = await agent.get<ApiResponse<Activity[]>>('/activities', { params });
    return res.data;
  },
  details: async (id: string) => {
    const res = await agent.get<ApiResponse<Activity>>(`/activities/${encodeURIComponent(id)}`);
    return res.data.data;
  },
  create: async (payload: CreateActivityPayload) => {
    const res = await agent.post<ApiResponse<string>>('/activities', payload);
    return res.data.data;
  },
  update: async (id: string, payload: Partial<CreateActivityPayload>) => {
    const res = await agent.put<ApiResponse<string>>(`/activities/${encodeURIComponent(id)}`, payload);
    return res.data.data;
  },
  delete: async (id: string) => {
    const res = await agent.delete<ApiResponse<string>>(`/activities/${encodeURIComponent(id)}`);
    return res.data;
  },
  attend: async (id: string) => {
    const res = await agent.post<ApiResponse<string>>(`/activities/${encodeURIComponent(id)}/attend`);
    return res.data.data;
  },
  uploadCover: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await agent.post<ApiResponse<{ url: string; publicId: string }>>(
      '/activities/upload-cover',
      formData
    );
    return res.data.data;
  },
};
