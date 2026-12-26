import React, { useState, useEffect } from 'react';
import {
  Calculator,
  DollarSign,
  Layers,
  History,
  Save,
  IndianRupee,
} from 'lucide-react';
import adminApi from '../api/adminClient';
import { sortServicesWithLabPriceOrder } from '../utils/serviceSorting';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  SkeletonCard,
  Table,
  useToast,
} from '../components/ui';
import { tokens } from '../theme/tokens';

export const SmartPricingPage: React.FC = () => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'calculator' | 'global' | 'categories' | 'history'>('calculator');
  const [loading, setLoading] = useState(false);

  const [globalRule, setGlobalRule] = useState<any>({
    defaultCommissionType: 'PERCENTAGE',
    defaultCommissionValue: 20,
    freeVisitingThreshold: 350,
    defaultVisitCharge: 30,
    packageDiscounts: { WEEKLY: 5, MONTHLY: 8 },
  });

  const [services, setServices] = useState<any[]>([]);
  const [, setCategories] = useState<any[]>([]);

  const [calcServiceId, setCalcServiceId] = useState('');
  const [calcPlan, setCalcPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');
  const [calcCouponDiscount, setCalcCouponDiscount] = useState<number>(0);
  const [calcResult, setCalcResult] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [globRes, srvRes, catRes] = await Promise.all([
        adminApi.get('/pricing/global').catch(() => null),
        adminApi.get('/services'),
        adminApi.get('/services/categories'),
      ]);

      if (globRes?.data?.rule) {
        setGlobalRule(globRes.data.rule);
      }
      if (srvRes?.data?.services) {
        const sortedServices = sortServicesWithLabPriceOrder<any>(srvRes.data.services);
        setServices(sortedServices);
        if (sortedServices.length > 0 && !calcServiceId) {
          setCalcServiceId(sortedServices[0]._id);
        }
      }
      if (catRes?.data?.categories) {
        setCategories(catRes.data.categories);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load pricing configuration.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveGlobalRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await adminApi.put('/pricing/global', globalRule);
      if (res.data?.success) {
        setGlobalRule(res.data.rule);
        toast.success('Global pricing parameters saved.');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update global rule.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunCalculation = async () => {
    if (!calcServiceId) return;
    setCalcLoading(true);
    setCalcResult(null);
    try {
      const res = await adminApi.post('/pricing/preview', {
        serviceId: calcServiceId,
        plan: calcPlan,
        couponDiscount: calcCouponDiscount,
      });
      if (res.data?.success) {
        setCalcResult(res.data.calculation);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Calculation preview failed.');
    } finally {
      setCalcLoading(false);
    }
  };

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await adminApi.get('/pricing/history');
      if (res.data?.success) {
        setAuditLogs(res.data.logs || []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load pricing audit history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="admin-page-container" style={{ maxWidth: '1280px' }}>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Smart Automatic Pricing Engine</h1>
          <p className="admin-page-subtitle">
            Hierarchical pricing (Centre &gt; Service &gt; Category &gt; Global) with ₹350 visiting charge threshold.
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="Pricing engine sections" className="admin-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'calculator'}
          onClick={() => setActiveTab('calculator')}
          className={`admin-tab ${activeTab === 'calculator' ? 'admin-tab--active' : ''}`}
        >
          <Calculator size={16} strokeWidth={2} aria-hidden="true" />
          Dynamic Calculator Preview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'global'}
          onClick={() => setActiveTab('global')}
          className={`admin-tab ${activeTab === 'global' ? 'admin-tab--active' : ''}`}
        >
          <DollarSign size={16} strokeWidth={2} aria-hidden="true" />
          Global Parameters (₹350 Rule)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'categories'}
          onClick={() => setActiveTab('categories')}
          className={`admin-tab ${activeTab === 'categories' ? 'admin-tab--active' : ''}`}
        >
          <Layers size={16} strokeWidth={2} aria-hidden="true" />
          Category Defaults
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          onClick={() => {
            setActiveTab('history');
            loadHistory();
          }}
          className={`admin-tab ${activeTab === 'history' ? 'admin-tab--active' : ''}`}
        >
          <History size={16} strokeWidth={2} aria-hidden="true" />
          Audit Trail
        </button>
      </div>

      {activeTab === 'calculator' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: tokens.spacing[4] }}>
          <Card padding="lg">
            <h2 style={{ margin: `0 0 ${tokens.spacing[4]} 0`, fontSize: tokens.fontSize.lg, fontWeight: 700 }}>
              Simulation Parameters
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
              <Select
                label="Healthcare Service or Test"
                value={calcServiceId}
                onChange={(e) => setCalcServiceId(e.target.value)}
                options={services.map((s) => ({
                  value: s._id,
                  label: `[${s.categoryId?.name || 'General'}] ${s.name} — ₹${s.basePrice}`,
                }))}
              />

              <div>
                <span className="ui-field__label" style={{ display: 'block', marginBottom: tokens.spacing[1] }}>
                  Booking Plan Type
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: tokens.spacing[2] }}>
                  {(['SINGLE', 'WEEKLY', 'MONTHLY'] as const).map((p) => (
                    <Button
                      key={p}
                      type="button"
                      variant={calcPlan === p ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => setCalcPlan(p)}
                    >
                      {p}
                    </Button>
                  ))}
                </div>
              </div>

              <Input
                label="Simulate Coupon Discount (₹)"
                type="number"
                min={0}
                value={calcCouponDiscount}
                onChange={(e) => setCalcCouponDiscount(Math.max(0, Number(e.target.value)))}
                placeholder="0"
                leftAdornment={<IndianRupee size={16} strokeWidth={2} aria-hidden="true" />}
              />

              <Button
                type="button"
                variant="primary"
                size="lg"
                fullWidth
                onClick={handleRunCalculation}
                loading={calcLoading}
                loadingText="Computing breakdown..."
                leftIcon={<Calculator size={16} strokeWidth={2} />}
              >
                Calculate Authoritative Breakdown
              </Button>
            </div>
          </Card>

          <Card padding="lg">
            <h2 style={{ margin: `0 0 ${tokens.spacing[4]} 0`, fontSize: tokens.fontSize.lg, fontWeight: 700 }}>
              Calculated Breakdown
            </h2>

            {calcLoading ? (
              <SkeletonCard lines={5} />
            ) : calcResult ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
                <Card variant="subtle" padding="sm">
                  <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.textMuted, textTransform: 'uppercase' }}>
                    Rule Applied
                  </div>
                  <div style={{ fontWeight: 700, color: tokens.colors.text, fontSize: tokens.fontSize.sm, marginTop: '4px' }}>
                    {calcResult.pricingRuleApplied?.description}
                  </div>
                  <div style={{ marginTop: tokens.spacing[2] }}>
                    <Badge variant="info" hideIcon>
                      PRIORITY LEVEL: {calcResult.pricingRuleApplied?.level}
                    </Badge>
                  </div>
                </Card>

                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Original MRP:</span>
                    <strong>₹{calcResult.originalMrp}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Customer Base Price ({calcResult.discountPercent}% Off):</span>
                    <strong>₹{calcResult.customerPrice}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Visiting Charges (₹350 Rule):</span>
                    <strong style={{ color: calcResult.visitingCharges === 0 ? tokens.colors.successText : tokens.colors.warningText }}>
                      {calcResult.visitingCharges === 0 ? 'FREE (₹0)' : `+₹${calcResult.visitingCharges}`}
                    </strong>
                  </div>
                  {calcResult.couponDiscount > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: tokens.colors.successText }}>
                      <span>Coupon Discount:</span>
                      <strong>-₹{calcResult.couponDiscount}</strong>
                    </div>
                  ) : null}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: tokens.fontSize.lg,
                      fontWeight: 700,
                      padding: `${tokens.spacing[3]} 0`,
                      borderTop: `1px solid ${tokens.colors.border}`,
                      borderBottom: `1px solid ${tokens.colors.border}`,
                    }}
                  >
                    <span>Final Patient Payable:</span>
                    <span style={{ color: tokens.colors.primary }}>₹{calcResult.finalPayableAmount}</span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Platform Commission:</span>
                    <strong style={{ color: tokens.colors.warningText }}>₹{calcResult.platformCommission}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Provider / Centre Share:</span>
                    <strong style={{ color: tokens.colors.successText }}>₹{calcResult.providerEarnings}</strong>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<Calculator size={24} strokeWidth={2} />}
                title="No simulation run yet"
                description="Select parameters and run the calculator to inspect the full pricing breakdown."
              />
            )}
          </Card>
        </div>
      ) : null}

      {activeTab === 'global' ? (
        <Card padding="lg" style={{ maxWidth: '720px' }}>
          <h2 style={{ margin: `0 0 ${tokens.spacing[4]} 0`, fontSize: tokens.fontSize.lg, fontWeight: 700 }}>
            Application-Wide Global Rules (Level 1)
          </h2>

          <form
            onSubmit={handleSaveGlobalRule}
            noValidate
            style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
          >
            <Input
              label="Free Visiting Charges Subtotal Threshold (₹)"
              type="number"
              min={0}
              value={globalRule.freeVisitingThreshold}
              onChange={(e) => setGlobalRule({ ...globalRule, freeVisitingThreshold: Number(e.target.value) })}
              helperText={`Subtotals strictly above ₹${globalRule.freeVisitingThreshold} receive FREE visiting charges.`}
            />

            <Input
              label="Default Visiting Charge When At or Below Threshold (₹)"
              type="number"
              min={0}
              value={globalRule.defaultVisitCharge}
              onChange={(e) => setGlobalRule({ ...globalRule, defaultVisitCharge: Number(e.target.value) })}
            />

            <Input
              label="Default Platform Commission (%)"
              type="number"
              min={0}
              max={100}
              value={globalRule.defaultCommissionValue}
              onChange={(e) => setGlobalRule({ ...globalRule, defaultCommissionValue: Number(e.target.value) })}
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[4] }}>
              <Input
                label="Default Weekly Discount (%)"
                type="number"
                min={0}
                max={100}
                value={globalRule.packageDiscounts?.WEEKLY ?? 5}
                onChange={(e) =>
                  setGlobalRule({
                    ...globalRule,
                    packageDiscounts: { ...globalRule.packageDiscounts, WEEKLY: Number(e.target.value) },
                  })
                }
              />
              <Input
                label="Default Monthly Discount (%)"
                type="number"
                min={0}
                max={100}
                value={globalRule.packageDiscounts?.MONTHLY ?? 8}
                onChange={(e) =>
                  setGlobalRule({
                    ...globalRule,
                    packageDiscounts: { ...globalRule.packageDiscounts, MONTHLY: Number(e.target.value) },
                  })
                }
              />
            </div>

            <div>
              <Button
                type="submit"
                variant="primary"
                loading={loading}
                loadingText="Saving..."
                leftIcon={<Save size={16} strokeWidth={2} />}
              >
                Save Global Rules
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {activeTab === 'categories' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <Card padding="md">
            <h2 style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
              1. Physiotherapy Configured Packages
            </h2>
            <Table
              caption="Physiotherapy pricing packages"
              rowKey={(r) => r.pkg}
              data={[
                { pkg: 'Single Visit', price: '₹450', platform: '₹50', provider: '₹400' },
                { pkg: 'Weekly Package', price: '₹440 / visit', platform: '₹30', provider: '₹410' },
                { pkg: 'Monthly Package', price: '₹430 / visit', platform: '₹20', provider: '₹410' },
              ]}
              columns={[
                { key: 'pkg', header: 'Package', render: (r) => <strong>{r.pkg}</strong> },
                { key: 'price', header: 'Customer Price', render: (r) => r.price },
                { key: 'platform', header: 'Platform Share', render: (r) => <strong style={{ color: tokens.colors.warningText }}>{r.platform}</strong> },
                { key: 'provider', header: 'Provider Earning', render: (r) => <strong style={{ color: tokens.colors.successText }}>{r.provider}</strong> },
              ]}
            />
          </Card>

          <Card padding="md">
            <h2 style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
              2. Occupational Therapy Configured Packages
            </h2>
            <Table
              caption="Occupational therapy pricing packages"
              rowKey={(r) => r.pkg}
              data={[
                { pkg: 'Single Visit', price: '₹550', platform: '₹50', provider: '₹500' },
                { pkg: 'Weekly Package', price: '₹540 / visit', platform: '₹30', provider: '₹510' },
                { pkg: 'Monthly Package', price: '₹530 / visit', platform: '₹20', provider: '₹510' },
              ]}
              columns={[
                { key: 'pkg', header: 'Package', render: (r) => <strong>{r.pkg}</strong> },
                { key: 'price', header: 'Customer Price', render: (r) => r.price },
                { key: 'platform', header: 'Platform Share', render: (r) => <strong style={{ color: tokens.colors.warningText }}>{r.platform}</strong> },
                { key: 'provider', header: 'Provider Earning', render: (r) => <strong style={{ color: tokens.colors.successText }}>{r.provider}</strong> },
              ]}
            />
          </Card>

          <Card padding="md">
            <h2 style={{ margin: `0 0 ${tokens.spacing[2]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
              3. Elder Care Configured Rules
            </h2>
            <p style={{ margin: `0 0 ${tokens.spacing[1]} 0`, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary }}>
              Weekly: <strong>5% customer discount</strong>, <strong>15% platform commission</strong> (Provider receives 85%).
            </p>
            <p style={{ margin: 0, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary }}>
              Monthly: <strong>8% customer discount</strong>, <strong>12% platform commission</strong> (Provider receives 88%).
            </p>
          </Card>

          <Card padding="md">
            <h2 style={{ margin: `0 0 ${tokens.spacing[2]} 0`, fontSize: tokens.fontSize.base, fontWeight: 700 }}>
              4. Laboratory Test (Diagnostic Blood Tests)
            </h2>
            <p style={{ margin: `0 0 ${tokens.spacing[1]} 0`, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary }}>
              Platform Commission: <strong>20% standard</strong>. Diagnostic Centre Earnings: <strong>80%</strong>.
            </p>
            <p style={{ margin: 0, fontSize: tokens.fontSize.sm, color: tokens.colors.textSecondary }}>
              Visiting Charges: Combined subtotal strictly &gt; ₹350 = <strong>FREE (₹0)</strong>. Subtotal &le; ₹350 = <strong>₹30</strong>.
            </p>
          </Card>
        </div>
      ) : null}

      {activeTab === 'history' ? (
        <Card padding="md">
          <h2 style={{ margin: `0 0 ${tokens.spacing[3]} 0`, fontSize: tokens.fontSize.lg, fontWeight: 700 }}>
            Pricing Audit Log &amp; History
          </h2>
          <Table
            caption="Pricing audit log"
            loading={historyLoading}
            data={auditLogs}
            rowKey={(log) => log._id}
            emptyState={
              <EmptyState
                icon={<History size={24} strokeWidth={2} />}
                title="No pricing modification logs"
                description="Changes to global, category, or service pricing appear here."
              />
            }
            columns={[
              {
                key: 'ts',
                header: 'Timestamp',
                render: (log) => (
                  <span style={{ color: tokens.colors.textMuted, fontSize: tokens.fontSize.xs }}>
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                ),
              },
              { key: 'target', header: 'Target', render: (log) => <strong>{log.serviceName}</strong> },
              { key: 'action', header: 'Action', render: (log) => <Badge variant="info">{log.action}</Badge> },
              {
                key: 'by',
                header: 'Changed By',
                hideOnMobile: true,
                render: (log) => log.changedBy?.fullName || log.changedBy?.email || 'Admin',
              },
              {
                key: 'details',
                header: 'Details',
                render: (log) => (
                  <span style={{ color: tokens.colors.textSecondary, fontSize: tokens.fontSize.xs }}>
                    {log.reason || JSON.stringify(log.newValues || {})}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      ) : null}
    </div>
  );
};
