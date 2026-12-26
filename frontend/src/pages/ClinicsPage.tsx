import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import { ClinicProfile } from '../types';
import { extractCity } from '../utils/location';
import { Badge, Button, Card, EmptyState, Input, SkeletonCard } from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
import { MapPin, CheckCircle2, ArrowLeft, ArrowRight, Navigation, AlertTriangle } from 'lucide-react';

export const ClinicsPage: React.FC = () => {
  const [clinics, setClinics] = useState<ClinicProfile[]>([]);
  const [searchCity, setSearchCity] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locStatus, setLocStatus] = useState<{ text: string; tone: 'info' | 'warning' | 'danger' } | null>(null);
  const navigate = useNavigate();

  const fetchClinics = useCallback(async (overrideCity?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const cityToUse = overrideCity !== undefined ? overrideCity : searchCity;
      const query = cityToUse.trim() ? `/clinics?city=${encodeURIComponent(cityToUse.trim())}` : '/clinics';
      const res = await api.get(query);
      if (res.data?.success) {
        setClinics(res.data.clinics || []);
      } else {
        setClinics([]);
      }
    } catch (err: any) {
      console.error('Failed to load clinics', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load verified clinics. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [searchCity]);

  const handleUseCurrentLocation = () => {
    setLocStatus(null);
    if (!navigator.geolocation) {
      setLocStatus({ text: 'Geolocation is not supported by your browser.', tone: 'danger' });
      return;
    }
    setLocLoading(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const inIndiaBounds = lat >= 6.5 && lat <= 35.7 && lng >= 68.1 && lng <= 97.4;
        if (!inIndiaBounds) {
          setLocLoading(false);
          setLocStatus({
            text: 'Our services are currently available only within India. Enter an Indian city manually.',
            tone: 'warning',
          });
          return;
        }
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
          const data = await res.json();
          if (data && data.address) {
            const countryCode = data.address.country_code?.toLowerCase();
            const countryName = data.address.country?.toLowerCase();
            if ((countryCode && countryCode !== 'in') || (countryName && !countryName.includes('india'))) {
              setLocLoading(false);
              setLocStatus({
                text: 'Our services are currently available only within India.',
                tone: 'warning',
              });
              return;
            }
            const detectedCity = extractCity(data.address);
            if (detectedCity) {
              setSearchCity(detectedCity);
              setLocStatus({
                text: `Showing clinics near ${detectedCity} (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
                tone: 'info',
              });
              void fetchClinics(detectedCity);
            } else {
              setLocStatus({
                text: `Location captured (${lat.toFixed(4)}, ${lng.toFixed(4)}). Enter your city name to narrow results.`,
                tone: 'info',
              });
              void fetchClinics();
            }
          } else {
            void fetchClinics();
          }
        } catch {
          void fetchClinics();
        } finally {
          setLocLoading(false);
        }
      },
      (err) => {
        setLocLoading(false);
        const msg =
          err.code === 1
            ? 'Location permission denied. Enter a city name to search clinics manually.'
            : 'Location access unavailable. Enter a city name manually.';
        setLocStatus({ text: msg, tone: 'danger' });
      }
    );
  };

  useEffect(() => {
    void fetchClinics();
  }, []);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchClinics();
  };

  return (
    <div className="vit-page">
      <div className="vit-page-header vit-page-header--center">
        <span className="vit-eyebrow">Registered Healthcare Centers</span>
        <h1 className="vit-h1">Verified Clinics &amp; Health Centers</h1>
        <p className="vit-subtitle">
          Explore verified medical clinics and therapy partners, or book a home visit with their specialists.
        </p>
      </div>

      {/* Filter Bar */}
      <form className="vit-filter-bar" onSubmit={handleFilterSubmit} noValidate>
        <div style={{ display: 'flex', gap: spacing[3], flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <Input
              label="Search by city or location"
              type="text"
              placeholder="e.g. Indore"
              value={searchCity}
              onChange={(e) => setSearchCity(e.target.value)}
            />
          </div>

          <Button
            variant="secondary"
            loading={locLoading}
            loadingText="Locating..."
            leftIcon={<Navigation size={16} strokeWidth={2} />}
            onClick={handleUseCurrentLocation}
          >
            Use Current Location
          </Button>

          <Button type="submit" variant="primary" loading={loading}>
            Filter Clinics
          </Button>
        </div>

        {locStatus ? (
          <div
            role={locStatus.tone === 'info' ? 'status' : 'alert'}
            className={`vit-status-note vit-status-note--${locStatus.tone}`}
          >
            {locStatus.tone === 'info' ? (
              <MapPin size={15} strokeWidth={2} aria-hidden="true" />
            ) : (
              <AlertTriangle size={15} strokeWidth={2} aria-hidden="true" />
            )}
            <span>{locStatus.text}</span>
          </div>
        ) : null}
      </form>

      {/* Clinics Grid */}
      {loading ? (
        <div className="vit-grid">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load clinics"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchClinics()}
        />
      ) : clinics.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No clinics found"
          description={
            searchCity.trim()
              ? `No registered clinics found in "${searchCity}". Try another city.`
              : 'No registered clinics available right now.'
          }
          actionLabel={searchCity.trim() ? 'Show All Cities' : undefined}
          onAction={
            searchCity.trim()
              ? () => {
                  setSearchCity('');
                  setLocStatus(null);
                  void fetchClinics('');
                }
              : undefined
          }
        />
      ) : (
        <div className="vit-grid">
          {clinics.map((c) => (
            <Card
              key={c._id}
              padding="md"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: spacing[4] }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
                  <h2 style={{ fontSize: fontSize.lg, fontWeight: 700, color: colors.text, margin: 0 }}>
                    {c.clinicName}
                  </h2>
                  <CheckCircle2 size={18} strokeWidth={2} color={colors.success} aria-label="Verified clinic" />
                </div>

                <p
                  style={{
                    color: colors.textMuted,
                    fontSize: fontSize.sm,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: spacing[1],
                    margin: `0 0 ${spacing[3]} 0`,
                  }}
                >
                  <MapPin size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{c.addressLine1}, {c.city} ({c.pincode})</span>
                </p>

                <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `0 0 ${spacing[3]} 0`, lineHeight: 1.5 }}>
                  {c.description || 'Registered healthcare center offering clinical consultation and specialized therapy.'}
                </p>

                <div style={{ fontSize: fontSize.sm, color: colors.text }}>
                  <strong>Contact:</strong> {c.phone} • {c.email}
                </div>
              </div>

              <div style={{ display: 'flex', gap: spacing[2] }}>
                <Button
                  variant="secondary"
                  size="sm"
                  style={{ flex: 1 }}
                  onClick={() => navigate(`/clinics/${c._id}`)}
                >
                  View Clinic
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  style={{ flex: 1 }}
                  onClick={() => navigate('/book?mode=HOME_VISIT')}
                >
                  Book Home Visit
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const ClinicProfilePage: React.FC = () => {
  const { clinicId } = useParams<{ clinicId: string }>();
  const [clinic, setClinic] = useState<ClinicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchClinic = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get(`/clinics/${clinicId}`);
      if (res.data?.success && res.data.clinic) {
        setClinic(res.data.clinic);
      } else {
        setClinic(null);
      }
    } catch (err: any) {
      console.error('Failed to load clinic details', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load clinic profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [clinicId]);

  useEffect(() => {
    void fetchClinic();
  }, [fetchClinic]);

  if (loading) {
    return (
      <div className="vit-page vit-page--narrow">
        <SkeletonCard lines={4} />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="error"
          title="Could not load clinic profile"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchClinic()}
          secondaryActionLabel="Back to Clinics"
          onSecondaryAction={() => navigate('/clinics')}
        />
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="vit-page vit-page--narrow">
        <EmptyState
          variant="empty"
          title="Clinic not found"
          description="The requested clinic profile could not be found."
          actionLabel="Browse Clinics"
          onAction={() => navigate('/clinics')}
        />
      </div>
    );
  }

  return (
    <div className="vit-page vit-page--narrow">
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate(-1)}>
          Back
        </Button>
      </div>

      <div className="vit-grid--split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <Card padding="lg">
            <h1 className="vit-h1" style={{ fontSize: fontSize.xl }}>{clinic.clinicName}</h1>
            <p
              style={{
                color: colors.textMuted,
                display: 'flex',
                alignItems: 'center',
                gap: spacing[2],
                margin: `0 0 ${spacing[4]} 0`,
                fontSize: fontSize.sm,
              }}
            >
              <MapPin size={16} strokeWidth={2} color={colors.primary} aria-hidden="true" />
              {clinic.addressLine1}, {clinic.city} ({clinic.pincode})
            </p>
            <p style={{ color: colors.textMuted, lineHeight: 1.6, fontSize: fontSize.sm, margin: 0 }}>
              {clinic.description || 'Verified healthcare center offering home visit specialists and clinical consultation.'}
            </p>
          </Card>

          <Card padding="md">
            <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>Services Available</h2>
            {clinic.servicesOffered && clinic.servicesOffered.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[2] }}>
                {clinic.servicesOffered.map((s: any, idx) => (
                  <Badge key={idx} variant="neutral">
                    {s.name || s}
                  </Badge>
                ))}
              </div>
            ) : (
              <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: 0 }}>
                Comprehensive clinic services available.
              </p>
            )}
          </Card>
        </div>

        <Card padding="md">
          <h2 className="vit-h2" style={{ fontSize: fontSize.lg }}>Opening Hours</h2>
          <div style={{ marginBottom: spacing[4] }}>
            {clinic.openingHours && clinic.openingHours.length > 0 ? (
              clinic.openingHours.map((w, idx) => (
                <div key={idx} className="vit-kv-row">
                  <span style={{ fontWeight: 600, color: colors.text }}>{w.day}</span>
                  {w.available ? (
                    <span style={{ color: colors.successText, fontWeight: 600 }}>
                      {w.startTime} - {w.endTime}
                    </span>
                  ) : (
                    <span style={{ color: colors.textMuted }}>Closed</span>
                  )}
                </div>
              ))
            ) : (
              <p style={{ fontSize: fontSize.sm, color: colors.textMuted, margin: 0 }}>
                Opening hours not specified.
              </p>
            )}
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            rightIcon={<ArrowRight size={18} strokeWidth={2} />}
            onClick={() => navigate('/book?mode=HOME_VISIT')}
          >
            Book Home Visit Care
          </Button>
        </Card>
      </div>
    </div>
  );
};
