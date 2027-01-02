import axios from 'axios';

export const getApiBaseUrl = () => {
  const viteEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined;
  if (viteEnv?.VITE_API_BASE_URL) {
    return viteEnv.VITE_API_BASE_URL;
  }
  if (viteEnv?.PROD) {
    return '/api/v1';
  }
  if (typeof window !== 'undefined' && window.location && window.location.hostname) {
    return `http://${window.location.hostname}:5000/api/v1`;
  }
  return 'http://localhost:5000/api/v1';
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise: Promise<string | null> | null = null;

async function silentRefreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${getApiBaseUrl()}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        const nextToken = res.data?.accessToken || res.data?.token;
        if (nextToken) {
          localStorage.setItem('token', nextToken);
          return nextToken as string;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const isAuthRefreshSkipPath = (url?: string) => {
  if (!url) return false;
  return /\/auth\/(login|register|refresh|logout)/i.test(url);
};

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !isAuthRefreshSkipPath(original.url)
    ) {
      original._retry = true;
      const refreshed = await silentRefreshAccessToken();
      if (refreshed) {
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${refreshed}`;
        return api(original);
      }
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
