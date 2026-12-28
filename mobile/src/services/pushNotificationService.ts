import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api/client';

export const PUSH_TOKEN_STORAGE_KEY = '@carepulse_push_token';

// Configure how notifications appear when app is in FOREGROUND
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Configure Android notification channels
 */
export const setupNotificationChannels = async () => {
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('carepulse_default', {
        name: 'Vitlojas Alerts & Bookings',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0284c7',
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
      });

      await Notifications.setNotificationChannelAsync('carepulse_broadcasts', {
        name: 'Vitlojas Announcements',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
      });
    } catch (err) {
      console.warn('[PushNotification] Error creating notification channel:', err);
    }
  }
};

/**
 * Request notification permissions and register push token with backend
 */
export const registerForPushNotifications = async (): Promise<string | null> => {
  try {
    await setupNotificationChannels();

    if (!Device.isDevice) {
      console.log('[PushNotification] Must run on a physical device for remote push notifications');
      return null;
    }

    // 1. Check & Request Permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('[PushNotification] Notification permission was denied by user');
      return null;
    }

    // 2. Fetch Token: Try native device token (FCM / APNs) first, fallback to Expo push token
    let pushToken: string | null = null;
    let tokenType: 'FCM' | 'EXPO' = 'FCM';

    try {
      const deviceTokenResult = await Notifications.getDevicePushTokenAsync();
      if (deviceTokenResult && deviceTokenResult.data) {
        pushToken = deviceTokenResult.data;
        tokenType = 'FCM';
      }
    } catch (nativeErr: any) {
      // In Expo Go or when native FCM token isn't directly available, retrieve Expo push token
      try {
        const rawProjectId =
          Constants?.expoConfig?.extra?.eas?.projectId ??
          Constants?.easConfig?.projectId;
        const isUUID =
          typeof rawProjectId === 'string' &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawProjectId);
        const expoTokenResult = await Notifications.getExpoPushTokenAsync(
          isUUID ? { projectId: rawProjectId } : undefined
        );
        if (expoTokenResult && expoTokenResult.data) {
          pushToken = expoTokenResult.data;
          tokenType = 'EXPO';
        }
      } catch (expoErr: any) {
        console.warn('[PushNotification] Token acquisition notice:', expoErr?.message);
      }
    }

    if (!pushToken) {
      return null;
    }

    // 3. Register token with backend API securely
    try {
      const res = await api.post('/notifications/device-token', {
        token: pushToken,
        tokenType,
        platform: Platform.OS,
        deviceName: Device.modelName || `${Device.brand || ''} ${Device.osName || ''}`.trim(),
        appVersion: Constants.expoConfig?.version || '1.0.0',
      });

      if (res.data?.success) {
        await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, pushToken);
        console.log(`[PushNotification] Successfully registered ${tokenType} token with backend`);
      }
    } catch (apiErr: any) {
      console.warn('[PushNotification] Failed to register token with backend:', apiErr?.message);
    }

    return pushToken;
  } catch (error: any) {
    console.error('[PushNotification] Registration error:', error?.message);
    return null;
  }
};

/**
 * Unregister device token when user logs out
 */
export const unregisterPushNotifications = async (): Promise<void> => {
  try {
    const cachedToken = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
    if (cachedToken) {
      await api.delete('/notifications/device-token', {
        data: { token: cachedToken },
      });
      await AsyncStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
      console.log('[PushNotification] Unregistered device token on logout');
    }
  } catch (err: any) {
    console.warn('[PushNotification] Unregister error:', err?.message);
  }
};

/**
 * Setup listeners for foreground notifications and notification taps (deep linking)
 */
export const setupPushNotificationListeners = (
  onNotificationReceived?: (notification: Notifications.Notification) => void,
  onNotificationTapped?: (response: Notifications.NotificationResponse) => void
) => {
  // Listener 1: Foreground notification received
  const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
    console.log('[PushNotification] Foreground notification received:', notification.request.content.title);
    if (onNotificationReceived) {
      onNotificationReceived(notification);
    }
  });

  // Listener 2: User tapped / opened a notification
  const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    console.log('[PushNotification] Notification response tapped:', response.notification.request.content.title);
    if (onNotificationTapped) {
      onNotificationTapped(response);
    }
  });

  return () => {
    receivedSubscription.remove();
    responseSubscription.remove();
  };
};

/**
 * Present a real native system notification banner immediately
 */
export const showLocalNotification = async (
  title: string,
  body: string,
  data?: any
): Promise<void> => {
  try {
    await setupNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data || {},
        sound: 'default',
        badge: 1,
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: 'carepulse_default' }
          : null,
    });
  } catch (err: any) {
    console.warn('[PushNotification] Error scheduling notification banner:', err?.message);
  }
};
