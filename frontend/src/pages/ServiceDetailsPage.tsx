import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { ServiceCategory, Service, ProviderProfile, LabProfile } from '../types';
import { formatProviderName, formatCategoryName } from '../utils/nameUtils';
import { sortServicesWithLabPriceOrder } from '../utils/catalogValidation';
import { Badge, Button, Card, EmptyState, Input, SkeletonCard } from '../components/ui';
import { colors, fontSize, radius, spacing } from '../theme/tokens';
import { Home, Clock, ShieldCheck, CheckCircle2, ArrowLeft, ArrowRight, Search, X } from 'lucide-react';

export const ServiceDetailsPage: React.FC = () => {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  const [category, setCategory] = useState<ServiceCategory | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [labs, setLabs] = useState<LabProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubCategory, setSelectedSubCategory] = useState('ALL');
  const [displayCount, setDisplayCount] = useState(24);
  const navigate = useNavigate();

  const fetchCategoryDetails = useCallback(async () => {
    if (!categorySlug) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const catRes = await api.get(`/services/categories/${categorySlug}`);
      if (catRes.data?.success && catRes.data.category) {
        setCategory(catRes.data.category);
        setServices(sortServicesWithLabPriceOrder(catRes.data.services || []));

        const catId = catRes.data.category._id;
        const provRes = await api.get(`/providers?categoryId=${catId}`);
        if (provRes.data?.success) setProviders(provRes.data.providers || []);

        if (categorySlug === 'lab-tests' || categorySlug === 'lab-test') {
          const labRes = await api.get('/labs');
          if (labRes.data?.success) setLabs(labRes.data.labs || []);
        }
      } else {
        setCategory(null);
      }
    } catch (err: any) {
      console.error('Failed to load category data', err);
      setErrorMsg(err.response?.data?.message || 'Unable to load category services. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [categorySlug]);

  useEffect(() => {
    void fetchCategoryDetails();
  }, [fetchCategoryDetails]);

  const availableSubCategories = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => {
      if (s.testCategory) set.add(s.testCategory.trim());
    });
    return Array.from(set).sort();
  }, [services]);

  const filteredServices = useMemo(() => {
    return services.filter((srv) => {
      if (selectedSubCategory !== 'ALL' && srv.testCategory?.trim() !== selectedSubCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = srv.name.toLowerCase().includes(q);
        const matchesCategory = srv.testCategory?.toLowerCase().includes(q);
        const matchesDesc = srv.description?.toLowerCase().includes(q);
        if (!matchesName && !matchesCategory && !matchesDesc) return false;
      }
      return true;
    });
  }, [services, selectedSubCategory, searchQuery]);

  const visibleServices = filteredServices.slice(0, displayCount);

  if (loading) {
    return (
      <div className="vit-page">
        <SkeletonCard lines={3} />
        <div className="vit-grid" style={{ marginTop: spacing[6] }}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="vit-page">
        <EmptyState
          variant="error"
          title="Could not load service category"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void fetchCategoryDetails()}
          secondaryActionLabel="All Services"
          onSecondaryAction={() => navigate('/services')}
        />
      </div>
    );
  }

  if (!category) {
    return (
      <div className="vit-page">
        <EmptyState
          variant="empty"
          title="Category not found"
          description="The requested service category does not exist or is currently unavailable."
          actionLabel="Browse All Services"
          onAction={() => navigate('/services')}
        />
      </div>
    );
  }

  const isLabCategory = category.slug === 'lab-test' || category.slug === 'lab-tests';

  return (
    <div className="vit-page">
      <div style={{ marginBottom: spacing[4] }}>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate('/services')}>
          All Services
        </Button>
      </div>

      {/* Category Summary Header */}
      <Card padding="lg" style={{ marginBottom: spacing[6] }}>
        <h1 className="vit-h1">{formatCategoryName(category.name)} Services</h1>
        <p className="vit-subtitle" style={{ maxWidth: '780px', marginBottom: spacing[3] }}>
          {category.description}
        </p>
        <Badge variant="info" icon={<Home size={13} strokeWidth={2} aria-hidden="true" />}>
          100% Home Visit &amp; Doorstep Care
        </Badge>
      </Card>

      {/* Filter & Search Toolbar */}
      <div className="vit-filter-bar">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: spacing[4],
            marginBottom: availableSubCategories.length > 0 ? spacing[4] : 0,
          }}
        >
          <div>
            <h2 className="vit-h2" style={{ marginBottom: spacing[1] }}>
              Available Services &amp; Tests ({filteredServices.length})
            </h2>
            <p style={{ fontSize: fontSize.sm, color: colors.textMuted, margin: 0 }}>
              Verified home healthcare offerings with transparent upfront pricing
            </p>
          </div>

          <div style={{ width: '100%', maxWidth: '360px' }}>
            <Input
              label="Search tests or services"
              type="search"
              placeholder="Search name or category..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDisplayCount(24);
              }}
              leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
              rightAdornment={
                searchQuery ? (
                  <button
                    type="button"
                    className="ui-icon-btn"
                    aria-label="Clear search"
                    title="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      setDisplayCount(24);
                    }}
                  >
                    <X size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : null
              }
            />
          </div>
        </div>

        {availableSubCategories.length > 0 ? (
          <div className="vit-pill-row" role="group" aria-label="Filter by test panel subcategory">
            <Button
              size="sm"
              variant={selectedSubCategory === 'ALL' ? 'primary' : 'secondary'}
              aria-pressed={selectedSubCategory === 'ALL'}
              onClick={() => {
                setSelectedSubCategory('ALL');
                setDisplayCount(24);
              }}
            >
              All ({services.length})
            </Button>
            {availableSubCategories.map((subCat) => (
              <Button
                key={subCat}
                size="sm"
                variant={selectedSubCategory === subCat ? 'primary' : 'secondary'}
                aria-pressed={selectedSubCategory === subCat}
                onClick={() => {
                  setSelectedSubCategory(subCat);
                  setDisplayCount(24);
                }}
              >
                {subCat}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No matching tests or services"
          description={
            searchQuery
              ? `No results found matching "${searchQuery}". Try another keyword.`
              : 'No services available in this subcategory.'
          }
          actionLabel="Reset Filters"
          onAction={() => {
            setSearchQuery('');
            setSelectedSubCategory('ALL');
          }}
        />
      ) : (
        <>
          <div className="vit-grid" style={{ marginBottom: spacing[6] }}>
            {visibleServices.map((srv) => (
              <Card
                key={srv._id}
                padding="md"
                style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: spacing[4] }}
              >
                <div>
                  {srv.testCategory ? (
                    <div style={{ marginBottom: spacing[2] }}>
                      <Badge variant="neutral">{srv.testCategory}</Badge>
                    </div>
                  ) : null}

                  <h3 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: `0 0 ${spacing[2]} 0`, lineHeight: 1.35 }}>
                    {srv.name}
                  </h3>

                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap', marginBottom: spacing[2] }}>
                    <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.primary }}>₹{srv.basePrice}</span>
                    {srv.originalPrice && srv.originalPrice > srv.basePrice ? (
                      <>
                        <span style={{ fontSize: fontSize.sm, textDecoration: 'line-through', color: colors.textMuted }}>
                          ₹{srv.originalPrice}
                        </span>
                        <Badge variant="success">
                          {srv.discountPercent
                            ? `${srv.discountPercent}% OFF`
                            : `${Math.round(((srv.originalPrice - srv.basePrice) / srv.originalPrice) * 100)}% OFF`}
                        </Badge>
                      </>
                    ) : null}
                  </div>

                  {(categorySlug?.includes('lab') || srv.testCategory === 'Blood Test') ? (
                    <div style={{ marginBottom: spacing[3] }}>
                      {srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0 ? (
                        <Badge variant="neutral">Visit Charges: ₹{srv.visitChargeAmount}</Badge>
                      ) : (
                        <Badge variant="success">Visit Charges FREE</Badge>
                      )}
                    </div>
                  ) : null}

                  <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `0 0 ${spacing[3]} 0`, lineHeight: 1.5 }}>
                    {srv.description}
                  </p>

                  {srv.prepInstructions ? (
                    <div
                      style={{
                        backgroundColor: colors.warningBg,
                        border: `1px solid ${colors.warningBorder}`,
                        padding: `${spacing[2]} ${spacing[3]}`,
                        borderRadius: radius.sm,
                        fontSize: fontSize.xs,
                        color: colors.warningText,
                        marginBottom: spacing[3],
                      }}
                    >
                      <strong>Preparation:</strong> {srv.prepInstructions}
                    </div>
                  ) : null}

                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[4], color: colors.textMuted, fontSize: fontSize.xs }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                      <Clock size={14} strokeWidth={2} aria-hidden="true" />
                      {srv.durationMinutes} mins
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1] }}>
                      <ShieldCheck size={14} strokeWidth={2} color={colors.success} aria-hidden="true" />
                      Verified
                    </span>
                  </div>
                </div>

                {isLabCategory || srv.testCategory === 'Blood Test' || srv.testCategory ? (
                  <Button
                    variant="primary"
                    fullWidth
                    rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                    onClick={() => navigate('/labs')}
                  >
                    Select Diagnostic Centre &amp; Add to Cart
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    fullWidth
                    rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                    onClick={() => navigate(`/book/${srv._id}?mode=HOME_VISIT`)}
                  >
                    Book Service Now
                  </Button>
                )}
              </Card>
            ))}
          </div>

          {displayCount < filteredServices.length ? (
            <div style={{ textAlign: 'center', marginBottom: spacing[8] }}>
              <Button variant="secondary" onClick={() => setDisplayCount((prev) => prev + 24)}>
                Load More Tests ({filteredServices.length - displayCount} remaining)
              </Button>
            </div>
          ) : null}
        </>
      )}

      {/* Verified Professionals / Labs Section */}
      {providers.length > 0 || (isLabCategory && labs.length > 0) ? (
        <section style={{ marginTop: spacing[8] }}>
          <h2 className="vit-h2" style={{ marginBottom: spacing[4] }}>
            {providers.length > 0 ? 'Verified Home Visit Professionals' : 'Verified Diagnostic Centres'}
          </h2>

          {providers.length > 0 ? (
            <div className="vit-grid">
              {providers.map((p) => (
                <Card key={p._id} padding="md">
                  <div style={{ display: 'flex', gap: spacing[3], alignItems: 'flex-start', marginBottom: spacing[3] }}>
                    <div
                      style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: radius.full,
                        backgroundColor: colors.primaryLight,
                        color: colors.primary,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: fontSize.lg,
                        flexShrink: 0,
                      }}
                    >
                      {formatProviderName(p.fullName).charAt(0)}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: spacing[1] }}>
                        <h3 style={{ margin: 0, fontWeight: 700, fontSize: fontSize.base }}>
                          <Link to={`/providers/${p._id}`} style={{ color: colors.text, textDecoration: 'none' }}>
                            {formatProviderName(p.fullName)}
                          </Link>
                        </h3>
                        <CheckCircle2 size={16} strokeWidth={2} color={colors.success} aria-label="Verified" />
                      </div>
                      <p style={{ color: colors.primary, fontSize: fontSize.xs, fontWeight: 600, margin: `${spacing[1]} 0 0 0` }}>
                        {p.qualification} • {p.experienceYears} Years Exp
                      </p>
                      <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `${spacing[1]} 0 0 0` }}>
                        Charge: ₹{p.chargesPerSession}/session
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
                    <Badge variant="success" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
                      Available for Home Visit
                    </Badge>
                    <Link
                      to={`/providers/${p._id}`}
                      style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary, textDecoration: 'none' }}
                    >
                      View Profile
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <div className="vit-grid">
              {labs.map((l) => (
                <Card key={l._id} padding="md">
                  <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
                    <h3 style={{ margin: 0, fontWeight: 700, fontSize: fontSize.base }}>
                      <Link to={`/labs/${l._id}`} style={{ color: colors.text, textDecoration: 'none' }}>
                        {l.labName}
                      </Link>
                    </h3>
                    <CheckCircle2 size={16} strokeWidth={2} color={colors.success} aria-label="Verified" />
                  </div>
                  <p style={{ color: colors.textMuted, fontSize: fontSize.sm, margin: `0 0 ${spacing[3]} 0` }}>
                    {l.addressLine1}, {l.city}
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
                    <Badge variant="info">Home Sample Collection Available</Badge>
                    <Link
                      to={`/labs/${l._id}`}
                      style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary, textDecoration: 'none' }}
                    >
                      Select Tests
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
};
