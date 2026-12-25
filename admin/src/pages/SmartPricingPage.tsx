import React, { useState, useEffect } from 'react';
import {
  Calculator,
  Sliders,
  DollarSign,
  Layers,
  History,
  CheckCircle,
  AlertCircle,
  Save,
  RotateCw,
  Sparkles,
  Percent,
} from 'lucide-react';
import adminApi from '../api/adminClient';
import { sortServicesWithLabPriceOrder } from '../utils/serviceSorting';

export const SmartPricingPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'calculator' | 'global' | 'categories' | 'history'>('calculator');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Global Rule State
  const [globalRule, setGlobalRule] = useState<any>({
    defaultCommissionType: 'PERCENTAGE',
    defaultCommissionValue: 20,
    freeVisitingThreshold: 350,
    defaultVisitCharge: 30,
    packageDiscounts: { WEEKLY: 5, MONTHLY: 8 },
  });

  // Services & Categories for Calculator
  const [services, setServices] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  // Calculator State
  const [calcServiceId, setCalcServiceId] = useState('');
  const [calcPlan, setCalcPlan] = useState<'SINGLE' | 'WEEKLY' | 'MONTHLY'>('SINGLE');
  const [calcCouponDiscount, setCalcCouponDiscount] = useState<number>(0);
  const [calcResult, setCalcResult] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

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
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveGlobalRule = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await adminApi.put('/pricing/global', globalRule);
      if (res.data?.success) {
        setGlobalRule(res.data.rule);
        setNotice({ type: 'success', message: 'Global pricing parameters saved successfully!' });
      }
    } catch (err: any) {
      setNotice({ type: 'error', message: err.response?.data?.message || 'Failed to update global rule' });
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
      setNotice({ type: 'error', message: err.response?.data?.message || 'Calculation preview failed' });
    } finally {
      setCalcLoading(false);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await adminApi.get('/pricing/history');
      if (res.data?.success) {
        setAuditLogs(res.data.logs);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const selectedServiceObj = services.find((s) => s._id === calcServiceId);

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sliders size={26} color="#0284c7" /> Smart Automatic Pricing Engine
          </h1>
          <p style={{ color: '#64748b', margin: '0.25rem 0 0 0', fontSize: '0.9rem' }}>
            3-Tier Hierarchical Pricing (<code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>Centre &gt; Service &gt; Category &gt; Global</code>) with Authoritative ₹350 Visiting Charge Threshold
          </p>
        </div>
      </div>

      {notice && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: notice.type === 'success' ? '#dcfce7' : '#fee2e2',
            color: notice.type === 'success' ? '#166534' : '#991b1b',
            fontWeight: 600,
          }}
        >
          {notice.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          <span>{notice.message}</span>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', marginBottom: '1.5rem' }}>
        <button
          onClick={() => setActiveTab('calculator')}
          style={{
            padding: '0.6rem 1.2rem',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.9rem',
            borderBottom: activeTab === 'calculator' ? '3px solid #0284c7' : '3px solid transparent',
            color: activeTab === 'calculator' ? '#0284c7' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <Calculator size={18} /> Dynamic Calculator Preview
        </button>
        <button
          onClick={() => setActiveTab('global')}
          style={{
            padding: '0.6rem 1.2rem',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.9rem',
            borderBottom: activeTab === 'global' ? '3px solid #0284c7' : '3px solid transparent',
            color: activeTab === 'global' ? '#0284c7' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <DollarSign size={18} /> Global Parameters (₹350 Rule)
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          style={{
            padding: '0.6rem 1.2rem',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.9rem',
            borderBottom: activeTab === 'categories' ? '3px solid #0284c7' : '3px solid transparent',
            color: activeTab === 'categories' ? '#0284c7' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <Layers size={18} /> Category Defaults
        </button>
        <button
          onClick={() => {
            setActiveTab('history');
            loadHistory();
          }}
          style={{
            padding: '0.6rem 1.2rem',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.9rem',
            borderBottom: activeTab === 'history' ? '3px solid #0284c7' : '3px solid transparent',
            color: activeTab === 'history' ? '#0284c7' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <History size={18} /> Audit Trail
        </button>
      </div>

      {/* TAB 1: CALCULATOR PREVIEW */}
      {activeTab === 'calculator' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          {/* Controls Card */}
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>
              Test Simulation Parameters
            </h3>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
                Select Healthcare Service / Blood Test:
              </label>
              <select
                value={calcServiceId}
                onChange={(e) => setCalcServiceId(e.target.value)}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
              >
                {services.map((s) => (
                  <option key={s._id} value={s._id}>
                    [{s.categoryId?.name || 'General'}] {s.name} — Base: ₹{s.basePrice}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
                Booking Plan Type:
              </label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {(['SINGLE', 'WEEKLY', 'MONTHLY'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCalcPlan(p)}
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: calcPlan === p ? '#0284c7' : '#cbd5e1',
                      background: calcPlan === p ? '#e0f2fe' : '#ffffff',
                      color: calcPlan === p ? '#0369a1' : '#475569',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
                Simulate Coupon Discount (₹):
              </label>
              <input
                type="number"
                min={0}
                value={calcCouponDiscount}
                onChange={(e) => setCalcCouponDiscount(Number(e.target.value))}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                placeholder="0"
              />
            </div>

            <button
              onClick={handleRunCalculation}
              disabled={calcLoading}
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '8px',
                background: '#0284c7',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
              }}
            >
              <Sparkles size={18} /> {calcLoading ? 'Computing Live Engine...' : 'Calculate Authoritative Breakdown'}
            </button>
          </div>

          {/* Breakdown Preview Card */}
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>
              Calculated Breakdown
            </h3>

            {calcResult ? (
              <div>
                <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Rule Applied</span>
                  <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.95rem', marginTop: '2px' }}>
                    {calcResult.pricingRuleApplied?.description}
                  </div>
                  <span style={{ display: 'inline-block', marginTop: '4px', fontSize: '0.75rem', padding: '2px 8px', borderRadius: 12, background: '#e0f2fe', color: '#0369a1', fontWeight: 700 }}>
                    PRIORITY LEVEL: {calcResult.pricingRuleApplied?.level}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#64748b' }}>Original MRP:</span>
                    <span style={{ fontWeight: 600 }}>₹{calcResult.originalMrp}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#64748b' }}>Customer Base Price ({calcResult.discountPercent}% Off):</span>
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>₹{calcResult.customerPrice}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#64748b' }}>Visiting Charges (Threshold ₹350 Rule):</span>
                    <span style={{ fontWeight: 700, color: calcResult.visitingCharges === 0 ? '#16a34a' : '#d97706' }}>
                      {calcResult.visitingCharges === 0 ? 'FREE (₹0)' : `+₹${calcResult.visitingCharges}`}
                    </span>
                  </div>
                  {calcResult.couponDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: '#16a34a' }}>
                      <span>Coupon Discount:</span>
                      <span style={{ fontWeight: 600 }}>-₹{calcResult.couponDiscount}</span>
                    </div>
                  )}
                  <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.5rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 800 }}>
                    <span style={{ color: '#0f172a' }}>Final Patient Payable:</span>
                    <span style={{ color: '#0284c7' }}>₹{calcResult.finalPayableAmount}</span>
                  </div>
                  <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.5rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>Platform Commission:</span>
                    <span style={{ fontWeight: 700, color: '#ea580c' }}>₹{calcResult.platformCommission}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>Provider / Centre Share:</span>
                    <span style={{ fontWeight: 700, color: '#16a34a' }}>₹{calcResult.providerEarnings}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#94a3b8' }}>
                <Calculator size={36} style={{ margin: '0 auto 0.5rem auto', opacity: 0.5 }} />
                <p style={{ margin: 0, fontSize: '0.9rem' }}>Select parameters and click Calculate to view live breakdown.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GLOBAL PARAMETERS */}
      {activeTab === 'global' && (
        <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.5rem', border: '1px solid #e2e8f0', maxWidth: '700px' }}>
          <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
            Application-Wide Global Rules (Level 1)
          </h3>

          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Free Visiting Charges Subtotal Threshold (₹):
            </label>
            <input
              type="number"
              value={globalRule.freeVisitingThreshold}
              onChange={(e) => setGlobalRule({ ...globalRule, freeVisitingThreshold: Number(e.target.value) })}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
            <small style={{ color: '#64748b', display: 'block', marginTop: '4px' }}>
              Strictly &gt; ₹{globalRule.freeVisitingThreshold} receives FREE visiting charges. Subtotal &le; ₹{globalRule.freeVisitingThreshold} incurs applicable charges.
            </small>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Default Visiting Charge when &le; Threshold (₹):
            </label>
            <input
              type="number"
              value={globalRule.defaultVisitCharge}
              onChange={(e) => setGlobalRule({ ...globalRule, defaultVisitCharge: Number(e.target.value) })}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Default Platform Commission (%):
            </label>
            <input
              type="number"
              value={globalRule.defaultCommissionValue}
              onChange={(e) => setGlobalRule({ ...globalRule, defaultCommissionValue: Number(e.target.value) })}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Default Weekly Discount (%):
              </label>
              <input
                type="number"
                value={globalRule.packageDiscounts?.WEEKLY || 5}
                onChange={(e) =>
                  setGlobalRule({
                    ...globalRule,
                    packageDiscounts: { ...globalRule.packageDiscounts, WEEKLY: Number(e.target.value) },
                  })
                }
                style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Default Monthly Discount (%):
              </label>
              <input
                type="number"
                value={globalRule.packageDiscounts?.MONTHLY || 8}
                onChange={(e) =>
                  setGlobalRule({
                    ...globalRule,
                    packageDiscounts: { ...globalRule.packageDiscounts, MONTHLY: Number(e.target.value) },
                  })
                }
                style={{ width: '100%', padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
            </div>
          </div>

          <button
            onClick={handleSaveGlobalRule}
            disabled={loading}
            style={{
              padding: '0.75rem 1.5rem',
              borderRadius: '8px',
              background: '#0284c7',
              color: '#ffffff',
              border: 'none',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <Save size={18} /> {loading ? 'Saving...' : 'Save Global Rules'}
          </button>
        </div>
      )}

      {/* TAB 3: CATEGORY DEFAULTS */}
      {activeTab === 'categories' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Physiotherapy Card */}
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              1. Physiotherapy Configured Packages
            </h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '0.5rem' }}>Package</th>
                  <th style={{ padding: '0.5rem' }}>Customer Price</th>
                  <th style={{ padding: '0.5rem' }}>Platform Share</th>
                  <th style={{ padding: '0.5rem' }}>Provider Earning</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.5rem', fontWeight: 600 }}>Single Visit</td>
                  <td style={{ padding: '0.5rem' }}>₹450</td>
                  <td style={{ padding: '0.5rem', color: '#ea580c', fontWeight: 600 }}>₹50</td>
                  <td style={{ padding: '0.5rem', color: '#16a34a', fontWeight: 600 }}>₹400</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.5rem', fontWeight: 600 }}>Weekly Package</td>
                  <td style={{ padding: '0.5rem' }}>₹440 / visit</td>
                  <td style={{ padding: '0.5rem', color: '#ea580c', fontWeight: 600 }}>₹30</td>
                  <td style={{ padding: '0.5rem', color: '#16a34a', fontWeight: 600 }}>₹410</td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', fontWeight: 600 }}>Monthly Package</td>
                  <td style={{ padding: '0.5rem' }}>₹430 / visit</td>
                  <td style={{ padding: '0.5rem', color: '#ea580c', fontWeight: 600 }}>₹20</td>
                  <td style={{ padding: '0.5rem', color: '#16a34a', fontWeight: 600 }}>₹410</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Occupational Therapy Card */}
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              2. Occupational Therapy Configured Packages
            </h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '0.5rem' }}>Package</th>
                  <th style={{ padding: '0.5rem' }}>Customer Price</th>
                  <th style={{ padding: '0.5rem' }}>Platform Share</th>
                  <th style={{ padding: '0.5rem' }}>Provider Earning</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.5rem', fontWeight: 600 }}>Single Visit</td>
                  <td style={{ padding: '0.5rem' }}>₹550</td>
                  <td style={{ padding: '0.5rem', color: '#ea580c', fontWeight: 600 }}>₹50</td>
                  <td style={{ padding: '0.5rem', color: '#16a34a', fontWeight: 600 }}>₹500</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.5rem', fontWeight: 600 }}>Weekly Package</td>
                  <td style={{ padding: '0.5rem' }}>₹540 / visit</td>
                  <td style={{ padding: '0.5rem', color: '#ea580c', fontWeight: 600 }}>₹30</td>
                  <td style={{ padding: '0.5rem', color: '#16a34a', fontWeight: 600 }}>₹510</td>
                </tr>
                <tr>
                  <td style={{ padding: '0.5rem', fontWeight: 600 }}>Monthly Package</td>
                  <td style={{ padding: '0.5rem' }}>₹530 / visit</td>
                  <td style={{ padding: '0.5rem', color: '#ea580c', fontWeight: 600 }}>₹20</td>
                  <td style={{ padding: '0.5rem', color: '#16a34a', fontWeight: 600 }}>₹510</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Elder Care Card */}
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              3. Elder Care Configured Rules
            </h4>
            <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', color: '#475569' }}>
              Weekly: <strong>5% customer discount</strong>, <strong>15% platform commission</strong> (Provider receives 85%).
            </p>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
              Monthly: <strong>8% customer discount</strong>, <strong>12% platform commission</strong> (Provider receives 88%).
            </p>
          </div>

          {/* Laboratory Test Card */}
          <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              4. Laboratory Test (Diagnostic Blood Tests)
            </h4>
            <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', color: '#475569' }}>
              Platform Commission: <strong>20% standard</strong>. Diagnostic Centre Earnings: <strong>80%</strong>.
            </p>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
              Visiting Charges: Combined subtotal strictly &gt; ₹350 = <strong>FREE (₹0)</strong>. Subtotal &le; ₹350 = <strong>₹30</strong>.
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT TRAIL */}
      {activeTab === 'history' && (
        <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
            Pricing Audit Log & History
          </h3>
          {auditLogs.length > 0 ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '0.5rem' }}>Timestamp</th>
                  <th style={{ padding: '0.5rem' }}>Target</th>
                  <th style={{ padding: '0.5rem' }}>Action</th>
                  <th style={{ padding: '0.5rem' }}>Changed By</th>
                  <th style={{ padding: '0.5rem' }}>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.5rem', color: '#64748b' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td style={{ padding: '0.5rem', fontWeight: 600 }}>{log.serviceName}</td>
                    <td style={{ padding: '0.5rem' }}>{log.action}</td>
                    <td style={{ padding: '0.5rem' }}>{log.changedBy?.fullName || log.changedBy?.email || 'Admin'}</td>
                    <td style={{ padding: '0.5rem', color: '#475569' }}>
                      {log.reason || JSON.stringify(log.newValues || {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
              No pricing modification logs found.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

