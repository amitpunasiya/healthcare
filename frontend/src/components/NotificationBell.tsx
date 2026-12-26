import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ExternalLink, Clock } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import api, { getApiBaseUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  enableWebPushNotifications,
  registerWebPushIfPermitted,
  subscribeForegroundWebPush,
} from '../services/webPushService';
import { Badge, Button, EmptyState } from './ui';

export interface NotificationItem {
  _id: string;
  userId: string;
  title: string;
  message: string;
  type?: string;
  data?: any;
  actionLabel?: string;
  actionUrl?: string;
  read: boolean;
  createdAt: string;
}

export const NotificationBell: React.FC = () => {
  const { user, token, refreshUser, updateUser } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  const fetchNotifications = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setLoadError(null);
      const res = await api.get('/notifications');
      if (res.data.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to fetch notifications:', err);
      setLoadError('Unable to load notifications right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token || !user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    fetchNotifications();
    registerWebPushIfPermitted().catch(() => {});

    let unsubscribeFcm: (() => void) | null = null;
    subscribeForegroundWebPush(() => {
      fetchNotifications();
    })
      .then((unsub) => {
        unsubscribeFcm = unsub;
      })
      .catch(() => {});

    const socketUrl = getApiBaseUrl().replace(/\/api(\/v1)?\/?$/, '');
    const socket: Socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('notification:new', (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev.filter((n) => n._id !== notif._id)]);
      setUnreadCount((prev) => prev + 1);

      if (notif?.type === 'ACCOUNT_VERIFIED' || notif?.type === 'ACCOUNT_REJECTED') {
        const liveStatus = notif.type === 'ACCOUNT_VERIFIED' ? 'VERIFIED' : 'REJECTED';
        updateUser({ verificationStatus: liveStatus as any });
        refreshUser().catch(() => {});
        window.dispatchEvent(new CustomEvent('vitlojas:verification-updated', { detail: { verificationStatus: liveStatus } }));
      }

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(notif.title, {
            body: notif.message,
            icon: '/favicon.ico',
          });
        } catch {
          // Ignore non-PWA runtime restrictions
        }
      }
    });

    socket.on('user:verification_updated', (payload: any) => {
      if (payload?.verificationStatus) {
        updateUser({
          verificationStatus: payload.verificationStatus,
          rejectionReason: payload.rejectionReason ?? undefined,
        });
      }
      refreshUser().catch(() => {});
      window.dispatchEvent(new CustomEvent('vitlojas:verification-updated', { detail: payload }));
    });

    return () => {
      if (unsubscribeFcm) unsubscribeFcm();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent | React.KeyboardEvent) => {
    if (e) e.stopPropagation();
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('[NotificationBell] Mark read error:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('[NotificationBell] Mark all read error:', err);
    }
  };

  const handleActionClick = (notif: NotificationItem) => {
    if (!notif.read) {
      handleMarkAsRead(notif._id);
    }
    setIsOpen(false);

    if (notif.actionUrl) {
      if (notif.actionUrl.startsWith('http')) {
        window.open(notif.actionUrl, '_blank', 'noopener,noreferrer');
      } else {
        navigate(notif.actionUrl);
      }
    }
  };

  const formatRelativeTime = (isoString: string) => {
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      if (diffSecs < 60) return 'Just now';
      const diffMins = Math.floor(diffSecs / 60);
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
      return new Date(isoString).toLocaleDateString();
    } catch {
      return '';
    }
  };

  const handleToggleOpen = () => {
    if (!isOpen && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default' || Notification.permission === 'granted') {
        enableWebPushNotifications().catch(() => {});
      }
    }
    setIsOpen((prev) => !prev);
  };

  if (!user) return null;

  return (
    <div ref={popoverRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title="Notifications"
        style={{
          position: 'relative',
          backgroundColor: isOpen ? 'var(--color-surface-subtle)' : 'transparent',
          border: '1px solid',
          borderColor: isOpen ? 'var(--color-border-strong)' : 'transparent',
          borderRadius: 'var(--radius-full)',
          width: 'var(--touch-min)',
          height: 'var(--touch-min)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          color: 'var(--color-text-secondary)',
          transition: 'background-color var(--transition-fast), border-color var(--transition-fast)',
        }}
      >
        <Bell size={20} strokeWidth={2} color={unreadCount > 0 ? 'var(--color-primary)' : 'var(--color-text-secondary)'} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '2px',
              right: '2px',
              backgroundColor: 'var(--color-danger)',
              color: 'var(--color-text-inverse)',
              fontSize: 'var(--text-xs)',
              fontWeight: 700,
              minWidth: '18px',
              height: '18px',
              borderRadius: 'var(--radius-full)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
              border: '2px solid var(--color-surface)',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notifications"
          style={{
            position: 'absolute',
            top: 'calc(100% + var(--space-2))',
            right: 0,
            width: '360px',
            maxWidth: 'calc(100vw - 24px)',
            backgroundColor: 'var(--color-surface)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-md)',
            border: '1px solid var(--color-border)',
            zIndex: 1000,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '480px',
          }}
        >
          <div
            style={{
              padding: 'var(--space-3) var(--space-4)',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'var(--color-surface-subtle)',
              gap: 'var(--space-2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--color-text)' }}>
                Notifications
              </span>
              {unreadCount > 0 && (
                <Badge variant="info" hideIcon>
                  {unreadCount} new
                </Badge>
              )}
            </div>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={handleMarkAllAsRead} leftIcon={<CheckCheck size={14} strokeWidth={2} />}>
                Mark all read
              </Button>
            )}
          </div>

          <div style={{ overflowY: 'auto', flex: 1, maxHeight: '380px' }}>
            {loading && notifications.length === 0 ? (
              <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                Loading notifications...
              </div>
            ) : loadError ? (
              <div style={{ padding: 'var(--space-4)' }}>
                <EmptyState
                  variant="error"
                  title="Could not load updates"
                  description={loadError}
                  actionLabel="Retry"
                  onAction={fetchNotifications}
                />
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ padding: 'var(--space-4)' }}>
                <EmptyState
                  variant="empty"
                  icon={<Bell size={22} strokeWidth={2} />}
                  title="No notifications yet"
                  description="Booking updates and alerts will appear here."
                />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {notifications.map((notif) => (
                  <div
                    key={notif._id}
                    style={{
                      padding: 'var(--space-3) var(--space-4)',
                      borderBottom: '1px solid var(--color-border)',
                      backgroundColor: notif.read ? 'var(--color-surface)' : 'var(--color-primary-light)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!notif.read) handleMarkAsRead(notif._id);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 'var(--space-1)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)', width: '100%' }}>
                        <span
                          style={{
                            fontWeight: notif.read ? 600 : 700,
                            fontSize: 'var(--text-sm)',
                            color: 'var(--color-text)',
                            lineHeight: 1.35,
                          }}
                        >
                          {!notif.read ? 'Unread: ' : ''}
                          {notif.title}
                        </span>
                        <span
                          style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--color-text-muted)',
                            whiteSpace: 'nowrap',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 'var(--space-1)',
                          }}
                        >
                          <Clock size={12} strokeWidth={2} aria-hidden="true" /> {formatRelativeTime(notif.createdAt)}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 'var(--text-sm)',
                          color: 'var(--color-text-secondary)',
                          lineHeight: 1.4,
                        }}
                      >
                        {notif.message}
                      </span>
                    </button>

                    {notif.actionLabel && notif.actionUrl && (
                      <div>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleActionClick(notif)}
                          rightIcon={<ExternalLink size={14} strokeWidth={2} />}
                        >
                          {notif.actionLabel}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
