import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  PlusCircle,
  Upload,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Booking, BookingStatus, Service } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { tokens } from '../theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';

export const ClinicDashboard: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const clinicPhotoInputRef = useRef<HTMLInputElement>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [clinicProfile, setClinicProfile] = useState<any>(null);
  const [clinicPhotoFailed, setClinicPhotoFailed] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [showManualModal, setShowManualModal] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [customPrice, setCustomPrice] = useState(800);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fetchBookings = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.get('/bookings');
      if (res.data.success) {
        setBookings(res.data.bookings || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to load clinic bookings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchClinicProfile = useCallback(async () => {
    try {
      const res = await api.get('/clinics/me');
      if (res.data?.success) {
        setClinicProfile(res.data.clinic || res.data.profile || null);
        setClinicPhotoFailed(false);
      }
    } catch {
      // Clinic profile may not exist yet for admin previews
    }
  }, []);

  useEffect(() => {
    if (!user || (user.role !== 'CLINIC' && user.role !== 'ADMIN')) return;
    fetchBookings();
    if (user.role === 'CLINIC') {
      void fetchClinicProfile();
    }
    const fetchServices = async () => {
      try {
        const res = await api.get('/services');
        if (res.data.success) {
          setServices(res.data.services || []);
          if (res.data.services?.length > 0) setSelectedServiceId(res.data.services[0]._id);
        }
      } catch (err) {
        console.error('Failed to load clinic services', err);
      }
    };
    fetchServices();
  }, [user, fetchBookings, fetchClinicProfile]);

  const handleClinicPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Clinic photograph exceeds 10 MB size limit.');
      e.target.value = '';
      return;
    }
    const lowerName = (file.name || '').toLowerCase();
    const mime = String(file.type || '').trim().toLowerCase();
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!/\.(jpe?g|png|webp)$/i.test(lowerName) || (mime && mime !== 'application/octet-stream' && !allowedMimes.includes(mime))) {
      toast.error('Please upload a JPG, JPEG, PNG, or WEBP image.');
      e.target.value = '';
      return;
    }
    setPhotoUploading(true);
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('documentType', 'PROFILE_PHOTO');
      const upRes = await api.post('/documents/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = upRes.data?.document;
      const docId = doc?.docId || doc?.id || doc?._id;
      if (!upRes.data?.success || !docId) {
        toast.error(upRes.data?.message || 'Clinic photo upload failed.');
        return;
      }
      const updRes = await api.put('/clinics/me', { profilePhotoDocId: docId });
      if (updRes.data?.success) {
        toast.success('Clinic photograph updated.');
        await fetchClinicProfile();
        if (refreshUser) void refreshUser();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update clinic photograph.');
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  };

  const validateManualForm = () => {
    const errs: Record<string, string> = {};
    if (!patientName.trim()) errs.patientName = 'Patient name is required.';
    if (!patientPhone.trim() || patientPhone.replace(/\D/g, '').length < 10) {
      errs.patientPhone = 'Enter a valid 10-digit patient phone number.';
    }
    if (!selectedServiceId) errs.selectedServiceId = 'Select a service.';
    if (!bookingDate) errs.bookingDate = 'Select an appointment date.';
    if (Number.isNaN(Number(customPrice)) || Number(customPrice) < 0) {
      errs.customPrice = 'Enter a valid fee amount.';
    }
    setFieldErrors(errs);
    return errs;
  };

  const handleCreateManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateManualForm();
    if (Object.keys(errs).length > 0) {
      focusFirstInvalidField(formRef.current, [
        'manual-patient-name',
        'manual-patient-phone',
        'manual-service-select',
        'manual-booking-date',
        'manual-custom-price',
      ]);
      return;
    }

    setSavingManual(true);
    try {
      const selectedSrv = services.find((s) => s._id === selectedServiceId);
      const res = await api.post('/bookings/manual', {
        customerName: patientName.trim(),
        customerPhone: patientPhone.trim(),
        clinicId: user?.id,
        serviceCategoryId:
          typeof selectedSrv?.categoryId === 'object' ? selectedSrv?.categoryId._id : selectedSrv?.categoryId,
        serviceId: selectedServiceId,
        serviceMode: 'CLINIC_VISIT',
        bookingDate,
        timeSlot: { startTime, endTime },
        customPrice: Number(customPrice),
        notes: 'Walk-in / Phone Manual Booking by Clinic Staff',
      });

      if (res.data.success) {
        toast.success('Manual clinic booking created.');
        setShowManualModal(false);
        setPatientName('');
        setPatientPhone('');
        setFieldErrors({});
        fetchBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Manual booking failed.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleStatusChange = async (id: string, status: BookingStatus) => {
    setProcessingId(id);
    try {
      const res = await api.patch(`/bookings/${id}/status`, { status });
      if (res.data.success) {
        toast.success(`Booking status updated to ${status}.`);
        fetchBookings();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update booking status.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="vit-page">
      <div
        className="vit-page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: tokens.spacing[4],
        }}
      >
        <div>
          <div className="vit-eyebrow" style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
            <Building2 size={14} aria-hidden="true" />
            <span>Clinic partner portal</span>
          </div>
          <h1 className="vit-h1">Clinic and Center Portal</h1>
          <p className="vit-subtitle">
            Manage appointments and manual walk-in or phone bookings
          </p>
        </div>

        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
          {user?.role === 'CLINIC' && (
            <>
              <input
                ref={clinicPhotoInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleClinicPhotoChange}
                style={{ display: 'none' }}
              />
              {getProviderPhotoUrl(clinicProfile?.photos?.[0]) && !clinicPhotoFailed && (
                <img
                  src={getProviderPhotoUrl(clinicProfile?.photos?.[0]) || ''}
                  alt={clinicProfile?.clinicName || 'Clinic'}
                  onError={() => setClinicPhotoFailed(true)}
                  style={{
                    width: '38px',
                    height: '38px',
                    objectFit: 'cover',
                    border: `1px solid ${tokens.colors.borderStrong}`,
                  }}
                />
              )}
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={photoUploading}
                loadingText="Uploading..."
                onClick={() => clinicPhotoInputRef.current?.click()}
                leftIcon={<Upload size={16} aria-hidden="true" />}
              >
                {clinicProfile?.photos?.[0] && !clinicPhotoFailed ? 'Update clinic photo' : 'Upload clinic photo'}
              </Button>
            </>
          )}
          <Link
            to="/clinic/bookings"
            className="ui-btn ui-btn--secondary ui-btn--md"
            style={{ textDecoration: 'none' }}
          >
            <span>Open booking manager</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => {
              setFieldErrors({});
              setShowManualModal(true);
            }}
            leftIcon={<PlusCircle size={17} aria-hidden="true" />}
          >
            Create manual booking
          </Button>
        </div>
      </div>

      {user?.role === 'CLINIC' && clinicProfile && (!clinicProfile?.photos?.length || clinicPhotoFailed) && (
        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.warningBg,
            borderColor: tokens.colors.warningBorder,
            marginBottom: tokens.spacing[4],
            color: tokens.colors.warningText,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: tokens.spacing[3],
            fontSize: tokens.fontSize.sm,
            fontWeight: 600,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
            <AlertTriangle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>Clinic photograph is required. Please upload your clinic or owner picture.</span>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={photoUploading}
            onClick={() => clinicPhotoInputRef.current?.click()}
          >
            Upload photo
          </Button>
        </Card>
      )}

      {user?.verificationStatus === 'PENDING_VERIFICATION' && (
        <Card
          padding="md"
          style={{
            backgroundColor: tokens.colors.warningBg,
            borderColor: tokens.colors.warningBorder,
            marginBottom: tokens.spacing[6],
            color: tokens.colors.warningText,
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[2],
            fontSize: tokens.fontSize.sm,
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>Clinic account is pending administrative verification.</span>
        </Card>
      )}

      <h2 className="vit-h2" style={{ marginBottom: tokens.spacing[4] }}>
        Appointments ledger
      </h2>

      {loading ? (
        <div className="vit-grid vit-grid--2">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load clinic bookings"
          description={errorMsg}
          actionLabel="Try again"
          onAction={fetchBookings}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          variant="empty"
          icon={<Calendar size={28} aria-hidden="true" />}
          title="No clinic bookings yet"
          description="Incoming online appointments and walk-in bookings appear here."
          actionLabel="Create manual booking"
          onAction={() => setShowManualModal(true)}
        />
      ) : (
        <div className="vit-grid vit-grid--2">
          {bookings.map((b) => (
            <Card key={b._id} padding="md">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: tokens.spacing[2],
                  marginBottom: tokens.spacing[3],
                }}
              >
                <span style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted }}>
                  #{b.bookingNumber}
                </span>
                <div style={{ display: 'flex', gap: tokens.spacing[1], flexWrap: 'wrap' }}>
                  <StatusBadge status={b.bookingSource} />
                  <StatusBadge status={b.status} />
                </div>
              </div>

              <h3 style={{ fontSize: tokens.fontSize.base, fontWeight: 700, color: tokens.colors.text, margin: `0 0 ${tokens.spacing[1]}` }}>
                {b.serviceId?.name}
              </h3>
              <p style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.primary, fontWeight: 600, margin: `0 0 ${tokens.spacing[3]}` }}>
                Patient: {b.customerDetails?.name} ({b.customerDetails?.phone})
              </p>

              <div
                style={{
                  fontSize: tokens.fontSize.xs,
                  color: tokens.colors.textMuted,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: tokens.spacing[1],
                  marginBottom: tokens.spacing[4],
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[1] }}>
                  <Clock size={13} aria-hidden="true" />
                  <span>
                    {b.bookingDate} ({b.timeSlot?.startTime} - {b.timeSlot?.endTime})
                  </span>
                </div>
                <div>
                  Total fee: <strong style={{ color: tokens.colors.text }}>₹{b.pricing?.totalAmount}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                {b.status === 'PENDING' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    style={{ backgroundColor: tokens.colors.success, borderColor: tokens.colors.success }}
                    loading={processingId === b._id}
                    onClick={() => handleStatusChange(b._id, 'ACCEPTED')}
                  >
                    Accept
                  </Button>
                )}
                {b.status === 'ACCEPTED' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={processingId === b._id}
                    onClick={() => handleStatusChange(b._id, 'COMPLETED')}
                  >
                    Complete session
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Manual Booking Modal */}
      <Modal
        open={showManualModal}
        onClose={() => !savingManual && setShowManualModal(false)}
        title="Create manual clinic booking"
        description="Log a walk-in or telephone appointment for your clinic"
        size="sm"
      >
        <form
          ref={formRef}
          noValidate
          onSubmit={handleCreateManualBooking}
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Input
            id="manual-patient-name"
            label="Patient name"
            type="text"
            required
            value={patientName}
            onChange={(e) => {
              setPatientName(e.target.value);
              if (fieldErrors.patientName) setFieldErrors((p) => ({ ...p, patientName: '' }));
            }}
            placeholder="Walk-in patient full name"
            error={fieldErrors.patientName}
          />

          <Input
            id="manual-patient-phone"
            label="Patient phone number"
            type="tel"
            inputMode="tel"
            required
            value={patientPhone}
            onChange={(e) => {
              setPatientPhone(e.target.value);
              if (fieldErrors.patientPhone) setFieldErrors((p) => ({ ...p, patientPhone: '' }));
            }}
            placeholder="10-digit mobile number"
            error={fieldErrors.patientPhone}
          />

          <Select
            id="manual-service-select"
            label="Service"
            required
            value={selectedServiceId}
            onChange={(e) => {
              setSelectedServiceId(e.target.value);
              if (fieldErrors.selectedServiceId) setFieldErrors((p) => ({ ...p, selectedServiceId: '' }));
            }}
            error={fieldErrors.selectedServiceId}
            options={services.map((s) => ({
              value: s._id,
              label: `${s.name} (Base ₹${s.basePrice})`,
            }))}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              id="manual-booking-date"
              label="Date"
              type="date"
              required
              value={bookingDate}
              onChange={(e) => {
                setBookingDate(e.target.value);
                if (fieldErrors.bookingDate) setFieldErrors((p) => ({ ...p, bookingDate: '' }));
              }}
              error={fieldErrors.bookingDate}
            />
            <Input
              id="manual-custom-price"
              label="Fee (₹)"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={customPrice}
              onChange={(e) => {
                setCustomPrice(Number(e.target.value));
                if (fieldErrors.customPrice) setFieldErrors((p) => ({ ...p, customPrice: '' }));
              }}
              error={fieldErrors.customPrice}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              label="Start time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
            <Input
              label="End time"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[2], marginTop: tokens.spacing[2] }}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowManualModal(false)}
              disabled={savingManual}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={savingManual}
              loadingText="Saving..."
            >
              Save manual booking
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ClinicDashboard;
