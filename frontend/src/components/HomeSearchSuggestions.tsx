import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Building2, FlaskConical, Search, X } from 'lucide-react';
import api from '../api/client';
import { colors, fontSize, radius, spacing } from '../theme/tokens';

interface SuggestItem {
  id: string;
  group: 'Categories' | 'Services' | 'Lab Tests' | 'Labs';
  label: string;
  sublabel?: string;
  to: string;
}

interface HomeSearchSuggestionsProps {
  value: string;
  onChange: (next: string) => void;
}

export const HomeSearchSuggestions: React.FC<HomeSearchSuggestionsProps> = ({ value, onChange }) => {
  const navigate = useNavigate();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<SuggestItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setItems([]);
      setError(null);
      setLoading(false);
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setOpen(true);

    const timer = window.setTimeout(async () => {
      try {
        const [catRes, labRes] = await Promise.all([
          api.get('/services/suggest', { params: { q, limit: 8 } }),
          api.get('/labs', { params: { q, limit: 3 } }).catch(() => ({ data: { labs: [] } })),
        ]);
        if (cancelled) return;

        const next: SuggestItem[] = [];
        for (const c of catRes.data?.categories || []) {
          next.push({
            id: `cat-${c.id}`,
            group: 'Categories',
            label: c.name,
            sublabel: 'Category',
            to: `/services/${c.slug}`,
          });
        }
        for (const s of catRes.data?.services || []) {
          next.push({
            id: `svc-${s.id}`,
            group: 'Services',
            label: s.name,
            sublabel: `₹${Number(s.basePrice || 0)}`,
            to: `/services/${s.category?.slug || s.categorySlug || 'physiotherapy'}`,
          });
        }
        for (const t of catRes.data?.labTests || []) {
          next.push({
            id: `labtest-${t.id}`,
            group: 'Lab Tests',
            label: t.name,
            sublabel: `₹${Number(t.basePrice || 0)}`,
            to: `/services/lab-test`,
          });
        }
        for (const l of labRes.data?.labs || []) {
          next.push({
            id: `lab-${l.id}`,
            group: 'Labs',
            label: l.labName,
            sublabel: l.city || 'Diagnostic Lab',
            to: `/labs/${l.id}`,
          });
        }
        setItems(next.slice(0, 10));
        setActiveIndex(-1);
      } catch {
        if (!cancelled) {
          setItems([]);
          setError('Unable to load suggestions right now.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((prev) => (items.length === 0 ? -1 : (prev + 1) % items.length));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length === 0 ? -1 : (prev - 1 + items.length) % items.length));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && activeIndex >= 0 && items[activeIndex]) {
        const chosen = items[activeIndex];
        setOpen(false);
        navigate(chosen.to);
      } else if (value.trim().length > 0) {
        setOpen(false);
        navigate(`/services?q=${encodeURIComponent(value.trim())}`);
      }
    }
  };

  const groupIcon = (group: SuggestItem['group']) => {
    if (group === 'Lab Tests') return <FlaskConical size={15} aria-hidden="true" />;
    if (group === 'Labs') return <Building2 size={15} aria-hidden="true" />;
    return <Activity size={15} aria-hidden="true" />;
  };

  const grouped: Array<{ group: SuggestItem['group']; rows: Array<{ item: SuggestItem; idx: number }> }> = [];
  items.forEach((item, idx) => {
    let bucket = grouped.find((g) => g.group === item.group);
    if (!bucket) {
      bucket = { group: item.group, rows: [] };
      grouped.push(bucket);
    }
    bucket.rows.push({ item, idx });
  });

  return (
    <div ref={wrapperRef} style={{ position: 'relative', maxWidth: '600px' }}>
      <label
        htmlFor="home-service-search"
        style={{
          display: 'block',
          fontSize: fontSize.xs,
          fontWeight: 600,
          color: '#e2e8f0',
          marginBottom: spacing[1],
        }}
      >
        Search healthcare services or laboratory tests
      </label>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Search
          size={18}
          strokeWidth={2}
          color={colors.textMuted}
          aria-hidden="true"
          style={{ position: 'absolute', left: '14px', pointerEvents: 'none' }}
        />
        <input
          id="home-service-search"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls="home-search-listbox"
          placeholder="Search therapy sessions, blood tests, labs..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (value.trim().length >= 2) setOpen(true);
          }}
          style={{
            width: '100%',
            minHeight: '46px',
            padding: `0 ${value ? '48px' : '16px'} 0 42px`,
            borderRadius: radius.md,
            border: '1px solid var(--color-border)',
            backgroundColor: colors.surface,
            color: colors.text,
            fontSize: fontSize.base,
            fontWeight: 500,
          }}
        />
        {value ? (
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => {
              onChange('');
              setItems([]);
              setOpen(false);
            }}
            style={{ position: 'absolute', right: '2px' }}
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open && (
        <div
          id="home-search-listbox"
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            backgroundColor: colors.surface,
            border: `1px solid ${colors.border}`,
            boxShadow: 'var(--shadow-md)',
            zIndex: 1200,
            maxHeight: 'min(360px, 60vh)',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
          }}
        >
          {loading ? (
            <div style={{ padding: spacing[4], fontSize: fontSize.sm, color: colors.textMuted }}>
              Searching...
            </div>
          ) : error ? (
            <div style={{ padding: spacing[4], fontSize: fontSize.sm, color: 'var(--color-danger)' }}>
              {error}
            </div>
          ) : items.length === 0 ? (
            <div style={{ padding: spacing[4], fontSize: fontSize.sm, color: colors.textMuted }}>
              No results found for &ldquo;{value.trim()}&rdquo;
            </div>
          ) : (
            grouped.map((g) => (
              <div key={g.group}>
                <div
                  style={{
                    padding: `${spacing[2]} ${spacing[3]}`,
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: colors.textMuted,
                    backgroundColor: 'var(--color-surface-subtle)',
                  }}
                >
                  {g.group}
                </div>
                {g.rows.map(({ item, idx }) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={idx === activeIndex}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      setOpen(false);
                      navigate(item.to);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: spacing[2],
                      padding: `${spacing[3]} ${spacing[3]}`,
                      border: 'none',
                      borderBottom: `1px solid ${colors.border}`,
                      backgroundColor: idx === activeIndex ? 'var(--color-primary-tint)' : 'transparent',
                      color: colors.text,
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: fontSize.sm,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2], minWidth: 0 }}>
                      {groupIcon(item.group)}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.label}
                      </span>
                    </span>
                    {item.sublabel ? (
                      <span style={{ fontSize: fontSize.xs, color: colors.textMuted, flexShrink: 0 }}>
                        {item.sublabel}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
