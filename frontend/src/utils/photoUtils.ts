import { getApiBaseUrl } from '../api/client';

export const getProviderPhotoUrl = (photo?: string | null): string | null => {
  if (!photo || typeof photo !== 'string') return null;
  const trimmed = photo.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const apiBase = getApiBaseUrl();
  const rootOrigin = apiBase.replace(/\/api\/v1\/?$/, '');
  return `${rootOrigin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};
