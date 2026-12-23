import { getApp, getApps, initializeApp, FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage, Messaging, Unsubscribe } from 'firebase/messaging';
import api from '../api/client';

const WEB_PUSH_TOKEN_KEY = 'vitlojas_web_fcm_token';

interface WebPushPublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
}

let cachedConfig: WebPushPublicConfig | null = null;
let inFlightConfigPromise: Promise<WebPushPublicConfig | null> | null = null;
let inFlightRegistration: Promise<string | null> | null = null;

function readEnvWebPushConfig(): WebPushPublicConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const messagingSenderId = (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();
  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    apiKey,
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`).trim(),
    projectId,
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim(),
    messagingSenderId,
    appId,
    vapidKey,
  };
}

async function resolveWebPushConfig(): Promise<WebPushPublicConfig | null> {
  if (cachedConfig) return cachedConfig;

  const fromEnv = readEnvWebPushConfig();
  if (fromEnv) {
    cachedConfig = fromEnv;
    return fromEnv;
  }

  if (inFlightConfigPromise) return inFlightConfigPromise;
  inFlightConfigPromise = api
    .get('/notifications/web-push-config')
    .then((res) => {
      if (res.data?.enabled && res.data?.config?.apiKey && res.data?.config?.vapidKey) {
        cachedConfig = res.data.config as WebPushPublicConfig;
        return cachedConfig;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightConfigPromise = null;
    });

  return inFlightConfigPromise;
}

function isWebPushEnvironmentSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  return window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
}

async function getMessagingInstance(cfg: WebPushPublicConfig): Promise<Messaging | null> {
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  const app: FirebaseApp = getApps().length
    ? getApp()
    : initializeApp({
        apiKey: cfg.apiKey,
        authDomain: cfg.authDomain,
        projectId: cfg.projectId,
        storageBucket: cfg.storageBucket,
        messagingSenderId: cfg.messagingSenderId,
        appId: cfg.appId,
      });

  return getMessaging(app);
}

async function obtainAndSyncToken(): Promise<string | null> {
  if (!isWebPushEnvironmentSupported()) return null;
  if (Notification.permission !== 'granted') return null;

  const cfg = await resolveWebPushConfig();
  if (!cfg) return null;

  const messaging = await getMessagingInstance(cfg);
  if (!messaging) return null;

  let swReg = await navigator.serviceWorker.getRegistration('/');
  if (!swReg) {
    swReg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  await navigator.serviceWorker.ready;

  const fcmToken = await getToken(messaging, {
    vapidKey: cfg.vapidKey,
    serviceWorkerRegistration: swReg,
  });
  if (!fcmToken) return null;

  await api.post('/notifications/device-token', {
    token: fcmToken,
    tokenType: 'FCM',
    platform: 'web',
    deviceName: navigator.userAgent.slice(0, 80),
    appVersion: 'web-1.0',
  });

  localStorage.setItem(WEB_PUSH_TOKEN_KEY, fcmToken);
  return fcmToken;
}

/**
 * Registers the browser's FCM token quietly if Notification permission is already granted.
 */
export async function registerWebPushIfPermitted(): Promise<string | null> {
  if (!isWebPushEnvironmentSupported() || Notification.permission !== 'granted') {
    return null;
  }
  if (inFlightRegistration) return inFlightRegistration;
  inFlightRegistration = obtainAndSyncToken()
    .catch((err) => {
      console.debug('[Vitlojas WebPush] Token sync skipped:', err?.message || err);
      return null;
    })
    .finally(() => {
      inFlightRegistration = null;
    });
  return inFlightRegistration;
}

/**
 * Requests browser Notification permission (when default) and registers the Web FCM token.
 */
export async function enableWebPushNotifications(): Promise<string | null> {
  if (!isWebPushEnvironmentSupported()) return null;
  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
    if (permission !== 'granted') return null;
  } else if (Notification.permission !== 'granted') {
    return null;
  }
  return registerWebPushIfPermitted();
}

/**
 * Deactivates the stored Web FCM token in backend before clearing local auth session.
 */
export async function unregisterWebPushToken(): Promise<void> {
  try {
    const savedToken = localStorage.getItem(WEB_PUSH_TOKEN_KEY);
    if (savedToken && localStorage.getItem('token')) {
      await api.delete('/notifications/device-token', {
        data: { token: savedToken },
      });
    }
  } catch {
    // Non-blocking on logout
  } finally {
    try {
      localStorage.removeItem(WEB_PUSH_TOKEN_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * Subscribes to foreground FCM messages while a tab is active so UI lists stay fresh.
 */
export async function subscribeForegroundWebPush(onReceive: (payload: unknown) => void): Promise<Unsubscribe | null> {
  if (!isWebPushEnvironmentSupported() || Notification.permission !== 'granted') return null;
  const cfg = await resolveWebPushConfig();
  if (!cfg) return null;
  const messaging = await getMessagingInstance(cfg);
  if (!messaging) return null;

  return onMessage(messaging, (payload) => {
    onReceive(payload);
  });
}
