import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

import activeTunnelConfig from './active_tunnel.json';

// Fallback LAN IP for physical device connection on same Wi-Fi
export const FALLBACK_SERVER_IP = process.env.EXPO_PUBLIC_SERVER_IP || '192.168.29.14';

// Optional cloud tunnel URL (set via EXPO_PUBLIC_TUNNEL_URL or active_tunnel.json when tunnel is active)
export const CLOUD_TUNNEL_URL = (
  process.env.EXPO_PUBLIC_TUNNEL_URL ||
  activeTunnelConfig?.url ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

const isUsableLanHost = (host?: string | null): host is string => {
  if (!host) return false;
  const clean = host.trim().toLowerCase();
  if (!clean) return false;
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '0.0.0.0') return false;
  // Ignore Expo Metro tunnel hosts since they only proxy Metro (8081), not backend (:5000)
  if (clean.endsWith('.exp.direct') || clean.endsWith('.exp.host') || clean.endsWith('.expo.dev')) {
    return false;
  }
  return true;
};

const extractHostname = (raw?: string | null): string | null => {
  if (!raw || typeof raw !== 'string') return null;
  const withoutProto = raw.replace(/^[a-zA-Z]+:\/\//, '');
  const host = withoutProto.split('/')[0]?.split(':')[0];
  return host || null;
};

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

/**
 * Normalizes input string into a valid API v1 base URL.
 */
export const normalizeApiUrl = (input?: string | null): string => {
  let val = (input || '').trim();
  if (!val) {
    return Platform.OS === 'web'
      ? 'http://localhost:5000/api/v1'
      : `http://${getAutoDetectedHost()}:5000/api/v1`;
  }
  if (!val.startsWith('http://') && !val.startsWith('https://')) {
    if (val.includes(':') || val.includes('loca.lt')) {
      val = val.includes('loca.lt') ? `https://${val}` : `http://${val}`;
    } else {
      val = `http://${val}:5000`;
    }
  }
  val = val.replace(/\/+$/, '');
  if (!val.endsWith('/api/v1')) {
    val = `${val}/api/v1`;
  }
  return val;
};

// Default to local LAN for physical mobile, localhost for web, with cloud tunnel failover
export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'web'
    ? 'http://localhost:5000/api/v1'
    : `http://${getAutoDetectedHost()}:5000/api/v1`);

let currentBaseUrl = DEFAULT_API_BASE_URL;

export const setApiBaseUrl = (url: string) => {
  const normalized = normalizeApiUrl(url);
  currentBaseUrl = normalized;
  api.defaults.baseURL = normalized;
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
  targetUrl?: string
): Promise<{ ok: boolean; message: string; latency?: number }> => {
  const urlToTest = targetUrl ? normalizeApiUrl(targetUrl) : currentBaseUrl;
  const rootUrl = urlToTest.replace(/\/api\/v1\/?$/, '');
  const healthEndpoint = `${rootUrl}/api/health`;
  const startTime = Date.now();

  try {
    const res = await axios.get(healthEndpoint, {
      timeout: 5000,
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
        timeout: 3000,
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

/**
 * Automatically tests and resolves the best available server URL.
 * 1. Checks detected Metro host
 * 2. Checks local Wi-Fi LAN IP
 * 3. Checks Cloud Tunnel
 */
export const autoResolveWorkingServerUrl = async (): Promise<string> => {
  const configuredProdUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configuredProdUrl) {
    const normalizedProd = normalizeApiUrl(configuredProdUrl);
    if (normalizedProd.startsWith('https://') || Platform.OS === 'web') {
      setApiBaseUrl(normalizedProd);
      return normalizedProd;
    }
  }

  if (Platform.OS === 'web') {
    const webUrl = configuredProdUrl ? normalizeApiUrl(configuredProdUrl) : 'http://localhost:5000/api/v1';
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
  const candidateUrls: string[] = [];
  if (savedUrl) candidateUrls.push(savedUrl);
  candidateUrls.push(`http://${detectedHost}:5000/api/v1`);
  candidateUrls.push(`http://${FALLBACK_SERVER_IP}:5000/api/v1`);
  if (CLOUD_TUNNEL_URL) {
    candidateUrls.push(normalizeApiUrl(CLOUD_TUNNEL_URL));
  }

  const uniqueCandidates = Array.from(new Set(candidateUrls));

  for (const candidate of uniqueCandidates) {
    try {
      const test = await testServerConnection(candidate);
      if (test.ok) {
        setApiBaseUrl(candidate);
        return candidate;
      }
    } catch (e) {
      // try next candidate
    }
  }

  // If none passed live check, default to best LAN IP
  const defaultUrl = `http://${detectedHost}:5000/api/v1`;
  setApiBaseUrl(defaultUrl);
  return defaultUrl;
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

    // Failover Case 1: LAN request failed due to Network Error / timeout -> try Cloud Tunnel ONLY if configured
    if (
      CLOUD_TUNNEL_URL &&
      originalRequest &&
      !originalRequest._retry &&
      (error.code === 'ERR_NETWORK' ||
        error.message?.includes('Network Error') ||
        error.code === 'ECONNABORTED' ||
        !error.response)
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
        !error.response ||
        error.code === 'ERR_NETWORK')
    ) {
      const isCloudTunnel =
        originalRequest.baseURL?.includes('loca.lt') ||
        originalRequest.url?.includes('loca.lt');

      if (isCloudTunnel) {
        originalRequest._retry = true;
        const lanUrl = `http://${getAutoDetectedHost()}:5000/api/v1`;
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

