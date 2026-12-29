import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { ProviderProfile, ServiceCategory } from '../types';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Badge, Button, Card, EmptyState, Input, Select, SkeletonCard } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { CheckCircle2, Home, Search, X } from 'lucide-react';

export const ProvidersPage: React.FC = () => {
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatId, setSelectedCatId] = useState('');
  const [city, setCity] = useState('');

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchProviders = useCallback(async (overrideCity?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (selectedCatId) params.set('categoryId', selectedCatId);
      const targetCity = overrideCity !== undefined ? overrideCity : city;
      if (targetCity.trim()) params.set('city', targetCity.trim());

      const qs = params.toString();
      const res = await api.get(qs ? `/providers?${qs}` : '/providers');
      if (res.data?.success) {
        setProviders(res.data.providers || []);
      } else {
        setProviders([]);
      }
    } catch (err: any) {
      console.error('Failed to fetch providers', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load healthcare professionals right now.');
    } finally {
      setLoading(false);
    }
  }, [selectedCatId, city]);

  useEffect(() => {
    const fetchCats = async () => {
      try {
        const res = await api.get('/services/categories');
        if (res.data?.success) {
          const seen = new Set<string>();
          const deduplicated = (res.data.categories || []).filter((cat: any) => {
            const key = (cat.slug || cat.name).toLowerCase().replace(/s$/, '').replace(/[^a-z0-9]/g, '');
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          setCategories(deduplicated);
        }
      } catch (err) {
        console.error('Failed to load category options', err);
      }
    };
    void fetchCats();
  }, []);

  useEffect(() => {
    void fetchProviders();
  }, [selectedCatId]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchProviders();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCatId('');
    setCity('');
    void fetchProviders('');
  };

  const filteredProviders = providers.filter((p) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = p.fullName.toLowerCase().includes(q);
      const matchQual = p.qualification.toLowerCase().includes(q);
      if (!matchName && !matchQual) return false;
    }
    return true;
  });

  const categoryOptions = [
    { value: '', label: 'All Categories' },
    ...categories.map((c) => ({ value: c._id, label: formatCategoryName(c.name) })),
  ];

  return (
    <div className="vit-page">
      <div className="vit-page-header vit-page-header--center">
        <span className="vit-eyebrow">Verified Professionals</span>
        <h1 className="vit-h1">Healthcare Specialists for Home Visits</h1>
        <p className="vit-subtitle">
          Browse verified physiotherapists, occupational therapists, and senior caregivers available for home appointments.
        </p>
      </div>

      {/* Filter Bar */}
      <form className="vit-filter-bar" onSubmit={handleFilterSubmit} noValidate>
        <div className="vit-grid" style={{ marginBottom: spacing[3] }}>
          <Input
            label="Search Specialist or Keyword"
            type="search"
            placeholder="Name or qualification..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            rightAdornment={
              searchQuery ? (
                <button
                  type="button"
                  className="ui-icon-btn"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null
            }
          />

          <Select
            label="Specialty Category"
            value={selectedCatId}
            onChange={(e) => setSelectedCatId(e.target.value)}
            options={categoryOptions}
          />

          <Input
            label="Location / City"
            type="text"
            placeholder="Enter city name..."
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing[3],
            paddingTop: spacing[3],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          <Badge variant="info" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
            Verified Home Visit Specialists
          </Badge>

          <div style={{ display: 'flex', gap: spacing[2], flexWrap: 'wrap' }}>
            {(searchQuery || selectedCatId || city) ? (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Reset Filters
              </Button>
            ) : null}
            <Button type="submit" variant="primary" size="sm" loading={loading}>
              Apply Filters
            </Button>
          </div>
        </div>
      </form>

      {/* Providers List */}
      {loading ? (
        <div className="vit-grid">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : errorMsg ? (
        <EmptyState
          variant="error"
          title="Could not load professionals"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchProviders()}
        />
      ) : filteredProviders.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No professionals match your filters"
          description="Try clearing your search or selecting another specialty category."
          actionLabel="Reset Filters"
          onAction={handleResetFilters}
        />
      ) : (
        <div className="vit-grid">
          {filteredProviders.map((p) => (
            <ProviderCard key={p._id} provider={p} navigate={navigate} />
          ))}
        </div>
      )}
    </div>
  );
};

const ProviderCard: React.FC<{
  provider: ProviderProfile;
  navigate: ReturnType<typeof useNavigate>;
}> = ({ provider: p, navigate }) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const photoUrl = getProviderPhotoUrl(p.photo);
  const displayName = formatProviderName(p.fullName);
  const fee =
    p.category?.slug === 'physiotherapy'
      ? 450
      : p.category?.slug === 'occupational-therapy'
      ? 550
      : p.chargesPerSession || 450;

  return (
    <Card
      padding="md"
      style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: spacing[4] }}
    >
      <div>
        <div style={{ display: 'flex', gap: spacing[3], alignItems: 'flex-start', marginBottom: spacing[3] }}>
          {photoUrl && !photoFailed ? (
            <img
              src={photoUrl}
              alt={displayName}
              onError={() => setPhotoFailed(true)}
              style={{
                width: '56px',
                height: '56px',
                borderRadius: radius.full,
                objectFit: 'cover',
                border: `1px solid ${colors.border}`,
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: radius.full,
                backgroundColor: colors.primaryLight,
                color: colors.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: fontSize.lg,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {displayName.charAt(0)}
            </div>
          )}

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: spacing[1] }}>
              <h2 style={{ margin: 0, fontSize: fontSize.base, fontWeight: 700, color: colors.text }}>
                {displayName}
              </h2>
              <CheckCircle2 size={16} strokeWidth={2} color={colors.success} aria-label="Verified" />
            </div>
            <p style={{ color: colors.primary, fontSize: fontSize.xs, fontWeight: 700, margin: `${spacing[1]} 0 0 0` }}>
              {formatCategoryName(p.category?.name)}
            </p>
            <p style={{ color: colors.textMuted, fontSize: fontSize.xs, margin: `${spacing[1]} 0 0 0` }}>
              {p.qualification} • {p.experienceYears} Years Exp
            </p>
          </div>
        </div>

        <div style={{ marginBottom: spacing[3] }}>
          <Badge variant="success" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
            Home Visit Specialist
          </Badge>
        </div>

        <div style={{ fontSize: fontSize.sm, color: colors.text }}>
          <strong>Session Fee:</strong>{' '}
          <span style={{ fontSize: fontSize.base, fontWeight: 800, color: colors.primary }}>₹{fee}</span> / session
        </div>
      </div>

      <div style={{ display: 'flex', gap: spacing[2] }}>
        <Button
          variant="secondary"
          size="sm"
          style={{ flex: 1 }}
          onClick={() => navigate(`/providers/${p._id}`)}
        >
          View Profile
        </Button>
        <Button
          variant="primary"
          size="sm"
          style={{ flex: 1 }}
          onClick={() => {
            const firstSrvId = p.servicesOffered?.[0]?._id;
            if (firstSrvId) navigate(`/book/${firstSrvId}`);
            else navigate(`/services/${p.category?.slug || 'physiotherapy'}`);
          }}
        >
          Book Visit
        </Button>
      </div>
    </Card>
  );
};
