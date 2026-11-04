import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { NotificationItem } from '../types';
import {
  Bell,
  CheckCheck,
  CalendarCheck,
  CreditCard,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Clock,
  ShieldCheck,
  Check,
} from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      if (res.data?.success && Array.isArray(res.data.notifications)) {
        setNotifications(res.data.notifications);
      }
    } catch (err) {
      console.warn('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/notifications');
      return;
    }
    fetchNotifications();
  }, [user, navigate]);

  const isItemRead = (item: NotificationItem) => Boolean(item.read ?? item.isRead);

  const handleMarkAsRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true, read: true } : n))
      );
    } catch (err) {
      console.warn('Failed to mark notification read:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    setMarkingAll(true);
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
    } catch (err) {
      console.warn('Failed to mark all read:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = (item: NotificationItem) => {
    if (!isItemRead(item)) {
      handleMarkAsRead(item._id);
    }

    if (item.bookingId) {
      navigate(`/booking-live/${item.bookingId}`);
    } else if (item.type.includes('COMPLAINT')) {
      navigate('/complaints');
    }
  };

  const getNotificationIcon = (type: string) => {
    if (type.includes('PAYMENT')) return <CreditCard size={18} color="#059669" />;
    if (type.includes('BOOKING') || type.includes('ACCEPTED')) return <CalendarCheck size={18} color="#0284c7" />;
    if (type.includes('COMPLAINT') || type.includes('SAFETY')) return <AlertTriangle size={18} color="#dc2626" />;
    return <Bell size={18} color="#64748b" />;
  };

  const unreadCount = notifications.filter((n) => !isItemRead(n)).length;

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
        <RefreshCw size={28} className="spin" color="var(--primary)" style={{ margin: '0 auto 0.75rem' }} />
        <p style={{ color: 'var(--text-muted)' }}>Loading notifications...</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ padding: '2.5rem 1.25rem', maxWidth: '780px' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              Notifications
            </h1>
            {unreadCount > 0 && (
              <span style={{ fontSize: '0.75rem', fontWeight: 800, backgroundColor: '#fee2e2', color: '#dc2626', padding: '0.15rem 0.55rem', borderRadius: '999px' }}>
                {unreadCount} Unread
              </span>
            )}
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Live updates on your service dispatches, OTP verifications, payments, and support tickets
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllAsRead}
            disabled={markingAll}
            className="btn btn-outline btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}
          >
            <CheckCheck size={15} /> {markingAll ? 'Marking...' : 'Mark All as Read'}
          </button>
        )}
      </div>

      {/* Notifications List */}
      {notifications.length === 0 ? (
        <div className="card" style={{ padding: '3.5rem 1.5rem', textAlign: 'center', borderRadius: '20px', border: '1px dashed var(--border)' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#f1f5f9', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <Bell size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            No Notifications
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: '360px', margin: '0 auto' }}>
            You are all caught up! New appointment updates and verification notices will appear here.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {notifications.map((item) => {
            const read = isItemRead(item);
            return (
              <div
                key={item._id}
                onClick={() => handleNotificationClick(item)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.85rem',
                  padding: '1.1rem 1.25rem',
                  borderRadius: '14px',
                  border: read ? '1px solid #e2e8f0' : '1.5px solid #bae6fd',
                  backgroundColor: read ? 'white' : '#f0f9ff',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: read ? 'none' : '0 2px 8px rgba(2, 132, 199, 0.08)',
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: read ? '#f1f5f9' : '#e0f2fe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '0.1rem',
                  }}
                >
                  {getNotificationIcon(item.type)}
                </div>

                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.2rem' }}>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: read ? 700 : 800, color: 'var(--text-main)', margin: 0 }}>
                      {item.title}
                    </h4>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      {new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} • {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <p style={{ fontSize: '0.85rem', color: '#475569', margin: '0 0 0.4rem', lineHeight: 1.45 }}>
                    {item.message}
                  </p>

                  {item.bookingId && (
                    <span style={{ fontSize: '0.75rem', color: '#0284c7', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      View Booking Details <ExternalLink size={12} />
                    </span>
                  )}
                </div>

                {!read && (
                  <div
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: '#0284c7',
                      marginTop: '0.45rem',
                      flexShrink: 0,
                    }}
                    title="Unread"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
export default NotificationsPage;
