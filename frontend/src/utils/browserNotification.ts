/**
 * Browser Notification Utility for CarePulse Web Application
 * Safely requests permission and presents OS-level notifications when on background tabs.
 */

/**
 * Returns whether the browser supports native desktop/mobile notifications.
 */
export const isBrowserNotificationSupported = (): boolean => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

/**
 * Returns current Notification permission state.
 */
export const getBrowserNotificationPermission = (): NotificationPermission | 'unsupported' => {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
};

/**
 * Requests notification permission from user.
 * Resolves to boolean indicating if permission is granted.
 */
export const requestBrowserNotificationPermission = async (): Promise<boolean> => {
  if (!isBrowserNotificationSupported()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;

  try {
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch (err) {
    console.debug('[CarePulse Notification] Permission request error:', err);
    return false;
  }
};

/**
 * Displays OS-level desktop notification for incoming booking requests.
 * Only triggers if permission is granted.
 */
export const showBrowserBookingNotification = (booking: any): void => {
  if (!isBrowserNotificationSupported()) return;
  if (Notification.permission !== 'granted') return;

  try {
    const serviceName =
      booking.service?.name ||
      booking.serviceId?.name ||
      booking.serviceCategory?.name ||
      'Healthcare Specialist';

    const distance = booking.distanceKm !== null && booking.distanceKm !== undefined
      ? ` • ${booking.distanceKm} km away`
      : '';

    const fare = booking.totalAmount || booking.pricing?.totalAmount;
    const fareStr = fare ? ` • ₹${fare}` : '';

    const title = `🚨 New Booking Request: ${serviceName}`;
    const body = `Booking #${booking.bookingNumber || ''}${distance}${fareStr}\nOpen dashboard now to accept or view details.`;

    const options: any = {
      body,
      icon: '/favicon.ico',
      tag: `booking-request-${booking._id || booking.bookingId}`,
      renotify: false,
    };

    const notification = new Notification(title, options);

    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch (err) {
    console.debug('[CarePulse Notification] Error creating notification:', err);
  }
};
