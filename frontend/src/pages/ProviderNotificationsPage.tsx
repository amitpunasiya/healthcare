import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCheck,
  ChevronRight,
  CreditCard,
  Info,
  ShieldCheck,
} from 'lucide-react';
import api from '../api/client';
import { NotificationItem } from '../types';
import { tokens } from '../theme/tokens';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SkeletonCard,
  useToast,
} from '../components/ui';

export const ProviderNotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'ALL' | 'UNREAD' | 'BOOKINGS' | 'PAYMENTS' | 'ANNOUNCEMENTS'>('ALL');
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/notifications');
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load notifications. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string, bookingId?: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true, read: true } : n))
      );
      if (bookingId) {
        navigate('/provider/bookings');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await api.patch('/notifications/read-all');
      if (res.data?.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
        toast.success('All notifications marked as read.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to mark all notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const getNotificationIcon = (type: string) => {
    const t = (type || '').toUpperCase();
    if (t.includes('BOOKING') || t.includes('REQUEST')) {
      return <Calendar size={18} color={tokens.colors.primary} aria-hidden="true" />;
    }
    if (t.includes('PAYMENT') || t.includes('SETTLEMENT') || t.includes('EARNING')) {
      return <CreditCard size={18} color={tokens.colors.successText} aria-hidden="true" />;
    }
    if (t.includes('VERIFICATION') || t.includes('DOCUMENT')) {
      return <ShieldCheck size={18} color={tokens.colors.secondary} aria-hidden="true" />;
    }
    if (t.includes('COMPLAINT') || t.includes('SAFETY') || t.includes('DISPUTE')) {
      return <AlertTriangle size={18} color={tokens.colors.warningText} aria-hidden="true" />;
    }
    return <Info size={18} color={tokens.colors.textMuted} aria-hidden="true" />;
  };

  const getNotificationIconBg = (type: string, unread: boolean) => {
    if (!unread) return tokens.colors.surfaceSubtle;
    const t = (type || '').toUpperCase();
    if (t.includes('PAYMENT') || t.includes('SETTLEMENT') || t.includes('EARNING')) return tokens.colors.successBg;
    if (t.includes('COMPLAINT') || t.includes('SAFETY') || t.includes('DISPUTE')) return tokens.colors.warningBg;
    return tokens.colors.primaryLight;
  };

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
    <div className="vit-page vit-page--narrow">
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: tokens.spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[3] }}>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Back to provider menu"
            onClick={() => navigate('/provider/menu')}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div className="vit-eyebrow">Vitlojas partner alerts</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
              <h1 className="vit-h1">Provider Notifications</h1>
              {unreadCount > 0 && <Badge variant="danger">{unreadCount} unread</Badge>}
            </div>
          </div>
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={markingAll}
            loadingText="Marking..."
            onClick={handleMarkAllRead}
            leftIcon={<CheckCheck size={15} aria-hidden="true" />}
          >
            Mark all as read
          </Button>
        )}
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter provider notifications"
        className="vit-pill-row"
        style={{ marginBottom: tokens.spacing[4] }}
      >
        {[
          { id: 'ALL', label: `All (${notifications.length})` },
          { id: 'UNREAD', label: `Unread (${unreadCount})` },
          { id: 'BOOKINGS', label: 'Bookings & Visits' },
          { id: 'PAYMENTS', label: 'Payments & Dues' },
          { id: 'ANNOUNCEMENTS', label: 'System & Admin' },
        ].map((tab) => {
          const active = filterType === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilterType(tab.id as any)}
              style={{
                minHeight: '44px',
                fontSize: tokens.fontSize.xs,
                fontWeight: active ? 700 : 600,
                backgroundColor: active ? tokens.colors.primary : tokens.colors.surfaceSubtle,
                color: active ? tokens.colors.textInverse : tokens.colors.textSecondary,
                border: `1px solid ${active ? tokens.colors.primary : tokens.colors.border}`,
                borderRadius: tokens.radius.full,
                padding: `${tokens.spacing[2]} ${tokens.spacing[4]}`,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load notifications"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchNotifications}
        />
      ) : filteredNotifications.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Bell size={28} aria-hidden="true" />}
          title="No notifications found"
          description="You are caught up. New booking requests, settlement alerts, and compliance updates appear here."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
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
              <Card
                key={n._id}
                padding="md"
                variant="interactive"
                onClick={() => handleMarkAsRead(n._id, n.bookingId)}
                style={{
                  borderColor: isUnread ? tokens.colors.primaryBorder : tokens.colors.border,
                  backgroundColor: isUnread ? tokens.colors.primaryLight : tokens.colors.surface,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: tokens.spacing[3] }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: getNotificationIconBg(n.type, isUnread),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getNotificationIcon(n.type)}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: tokens.spacing[2],
                        flexWrap: 'wrap',
                        marginBottom: tokens.spacing[1],
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <h2
                          style={{
                            fontSize: tokens.fontSize.base,
                            fontWeight: isUnread ? 700 : 600,
                            color: tokens.colors.text,
                            margin: 0,
                          }}
                        >
                          {n.title}
                        </h2>
                        {isUnread && <Badge variant="info">Unread</Badge>}
                      </div>
                      <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSubtle, whiteSpace: 'nowrap' }}>
                        {dateStr}
                      </span>
                    </div>

                    <p
                      style={{
                        fontSize: tokens.fontSize.sm,
                        color: isUnread ? tokens.colors.textSecondary : tokens.colors.textMuted,
                        lineHeight: 1.5,
                        margin: 0,
                      }}
                    >
                      {n.message}
                    </p>

                    {n.bookingId && (
                      <div
                        style={{
                          fontSize: tokens.fontSize.xs,
                          color: tokens.colors.primary,
                          fontWeight: 700,
                          marginTop: tokens.spacing[2],
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: tokens.spacing[1],
                        }}
                      >
                        Open assigned booking <ChevronRight size={13} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ProviderNotificationsPage;
