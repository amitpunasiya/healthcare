import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';
import { User } from '../types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (token: string, user: User) => void;
  logout: () => Promise<void>;
  sendLoginOtp: (phone: string) => Promise<{ success: boolean; message: string; devOtp?: string; requiresAccountSelection?: boolean; accounts?: any[] }>;
  verifyLoginOtp: (phone: string, otp?: string, accountId?: string, accountSelectionToken?: string) => Promise<{ success: boolean; token?: string; user?: User; message: string; requiresAccountSelection?: boolean; accountSelectionToken?: string; accounts?: any[] }>;
  sendRegisterPhoneOtp: (phone: string) => Promise<{ success: boolean; message: string; devOtp?: string }>;
  verifyRegisterPhoneOtp: (phone: string, otp: string) => Promise<{ success: boolean; message: string; phoneVerificationToken: string }>;
  sendRegisterEmailOtp: (email: string) => Promise<{ success: boolean; message: string; devOtp?: string }>;
  verifyRegisterEmailOtp: (email: string, otp: string) => Promise<{ success: boolean; message: string; emailVerificationToken: string }>;
  refreshUser: () => Promise<void>;
  updateUser: (updatedFields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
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
        setUser(res.data.user);
        localStorage.setItem('user', JSON.stringify(res.data.user));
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

    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = (newToken: string, newUser: User) => {
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  };

  const logout = async () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.removeItem('pending_booking_state');
    setToken(null);
    setUser(null);
  };

  const sendLoginOtp = async (phone: string) => {
    const res = await api.post('/auth/login/send-otp', { phone });
    return res.data;
  };

  const verifyLoginOtp = async (phone: string, otp?: string, accountId?: string, accountSelectionToken?: string) => {
    const res = await api.post('/auth/login/verify-otp', { phone, otp, accountId, accountSelectionToken });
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
