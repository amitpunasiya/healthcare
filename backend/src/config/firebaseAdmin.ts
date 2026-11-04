import { initializeApp, getApps, cert, applicationDefault, App } from 'firebase-admin/app';
import { getAuth, Auth } from 'firebase-admin/auth';
import { getMessaging, Messaging } from 'firebase-admin/messaging';

let firebaseApp: App | null = null;
let firebaseAuth: Auth | null = null;
let firebaseMessaging: Messaging | null = null;
let isConfiguredWithServiceAccount = false;

export const initFirebaseAdmin = (): {
  app: App;
  auth: Auth;
  messaging: Messaging | null;
  hasCredentials: boolean;
} => {
  if (firebaseApp && firebaseAuth) {
    return {
      app: firebaseApp,
      auth: firebaseAuth,
      messaging: firebaseMessaging,
      hasCredentials: isConfiguredWithServiceAccount,
    };
  }

  const existingApps = getApps();
  if (existingApps.length > 0) {
    firebaseApp = existingApps[0];
    firebaseAuth = getAuth(firebaseApp);
    try {
      firebaseMessaging = getMessaging(firebaseApp);
    } catch {
      firebaseMessaging = null;
    }
    return {
      app: firebaseApp,
      auth: firebaseAuth,
      messaging: firebaseMessaging,
      hasCredentials: isConfiguredWithServiceAccount,
    };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (privateKey) {
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  if (projectId && clientEmail && privateKey) {
    try {
      firebaseApp = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
      isConfiguredWithServiceAccount = true;
      console.log('[Firebase Admin] Successfully initialized with service account credentials.');
    } catch (err: any) {
      console.error('[Firebase Admin] Initialization error:', err?.message);
    }
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    try {
      firebaseApp = initializeApp({
        credential: applicationDefault(),
      });
      isConfiguredWithServiceAccount = true;
      console.log('[Firebase Admin] Initialized with Google Application Default Credentials.');
    } catch (err: any) {
      console.error('[Firebase Admin] ADC initialization error:', err?.message);
    }
  }

  if (!firebaseApp) {
    console.warn(
      '[Firebase Admin] Notice: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY is not set. Initializing dev fallback.'
    );
    try {
      firebaseApp = initializeApp({
        projectId: projectId || 'carepulse-dev',
      });
    } catch (err: any) {
      console.error('[Firebase Admin] Dev fallback error:', err?.message);
    }
  }

  firebaseAuth = getAuth(firebaseApp!);
  try {
    firebaseMessaging = getMessaging(firebaseApp!);
  } catch (err: any) {
    console.warn('[Firebase Admin] Messaging initialization notice:', err?.message);
    firebaseMessaging = null;
  }

  return {
    app: firebaseApp!,
    auth: firebaseAuth,
    messaging: firebaseMessaging,
    hasCredentials: isConfiguredWithServiceAccount,
  };
};

const { app, auth, messaging, hasCredentials } = initFirebaseAdmin();
export { app, auth, messaging, hasCredentials };
export const hasFirebaseCredentials = (): boolean => isConfiguredWithServiceAccount;
export default auth;
