import axios from 'axios';

export const getAdminApiBaseUrl = () => {
  const envMeta = (import.meta as any).env;
  if (envMeta && envMeta.VITE_API_BASE_URL) {
    return envMeta.VITE_API_BASE_URL;
  }
  if (envMeta && envMeta.PROD) {
    return '/api/v1';
  }
  if (typeof window !== 'undefined' && window.location && window.location.hostname) {
    return `http://${window.location.hostname}:5000/api/v1`;
  }
  return 'http://localhost:5000/api/v1';
};

const adminApi = axios.create({
  baseURL: getAdminApiBaseUrl(),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let adminRefreshPromise: Promise<string | null> | null = null;

async function silentRefreshAdminToken(): Promise<string | null> {
  if (!adminRefreshPromise) {
    adminRefreshPromise = axios
      .post(`${getAdminApiBaseUrl()}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        const nextToken = res.data?.accessToken || res.data?.token;
        if (nextToken) {
          localStorage.setItem('admin_token', nextToken);
          return nextToken as string;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        adminRefreshPromise = null;
      });
  }
  return adminRefreshPromise;
}

adminApi.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('admin_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

adminApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !/\/auth\/(login|refresh|logout)/i.test(original.url || '')
    ) {
      original._retry = true;
      const refreshed = await silentRefreshAdminToken();
      if (refreshed) {
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${refreshed}`;
        return adminApi(original);
      }
      localStorage.removeItem('admin_token');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('admin_unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export default adminApi;
