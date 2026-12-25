import React, { useEffect, useState, useMemo } from 'react';
import adminApi from '../api/adminClient';
import { sortServicesWithLabPriceOrder } from '../utils/serviceSorting';
import {
  PlusCircle,
  Edit3,
  Search,
  Filter,
  Percent,
  Check,
  X,
  Shield,
  Tag,
  History,
  DollarSign,
  Layers,
  Settings2,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Clock,
  Sparkles,
} from 'lucide-react';

type ActiveTab = 'SERVICES' | 'CATEGORY_DEFAULTS' | 'COUPONS' | 'AUDIT_LOGS';
type CommissionOption = 'PERCENTAGE' | 'FIXED' | 'MANUAL_PROVIDER' | 'MANUAL_COMMISSION' | 'INDEPENDENT';

export const ServiceManagementPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('SERVICES');
  const [categories, setCategories] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [categoryConfigs, setCategoryConfigs] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');

  // New Service / Therapy Modal
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [isCreatingLabTest, setIsCreatingLabTest] = useState(false);
  const [srvCatId, setSrvCatId] = useState('');
  const [srvName, setSrvName] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvTestCat, setSrvTestCat] = useState('');
  const [srvDuration, setSrvDuration] = useState(60);
  const [srvBasePrice, setSrvBasePrice] = useState<number>(450);
  const [srvOriginalPrice, setSrvOriginalPrice] = useState<number>(600);
  const [srvDiscountPercent, setSrvDiscountPercent] = useState<number>(25);
  const [srvCommissionType, setSrvCommissionType] = useState<CommissionOption>('PERCENTAGE');
  const [srvCommissionValue, setSrvCommissionValue] = useState<number>(20);
  const [srvPlatformCommission, setSrvPlatformCommission] = useState<number>(90);
  const [srvProviderPayout, setSrvProviderPayout] = useState<number>(360);
  const [srvReason, setSrvReason] = useState('');
  const [savingService, setSavingService] = useState(false);

  // Edit Service / Pricing Modal
  const [editingService, setEditingService] = useState<any | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTestCat, setEditTestCat] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editBasePrice, setEditBasePrice] = useState(0);
  const [editOriginalPrice, setEditOriginalPrice] = useState(0);
  const [editDiscountPercent, setEditDiscountPercent] = useState(0);
  const [editCommissionType, setEditCommissionType] = useState<CommissionOption>('PERCENTAGE');
  const [editCommissionValue, setEditCommissionValue] = useState(20);
  const [editPlatformCommission, setEditPlatformCommission] = useState(0);
  const [editProviderPayout, setEditProviderPayout] = useState(0);
  const [editReason, setEditReason] = useState('');
  const [editPlanPricing, setEditPlanPricing] = useState<any>({
    WEEKLY: { customerPrice: 0, platformCommission: 0, providerPayout: 0, isActive: true },
    MONTHLY: { customerPrice: 0, platformCommission: 0, providerPayout: 0, isActive: true },
  });
  const [editVisitChargeType, setEditVisitChargeType] = useState<'FREE' | 'PAID'>('FREE');
  const [editVisitChargeAmount, setEditVisitChargeAmount] = useState<number>(0);
  const [savingEdit, setSavingEdit] = useState(false);

  // Bulk Selection & Visit Charges State
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [bulkVisitChargeType, setBulkVisitChargeType] = useState<'FREE' | 'PAID'>('FREE');
  const [bulkVisitChargeAmount, setBulkVisitChargeAmount] = useState<number>(30);
  const [savingBulk, setSavingBulk] = useState(false);

  // Category Default Config Modal
  const [editingCatConfig, setEditingCatConfig] = useState<any | null>(null);
  const [catDefaultType, setCatDefaultType] = useState<CommissionOption>('PERCENTAGE');
  const [catDefaultValue, setCatDefaultValue] = useState<number>(20);
  const [catDefaultCommission, setCatDefaultCommission] = useState<number>(50);
  const [catReason, setCatReason] = useState('');
  const [savingCatConfig, setSavingCatConfig] = useState(false);

  // Coupon Creation & Management
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [cpnCode, setCpnCode] = useState('');
  const [cpnDesc, setCpnDesc] = useState('');
  const [cpnType, setCpnType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [cpnValue, setCpnValue] = useState<number>(10);
  const [cpnMaxDiscount, setCpnMaxDiscount] = useState<number>(100);
  const [cpnMinAmount, setCpnMinAmount] = useState<number>(400);
  const [cpnAllocation, setCpnAllocation] = useState<'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL'>('CAREPULSE');
  const [cpnUsageLimit, setCpnUsageLimit] = useState<number>(500);
  const [cpnExpiryDate, setCpnExpiryDate] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [cRes, sRes, cfgRes, cpnRes, logRes] = await Promise.all([
        adminApi.get('/services/categories'),
        adminApi.get('/services'),
        adminApi.get('/services/category-pricing').catch(() => ({ data: { success: true, configs: [] } })),
        adminApi.get('/coupons').catch(() => ({ data: { success: true, coupons: [] } })),
        adminApi.get('/services/audit-logs').catch(() => ({ data: { success: true, logs: [] } })),
      ]);

      if (cRes.data.success) {
        setCategories(cRes.data.categories);
        if (cRes.data.categories.length > 0 && !srvCatId) {
          setSrvCatId(cRes.data.categories[0]._id);
        }
      }
      if (sRes.data.success) setServices(sortServicesWithLabPriceOrder(sRes.data.services || []));
      if (cfgRes.data?.success) setCategoryConfigs(cfgRes.data.configs || []);
      if (cpnRes.data?.success) setCoupons(cpnRes.data.coupons || []);
      if (logRes.data?.success) setAuditLogs(logRes.data.logs || []);
    } catch (err) {
      console.error('Failed to load pricing and service management data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered Services List
  const filteredServices = useMemo(() => {
    const matched = services.filter((srv) => {
      const catId = typeof srv.categoryId === 'object' ? srv.categoryId?._id : srv.categoryId;
      const catSlug = typeof srv.categoryId === 'object' ? srv.categoryId?.slug : '';
      const catName = typeof srv.categoryId === 'object' ? srv.categoryId?.name : '';

      if (selectedCategoryFilter !== 'ALL') {
        if (catId !== selectedCategoryFilter && catSlug !== selectedCategoryFilter) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = srv.name?.toLowerCase().includes(q);
        const matchesCat = catName?.toLowerCase().includes(q);
        const matchesTest = srv.testCategory?.toLowerCase().includes(q);
        if (!matchesName && !matchesCat && !matchesTest) return false;
      }

      return true;
    });
    return sortServicesWithLabPriceOrder(matched);
  }, [services, selectedCategoryFilter, searchQuery]);

  // Financial Live Recalculator Helper
  const recalculateFinancials = (
    base: number,
    discount: number,
    type: CommissionOption,
    val: number,
    manualComm: number,
    manualProv: number
  ) => {
    const custDiscount = Math.round(base * (discount / 100));
    const finalPrice = Math.max(0, base - custDiscount);

    let comm = 0;
    let prov = 0;

    if (type === 'PERCENTAGE') {
      comm = Math.round(finalPrice * (val / 100));
      prov = finalPrice - comm;
    } else if (type === 'FIXED') {
      comm = Math.min(finalPrice, Math.round(val));
      prov = finalPrice - comm;
    } else if (type === 'MANUAL_PROVIDER') {
      prov = Math.min(finalPrice, Math.round(manualProv));
      comm = finalPrice - prov;
    } else if (type === 'MANUAL_COMMISSION') {
      comm = Math.min(finalPrice, Math.round(manualComm));
      prov = finalPrice - comm;
    } else if (type === 'INDEPENDENT') {
      comm = Math.round(manualComm);
      prov = Math.round(manualProv);
    }

    const isReconciled = finalPrice === comm + prov;
    const diff = finalPrice - (comm + prov);

    return { finalPrice, comm, prov, isReconciled, diff };
  };

  // Open Edit Service Modal
  const handleOpenEdit = (srv: any) => {
    setEditingService(srv);
    setEditName(srv.name || '');
    setEditDesc(srv.description || '');
    setEditTestCat(srv.testCategory || '');
    setEditDuration(srv.durationMinutes || 60);

    const bPrice = Number(srv.basePrice) || 0;
    const oPrice = Number(srv.originalPrice) || Math.round(bPrice / 0.8) || bPrice;
    const dPercent = srv.discountPercent !== undefined && srv.discountPercent > 0
      ? srv.discountPercent
      : (oPrice > bPrice ? Math.round(((oPrice - bPrice) / oPrice) * 100) : 0);

    const commType: CommissionOption = srv.commissionType || 'PERCENTAGE';
    const commVal = srv.commissionValue !== undefined ? srv.commissionValue : 20;

    // Calculate default commission/payout if not yet recorded in DB
    const finalCust = Math.max(0, bPrice - Math.round(bPrice * (dPercent / 100)));
    const defaultComm = srv.platformCommission !== undefined
      ? srv.platformCommission
      : (commType === 'FIXED' ? Math.min(finalCust, commVal) : Math.round(finalCust * (commVal / 100)));
    const defaultProv = srv.providerPayout !== undefined ? srv.providerPayout : (finalCust - defaultComm);

    setEditBasePrice(bPrice);
    setEditOriginalPrice(oPrice);
    setEditDiscountPercent(dPercent);
    setEditCommissionType(commType);
    setEditCommissionValue(commVal);
    setEditPlatformCommission(defaultComm);
    setEditProviderPayout(defaultProv);
    setEditVisitChargeType(srv.visitChargeType === 'PAID' ? 'PAID' : 'FREE');
    setEditVisitChargeAmount(Number(srv.visitChargeAmount) || 0);
    setEditReason('');

    // Plan pricing defaults
    if (srv.planPricing) {
      setEditPlanPricing(srv.planPricing);
    } else {
      setEditPlanPricing({
        WEEKLY: {
          customerPrice: Math.round(finalCust * 0.98),
          platformCommission: Math.max(0, defaultComm - 20),
          providerPayout: Math.round(finalCust * 0.98) - Math.max(0, defaultComm - 20),
          isActive: true,
        },
        MONTHLY: {
          customerPrice: Math.round(finalCust * 0.95),
          platformCommission: Math.max(0, defaultComm - 30),
          providerPayout: Math.round(finalCust * 0.95) - Math.max(0, defaultComm - 30),
          isActive: true,
        },
      });
    }
  };

  // Save Service Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;

    const { finalPrice, comm, prov, isReconciled, diff } = recalculateFinancials(
      editBasePrice,
      editDiscountPercent,
      editCommissionType,
      editCommissionValue,
      editPlatformCommission,
      editProviderPayout
    );

    if (!isReconciled) {
      alert(`Financial Reconciliation Error: Final Customer Price (₹${finalPrice}) must strictly equal Platform Commission (₹${comm}) + Provider Payout (₹${prov}). Discrepancy is ₹${diff}. Please correct before saving.`);
      return;
    }

    setSavingEdit(true);
    try {
      const res = await adminApi.put(`/services/${editingService._id}`, {
        name: editName,
        description: editDesc,
        testCategory: editTestCat || undefined,
        basePrice: Number(editBasePrice),
        originalPrice: Number(editOriginalPrice),
        discountPercent: Number(editDiscountPercent),
        durationMinutes: Number(editDuration),
        commissionType: editCommissionType,
        commissionValue: Number(editCommissionValue),
        platformCommission: Number(comm),
        providerPayout: Number(prov),
        planPricing: editPlanPricing,
        visitChargeType: editVisitChargeType,
        visitChargeAmount: editVisitChargeType === 'PAID' ? Number(editVisitChargeAmount) : 0,
        reason: editReason || 'Admin updated pricing, visit charges and commission allocation',
      });

      if (res.data.success) {
        setEditingService(null);
        fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update service pricing');
    } finally {
      setSavingEdit(false);
    }
  };

  // Quick toggle visit charges between FREE and PAID directly from table
  const handleQuickToggleVisitCharge = async (srv: any) => {
    const newType = srv.visitChargeType === 'PAID' ? 'FREE' : 'PAID';
    const newAmount = newType === 'PAID' ? (srv.visitChargeAmount > 0 ? srv.visitChargeAmount : 30) : 0;
    try {
      const res = await adminApi.put(`/services/${srv._id}`, {
        visitChargeType: newType,
        visitChargeAmount: newAmount,
        reason: `Admin quick toggled visit charges to ${newType}`,
      });
      if (res.data.success) {
        fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to toggle visit charges');
    }
  };

  // Bulk Apply Visit Charges to Selected Tests
  const handleBulkApplyVisitCharges = async (type: 'FREE' | 'PAID', amount: number) => {
    if (selectedServiceIds.length === 0) {
      alert('Please select at least one test from the table.');
      return;
    }
    setSavingBulk(true);
    try {
      const res = await adminApi.post('/services/bulk-visit-charges', {
        serviceIds: selectedServiceIds,
        visitChargeType: type,
        visitChargeAmount: amount,
        reason: `Bulk updated visit charges to ${type} (₹${amount})`,
      });
      if (res.data.success) {
        alert(res.data.message || 'Bulk visit charges updated successfully');
        setSelectedServiceIds([]);
        fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to apply bulk visit charges');
    } finally {
      setSavingBulk(false);
    }
  };

  // Toggle selection for a single service
  const handleToggleSelectService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Select / Deselect All visible services
  const handleToggleSelectAll = () => {
    const visibleIds = filteredServices.map((s) => s._id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedServiceIds.includes(id));
    if (allSelected) {
      setSelectedServiceIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedServiceIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // Create New Service / Therapy / Lab Test
  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const { finalPrice, comm, prov, isReconciled, diff } = recalculateFinancials(
      srvBasePrice,
      srvDiscountPercent,
      srvCommissionType,
      srvCommissionValue,
      srvPlatformCommission,
      srvProviderPayout
    );

    if (!isReconciled) {
      alert(`Financial Reconciliation Error: Final Customer Price (₹${finalPrice}) must strictly equal Platform Commission (₹${comm}) + Provider Payout (₹${prov}). Discrepancy: ₹${diff}.`);
      return;
    }

    setSavingService(true);
    try {
      const res = await adminApi.post('/services', {
        categoryId: srvCatId,
        name: srvName,
        description: srvDesc,
        testCategory: srvTestCat || undefined,
        basePrice: Number(srvBasePrice),
        originalPrice: Number(srvOriginalPrice),
        discountPercent: Number(srvDiscountPercent),
        durationMinutes: Number(srvDuration),
        commissionType: srvCommissionType,
        commissionValue: Number(srvCommissionValue),
        platformCommission: Number(comm),
        providerPayout: Number(prov),
        reason: srvReason || 'Admin created new service/therapy with custom pricing',
      });

      if (res.data.success) {
        setShowServiceModal(false);
        setSrvName('');
        setSrvDesc('');
        setSrvTestCat('');
        fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create service');
    } finally {
      setSavingService(false);
    }
  };

  // Toggle Service Status
  const handleToggleStatus = async (id: string) => {
    try {
      const res = await adminApi.patch(`/services/${id}/toggle`);
      if (res.data.success) fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Toggle failed');
    }
  };

  // Save Category Default Config
  const handleSaveCatConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatConfig) return;
    setSavingCatConfig(true);
    try {
      const catId = editingCatConfig.categoryId?._id || editingCatConfig.categoryId;
      const res = await adminApi.put(`/services/category-pricing/${catId}`, {
        defaultCommissionType: catDefaultType,
        defaultCommissionValue: Number(catDefaultValue),
        defaultPlatformCommission: Number(catDefaultCommission),
        reason: catReason || 'Admin modified category default commission rule',
      });
      if (res.data.success) {
        setEditingCatConfig(null);
        fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update category defaults');
    } finally {
      setSavingCatConfig(false);
    }
  };

  // Create Coupon
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCoupon(true);
    try {
      const res = await adminApi.post('/coupons', {
        code: cpnCode,
        description: cpnDesc,
        discountType: cpnType,
        discountValue: Number(cpnValue),
        maxDiscount: cpnType === 'PERCENTAGE' ? Number(cpnMaxDiscount) : undefined,
        minBookingAmount: Number(cpnMinAmount),
        financialAllocation: cpnAllocation,
        usageLimit: Number(cpnUsageLimit),
        expiryDate: cpnExpiryDate || undefined,
      });

      if (res.data.success) {
        setShowCouponModal(false);
        setCpnCode('');
        setCpnDesc('');
        fetchData();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Coupon creation failed');
    } finally {
      setSavingCoupon(false);
    }
  };

  // Toggle Coupon Status
  const handleToggleCoupon = async (id: string) => {
    try {
      const res = await adminApi.patch(`/coupons/${id}/toggle`);
      if (res.data.success) fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to toggle coupon');
    }
  };

  // Delete Coupon
  const handleDeleteCoupon = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this promotional coupon code?')) return;
    try {
      const res = await adminApi.delete(`/coupons/${id}`);
      if (res.data.success) fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete coupon');
    }
  };

  // Live Recalculation for Service Edit Form
  const editCalc = useMemo(() => {
    return recalculateFinancials(
      editBasePrice,
      editDiscountPercent,
      editCommissionType,
      editCommissionValue,
      editPlatformCommission,
      editProviderPayout
    );
  }, [
    editBasePrice,
    editDiscountPercent,
    editCommissionType,
    editCommissionValue,
    editPlatformCommission,
    editProviderPayout,
  ]);

  // Live Recalculation for Service Create Form
  const srvCalc = useMemo(() => {
    return recalculateFinancials(
      srvBasePrice,
      srvDiscountPercent,
      srvCommissionType,
      srvCommissionValue,
      srvPlatformCommission,
      srvProviderPayout
    );
  }, [
    srvBasePrice,
    srvDiscountPercent,
    srvCommissionType,
    srvCommissionValue,
    srvPlatformCommission,
    srvProviderPayout,
  ]);

  return (
    <div>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0 }}>Service, Pricing & Revenue Management</h1>
            <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', fontSize: '0.75rem', fontWeight: 800, padding: '0.2rem 0.6rem', borderRadius: '20px' }}>
              ADMIN-CONTROLLED
            </span>
          </div>
          <p style={{ color: '#64748b', marginTop: '0.25rem' }}>
            Control prices, customer discounts, platform commission, provider payouts, recurring plans, and coupons in real time without redeployment.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button onClick={() => setShowCouponModal(true)} className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Tag size={16} /> Create Coupon
          </button>
          <button onClick={() => setShowServiceModal(true)} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <PlusCircle size={16} /> Add Service / Therapy
          </button>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '2px solid #e2e8f0', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('SERVICES')}
          style={{
            padding: '0.75rem 1.25rem',
            border: 'none',
            background: 'none',
            fontWeight: activeTab === 'SERVICES' ? 800 : 600,
            color: activeTab === 'SERVICES' ? '#0284c7' : '#64748b',
            borderBottom: activeTab === 'SERVICES' ? '3px solid #0284c7' : '3px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Layers size={18} /> Services Catalog ({services.length})
        </button>
        <button
          onClick={() => setActiveTab('CATEGORY_DEFAULTS')}
          style={{
            padding: '0.75rem 1.25rem',
            border: 'none',
            background: 'none',
            fontWeight: activeTab === 'CATEGORY_DEFAULTS' ? 800 : 600,
            color: activeTab === 'CATEGORY_DEFAULTS' ? '#0284c7' : '#64748b',
            borderBottom: activeTab === 'CATEGORY_DEFAULTS' ? '3px solid #0284c7' : '3px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Settings2 size={18} /> Category Defaults
        </button>
        <button
          onClick={() => setActiveTab('COUPONS')}
          style={{
            padding: '0.75rem 1.25rem',
            border: 'none',
            background: 'none',
            fontWeight: activeTab === 'COUPONS' ? 800 : 600,
            color: activeTab === 'COUPONS' ? '#0284c7' : '#64748b',
            borderBottom: activeTab === 'COUPONS' ? '3px solid #0284c7' : '3px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Tag size={18} /> Coupons & Discounts ({coupons.length})
        </button>
        <button
          onClick={() => setActiveTab('AUDIT_LOGS')}
          style={{
            padding: '0.75rem 1.25rem',
            border: 'none',
            background: 'none',
            fontWeight: activeTab === 'AUDIT_LOGS' ? 800 : 600,
            color: activeTab === 'AUDIT_LOGS' ? '#0284c7' : '#64748b',
            borderBottom: activeTab === 'AUDIT_LOGS' ? '3px solid #0284c7' : '3px solid transparent',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <History size={18} /> Pricing Audit Trail ({auditLogs.length})
        </button>
      </div>

      {/* TAB 1: SERVICES CATALOG */}
      {activeTab === 'SERVICES' && (
        <div>
          {/* Filter and Search Bar */}
          <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '12px', border: '1px solid var(--border)', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                onClick={() => setSelectedCategoryFilter('ALL')}
                className={`btn btn-sm ${selectedCategoryFilter === 'ALL' ? 'btn-primary' : 'btn-outline'}`}
              >
                All Categories ({services.length})
              </button>
              {categories.map((c) => (
                <button
                  key={c._id}
                  onClick={() => setSelectedCategoryFilter(c._id)}
                  className={`btn btn-sm ${selectedCategoryFilter === c._id ? 'btn-primary' : 'btn-outline'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: '280px' }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Search therapy, CBC, service..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: '2.25rem', width: '100%', fontSize: '0.875rem' }}
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '3rem', textAlign: 'center' }}>Loading services and pricing rules...</div>
          ) : (
            <div>
              {/* Bulk Visit Charges Action Bar */}
              {selectedServiceIds.length > 0 && (
                <div
                  style={{
                    backgroundColor: '#0f172a',
                    color: 'white',
                    padding: '0.85rem 1.25rem',
                    borderRadius: '10px',
                    marginBottom: '1rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.85rem', backgroundColor: '#0284c7', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                      {selectedServiceIds.length} Selected
                    </span>
                    <span style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>Bulk Update Visit Charges for Selected Tests:</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={savingBulk}
                      onClick={() => handleBulkApplyVisitCharges('FREE', 0)}
                      style={{ backgroundColor: '#16a34a', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      ✓ Set FREE (₹0)
                    </button>
                    <button
                      type="button"
                      disabled={savingBulk}
                      onClick={() => handleBulkApplyVisitCharges('PAID', 20)}
                      style={{ backgroundColor: '#334155', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Set ₹20
                    </button>
                    <button
                      type="button"
                      disabled={savingBulk}
                      onClick={() => handleBulkApplyVisitCharges('PAID', 30)}
                      style={{ backgroundColor: '#334155', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Set ₹30
                    </button>
                    <button
                      type="button"
                      disabled={savingBulk}
                      onClick={() => handleBulkApplyVisitCharges('PAID', 50)}
                      style={{ backgroundColor: '#334155', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Set ₹50
                    </button>
                    <button
                      type="button"
                      disabled={savingBulk}
                      onClick={() => handleBulkApplyVisitCharges('PAID', 100)}
                      style={{ backgroundColor: '#334155', color: 'white', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Set ₹100
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedServiceIds([])}
                      style={{ backgroundColor: 'transparent', color: '#94a3b8', border: '1px solid #475569', padding: '0.4rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Clear Selection
                    </button>
                  </div>
                </div>
              )}

              <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredServices.length > 0 && filteredServices.every((s) => selectedServiceIds.includes(s._id))}
                          onChange={handleToggleSelectAll}
                          title="Select / Deselect All Visible Services"
                          style={{ cursor: 'pointer' }}
                        />
                      </th>
                      <th>Service / Diagnostic Test</th>
                      <th>Category</th>
                      <th>Test Price</th>
                      <th>Customer Discount</th>
                      <th>Visit Charges</th>
                      <th>Patient Pays</th>
                      <th>Vitlojas Commission</th>
                      <th>Provider Payout</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredServices.length === 0 ? (
                      <tr>
                        <td colSpan={11} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                          No services found matching filters.
                        </td>
                      </tr>
                    ) : (
                      filteredServices.map((srv) => {
                        const base = Number(srv.basePrice) || 0;
                        const orig = Number(srv.originalPrice) || Math.round(base / 0.8) || base;
                        const disc = srv.discountPercent || (orig > base ? Math.round(((orig - base) / orig) * 100) : 0);
                        const vCharge = srv.visitChargeType === 'PAID' ? (Number(srv.visitChargeAmount) || 0) : 0;
                        const patientTotal = base + vCharge;

                        const comm = srv.platformCommission !== undefined
                          ? srv.platformCommission
                          : Math.round(base * 0.2);
                        const prov = srv.providerPayout !== undefined
                          ? srv.providerPayout
                          : (base - comm);

                        const isSelected = selectedServiceIds.includes(srv._id);

                        return (
                          <tr key={srv._id} style={{ backgroundColor: isSelected ? '#f0f9ff' : undefined }}>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectService(srv._id)}
                                style={{ cursor: 'pointer' }}
                              />
                            </td>
                            <td style={{ fontWeight: 700 }}>
                              {srv.name}
                              {srv.testCategory && (
                                <span style={{ display: 'block', fontSize: '0.75rem', color: '#0284c7', fontWeight: 600 }}>
                                  {srv.testCategory}
                                </span>
                              )}
                            </td>
                            <td>
                              <span style={{ background: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 600 }}>
                                {srv.categoryId?.name || 'General'}
                              </span>
                            </td>
                            <td style={{ fontWeight: 800, color: '#0284c7', fontSize: '1.05rem' }}>
                              ₹{base}
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <span style={{ backgroundColor: '#dcfce7', color: '#15803d', fontWeight: 800, padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.75rem', width: 'fit-content' }}>
                                  {disc}% OFF
                                </span>
                                <span style={{ color: '#94a3b8', fontSize: '0.75rem', textDecoration: 'line-through' }}>
                                  MRP ₹{orig}
                                </span>
                              </div>
                            </td>
                            {/* Visit Charges Column */}
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                {srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0 ? (
                                  <span
                                    onClick={() => handleQuickToggleVisitCharge(srv)}
                                    title="Click to quickly toggle to FREE (₹0)"
                                    style={{
                                      backgroundColor: '#e0f2fe',
                                      color: '#0369a1',
                                      fontWeight: 800,
                                      padding: '0.2rem 0.55rem',
                                      borderRadius: '6px',
                                      fontSize: '0.75rem',
                                      cursor: 'pointer',
                                      border: '1px solid #bae6fd',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.25rem',
                                    }}
                                  >
                                    ₹{srv.visitChargeAmount}
                                  </span>
                                ) : (
                                  <span
                                    onClick={() => handleQuickToggleVisitCharge(srv)}
                                    title="Click to quickly toggle to Paid (₹30)"
                                    style={{
                                      backgroundColor: '#dcfce7',
                                      color: '#15803d',
                                      fontWeight: 800,
                                      padding: '0.2rem 0.55rem',
                                      borderRadius: '6px',
                                      fontSize: '0.75rem',
                                      cursor: 'pointer',
                                      border: '1px solid #bbf7d0',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.25rem',
                                    }}
                                  >
                                    ✓ FREE
                                  </span>
                                )}
                              </div>
                            </td>
                            {/* Total Patient Pays Column */}
                            <td>
                              <span style={{ fontWeight: 900, color: '#0f172a', fontSize: '1.05rem' }}>
                                ₹{patientTotal}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 700, color: '#0369a1' }}>
                                ₹{comm}
                              </span>
                              <span style={{ display: 'block', fontSize: '0.7rem', color: '#64748b' }}>
                                {srv.commissionType === 'FIXED' ? 'Fixed Fee' : `${srv.commissionValue || 20}%`}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 700, color: '#16a34a' }}>
                                ₹{prov}
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${srv.isActive ? 'badge-verified' : 'badge-rejected'}`}>
                                {srv.isActive ? 'Active' : 'Disabled'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                                <button
                                  onClick={() => handleOpenEdit(srv)}
                                  className="btn btn-outline btn-sm"
                                  title="Configure Pricing, Visit Charges & Revenue"
                                  style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                >
                                  <Edit3 size={14} /> Configure
                                </button>
                                <button onClick={() => handleToggleStatus(srv._id)} className="btn btn-outline btn-sm">
                                  {srv.isActive ? 'Disable' : 'Enable'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CATEGORY DEFAULTS */}
      {activeTab === 'CATEGORY_DEFAULTS' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
          {categoryConfigs.map((cfg) => {
            const catName = cfg.categoryId?.name || cfg.categorySlug;
            return (
              <div
                key={cfg.categorySlug}
                style={{
                  background: 'white',
                  borderRadius: '12px',
                  border: '1px solid var(--border)',
                  padding: '1.5rem',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.03)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>{catName}</h3>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Category Default Financials</span>
                  </div>
                  <button
                    onClick={() => {
                      setEditingCatConfig(cfg);
                      setCatDefaultType(cfg.defaultCommissionType || 'PERCENTAGE');
                      setCatDefaultValue(cfg.defaultCommissionValue || 20);
                      setCatDefaultCommission(cfg.defaultPlatformCommission || 50);
                      setCatReason('');
                    }}
                    className="btn btn-outline btn-sm"
                  >
                    <Edit3 size={14} /> Edit Defaults
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Default Commission Type:</span>
                    <strong>{cfg.defaultCommissionType}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Default Value:</span>
                    <strong style={{ color: '#0284c7' }}>
                      {cfg.defaultCommissionType === 'PERCENTAGE' ? `${cfg.defaultCommissionValue}%` : `₹${cfg.defaultCommissionValue}`}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Platform Baseline Fee:</span>
                    <strong>₹{cfg.defaultPlatformCommission || 50}</strong>
                  </div>
                </div>

                <div style={{ backgroundColor: '#f8fafc', padding: '0.75rem', borderRadius: '8px', fontSize: '0.75rem', color: '#64748b' }}>
                  <strong>Priority Rule:</strong> Individual service pricing overrides this category default. Missing values safely inherit this baseline.
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: COUPONS & DISCOUNT ENGINE */}
      {activeTab === 'COUPONS' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Promotional Coupon Codes & Revenue Impact Policies</h3>
            <button onClick={() => setShowCouponModal(true)} className="btn btn-primary btn-sm">
              <PlusCircle size={14} /> Add New Coupon
            </button>
          </div>

          <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Coupon Code</th>
                  <th>Discount</th>
                  <th>Min Booking</th>
                  <th>Financial Impact Allocation</th>
                  <th>Usage Limit</th>
                  <th>Used Count</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No promotional coupons created yet. Click "Add New Coupon" above.
                    </td>
                  </tr>
                ) : (
                  coupons.map((cpn) => (
                    <tr key={cpn._id}>
                      <td style={{ fontWeight: 800, color: '#0f172a' }}>
                        <span style={{ backgroundColor: '#f1f5f9', padding: '0.2rem 0.6rem', borderRadius: '4px', letterSpacing: '0.5px' }}>
                          {cpn.code}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: '#16a34a' }}>
                        {cpn.discountType === 'PERCENTAGE' ? `${cpn.discountValue}% OFF` : `₹${cpn.discountValue} OFF`}
                        {cpn.maxDiscount && (
                          <span style={{ display: 'block', fontSize: '0.7rem', color: '#64748b' }}>
                            Max ₹{cpn.maxDiscount}
                          </span>
                        )}
                      </td>
                      <td>₹{cpn.minBookingAmount || 0}</td>
                      <td>
                        <span
                          style={{
                            backgroundColor: cpn.financialAllocation === 'CAREPULSE' ? '#e0f2fe' : (cpn.financialAllocation === 'PROVIDER' ? '#fef3c7' : '#f3e8ff'),
                            color: cpn.financialAllocation === 'CAREPULSE' ? '#0369a1' : (cpn.financialAllocation === 'PROVIDER' ? '#b45309' : '#7e22ce'),
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                        >
                          {cpn.financialAllocation === 'CAREPULSE' ? 'Vitlojas Commission Absorbs' : (cpn.financialAllocation === 'PROVIDER' ? 'Provider Payout Absorbs' : 'Proportional Split')}
                        </span>
                      </td>
                      <td>{cpn.usageLimit || 'Unlimited'}</td>
                      <td style={{ fontWeight: 700 }}>{cpn.usedCount || 0}</td>
                      <td>
                        <span className={`badge ${cpn.isActive ? 'badge-verified' : 'badge-rejected'}`}>
                          {cpn.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                          <button onClick={() => handleToggleCoupon(cpn._id)} className="btn btn-outline btn-sm">
                            {cpn.isActive ? 'Disable' : 'Enable'}
                          </button>
                          <button onClick={() => handleDeleteCoupon(cpn._id)} className="btn btn-outline btn-sm" style={{ color: '#dc2626' }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PRICING AUDIT LOG */}
      {activeTab === 'AUDIT_LOGS' && (
        <div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem' }}>
            Authoritative Pricing & Commission Audit Trail
          </h3>
          <div style={{ overflowX: 'auto', backgroundColor: 'white', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Admin</th>
                  <th>Target Type</th>
                  <th>Target Name</th>
                  <th>Reason / Action</th>
                  <th>Version</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No pricing changes logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log._id}>
                      <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td style={{ fontWeight: 600 }}>{log.adminName}</td>
                      <td>
                        <span style={{ background: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                          {log.targetType}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700 }}>{log.targetName}</td>
                      <td>{log.reason}</td>
                      <td>v{log.version || 1}</td>
                      <td style={{ fontSize: '0.75rem', color: '#475569' }}>
                        {log.newValues?.finalCustomerPrice && (
                          <span>
                            Price: ₹{log.newValues.finalCustomerPrice} | Comm: ₹{log.newValues.platformCommission} | Payout: ₹{log.newValues.providerPayout}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EDIT SERVICE & PRICING MODAL */}
      {editingService && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'white', padding: '2rem', borderRadius: '16px', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Configure Service Pricing & Commission</h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Service ID: {editingService._id} (v{editingService.pricingVersion || 1})</span>
              </div>
              <button onClick={() => setEditingService(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              {/* Basic Fields */}
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Service / Diagnostic Test Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Duration (Minutes)</label>
                  <input
                    type="number"
                    required
                    min={15}
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Test Category (For Laboratory Tests)</label>
                  <input
                    type="text"
                    value={editTestCat}
                    onChange={(e) => setEditTestCat(e.target.value)}
                    className="form-input"
                    placeholder="e.g. Haematology, Lipid Profile"
                  />
                </div>
              </div>

              {/* Price & Discount */}
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: '0.75rem', color: '#0f172a' }}>1. Customer Price & Promotional Discount</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Base / Final Price (₹)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={editBasePrice}
                      onChange={(e) => setEditBasePrice(Number(e.target.value))}
                      className="form-input"
                      style={{ fontWeight: 800, color: '#0284c7' }}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Original MRP (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={editOriginalPrice}
                      onChange={(e) => setEditOriginalPrice(Number(e.target.value))}
                      className="form-input"
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Discount (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={editDiscountPercent}
                      onChange={(e) => setEditDiscountPercent(Number(e.target.value))}
                      className="form-input"
                    />
                  </div>
                </div>
                <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#16a34a', fontWeight: 600 }}>
                  Discounted Test Price: ₹{editCalc.finalPrice} (saves ₹{Math.max(0, editOriginalPrice - editCalc.finalPrice)})
                </div>
              </div>

              {/* Individual Blood Test Visit Charges Control */}
              <div style={{ backgroundColor: '#f0fdf4', padding: '1rem', borderRadius: '8px', border: '1px solid #bbf7d0', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 800, color: '#166534', margin: 0 }}>
                    2. Home Visit Charges Control
                  </h4>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.5rem',
                      borderRadius: '4px',
                      backgroundColor: editVisitChargeType === 'FREE' ? '#dcfce7' : '#e0f2fe',
                      color: editVisitChargeType === 'FREE' ? '#15803d' : '#0369a1',
                      border: editVisitChargeType === 'FREE' ? '1px solid #bbf7d0' : '1px solid #bae6fd',
                    }}
                  >
                    {editVisitChargeType === 'FREE' ? '✓ FREE (₹0)' : `Charges Apply: ₹${editVisitChargeAmount}`}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setEditVisitChargeType('FREE');
                      setEditVisitChargeAmount(0);
                    }}
                    style={{
                      padding: '0.65rem 0.75rem',
                      borderRadius: '8px',
                      border: editVisitChargeType === 'FREE' ? '2px solid #16a34a' : '1px solid #cbd5e1',
                      backgroundColor: editVisitChargeType === 'FREE' ? '#dcfce7' : '#ffffff',
                      color: editVisitChargeType === 'FREE' ? '#166534' : '#475569',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: '0.85rem' }}>Option A: Free Visit</div>
                    <div style={{ fontSize: '0.7rem', color: '#15803d', marginTop: '0.2rem' }}>
                      Visit Charges = ₹0 (Patient sees 'Visit Charges FREE')
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditVisitChargeType('PAID');
                      if (editVisitChargeAmount <= 0) setEditVisitChargeAmount(30);
                    }}
                    style={{
                      padding: '0.65rem 0.75rem',
                      borderRadius: '8px',
                      border: editVisitChargeType === 'PAID' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                      backgroundColor: editVisitChargeType === 'PAID' ? '#e0f2fe' : '#ffffff',
                      color: editVisitChargeType === 'PAID' ? '#0369a1' : '#475569',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: '0.85rem' }}>Option B: Charges Apply</div>
                    <div style={{ fontSize: '0.7rem', color: '#0284c7', marginTop: '0.2rem' }}>
                      Custom visit charge amount (e.g. ₹20, ₹30, ₹50, ₹100)
                    </div>
                  </button>
                </div>

                {editVisitChargeType === 'PAID' && (
                  <div style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>
                      Visit Charge Amount (₹)
                    </label>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        min={1}
                        value={editVisitChargeAmount}
                        onChange={(e) => setEditVisitChargeAmount(Math.max(0, Number(e.target.value)))}
                        className="form-input"
                        style={{ fontWeight: 800, color: '#0369a1', maxWidth: '140px' }}
                      />
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {[20, 30, 40, 50, 100].map((quickAmt) => (
                          <button
                            key={quickAmt}
                            type="button"
                            onClick={() => setEditVisitChargeAmount(quickAmt)}
                            style={{
                              padding: '0.3rem 0.6rem',
                              borderRadius: '6px',
                              border: editVisitChargeAmount === quickAmt ? '1px solid #0284c7' : '1px solid #cbd5e1',
                              backgroundColor: editVisitChargeAmount === quickAmt ? '#0284c7' : '#ffffff',
                              color: editVisitChargeAmount === quickAmt ? '#ffffff' : '#334155',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ₹{quickAmt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div
                  style={{
                    marginTop: '0.65rem',
                    paddingTop: '0.5rem',
                    borderTop: '1px solid #bbf7d0',
                    fontSize: '0.8rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                  }}
                >
                  <span style={{ color: '#166534' }}>
                    Discounted Test Price: <strong>₹{editCalc.finalPrice}</strong> + Visit Charges:{' '}
                    <strong>{editVisitChargeType === 'FREE' ? '₹0' : `₹${editVisitChargeAmount}`}</strong>
                  </span>
                  <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>
                    Patient Pays: ₹{editCalc.finalPrice + (editVisitChargeType === 'FREE' ? 0 : editVisitChargeAmount)}
                  </span>
                </div>
              </div>

              {/* Commission & Provider Payout Options */}
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: '0.75rem', color: '#0f172a' }}>3. Platform Commission & Provider Payout Control</h4>

                <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Commission Configuration Option</label>
                  <select
                    value={editCommissionType}
                    onChange={(e) => setEditCommissionType(e.target.value as CommissionOption)}
                    className="form-select"
                  >
                    <option value="PERCENTAGE">Option A: Percentage Commission (e.g. 20%)</option>
                    <option value="FIXED">Option B: Fixed Commission (e.g. ₹30, ₹50, ₹75)</option>
                    <option value="MANUAL_PROVIDER">Option C: Manually Set Provider Payout (Commission = Remaining)</option>
                    <option value="MANUAL_COMMISSION">Option D: Manually Set Vitlojas Commission (Provider = Remaining)</option>
                    <option value="INDEPENDENT">Option E: Independent Configuration (Validate exact reconciliation)</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  {editCommissionType === 'PERCENTAGE' && (
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Commission Percentage (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editCommissionValue}
                        onChange={(e) => setEditCommissionValue(Number(e.target.value))}
                        className="form-input"
                      />
                    </div>
                  )}

                  {editCommissionType === 'FIXED' && (
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Fixed Commission Amount (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={editCommissionValue}
                        onChange={(e) => setEditCommissionValue(Number(e.target.value))}
                        className="form-input"
                      />
                    </div>
                  )}

                  {(editCommissionType === 'MANUAL_COMMISSION' || editCommissionType === 'INDEPENDENT') && (
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Vitlojas Commission (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={editPlatformCommission}
                        onChange={(e) => setEditPlatformCommission(Number(e.target.value))}
                        className="form-input"
                        style={{ color: '#0369a1', fontWeight: 700 }}
                      />
                    </div>
                  )}

                  {(editCommissionType === 'MANUAL_PROVIDER' || editCommissionType === 'INDEPENDENT') && (
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Provider Payout (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={editProviderPayout}
                        onChange={(e) => setEditProviderPayout(Number(e.target.value))}
                        className="form-input"
                        style={{ color: '#16a34a', fontWeight: 700 }}
                      />
                    </div>
                  )}
                </div>

                {/* Reconciliation Badge */}
                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    backgroundColor: editCalc.isReconciled ? '#f0fdf4' : '#fef2f2',
                    border: `1px solid ${editCalc.isReconciled ? '#bbf7d0' : '#fecaca'}`,
                    color: editCalc.isReconciled ? '#166534' : '#991b1b',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  {editCalc.isReconciled ? (
                    <>
                      <CheckCircle2 size={16} color="#16a34a" />
                      <span>
                        <strong>Reconciliation Validated:</strong> Customer Price ₹{editCalc.finalPrice} = Vitlojas ₹{editCalc.comm} + Provider ₹{editCalc.prov}
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertCircle size={16} color="#dc2626" />
                      <span>
                        <strong>Reconciliation Mismatch:</strong> Customer ₹{editCalc.finalPrice} ≠ Commission ₹{editCalc.comm} + Provider ₹{editCalc.prov} (Difference: ₹{editCalc.diff})
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Audit Reason */}
              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Change Reason (Recorded in Audit Trail)</label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. Adjusted provider incentive for monsoon season"
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" onClick={() => setEditingService(null)} className="btn btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit || !editCalc.isReconciled} className="btn btn-primary">
                  {savingEdit ? 'Saving...' : 'Save Pricing & Commission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE SERVICE / THERAPY / TEST MODAL */}
      {showServiceModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'white', padding: '2rem', borderRadius: '16px', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Add New Service, Therapy, or Blood Test</h3>
              <button onClick={() => setShowServiceModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateService}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select
                    value={srvCatId}
                    onChange={(e) => {
                      setSrvCatId(e.target.value);
                      const cat = categories.find((c) => c._id === e.target.value);
                      setIsCreatingLabTest(cat?.slug === 'lab-test');
                    }}
                    className="form-select"
                  >
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Duration (Minutes)</label>
                  <input
                    type="number"
                    required
                    min={15}
                    value={srvDuration}
                    onChange={(e) => setSrvDuration(Number(e.target.value))}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Service / Test Name</label>
                <input
                  type="text"
                  required
                  value={srvName}
                  onChange={(e) => setSrvName(e.target.value)}
                  placeholder="e.g. Knee Osteoarthritis Therapy or Serum Ferritin Test"
                  className="form-input"
                />
              </div>

              {isCreatingLabTest && (
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Diagnostic Test Category</label>
                  <input
                    type="text"
                    value={srvTestCat}
                    onChange={(e) => setSrvTestCat(e.target.value)}
                    placeholder="e.g. Haematology, Biochemistry, Thyroid"
                    className="form-input"
                  />
                </div>
              )}

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Description</label>
                <textarea
                  rows={2}
                  required
                  value={srvDesc}
                  onChange={(e) => setSrvDesc(e.target.value)}
                  className="form-textarea"
                />
              </div>

              {/* Pricing & Financial Setup */}
              <div style={{ backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: '0.75rem' }}>Financial & Revenue Setup</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Customer Base Price (₹)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={srvBasePrice}
                      onChange={(e) => setSrvBasePrice(Number(e.target.value))}
                      className="form-input"
                      style={{ fontWeight: 800, color: '#0284c7' }}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Commission Option</label>
                    <select
                      value={srvCommissionType}
                      onChange={(e) => setSrvCommissionType(e.target.value as CommissionOption)}
                      className="form-select"
                    >
                      <option value="PERCENTAGE">Option A: Percentage</option>
                      <option value="FIXED">Option B: Fixed Commission</option>
                      <option value="MANUAL_PROVIDER">Option C: Manual Provider Payout</option>
                      <option value="MANUAL_COMMISSION">Option D: Manual Commission</option>
                      <option value="INDEPENDENT">Option E: Independent</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  {srvCommissionType === 'PERCENTAGE' && (
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Commission Rate (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={srvCommissionValue}
                        onChange={(e) => setSrvCommissionValue(Number(e.target.value))}
                        className="form-input"
                      />
                    </div>
                  )}

                  {srvCommissionType === 'FIXED' && (
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Fixed Commission (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={srvCommissionValue}
                        onChange={(e) => setSrvCommissionValue(Number(e.target.value))}
                        className="form-input"
                      />
                    </div>
                  )}

                  {(srvCommissionType === 'MANUAL_COMMISSION' || srvCommissionType === 'INDEPENDENT') && (
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Commission (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={srvPlatformCommission}
                        onChange={(e) => setSrvPlatformCommission(Number(e.target.value))}
                        className="form-input"
                      />
                    </div>
                  )}

                  {(srvCommissionType === 'MANUAL_PROVIDER' || srvCommissionType === 'INDEPENDENT') && (
                    <div>
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Provider Payout (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={srvProviderPayout}
                        onChange={(e) => setSrvProviderPayout(Number(e.target.value))}
                        className="form-input"
                      />
                    </div>
                  )}
                </div>

                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    backgroundColor: srvCalc.isReconciled ? '#f0fdf4' : '#fef2f2',
                    border: `1px solid ${srvCalc.isReconciled ? '#bbf7d0' : '#fecaca'}`,
                    color: srvCalc.isReconciled ? '#166534' : '#991b1b',
                  }}
                >
                  Customer Price ₹{srvCalc.finalPrice} = Vitlojas ₹{srvCalc.comm} + Provider ₹{srvCalc.prov}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" onClick={() => setShowServiceModal(false)} className="btn btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={savingService || !srvCalc.isReconciled} className="btn btn-primary">
                  {savingService ? 'Creating...' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATEGORY DEFAULT CONFIG MODAL */}
      {editingCatConfig && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'white', padding: '2rem', borderRadius: '16px', width: '100%', maxWidth: '480px' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '1.25rem' }}>
              Edit {editingCatConfig.categoryId?.name || editingCatConfig.categorySlug} Defaults
            </h3>
            <form onSubmit={handleSaveCatConfig}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Default Commission Type</label>
                <select
                  value={catDefaultType}
                  onChange={(e) => setCatDefaultType(e.target.value as CommissionOption)}
                  className="form-select"
                >
                  <option value="PERCENTAGE">Percentage Commission (%)</option>
                  <option value="FIXED">Fixed Commission (₹)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">
                  Default Value {catDefaultType === 'PERCENTAGE' ? '(%)' : '(₹)'}
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={catDefaultValue}
                  onChange={(e) => setCatDefaultValue(Number(e.target.value))}
                  className="form-input"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Reason for Modification</label>
                <input
                  type="text"
                  value={catReason}
                  onChange={(e) => setCatReason(e.target.value)}
                  placeholder="e.g. Updated baseline category margin"
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" onClick={() => setEditingCatConfig(null)} className="btn btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={savingCatConfig} className="btn btn-primary">
                  {savingCatConfig ? 'Saving...' : 'Save Category Defaults'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE COUPON MODAL */}
      {showCouponModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'white', padding: '2rem', borderRadius: '16px', width: '100%', maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Create Promotional Coupon Code</h3>
              <button onClick={() => setShowCouponModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateCoupon}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Coupon Code (Uppercase)</label>
                  <input
                    type="text"
                    required
                    value={cpnCode}
                    onChange={(e) => setCpnCode(e.target.value.toUpperCase())}
                    placeholder="e.g. CARE50 or HEALTH10"
                    className="form-input"
                    style={{ fontWeight: 800, textTransform: 'uppercase' }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Discount Type</label>
                  <select
                    value={cpnType}
                    onChange={(e) => setCpnType(e.target.value as any)}
                    className="form-select"
                  >
                    <option value="PERCENTAGE">Percentage Discount (%)</option>
                    <option value="FIXED">Fixed Amount Discount (₹)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Discount Value {cpnType === 'PERCENTAGE' ? '(%)' : '(₹)'}</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={cpnValue}
                    onChange={(e) => setCpnValue(Number(e.target.value))}
                    className="form-input"
                  />
                </div>
                {cpnType === 'PERCENTAGE' && (
                  <div className="form-group">
                    <label className="form-label">Maximum Discount Cap (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={cpnMaxDiscount}
                      onChange={(e) => setCpnMaxDiscount(Number(e.target.value))}
                      className="form-input"
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">Minimum Booking Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={cpnMinAmount}
                    onChange={(e) => setCpnMinAmount(Number(e.target.value))}
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Usage Limit (Total Bookings)</label>
                  <input
                    type="number"
                    min={1}
                    value={cpnUsageLimit}
                    onChange={(e) => setCpnUsageLimit(Number(e.target.value))}
                    className="form-input"
                  />
                </div>
              </div>

              {/* Financial Allocation Selection */}
              <div style={{ backgroundColor: '#f0f9ff', padding: '1rem', borderRadius: '8px', border: '1px solid #bae6fd', marginBottom: '1.25rem' }}>
                <label className="form-label" style={{ color: '#0369a1', fontWeight: 800 }}>
                  Financial Allocation: Who Absorbs This Coupon Discount?
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.4rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="radio"
                      name="allocation"
                      value="CAREPULSE"
                      checked={cpnAllocation === 'CAREPULSE'}
                      onChange={() => setCpnAllocation('CAREPULSE')}
                    />
                    <span><strong>Vitlojas Commission Absorbs:</strong> Provider payout is fully protected.</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="radio"
                      name="allocation"
                      value="PROVIDER"
                      checked={cpnAllocation === 'PROVIDER'}
                      onChange={() => setCpnAllocation('PROVIDER')}
                    />
                    <span><strong>Provider Payout Absorbs:</strong> Vitlojas platform commission is fully protected.</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="radio"
                      name="allocation"
                      value="PROPORTIONAL"
                      checked={cpnAllocation === 'PROPORTIONAL'}
                      onChange={() => setCpnAllocation('PROPORTIONAL')}
                    />
                    <span><strong>Proportional Split:</strong> Split between Vitlojas and Provider based on baseline shares.</span>
                  </label>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Expiry Date (Optional)</label>
                <input
                  type="date"
                  value={cpnExpiryDate}
                  onChange={(e) => setCpnExpiryDate(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" onClick={() => setShowCouponModal(false)} className="btn btn-outline">
                  Cancel
                </button>
                <button type="submit" disabled={savingCoupon} className="btn btn-primary">
                  {savingCoupon ? 'Creating...' : 'Create Promotional Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default ServiceManagementPage;
