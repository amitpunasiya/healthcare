import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api/client';
import { User } from '../types';
import {
  registerForPushNotifications,
  unregisterPushNotifications,
} from '../services/pushNotificationService';
import { disconnectSocket } from '../api/socket';

export interface SelectableAccount {
  id: string;
  role: string;
  email: string;
  fullName: string;
  carePulseId?: string;
}

export interface SendOtpResponse {
  success: boolean;
  message?: string;
  devOtp?: string;
}

export interface VerifyLoginOtpResponse {
  success: boolean;
  message?: string;
  requiresAccountSelection?: boolean;
  accountSelectionToken?: string;
  accounts?: SelectableAccount[];
}

export interface VerifyRegisterPhoneOtpResponse {
  success: boolean;
  message?: string;
  phoneVerificationToken?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  sendLoginOtp: (phone: string, expectedRole?: string) => Promise<SendOtpResponse>;
  verifyLoginOtp: (params: {
    phone: string;
    otp?: string;
    accountId?: string;
    accountSelectionToken?: string;
    expectedRole?: string;
  }) => Promise<VerifyLoginOtpResponse>;
  sendRegisterPhoneOtp: (phone: string) => Promise<SendOtpResponse>;
  verifyRegisterPhoneOtp: (phone: string, otp: string) => Promise<VerifyRegisterPhoneOtpResponse>;
  register: (data: any) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const extractApiErrorMessage = (err: any, fallback: string): string => {
  const isNetwork =
    err.message?.includes('Network Error') ||
    err.code === 'ERR_NETWORK' ||
    err.code === 'ECONNABORTED' ||
    !err.response;

  const httpStatus = err.response?.status;
  const rawData = err.response?.data;
  const serverMessage =
    typeof rawData === 'object' && typeof rawData?.message === 'string' && rawData.message.trim()
      ? rawData.message.trim()
      : null;

  if (serverMessage) return serverMessage;
  if (isNetwork) return 'Cannot reach backend server. Check Wi-Fi / IP settings.';
  if (httpStatus === 503) return 'Server / Cloud tunnel is offline (503). Ensure backend is running.';
  if (httpStatus === 502 || httpStatus === 504) {
    return `Gateway error (${httpStatus}). Server is not responding.`;
  }
  if (httpStatus && httpStatus >= 500) {
    return `Internal server error (${httpStatus}). Please check backend logs.`;
  }
  if (httpStatus === 403) {
    return 'Account access restricted or pending verification.';
  }
  return fallback;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const normalizeUser = (raw: any): User => ({
    ...raw,
    role: String(raw?.role || '').toUpperCase().trim() as User['role'],
  });

  const persistSession = async (receivedToken: string, receivedUser: User) => {
    const cleanUser = normalizeUser(receivedUser);
    await AsyncStorage.setItem('@carepulse_token', receivedToken);
    await AsyncStorage.setItem('@carepulse_user', JSON.stringify(cleanUser));
    setToken(receivedToken);
    setUser(cleanUser);
    registerForPushNotifications().catch(() => {});
  };

  // Initialize session from AsyncStorage on app launch
  useEffect(() => {
    const loadStoredSession = async () => {
      try {
        const storedToken = await AsyncStorage.getItem('@carepulse_token');
        const storedUser = await AsyncStorage.getItem('@carepulse_user');

        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(normalizeUser(JSON.parse(storedUser)));
          try {
            const res = await api.get('/auth/me');
            if (res.data.success && res.data.user) {
              const freshUser = normalizeUser(res.data.user);
              setUser(freshUser);
              await AsyncStorage.setItem('@carepulse_user', JSON.stringify(freshUser));
              registerForPushNotifications().catch(() => {});
            }
          } catch (meErr: any) {
            if (meErr?.response?.status === 401) {
              await logout();
            }
          }
        }
      } catch (err) {
        console.log('[AUTH INIT] Failed to load stored session:', err);
      } finally {
        setLoading(false);
      }
    };

    loadStoredSession();
  }, []);

  const sendLoginOtp = async (phone: string, expectedRole?: string): Promise<SendOtpResponse> => {
    try {
      const res = await api.post('/auth/login/send-otp', {
        phone,
        expectedRole: expectedRole || undefined,
      });
      if (res.data?.success) {
        return {
          success: true,
          message: res.data.message || 'OTP sent via SMS',
          devOtp: __DEV__ ? res.data.devOtp : undefined,
        };
      }
      return { success: false, message: res.data?.message || 'Failed to send login OTP' };
    } catch (err: any) {
      return {
        success: false,
        message: extractApiErrorMessage(err, 'Failed to send login OTP. Please try again.'),
      };
    }
  };

  const verifyLoginOtp = async (params: {
    phone: string;
    otp?: string;
    accountId?: string;
    accountSelectionToken?: string;
    expectedRole?: string;
  }): Promise<VerifyLoginOtpResponse> => {
    try {
      const res = await api.post('/auth/login/verify-otp', params);
      if (res.data?.requiresAccountSelection) {
        return {
          success: true,
          requiresAccountSelection: true,
          accountSelectionToken: res.data.accountSelectionToken,
          accounts: res.data.accounts || [],
          message: res.data.message,
        };
      }

      if (res.data?.success && res.data?.token && res.data?.user) {
        await persistSession(res.data.token, res.data.user);
        return { success: true };
      }

      return { success: false, message: res.data?.message || 'OTP verification failed' };
    } catch (err: any) {
      return {
        success: false,
        message: extractApiErrorMessage(err, 'Invalid or expired OTP. Please try again.'),
      };
    }
  };

  const sendRegisterPhoneOtp = async (phone: string): Promise<SendOtpResponse> => {
    try {
      const res = await api.post('/auth/register/send-phone-otp', { phone });
      if (res.data?.success) {
        return {
          success: true,
          message: res.data.message || 'Verification OTP sent via SMS',
          devOtp: __DEV__ ? res.data.devOtp : undefined,
        };
      }
      return { success: false, message: res.data?.message || 'Failed to send SMS OTP' };
    } catch (err: any) {
      return {
        success: false,
        message: extractApiErrorMessage(err, 'Failed to send verification OTP.'),
      };
    }
  };

  const verifyRegisterPhoneOtp = async (
    phone: string,
    otp: string
  ): Promise<VerifyRegisterPhoneOtpResponse> => {
    try {
      const res = await api.post('/auth/register/verify-phone-otp', { phone, otp });
      if (res.data?.success && res.data?.phoneVerificationToken) {
        return {
          success: true,
          message: res.data.message || 'Mobile number verified',
          phoneVerificationToken: res.data.phoneVerificationToken,
        };
      }
      return { success: false, message: res.data?.message || 'Invalid verification OTP' };
    } catch (err: any) {
      return {
        success: false,
        message: extractApiErrorMessage(err, 'Invalid or expired OTP code.'),
      };
    }
  };

  const register = async (data: any) => {
    try {
      const endpoint =
        data.role === 'PROVIDER'
          ? '/auth/register/provider'
          : data.role === 'LAB'
          ? '/auth/register/lab'
          : '/auth/register/customer';

      const res = await api.post(endpoint, data);
      if (res.data?.success) {
        if (res.data.token && res.data.user) {
          await persistSession(res.data.token, res.data.user);
        }
        return { success: true, message: res.data.message };
      }
      return { success: false, message: res.data?.message || 'Registration failed' };
    } catch (err: any) {
      return {
        success: false,
        message: extractApiErrorMessage(
          err,
          'Registration failed. Please check your details and server connection.'
        ),
      };
    }
  };

  const logout = async () => {
    const currentUserId = user?.id;
    try {
      disconnectSocket();
      await unregisterPushNotifications().catch(() => {});
      const keysToRemove = ['@carepulse_token', '@carepulse_user'];
      if (currentUserId) {
        keysToRemove.push(`@carepulse_provider_availability_${currentUserId}`);
      }
      await AsyncStorage.multiRemove(keysToRemove);
    } catch (err) {
      console.log('[LOGOUT] Error clearing AsyncStorage:', err);
    } finally {
      setToken(null);
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data.success && res.data.user) {
        setUser(res.data.user);
        await AsyncStorage.setItem('@carepulse_user', JSON.stringify(res.data.user));
      }
    } catch (err) {
      console.log('[REFRESH USER] Failed to refresh profile:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        sendLoginOtp,
        verifyLoginOtp,
        sendRegisterPhoneOtp,
        verifyRegisterPhoneOtp,
        register,
        logout,
        refreshUser,
        setUser,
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
