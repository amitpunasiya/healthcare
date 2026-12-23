import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ExternalLink, Clock, Sparkles } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import api, { getApiBaseUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  enableWebPushNotifications,
  registerWebPushIfPermitted,
  subscribeForegroundWebPush,
} from '../services/webPushService';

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
  const popoverRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  // Fetch notifications
  const fetchNotifications = async () => {
    if (!token) return;
    try {
      setLoading(true);
      const res = await api.get('/notifications');
      if (res.data.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('[NotificationBell] Failed to fetch notifications:', err);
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

    // Establish Socket.IO listener for real-time notification pushes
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

      // Web browser native notification if permitted
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(notif.title, {
            body: notif.message,
            icon: '/favicon.ico',
          });
        } catch {
          // Ignore service worker registration requirements if in non-PWA context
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

  // Close popover on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, read: true } : n))
      );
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
        window.open(notif.actionUrl, '_blank');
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

  // Ask for browser notification permission and register Web FCM token when user clicks bell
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
        aria-label="Notifications"
        style={{
          position: 'relative',
          background: isOpen ? '#f1f5f9' : 'transparent',
          border: '1px solid',
          borderColor: isOpen ? '#cbd5e1' : 'transparent',
          borderRadius: '50%',
          width: '38px',
          height: '38px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          color: '#334155',
          transition: 'all 0.15s ease',
        }}
        title="Notifications"
      >
        <Bell size={20} color={unreadCount > 0 ? '#0284c7' : '#475569'} />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-2px',
              right: '-2px',
              background: '#ef4444',
              color: '#ffffff',
              fontSize: '0.65rem',
              fontWeight: 800,
              minWidth: '18px',
              height: '18px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
              border: '2px solid #ffffff',
              boxShadow: '0 2px 5px rgba(239,68,68,0.4)',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '360px',
            maxWidth: 'calc(100vw - 24px)',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 20px 40px -15px rgba(0,0,0,0.2), 0 0 0 1px rgba(0,0,0,0.06)',
            zIndex: 1000,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '480px',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '0.85rem 1rem',
              borderBottom: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#fafafa',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
                Notifications
              </span>
              {unreadCount > 0 && (
                <span
                  style={{
                    backgroundColor: '#e0f2fe',
                    color: '#0369a1',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '0.1rem 0.5rem',
                    borderRadius: '999px',
                  }}
                >
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#0284c7',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  padding: '0.2rem 0.4rem',
                  borderRadius: '6px',
                }}
              >
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>

          {/* Notifications List */}
          <div style={{ overflowY: 'auto', flex: 1, maxHeight: '380px' }}>
            {loading && notifications.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                Loading updates...
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    backgroundColor: '#f8fafc',
                    color: '#94a3b8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 0.75rem',
                  }}
                >
                  <Sparkles size={20} />
                </div>
                <div style={{ fontWeight: 700, color: '#334155', fontSize: '0.9rem' }}>
                  All caught up!
                </div>
                <div style={{ color: '#94a3b8', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                  No new announcements or booking alerts right now.
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {notifications.map((notif) => (
                  <div
                    key={notif._id}
                    onClick={() => {
                      if (!notif.read) handleMarkAsRead(notif._id);
                    }}
                    style={{
                      padding: '0.85rem 1rem',
                      borderBottom: '1px solid #f8fafc',
                      backgroundColor: notif.read ? '#ffffff' : '#f0f9ff',
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease',
                      position: 'relative',
                    }}
                    onMouseEnter={(e) => {
                      if (notif.read) e.currentTarget.style.backgroundColor = '#f8fafc';
                    }}
                    onMouseLeave={(e) => {
                      if (notif.read) e.currentTarget.style.backgroundColor = '#ffffff';
                    }}
                  >
                    {!notif.read && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '1rem',
                          left: '0.4rem',
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          backgroundColor: '#0284c7',
                        }}
                      />
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                      <span
                        style={{
                          fontWeight: notif.read ? 600 : 750,
                          fontSize: '0.85rem',
                          color: notif.read ? '#334155' : '#0f172a',
                          lineHeight: 1.3,
                        }}
                      >
                        {notif.title}
                      </span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          color: '#94a3b8',
                          whiteSpace: 'nowrap',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                        }}
                      >
                        <Clock size={11} /> {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: '0.25rem 0 0 0',
                        fontSize: '0.78rem',
                        color: notif.read ? '#64748b' : '#334155',
                        lineHeight: 1.4,
                      }}
                    >
                      {notif.message}
                    </p>

                    {/* Action Button if destination specified */}
                    {notif.actionLabel && notif.actionUrl && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActionClick(notif);
                          }}
                          style={{
                            background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '0.35rem 0.65rem',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            boxShadow: '0 2px 4px rgba(2,132,199,0.2)',
                          }}
                        >
                          {notif.actionLabel}
                          <ExternalLink size={12} />
                        </button>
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
