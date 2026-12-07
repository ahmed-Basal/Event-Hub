import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import { setServerWaking } from '../slices/networkSlice';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://devmeet-egypt-api.azurewebsites.net/api'
).replace(/\/$/, '');

export const HUB_URL = (
  process.env.EXPO_PUBLIC_HUB_URL || 'https://devmeet-egypt-api.azurewebsites.net/comments'
).replace(/\/$/, '');

type TokenProvider = () => Promise<string | null>;

let authTokenProvider: TokenProvider | null = null;

export function setAuthTokenProvider(provider: TokenProvider | null) {
  authTokenProvider = provider;
}

export async function getAuthToken(): Promise<string | null> {
  if (!authTokenProvider) return null;
  try {
    return await authTokenProvider();
  } catch {
    return null;
  }
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: async (headers) => {
    const token = await getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

const COLD_START_THRESHOLD_MS = 3500;
const MAX_GET_RETRIES = 2;

function isTransientError(error?: FetchBaseQueryError): boolean {
  if (!error) return false;
  if (error.status === 'FETCH_ERROR' || error.status === 'TIMEOUT_ERROR') return true;
  return typeof error.status === 'number' && [502, 503, 504].includes(error.status);
}

function isGetRequest(args: string | FetchArgs): boolean {
  if (typeof args === 'string') return true;
  return (args.method ?? 'GET').toUpperCase() === 'GET';
}

export const baseQueryWithColdStartAndRetry: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  const wakeTimer = setTimeout(() => {
    api.dispatch(setServerWaking(true));
  }, COLD_START_THRESHOLD_MS);

  try {
    let attempt = 0;
    let result = await rawBaseQuery(args, api, extraOptions);

    while (isGetRequest(args) && isTransientError(result.error) && attempt < MAX_GET_RETRIES) {
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, attempt * 800));
      result = await rawBaseQuery(args, api, extraOptions);
    }

    return result;
  } finally {
    clearTimeout(wakeTimer);
    api.dispatch(setServerWaking(false));
  }
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithColdStartAndRetry,
  tagTypes: [
    'Activities',
    'Activity',
    'Tickets',
    'Notifications',
    'Profile',
    'Identity',
    'Admin',
    'AuditLogs',
  ],
  endpoints: () => ({}),
});
