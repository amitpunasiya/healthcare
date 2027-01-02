import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ServiceCategory, Service } from '../types';
import { formatCategoryName } from '../utils/nameUtils';
import { fetchVerifiedCatalog } from '../utils/catalogApi';
import { extractCatalogErrorMessage, isLaboratoryTestService } from '../utils/catalogValidation';
import { Badge, Button, Card, EmptyState, Input, SkeletonCard } from '../components/ui';
import { colors, fontSize, spacing } from '../theme/tokens';
import { ArrowRight, Check, Home, Search, X } from 'lucide-react';

export const ServicesPage: React.FC = () => {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchData = useCallback(async () => {
    setLoading(true);
    setCatalogError(null);
    try {
      const { categories: verifiedCategories, services: verifiedServices } = await fetchVerifiedCatalog();
      setCategories(verifiedCategories);
      setServices(verifiedServices);
    } catch (err: any) {
      console.error('Failed to load services data', err);
      setCategories([]);
      setServices([]);
      setCatalogError(
        extractCatalogErrorMessage(err, 'Unable to load services from the server.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      if (selectedCategorySlug !== 'ALL') {
        const catObj = typeof s.categoryId === 'object' ? s.categoryId : null;
        if (!catObj) return false;

        const isLabSelected = selectedCategorySlug === 'lab-test' || selectedCategorySlug === 'lab-tests';
        const isLabService = catObj.slug === 'lab-test' || catObj.slug === 'lab-tests';

        if (isLabSelected) {
          if (!isLabService) return false;
        } else if (catObj.slug !== selectedCategorySlug) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const tokens = searchQuery.toLowerCase().trim().split(/\s+/);
        const name = (s.name || '').toLowerCase();
        const desc = (s.description || '').toLowerCase();
        const testCategory = ((s as any).testCategory || '').toLowerCase();
        const prep = ((s as any).prepInstructions || '').toLowerCase();
        const sample = ((s as any).sampleCollectionInfo || '').toLowerCase();
        const catName = (typeof s.categoryId === 'object' && s.categoryId ? s.categoryId.name : '').toLowerCase();

        const searchableText = `${name} ${desc} ${testCategory} ${prep} ${sample} ${catName}`;
        if (!tokens.every((token) => searchableText.includes(token))) return false;
      }

      return true;
    });
  }, [services, selectedCategorySlug, searchQuery]);

  return (
    <div className="vit-page">
      <div className="vit-page-header vit-page-header--center">
        <span className="vit-eyebrow">Healthcare Catalog</span>
        <h1 className="vit-h1">Healthcare Services &amp; Diagnostic Tests</h1>
        <p className="vit-subtitle vit-hide-sm">
          Browse verified physiotherapy, occupational therapy, elder care, and home-collection laboratory tests with upfront pricing.
        </p>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="vit-filter-bar">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing[3],
            flexWrap: 'wrap',
            marginBottom: spacing[4],
          }}
        >
          <div className="vit-pill-row" role="group" aria-label="Category filter">
            <Button
              size="sm"
              variant={selectedCategorySlug === 'ALL' ? 'primary' : 'secondary'}
              aria-pressed={selectedCategorySlug === 'ALL'}
              onClick={() => setSelectedCategorySlug('ALL')}
            >
              All Categories
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat._id}
                size="sm"
                variant={selectedCategorySlug === cat.slug ? 'primary' : 'secondary'}
                aria-pressed={selectedCategorySlug === cat.slug}
                onClick={() => setSelectedCategorySlug(cat.slug)}
              >
                {formatCategoryName(cat.name)}
              </Button>
            ))}
          </div>

          <Badge variant="info" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
            100% Home Visit Services
          </Badge>
        </div>

        <div style={{ maxWidth: '520px' }}>
          <Input
            label="Search services or tests"
            type="search"
            placeholder="Search by test name, therapy, or preparation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
            rightAdornment={
              searchQuery ? (
                <button
                  type="button"
                  className="ui-icon-btn"
                  aria-label="Clear search"
                  title="Clear search"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null
            }
          />
          {searchQuery.trim() ? (
            <p style={{ margin: `${spacing[2]} 0 0 0`, fontSize: fontSize.xs, color: colors.textMuted, fontWeight: 600 }}>
              Found <strong>{filteredServices.length}</strong> {filteredServices.length === 1 ? 'service' : 'services'} matching &ldquo;{searchQuery}&rdquo;
              {selectedCategorySlug !== 'ALL' ? (
                <span> in <strong>{categories.find((c) => c.slug === selectedCategorySlug)?.name || selectedCategorySlug}</strong></span>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="vit-grid">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : catalogError ? (
        <EmptyState
          variant="error"
          title="Unable to load services"
          description={catalogError}
          actionLabel="Retry Loading Services"
          onAction={() => void fetchData()}
        />
      ) : filteredServices.length === 0 ? (
        <EmptyState
          variant="empty"
          title="No services found"
          description={
            searchQuery.trim()
              ? `No services match "${searchQuery}". Try another term or clear the filter.`
              : 'No healthcare services match your current category filter.'
          }
          actionLabel={searchQuery.trim() ? 'Clear Search' : 'Show All Categories'}
          onAction={() => {
            if (searchQuery.trim()) setSearchQuery('');
            else setSelectedCategorySlug('ALL');
          }}
        />
      ) : (
        <div className="vit-grid">
          {filteredServices.map((srv) => {
            const catName = typeof srv.categoryId === 'object' ? formatCategoryName(srv.categoryId.name) : 'Healthcare Service';
            const isLab = isLaboratoryTestService(srv) || catName.toLowerCase().includes('lab') || Boolean(srv.testCategory);

            return (
              <Card
                key={srv._id}
                padding="md"
                style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: spacing[3] }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: spacing[2],
                      marginBottom: spacing[2],
                    }}
                  >
                    <span
                      style={{
                        fontSize: fontSize.xs,
                        fontWeight: 700,
                        color: colors.primary,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                      }}
                    >
                      {catName}
                    </span>
                    <span style={{ fontSize: fontSize.xs, fontWeight: 600, color: colors.textMuted, whiteSpace: 'nowrap' }}>
                      {srv.serviceModesSupported.map((m) => (m === 'HOME_VISIT' ? 'Home' : m === 'LAB_VISIT' ? 'Lab' : m.replace('_', ' '))).join(' • ')}
                    </span>
                  </div>

                  <h2 style={{ fontSize: fontSize.base, fontWeight: 700, color: colors.text, margin: `0 0 ${spacing[1]} 0`, lineHeight: 1.35 }}>
                    {srv.name}
                  </h2>
                  <p style={{ color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 1.45, margin: 0 }}>
                    {srv.description}
                  </p>
                </div>

                <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: spacing[3], display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing[2], flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: spacing[2], flexWrap: 'wrap' }}>
                      <span style={{ fontSize: fontSize.lg, fontWeight: 800, color: colors.text }}>
                        ₹{srv.basePrice}
                      </span>
                      {srv.originalPrice && srv.originalPrice > srv.basePrice ? (
                        <>
                          <span style={{ fontSize: fontSize.xs, textDecoration: 'line-through', color: colors.textMuted }}>
                            ₹{srv.originalPrice}
                          </span>
                          <span style={{ fontSize: fontSize.xs, fontWeight: 700, color: colors.primary }}>
                            {srv.discountPercent
                              ? `${srv.discountPercent}% off`
                              : `${Math.round(((srv.originalPrice - srv.basePrice) / srv.originalPrice) * 100)}% off`}
                          </span>
                        </>
                      ) : null}
                    </div>

                    {(catName.toLowerCase().includes('lab') || srv.testCategory === 'Blood Test') ? (
                      <span style={{ fontSize: fontSize.xs, fontWeight: 600, color: colors.textMuted }}>
                        {srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0
                          ? `+₹${srv.visitChargeAmount} visit fee`
                          : 'Free visit charge'}
                      </span>
                    ) : null}
                  </div>

                  {isLab ? (
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => navigate('/labs')}
                      rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                    >
                      Book test
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => navigate(`/book/${srv._id}`)}
                      rightIcon={<ArrowRight size={16} strokeWidth={2} />}
                    >
                      Book visit
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ServicesPage;
