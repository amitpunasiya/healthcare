import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';
import { unregisterWebPushToken } from '../services/webPushService';
import { User } from '../types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (token: string, user: User) => void;
  logout: () => Promise<void>;
  sendLoginOtp: (phone: string, expectedRole?: string) => Promise<{ success: boolean; message: string; devOtp?: string; requiresAccountSelection?: boolean; accounts?: any[] }>;
  verifyLoginOtp: (phone: string, otp?: string, accountId?: string, accountSelectionToken?: string, expectedRole?: string) => Promise<{ success: boolean; token?: string; user?: User; message: string; requiresAccountSelection?: boolean; accountSelectionToken?: string; accounts?: any[] }>;
  sendRegisterPhoneOtp: (phone: string) => Promise<{ success: boolean; message: string; devOtp?: string }>;
  verifyRegisterPhoneOtp: (phone: string, otp: string) => Promise<{ success: boolean; message: string; phoneVerificationToken: string }>;
  sendRegisterEmailOtp: (email: string) => Promise<{ success: boolean; message: string; devOtp?: string }>;
  verifyRegisterEmailOtp: (email: string, otp: string) => Promise<{ success: boolean; message: string; emailVerificationToken: string }>;
  refreshUser: () => Promise<void>;
  updateUser: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const normalizeUserRole = (raw: any): User => ({
  ...raw,
  role: String(raw?.role || '').toUpperCase().trim() as User['role'],
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? normalizeUserRole(JSON.parse(stored)) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'));
  const [loading, setLoading] = useState<boolean>(true);

  const fetchCurrentUser = async () => {
    const currentToken = localStorage.getItem('token');
    if (!currentToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      if (res.data.success && res.data.user) {
        const cleanUser = normalizeUserRole(res.data.user);
        setUser(cleanUser);
        localStorage.setItem('user', JSON.stringify(cleanUser));
      }
    } catch (err: any) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        await logout();
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();

    let lastFocusSyncAt = 0;
    const syncOnFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusSyncAt < 8000) return;
      lastFocusSyncAt = now;
      if (localStorage.getItem('token')) {
        fetchCurrentUser();
      }
    };

    const handleLiveVerification = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.verificationStatus) {
        setUser((prev) => {
          if (!prev) return prev;
          const merged = {
            ...prev,
            verificationStatus: detail.verificationStatus,
            rejectionReason: detail.rejectionReason ?? prev.rejectionReason,
          };
          localStorage.setItem('user', JSON.stringify(merged));
          return merged;
        });
      }
      if (localStorage.getItem('token')) {
        fetchCurrentUser();
      }
    };

    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    window.addEventListener('focus', syncOnFocus);
    document.addEventListener('visibilitychange', syncOnFocus);
    window.addEventListener('vitlojas:verification-updated', handleLiveVerification);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
      window.removeEventListener('focus', syncOnFocus);
      document.removeEventListener('visibilitychange', syncOnFocus);
      window.removeEventListener('vitlojas:verification-updated', handleLiveVerification);
    };
  }, []);

  // Poll /auth/me while a partner account is still pending Admin verification
  useEffect(() => {
    if (!token || !user?.id) return;
    const status = String(user.verificationStatus || '').toUpperCase();
    if (status !== 'PENDING_VERIFICATION' && status !== 'PENDING') return;
    const timer = setInterval(() => {
      fetchCurrentUser();
    }, 10000);
    return () => clearInterval(timer);
  }, [token, user?.id, user?.verificationStatus]);

  const login = (newToken: string, newUser: User) => {
    const cleanUser = normalizeUserRole(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(cleanUser));
    setToken(newToken);
    setUser(cleanUser);
  };

  const logout = async () => {
    await unregisterWebPushToken();
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      // Clear user-specific cached entries without deleting unrelated device preferences
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (
          key.startsWith('provider_availability') ||
          key.startsWith('carepulse_provider_availability') ||
          key.startsWith('vitlojas_user_') ||
          key.startsWith('vitlojas_draft_') ||
          key.startsWith('carepulse_user_')
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));

      // Clear transient session state (pending booking state, drafts, etc.)
      sessionStorage.clear();

      // Clear any attached Authorization header on Axios defaults
      if (api.defaults?.headers?.common) {
        delete api.defaults.headers.common['Authorization'];
      }
    } catch {
      // ignore storage edge errors
    } finally {
      setToken(null);
      setUser(null);
    }
  };

  const sendLoginOtp = async (phone: string, expectedRole?: string) => {
    const res = await api.post('/auth/login/send-otp', { phone, expectedRole: expectedRole || undefined });
    return res.data;
  };

  const verifyLoginOtp = async (phone: string, otp?: string, accountId?: string, accountSelectionToken?: string, expectedRole?: string) => {
    const res = await api.post('/auth/login/verify-otp', { phone, otp, accountId, accountSelectionToken, expectedRole: expectedRole || undefined });
    if (res.data.success && res.data.token && res.data.user) {
      login(res.data.token, res.data.user);
    }
    return res.data;
  };

  const sendRegisterPhoneOtp = async (phone: string) => {
    const res = await api.post('/auth/register/send-phone-otp', { phone });
    return res.data;
  };

  const verifyRegisterPhoneOtp = async (phone: string, otp: string) => {
    const res = await api.post('/auth/register/verify-phone-otp', { phone, otp });
    return res.data;
  };

  const sendRegisterEmailOtp = async (email: string) => {
    const res = await api.post('/auth/register/send-email-otp', { email });
    return res.data;
  };

  const verifyRegisterEmailOtp = async (email: string, otp: string) => {
    const res = await api.post('/auth/register/verify-email-otp', { email, otp });
    return res.data;
  };

  const updateUser = (updatedFields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const merged = { ...prev, ...updatedFields };
      localStorage.setItem('user', JSON.stringify(merged));
      return merged;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        logout,
        sendLoginOtp,
        verifyLoginOtp,
        sendRegisterPhoneOtp,
        verifyRegisterPhoneOtp,
        sendRegisterEmailOtp,
        verifyRegisterEmailOtp,
        refreshUser: fetchCurrentUser,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
