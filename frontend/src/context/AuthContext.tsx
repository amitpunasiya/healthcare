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

const readStoredUser = (): User | null => {
  try {
    const stored = localStorage.getItem('user');
    return stored ? normalizeUserRole(JSON.parse(stored)) : null;
  } catch {
    return null;
  }
};

const pickUsefulName = (...values: unknown[]): string | undefined => {
  for (const val of values) {
    if (typeof val !== 'string') continue;
    const trimmed = val.trim();
    if (!trimmed) continue;
    if (trimmed.toLowerCase() === 'customer' || trimmed.toLowerCase() === 'user') continue;
    return trimmed;
  }
  return undefined;
};

async function hydrateUserProfile(baseUser: User): Promise<User> {
  const role = String(baseUser.role || '').toUpperCase().trim();
  try {
    if (role === 'CUSTOMER') {
      const res = await api.get('/auth/customer-profile');
      const profile = res.data?.profile;
      const fetchedName = pickUsefulName(
        profile?.fullName,
        profile ? res.data?.user?.fullName : undefined,
        baseUser.fullName
      );
      const fetchedPhoto = profile?.photo || res.data?.user?.photo || baseUser.photo;
      return {
        ...baseUser,
        ...(fetchedName ? { fullName: fetchedName } : {}),
        ...(fetchedPhoto ? { photo: fetchedPhoto } : {}),
        ...(profile ? { profile: { ...(baseUser.profile || {}), ...profile } } : {}),
      };
    }

    if (role === 'PROVIDER') {
      const res = await api.get('/providers/me');
      const profile = res.data?.profile;
      const fetchedName = pickUsefulName(profile?.fullName, baseUser.fullName);
      const fetchedPhoto =
        profile?.photo ||
        (profile?.profilePhotoDocId
          ? `/api/v1/documents/profile-photo/${profile.profilePhotoDocId}`
          : undefined) ||
        baseUser.photo;
      return {
        ...baseUser,
        ...(fetchedName ? { fullName: fetchedName } : {}),
        ...(fetchedPhoto ? { photo: fetchedPhoto } : {}),
        ...(profile ? { profile: { ...(baseUser.profile || {}), ...profile } } : {}),
      };
    }

    if (role === 'LAB') {
      const res = await api.get('/owner/profile');
      const lab = res.data?.lab;
      const personal = res.data?.personalInfo;
      const fetchedName = pickUsefulName(
        personal?.ownerFullName,
        lab?.ownerFullName,
        lab?.contactPerson,
        lab?.labName,
        baseUser.fullName
      );
      const fetchedPhoto = personal?.ownerPhoto || lab?.ownerPhoto || baseUser.photo;
      return {
        ...baseUser,
        ...(fetchedName ? { fullName: fetchedName } : {}),
        ...(lab?.labName ? { labName: lab.labName } : {}),
        ...(fetchedPhoto ? { photo: fetchedPhoto } : {}),
        ...(lab ? { profile: { ...(baseUser.profile || {}), ...lab, ownerPhoto: fetchedPhoto } } : {}),
      };
    }

    if (role === 'LAB_EMPLOYEE') {
      const res = await api.get('/employee/profile');
      const employee = res.data?.employee;
      const personal = res.data?.personalInfo;
      const fetchedName = pickUsefulName(personal?.fullName, employee?.fullName, baseUser.fullName);
      const fetchedPhoto = personal?.photo || employee?.photo || baseUser.photo;
      return {
        ...baseUser,
        ...(fetchedName ? { fullName: fetchedName } : {}),
        ...(fetchedPhoto ? { photo: fetchedPhoto } : {}),
        ...(employee ? { profile: { ...(baseUser.profile || {}), ...employee, photo: fetchedPhoto } } : {}),
      };
    }

    if (role === 'CLINIC') {
      const res = await api.get('/clinics/me');
      const clinic = res.data?.clinic || res.data?.profile;
      const fetchedName = pickUsefulName(clinic?.clinicName, clinic?.ownerContactPerson, baseUser.fullName);
      const fetchedPhoto = (Array.isArray(clinic?.photos) && clinic.photos[0]) || baseUser.photo;
      return {
        ...baseUser,
        ...(fetchedName ? { fullName: fetchedName, clinicName: clinic?.clinicName || fetchedName } : {}),
        ...(fetchedPhoto ? { photo: fetchedPhoto } : {}),
        ...(clinic ? { profile: { ...(baseUser.profile || {}), ...clinic, photo: fetchedPhoto } } : {}),
      };
    }
  } catch {
    // Non-blocking: keep base identity user if directory profile is not yet available
  }
  return baseUser;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => readStoredUser());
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
        const cached = readStoredUser();
        const preservedUser: User =
          cached && cached.id === cleanUser.id
            ? {
                ...cleanUser,
                fullName: pickUsefulName(cleanUser.fullName, cached.fullName),
                photo: cleanUser.photo || cached.photo,
                labName: cleanUser.labName || cached.labName,
                clinicName: cleanUser.clinicName || cached.clinicName,
                profile: cleanUser.profile || cached.profile,
              }
            : cleanUser;

        const enriched = await hydrateUserProfile(preservedUser);
        if (localStorage.getItem('token') === currentToken) {
          setUser(enriched);
          localStorage.setItem('user', JSON.stringify(enriched));
        }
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

    void hydrateUserProfile(cleanUser).then((enriched) => {
      if (localStorage.getItem('token') === newToken) {
        setUser((prev) => {
          const merged: User = {
            ...(prev && prev.id === enriched.id ? prev : enriched),
            ...enriched,
            fullName: pickUsefulName(enriched.fullName, prev?.fullName, cleanUser.fullName),
            photo: enriched.photo || prev?.photo || cleanUser.photo,
            profile: enriched.profile || prev?.profile || cleanUser.profile,
          };
          localStorage.setItem('user', JSON.stringify(merged));
          return merged;
        });
      }
    });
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
