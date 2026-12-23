/**
 * Resolves the Admin portal URL for the active deployment host so live logins
 * do not redirect to localhost:5174.
 */
export function getAdminPortalUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:5174';
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return `${window.location.protocol}//${host}:5174`;
  }
  const baseDomain = host.replace(/^www\./, '').replace(/^admin\./, '');
  return `https://admin.${baseDomain}`;
}
