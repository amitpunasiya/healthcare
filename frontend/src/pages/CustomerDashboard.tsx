import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Booking, Service } from '../types';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import { StatusBadge } from '../components/StatusBadge';
import { Badge, Button, Card, ConfirmDialog, EmptyState, SkeletonCard, useToast } from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
import {
  Calendar,
  CalendarPlus,
  Clock,
  FileText,
  History,
  ArrowRight,
  Repeat,
  XCircle,
} from 'lucide-react';

const ACTIVE_STATUSES = ['REQUESTED', 'SEARCHING', 'PENDING', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS', 'PAYMENT_PENDING'];
const FILTER_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'RECURRING', label: 'Recurring' },
] as const;

export const CustomerDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [servicesMap, setServicesMap] = useState<Record<string, Service>>({});
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [bookRes, catalog] = await Promise.all([
        api.get('/bookings'),
        fetchVerifiedCatalog().catch(() => ({ categories: [], services: [] as Service[] })),
      ]);
      if (bookRes.data?.success) {
        setBookings(bookRes.data.bookings || []);
      }
      const nextMap: Record<string, Service> = {};
      for (const s of catalog.services || []) {
        if (s._id) nextMap[s._id] = s;
      }
      setServicesMap(nextMap);
    } catch (err: any) {
      console.error('Failed to fetch patient dashboard', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load your bookings right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void fetchData();
  }, [user, fetchData]);

  const resolveServiceName = (b: any): string => {
    if (b.serviceName) return b.serviceName;
    if (typeof b.serviceId === 'object' && b.serviceId?.name) return b.serviceId.name;
    if (typeof b.serviceId === 'string' && servicesMap[b.serviceId]?.name) return servicesMap[b.serviceId].name;
    if (Array.isArray(b.items) && b.items[0]) {
      return b.items.length > 1
        ? `${b.items[0].serviceName || b.items[0].name} + ${b.items.length - 1} more`
        : b.items[0].serviceName || b.items[0].name || 'Diagnostic Test';
    }
    return 'Home Healthcare Visit';
  };

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    setCancelling(true);
    try {
      const res = await api.patch(`/bookings/${cancelTargetId}/cancel`, {
        cancellationReason: 'Cancelled by patient from dashboard',
      });
      if (res.data?.success) {
        toast.success('Booking cancelled.');
        await fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel booking.');
    } finally {
      setCancelling(false);
      setCancelTargetId(null);
    }
  };

  const activeBooking = useMemo(
    () => bookings.find((b) => ACTIVE_STATUSES.includes(String(b.status).toUpperCase())) || null,
    [bookings]
  );

  const filteredBookings = useMemo(
    () =>
      bookings.filter((b) => {
        if (selectedFilter === 'ALL') return true;
        if (selectedFilter === 'ACTIVE') return ACTIVE_STATUSES.includes(String(b.status).toUpperCase());
        if (selectedFilter === 'COMPLETED') return ['COMPLETED', 'PAID'].includes(String(b.status).toUpperCase());
        if (selectedFilter === 'CANCELLED') return ['CANCELLED', 'REJECTED'].includes(String(b.status).toUpperCase());
        if (selectedFilter === 'RECURRING') return Boolean(b.isRecurringParent);
        return true;
      }),
    [bookings, selectedFilter]
  );

  const handleBookAgain = (b: any) => {
    const srvId = typeof b.serviceId === 'object' ? b.serviceId?._id : b.serviceId;
    if (srvId) {
      navigate(`/book?serviceId=${srvId}&mode=HOME_VISIT`);
    } else {
      navigate('/book?mode=HOME_VISIT');
    }
  };

  return (
    <div className="vit-page vit-page--narrow">
      {/* Greeting Header */}
      <div className="vit-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[3], maxWidth: 'none' }}>
        <div>
          <h1 className="vit-h1" style={{ marginBottom: '2px' }}>
            {user?.fullName ? `Welcome, ${user.fullName.split(' ')[0]}` : 'My Health Dashboard'}
          </h1>
          <p className="vit-subtitle">Track active visits, lab reports, and past bookings.</p>
        </div>
        <Button
          variant="primary"
          size="md"
          leftIcon={<CalendarPlus size={18} aria-hidden="true" />}
          onClick={() => navigate('/book?mode=HOME_VISIT')}
        >
          Book home visit
        </Button>
      </div>

      {/* 1. Upcoming / Active Booking First */}
      {activeBooking ? (
        <Card
          padding="md"
          style={{
            marginBottom: spacing[4],
            borderColor: colors.accentBorder,
            backgroundColor: colors.accentLight,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[2] }}>
            <div>
              <span style={{ fontSize: fontSize.xs, fontWeight: 800, color: colors.accentHover, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Upcoming / Active visit • #{activeBooking.bookingNumber}
              </span>
              <h2 className="vit-h2" style={{ margin: '2px 0 0 0', color: colors.text }}>
                {resolveServiceName(activeBooking)}
              </h2>
            </div>
            <StatusBadge status={activeBooking.status} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[4], fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing[3] }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={15} color={colors.accent} aria-hidden="true" />
              {activeBooking.bookingDate}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={15} color={colors.accent} aria-hidden="true" />
              {activeBooking.timeSlot?.startTime} – {activeBooking.timeSlot?.endTime}
            </span>
            {(activeBooking as any).assignedProfessional?.fullName || (activeBooking as any).assignedProfessional?.name ? (
              <span>
                <strong>Specialist:</strong>{' '}
                {(activeBooking as any).assignedProfessional.fullName || (activeBooking as any).assignedProfessional.name}
              </span>
            ) : null}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[2] }}>
            <Button
              variant="primary"
              size="sm"
              rightIcon={<ArrowRight size={15} />}
              onClick={() => navigate(`/bookings/${activeBooking._id}`)}
            >
              {['ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'].includes(String(activeBooking.status)) ? 'Track live & details' : 'View booking details'}
            </Button>
            {['REQUESTED', 'SEARCHING', 'PENDING'].includes(String(activeBooking.status)) ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<XCircle size={15} />}
                onClick={() => setCancelTargetId(activeBooking._id)}
              >
                Cancel booking
              </Button>
            ) : null}
          </div>
        </Card>
      ) : null}

      {/* 2. Quick Actions (Reports, Book Again, History) */}
      <div className="vit-quick-actions" style={{ marginBottom: spacing[4] }}>
        <Link to="/book?mode=HOME_VISIT" className="vit-quick-action">
          <CalendarPlus size={22} color={colors.accent} strokeWidth={2} aria-hidden="true" />
          <span>Book visit</span>
        </Link>
        <Link to="/my-reports" className="vit-quick-action">
          <FileText size={22} color={colors.primary} strokeWidth={2} aria-hidden="true" />
          <span>Lab reports</span>
        </Link>
        <Link to="/customer/bookings/history" className="vit-quick-action">
          <History size={22} color={colors.primary} strokeWidth={2} aria-hidden="true" />
          <span>Past history</span>
        </Link>
      </div>

      {/* 3. Bookings List with Clean Filter Tabs */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[3] }}>
        <h2 className="vit-h2" style={{ margin: 0, fontSize: fontSize.lg }}>
          Your bookings ({filteredBookings.length})
        </h2>
        <div className="vit-pill-row" role="tablist" aria-label="Filter bookings">
          {FILTER_TABS.map((tab) => (
            <Button
              key={tab.key}
              role="tab"
              size="sm"
              variant={selectedFilter === tab.key ? 'primary' : 'secondary'}
              aria-selected={selectedFilter === tab.key}
              onClick={() => setSelectedFilter(tab.key)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load bookings"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchData()}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          variant="empty"
          title={selectedFilter === 'ALL' ? 'No bookings yet' : 'No matching bookings'}
          description={
            selectedFilter === 'ALL'
              ? 'Book a home-visit physiotherapist, therapist, caregiver, or lab test to get started.'
              : 'Try another filter tab to view your appointments.'
          }
          actionLabel={selectedFilter === 'ALL' ? 'Book home visit' : 'Show all bookings'}
          onAction={() => (selectedFilter === 'ALL' ? navigate('/book?mode=HOME_VISIT') : setSelectedFilter('ALL'))}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          {filteredBookings.map((b) => {
            const isPast = ['COMPLETED', 'PAID', 'CANCELLED', 'REJECTED'].includes(String(b.status).toUpperCase());
            return (
              <Card key={b._id} padding="md">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[2] }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], fontSize: fontSize.xs, fontWeight: 700, color: colors.textMuted, flexWrap: 'wrap' }}>
                      <span>#{b.bookingNumber}</span>
                      {b.isRecurringParent ? (
                        <Badge variant="info" icon={<Repeat size={11} aria-hidden="true" />}>
                          Recurring
                        </Badge>
                      ) : null}
                    </div>
                    <h3 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: '2px 0 0 0' }}>
                      {resolveServiceName(b)}
                    </h3>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[4], fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing[3] }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={14} color={colors.textMuted} aria-hidden="true" />
                    {b.bookingDate}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <Clock size={14} color={colors.textMuted} aria-hidden="true" />
                    {b.timeSlot?.startTime} – {b.timeSlot?.endTime}
                  </span>
                </div>

                <div
                  style={{
                    borderTop: `1px solid ${colors.border}`,
                    paddingTop: spacing[2],
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: spacing[2],
                  }}
                >
                  <strong style={{ fontSize: fontSize.lg, color: colors.text }}>
                    ₹{b.pricing?.totalAmount ?? 0}
                  </strong>
                  <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
                    {isPast ? (
                      <Button variant="secondary" size="sm" leftIcon={<Repeat size={14} />} onClick={() => handleBookAgain(b)}>
                        Book again
                      </Button>
                    ) : null}
                    <Button variant="primary" size="sm" rightIcon={<ArrowRight size={14} />} onClick={() => navigate(`/bookings/${b._id}`)}>
                      View details
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTargetId)}
        onClose={() => !cancelling && setCancelTargetId(null)}
        onConfirm={() => void handleConfirmCancel()}
        title="Cancel this booking?"
        message="You will not be charged for cancelling before a specialist accepts."
        confirmLabel="Yes, cancel booking"
        confirmVariant="danger"
        loading={cancelling}
      />
    </div>
  );
};
