import { API_BASE_URL } from '@/store/api/baseApi';

/**
 * Resolves relative DevMeet media URLs (e.g., `/api/proxy/profiles/photos/{id}/image`)
 * into absolute URLs usable by React Native `<Image />`.
 */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  const apiOrigin = API_BASE_URL.replace(/\/api\/?$/, '');
  if (trimmed.startsWith('/api/proxy/')) {
    const backendPath = trimmed.slice('/api/proxy'.length);
    return `${API_BASE_URL}${backendPath}`;
  }
  if (trimmed.startsWith('/api/')) {
    return `${apiOrigin}${trimmed}`;
  }
  if (trimmed.startsWith('/')) {
    return `${apiOrigin}${trimmed}`;
  }
  return trimmed;
}
