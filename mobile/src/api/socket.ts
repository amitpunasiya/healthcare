import { io, Socket } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiBaseUrl, subscribeApiBaseUrlChange } from './client';
import { deriveSocketServerUrl } from './urlResolver';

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
let activeServerUrl = '';
let activeToken = '';
let shouldMaintainConnection = false;
let currentStatus: SocketConnectionStatus = 'DISCONNECTED';
const statusListeners = new Set<(status: SocketConnectionStatus) => void>();
const instanceListeners = new Set<(socket: Socket) => void>();

export const getSocketServerUrl = (): string => deriveSocketServerUrl(getApiBaseUrl());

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

export const subscribeSocketInstance = (listener: (socket: Socket) => void): (() => void) => {
  instanceListeners.add(listener);
  if (socketInstance) {
    try {
      listener(socketInstance);
    } catch (e) {
      // ignore
    }
  }
  return () => {
    instanceListeners.delete(listener);
  };
};

// Keep Socket.IO synchronized whenever API URL resolution/failover picks a new backend target
subscribeApiBaseUrlChange((newApiUrl) => {
  const nextServerUrl = deriveSocketServerUrl(newApiUrl);
  if (shouldMaintainConnection && nextServerUrl && nextServerUrl !== activeServerUrl) {
    void connectSocket();
  }
});

/**
 * Initializes and connects the Socket.IO client instance with auth token.
 */
export const connectSocket = async (tokenOverride?: string): Promise<Socket> => {
  shouldMaintainConnection = true;
  const resolvedToken = (tokenOverride ?? (await AsyncStorage.getItem('@carepulse_token'))) || '';
  const serverUrl = getSocketServerUrl();

  if (
    socketInstance &&
    activeServerUrl === serverUrl &&
    activeToken === resolvedToken &&
    (socketInstance.connected || socketInstance.active)
  ) {
    return socketInstance;
  }

  setStatus('CONNECTING');

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  activeServerUrl = serverUrl;
  activeToken = resolvedToken;

  socketInstance = io(serverUrl, {
    transports: ['polling', 'websocket'],
    auth: { token: resolvedToken },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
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

  instanceListeners.forEach((listener) => {
    try {
      if (socketInstance) listener(socketInstance);
    } catch (e) {
      // ignore
    }
  });

  return socketInstance;
};

export const disconnectSocket = () => {
  shouldMaintainConnection = false;
  activeServerUrl = '';
  activeToken = '';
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
