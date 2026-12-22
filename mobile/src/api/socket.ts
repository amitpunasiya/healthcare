import { io, Socket } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl } from './client';

export type SocketConnectionStatus = 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';

export interface LocationPayload {
  bookingId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  timestamp?: string;
}

let socketInstance: Socket | null = null;
let currentStatus: SocketConnectionStatus = 'DISCONNECTED';
const statusListeners = new Set<(status: SocketConnectionStatus) => void>();

export const getSocketServerUrl = (): string => {
  const apiUrl = getApiBaseUrl();
  return apiUrl.replace(/\/api\/v1\/?$/, '');
};

export const getSocketStatus = (): SocketConnectionStatus => currentStatus;

const setStatus = (status: SocketConnectionStatus) => {
  currentStatus = status;
  statusListeners.forEach((listener) => {
    try {
      listener(status);
    } catch (e) {
      // ignore
    }
  });
};

export const subscribeSocketStatus = (listener: (status: SocketConnectionStatus) => void): (() => void) => {
  statusListeners.add(listener);
  listener(currentStatus);
  return () => {
    statusListeners.delete(listener);
  };
};

/**
 * Initializes and connects the Socket.IO client instance with auth token.
 */
export const connectSocket = async (tokenOverride?: string): Promise<Socket> => {
  if (socketInstance?.connected) {
    return socketInstance;
  }

  const token = tokenOverride || (await AsyncStorage.getItem('@carepulse_token'));
  const serverUrl = getSocketServerUrl();

  setStatus('CONNECTING');

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  socketInstance = io(serverUrl, {
    transports: ['polling', 'websocket'],
    auth: { token: token || '' },
    reconnection: true,
    reconnectionAttempts: 15,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
  });

  socketInstance.on('connect', () => {
    console.log('[Socket.IO Mobile] Connected to server:', serverUrl);
    setStatus('CONNECTED');
  });

  socketInstance.on('disconnect', (reason) => {
    console.log('[Socket.IO Mobile] Disconnected:', reason);
    setStatus(reason === 'io server disconnect' ? 'DISCONNECTED' : 'RECONNECTING');
  });

  socketInstance.on('connect_error', (err) => {
    console.log('[Socket.IO Mobile] Reconnecting (backend unreachable):', err.message);
    setStatus('RECONNECTING');
  });

  socketInstance.on('reconnect_attempt', () => {
    setStatus('RECONNECTING');
  });

  return socketInstance;
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  setStatus('DISCONNECTED');
};

export const getSocket = (): Socket | null => socketInstance;

/**
 * Joins real-time booking room
 */
export const joinBookingRoom = (
  bookingId: string,
  callback?: (response: any) => void
) => {
  if (!socketInstance) {
    connectSocket().then((s) => {
      s.emit('join:booking', { bookingId }, callback);
    });
    return;
  }
  socketInstance.emit('join:booking', { bookingId }, callback);
};

/**
 * Leaves real-time booking room
 */
export const leaveBookingRoom = (bookingId: string) => {
  if (socketInstance) {
    socketInstance.emit('leave:booking', { bookingId });
  }
};

/**
 * Emits live location update via socket
 */
export const emitLocationUpdate = (
  data: LocationPayload,
  callback?: (response: any) => void
) => {
  if (socketInstance && socketInstance.connected) {
    socketInstance.emit('location:update', data, callback);
  }
};
