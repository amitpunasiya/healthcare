import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarCheck,
  Check,
  CheckCheck,
  CreditCard,
  ExternalLink,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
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

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get('/notifications');
      if (res.data?.success && Array.isArray(res.data.notifications)) {
        setNotifications(res.data.notifications);
      } else {
        setNotifications([]);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load notifications. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/auth/login?redirect=/notifications');
      return;
    }
    fetchNotifications();
  }, [user, navigate, fetchNotifications]);

  const isItemRead = (item: NotificationItem) => Boolean(item.read ?? item.isRead);

  const handleMarkAsRead = async (id: string) => {
    setMarkingId(id);
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true, read: true } : n))
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to mark notification as read.');
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    setMarkingAll(true);
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
      toast.success('All notifications marked as read.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to mark all notifications as read.');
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
    if (type.includes('PAYMENT')) {
      return <CreditCard size={18} color={tokens.colors.successText} aria-hidden="true" />;
    }
    if (type.includes('BOOKING') || type.includes('ACCEPTED')) {
      return <CalendarCheck size={18} color={tokens.colors.primary} aria-hidden="true" />;
    }
    if (type.includes('COMPLAINT') || type.includes('SAFETY')) {
      return <AlertTriangle size={18} color={tokens.colors.dangerText} aria-hidden="true" />;
    }
    return <Bell size={18} color={tokens.colors.textMuted} aria-hidden="true" />;
  };

  const getNotificationIconBg = (type: string, read: boolean) => {
    if (read) return tokens.colors.surfaceSubtle;
    if (type.includes('PAYMENT')) return tokens.colors.successBg;
    if (type.includes('COMPLAINT') || type.includes('SAFETY')) return tokens.colors.dangerBg;
    return tokens.colors.primaryLight;
  };

  const unreadCount = notifications.filter((n) => !isItemRead(n)).length;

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
            aria-label="Go back"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
              <h1 className="vit-h1">Notifications</h1>
              {unreadCount > 0 && (
                <Badge variant="danger">{unreadCount} unread</Badge>
              )}
            </div>
            <p className="vit-subtitle">
              Updates on your service bookings, verification codes, payments, and support tickets
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleMarkAllAsRead}
            loading={markingAll}
            loadingText="Marking..."
            leftIcon={<CheckCheck size={16} aria-hidden="true" />}
          >
            Mark all as read
          </Button>
        )}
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
      ) : notifications.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Bell size={28} aria-hidden="true" />}
          title="No notifications"
          description="You are caught up. New appointment updates and verification notices will appear here."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          {notifications.map((item) => {
            const read = isItemRead(item);
            const hasRouteAction = Boolean(item.bookingId || item.type.includes('COMPLAINT'));

            return (
              <Card
                key={item._id}
                padding="md"
                variant={hasRouteAction ? 'interactive' : 'default'}
                onClick={hasRouteAction ? () => handleNotificationClick(item) : undefined}
                style={{
                  borderColor: read ? tokens.colors.border : tokens.colors.primaryBorder,
                  backgroundColor: read ? tokens.colors.surface : tokens.colors.primaryLight,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: tokens.spacing[3],
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: tokens.radius.md,
                      backgroundColor: getNotificationIconBg(item.type, read),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '2px',
                    }}
                  >
                    {getNotificationIcon(item.type)}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: tokens.spacing[2],
                        flexWrap: 'wrap',
                        marginBottom: tokens.spacing[1],
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                        <h2
                          style={{
                            fontSize: tokens.fontSize.base,
                            fontWeight: read ? 600 : 700,
                            color: tokens.colors.text,
                            margin: 0,
                          }}
                        >
                          {item.title}
                        </h2>
                        {!read && <Badge variant="info">Unread</Badge>}
                      </div>
                      <span
                        style={{
                          fontSize: tokens.fontSize.xs,
                          color: tokens.colors.textSubtle,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {new Date(item.createdAt).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        •{' '}
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p
                      style={{
                        fontSize: tokens.fontSize.sm,
                        color: tokens.colors.textSecondary,
                        margin: 0,
                        lineHeight: 1.5,
                      }}
                    >
                      {item.message}
                    </p>

                    {(item.bookingId || !read) && (
                      <div
                        style={{
                          marginTop: tokens.spacing[3],
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: tokens.spacing[2],
                        }}
                      >
                        {item.bookingId ? (
                          <span
                            style={{
                              fontSize: tokens.fontSize.xs,
                              color: tokens.colors.primary,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: tokens.spacing[1],
                            }}
                          >
                            View booking details <ExternalLink size={13} aria-hidden="true" />
                          </span>
                        ) : (
                          <span />
                        )}

                        {!read && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            loading={markingId === item._id}
                            leftIcon={<Check size={14} aria-hidden="true" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMarkAsRead(item._id);
                            }}
                          >
                            Mark read
                          </Button>
                        )}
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

export default NotificationsPage;
