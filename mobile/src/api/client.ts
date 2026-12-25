import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

import activeTunnelConfig from './active_tunnel.json';
import {
  buildResolutionCandidates,
  extractHostname,
  isHttpsUrl,
  isNetworkOrTimeoutError,
  isUsableLanHost,
  normalizeApiUrl as normalizeApiUrlWithOptions,
} from './urlResolver';

export { isNetworkOrTimeoutError };

export const DEFAULT_API_PORT = (process.env.EXPO_PUBLIC_API_PORT || '5000').trim() || '5000';
const CONFIGURED_API_URL = (process.env.EXPO_PUBLIC_API_URL || '').trim();
export const IS_HTTPS_CONFIGURED_API = isHttpsUrl(CONFIGURED_API_URL);

// Fallback LAN IP for physical device development when Metro hostUri is unavailable or via Expo tunnel
export const FALLBACK_SERVER_IP = (process.env.EXPO_PUBLIC_SERVER_IP || '192.168.29.14').trim();

// Optional cloud tunnel URL (set via EXPO_PUBLIC_TUNNEL_URL or active_tunnel.json when tunnel is active)
export const CLOUD_TUNNEL_URL = (
  process.env.EXPO_PUBLIC_TUNNEL_URL ||
  activeTunnelConfig?.url ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

/**
 * Automatically extracts the Metro bundler host IP that Expo Go used to load the app.
 * - Web development: preserves 'localhost' so browser dev never breaks.
 * - Physical device (Android / iOS): extracts host from Expo Constants / Metro scriptURL
 *   or falls back to the configured PC LAN IPv4.
 */
export const getAutoDetectedHost = (): string => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return window.location.hostname;
    }
    return 'localhost';
  }

  try {
    const expoCandidates = [
      Constants.expoConfig?.hostUri,
      (Constants as any).expoGoConfig?.debuggerHost,
      (Constants as any).manifest2?.extra?.expoGo?.debuggerHost,
      (Constants as any).manifest?.debuggerHost,
      NativeModules?.SourceCode?.scriptURL,
    ];

    for (const raw of expoCandidates) {
      const host = extractHostname(raw);
      if (isUsableLanHost(host)) {
        return host;
      }
    }
  } catch (e) {
    // ignore host detection error and use fallback LAN IP
  }

  return FALLBACK_SERVER_IP;
};

export const normalizeApiUrl = (input?: string | null): string =>
  normalizeApiUrlWithOptions(input, {
    isWeb: Platform.OS === 'web',
    detectedHost: getAutoDetectedHost(),
    apiPort: DEFAULT_API_PORT,
  });

// Default to configured API URL (production HTTPS or dev LAN), or detected Metro host on port DEFAULT_API_PORT
export const DEFAULT_API_BASE_URL =
  CONFIGURED_API_URL
    ? normalizeApiUrl(CONFIGURED_API_URL)
    : Platform.OS === 'web'
      ? `http://localhost:${DEFAULT_API_PORT}/api/v1`
      : `http://${getAutoDetectedHost()}:${DEFAULT_API_PORT}/api/v1`;

let currentBaseUrl = DEFAULT_API_BASE_URL;
const baseUrlListeners = new Set<(newUrl: string) => void>();

export const subscribeApiBaseUrlChange = (listener: (newUrl: string) => void): (() => void) => {
  baseUrlListeners.add(listener);
  return () => {
    baseUrlListeners.delete(listener);
  };
};

export const setApiBaseUrl = (url: string) => {
  const normalized = normalizeApiUrl(url);
  const changed = normalized !== currentBaseUrl;
  currentBaseUrl = normalized;
  api.defaults.baseURL = normalized;
  if (changed) {
    baseUrlListeners.forEach((listener) => {
      try {
        listener(normalized);
      } catch (e) {
        // ignore listener failure
      }
    });
  }
};

export const getApiBaseUrl = () => currentBaseUrl;

export const getSavedServerTarget = async (): Promise<string> => {
  try {
    const saved = await AsyncStorage.getItem('@carepulse_server_ip');
    if (saved && saved.trim()) {
      return saved.trim();
    }
  } catch (e) {
    // ignore
  }
  return getAutoDetectedHost();
};

export const saveServerTarget = async (target: string): Promise<string> => {
  const trimmed = target.trim();
  await AsyncStorage.setItem('@carepulse_server_ip', trimmed);
  const normalized = normalizeApiUrl(trimmed);
  setApiBaseUrl(normalized);
  return normalized;
};

export const resetServerTargetToDefault = async (): Promise<string> => {
  await AsyncStorage.removeItem('@carepulse_server_ip');
  return autoResolveWorkingServerUrl();
};

export const testServerConnection = async (
  targetUrl?: string,
  timeoutMs = 5000
): Promise<{ ok: boolean; message: string; latency?: number }> => {
  const urlToTest = targetUrl ? normalizeApiUrl(targetUrl) : currentBaseUrl;
  const rootUrl = urlToTest.replace(/\/api\/v1\/?$/, '');
  const healthEndpoint = `${rootUrl}/api/health`;
  const startTime = Date.now();

  try {
    const res = await axios.get(healthEndpoint, {
      timeout: timeoutMs,
      headers: {
        'bypass-tunnel-reminder': 'true',
      },
    });
    const latency = Date.now() - startTime;
    // Check for valid JSON response and healthy status
    if (res.status === 200 && (res.data?.status === 'ok' || typeof res.data === 'object')) {
      return { ok: true, message: `Connected (${latency}ms)`, latency };
    }
    return { ok: false, message: `Server HTTP ${res.status}` };
  } catch (err: any) {
    const status = err?.response?.status;
    const bodyStr = typeof err?.response?.data === 'string' ? err.response.data : '';

    // If localtunnel or proxy returned 503 Tunnel Unavailable
    if (status === 503 || bodyStr.includes('Tunnel Unavailable')) {
      return { ok: false, message: 'Cloud tunnel offline (503)' };
    }
    if (status === 502 || status === 504) {
      return { ok: false, message: `Gateway timeout / offline (${status})` };
    }
    if (status && status >= 500) {
      return { ok: false, message: `Server error (${status})` };
    }

    try {
      const apiRes = await axios.get(urlToTest, {
        timeout: Math.min(timeoutMs, 3000),
        headers: { 'bypass-tunnel-reminder': 'true' },
      });
      if (apiRes.status >= 200 && apiRes.status < 400) {
        return { ok: true, message: `Connected (${Date.now() - startTime}ms)` };
      }
      return { ok: false, message: `Server HTTP ${apiRes.status}` };
    } catch (innerErr: any) {
      const innerStatus = innerErr?.response?.status;
      const innerData = innerErr?.response?.data;
      if (innerStatus && innerStatus >= 200 && innerStatus < 500 && innerStatus !== 404 && typeof innerData === 'object') {
        return { ok: true, message: `Server reachable (${innerStatus})` };
      }
      if (innerStatus === 503) {
        return { ok: false, message: 'Tunnel Offline (503)' };
      }
      return {
        ok: false,
        message:
          err.code === 'ECONNABORTED'
            ? 'Connection timed out'
            : err.message?.includes('Network Error') || err.code === 'ERR_NETWORK'
            ? 'Network Unreachable'
            : err.message || 'Connection failed',
      };
    }
  }
};

let resolveInFlight: Promise<string> | null = null;

/**
 * Automatically tests and resolves the best available server URL.
 * Preserves HTTPS production builds without probing LAN IPs.
 */
export const autoResolveWorkingServerUrl = async (): Promise<string> => {
  if (resolveInFlight) {
    return resolveInFlight;
  }

  resolveInFlight = (async () => {
    if (IS_HTTPS_CONFIGURED_API) {
      const normalizedProd = normalizeApiUrl(CONFIGURED_API_URL);
      setApiBaseUrl(normalizedProd);
      return normalizedProd;
    }

    if (Platform.OS === 'web') {
      const webUrl = CONFIGURED_API_URL
        ? normalizeApiUrl(CONFIGURED_API_URL)
        : `http://localhost:${DEFAULT_API_PORT}/api/v1`;
      setApiBaseUrl(webUrl);
      return webUrl;
    }

    let savedUrl: string | null = null;
    try {
      const saved = await AsyncStorage.getItem('@carepulse_server_ip');
      if (saved && saved.trim()) {
        savedUrl = normalizeApiUrl(saved.trim());
      }
    } catch (e) {
      // ignore storage read failure
    }

    const detectedHost = getAutoDetectedHost();
    const uniqueCandidates = buildResolutionCandidates({
      configuredApiUrl: CONFIGURED_API_URL,
      savedUrl,
      detectedHost,
      fallbackHost: FALLBACK_SERVER_IP,
      cloudTunnelUrl: CLOUD_TUNNEL_URL,
      apiPort: DEFAULT_API_PORT,
      isWeb: false,
    });

    for (const candidate of uniqueCandidates) {
      try {
        const test = await testServerConnection(candidate, 2500);
        if (test.ok) {
          setApiBaseUrl(candidate);
          return candidate;
        }
      } catch (e) {
        // try next candidate
      }
    }

    // If none passed live check, retain configured/detected LAN IP
    const defaultUrl = CONFIGURED_API_URL
      ? normalizeApiUrl(CONFIGURED_API_URL)
      : `http://${detectedHost}:${DEFAULT_API_PORT}/api/v1`;
    setApiBaseUrl(defaultUrl);
    return defaultUrl;
  })();

  try {
    return await resolveInFlight;
  } finally {
    resolveInFlight = null;
  }
};

/**
 * Executes an async request function and, on a network/timeout failure in non-HTTPS dev mode,
 * waits for server URL resolution once before retrying the request.
 */
export const withServerAutoResolveRetry = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (err) {
    if (!IS_HTTPS_CONFIGURED_API && Platform.OS !== 'web' && isNetworkOrTimeoutError(err)) {
      await autoResolveWorkingServerUrl();
      return operation();
    }
    throw err;
  }
};

const api = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'bypass-tunnel-reminder': 'true',
  },
});

api.interceptors.request.use(
  async (config) => {
    try {
      config.baseURL = currentBaseUrl;

      const token = await AsyncStorage.getItem('@carepulse_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      config.headers['bypass-tunnel-reminder'] = 'true';
    } catch (e) {
      console.log('[API Interceptor] Error setting baseURL / token:', e);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Auto-resolve failover (development/LAN only): if active URL failed due to network error,
    // probe candidate LAN/saved/configured endpoints once and retry only if a working alternate is found.
    if (
      !IS_HTTPS_CONFIGURED_API &&
      Platform.OS !== 'web' &&
      originalRequest &&
      !originalRequest._autoResolvedRetry &&
      isNetworkOrTimeoutError(error)
    ) {
      originalRequest._autoResolvedRetry = true;
      const failedBaseUrl = originalRequest.baseURL || currentBaseUrl;
      const resolvedUrl = await autoResolveWorkingServerUrl();
      if (resolvedUrl && resolvedUrl !== failedBaseUrl) {
        originalRequest.baseURL = resolvedUrl;
        return api(originalRequest);
      }
    }

    // Failover Case 1: LAN request failed due to Network Error / timeout -> try Cloud Tunnel ONLY if configured
    if (
      CLOUD_TUNNEL_URL &&
      originalRequest &&
      !originalRequest._retry &&
      isNetworkOrTimeoutError(error)
    ) {
      if (!originalRequest.baseURL?.includes('loca.lt') && !originalRequest.url?.includes('loca.lt')) {
        originalRequest._retry = true;
        const fallbackUrl = normalizeApiUrl(CLOUD_TUNNEL_URL);
        console.log('[API Auto-Failover] LAN unreachable, probing Cloud Tunnel:', fallbackUrl);
        originalRequest.baseURL = fallbackUrl;
        originalRequest.headers['bypass-tunnel-reminder'] = 'true';
        try {
          const retryResponse = await axios(originalRequest);
          setApiBaseUrl(fallbackUrl);
          return retryResponse;
        } catch (retryError) {
          return Promise.reject(error);
        }
      }
    }

    // Failover Case 2: Cloud Tunnel returned 503 / 502 / 504 / network error -> fallback to detected LAN IP
    if (
      originalRequest &&
      !originalRequest._retry &&
      (error.response?.status === 503 ||
        error.response?.status === 502 ||
        error.response?.status === 504 ||
        isNetworkOrTimeoutError(error))
    ) {
      const isCloudTunnel =
        originalRequest.baseURL?.includes('loca.lt') ||
        originalRequest.url?.includes('loca.lt');

      if (isCloudTunnel) {
        originalRequest._retry = true;
        const lanUrl = `http://${getAutoDetectedHost()}:${DEFAULT_API_PORT}/api/v1`;
        console.log('[API Auto-Failover] Cloud tunnel error, falling back to LAN:', lanUrl);
        originalRequest.baseURL = lanUrl;
        try {
          const retryResponse = await axios(originalRequest);
          setApiBaseUrl(lanUrl);
          return retryResponse;
        } catch (retryError) {
          return Promise.reject(retryError);
        }
      }
    }

    if (error.response && error.response.status === 401) {
      await AsyncStorage.removeItem('@carepulse_token');
      await AsyncStorage.removeItem('@carepulse_user');
    }
    return Promise.reject(error);
  }
);

// Trigger initial async resolution
autoResolveWorkingServerUrl().catch(() => {});

export interface UploadDocumentResponse {
  success: boolean;
  message?: string;
  document?: {
    docId: string;
    originalName: string;
    mimeType: string;
    size: number;
    documentType: string;
    url?: string;
  };
}

export const uploadDocument = async (
  uri: string,
  fileName: string,
  mimeType: string,
  documentType: string,
  onProgress?: (progress: number) => void
): Promise<UploadDocumentResponse> => {
  const formData = new FormData();
  formData.append('document', {
    uri,
    name: fileName,
    type: mimeType,
  } as any);
  formData.append('documentType', documentType);

  const res = await api.post<UploadDocumentResponse>('/documents/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(percent);
      }
    },
  });

  return res.data;
};

export default api;

