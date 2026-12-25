/**
 * Pure URL resolution & connectivity helpers shared by Axios client, Socket.IO,
 * and automated Node unit tests (no React Native runtime dependencies).
 */

export const isHttpsUrl = (url?: string | null): boolean =>
  /^https:\/\//i.test((url || '').trim());

export const isUsableLanHost = (host?: string | null): host is string => {
  if (!host) return false;
  const clean = host.trim().toLowerCase();
  if (!clean) return false;
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '0.0.0.0') return false;
  // Expo Metro tunnel hosts proxy Metro (:8081) only, not the API Gateway port
  if (clean.endsWith('.exp.direct') || clean.endsWith('.exp.host') || clean.endsWith('.expo.dev')) {
    return false;
  }
  return true;
};

export const extractHostname = (raw?: string | null): string | null => {
  if (!raw || typeof raw !== 'string') return null;
  const withoutProto = raw.replace(/^[a-zA-Z]+:\/\//, '');
  const host = withoutProto.split('/')[0]?.split(':')[0];
  return host || null;
};

export interface NormalizeApiUrlOptions {
  isWeb: boolean;
  detectedHost: string;
  apiPort?: string;
}

/**
 * Normalizes a host, origin, or full endpoint into an /api/v1 base URL.
 */
export const normalizeApiUrl = (
  input: string | null | undefined,
  options: NormalizeApiUrlOptions
): string => {
  const port = (options.apiPort || '5000').trim() || '5000';
  let val = (input || '').trim();
  if (!val) {
    return options.isWeb
      ? `http://localhost:${port}/api/v1`
      : `http://${options.detectedHost}:${port}/api/v1`;
  }
  if (!val.startsWith('http://') && !val.startsWith('https://')) {
    if (val.includes(':') || val.includes('loca.lt')) {
      val = val.includes('loca.lt') ? `https://${val}` : `http://${val}`;
    } else {
      val = `http://${val}:${port}`;
    }
  }
  val = val.replace(/\/+$/, '');
  if (!val.endsWith('/api/v1')) {
    val = `${val}/api/v1`;
  }
  return val;
};

export interface ResolutionCandidatesInput {
  configuredApiUrl?: string | null;
  savedUrl?: string | null;
  detectedHost: string;
  fallbackHost: string;
  cloudTunnelUrl?: string | null;
  apiPort?: string;
  isWeb: boolean;
}

/**
 * Builds an ordered, deduplicated list of candidate API base URLs.
 * Preserves explicit HTTPS production URLs exclusively without falling back to LAN IPs.
 */
export const buildResolutionCandidates = (input: ResolutionCandidatesInput): string[] => {
  const normOpts: NormalizeApiUrlOptions = {
    isWeb: input.isWeb,
    detectedHost: input.detectedHost,
    apiPort: input.apiPort,
  };
  const port = (input.apiPort || '5000').trim() || '5000';
  const configured = (input.configuredApiUrl || '').trim();

  if (configured) {
    const normalizedConfigured = normalizeApiUrl(configured, normOpts);
    if (isHttpsUrl(normalizedConfigured)) {
      return [normalizedConfigured];
    }
  }

  if (input.isWeb) {
    return [
      configured
        ? normalizeApiUrl(configured, normOpts)
        : `http://localhost:${port}/api/v1`,
    ];
  }

  const candidates: string[] = [];
  if (input.savedUrl && input.savedUrl.trim()) {
    candidates.push(normalizeApiUrl(input.savedUrl, normOpts));
  }
  if (configured) {
    candidates.push(normalizeApiUrl(configured, normOpts));
  }
  if (isUsableLanHost(input.detectedHost)) {
    candidates.push(`http://${input.detectedHost}:${port}/api/v1`);
  }
  if (isUsableLanHost(input.fallbackHost)) {
    candidates.push(`http://${input.fallbackHost}:${port}/api/v1`);
  }
  if (input.cloudTunnelUrl && input.cloudTunnelUrl.trim()) {
    candidates.push(normalizeApiUrl(input.cloudTunnelUrl, normOpts));
  }

  return Array.from(new Set(candidates));
};

export const deriveSocketServerUrl = (apiBaseUrl: string): string =>
  (apiBaseUrl || '').trim().replace(/\/api\/v1\/?$/, '');

export const isNetworkOrTimeoutError = (err: any): boolean =>
  Boolean(
    err &&
      (err.code === 'ERR_NETWORK' ||
        err.code === 'ECONNABORTED' ||
        err.message?.includes('Network Error') ||
        !err.response)
  );
