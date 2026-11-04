import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { NotificationItem } from '../types';
import {
  Bell,
  CheckCheck,
  Calendar,
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  RotateCw,
  ExternalLink,
  ChevronRight,
  Info,
  Clock
} from 'lucide-react';

export const ProviderNotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'UNREAD' | 'BOOKINGS' | 'PAYMENTS' | 'ANNOUNCEMENTS'>('ALL');
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
      }
    } catch (err) {
      console.error('Failed to load notifications', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkAsRead = async (id: string, bookingId?: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true, read: true } : n))
      );
      if (bookingId) {
        navigate('/provider/bookings');
      }
    } catch (err) {
      console.error('Failed to mark notification read', err);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await api.patch('/notifications/read-all');
      if (res.data?.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
      }
    } catch (err) {
      console.error('Failed to mark all notifications read', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const getNotificationIcon = (type: string) => {
    const t = (type || '').toUpperCase();
    if (t.includes('BOOKING') || t.includes('REQUEST')) {
      return <Calendar size={18} color="#0284c7" />;
    }
    if (t.includes('PAYMENT') || t.includes('SETTLEMENT') || t.includes('EARNING')) {
      return <CreditCard size={18} color="#16a34a" />;
    }
    if (t.includes('VERIFICATION') || t.includes('DOCUMENT')) {
      return <ShieldCheck size={18} color="#0d9488" />;
    }
    if (t.includes('COMPLAINT') || t.includes('SAFETY') || t.includes('DISPUTE')) {
      return <AlertTriangle size={18} color="#f59e0b" />;
    }
    return <Info size={18} color="#64748b" />;
  };

  // Filtered Notifications
  const filteredNotifications = notifications.filter((n) => {
    const isUnread = !(n.isRead || n.read);
    const t = (n.type || '').toUpperCase();

    if (filterType === 'UNREAD') return isUnread;
    if (filterType === 'BOOKINGS') return t.includes('BOOKING') || t.includes('REQUEST');
    if (filterType === 'PAYMENTS') return t.includes('PAYMENT') || t.includes('SETTLEMENT') || t.includes('EARNING');
    if (filterType === 'ANNOUNCEMENTS') return t.includes('ADMIN') || t.includes('ANNOUNCEMENT') || t.includes('VERIFICATION');
    return true;
  });

  const unreadCount = notifications.filter((n) => !(n.isRead || n.read)).length;

  return (
    <div className="container" style={{ maxWidth: '820px', margin: '0 auto', padding: '1.5rem 1rem 5rem' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Vitlojas Partner Portal • Alerts</span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#0f172a', margin: '0.2rem 0 0', letterSpacing: '-0.02em' }}>
            Provider Notifications
          </h1>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            disabled={markingAll}
            className="btn btn-outline btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700 }}
          >
            <CheckCheck size={14} color="#0284c7" /> {markingAll ? 'Marking...' : 'Mark All as Read'}
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        {[
          { id: 'ALL', label: `All (${notifications.length})` },
          { id: 'UNREAD', label: `Unread (${unreadCount})` },
          { id: 'BOOKINGS', label: 'Bookings & Visits' },
          { id: 'PAYMENTS', label: 'Payments & Dues' },
          { id: 'ANNOUNCEMENTS', label: 'System & Admin' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterType(tab.id as any)}
            style={{
              fontSize: '0.75rem',
              fontWeight: filterType === tab.id ? 800 : 600,
              backgroundColor: filterType === tab.id ? '#0284c7' : '#f1f5f9',
              color: filterType === tab.id ? '#ffffff' : '#475569',
              border: 'none',
              borderRadius: '999px',
              padding: '0.4rem 0.95rem',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      <div className="card" style={{ padding: '1rem', borderRadius: '16px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        {loading ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
            <RotateCw size={32} className="animate-spin" color="#0284c7" style={{ margin: '0 auto 0.75rem' }} />
            <div>Loading your alerts...</div>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div style={{ padding: '3.5rem 1rem', textAlign: 'center', color: '#94a3b8' }}>
            <Bell size={42} color="#cbd5e1" style={{ margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#475569' }}>No notifications found</h3>
            <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.2rem' }}>
              You're all caught up! New booking requests, settlement alerts, and compliance updates will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {filteredNotifications.map((n) => {
              const isUnread = !(n.isRead || n.read);
              const dateStr = n.createdAt
                ? new Date(n.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Recent';

              return (
                <div
                  key={n._id}
                  onClick={() => handleMarkAsRead(n._id, n.bookingId)}
                  style={{
                    padding: '1rem 1.15rem',
                    borderRadius: '12px',
                    border: isUnread ? '1.5px solid #bae6fd' : '1px solid #f1f5f9',
                    backgroundColor: isUnread ? '#f0f9ff' : '#ffffff',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.85rem',
                    cursor: 'pointer',
                    transition: 'background 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (!isUnread) e.currentTarget.style.backgroundColor = '#f8fafc';
                  }}
                  onMouseLeave={(e) => {
                    if (!isUnread) e.currentTarget.style.backgroundColor = '#ffffff';
                  }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      backgroundColor: isUnread ? '#e0f2fe' : '#f8fafc',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getNotificationIcon(n.type)}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
                      <div style={{ fontSize: '0.92rem', fontWeight: isUnread ? 800 : 700, color: '#0f172a' }}>
                        {n.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', whiteSpace: 'nowrap', marginLeft: '0.5rem' }}>
                        {dateStr}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: isUnread ? '#1e293b' : '#64748b', lineHeight: 1.4 }}>
                      {n.message}
                    </div>
                    {n.bookingId && (
                      <div style={{ fontSize: '0.72rem', color: '#0284c7', fontWeight: 700, marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                        Open Assigned Booking <ChevronRight size={12} />
                      </div>
                    )}
                  </div>

                  {isUnread && (
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: '#0284c7',
                        marginTop: '6px',
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
