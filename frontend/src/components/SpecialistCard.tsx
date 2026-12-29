import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Home, MapPin } from 'lucide-react';
import { ProviderProfile } from '../types';
import { formatCategoryName, formatProviderName } from '../utils/nameUtils';
import { getProviderPhotoUrl } from '../utils/photoUtils';
import { Badge, Button, Card } from './ui';

interface SpecialistCardProps {
  provider: ProviderProfile;
  sessionFeeOverride?: number;
  categoryLabelOverride?: string;
}

export const SpecialistCard: React.FC<SpecialistCardProps> = ({
  provider: p,
  sessionFeeOverride,
  categoryLabelOverride,
}) => {
  const navigate = useNavigate();
  const [photoFailed, setPhotoFailed] = useState(false);
  const photoUrl = getProviderPhotoUrl(p.photo);
  const displayName = formatProviderName(p.fullName);
  const categoryLabel = categoryLabelOverride || formatCategoryName(p.category?.name);
  const fee =
    sessionFeeOverride !== undefined
      ? sessionFeeOverride
      : p.category?.slug === 'physiotherapy'
      ? 450
      : p.category?.slug === 'occupational-therapy'
      ? 550
      : p.chargesPerSession || 450;

  const handleBookVisit = () => {
    const firstSrvId = p.servicesOffered?.[0]?._id;
    if (firstSrvId) {
      navigate(`/book/${firstSrvId}`);
    } else {
      navigate(`/services/${p.category?.slug || 'physiotherapy'}`);
    }
  };

  return (
    <Card padding="sm" className="vit-specialist-card" data-testid="specialist-card">
      <Link
        to={`/providers/${p._id}`}
        className="vit-specialist-card__media"
        aria-label={`View profile of ${displayName}`}
      >
        {photoUrl && !photoFailed ? (
          <img
            src={photoUrl}
            alt={displayName}
            className="vit-specialist-card__img"
            loading="lazy"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <div className="vit-specialist-card__fallback" aria-hidden="true">
            {displayName.charAt(0).toUpperCase()}
          </div>
        )}
      </Link>

      <div className="vit-specialist-card__body">
        <div>
          <div className="vit-specialist-card__top-row">
            <p className="vit-specialist-card__category">{categoryLabel}</p>
            <Badge
              variant="success"
              icon={<CheckCircle2 size={12} strokeWidth={2.2} aria-hidden="true" />}
            >
              Verified
            </Badge>
          </div>

          <h2 className="vit-specialist-card__name">
            <Link to={`/providers/${p._id}`}>{displayName}</Link>
          </h2>

          <p className="vit-specialist-card__meta">
            {p.qualification || 'Certified Specialist'} &bull; {p.experienceYears || 0} Years Exp
          </p>

          {p.city ? (
            <p
              className="vit-specialist-card__meta"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <MapPin size={13} strokeWidth={2} aria-hidden="true" />
              <span>{p.city}</span>
            </p>
          ) : null}

          <div className="vit-specialist-card__badges">
            <Badge variant="success" icon={<Home size={12} strokeWidth={2} aria-hidden="true" />}>
              Home Visit Specialist
            </Badge>
          </div>
        </div>

        <div className="vit-specialist-card__footer">
          <div className="vit-specialist-card__price-row">
            <span className="vit-specialist-card__price-label">Session Fee</span>
            <div>
              <span className="vit-specialist-card__price-val">₹{fee}</span>{' '}
              <span className="vit-specialist-card__price-unit">/ session</span>
            </div>
          </div>

          <div className="vit-specialist-card__actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              style={{ flex: 1 }}
              onClick={() => navigate(`/providers/${p._id}`)}
            >
              View Profile
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              style={{ flex: 1 }}
              onClick={handleBookVisit}
            >
              Book Visit
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
};
