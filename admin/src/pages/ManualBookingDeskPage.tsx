import React, { useEffect, useRef, useState } from 'react';
import adminApi from '../api/adminClient';
import { CheckCircle2 } from 'lucide-react';
import {
  Button,
  Card,
  Input,
  Select,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { tokens } from '../theme/tokens';

export const ManualBookingDeskPage: React.FC = () => {
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [categories, setCategories] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [, setProviders] = useState<any[]>([]);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [selectedCatId, setSelectedCatId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [serviceMode, setServiceMode] = useState('HOME_VISIT');
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime] = useState('11:00');
  const [priceOverride, setPriceOverride] = useState<string>('900');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [cRes, sRes, pRes] = await Promise.all([
          adminApi.get('/services/categories'),
          adminApi.get('/services'),
          adminApi.get('/providers'),
        ]);

        if (cRes.data.success) {
          setCategories(cRes.data.categories || []);
          if (cRes.data.categories?.length > 0) setSelectedCatId(cRes.data.categories[0]._id);
        }
        if (sRes.data.success) {
          setServices(sRes.data.services || []);
          if (sRes.data.services?.length > 0) setSelectedServiceId(sRes.data.services[0]._id);
        }
        if (pRes.data.success) setProviders(pRes.data.providers || []);
      } catch (err) {
        console.error(err);
        toast.error('Failed to load categories or services.');
      }
    };
    fetchData();
  }, []);

  const validateField = (field: string, value: string): string => {
    if (field === 'customerName') {
      if (!value.trim()) return 'Enter customer full name.';
    }
    if (field === 'customerPhone') {
      if (!value.trim()) return 'Enter customer phone number.';
    }
    if (field === 'customerEmail' && value.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Enter a valid email address.';
    }
    if (field === 'bookingDate') {
      if (!value) return 'Select booking date.';
    }
    if (field === 'startTime') {
      if (!value) return 'Select start time.';
    }
    if (field === 'priceOverride') {
      if (value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
        return 'Enter a valid price amount (0 or higher).';
      }
    }
    return '';
  };

  const handleBlurField = (field: string, value: string) => {
    const err = validateField(field, value);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleCreateManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');

    const nextErrors: Record<string, string> = {
      customerName: validateField('customerName', customerName),
      customerPhone: validateField('customerPhone', customerPhone),
      customerEmail: validateField('customerEmail', customerEmail),
      bookingDate: validateField('bookingDate', bookingDate),
      startTime: validateField('startTime', startTime),
      priceOverride: validateField('priceOverride', priceOverride),
    };
    setErrors(nextErrors);

    const hasErrors = Object.values(nextErrors).some(Boolean);
    if (hasErrors) {
      window.setTimeout(() => {
        focusFirstInvalidField(formRef.current, [
          'customerName',
          'customerPhone',
          'customerEmail',
          'bookingDate',
          'startTime',
          'priceOverride',
        ]);
      }, 0);
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.post('/bookings/manual', {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        serviceCategoryId: selectedCatId,
        serviceId: selectedServiceId,
        serviceMode,
        bookingDate,
        timeSlot: { startTime, endTime },
        customPrice: Number(priceOverride),
        notes: notes.trim(),
      });

      if (res.data.success) {
        const msg = `Manual Booking #${res.data.booking.bookingNumber} created.`;
        setSuccessMsg(msg);
        toast.success(msg);
        setCustomerName('');
        setCustomerPhone('');
        setCustomerEmail('');
        setNotes('');
        setErrors({});
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Manual booking creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-page-container" style={{ maxWidth: '840px' }}>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Manual Booking Desk</h1>
          <p className="admin-page-subtitle">
            Create bookings for phone calls, walk-in patients, or offline assistance requests.
          </p>
        </div>
      </div>

      {successMsg ? (
        <div
          role="status"
          style={{
            backgroundColor: tokens.colors.successBg,
            color: tokens.colors.successText,
            border: `1px solid ${tokens.colors.successBorder}`,
            padding: `${tokens.spacing[3]} ${tokens.spacing[4]}`,
            borderRadius: tokens.radius.md,
            display: 'flex',
            alignItems: 'center',
            gap: tokens.spacing[2],
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={20} strokeWidth={2} aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      <Card padding="lg">
        <form
          ref={formRef}
          onSubmit={handleCreateManualBooking}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[6] }}
        >
          <section>
            <h2
              style={{
                fontSize: tokens.fontSize.base,
                fontWeight: 700,
                marginBottom: tokens.spacing[3],
                paddingBottom: tokens.spacing[2],
                borderBottom: `1px solid ${tokens.colors.border}`,
              }}
            >
              1. Patient Details
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[4] }}>
              <Input
                name="customerName"
                label="Customer Name"
                type="text"
                autoComplete="name"
                required
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (errors.customerName) handleBlurField('customerName', e.target.value);
                }}
                onBlur={() => handleBlurField('customerName', customerName)}
                error={errors.customerName}
                placeholder="Patient full name"
              />

              <Input
                name="customerPhone"
                label="Phone Number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  if (errors.customerPhone) handleBlurField('customerPhone', e.target.value);
                }}
                onBlur={() => handleBlurField('customerPhone', customerPhone)}
                error={errors.customerPhone}
                placeholder="+91 9876543210"
              />
            </div>

            <div style={{ marginTop: tokens.spacing[4] }}>
              <Input
                name="customerEmail"
                label="Email Address (Optional)"
                type="email"
                autoComplete="email"
                value={customerEmail}
                onChange={(e) => {
                  setCustomerEmail(e.target.value);
                  if (errors.customerEmail) handleBlurField('customerEmail', e.target.value);
                }}
                onBlur={() => handleBlurField('customerEmail', customerEmail)}
                error={errors.customerEmail}
                placeholder="patient@example.com"
              />
            </div>
          </section>

          <section>
            <h2
              style={{
                fontSize: tokens.fontSize.base,
                fontWeight: 700,
                marginBottom: tokens.spacing[3],
                paddingBottom: tokens.spacing[2],
                borderBottom: `1px solid ${tokens.colors.border}`,
              }}
            >
              2. Service &amp; Delivery Mode
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[4] }}>
              <Select
                label="Category"
                value={selectedCatId}
                onChange={(e) => setSelectedCatId(e.target.value)}
                options={categories.map((c) => ({ value: c._id, label: c.name }))}
              />

              <Select
                label="Sub-Service"
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                options={services.map((s) => ({
                  value: s._id,
                  label: `${s.name} (Base ₹${s.basePrice})`,
                }))}
              />

              <Select
                label="Service Mode"
                value={serviceMode}
                onChange={(e) => setServiceMode(e.target.value)}
                options={[
                  { value: 'HOME_VISIT', label: 'Home Visit' },
                  { value: 'CLINIC_VISIT', label: 'Clinic Visit' },
                  { value: 'LAB_VISIT', label: 'Lab Visit' },
                ]}
              />
            </div>
          </section>

          <section>
            <h2
              style={{
                fontSize: tokens.fontSize.base,
                fontWeight: 700,
                marginBottom: tokens.spacing[3],
                paddingBottom: tokens.spacing[2],
                borderBottom: `1px solid ${tokens.colors.border}`,
              }}
            >
              3. Date, Time &amp; Pricing Override
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: tokens.spacing[4] }}>
              <Input
                name="bookingDate"
                label="Booking Date"
                type="date"
                required
                value={bookingDate}
                onChange={(e) => {
                  setBookingDate(e.target.value);
                  if (errors.bookingDate) handleBlurField('bookingDate', e.target.value);
                }}
                onBlur={() => handleBlurField('bookingDate', bookingDate)}
                error={errors.bookingDate}
              />

              <Input
                name="startTime"
                label="Start Time"
                type="time"
                required
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  if (errors.startTime) handleBlurField('startTime', e.target.value);
                }}
                onBlur={() => handleBlurField('startTime', startTime)}
                error={errors.startTime}
              />

              <Input
                name="priceOverride"
                label="Price Override (₹)"
                type="number"
                min={0}
                required
                value={priceOverride}
                onChange={(e) => {
                  setPriceOverride(e.target.value);
                  if (errors.priceOverride) handleBlurField('priceOverride', e.target.value);
                }}
                onBlur={() => handleBlurField('priceOverride', priceOverride)}
                error={errors.priceOverride}
              />
            </div>

            <div style={{ marginTop: tokens.spacing[4] }}>
              <label htmlFor="manualNotesInput" className="form-label">
                Staff Notes / Instructions
              </label>
              <textarea
                id="manualNotesInput"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="form-textarea"
                placeholder="Manual booking notes or special dispatch instructions..."
              />
            </div>
          </section>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            loadingText="Processing manual booking..."
          >
            Save Manual Booking
          </Button>
        </form>
      </Card>
    </div>
  );
};
