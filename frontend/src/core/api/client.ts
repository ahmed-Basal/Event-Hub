import axios, { type AxiosError } from 'axios';
import { toast } from 'react-toastify';
import { useAppStore } from '@/core/store/useAppStore';
import type { User } from '@modules/identity/types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'https://localhost:7223/api';

export const HUB_URL =
  process.env.NEXT_PUBLIC_HUB_URL || 'https://localhost:7223/comments';

export const USER_STORAGE_KEY = 'devmeet_user';

interface ApiErrorPayload {
  message?: string;
  detail?: string;
  title?: string;
  errors?: string[] | Record<string, string[]>;
}

export function getStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  return useAppStore.getState().user;
}

export function setStoredUser(user: User | null): void {
  if (typeof window === 'undefined') return;
  useAppStore.getState().setUser(user);
}

export const agent = axios.create({
  baseURL: '/api/proxy',
  withCredentials: true,
});

agent.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorPayload>) => {
    if (!error.response) {
      if (typeof window !== 'undefined') {
        toast.error('Cannot connect to DevMeet API. Make sure the backend is running.');
      }
      return Promise.reject(error);
    }

    const { status, data, config } = error.response;
    const errorMessage = data?.detail || data?.message || data?.title;

    if (status === 400 && data?.errors) {
      const messages: string[] = Array.isArray(data.errors)
        ? data.errors
        : Object.values(data.errors).flat().map(String);
      if (messages.length > 0) {
        toast.error(messages[0]);
      } else if (errorMessage) {
        toast.error(errorMessage);
      }
    } else if (status === 400 && errorMessage) {
      toast.error(errorMessage);
    } else if (status === 401) {
      const isAuthCheck = config?.url?.endsWith('/account') || config?.url === '/account';
      if (!isAuthCheck) {
        toast.error(errorMessage || 'Please sign in to continue.', { toastId: 'api-401' });
      }
    } else if (status === 403) {
      toast.error(errorMessage || 'Forbidden: you do not have permission to perform this action.', {
        toastId: 'api-403',
      });
    } else if (status === 404 && config?.method !== 'get') {
      toast.error(errorMessage || 'Resource not found.', { toastId: 'api-404' });
    } else if (status === 409) {
      toast.error(errorMessage || 'This action conflicts with the current resource state.', {
        toastId: 'api-409',
      });
    } else if (status === 429) {
      toast.error(errorMessage || 'Too many requests. Please slow down and try again.', {
        toastId: 'api-429',
      });
    } else if (status >= 500) {
      toast.error(errorMessage || 'Server error occurred.', { toastId: 'api-500' });
    }

    return Promise.reject(error);
  }
);
